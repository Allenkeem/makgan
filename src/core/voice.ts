/**
 * 말투 일관성 점검 1단계 (FR-AI-01 v1, 제안서 6.10).
 *
 * 대본 안에서 각 인물이 쓴 문장의 말투(화계) 분포를 세고, 그 분포에서 드문 문장을 찾는다.
 *  - 말투: 문장 끝 어미로 합쇼체 / 해요체 / 반말 중 하나. 판정할 수 없는 문장(명사 조각 등)은 뺀다.
 *  - 놀람도(self-information) = −log₂ P(말투 | 인물). 2강 정보 이론.
 *    점수를 매기는 문장 자신은 분포에서 뺀다(leave-one-out): 자기 자신으로 자기를 평가하지 않기 위해.
 *    확률은 라플라스(+1) 평활화: 처음 보는 말투도 확률이 0이 되지 않게.
 *  - 장별 말투 변화 = KL(그 장의 분포 ‖ 나머지 장의 분포), 단위 비트. 2강·5강 KL divergence.
 * 본문은 절대 바꾸지 않는다. 표시만 하고 판단은 작가가 한다.
 */
import { charById, type Script } from './model';

export type Level = 'formal' | 'polite' | 'plain';
export const LEVELS: readonly Level[] = ['formal', 'polite', 'plain'];
export const LEVEL_LABEL: Record<Level, string> = { formal: '합쇼체', polite: '해요체', plain: '반말' };

export type Counts = Record<Level, number>;
const zero = (): Counts => ({ formal: 0, polite: 0, plain: 0 });
const total = (c: Counts) => c.formal + c.polite + c.plain;

/* ── 한글 음절 분해 ── */
const isSyllable = (ch: string | undefined) => !!ch && ch >= '가' && ch <= '힣';
/** 받침 번호(0 = 없음). ㄹ = 8, ㅂ = 17 */
const jong = (ch: string | undefined) => (isSyllable(ch) ? (ch!.charCodeAt(0) - 0xac00) % 28 : -1);
const JONG_RIEUL = 8;
const JONG_BIEUP = 17;

export interface RawSentence {
  /** 끝 문장부호를 뗀 본문 */
  text: string;
  /** 물음표로 끝났는지 */
  question: boolean;
}

/**
 * 괄호 속 지시(웃음 등)와 큰따옴표 속 인용(극중극 대사·남의 말 옮기기)을 지우고
 * . ? ! … 와 줄바꿈으로 문장을 나눈다. 인용은 말하는 사람 자신의 말투가 아니기 때문이다(2026-12-15).
 */
