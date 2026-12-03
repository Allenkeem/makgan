/** 블록 편집 (6.1 상태 머신, FR-BO-*), 콜론 입력 (6.4, FR-SP-03), 되돌리기·저장 */
import { beforeEach, describe, expect, it } from 'vitest';
import { detectColon, resolveName } from '../core/colon';
import {
  applyColon, applyPick, assignNth, canMove, checkRename, hasLines, insertBlock, mergeIntoPrev, moveBlock,
  pressEnter, toggleLineDir,
} from '../core/editor';
import { History } from '../core/history';
import { loadScript, saveScript } from '../core/storage';
import { PALETTE, STORAGE_KEY, type Script } from '../core/model';
import { counterIds } from './prototype';

let s: Script;
const gen = counterIds();
beforeEach(() => {
  s = {
    title: 't',
    chars: [
      { id: 'A', name: '수진', color: PALETTE[0] },
      { id: 'B', name: '경호', color: PALETTE[1] },
    ],
    blocks: [
      { id: 'act', type: 'act', text: '1막' },
      { id: 'sc', type: 'scene', text: '1장' },
      { id: 'l1', type: 'line', charId: 'A', text: '안녕' },
      { id: 'l2', type: 'line', charId: 'B', text: '응' },
    ],
  };
});
const types = () => s.blocks.map((b) => b.type);

describe('detectColon', () => {
  it('맨 앞 "이름:"을 방금 입력했을 때', () => {
    expect(detectColon('수진:', 3, 3)).toEqual({ name: '수진', rest: '' });
    expect(detectColon('수진： 안녕', 3, 3)).toEqual({ name: '수진', rest: '안녕' });
    expect(detectColon(' 수진 :', 5, 5)).toEqual({ name: '수진', rest: '' });
  });

  it('문장 중간의 콜론, 선택 영역, 긴 이름은 무시', () => {
    expect(detectColon('지금 수진:', 6, 6)).toBeNull();
    expect(detectColon('수진:', 3, 2)).toBeNull();
    expect(detectColon('수진: 안녕', 5, 5)).toBeNull();
    expect(detectColon('가'.repeat(13) + ':', 14, 14)).toBeNull();
    expect(detectColon(':', 1, 1)).toBeNull();
  });

  it('정확한 일치 → 유일한 앞부분 일치 → 없음', () => {
    expect(resolveName(s.chars, '수진')?.id).toBe('A');
    expect(resolveName(s.chars, '수')?.id).toBe('A');
    s.chars.push({ id: 'C', name: '수아', color: '' });
    expect(resolveName(s.chars, '수')).toBeNull(); // 모호하면 새 인물(로드맵 5에서 선택지로 바꿀 예정)
  });

  it('applyColon: 없는 이름이면 새 인물을 다음 색으로 등록', () => {
    const b = s.blocks[3];
    const c = applyColon(s, b, { name: '역무원', rest: '방금' }, gen);
    expect(c).toMatchObject({ name: '역무원', color: PALETTE[2] });
    expect(b).toMatchObject({ type: 'line', charId: c.id, text: '방금' });
  });
});

describe('Enter', () => {
  it('대사 끝에서 Enter: 새 대사, 화자는 교대 규칙', () => {
    const f = pressEnter(s, 3, '응', 1, 1, gen);
    expect(s.blocks[4]).toMatchObject({ id: f.id, type: 'line', charId: 'A', text: '' });
  });

  it('커서에서 나눈다', () => {
    pressEnter(s, 2, '안녕하세요', 2, 2, gen);
    expect(s.blocks[2].text).toBe('안녕');
    expect(s.blocks[3].text).toBe('하세요');
  });

  it('빈 대사에서 Enter는 지문으로', () => {
    s.blocks[3].text = '';
    pressEnter(s, 3, '', 0, 0, gen);
    expect(types()).toEqual(['act', 'scene', 'line', 'dir']);
  });

  it('막에서 Enter → 장, 장에서 Enter → 지문', () => {
    pressEnter(s, 0, '1막', 2, 2, gen);
    expect(s.blocks[1]).toMatchObject({ type: 'scene', text: '' });
    expect(s.blocks[0].text).toBe('1막');
    pressEnter(s, 2, '1장', 2, 2, gen);
    expect(s.blocks[3].type).toBe('dir');
  });
});

