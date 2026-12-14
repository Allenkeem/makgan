/**
 * 질문 카드 (FR-QS, 제안서 4.12, docs/design-notes.md 3.2).
 * 지금까지 쓴 대본의 "빈칸"에서 질문을 만든다. AI는 대사를 쓰지 않고 묻기만 한다.
 *
 * 부품 경계: QuestionSource. 이번 버전은 규칙 기반(ruleQuestions)이고,
 * LLM 버전(설정 노트 검색 RAG + 퓨샷)은 같은 모양의 함수로 바꿔 끼운다(design-notes 8장).
 */
import { glen, type Script } from './model';
import { allCards, charCardId, getFact, mentionsOf, sceneCardId, scenesOf, setFact, type Scene } from './notes';
import { clockLabel, hasTimeWord, hasWeatherWord, roughTime } from './time';

export type QRule = 'weather' | 'goal' | 'relation' | 'speech' | 'names' | 'oneoff' | 'time' | 'exit' | 'gap';
/** 같은 장면 안에서의 우선순위(앞이 먼저) */
const PRIORITY: QRule[] = ['weather', 'goal', 'relation', 'speech', 'names', 'oneoff', 'time', 'exit', 'gap'];

export interface Question {
  /** 규칙과 대상으로 정해지는 id. "필요 없어요"가 다시 열어도 유지되도록 */
  id: string;
  rule: QRule;
  text: string;
  /** 이 질문과 관련된 장면들(지금 장면에 가까운 질문을 먼저 고를 때 쓴다) */
  sceneIds: string[];
  /** 근거 블록(누르면 워드 보기의 그 줄로) */
  evidence: string[];
  /** 답이 저장될 카드와 항목 */
  cardId: string;
  key: string;
  /** 두 인물 사이의 사실은 상대 카드에도 적는다 */
  mirror?: { cardId: string; key: string };
  choices?: string[];
  placeholder?: string;
}

export type QuestionSource = (s: Script) => Question[];

/* ── 조사 ── */
const hasBatchim = (w: string) => {
  const c = [...w].at(-1)!;
  return c >= '가' && c <= '힣' ? (c.charCodeAt(0) - 0xac00) % 28 !== 0 : /[013678]$/.test(c);
};
/** 은/는, 이/가, 과/와, 을/를 */
export const josa = (w: string, withB: string, without: string) => w + (hasBatchim(w) ? withB : without);