export function splitSentences(text: string): RawSentence[] {
  const out: RawSentence[] = [];
  const clean = text.replace(/[(（][^)）]*[)）]/g, ' ').replace(/["“][^"”]*["”]/g, ' ');
  for (const m of clean.matchAll(/[^.?!…\n]+[.?!…]*/g)) {
    const raw = m[0];
    const body = raw.replace(/[.?!…~\-—\s"'“”‘’」』]+$/u, '').trim();
    if (body) out.push({ text: body, question: raw.includes('?') });
  }
  return out;
}

const PLAIN_ANY = new Set([...'다냐자라지야네군래대데어아해봐줘돼놔와워둬마든렴응']);
const PLAIN_QUESTION = new Set([...'니나까가고']);

/**
 * 문장 끝 어미로 말투를 판정한다. 모르면 null.
 * 합쇼체: -ㅂ니다/-ㅂ니까/-ㅂ시다/-시오.  해요체: -요/-죠, "네"/"예".
 * 반말: 해체·해라체의 흔한 끝 음절. -니/-나/-까/-가/-고는 물음표가 있을 때만(명사 오인 방지).
 *       -게/-걸은 앞 음절에 ㄹ 받침이 있을 때만(할게/할걸, 부사 "정확하게"와 구분).
 */
export function classifySentence(s: RawSentence): Level | null {
  const t = s.text;
  const chars = [...t];
  const last = chars.at(-1);
  const prev = chars.at(-2);
  const prev2 = chars.at(-3);
  if (!isSyllable(last)) return null;
  if (chars.length === 1) return last === '네' || last === '예' ? 'polite' : last === '응' ? 'plain' : null;
  if (last === '요' || last === '죠') return 'polite';
  if ((last === '다' || last === '까') && prev === '니' && jong(prev2) === JONG_BIEUP) return 'formal';
  if (last === '다' && prev === '시' && jong(prev2) === JONG_BIEUP) return 'formal';
  if (last === '오' && prev === '시') return 'formal';
  if ((last === '게' || last === '걸') && jong(prev) === JONG_RIEUL) return 'plain';
  if (PLAIN_ANY.has(last!)) return 'plain';
  if (s.question && PLAIN_QUESTION.has(last!)) return 'plain';
  return null;
}

export interface VoiceOptions {
  /** 라플라스 평활화 값 */
  alpha: number;
  /** 이 비트 이상이면 "말투 다름"으로 표시 */
  threshold: number;
  /** 장별 변화 KL이 이 비트 이상이면 표시 */
  driftThreshold: number;
  /** 장별 변화를 재려면 그 장과 나머지 장에 각각 판정된 문장이 이만큼은 있어야 한다 */
  minSceneSentences: number;
  /**
   * 상대별 분포(FR-CF-02). 켜면 P(말투 | 인물, 상대)를 쓰고, 그 상대에게 한 문장(자기 제외)이
   * minPairSentences보다 적으면 인물 전체 분포로 물러선다(back-off).
   */
  byAddressee: boolean;
  minPairSentences: number;
}
export const DEFAULT_VOICE: VoiceOptions = { alpha: 1, threshold: 3, driftThreshold: 1, minSceneSentences: 3, byAddressee: false, minPairSentences: 5 };

export interface VoiceFlag {
  blockId: string;
  charId: string;
  sentence: string;
  level: Level;
  /** 이 문장을 뺀 나머지로 추정한 P(말투 | 인물) */
  prob: number;
  /** 놀람도 −log₂ prob */
  bits: number;
  /** 그 인물의(상대별이면 그 상대에게의) 가장 흔한 말투 */
  usual: Level;
  /** 말한 상대(같은 장면에서 직전에 말한 다른 인물) */
  addressee: string | null;
  /** 상대별 분포로 판단했으면 true, 인물 전체 분포로 물러섰으면 false */
  byPair: boolean;
}

export interface VoiceDrift {
  charId: string;
  /** 인물별 보기의 머리글과 같은 "막 · 장" 문자열 */
  scene: string;
  bits: number;
  /** 이 장에서 확률이 가장 많이 늘어난 말투 */
  rising: Level;
  sceneCounts: Counts;
  restCounts: Counts;
}

export interface VoiceReport {
  /** 인물별 판정된 문장 수 */
  profile: Record<string, Counts>;
  flags: VoiceFlag[];
  drift: VoiceDrift[];
}

const smooth = (c: Counts, a: number): Record<Level, number> => {
  const n = total(c) + a * LEVELS.length;
  return { formal: (c.formal + a) / n, polite: (c.polite + a) / n, plain: (c.plain + a) / n };
};

/** KL(P ‖ Q), 비트 */
export function klBits(p: Record<Level, number>, q: Record<Level, number>): number {
  return LEVELS.reduce((s, l) => s + (p[l] > 0 ? p[l] * Math.log2(p[l] / q[l]) : 0), 0);
}

export const mostCommon = (c: Counts): Level =>
  LEVELS.reduce((best, l) => (c[l] > c[best] ? l : best), 'polite' as Level);

export function analyzeVoice(s: Script, options: Partial<VoiceOptions> = {}): VoiceReport {
  const o = { ...DEFAULT_VOICE, ...options };
  // 1) 대사마다 문장을 나누고 말투를 판정, 장 머리글과 함께 모은다
  type Item = { blockId: string; charId: string; scene: string; sentence: string; level: Level; addressee: string | null };
  const items: Item[] = [];
  const to = addressees(s);
  let act = '';
  let scene = '';
  for (const b of s.blocks) {
    if (b.type === 'act') {
      act = b.text;
      scene = '';
    } else if (b.type === 'scene') scene = b.text;
    else if (b.type === 'line' && b.charId && charById(s, b.charId)) {
      const head = [act, scene].filter(Boolean).join(' · ');
      for (const rs of splitSentences(b.text)) {
        const level = classifySentence(rs);
        if (level) items.push({ blockId: b.id, charId: b.charId, scene: head, sentence: rs.text, level, addressee: to.get(b.id) ?? null });
      }
    }
  }

  // 2) 인물별 분포
  const profile: Record<string, Counts> = {};
  for (const it of items) (profile[it.charId] ||= zero())[it.level]++;
  const pairProfile: Record<string, Counts> = {};
  for (const it of items) if (it.addressee) (pairProfile[it.charId + '>' + it.addressee] ||= zero())[it.level]++;

  // 3) 문장별 놀람도(leave-one-out). 상대별이면 그 상대에게 한 문장이 충분할 때만 상대별 분포
  const flags: VoiceFlag[] = [];
  for (const it of items) {
    let c = { ...profile[it.charId] };
    let byPair = false;
    const pc = o.byAddressee && it.addressee ? pairProfile[it.charId + '>' + it.addressee] : undefined;
    if (pc && total(pc) - 1 >= o.minPairSentences) {
      c = { ...pc };
      byPair = true;
    }
    c[it.level]--;
    const prob = smooth(c, o.alpha)[it.level];
    const bits = -Math.log2(prob);
    if (bits >= o.threshold)
      flags.push({ blockId: it.blockId, charId: it.charId, sentence: it.sentence, level: it.level, prob, bits, usual: mostCommon(c), addressee: it.addressee, byPair });
  }

  // 4) 장별 변화: KL(그 장 ‖ 나머지)
  const drift: VoiceDrift[] = [];
  const byCharScene = new Map<string, Counts>();
  for (const it of items) {
    const k = it.charId + '\u0000' + it.scene;
    const c = byCharScene.get(k) || zero();
    c[it.level]++;
    byCharScene.set(k, c);
  }
  for (const [k, sceneCounts] of byCharScene) {
    const [charId, sceneName] = k.split('\u0000');
    const all = profile[charId];
    const restCounts: Counts = {
      formal: all.formal - sceneCounts.formal,
      polite: all.polite - sceneCounts.polite,
      plain: all.plain - sceneCounts.plain,
    };
    if (total(sceneCounts) < o.minSceneSentences || total(restCounts) < o.minSceneSentences) continue;
    const p = smooth(sceneCounts, o.alpha);
    const q = smooth(restCounts, o.alpha);
    const bits = klBits(p, q);
    if (bits >= o.driftThreshold) {
      const rising = LEVELS.reduce((best, l) => (p[l] - q[l] > p[best] - q[best] ? l : best), 'plain' as Level);
      drift.push({ charId, scene: sceneName, bits, rising, sceneCounts, restCounts });
    }
  }
  return { profile, flags, drift };
}

/**
 * 대사마다 말한 상대: 같은 장면에서 직전에 말한 다른 인물, 없으면 바로 뒤에 말하는 다른 인물.
 * 두 사람이 주고받는 장면에서는 대체로 맞고, 여럿이 말하는 장면에서는 근사치다.
 */
export function addressees(s: Script): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const isBreak = (t: string) => t === 'scene' || t === 'act';
  s.blocks.forEach((b, i) => {
    if (b.type !== 'line' || !b.charId) return;
    let who: string | null = null;
    for (let j = i - 1; j >= 0 && !isBreak(s.blocks[j].type); j--) {
      const x = s.blocks[j];
      if (x.type === 'line' && x.charId && x.charId !== b.charId) {
        who = x.charId;
        break;
      }
    }
    for (let j = i + 1; !who && j < s.blocks.length && !isBreak(s.blocks[j].type); j++) {
      const x = s.blocks[j];
      if (x.type === 'line' && x.charId && x.charId !== b.charId) who = x.charId;
    }
    out.set(b.id, who);
  });
  return out;
}
