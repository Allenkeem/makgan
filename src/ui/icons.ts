/**
 * 화면 아이콘. 유니코드 기호(◉ ✕) 대신 같은 굵기(1.75)·같은 크기(16px)의 SVG.
 * currentColor를 따르므로 버튼 글자색이 곧 아이콘 색이다.
 */
const svg = (body: string) =>
  `<svg class="ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** 강조 보기(스포트라이트) */
export const icoSpot = svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>');
/** 지우기 */
export const icoClose = svg('<path d="M6 6l12 12M18 6L6 18"/>');
/** 추가 */
export const icoPlus = svg('<path d="M12 5v14M5 12h14"/>');
/** 이전 쪽 */
export const icoPrev = svg('<path d="M15 5l-7 7 7 7"/>');
/** 다음 쪽 */
export const icoNext = svg('<path d="M9 5l7 7-7 7"/>');
/** 인쇄 */
export const icoPrint = svg('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/>');
