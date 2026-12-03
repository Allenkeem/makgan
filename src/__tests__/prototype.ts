/**
 * 차등 테스트용: prototype/index.html의 <script>에서 순수 로직 부분을 글자 그대로 잘라
 * 실행한다. 프로토타입은 수정하지 않는 참조 원본이므로(CLAUDE.md), 이 함수들이 곧 "원래 동작"이다.
 */
import { readFileSync } from 'node:fs';
import type { Block, Script } from '../core/model';

const html = readFileSync(new URL('../../prototype/index.html', import.meta.url), 'utf8').replace(/\r/g, '');
const js = html.slice(html.indexOf('<script>') + '<script>'.length, html.lastIndexOf('</script>'));

function cut(from: string, to: string): string {
  const a = js.indexOf(from);
  const b = js.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`prototype 코드에서 구간을 찾지 못함: ${from} … ${to}`);
  return js.slice(a, b);
}

const PAL = js.match(/PAL=(\[[^\]]*\])/)![1];
const CODE = [
  cut('const cfg=()=>', 'function renderGW'), // cfg, glen, metrics, gwLines
  cut('function suggest(', 'function add('),
  cut('function roleItems(', 'function renderRole('),
  cut('function roleText(', "$('#rolev').addEventListener"),
  cut('function exportText(', 'let mammothP'), // exportText, 정규식, STOP, analyze, buildPlay, decodeFile
].join('\n');

/** 프로토타입의 금지어 목록(이식본과 독립적으로 원본에서 읽는다). */
export const PROTO_STOP: string[] = new Function('return ' + js.match(/STOP=new Set\((\[[^\]]*\])\)/)![1])();

export interface Proto {
  setS(s: Script): void;
  setRole(charId: string | null, cue: boolean, dir: boolean): void;
  resetIds(): void;
  metrics(): { all: number; nows: number; sheets: number; min: number };
  gwLines(): string[][];
  suggest(i: number): string | null;
  analyze(t: string): { L: { raw: string; t: string }[]; cand: { name: string; count: number }[] };
  buildPlay(L: { raw: string; t: string }[], names: string[]): { chars: Script['chars']; blocks: Block[] };
  exportText(): string;
  roleItems(c: Script['chars'][number]): unknown[];
  roleText(): string;
  decodeFile(buf: ArrayBuffer | Uint8Array): string;
}

/** 프로토타입 함수 묶음. uid는 'id0', 'id1', … 순서로 만든다(counterIds와 같은 규칙). */
export function loadPrototype(): Proto {
  const factory = new Function(`
let S=null,roleChar=null,roleCue=true,roleDir=true,__n=0;
const PAL=${PAL};
const uid=()=>'id'+(__n++);
const ch=id=>S.chars.find(c=>c.id===id);
${CODE}
return {setS(s){S=s},setRole(c,q,d){roleChar=c;roleCue=q;roleDir=d},resetIds(){__n=0},
 metrics,gwLines,suggest,analyze,buildPlay,exportText,roleItems,roleText,decodeFile};`);
  return factory() as Proto;
}

/** 프로토타입 uid와 같은 순서로 ID를 만드는 생성기. */
export function counterIds(): () => string {
  let n = 0;
  return () => 'id' + n++;
}
