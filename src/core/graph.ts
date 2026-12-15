/**
 * 연결 지도 (FR-NT-04, 옵시디언 그래프처럼). 대본을 노드와 선으로 본다.
 * 막간식 배치: 장면은 가로축에 극의 순서대로 고정(척추), 인물은 위쪽·장소·소품은 아래쪽에서
 * 이어진 장면 쪽으로 끌려간다. 힘 기반 배치(용수철 + 밀어내기)를 시드 고정으로 계산해 늘 같은 그림이 나온다.
 */
import type { NoteKind, Script } from './model';
import { allCards, mentionsOf, scenesOf, speakingScenes } from './notes';

export interface GNode {
  id: string;
  kind: NoteKind;
  label: string;
  /** 인물 색(인물 노드만) */
  color?: string;
  /** 누르면 갈 블록(장면 노드) */
  goTo?: string;
  /** 누르면 보여 줄 카드 id */
  cardId?: string;
  /** 이어진 선 굵기 합 */
  degree: number;
  x: number;
  y: number;
  fixed: boolean;
}

export type EdgeKind = 'speaks' | 'mention' | 'talk';

export interface GEdge {
  a: string;
  b: string;
  kind: EdgeKind;
  /** 대사 수, 나온 횟수, 주고받은 횟수 */
  weight: number;
  /** 두 인물 사이에 관계·말투를 정했는지 */
  set?: boolean;
}

export interface Graph {
  nodes: GNode[];
  edges: GEdge[];
  width: number;
  height: number;
}

export function buildGraph(s: Script, width = 760, height = 340): Graph {
  const scenes = scenesOf(s);
  const cards = allCards(s, scenes);
  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const mid = height / 2;
  const pad = 60;

  // 막이 바뀌는 곳에는 장면 간격 하나를 더 둔다
  const slot: number[] = [];
  scenes.forEach((sc, i) => slot.push(i === 0 ? 0 : slot[i - 1] + (sc.act !== scenes[i - 1].act ? 1.8 : 1)));
  const span = slot.at(-1) || 1;
  scenes.forEach((sc, i) => {
    const x = scenes.length === 1 ? width / 2 : pad + (slot[i] * (width - 2 * pad)) / span;
    nodes.push({ id: 'scene:' + sc.id, kind: 'scene', label: sc.short, goTo: sc.id === 'start' ? undefined : sc.id, cardId: 'scene:' + sc.id, degree: 0, x, y: mid, fixed: true });
  });
  for (const c of s.chars) {
    const sp = speakingScenes(s, c.id, scenes);
    if (!sp.length) continue;
    nodes.push({ id: 'char:' + c.id, kind: 'char', label: c.name, color: c.color, cardId: 'char:' + c.id, degree: 0, x: 0, y: 0, fixed: false });
    for (const x of sp) edges.push({ a: 'char:' + c.id, b: 'scene:' + x.sceneId, kind: 'speaks', weight: x.count });
  }
  for (const n of cards.filter((c) => c.kind === 'place' || c.kind === 'prop' || c.kind === 'other')) {
    nodes.push({ id: n.id, kind: n.kind, label: n.title, cardId: n.id, degree: 0, x: 0, y: 0, fixed: false });
    for (const m of mentionsOf(s, n, scenes)) edges.push({ a: n.id, b: 'scene:' + m.sceneId, kind: 'mention', weight: m.blockIds.length });
  }

  // 두 인물이 같은 장면에서 이어 말한 횟수
  const talk = new Map<string, number>();
  for (const sc of scenes) {
    let prev: string | null = null;
    for (const b of s.blocks.slice(sc.start, sc.end)) {
      if (b.type !== 'line' || !b.charId) continue;
      if (prev && prev !== b.charId) {
        const k = [prev, b.charId].sort().join('|');
        talk.set(k, (talk.get(k) || 0) + 1);
      }
      prev = b.charId;
    }
  }
  const hasNode = (id: string) => nodes.some((n) => n.id === id);
  for (const [k, w] of talk) {
    const [x, y] = k.split('|');
    if (!hasNode('char:' + x) || !hasNode('char:' + y)) continue;
    const cx = cards.find((c) => c.id === 'char:' + x);
    const cy = cards.find((c) => c.id === 'char:' + y);
    const set = !!(cx?.facts.some((f) => f.key.endsWith(':' + y)) || cy?.facts.some((f) => f.key.endsWith(':' + x)));
    edges.push({ a: 'char:' + x, b: 'char:' + y, kind: 'talk', weight: w, set });
  }

  for (const e of edges) {
    for (const id of [e.a, e.b]) {
      const n = nodes.find((x) => x.id === id);
      if (n) n.degree += e.weight;
    }
  }
  layout(nodes, edges, width, height);
  return { nodes, edges, width, height };
}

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