describe('그 밖의 블록 조작', () => {
  it('Alt+N: N번째 인물로, 없는 번호는 무시', () => {
    expect(assignNth(s, 2, 2)).toBe(true);
    expect(s.blocks[2].charId).toBe('B');
    expect(assignNth(s, 2, 3)).toBe(false);
  });

  it('Tab: 대사 → 지문 → 대사(원래 화자 유지)', () => {
    toggleLineDir(s, 3);
    expect(s.blocks[3].type).toBe('dir');
    toggleLineDir(s, 3);
    expect(s.blocks[3]).toMatchObject({ type: 'line', charId: 'B' });
  });

  it('Tab: 화자 없는 지문 → 대사는 앞 블록 기준 제안값', () => {
    s.blocks.push({ id: 'd', type: 'dir', text: '' });
    toggleLineDir(s, 4);
    expect(s.blocks[4].charId).toBe('A');
  });

  it('맨 앞 Backspace: 앞 블록에 이어 붙이고 커서는 이음매', () => {
    expect(mergeIntoPrev(s, 3)).toEqual({ id: 'l1', caret: 2 });
    expect(s.blocks.map((b) => b.text)).toEqual(['1막', '1장', '안녕응']);
  });

  it('Alt+↑/↓: 끝에서는 움직이지 않는다', () => {
    expect(canMove(s, 0, -1)).toBe(false);
    expect(canMove(s, 3, 1)).toBe(false);
    moveBlock(s, 3, -1);
    expect(s.blocks.map((b) => b.id)).toEqual(['act', 'sc', 'l2', 'l1']);
  });

  it('도구 막대: 현재 블록 뒤, 없으면 맨 끝에', () => {
    insertBlock(s, 1, 'dir', gen);
    expect(types()).toEqual(['act', 'scene', 'dir', 'line', 'line']);
    const nb = insertBlock(s, -1, 'line', gen);
    expect(s.blocks.at(-1)).toBe(nb);
    expect(nb.charId).toBe('A');
  });

  it('선택 창: 인물 또는 지문', () => {
    applyPick(s.blocks[2], 'dir');
    expect(s.blocks[2].type).toBe('dir');
    applyPick(s.blocks[2], 'B');
    expect(s.blocks[2]).toMatchObject({ type: 'line', charId: 'B' });
  });

  it('인물 이름 바꾸기: 빈 이름·같은 이름·중복 거부', () => {
    const c = s.chars[0];
    expect(checkRename(s, c, ' ')).toBe('unchanged');
    expect(checkRename(s, c, ' 수진 ')).toBe('unchanged');
    expect(checkRename(s, c, '경호')).toBe('duplicate');
    expect(checkRename(s, c, '수아')).toBe('ok');
  });

  it('대사가 있는 인물은 지울 수 없다', () => {
    expect(hasLines(s, 'A')).toBe(true);
    s.blocks.splice(2, 1);
    expect(hasLines(s, 'A')).toBe(false);
  });
});

describe('되돌리기·저장', () => {
  it('스냅샷은 100개까지, 오래된 것부터 버린다', () => {
    const h = new History(100);
    for (let i = 0; i < 105; i++) h.snap({ ...s, title: String(i) });
    expect(h.size).toBe(100);
    expect(h.pop()?.title).toBe('104');
    let last;
    while (h.size) last = h.pop();
    expect(last?.title).toBe('5');
    expect(h.pop()).toBeNull();
  });

  it(`localStorage 키 ${STORAGE_KEY}로 저장하고 읽는다`, () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(saveScript(store, s)).toBe(true);
    expect([...m.keys()]).toEqual(['heegok-mvp-v1']);
    expect(loadScript(store)).toEqual(s);
    m.set(STORAGE_KEY, '{깨진 JSON');
    expect(loadScript(store)).toBeNull();
    m.set(STORAGE_KEY, '{"blocks":null}');
    expect(loadScript(store)).toBeNull();
  });

  it('저장소 오류는 실패로 알린다', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    expect(saveScript(full, s)).toBe(false);
    expect(saveScript(null, s)).toBe(false);
  });
});
