/** 설정 노트(FR-NT)·질문 카드(FR-QS)·충돌 점검(FR-CF)·시간 표현 — 제안서 4.12, docs/design-notes.md */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze, buildPlay } from '../core/importer';
import { sample } from '../core/sample';
import type { Script } from '../core/model';
import { addNote, allCards, candidatesOf, charCardId, factLabel, getFact, mentionsOf, sceneCardId, scenesOf, setFact } from '../core/notes';
import { answerQuestion, dismissQuestion, josa, pickQuestions, ruleQuestions } from '../core/questions';
import { findConflicts, markIntended } from '../core/conflicts';
import { hasDayChange, hasTimeWord, hasWeatherWord, parseClocks, roughTime, sinoNumber, stageMinutes } from '../core/time';
import { addressees, analyzeVoice } from '../core/voice';
import { counterIds } from './prototype';

const demo = (): Script => {
  const a = analyze(readFileSync(resolve(process.cwd(), 'demo/makcha-demo.txt'), 'utf8'));
  return { title: '막차', ...buildPlay(a.L, a.cand.map((c) => c.name), counterIds()) };
};
const id = (s: Script, name: string) => s.chars.find((c) => c.name === name)!.id;

describe('시간·날씨 표현', () => {
  it('한자어 수', () => {
    expect([sinoNumber('오'), sinoNumber('십오'), sinoNumber('삼십'), sinoNumber('이십팔'), sinoNumber('45'), sinoNumber('사과')]).toEqual([5, 15, 30, 28, 45, null]);
  });
  it.each([
    ['다섯 시 삼십 분입니다', 5 * 60 + 30],
    ['새벽 5시 반', 5 * 60 + 30],
    ['밤 열한 시', 23 * 60],
    ['오후 두 시 십오 분', 14 * 60 + 15],
    ['저녁 일곱 시', 19 * 60],
    ['밤 열두 시', 0],
    ['자정 무렵', 0],
    ['정오', 12 * 60],
  ])('%s → %i분', (t, m) => {
    expect(parseClocks(t)[0].minutes).toBe(m);
  });
  it('시간 길이·다른 낱말은 시각이 아니다', () => {
    for (const t of ['세 시간 반', '한 시간 남았어', '시계는 정확해요', '그네 시소', '다시 시작'] ) expect(parseClocks(t)).toEqual([]);
  });
  it('대략 시간, 무대의 하루(오전 6시 시작), 날 바뀜', () => {
    expect(roughTime('새벽, 편의점')!.minutes).toBe(240);
    expect(roughTime('역 앞 편의점')).toBeNull();
    expect(stageMinutes(0)).toBeGreaterThan(stageMinutes(23 * 60)); // 자정은 밤 11시보다 뒤
    expect(stageMinutes(5 * 60)).toBeGreaterThan(stageMinutes(0)); // 새벽 5시는 자정보다 뒤
    expect(hasDayChange('다음 날 밤')).toBe(true);
    expect(hasDayChange('2년 후')).toBe(true);
    expect(hasDayChange('오후 세 시')).toBe(false);
  });
  it('날씨·시간 말', () => {
    expect(hasWeatherWord('비가 그친 직후')).toBe(true);
    expect(hasWeatherWord('눈이 온다')).toBe(true);
    expect(hasWeatherWord('눈물을 훔친다')).toBe(false);
    expect(hasWeatherWord('텅 빈 승강장')).toBe(false);
    expect(hasTimeWord('자정 무렵, 승강장')).toBe(true);
    expect(hasTimeWord('역 앞 편의점 파라솔')).toBe(false);
  });
});