const firstPlace = (sc: Scene) =>
  sc.title
    .replace(/^\s*((제\s*)?\d+\s*[막장]|S\s*#\s*\d+|씬\s*\d+)\s*/i, '')
    .replace(/^[—\-–:·\s]+/, '')
    .split(/[,，]/)
    .map((x) => x.trim())
    .filter((x) => x && !hasTimeWord(x))
    .at(-1);

/** 규칙 기반 질문 전부(답했거나 "필요 없어요"인 것은 빼고) */
export const ruleQuestions: QuestionSource = (s) => {
  const scenes = scenesOf(s);
  const cards = allCards(s, scenes);
  const card = (id: string) => cards.find((n) => n.id === id);
  const name = (id: string) => s.chars.find((c) => c.id === id)?.name || '?';
  const out: Question[] = [];

  // 장면별: 날씨, 시간
  for (const sc of scenes) {
    const blocks = s.blocks.slice(sc.start, sc.end);
    const text = blocks.map((b) => b.text).join('\n');
    const dirText = blocks.filter((b) => b.type !== 'line').map((b) => b.text).join('\n');
    const c = card(sceneCardId(sc.id))!;
    const ev = blocks.filter((b) => b.type === 'scene' || b.type === 'dir').slice(0, 2).map((b) => b.id);
    const place = firstPlace(sc);
    const where = place ? `${sc.short} ${place}` : sc.short;
    if (!hasWeatherWord(text) && !getFact(c, '날씨'))
      out.push({ id: `weather:${sc.id}`, rule: 'weather', text: `${where} — 바깥 날씨와 계절은 어떤가요?`, sceneIds: [sc.id], evidence: ev, cardId: c.id, key: '날씨', placeholder: '예: 늦가을, 비가 그친 직후' });
    if (!hasTimeWord(sc.title + '\n' + dirText) && !getFact(c, '시간'))
      out.push({ id: `time:${sc.id}`, rule: 'time', text: `${josa(where, '은', '는')} 몇 시쯤인가요?`, sceneIds: [sc.id], evidence: ev, cardId: c.id, key: '시간', placeholder: '예: 새벽 다섯 시' });
  }

  // 장면 사이 시간
  for (let i = 0; i + 1 < scenes.length; i++) {
    const [a, b] = [scenes[i], scenes[i + 1]];
    const ta = roughTime([a.title, getFact(card(sceneCardId(a.id)), '시간')?.value].filter(Boolean).join(' '));
    const tb = roughTime([b.title, getFact(card(sceneCardId(b.id)), '시간')?.value].filter(Boolean).join(' '));
    const cb = card(sceneCardId(b.id))!;
    if (ta && tb && !getFact(cb, '그사이'))
      out.push({
        id: `gap:${b.id}`, rule: 'gap', text: `${a.short}(${ta.text}, ${clockLabel(ta.minutes)})과 ${b.short}(${tb.text}) 사이에 무슨 일이 있었나요?`,
        sceneIds: [a.id, b.id], evidence: [a.id, b.id].filter((id) => id !== 'start'), cardId: cb.id, key: '그사이',
      });
  }

  // 인물: 주고받기 세기
  const lineIdx = s.blocks.map((b, i) => (b.type === 'line' && b.charId && s.chars.some((c) => c.id === b.charId) ? i : -1)).filter((i) => i >= 0);
  const pairEx = new Map<string, { n: number; ev: string[]; scenes: Set<string> }>(); // "a|b" 정렬
  const reply = new Map<string, { n: number; ev: string[]; scenes: Set<string> }>(); // "a>b" = a가 b 다음에 말함
  const sceneOf = (i: number) => scenes.find((sc) => i >= sc.start && i < sc.end)!;
  for (let k = 1; k < lineIdx.length; k++) {
    const [pi, ci] = [lineIdx[k - 1], lineIdx[k]];
    const [p, c] = [s.blocks[pi], s.blocks[ci]];
    if (p.charId === c.charId || sceneOf(pi) !== sceneOf(ci)) continue;
    const sc = sceneOf(ci).id;
    const ord = (id: string) => s.chars.findIndex((x) => x.id === id);
    const pk = [p.charId!, c.charId!].sort((x, y) => ord(x) - ord(y)).join('|');
    const pe = pairEx.get(pk) || { n: 0, ev: [], scenes: new Set<string>() };
    pe.n++;
    if (pe.ev.length < 2) pe.ev.push(p.id, c.id);
    pe.scenes.add(sc);
    pairEx.set(pk, pe);
    const rk = `${c.charId}>${p.charId}`;
    const re = reply.get(rk) || { n: 0, ev: [], scenes: new Set<string>() };
    re.n++;
    if (re.ev.length < 2) re.ev.push(c.id);
    re.scenes.add(sc);
    reply.set(rk, re);
  }

  // 원하는 것, 사라진 인물
  for (const ch of s.chars) {
    const c = card(charCardId(ch.id))!;
    const lines = s.blocks.filter((b) => b.type === 'line' && b.charId === ch.id);
    const where = scenes.filter((sc) => s.blocks.slice(sc.start, sc.end).some((b) => b.type === 'line' && b.charId === ch.id));
    if (lines.length >= 3 && !getFact(c, '원하는 것'))
      out.push({
        id: `goal:${ch.id}`, rule: 'goal', text: `${josa(ch.name, '은', '는')} 무엇을 원하나요? 무엇이 그걸 막고 있나요?`,
        sceneIds: where.map((x) => x.id), evidence: lines.slice(0, 2).map((b) => b.id), cardId: c.id, key: '원하는 것', placeholder: '예: 첫차 전에 집에 가고 싶다 — 그런데 돈이 없다',
      });
    const last = where.at(-1);
    if (last && scenes.length >= 2 && last !== scenes.at(-1) && !getFact(c, '이후'))
      out.push({
        id: `exit:${ch.id}`, rule: 'exit', text: `${josa(ch.name, '은', '는')} ${last.short} 이후 다시 나오지 않아요. 그 뒤 어떻게 되나요?`,
        sceneIds: [last.id], evidence: lines.slice(-1).map((b) => b.id), cardId: c.id, key: '이후',
      });
  }

  // 두 인물: 관계, 서로의 이름, 말투
  const linesOf = (id: string) => s.blocks.filter((b) => b.type === 'line' && b.charId === id).map((b) => b.text).join('\n');
  for (const [pk, pe] of pairEx) {
    const [a, b] = pk.split('|');
    const [na, nb] = [name(a), name(b)];
    const [ca, cb] = [card(charCardId(a))!, card(charCardId(b))!];
    if (pe.n >= 2 && !getFact(ca, `관계:${b}`) && !getFact(cb, `관계:${a}`))
      out.push({
        id: `relation:${pk}`, rule: 'relation', text: `${josa(na, '과', '와')} ${josa(nb, '은', '는')} 어떤 사이인가요? 오늘 처음 만났나요?`,
        sceneIds: [...pe.scenes], evidence: pe.ev, cardId: ca.id, key: `관계:${b}`, mirror: { cardId: cb.id, key: `관계:${a}` }, placeholder: '예: 오늘 처음 만난 사이',
      });
    if (pe.n >= 3 && glen(na) >= 2 && glen(nb) >= 2 && !linesOf(b).includes(na) && !linesOf(a).includes(nb) && !getFact(ca, `이름:${b}`) && !getFact(cb, `이름:${a}`))
      out.push({
        id: `names:${pk}`, rule: 'names', text: `${josa(na, '과', '와')} ${josa(nb, '은', '는')} 서로 이름을 한 번도 부르지 않아요. 서로 이름을 아나요?`,
        sceneIds: [...pe.scenes], evidence: pe.ev, cardId: ca.id, key: `이름:${b}`, mirror: { cardId: cb.id, key: `이름:${a}` }, placeholder: '예: 모른다 — 2장 끝에서 처음 묻는다',
      });
  }
  for (const [rk, re] of reply) {
    const [a, b] = rk.split('>');
    const ca = card(charCardId(a))!;
    if (re.n >= 2 && !getFact(ca, `말투:${b}`))
      out.push({
        id: `speech:${rk}`, rule: 'speech', text: `${josa(name(a), '은', '는')} ${name(b)}에게 어떤 말투를 쓰나요?`,
        sceneIds: [...re.scenes], evidence: re.ev, cardId: ca.id, key: `말투:${b}`, choices: ['존댓말', '반말'],
      });
  }

  // 한 번만 나온 소품·장소
  for (const n of cards.filter((x) => x.kind === 'prop' || x.kind === 'place' || x.kind === 'other')) {
    const m = mentionsOf(s, n, scenes);
    const total = m.reduce((t, x) => t + x.blockIds.length, 0);
    if (total === 1 && !getFact(n, '쓰임')) {
      const sc = scenes.find((x) => x.id === m[0].sceneId)!;
      out.push({
        id: `oneoff:${n.id}`, rule: 'oneoff', text: `‘${n.title}’${hasBatchim(n.title) ? '은' : '는'} ${sc.short}에 한 번만 나와요. 다시 쓰이나요, 아니면 무엇을 보여 주나요?`,
        sceneIds: [sc.id], evidence: m[0].blockIds, cardId: n.id, key: '쓰임', placeholder: '예: 마지막 장면에서 다시 연다',
      });
    }
  }
  const dismissed = new Set(s.qa?.dismissed || []);
  return out.filter((q) => !dismissed.has(q.id));
};

/**
 * 막혔을 때 보여 줄 질문 n개: 지금 장면에 가까운 것부터, 같은 거리면 우선순위대로.
 * 처음에는 종류가 겹치지 않게 고르고, 모자라면 채운다. skip = 이번에 "나중에"로 넘긴 질문.
 */
export function pickQuestions(s: Script, focusSceneId: string | null, n = 3, skip: ReadonlySet<string> = new Set(), source: QuestionSource = ruleQuestions): Question[] {
  const order = scenesOf(s).map((sc) => sc.id);
  const focus = Math.max(0, focusSceneId ? order.indexOf(focusSceneId) : order.length - 1);
  const dist = (q: Question) => {
    const d = q.sceneIds.map((id) => order.indexOf(id)).filter((i) => i >= 0).map((i) => (i === focus ? 0 : i < focus ? focus - i : (i - focus) * 2));
    return d.length ? Math.min(...d) : 99;
  };
  const all = source(s)
    .filter((q) => !skip.has(q.id))
    .sort((a, b) => dist(a) - dist(b) || PRIORITY.indexOf(a.rule) - PRIORITY.indexOf(b.rule));
  const picked: Question[] = [];
  for (const q of all) if (picked.length < n && !picked.some((p) => p.rule === q.rule)) picked.push(q);
  for (const q of all) if (picked.length < n && !picked.includes(q)) picked.push(q);
  return picked;
}

const qa = (s: Script) => (s.qa ||= { dismissed: [], asked: 0, answered: 0, later: 0 });
export const markAsked = (s: Script, count: number) => void (qa(s).asked += count);

/** 답하기: 카드에 사실로 저장(상대 카드에도) */
export function answerQuestion(s: Script, q: Question, value: string): void {
  if (!value.trim()) return;
  const cards = allCards(s);
  setFact(s, cards.find((c) => c.id === q.cardId)!, q.key, value, 'answer');
  if (q.mirror) setFact(s, cards.find((c) => c.id === q.mirror!.cardId)!, q.mirror.key, value, 'answer');
  qa(s).answered++;
}

export function dismissQuestion(s: Script, q: Question): void {
  const st = qa(s);
  if (!st.dismissed.includes(q.id)) st.dismissed.push(q.id);
}

export const laterQuestion = (s: Script) => void qa(s).later++;

