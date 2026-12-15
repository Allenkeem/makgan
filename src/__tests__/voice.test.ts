/** 말투 일관성 점검 1단계 (FR-AI-01 v1, 제안서 6.10) */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeVoice, classifySentence, klBits, splitSentences, type Level } from '../core/voice';
import { analyze, buildPlay } from '../core/importer';
import { sample } from '../core/sample';
import type { Script } from '../core/model';
import { counterIds } from './prototype';

const level = (t: string) => {
  const [s] = splitSentences(t);
  return s ? classifySentence(s) : null;
};
const fromText = (text: string, title = 't'): Script => {
  const a = analyze(text);
  return { title, ...buildPlay(a.L, a.cand.map((c) => c.name), counterIds()) };
};
const nameOf = (s: Script, id: string) => s.chars.find((c) => c.id === id)!.name;

describe('문장 나누기', () => {
  it('괄호 지시를 지우고 . ? ! … 줄바꿈으로 나눈다', () => {
    expect(splitSentences('그쪽도 이 분이에요? (웃음) 저는 삼 분인데.')).toEqual([
      { text: '그쪽도 이 분이에요', question: true },
      { text: '저는 삼 분인데', question: false },
    ]);
    expect(splitSentences('시계는 늘 정확해요.\n사람들이 늦는 거지…')).toHaveLength(2);
    expect(splitSentences('(침묵)')).toEqual([]);
  });

  it('큰따옴표 속 인용(극중극 대사)은 말하는 사람의 말투가 아니므로 뺀다', () => {
    expect(splitSentences('(대본을 읽으며) "할 말이 없으면 그냥 와도 된다."')).toEqual([]);
    expect(splitSentences('그분이 “괜찮다”고 하셨어요.')).toEqual([{ text: '그분이  고 하셨어요', question: false }]);
  });
});

describe('말투 판정', () => {
  const cases: [string, Level | null][] = [
    // 합쇼체
    ['방금 떠났습니다.', 'formal'],
    ['첫차는 다섯 시입니다.', 'formal'],
    ['정말입니까?', 'formal'],
    ['같이 갑시다.', 'formal'],
    ['잠시만 기다리십시오.', 'formal'],
    // 해요체
    ['방금 떠났어요.', 'polite'],
    ['안 끊겼죠?', 'polite'],
    ['저기요.', 'polite'],
    ['네.', 'polite'],
    // 반말
    ['사람들이 늦는 거지.', 'plain'],
    ['끊겼네.', 'plain'],
    ['빨리 나가라.', 'plain'],
    ['좀 살 것 같아.', 'plain'],
    ['연락해.', 'plain'],
    ['어디 가?', 'plain'],
    ['내가 할게.', 'plain'],
    ['응.', 'plain'],
    // 판정하지 않음: 명사 조각, 부사, 물음표 없는 -가/-니, 영문, 한 글자 감탄사
    ['이 분 차이로.', null],
    ['정확하게.', null],
    ['막차.', null],
    ['어머니.', null],
    ['그러니까, 세 시간 반.', null],
    ['OK.', null],
    ['아.', null],
  ];
  it.each(cases)('%s → %s', (t, want) => {
    expect(level(t)).toBe(want);
  });
});

describe('놀람도와 KL', () => {
  it('KL은 같은 분포면 0, 다르면 양수', () => {
    const p = { formal: 0.2, polite: 0.5, plain: 0.3 };
    expect(klBits(p, p)).toBe(0);
    expect(klBits(p, { formal: 0.6, polite: 0.2, plain: 0.2 })).toBeGreaterThan(0);
  });

  it('근거가 적으면 표시하지 않는다: 해요체 4번 뒤 반말 1번은 2.8비트 < 3', () => {
    const s = fromText(['가: 안녕하세요.', '가: 반가워요.', '가: 그래요.', '가: 좋아요.', '가: 그래.'].join('\n'));
    expect(analyzeVoice(s).flags).toEqual([]);
  });

  it('해요체 5번 뒤 반말 1번은 3비트(확률 1/8)로 표시', () => {
    const s = fromText(['가: 안녕하세요.', '가: 반가워요.', '가: 그래요.', '가: 좋아요.', '가: 맞아요.', '가: 그래.'].join('\n'));
    const [f] = analyzeVoice(s).flags;
    expect(f).toMatchObject({ sentence: '그래', level: 'plain', usual: 'polite' });
    expect(f.prob).toBeCloseTo(1 / 8);
    expect(f.bits).toBeCloseTo(3);
  });

  it('자기 자신은 분포에서 뺀다(leave-one-out): 대사가 하나뿐인 인물은 표시하지 않는다', () => {
    const s = fromText('가: 그래.\n나: 네.');
    expect(analyzeVoice(s).flags).toEqual([]);
  });

  it('본문을 바꾸지 않는다', () => {
    const s = sample(counterIds());
    const before = JSON.stringify(s);
    analyzeVoice(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('회귀 자료', () => {
  it('예시 대본 「막차」: 합쇼체 두 문장이 표시되고, 2막에서 반말로 바뀐 수진의 장별 변화', () => {
    const s = sample(counterIds());
    const r = analyzeVoice(s);
    const id = (n: string) => s.chars.find((c) => c.name === n)!.id;
    expect(r.profile[id('수진')]).toEqual({ formal: 0, polite: 29, plain: 12 }); // 따옴표 속 극중극 대사는 빠짐
    expect(r.profile[id('역무원')]).toEqual({ formal: 1, polite: 10, plain: 2 });
    expect(r.flags.map((f) => [nameOf(s, f.charId), f.sentence, f.level])).toEqual([
      ['역무원', '셔터 내립니다', 'formal'],
      ['경호', '감사합니다', 'formal'],
    ]);
    expect(r.drift.map((d) => [nameOf(s, d.charId), d.scene, d.rising])).toEqual([['수진', '2막 · 1장 — 새벽, 같은 파라솔', 'plain']]);
  });

  it('demo/voice-demo.txt: 역무원의 실수 한 줄과, 2장에서 반말로 바뀐 수진·경호', () => {
    const s = fromText(readFileSync(resolve(process.cwd(), 'demo/voice-demo.txt'), 'utf8'), '막차');
    const r = analyzeVoice(s);
    expect(r.flags.map((f) => [nameOf(s, f.charId), f.sentence, f.level, f.usual])).toEqual([
      ['역무원', '셔터 내리니까 빨리들 나가라', 'plain', 'formal'],
    ]);
    const drift = r.drift.map((d) => [nameOf(s, d.charId), d.scene, d.rising]);
    expect(drift).toEqual(
      expect.arrayContaining([
        ['수진', '2장 — 새벽 다섯 시, 역 앞 편의점', 'plain'],
        ['경호', '2장 — 새벽 다섯 시, 역 앞 편의점', 'plain'],
      ]),
    );
    for (const d of r.drift) expect(d.bits).toBeGreaterThanOrEqual(1);
  });
});