describe('설정 노트', () => {
  it('장면 나누기: 장 제목 기준, 내용 없는 막 구간은 뺀다', () => {
    const sc = scenesOf(sample(counterIds()));
    expect(sc.map((x) => [x.short, x.act])).toEqual([['1막 1장', '1막'], ['1막 2장', '1막'], ['2막 1장', '2막'], ['2막 2장', '2막']]); // 막이 둘 이상이면 막을 붙임
  });

  it('인물·장면은 가상 카드로 늘 있고, 사실을 적을 때 저장된다', () => {
    const s = sample(counterIds());
    const cards = allCards(s);
    expect(cards.map((c) => c.kind)).toEqual(['char', 'char', 'char', 'char', 'scene', 'scene', 'scene', 'scene']);
    expect(s.notes).toBeUndefined();
    setFact(s, cards[0], '원하는 것', '집에 가고 싶다');
    expect(s.notes).toHaveLength(1);
    expect(getFact(allCards(s)[0], '원하는 것')?.value).toBe('집에 가고 싶다');
    setFact(s, allCards(s)[0], '원하는 것', ''); // 빈 값은 지움
    expect(allCards(s)[0].facts).toEqual([]);
  });

  it('인물 이름을 바꿔도 카드와 두 인물 사이의 사실이 따라간다', () => {
    const s = sample(counterIds());
    const [su, gy] = [id(s, '수진'), id(s, '경호')];
    setFact(s, allCards(s).find((c) => c.id === charCardId(su))!, `말투:${gy}`, '존댓말');
    s.chars.find((c) => c.id === gy)!.name = '경민';
    expect(factLabel(s, `말투:${gy}`)).toBe('말투 → 경민');
    expect(allCards(s).find((c) => c.id === charCardId(gy))!.title).toBe('경민');
  });

  it('후보: 장 제목에서 장소(별칭 포함), 지문에서 소품. 중복·인물·흔한 말은 뺀다', () => {
    const c = candidatesOf(demo());
    expect(c.map((x) => x.title)).toEqual(['지하철 종착역 승강장', '벤치', '캐리어', '계단', '역 앞 편의점', '컵라면']);
    expect(c[0]).toMatchObject({ kind: 'place', aliases: ['승강장'], count: 4 }) // 1장 제목·지문, 3장 제목·지문;
  });

  it('후보: "하나씩"(차례로)은 개수가 아니라서 "형광등이"를 잡지 않는다', () => {
    const c = candidatesOf(sample(counterIds())).map((x) => x.title);
    expect(c).toContain('형광등');
    expect(c).not.toContain('형광등이');
  });

  it('자동 연결: 카드 이름이 나오는 블록을 장면별로. 인물은 자기 대사를 빼고', () => {
    const s = demo();
    const card = addNote(s, 'place', '지하철 종착역 승강장', ['승강장']);
    expect(mentionsOf(s, card).map((m) => m.blockIds.length)).toEqual([2, 2]);
    expect(mentionsOf(s, allCards(s).find((c) => c.title === '경호')!).map((m) => m.blockIds.length)).toEqual([1, 1]); // 지문에만
  });
});

