import type { Character } from './model';

export interface ColonHit {
  /** 콜론 앞 이름(앞뒤 공백 제거) */
  name: string;
  /** 콜론 뒤 본문(맨 앞 공백 한 글자 제거) */
  rest: string;
}

/**
 * 콜론 입력 감지 (제안서 6.4, FR-SP-03).
 * 블록 맨 앞의 "이름:" / "이름："를 방금 입력했을 때만 값을 돌려준다.
 * 선택 영역이 있거나, 커서 바로 앞이 콜론이 아니거나, 이름이 공백 없는 1~12자
 * (UTF-16 단위, 프로토타입과 같음)가 아니면 null.
 */
export function detectColon(value: string, selStart: number, selEnd: number): ColonHit | null {
  const p = selStart;
  if (p < 2 || selEnd !== p) return null;
  const c = value[p - 1];
  if (c !== ':' && c !== '：') return null;
  const name = value.slice(0, p - 1).trim();
  if (!/^[^\s:：]{1,12}$/.test(name)) return null;
  return { name, rest: value.slice(p).replace(/^\s/, '') };
}

/** 정확한 이름 일치 → 유일한 앞부분 일치 → 없으면 null(호출 쪽에서 새 인물 생성). */
export function resolveName(chars: readonly Character[], name: string): Character | null {
  const exact = chars.find((x) => x.name === name);
  if (exact) return exact;
  const f = chars.filter((x) => x.name.startsWith(name));
  return f.length === 1 ? f[0] : null;
}
