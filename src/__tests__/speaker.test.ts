/** 화자 제안 — 교대 규칙 (제안서 6.3, FR-SP-01) */
import { describe, expect, it } from 'vitest';
import { suggestSpeaker } from '../core/speaker';
import type { Block } from '../core/model';

let n = 0;
const L = (charId: string | null): Block => ({ id: 'b' + n++, type: 'line', charId, text: '…' });
const D = (): Block => ({ id: 'b' + n++, type: 'dir', text: '지문' });
const SC = (): Block => ({ id: 'b' + n++, type: 'scene', text: '장' });
const AC = (): Block => ({ id: 'b' + n++, type: 'act', text: '막' });
const last = (bs: Block[]) => suggestSpeaker(bs, bs.length - 1);

describe('suggestSpeaker', () => {
  it('A-B로 주고받으면 다음은 A', () => {
    expect(last([L('A'), L('B')])).toBe('A');
  });

  it('A-B-A 다음은 B (상대를 제안)', () => {
    expect(last([L('A'), L('B'), L('A')])).toBe('B');
  });

  it('독백(A-A)이면 같은 화자 A', () => {
    expect(last([L('A'), L('A')])).toBe('A');
  });

  it('A-A-B 다음은 A: 가장 최근 화자(B)와 다른 첫 화자', () => {
    expect(last([L('A'), L('A'), L('B')])).toBe('A');
  });

  it('세 명이면 가장 최근의 두 사람만 본다: A-B-C 다음은 B', () => {
    expect(last([L('A'), L('B'), L('C')])).toBe('B');
  });

  it('지문은 건너뛴다', () => {
    expect(last([L('A'), D(), L('B'), D()])).toBe('A');
  });

  it('화자 없는 대사는 건너뛴다', () => {
    expect(last([L('A'), L(null), L('B'), L(null)])).toBe('A');
  });

  it('장·막을 넘어가지 않는다', () => {
    expect(last([L('A'), L('B'), SC()])).toBeNull();
    expect(last([L('A'), L('B'), SC(), L('C')])).toBe('C');
    expect(last([L('A'), AC(), L('B')])).toBe('B');
  });

  it('대사가 없으면 null, 범위 밖 위치도 null', () => {
    expect(last([D()])).toBeNull();
    expect(suggestSpeaker([], -1)).toBeNull();
    expect(suggestSpeaker([L('A')], 5)).toBeNull();
  });
});
