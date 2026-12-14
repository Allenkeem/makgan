/** 막간의 데이터 모델. prototype/index.html의 상태(S) 구조를 그대로 따른다. */

export type BlockType = 'act' | 'scene' | 'dir' | 'line';

export interface Block {
  id: string;
  type: BlockType;
  text: string;
  /**
   * 대사 블록의 화자 ID. 대사를 지문으로 바꿔도 값이 남아 있다가,
   * 다시 대사로 바꾸면 그대로 쓰인다(프로토타입 동작).
   */
  charId?: string | null;
}

export interface Character {
  id: string;
  name: string;
  color: string;
}

export interface LengthConfig {
  /** 분당 대사 글자 수 */
  cpm: number;
  /** 단막극 상한(분) */
  short: number;
  /** 장막극 하한(분) */
  long: number;
}

export interface Script {
  title: string;
  chars: Character[];
  blocks: Block[];
  cfg?: Partial<LengthConfig>;
  /** 설정 노트(FR-NT). 없으면 빈 노트. 인물·장면 카드는 사실을 처음 적을 때 저장된다 */
  notes?: Note[];
  /** 질문 카드 피드백(FR-QS-03) */
  qa?: QaState;
  /** 작가가 "의도한 변화"로 표시한 충돌 id(FR-CF-05) */
  okConflicts?: string[];
}

export type NoteKind = 'char' | 'place' | 'prop' | 'scene' | 'other';

export interface Fact {
  /** 항목. 두 인물 사이의 사실은 상대 인물 id를 붙인다: "관계:<id>", "말투:<id>", "이름:<id>" */
  key: string;
  value: string;
  from: 'writer' | 'answer';
}

export interface Note {
  id: string;
  kind: NoteKind;
  title: string;
  aliases: string[];
  facts: Fact[];
  memo: string;
  /** 인물 카드일 때 */
  charId?: string;
  /** 장면 카드일 때: 장 블록 id (장이 없는 구간은 그 막 블록 id 또는 'start') */
  sceneId?: string;
}

export interface QaState {
  /** "필요 없어요"로 다시 묻지 않을 질문 id */
  dismissed: string[];
  asked: number;
  answered: number;
  later: number;
}

/** 제안서 9.1이 이 키를 언급한다. 바꾸면 제안서도 고칠 것. */
export const STORAGE_KEY = 'heegok-mvp-v1';

export const PALETTE = [
  '#d21f3c', '#2f6fd6', '#16936a', '#b07a10', '#8247c9',
  '#0f8ea0', '#c33f85', '#61752b', '#9a5532',
] as const;

export const DEFAULT_CFG: LengthConfig = { cpm: 250, short: 60, long: 90 };

export type IdGen = () => string;
export const uid: IdGen = () => Math.random().toString(36).slice(2, 9);

/** 코드 포인트 기준 글자 수(서로게이트 쌍을 한 글자로 센다). */
export const glen = (s: string): number => [...s].length;

export const cfgOf = (s: Script): LengthConfig => Object.assign({ ...DEFAULT_CFG }, s.cfg || {});

export const charById = (s: Script, id: string | null | undefined): Character | undefined =>
  s.chars.find((c) => c.id === id);

export const indexOfBlock = (s: Script, id: string | null | undefined): number =>
  s.blocks.findIndex((b) => b.id === id);

/** 인물을 등록 순서대로 색을 배정해 추가한다(FR-CH-01). */
export function addCharacter(s: Script, name: string, gen: IdGen = uid): Character {
  const c: Character = { id: gen(), name, color: PALETTE[s.chars.length % PALETTE.length] };
  s.chars.push(c);
  return c;
}

export function emptyScript(gen: IdGen = uid): Script {
  return {
    title: '',
    chars: [],
    blocks: [
      { id: gen(), type: 'act', text: '1막' },
      { id: gen(), type: 'scene', text: '1장' },
      { id: gen(), type: 'line', charId: null, text: '' },
    ],
  };
}
