/**
 * 희곡 자동 구분 (제안서 6.5, FR-IM-01~08).
 * 1) 줄 맨 앞 토큰의 빈도로 인물 후보를 찾고  2) 확정된 인물 목록으로 블록을 만든다.
 * 정규식과 판정 규칙은 prototype/index.html과 글자 하나까지 같게 유지한다.
 */
import { PALETTE, glen, uid, type Block, type Character, type IdGen } from './model';

export const reAct = /^(?:【(.+)】|((?:제\s*)?\d+\s*막(?![가-힣]).*|프롤로그.*|에필로그.*))$/;
export const reScene = /^(?:#\s*(.+)|((?:제\s*)?\d+\s*장(?![가-힣]).*|S\s*#\s*\d+.*|씬\s*\d+.*))$/i;
export const reDir = /^[(\[（［](.*)[)\]）］]$/;
/** 이름(1~8자) + 선택적 괄호 지시 + 구분자(콜론·탭·공백 2칸 이상·공백 1칸) + 본문 */
export const reSp = /^([^\s:：()\[\]（）]{1,8})\s*([(（][^)）]*[)）])?\s*([:：]|\t| {2,}| )\s*(.+)$/;
export const STOP = new Set([
  '그리고', '그때', '잠시', '무대', '조명', '암전', '음악', '모두', '다시', '한편',
  '사이', '침묵', '그는', '그녀는', '이윽고', '한참', '갑자기', '막이', '불이', '전원',
]);

export interface SourceLine {
  raw: string;
  /** 앞뒤 공백 제거 */
  t: string;
}

export interface Candidate {
  name: string;
  count: number;
}

export interface Analysis {
  L: SourceLine[];
  cand: Candidate[];
}

const isStruct = (x: string) => reAct.test(x) || reScene.test(x) || reDir.test(x);

/** 2·3단계: 줄 맨 앞 토큰의 빈도·구분자 세기로 인물 후보를 고른다(등장 횟수 내림차순). */
export function analyze(text: string): Analysis {
  const L = text.replace(/\r/g, '').split('\n').map((r) => ({ raw: r, t: r.trim() }));
  const cnt: Record<string, number> = {};
  const strong: Record<string, number> = {};
  const colon: Record<string, number> = {};
  L.forEach((l, i) => {
    const x = l.t;
    if (!x || isStruct(x)) return;
    const m = x.match(reSp);
    if (m) {
      const n = m[1];
      cnt[n] = (cnt[n] || 0) + 1;
      if (m[3] !== ' ' || m[2]) strong[n] = (strong[n] || 0) + 1;
      if (/[:：]/.test(m[3])) colon[n] = 1;
    } else if (glen(x) <= 8 && !/[.,?!…~"'“”]/.test(x)) {
      const nx = L.slice(i + 1).find((y) => y.t);
      if (nx && !isStruct(nx.t)) {
        cnt[x] = (cnt[x] || 0) + 1;
        strong[x] = (strong[x] || 0) + 1;
      }
    }
  });
  const sTot = Object.values(strong).reduce((a, b) => a + b, 0);
  const ok = (n: string) => {
    if (STOP.has(n) || /^\d+$/.test(n)) return false;
    const s = strong[n] || 0;
    const c = cnt[n];
    if (colon[n] || s >= 2 || (s >= 1 && (c >= 2 || sTot >= 3))) return true;
    if (
      c >= 2 &&
      glen(n) <= 5 &&
      !/[은는을를의에도와과로]$/.test(n) &&
      !(/[이가]$/.test(n) && cnt[n.slice(0, -1)])
    )
      return true;
    return false;
  };
  return {
    L,
    cand: Object.keys(cnt)
      .filter(ok)
      .sort((a, b) => cnt[b] - cnt[a])
      .map((n) => ({ name: n, count: cnt[n] })),
  };
}

/** 5단계: 확정된 인물 이름 목록으로 블록을 만든다. 인물은 처음 대사가 나온 순서로 등록된다. */
export function buildPlay(
  L: readonly SourceLine[],
  names: readonly string[],
  gen: IdGen = uid,
): { chars: Character[]; blocks: Block[] } {
  const set = new Set(names);
  const chars: Character[] = [];
  const blocks: Block[] = [];
  const gc = (n: string) => {
    let c = chars.find((x) => x.name === n);
    if (!c) {
      c = { id: gen(), name: n, color: PALETTE[chars.length % PALETTE.length] };
      chars.push(c);
    }
    return c.id;
  };
  const P = (type: Block['type'], text: string, who?: string) =>
    blocks.push(type === 'line' ? { id: gen(), type, charId: gc(who!), text } : { id: gen(), type, text });

  for (let i = 0; i < L.length; i++) {
    const x = L[i].t;
    const last = blocks[blocks.length - 1];
    if (!x) continue;
    let m: RegExpMatchArray | null;
    if ((m = x.match(reAct))) {
      P('act', m[1] || m[2]);
      continue;
    }
    if ((m = x.match(reScene))) {
      P('scene', m[1] || m[2]);
      continue;
    }
    if ((m = x.match(reDir))) {
      P('dir', m[1]);
      continue;
    }
    m = x.match(reSp);
    if (m && set.has(m[1])) {
      P('line', (m[2] ? m[2] + ' ' : '') + m[4], m[1]);
      continue;
    }
    if (set.has(x)) {
      let j = i + 1;
      const txt: string[] = [];
      while (j < L.length && !L[j].t) j++;
      while (j < L.length && L[j].t) {
        const y = L[j].t;
        const ym = y.match(reSp);
        if (reAct.test(y) || reScene.test(y) || set.has(y) || (ym && set.has(ym[1])) || (txt.length && reDir.test(y)))
          break;
        txt.push(y);
        j++;
      }
      if (txt.length) {
        P('line', txt.join('\n'), x);
        i = j - 1;
        continue;
      }
    }
    if (/^\s/.test(L[i].raw) && last && last.type === 'line') {
      last.text += '\n' + x;
      continue;
    }
    P('dir', x);
  }
  return { chars, blocks };
}

/** 1단계 해독 (FR-IM-02): UTF-8(오류 시 중단) → EUC-KR → 기본 디코더. */
export function decodeFile(buf: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    try {
      return new TextDecoder('euc-kr').decode(buf);
    } catch {
      return new TextDecoder().decode(buf);
    }
  }
}

/** 파일 이름으로 가져오기 방식을 고른다 (FR-IM-01, FR-IM-03). */
export function fileKind(name: string): 'docx' | 'unsupported' | 'text' {
  if (/\.docx$/i.test(name)) return 'docx';
  if (/\.(hwp|hwpx|pdf|doc)$/i.test(name)) return 'unsupported';
  return 'text';
}
