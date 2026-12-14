/**
 * 한국어 시간·날씨 표현 (질문 카드 FR-QS, 충돌 점검 FR-CF-03·04).
 * "다섯 시 삼십 분", "새벽 5시 반", "자정 무렵", "밤 열한 시"를 분 단위로 읽는다.
 */

const HOURS: [string, number][] = [
  ['열두', 12], ['열한', 11], ['열', 10], ['아홉', 9], ['여덟', 8], ['일곱', 7],
  ['여섯', 6], ['다섯', 5], ['네', 4], ['세', 3], ['두', 2], ['한', 1],
];
const HOUR_WORD = '(열두|열한|열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|\\d{1,2})';
/** "시간·시계·시작"의 시는 시각이 아니다 */
const SI = '\\s*시(?!간|계|작|절|대|선|청|합|험|민|장|키|켜|도해)';
const SINO = '[일이삼사오육칠팔구십\\d]+';
const PERIOD = '(새벽|아침|오전|오후|낮|저녁|밤)';

/** 시간대 말이 없으면 앞 글자가 한글·숫자가 아닐 때만("그네 시소"의 "네 시" 같은 오인 방지) */
const CLOCK = new RegExp(`(?:${PERIOD}\\s*|(?<![가-힣\\d]))${HOUR_WORD}${SI}(?:\\s*(반|${SINO}\\s*분))?`, 'g');

const SINO_DIGIT: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
/** 한자어 수 "삼십", "이십팔", "십오", "오" 또는 숫자 */
export function sinoNumber(s: string): number | null {
  const t = s.replace(/\s/g, '');
  if (/^\d+$/.test(t)) return +t;
  const m = t.match(/^([일이삼사오육칠팔구])?(십)?([일이삼사오육칠팔구])?$/);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  if (!m[2]) return m[3] || !m[1] ? null : SINO_DIGIT[m[1]];
  return (m[1] ? SINO_DIGIT[m[1]] : 1) * 10 + (m[3] ? SINO_DIGIT[m[3]] : 0);
}

const hourOf = (w: string) => (/^\d+$/.test(w) ? +w : HOURS.find(([k]) => k === w)![1]);

export interface Clock {
  /** 0시부터 센 분(0~1439) */
  minutes: number;
  /** 원문 표현 */
  text: string;
}

/** 문장 안의 시각 표현을 모두 읽는다. "자정"은 0시, "정오"는 12시. */
export function parseClocks(text: string): Clock[] {
  const out: Clock[] = [];
  for (const m of text.matchAll(CLOCK)) {
    let h = hourOf(m[2]);
    if (h > 24) continue;
    const period = m[1];
    if (h <= 12 && period) {
      if (['오후', '저녁'].includes(period) && h < 12) h += 12;
      else if (period === '밤' && h >= 6 && h < 12) h += 12;
      else if (period === '밤' && h === 12) h = 0;
      else if (['새벽', '아침', '오전'].includes(period) && h === 12) h = 0;
    }
    let min = 0;
    if (m[3] === '반') min = 30;
    else if (m[3]) {
      const n = sinoNumber(m[3].replace(/분$/, ''));
      if (n === null || n >= 60) continue;
      min = n;
    }
    out.push({ minutes: ((h % 24) * 60 + min) % 1440, text: m[0].trim() });
  }
  for (const m of text.matchAll(/자정|정오/g)) out.push({ minutes: m[0] === '자정' ? 0 : 720, text: m[0] });
  return out;
}

/** 시각만 없을 때 쓰는 대략값(장면 시간 비교용) */
const ROUGH: [RegExp, number][] = [
  [/한밤중?/, 60], [/새벽/, 4 * 60], [/아침/, 8 * 60], [/오전/, 10 * 60], [/한낮|대낮|(^|[\s,(])낮(?=[\s,.)]|$|에)/, 13 * 60],
  [/오후/, 15 * 60], [/해\s*질\s*녘|저녁/, 19 * 60], [/(^|[\s,(])밤(?=[\s,.)]|$|에|이|의)/, 22 * 60],
];
export function roughTime(text: string): Clock | null {
  const c = parseClocks(text)[0];
  if (c) return c;
  for (const [re, minutes] of ROUGH) {
    const m = text.match(re);
    if (m) return { minutes, text: m[0].trim() };
  }
  return null;
}

/** 무대의 하루를 오전 6시부터 센다: 자정(0시)은 18시간째, 새벽 5시는 23시간째 → 하룻밤 안의 순서를 비교할 수 있다 */
export const stageMinutes = (minutesOfDay: number) => (minutesOfDay - 360 + 1440) % 1440;

export const hasTimeWord = (text: string) => roughTime(text) !== null || /무렵|해\s*뜰|해\s*질|동틀/.test(text);

const WEATHER =
  /(^|[\s,(])(비|눈|봄)(?=[\s,.)]|$|가|이|는|은|도|를|발|바람)|바람|맑|흐리|흐린|햇볕|햇살|더위|더운|무더|추위|추운|쌀쌀|여름|겨울|가을|장마|안개|천둥|번개|소나기|날씨|폭염|한파|서리|빗소리|빗줄기|구름|폭설|눈보라/;
export const hasWeatherWord = (text: string) => WEATHER.test(text);

/** 날이 바뀌었다는 표현 */
export const hasDayChange = (text: string) =>
  /다음\s*날|이튿날|며칠|일주일|(한|두|세|몇|\d+)\s*(년|해|달|주|일)\s*(후|뒤|만|이\s*흐)|전날|과거|회상|어느\s*날/.test(text);

/** 표시용 "5:30" */
export const clockLabel = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
