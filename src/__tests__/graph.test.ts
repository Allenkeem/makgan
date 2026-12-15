/** 연결 지도 (FR-NT-04) */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze, buildPlay } from '../core/importer';
import { addNote, allCards, setFact } from '../core/notes';
import { buildGraph } from '../core/graph';
import type { Script } from '../core/model';
import { counterIds } from './prototype';

const demo = (): Script => {
  const a = analyze(readFileSync(resolve(process.cwd(), 'demo/makcha-demo.txt'), 'utf8'));
  return { title: '막차', ...buildPlay(a.L, a.cand.map((c) => c.name), counterIds()) };
};

describe('연결 지도', () => {
  it('노드: 장면·대사가 있는 인물·장소/소품 카드, 선: 대사·등장·주고받기', () => {
    const s = demo();
    addNote(s, 'prop', '캐리어');
    const g = buildGraph(s);
    expect(g.nodes.map((n) => n.kind)).toEqual(['scene', 'scene', 'scene', 'char', 'char', 'char', 'prop']);
    expect(g.nodes.filter((n) => n.kind === 'scene').map((n) => n.label)).toEqual(['1장', '2장', '3장']);
    const su = g.nodes.find((n) => n.label === '수진')!;
    expect(g.edges.filter((e) => e.a === su.id && e.kind === 'speaks').map((e) => e.weight)).toEqual([4, 3, 1]);
    expect(g.edges.find((e) => e.a.startsWith('prop') || e.a === allCards(s).at(-1)!.id)).toMatchObject({ kind: 'mention', weight: 1 });
    expect(g.edges.filter((e) => e.kind === 'talk')).toHaveLength(3);
  });

  it('관계·말투를 정한 두 인물의 선은 set', () => {
    const s = demo();
    const [su, gy] = ['수진', '경호'].map((n) => s.chars.find((c) => c.name === n)!.id);
    setFact(s, allCards(s).find((c) => c.charId === su)!, `말투:${gy}`, '존댓말');
    const g = buildGraph(s);
    const e = g.edges.find((x) => x.kind === 'talk' && [x.a, x.b].sort().join() === [`char:${su}`, `char:${gy}`].sort().join())!;
    expect(e.set).toBe(true);
    expect(g.edges.filter((x) => x.kind === 'talk' && x.set)).toHaveLength(1);
  });

  it('배치: 장면은 가로축 순서대로 가운데, 인물은 위, 카드는 아래, 화면 안. 늘 같은 그림', () => {
    const s = demo();
    addNote(s, 'prop', '캐리어');
    const g = buildGraph(s);
    const mid = g.height / 2;
    const scenes = g.nodes.filter((n) => n.kind === 'scene');
    expect(scenes.every((n) => n.y === mid)).toBe(true);
    expect(scenes.map((n) => n.x)).toEqual([...scenes.map((n) => n.x)].sort((a, b) => a - b));
    for (const n of g.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(g.width);
      if (n.kind === 'char') expect(n.y).toBeLessThan(mid);
      if (n.kind === 'prop') expect(n.y).toBeGreaterThan(mid);
    }
    const again = buildGraph(s);
    expect(again.nodes.map((n) => [n.x, n.y])).toEqual(g.nodes.map((n) => [n.x, n.y]));
  });

  it('대본을 바꾸지 않는다', () => {
    const s = demo();
    const before = JSON.stringify(s);
    buildGraph(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});
