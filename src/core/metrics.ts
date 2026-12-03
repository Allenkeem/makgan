import { cfgOf, charById, glen, type LengthConfig, type Script } from './model';
import { gwLines, sheetCount } from './manuscript';

export interface Metrics {
  /** 줄바꿈을 뺀 전체 글자 수(대사는 "인물명 " 포함) */
  all: number;
  /** 공백 제외 글자 수 */
  nows: number;
  /** 200자 원고지 매수(실제 배치 기준) */
  sheets: number;
  /** 예상 공연 시간(분, 반올림 전) */
  min: number;
}

/** 분량 계산 (FR-LN-01~03, 제안서 6.7). */
export function metrics(s: Script): Metrics {
  let all = 0;
  let nows = 0;
  let spoken = 0;
  for (const b of s.blocks) {
    const c = b.type === 'line' ? charById(s, b.charId) : null;
    const t = (c ? c.name + ' ' : '') + b.text;
    all += glen(t.replace(/\n/g, ''));
    nows += glen(t.replace(/\s/g, ''));
    if (b.type === 'line') spoken += glen(b.text.replace(/\([^)]*\)/g, '').replace(/\s/g, ''));
  }
  return { all, nows, sheets: sheetCount(gwLines(s)), min: spoken / cfgOf(s).cpm };
}

export type PlayKind = '단막극' | '중막극' | '장막극';

/** 구분 배지 (FR-LN-04): min < short → 단막, < long → 중막, 그 외 장막. */
export const classify = (min: number, cfg: LengthConfig): PlayKind =>
  min < cfg.short ? '단막극' : min < cfg.long ? '중막극' : '장막극';

export interface CharStat {
  /** 대사 수 */
  count: number;
  /** 공백 제외 대사 글자 수(UTF-16 단위, 프로토타입과 같음) */
  len: number;
}

/** 인물별 비중 (FR-LN-06). 대사가 있는 인물만 들어간다. */
export function charStats(s: Script): Record<string, CharStat> {
  const out: Record<string, CharStat> = {};
  for (const b of s.blocks) {
    if (b.type === 'line' && b.charId) {
      const st = (out[b.charId] ||= { count: 0, len: 0 });
      st.count++;
      st.len += b.text.replace(/\s/g, '').length;
    }
  }
  return out;
}
