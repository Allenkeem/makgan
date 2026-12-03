/**
 * 블록 편집 연산 (제안서 6.1 상태 머신, FR-BO-*, FR-SP-*).
 * 모두 Script를 제자리에서 바꾼다(프로토타입과 같은 방식). 되돌리기 스냅샷은
 * 호출하는 쪽(UI)이 연산 전에 남긴다. 반환값은 다음에 포커스할 블록과 커서 위치.
 */
import { addCharacter, uid, type BlockType, type Character, type IdGen, type Script, type Block } from './model';
import { suggestSpeaker } from './speaker';
import { resolveName, type ColonHit } from './colon';

export interface Focus {
  id: string;
  caret: number;
}

/**
 * Enter (FR-BO-01, FR-BO-04, FR-ST-01, FR-SP-01).
 * 빈 대사 → 지문. 그 밖에는 커서에서 나눠 뒤쪽 글자를 새 블록으로 옮긴다.
 * 새 블록: 막→장, 장→지문, 지문·대사→대사(화자 제안).
 */
export function pressEnter(s: Script, i: number, value: string, selStart: number, selEnd: number, gen: IdGen = uid): Focus {
  const b = s.blocks[i];
  if (b.type === 'line' && value === '') {
    b.type = 'dir';
    return { id: b.id, caret: 0 };
  }
  const rest = value.slice(selEnd);
  b.text = value.slice(0, selStart);
  const nb: Block =
    b.type === 'act'
      ? { id: gen(), type: 'scene', text: rest }
      : b.type === 'scene'
        ? { id: gen(), type: 'dir', text: rest }
        : { id: gen(), type: 'line', charId: suggestSpeaker(s.blocks, i), text: rest };
  s.blocks.splice(i + 1, 0, nb);
  return { id: nb.id, caret: 0 };
}

/** Alt+N (FR-SP-02): N번째 인물을 화자로. 인물이 없으면 아무것도 하지 않고 false. */
export function assignNth(s: Script, i: number, n: number): boolean {
  const c = s.chars[n - 1];
  if (!c) return false;
  const b = s.blocks[i];
  b.type = 'line';
  b.charId = c.id;
  return true;
}

export const canToggle = (b: Block): boolean => b.type === 'line' || b.type === 'dir';

/** Tab (FR-BO-03): 대사 ↔ 지문. 지문→대사에서 화자가 없으면 앞 블록 기준 제안값. */
export function toggleLineDir(s: Script, i: number): void {
  const b = s.blocks[i];
  if (b.type === 'line') b.type = 'dir';
  else {
    b.type = 'line';
    if (!b.charId) b.charId = suggestSpeaker(s.blocks, i - 1);
  }
}

export const canMove = (s: Script, i: number, d: number): boolean => i + d >= 0 && i + d < s.blocks.length;

/** Alt+↑/↓ (FR-BO-06). canMove로 먼저 확인할 것. */
export function moveBlock(s: Script, i: number, d: number): void {
  const j = i + d;
  const t = s.blocks[i];
  s.blocks[i] = s.blocks[j];
  s.blocks[j] = t;
}

/** 맨 앞 Backspace (FR-BO-05): 앞 블록 끝에 이어 붙이고 이 블록을 지운다. i > 0일 것. */
export function mergeIntoPrev(s: Script, i: number): Focus {
  const pr = s.blocks[i - 1];
  const caret = pr.text.length;
  pr.text += s.blocks[i].text;
  s.blocks.splice(i, 1);
  return { id: pr.id, caret };
}

/** 콜론 입력 적용 (FR-SP-03): 일치한 인물 또는 새 인물을 화자로 하는 대사로. */
export function applyColon(s: Script, b: Block, hit: ColonHit, gen: IdGen = uid): Character {
  const m = resolveName(s.chars, hit.name) || addCharacter(s, hit.name, gen);
  b.type = 'line';
  b.charId = m.id;
  b.text = hit.rest;
  return m;
}

/** 도구 막대 버튼 (FR-BO-08): 현재 블록 뒤에(없으면 맨 끝에) 새 블록. */
export function insertBlock(s: Script, curIndex: number, type: BlockType, gen: IdGen = uid): Block {
  const i = curIndex > -1 ? curIndex : s.blocks.length - 1;
  const nb: Block = { id: gen(), type, text: '' };
  if (type === 'line') nb.charId = suggestSpeaker(s.blocks, i);
  s.blocks.splice(i + 1, 0, nb);
  return nb;
}

/** 인물 선택 창 (FR-SP-04): 인물 ID 또는 'dir'. */
export function applyPick(b: Block, v: string): void {
  if (v === 'dir') b.type = 'dir';
  else {
    b.type = 'line';
    b.charId = v;
  }
}

export type RenameResult = 'ok' | 'unchanged' | 'duplicate';

/** 인물 이름 바꾸기 (FR-CH-02). 빈 이름·같은 이름은 unchanged, 다른 인물과 겹치면 duplicate. */
export function checkRename(s: Script, c: Character, raw: string): RenameResult {
  const v = raw.trim();
  if (!v || v === c.name) return 'unchanged';
  if (s.chars.some((x) => x !== c && x.name === v)) return 'duplicate';
  return 'ok';
}

/** 대사가 하나라도 있는 인물은 지울 수 없다 (FR-CH-03). */
export const hasLines = (s: Script, charId: string): boolean =>
  s.blocks.some((b) => b.type === 'line' && b.charId === charId);
