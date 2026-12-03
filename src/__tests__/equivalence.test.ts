/**
 * 차등 테스트: 같은 입력에서 TS 이식본과 prototype/index.html 원본이 똑같은 결과를 내는지 본다.
 * 회귀 자료(src/__fixtures__) + 시드 고정 무작위 입력 수백 개.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PROTO_STOP, counterIds, loadPrototype } from './prototype';
import { sample } from '../core/sample';
import { PALETTE, type Block, type Script } from '../core/model';
import { suggestSpeaker } from '../core/speaker';
import { gwLines } from '../core/manuscript';
import { metrics } from '../core/metrics';
import { analyze, buildPlay, decodeFile } from '../core/importer';
import { exportText, roleItems, roleText } from '../core/exporter';

const P = loadPrototype();
const fx = (name: string) => readFileSync(new URL(`../__fixtures__/${name}`, import.meta.url));
const TEXT_FIXTURES = ['colon.txt', 'tab.txt', 'name-line.txt', 'space.txt'];

/* ── 시드 고정 난수 ── */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = () => number;
const pickOf = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// 한글, 공백, 줄 끝 문장부호, 괄호, 영문·숫자, 서로게이트 쌍(이모지), 탭, 전각 문자
const GLYPHS = [
  ...'가나다라마바사아자차카타파하수진경호역무원막차시계'.split(''),
  ' ', ' ', ' ', '.', ',', '?', '!', '…', '」', '』', ')', "'", '"', '(', '~', 'a', 'Z', '7', '😀', '\t', '：', '·',
];
const word = (r: R, lo: number, hi: number) => Array.from({ length: int(r, lo, hi) }, () => pickOf(r, GLYPHS)).join('');
const textOf = (r: R) => {
  const s = word(r, 0, 70);
  return r() < 0.2 ? s + '\n' + word(r, 0, 30) : r() < 0.05 ? '\n' + s : s;
};

function randomScript(r: R): Script {
  const chars = Array.from({ length: int(r, 0, 6) }, (_, i) => ({
    id: 'c' + i,
    name: r() < 0.1 ? '😀' + word(r, 0, 3) : Array.from({ length: int(r, 1, 7) }, () => pickOf(r, [...'가나다수진경호역무원'])).join(''),
    color: PALETTE[i % PALETTE.length],
  }));
  const ids = [...chars.map((c) => c.id), null, 'ghost'];
  const blocks: Block[] = Array.from({ length: int(r, 0, 25) }, (_, i) => {
    const type = pickOf(r, ['line', 'line', 'line', 'dir', 'act', 'scene'] as const);
    const b: Block = { id: 'b' + i, type, text: type === 'act' || type === 'scene' ? word(r, 0, 25) : textOf(r) };
    if (type === 'line' || r() < 0.3) b.charId = pickOf(r, ids);
    return b;
  });
  const s: Script = { title: r() < 0.15 ? '' : word(r, 1, 30), chars, blocks };
  if (r() < 0.5) s.cfg = { cpm: int(r, 50, 600), short: int(r, 5, 120), long: int(r, 10, 200) };
  return s;
}

// 실제 이름, 조사로 끝나는 말(수진은·수진이), 길이 경계(5·6·8·9자), 숫자, 조사로 끝나는 말, 프로토타입 금지어 전부
const NAMES = [
  '수진', '경호', '역무원', '수진은', '수진이', '경호가', '나', '다섯글자임', '여섯글자이름', '여덟글자인이름임', '아홉글자짜리이름임', '12',
  '앞으로', '집으로', '수진과', '수진의',
  ...PROTO_STOP,
];
function randomImportText(r: R): string {
  const lines: string[] = [];
  for (let i = int(r, 0, 30); i > 0; i--) {
    const n = pickOf(r, NAMES);
    const t = word(r, 1, 30).replace(/\n/g, ' ');
    lines.push(
      pickOf(r, [
        `${n}: ${t}`, `${n}：${t}`, `${n}\t${t}`, `${n}  ${t}`, `${n} ${t}`, `${n}(작게) ${t}`, `${n} （웃으며）： ${t}`,
        n, n, `(${t})`, `［${t}］`, `${int(r, 1, 3)}막`, `제 ${int(r, 1, 3)}막 ${t}`, `【${t}】`, `# ${t}`, `${int(r, 1, 9)}장 ${t}`,
        `S#${int(r, 1, 9)} ${t}`, `씬 ${int(r, 1, 9)}`, `  ${t}`, '', '', '프롤로그', `${int(r, 1, 3)}막이 오른다`, t,
      ]),
    );
  }
  return lines.join(r() < 0.3 ? '\r\n' : '\n');
}

