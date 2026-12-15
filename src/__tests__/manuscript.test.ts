/** 원고지 배치 (제안서 6.6, FR-LN-02, FR-VW-02)와 분량 (6.7, FR-LN-01~05) */
import { describe, expect, it } from 'vitest';
import { gwLines, paginate, sheetCount } from '../core/manuscript';
import { charStats, classify, metrics } from '../core/metrics';
import { sample } from '../core/sample';
import type { Block, Script } from '../core/model';

const chars = [
  { id: 'a', name: '수진', color: '#000' },
  { id: 'b', name: '여섯글자이름', color: '#000' },
];
const S = (blocks: Omit<Block, 'id'>[], title = '막차'): Script => ({
  title,
  chars,
  blocks: blocks.map((b, i) => ({ id: 'x' + i, ...b })),
});
/** 줄을 20칸 문자열로 보기 쉽게: 빈칸은 '_', 공백 글자가 들어간 칸은 ' ' */
const show = (s: Script) => gwLines(s).map((r) => r.map((c) => c || '_').join(''));

describe('gwLines', () => {
  it('제목은 첫 줄 가운데, 다음에 빈 줄', () => {
    const L = show(S([]));
    expect(L).toEqual(['_________막차_________', '____________________']);
  });

  it('제목이 없으면 "제목 없음"', () => {
    expect(show(S([], ''))[0]).toBe('_______제목 없음________');
  });

  it('대사: "인물명 대사", 넘어간 줄은 (이름 길이 + 2)번째 칸부터', () => {
    const L = show(S([{ type: 'line', charId: 'a', text: '가'.repeat(17) + '나다' }]));
    expect(L[2]).toBe('수진 ' + '가'.repeat(17));
    expect(L[3]).toBe('___나다' + '_'.repeat(15));
  });

  it('이름이 길어도 들여쓰기는 최대 6번째 칸', () => {
    const L = show(S([{ type: 'line', charId: 'b', text: '가'.repeat(13) + '나' }]));
    expect(L[3].indexOf('나')).toBe(5);
  });

  it('화자가 없으면 "?"', () => {
    expect(show(S([{ type: 'line', charId: null, text: '안녕' }]))[2]).toMatch(/^\? 안녕_/);
  });

  it('줄 끝을 넘친 닫는 문장부호는 마지막 칸에 함께 넣는다', () => {
    const L = gwLines(S([{ type: 'line', charId: 'a', text: '가'.repeat(17) + '.」' }]));
    expect(L).toHaveLength(3);
    expect(L[2][19]).toBe('가.」');
  });

  it('넘어간 줄 맨 앞의 공백은 버린다', () => {
    const L = show(S([{ type: 'line', charId: 'a', text: '가'.repeat(17) + '  나' }]));
    expect(L[3]).toBe('___나' + '_'.repeat(16));
  });

  it('직접 넣은 줄바꿈은 들여쓰기 위치에서 새 줄로', () => {
    const L = show(S([{ type: 'line', charId: 'a', text: '첫줄\n 둘째' }]));
    expect(L.slice(2)).toEqual(['수진 첫줄' + '_'.repeat(15), '___둘째' + '_'.repeat(15)]);
  });

  it('지문은 괄호로 감싸 2번째 칸부터, 넘어가도 2번째 칸부터 (지문 안 줄바꿈은 공백으로)', () => {
    const L = show(S([{ type: 'dir', text: '가'.repeat(19) + '\n나' }]));
    expect(L[2]).toBe('_(' + '가'.repeat(18));
    expect(L[3]).toBe('_가 나)' + '_'.repeat(15));
  });

  it('막은 앞뒤 빈 줄과 가운데 정렬, 장은 앞에 빈 줄과 2번째 칸부터', () => {
    const L = show(S([{ type: 'line', charId: 'a', text: '안녕' }, { type: 'act', text: '2막' }, { type: 'scene', text: '1장' }]));
    expect(L).toEqual([
      '_________막차_________',
      '____________________',
      '수진 안녕' + '_'.repeat(15),
      '____________________',
      '_________2막_________',
      '____________________',
      '_1장' + '_'.repeat(17),
    ]);
  });

  it('서로게이트 쌍(이모지)도 한 칸', () => {
    const L = gwLines(S([{ type: 'line', charId: 'a', text: '😀' }]));
    expect(L[2][3]).toBe('😀');
  });
});

describe('매수와 쪽 나누기', () => {
  it('매수 = 올림(줄 수 / 10), 최소 1매', () => {
    const row = () => Array(20).fill('');
    expect(sheetCount([])).toBe(1);
    expect(sheetCount(Array.from({ length: 10 }, row))).toBe(1);
    expect(sheetCount(Array.from({ length: 11 }, row))).toBe(2);
  });

  it('마지막 쪽은 빈 줄로 채워 10줄', () => {
    const pages = paginate(gwLines(S([{ type: 'line', charId: 'a', text: '안녕' }])));
    expect(pages).toHaveLength(1);
    expect(pages[0]).toHaveLength(10);
    expect(pages[0][9].every((c) => c === '')).toBe(true);
  });

  it('예시 대본 「막차」의 원고지 배치는 바뀌지 않는다', () => {
    const L = gwLines(sample());
    expect(L).toHaveLength(207);
    expect(sheetCount(L)).toBe(21);
  });
});

describe('metrics', () => {
  const s = S([
    { type: 'line', charId: 'a', text: '안녕 (웃음) 반가워' },
    { type: 'dir', text: '조용\n히' },
  ]);

  it('글자 수: 대사는 "인물명 " 포함, 줄바꿈 제외 / 공백 제외', () => {
    const m = metrics(s);
    expect(m.all).toBe(14 + 3);
    expect(m.nows).toBe(11 + 3);
  });

  it('공연 시간: 대사에서 괄호 지시와 공백을 뺀 글자 ÷ 분당 글자 수', () => {
    expect(metrics(s).min).toBeCloseTo(5 / 250);
    expect(metrics({ ...s, cfg: { cpm: 5 } }).min).toBe(1);
  });

  it('구분: 단막 < short ≤ 중막 < long ≤ 장막', () => {
    const cfg = { cpm: 250, short: 60, long: 90 };
    expect(classify(59.9, cfg)).toBe('단막극');
    expect(classify(60, cfg)).toBe('중막극');
    expect(classify(89.9, cfg)).toBe('중막극');
    expect(classify(90, cfg)).toBe('장막극');
  });

  it('인물별 비중: 대사 수와 공백 제외 글자 수', () => {
    expect(charStats(s)).toEqual({ a: { count: 1, len: 9 } });
  });
});
