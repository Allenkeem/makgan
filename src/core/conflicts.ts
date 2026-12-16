/**
 * 충돌 점검 (FR-CF, 제안서 4.12, docs/design-notes.md 3.3).
 * 설정 노트와 대본, 대본과 대본이 부딪히는 곳을 찾는다. 표시만 하고 본문은 바꾸지 않는다.
 */
import type { Script } from './model';
import { allCards, charCardId, getFact, mentionsOf, sceneCardId, scenesOf, type Scene } from './notes';
import { clockLabel, hasDayChange, parseClocks, roughTime, stageMinutes, type Clock } from './time';
import { LEVEL_LABEL, addressees, analyzeVoice, classifySentence, splitSentences, type Level } from './voice';

export type ConflictRule = 'speech' | 'voice' | 'clock' | 'timeline';

export interface Conflict {
  id: string;
  rule: ConflictRule;
  /** 한 줄 요약 */
  title: string;
  /** 무엇이 어떻게 다른지 */
  detail: string;
  /** 근거 블록(누르면 워드 보기의 그 줄로) */
  evidence: string[];
  /** 같은 종류 안에서 먼저 보여 줄 순서(클수록 먼저). 평소 말투는 놀람도(비트) */
  score?: number;
}

export const RULE_LABEL: Record<ConflictRule, string> = { speech: '말투 설정', voice: '평소 말투', clock: '시각', timeline: '시간 순서' };

const SPEECH_LEVELS: Record<string, Level[]> = { 존댓말: ['formal', 'polite'], 반말: ['plain'] };
const quote = (t: string) => `“${t.length > 24 ? t.slice(0, 24) + '…' : t}”`;

