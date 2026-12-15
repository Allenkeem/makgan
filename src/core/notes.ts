/**
 * 설정 노트 (FR-NT, 제안서 4.12, docs/design-notes.md).
 * 인물·장면 카드는 "가상 카드"로 늘 존재하고, 사실을 처음 적을 때 Script.notes에 저장된다.
 * 장소·소품·기타 카드는 후보를 받아들이거나 직접 추가할 때 생긴다.
 */
import { glen, uid, type Block, type Fact, type IdGen, type Note, type NoteKind, type Script } from './model';
import { hasTimeWord } from './time';

/* ── 장면 ── */
export interface Scene {
  /** 장 블록 id. 장이 없는 구간은 그 막 블록 id, 맨 앞은 'start' */
  id: string;
  /** 장 제목(없으면 막 제목) */
  title: string;
  /** "1장" 같은 짧은 이름(막이 둘 이상이면 "1막 1장") */
  short: string;
  /** 인물별 보기 머리글과 같은 "막 · 장" */
  head: string;
  /** 속한 막 제목(없으면 '') */
  act: string;
  /** 이 장면에 속한 블록의 범위 [start, end) */
  start: number;
  end: number;
}

const shortOf = (title: string) => {
  const m = title.match(/^\s*((?:제\s*)?\d+\s*[막장]|S\s*#\s*\d+|씬\s*\d+|프롤로그|에필로그)/i);
  return m ? m[1].replace(/\s+/g, '') : title.slice(0, 8) || '장 구분 없음';
};

/** 대본을 장면으로 나눈다. 대사·지문이 하나도 없는 구간(막 제목 바로 뒤에 장이 오는 경우)은 뺀다. */
export function scenesOf(s: Script): Scene[] {
  const out: Scene[] = [];
  let act = '';
  let cur: Scene = { id: 'start', title: '', short: '장 구분 없음', head: '', act: '', start: 0, end: 0 };
  const close = (i: number) => {
    cur.end = i;
    if (s.blocks.slice(cur.start, cur.end).some((b) => b.type === 'line' || b.type === 'dir')) out.push(cur);
  };
  s.blocks.forEach((b, i) => {
    if (b.type === 'act' || b.type === 'scene') {
      close(i);
      if (b.type === 'act') act = b.text;
      const title = b.text;
      cur = {
        id: b.id,
        title,
        short: shortOf(title),
        head: b.type === 'act' ? act : [act, b.text].filter(Boolean).join(' · '),
        act,
        start: i,
        end: i,
      };
    }
  });
  close(s.blocks.length);
  // 막이 둘 이상이면 "1장"만으로는 어느 막인지 모른다 → "1막 1장" (지도·질문·근거·카드가 모두 이 이름을 쓴다)
  if (new Set(out.map((x) => x.act).filter(Boolean)).size > 1)
    for (const x of out) if (x.act && !x.short.includes('막')) x.short = `${shortOf(x.act)} ${x.short}`;
  return out;
}

export const sceneAt = (scenes: readonly Scene[], blockIndex: number): Scene | undefined =>
  scenes.find((sc) => blockIndex >= sc.start && blockIndex < sc.end);

/* ── 카드 ── */
export const KIND_LABEL: Record<NoteKind, string> = { char: '인물', scene: '장면', place: '장소', prop: '소품', other: '기타' };

const blank = (id: string, kind: NoteKind, title: string): Note => ({ id, kind, title, aliases: [], facts: [], memo: '' });

/** 화면에 보일 모든 카드: 인물(가상 포함) → 장면(가상 포함) → 장소 → 소품 → 기타 */
export function allCards(s: Script, scenes = scenesOf(s)): Note[] {
  const stored = s.notes || [];
  const chars = s.chars.map((c) => {
    const n = stored.find((x) => x.kind === 'char' && x.charId === c.id);
    return n ? { ...n, title: c.name } : { ...blank('char:' + c.id, 'char', c.name), charId: c.id };
  });
  const sc = scenes.map((x) => {
    const n = stored.find((y) => y.kind === 'scene' && y.sceneId === x.id);
    return n ? { ...n, title: x.title || x.short } : { ...blank('scene:' + x.id, 'scene', x.title || x.short), sceneId: x.id };
  });
  const order: NoteKind[] = ['place', 'prop', 'other'];
  const rest = order.flatMap((k) => stored.filter((n) => n.kind === k));
  return [...chars, ...sc, ...rest];
}

/** 카드가 아직 저장되지 않았으면(가상 카드) 저장하고, 저장된 카드를 돌려준다 */
export function ensureNote(s: Script, card: Note): Note {
  s.notes ||= [];
  const found = s.notes.find((n) => n.id === card.id);
  if (found) return found;
  const n: Note = { ...card, aliases: [...card.aliases], facts: [...card.facts] };
  s.notes.push(n);
  return n;
}

export const charCardId = (charId: string) => 'char:' + charId;
export const sceneCardId = (sceneId: string) => 'scene:' + sceneId;

export function findCard(s: Script, id: string, scenes = scenesOf(s)): Note | undefined {
  return allCards(s, scenes).find((n) => n.id === id);
}

export const getFact = (n: Note | undefined, key: string): Fact | undefined => n?.facts.find((f) => f.key === key);

/** 같은 항목이 있으면 값을 바꾸고, 없으면 추가한다. 빈 값이면 지운다. */
export function setFact(s: Script, card: Note, key: string, value: string, from: Fact['from'] = 'writer'): Note {
  const n = ensureNote(s, card);
  const v = value.trim();
  const i = n.facts.findIndex((f) => f.key === key);
  if (!v) {
    if (i >= 0) n.facts.splice(i, 1);
  } else if (i >= 0) n.facts[i] = { key, value: v, from };
  else n.facts.push({ key, value: v, from });
  return n;
}

export function addNote(s: Script, kind: NoteKind, title: string, aliases: string[] = [], gen: IdGen = uid): Note {
  const n: Note = { ...blank(gen(), kind, title.trim()), aliases: aliases.map((a) => a.trim()).filter(Boolean) };
  (s.notes ||= []).push(n);
  return n;
}

export function removeNote(s: Script, id: string): void {
  s.notes = (s.notes || []).filter((n) => n.id !== id);
}

/** 사실 항목을 화면에 보일 이름으로: "말투:<id>" → "말투 → 경호" */
export function factLabel(s: Script, key: string): string {
  const m = key.match(/^(관계|말투|이름):(.+)$/);
  if (!m) return key;
  const other = s.chars.find((c) => c.id === m[2]);
  return `${m[1]} → ${other ? other.name : '(지운 인물)'}`;
}

/* ── 자동 연결(백링크) ── */
/** 본문에서 찾을 이름: 인물은 현재 이름 + 별칭, 장면 카드는 찾지 않음. 1글자 이름은 오연결이 많아 뺀다. */
export function namesOf(s: Script, n: Note): string[] {
  if (n.kind === 'scene') return [];
  const title = n.kind === 'char' ? s.chars.find((c) => c.id === n.charId)?.name || n.title : n.title;
  return [...new Set([title, ...n.aliases])].filter((x) => glen(x.trim()) >= 2);
}

export interface Mention {
  sceneId: string;
  blockIds: string[];
}

/** 카드 이름이 나오는 블록을 장면별로. 인물 카드는 다른 인물이 이름을 부른 곳과 지문에 나온 곳(자기 대사 제외). */
export function mentionsOf(s: Script, n: Note, scenes = scenesOf(s)): Mention[] {
  const names = namesOf(s, n);
  if (!names.length) return [];
  const out: Mention[] = [];
  for (const sc of scenes) {
    const ids = s.blocks
      .slice(sc.start, sc.end)
      .filter((b) => b.type !== 'act' && !(n.kind === 'char' && b.type === 'line' && b.charId === n.charId))
      .filter((b) => names.some((nm) => b.text.includes(nm)))
      .map((b) => b.id);
    if (ids.length) out.push({ sceneId: sc.id, blockIds: ids });
  }
  return out;
}

/** 인물이 대사를 한 장면과 대사 수 */
export function speakingScenes(s: Script, charId: string, scenes = scenesOf(s)): { sceneId: string; count: number }[] {
  return scenes
    .map((sc) => ({ sceneId: sc.id, count: s.blocks.slice(sc.start, sc.end).filter((b) => b.type === 'line' && b.charId === charId).length }))
    .filter((x) => x.count > 0);
}

/* ── 후보 찾기 (FR-NT-03) ── */
export interface Candidate {
  kind: NoteKind;
  title: string;
  aliases: string[];
  /** 이름이 나오는 블록 수 */
  count: number;
  firstBlockId: string;
}

/** 지문에서 소품이 아닌 흔한 말 */
const NOT_PROP = new Set([
  '사이', '얼굴', '고개', '자리', '무대', '조명', '객석', '시선', '눈물', '한숨', '침묵', '소리', '이야기', '생각', '숨을',
  '몸을', '말을', '사람', '사람들', '모두', '서로', '하나', '둘을', '그것', '이것', '저것', '그녀', '그를', '자신', '주위',
  '앞을', '뒤를', '옆을', '쪽을', '곳을', '바깥', '안쪽', '바닥', '공기', '분위기', '대답', '질문', '손짓', '눈짓', '웃음',
]);

const placeParts = (sceneTitle: string) =>
  sceneTitle
    .replace(/^\s*((제\s*)?\d+\s*[막장]|S\s*#\s*\d+|씬\s*\d+)\s*/i, '')
    .replace(/^[—\-–:·\s]+/, '')
    .split(/[,，]/)
    .map((x) => x.trim())
    .filter((x) => x && !hasTimeWord(x) && glen(x) >= 2);

/** 장 제목에서 장소, 지문에서 소품 후보를 규칙으로 뽑는다. 이미 카드나 인물인 이름은 뺀다. */
export function candidatesOf(s: Script): Candidate[] {
  const taken = new Set<string>();
  for (const c of s.chars) {
    taken.add(c.name);
    taken.add(c.name + '이');
    taken.add(c.name + '가');
  }
  for (const n of s.notes || []) for (const nm of [n.title, ...n.aliases]) taken.add(nm);
  const found = new Map<string, Candidate>();
  const add = (kind: NoteKind, title: string, aliases: string[], b: Block) => {
    if (taken.has(title) || aliases.some((a) => taken.has(a)) || NOT_PROP.has(title)) return;
    // 앞서 찾은 후보의 제목·별칭과 겹치면 같은 것으로 본다("지하철 종착역 승강장"(승강장) 뒤의 "승강장")
    for (const c of found.values()) if ([c.title, ...c.aliases].some((x) => x === title || aliases.includes(x))) return;
    found.set(title, { kind, title, aliases, count: 0, firstBlockId: b.id });
  };
  for (const b of s.blocks) {
    if (b.type === 'scene') {
      for (const part of placeParts(b.text)) {
        const last = part.split(/\s+/).at(-1)!;
        add('place', part, last !== part && glen(last) >= 2 ? [last] : [], b);
      }
    } else if (b.type === 'dir') {
      for (const m of b.text.matchAll(/([가-힣]{2,})(?:을|를)(?=[\s.,!?…]|$)/g)) if (!m[1].endsWith('질')) add('prop', m[1], [], b);
      // 개수 표현("벤치 하나", "의자 두 개"). "하나씩"(차례로)은 개수가 아니고, 그 앞 낱말엔 조사가 붙어 있다("형광등이 하나씩")
      for (const m of b.text.matchAll(/([가-힣]{2,})\s+(?:하나|둘|셋|(?:한|두|세|네|몇)\s*(?:개|대|장|병|잔|그루|송이))(?!씩)/g))
        add('prop', m[1], [], b);
    }
  }
  for (const c of found.values()) {
    const names = [c.title, ...c.aliases];
    c.count = s.blocks.filter((b) => b.type !== 'act' && names.some((nm) => b.text.includes(nm))).length;
  }
  return [...found.values()].sort((a, b) => b.count - a.count || s.blocks.findIndex((x) => x.id === a.firstBlockId) - s.blocks.findIndex((x) => x.id === b.firstBlockId));
}
