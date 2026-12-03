import { charById, glen, type Script } from './model';

export const GW_COLS = 20;
export const GW_ROWS = 10;

export type GwRow = string[];

/** 넘어간 줄 맨 앞에 올 수 없어 현재 줄 마지막 칸에 붙이는 닫는 문장부호. */
const CLOSING = /[.,?!…」』)'"]/;

/**
 * 200자 원고지(20칸 × 10줄) 배치 (제안서 6.6, FR-LN-02, FR-VW-02).
 *
 * - 제목: 첫 줄 가운데, 다음에 빈 줄.
 * - 막: 앞에 빈 줄, 가운데, 뒤에 빈 줄.
 * - 장: 앞에 빈 줄, 2번째 칸부터.
 * - 지문: 괄호로 감싸 2번째 칸부터, 넘어가도 2번째 칸부터.
 * - 대사: "인물명 대사". 넘어간 줄은 min(이름 길이 + 1, 5)칸(0부터 셈) 들여쓰기.
 * - 직접 넣은 줄바꿈은 들여쓰기 위치에서 새 줄.
 * - 넘어간 줄(또는 직접 줄바꿈한 줄) 맨 앞 공백은 버린다.
 * - 줄 끝을 넘친 닫는 문장부호는 마지막 칸에 함께 넣는다.
 */
export function gwLines(s: Script): GwRow[] {
  const W = GW_COLS;
  const L: GwRow[] = [];
  let row: GwRow = [];
  let col = 0;
  let fresh = false;
  const nl = () => {
    row = Array(W).fill('');
    L.push(row);
    col = 0;
  };
  const put = (c: string, ind: number) => {
    if (col >= W) {
      if (CLOSING.test(c)) {
        row[W - 1] += c;
        return;
      }
      nl();
      col = ind;
      fresh = true;
    }
    if (c === ' ' && fresh) return;
    row[col++] = c;
    fresh = false;
  };
  const text = (str: string, first: number, ind: number) => {
    str.split('\n').forEach((seg, k) => {
      nl();
      col = k ? ind : first;
      fresh = k > 0;
      for (const c of seg) put(c, ind);
    });
  };
  const blank = () => {
    if (L.length && row.some((x) => x)) nl();
  };

  const t = s.title || '제목 없음';
  text(t, Math.max(0, Math.floor((W - glen(t)) / 2)), 0);
  nl();
  for (const b of s.blocks) {
    if (b.type === 'act') {
      blank();
      text(b.text, Math.max(0, Math.floor((W - glen(b.text)) / 2)), 0);
      nl();
    } else if (b.type === 'scene') {
      blank();
      text(b.text, 1, 1);
    } else if (b.type === 'dir') {
      text('(' + b.text.replace(/\n/g, ' ') + ')', 1, 1);
    } else {
      const c = charById(s, b.charId);
      const nm = c ? c.name : '?';
      text(nm + ' ' + b.text, 0, Math.min(glen(nm) + 1, 5));
    }
  }
  return L;
}

/** 원고지 매수 = 올림(줄 수 / 10), 최소 1매. */
export const sheetCount = (lines: readonly GwRow[]): number =>
  Math.max(1, Math.ceil(lines.length / GW_ROWS));

/** 10줄씩 쪽으로 나누고 마지막 쪽은 빈 줄로 채운다. */
export function paginate(lines: readonly GwRow[]): GwRow[][] {
  const pages: GwRow[][] = [];
  for (let i = 0; i < lines.length; i += GW_ROWS) {
    const r = lines.slice(i, i + GW_ROWS);
    while (r.length < GW_ROWS) r.push(Array(GW_COLS).fill(''));
    pages.push(r);
  }
  return pages;
}