describe('질문 카드', () => {
  it('「막차」 예시: 장면 빈칸·인물·두 인물 사이 질문이 나온다', () => {
    const ids = ruleQuestions(sample(counterIds())).map((q) => q.id.split(':')[0]);
    expect(new Set(ids)).toEqual(new Set(['weather', 'time', 'gap', 'goal', 'exit', 'relation', 'names', 'speech']));
  });

  it('지금 장면 먼저, 종류가 겹치지 않게 3개', () => {
    const s = sample(counterIds());
    const two = scenesOf(s)[1].id;
    const qs = pickQuestions(s, two);
    expect(qs.map((q) => q.text)).toEqual([
      '1막 2장 역 앞 편의점 파라솔 — 바깥 날씨와 계절은 어떤가요?',
      '수진은 무엇을 원하나요? 무엇이 그걸 막고 있나요?',
      '수진과 경호는 어떤 사이인가요? 오늘 처음 만났나요?',
    ]);
    expect(new Set(qs.map((q) => q.rule)).size).toBe(3);
  });

  it('답하면 카드에 저장되고(두 인물이면 양쪽에) 그 질문은 사라진다', () => {
    const s = sample(counterIds());
    const q = ruleQuestions(s).find((x) => x.rule === 'relation' && x.text.startsWith('수진과 경호'))!;
    answerQuestion(s, q, '오늘 처음 만난 사이');
    const [su, gy] = [id(s, '수진'), id(s, '경호')];
    const cards = allCards(s);
    expect(getFact(cards.find((c) => c.id === charCardId(su)), `관계:${gy}`)).toMatchObject({ value: '오늘 처음 만난 사이', from: 'answer' });
    expect(getFact(cards.find((c) => c.id === charCardId(gy)), `관계:${su}`)?.value).toBe('오늘 처음 만난 사이');
    expect(ruleQuestions(s).some((x) => x.id === q.id)).toBe(false);
    expect(s.qa!.answered).toBe(1);
  });

  it('"필요 없어요"는 다시 묻지 않는다', () => {
    const s = sample(counterIds());
    const q = ruleQuestions(s)[0];
    dismissQuestion(s, q);
    expect(ruleQuestions(s).some((x) => x.id === q.id)).toBe(false);
  });

  it('날씨를 답하면 그 장면의 날씨 질문은 끝난다', () => {
    const s = sample(counterIds());
    const one = scenesOf(s)[0];
    setFact(s, allCards(s).find((c) => c.id === sceneCardId(one.id))!, '날씨', '늦가을, 비');
    expect(ruleQuestions(s).some((q) => q.id === `weather:${one.id}`)).toBe(false);
  });

  it('조사', () => {
    expect([josa('수진', '은', '는'), josa('경호', '은', '는'), josa('역무원', '과', '와')]).toEqual(['수진은', '경호는', '역무원과']);
  });

  it('질문은 대본을 바꾸지 않는다', () => {
    const s = sample(counterIds());
    const before = JSON.stringify(s.blocks);
    pickQuestions(s, null);
    expect(JSON.stringify(s.blocks)).toBe(before);
  });
});

describe('충돌 점검 (demo/makcha-demo.txt)', () => {
  it('말한 상대: 같은 장면에서 직전에 말한 다른 인물(없으면 바로 뒤)', () => {
    const s = demo();
    const to = addressees(s);
    const first = s.blocks.find((b) => b.type === 'line')!; // 수진 "저기요…"
    expect(to.get(first.id)).toBe(id(s, '역무원'));
  });

  it('설정 전: 역무원의 평소와 다른 말투(상대별 분포), 시간 순서', () => {
    const cs = findConflicts(demo());
    expect(cs.map((c) => c.rule)).toEqual(['voice', 'timeline']);
    expect(cs[0].detail).toContain('수진에게는 평소 합쇼체');
    expect(cs[1].title).toBe('2장보다 3장의 시간이 앞서요');
  });

  it('설정 후: 말투 설정과 다른 대사, 같은 항목의 다른 시각', () => {
    const s = demo();
    addNote(s, 'prop', '첫차');
    const q = ruleQuestions(s).find((x) => x.id === `speech:${id(s, '수진')}>${id(s, '경호')}`)!;
    answerQuestion(s, q, '존댓말');
    const cs = findConflicts(s);
    expect(cs.map((c) => c.rule)).toEqual(['speech', 'voice', 'clock', 'timeline']);
    expect(cs[0].title).toBe('수진 → 경호: 설정은 존댓말인데 2장에서 반말 3문장');
    expect(cs[2].detail).toBe('1장: 다섯 시 삼십 분(5:30) / 2장: 다섯 시(5:00)');
  });

  it('"다음 날"을 적거나 "의도한 변화"로 표시하면 사라진다', () => {
    const s = demo();
    const three = scenesOf(s)[2];
    setFact(s, allCards(s).find((c) => c.id === sceneCardId(three.id))!, '시간', '다음 날 밤 열한 시');
    expect(findConflicts(s).map((c) => c.rule)).toEqual(['voice']);
    markIntended(s, findConflicts(s)[0].id);
    expect(findConflicts(s)).toEqual([]);
  });

  it('상대별 분포는 기본값이 꺼져 있다(인물별 보기의 기존 동작 유지)', () => {
    const s = sample(counterIds());
    expect(analyzeVoice(s).flags.every((f) => !f.byPair)).toBe(true);
  });
});