export function findConflicts(s: Script): Conflict[] {
  const scenes = scenesOf(s);
  const cards = allCards(s, scenes);
  const name = (id: string | null | undefined) => s.chars.find((c) => c.id === id)?.name || '?';
  const sceneOfBlock = (id: string) => {
    const i = s.blocks.findIndex((b) => b.id === id);
    return scenes.find((sc) => i >= sc.start && i < sc.end);
  };
  const out: Conflict[] = [];
  const to = addressees(s);

  // FR-CF-01 말투 설정 vs 실제
  const setPairs = new Set<string>();
  for (const ch of s.chars) {
    const card = cards.find((n) => n.id === charCardId(ch.id))!;
    for (const f of card.facts) {
      const m = f.key.match(/^말투:(.+)$/);
      const want = SPEECH_LEVELS[f.value.trim()];
      if (!m || !want) continue;
      const other = m[1];
      setPairs.add(`${ch.id}>${other}`);
      const bad = new Map<string, { ids: string[]; quotes: string[]; levels: Set<Level> }>();
      for (const b of s.blocks) {
        if (b.type !== 'line' || b.charId !== ch.id || to.get(b.id) !== other) continue;
        for (const rs of splitSentences(b.text)) {
          const lv = classifySentence(rs);
          if (!lv || want.includes(lv)) continue;
          const sc = sceneOfBlock(b.id)!;
          const g = bad.get(sc.id) || { ids: [], quotes: [], levels: new Set<Level>() };
          if (!g.ids.includes(b.id)) g.ids.push(b.id);
          g.quotes.push(rs.text);
          g.levels.add(lv);
          bad.set(sc.id, g);
        }
      }
      for (const [sid, g] of bad) {
        const sc = scenes.find((x) => x.id === sid)!;
        out.push({
          id: `speech:${ch.id}>${other}:${sid}`,
          rule: 'speech',
          title: `${ch.name} → ${name(other)}: 설정은 ${f.value}인데 ${sc.short}에서 ${[...g.levels].map((l) => LEVEL_LABEL[l]).join('·')} ${g.quotes.length}문장`,
          detail: g.quotes.slice(0, 3).map(quote).join(', ') + (g.quotes.length > 3 ? ` 외 ${g.quotes.length - 3}문장` : ''),
          evidence: g.ids,
        });
      }
    }
  }

  // FR-CF-02 평소 말투에서 벗어남(상대별 분포, back-off). 말투를 설정한 쌍은 위에서 다뤘으니 뺀다.
  for (const f of analyzeVoice(s, { byAddressee: true }).flags) {
    if (f.addressee && setPairs.has(`${f.charId}>${f.addressee}`)) continue;
    const toWhom = f.byPair && f.addressee ? `${name(f.addressee)}에게는 평소` : '평소';
    out.push({
      id: `voice:${f.blockId}:${f.sentence}`,
      rule: 'voice',
      title: `${name(f.charId)}의 평소와 다른 말투`,
      detail: `${quote(f.sentence)}는 ${LEVEL_LABEL[f.level]}. ${toWhom} ${LEVEL_LABEL[f.usual]}이고, 이렇게 말할 확률은 ${Math.round(f.prob * 100)}% (놀람도 ${f.bits.toFixed(1)}비트)`,
      evidence: [f.blockId],
      score: f.bits,
    });
  }

  // FR-CF-03 같은 항목에 다른 시각. 카드 이름이 나온 블록의 시각(없고 "몇 시"를 물으면 바로 다음 대사의 시각)
  for (const card of cards.filter((n) => n.kind !== 'scene' && n.kind !== 'char')) {
    const seen: { clock: Clock; where: string; blockId?: string }[] = [];
    for (const f of card.facts) if (/시각|시간|몇\s*시|출발|도착/.test(f.key)) for (const c of parseClocks(f.value)) seen.push({ clock: c, where: `카드 ‘${f.key}’` });
    for (const m of mentionsOf(s, card, scenes)) {
      const sc = scenes.find((x) => x.id === m.sceneId)!;
      for (const id of m.blockIds) {
        const i = s.blocks.findIndex((b) => b.id === id);
        let clocks = parseClocks(s.blocks[i].text);
        let at = id;
        if (!clocks.length && /몇\s*시/.test(s.blocks[i].text)) {
          const next = s.blocks.slice(i + 1, sc.end).find((b) => b.type === 'line');
          if (next) {
            clocks = parseClocks(next.text);
            at = next.id;
          }
        }
        for (const c of clocks) seen.push({ clock: c, where: sc.short, blockId: at });
      }
    }
    const distinct = [...new Set(seen.map((x) => x.clock.minutes))];
    if (distinct.length >= 2)
      out.push({
        id: `clock:${card.id}`,
        rule: 'clock',
        title: `‘${card.title}’의 시각이 ${distinct.length}가지로 나와요`,
        detail: seen.map((x) => `${x.where}: ${x.clock.text}(${clockLabel(x.clock.minutes)})`).join(' / '),
        evidence: [...new Set(seen.map((x) => x.blockId).filter((x): x is string => !!x))],
      });
  }

  // FR-CF-04 같은 막 안에서 장면 시간이 거꾸로
  const timeOf = (sc: Scene) => {
    const fact = getFact(cards.find((n) => n.id === sceneCardId(sc.id)), '시간')?.value;
    const firstDir = s.blocks.slice(sc.start, sc.end).find((b) => b.type === 'dir')?.text || '';
    return roughTime(fact || '') || roughTime(sc.title) || roughTime(firstDir);
  };
  let prev: { sc: Scene; t: Clock } | null = null;
  for (const sc of scenes) {
    if (prev && prev.sc.act !== sc.act) prev = null;
    const t = timeOf(sc);
    if (!t) continue;
    const text = [sc.title, getFact(cards.find((n) => n.id === sceneCardId(sc.id)), '시간')?.value, s.blocks.slice(sc.start, sc.end).find((b) => b.type === 'dir')?.text].join(' ');
    if (prev && stageMinutes(t.minutes) < stageMinutes(prev.t.minutes) && !hasDayChange(text))
      out.push({
        id: `timeline:${prev.sc.id}>${sc.id}`,
        rule: 'timeline',
        title: `${prev.sc.short}보다 ${sc.short}의 시간이 앞서요`,
        detail: `${prev.sc.short}: ${prev.t.text}(${clockLabel(prev.t.minutes)}) → ${sc.short}: ${t.text}(${clockLabel(t.minutes)}). 다음 날이라면 장 제목이나 장면 카드 ‘시간’에 적어 주세요.`,
        evidence: [prev.sc.id, sc.id].filter((x) => x !== 'start'),
      });
    prev = { sc, t };
  }

  const ok = new Set(s.okConflicts || []);
  return out.filter((c) => !ok.has(c.id));
}

/** "의도한 변화"로 표시(FR-CF-05) */
export function markIntended(s: Script, id: string): void {
  s.okConflicts ||= [];
  if (!s.okConflicts.includes(id)) s.okConflicts.push(id);
}
