import { STORAGE_KEY, type Script } from './model';

type KV = Pick<Storage, 'getItem' | 'setItem'>;
/** 보기 방식 / 인물 칸 너비 / 말투 점검 켜짐 */
export type PrefKey = '-view' | '-nw' | '-voice';

/** 저장된 대본을 읽는다. 없거나 깨졌으면 null(호출 쪽에서 예시 대본을 쓴다). */
export function loadScript(store: KV | null | undefined): Script | null {
  try {
    const t = store?.getItem(STORAGE_KEY);
    if (t) {
      const o = JSON.parse(t);
      if (o && Array.isArray(o.blocks)) return o as Script;
    }
  } catch {
    /* 저장소 접근 불가·JSON 오류: 새로 시작 */
  }
  return null;
}

/** 저장 성공 여부를 돌려준다(실패하면 메모리에서 계속 편집, 제안서 6.9). */
export function saveScript(store: KV | null | undefined, s: Script): boolean {
  try {
    if (!store) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** 보기 방식·인물 칸 너비·말투 점검 같은 부가 설정 (FR-VW-04, FR-ED-03, FR-AI-01). */
export function getPref(store: KV | null | undefined, suffix: PrefKey): string | null {
  try {
    return store?.getItem(STORAGE_KEY + suffix) ?? null;
  } catch {
    return null;
  }
}

export function setPref(store: KV | null | undefined, suffix: PrefKey, v: string): void {
  try {
    store?.setItem(STORAGE_KEY + suffix, v);
  } catch {
    /* 무시 */
  }
}