/* ── 비교 ── */
function compareScript(s: Script) {
  P.setS(s);
  expect(gwLines(s)).toEqual(P.gwLines());
  expect(metrics(s)).toEqual(P.metrics());
  expect(exportText(s)).toBe(P.exportText());
  for (let i = -1; i <= s.blocks.length; i++) expect(suggestSpeaker(s.blocks, i)).toBe(P.suggest(i));
  for (const c of s.chars)
    for (const [cue, dir] of [[true, true], [false, false], [true, false]] as const) {
      P.setRole(c.id, cue, dir);
      expect(roleItems(s, c.id, { dir })).toEqual(P.roleItems(c));
      expect(roleText(s, c.id, { cue, dir })).toBe(P.roleText());
    }
}

function compareImport(text: string, extraNameSets: string[][] = []) {
  const a = analyze(text);
  const pa = P.analyze(text);
  expect(a).toEqual(pa);
  for (const names of [a.cand.map((c) => c.name), [], ...extraNameSets]) {
    P.resetIds();
    expect(buildPlay(a.L, names, counterIds())).toEqual(P.buildPlay(pa.L, names));
  }
}

describe('프로토타입과 같은 결과 — 회귀 자료', () => {
  it('예시 대본 「막차」: 원고지·분량·내보내기·화자 제안·배역 대본', () => {
    compareScript(sample(counterIds()));
  });

  it.each(TEXT_FIXTURES)('가져오기 %s: 인물 후보와 블록', (name) => {
    const text = fx(name).toString('utf8');
    const cand = analyze(text).cand.map((c) => c.name);
    compareImport(text, [cand.slice(1), cand.slice(0, 1)]);
  });

  it('EUC-KR 파일 해독', () => {
    const buf = fx('colon-euckr.txt');
    expect(decodeFile(buf)).toBe(P.decodeFile(buf));
  });

  it('가져온 대본으로 만든 Script도 같은 원고지·분량', () => {
    for (const name of TEXT_FIXTURES) {
      const a = analyze(fx(name).toString('utf8'));
      const r = buildPlay(a.L, a.cand.map((c) => c.name), counterIds());
      compareScript({ title: name, ...r });
    }
  });
});

describe('프로토타입과 같은 결과 — 무작위 입력(시드 고정)', () => {
  it('무작위 대본 400개', () => {
    const r = rng(20261203);
    for (let k = 0; k < 400; k++) compareScript(randomScript(r));
  });

  it('무작위 가져오기 원문 400개', () => {
    const r = rng(1126);
    for (let k = 0; k < 400; k++) {
      const text = randomImportText(r);
      const subset = NAMES.filter(() => r() < 0.5);
      compareImport(text, [subset]);
    }
  });

  it('구분자가 약한 원문 300개 (3단계 규칙 d: "이름 대사" 한 칸 띄움만 있는 경우)', () => {
    const r = rng(6505);
    const pool = ['수진', '수진이', '경호', '경호가', '앞으로', '집으로', '다섯글자임', '여섯글자이름', '그리고'];
    for (let k = 0; k < 300; k++) {
      const names = pool.filter(() => r() < 0.4);
      const lines = Array.from({ length: int(r, 2, 12) }, () =>
        r() < 0.8 && names.length ? `${pickOf(r, names)} ${word(r, 1, 20).replace(/\s/g, '')}다.` : word(r, 3, 20) + '.',
      );
      compareImport(lines.join('\n'));
    }
  });
});