/** 힘 기반 배치. 장면은 고정, 인물은 위쪽 띠, 카드는 아래쪽 띠로 끌린다. */
export function layout(nodes: GNode[], edges: GEdge[], width: number, height: number, iterations = 320, seed = 7): void {
  const r = rng(seed);
  const mid = height / 2;
  const band = (n: GNode) => (n.kind === 'char' ? height * 0.24 : height * 0.78);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // 처음 위치: 이어진 장면들의 가운데 + 약간의 흔들림
  for (const n of nodes) {
    if (n.fixed) continue;
    const xs = edges.filter((e) => e.a === n.id || e.b === n.id).map((e) => byId.get(e.a === n.id ? e.b : e.a)!).filter((m) => m.fixed).map((m) => m.x);
    n.x = (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : width / 2) + (r() - 0.5) * 60;
    n.y = band(n) + (r() - 0.5) * 40;
  }
  const free = nodes.filter((n) => !n.fixed);
  for (let it = 0; it < iterations; it++) {
    const cool = 1 - it / iterations;
    const fx = new Map<string, number>(free.map((n) => [n.id, 0]));
    const fy = new Map<string, number>(free.map((n) => [n.id, 0]));
    // 밀어내기(모든 노드 사이)
    for (const a of free)
      for (const b of nodes) {
        if (a === b) continue;
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          dx = r() - 0.5;
          dy = r() - 0.5;
          d2 = 1;
        }
        // 같은 띠(인물끼리, 카드끼리)는 더 세게 밀어 이름표가 겹치지 않게
        const f = (b.fixed ? 2600 : a.kind === b.kind || (a.kind !== 'char' && b.kind !== 'char') ? 9000 : 3000) / d2;
        const d = Math.sqrt(d2);
        fx.set(a.id, fx.get(a.id)! + (dx / d) * f);
        fy.set(a.id, fy.get(a.id)! + (dy / d) * f);
      }
    // 용수철(선)
    for (const e of edges) {
      const a = byId.get(e.a)!;
      const b = byId.get(e.b)!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const k = 0.012 * Math.min(4, 1 + Math.log2(e.weight)) * (e.kind === 'talk' ? 0.5 : 1);
      const rest = e.kind === 'talk' ? 90 : 70;
      const f = k * (d - rest);
      if (!a.fixed) {
        fx.set(a.id, fx.get(a.id)! + (dx / d) * f);
        fy.set(a.id, fy.get(a.id)! + (dy / d) * f);
      }
      if (!b.fixed) {
        fx.set(b.id, fx.get(b.id)! - (dx / d) * f);
        fy.set(b.id, fy.get(b.id)! - (dy / d) * f);
      }
    }
    for (const n of free) {
      // 띠로 끌기: 인물은 척추 위, 카드는 척추 아래
      fy.set(n.id, fy.get(n.id)! + (band(n) - n.y) * 0.1);
      const step = 8 * cool + 0.5;
      const vx = fx.get(n.id)!;
      const vy = fy.get(n.id)!;
      const v = Math.hypot(vx, vy) || 1;
      n.x += (vx / v) * Math.min(step, v);
      n.y += (vy / v) * Math.min(step, v);
      n.x = Math.max(30, Math.min(width - 30, n.x));
      n.y = n.kind === 'char' ? Math.max(24, Math.min(mid - 34, n.y)) : Math.max(mid + 34, Math.min(height - 24, n.y));
    }
  }
}
