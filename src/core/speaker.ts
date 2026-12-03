import type { Block } from './model';

/**
 * 화자 제안 — 교대 규칙 (제안서 6.3, FR-SP-01).
 *
 * i: 새 대사 블록이 들어갈 자리 바로 앞 블록의 위치.
 * i에서 거꾸로 훑되 막·장을 만나면 멈춘다. 처음 찾은 화자를 a, 그 뒤로 a와 다른
 * 첫 화자를 b라 할 때 b ?? a ?? null을 돌려준다.
 * A-B-A-B로 주고받으면 상대를, 독백이면 같은 화자를 제안한다.
 */
export function suggestSpeaker(blocks: readonly Block[], i: number): string | null {
  let a: string | null = null;
  let b: string | null = null;
  for (let j = i; j >= 0; j--) {
    const x = blocks[j];
    if (!x) break;
    if (x.type === 'scene' || x.type === 'act') break;
    if (x.type === 'line' && x.charId) {
      if (!a) a = x.charId;
      else if (x.charId !== a) {
        b = x.charId;
        break;
      }
    }
  }
  return b || a;
}
