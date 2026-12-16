/**
 * 설정 노트 보기 (FR-NT·FR-QS·FR-CF 화면, docs/design-notes.md 5장).
 * ① 막혔을 때 질문 받기 ② 충돌 점검 ③ 설정 카드(후보, 추가, 카드 목록).
 * 대본(블록)은 절대 바꾸지 않는다. 바꾸는 것은 설정 노트와 질문 피드백뿐이다.
 */
import type { Note, NoteKind, Script } from '../core/model';
import {
  KIND_LABEL, addNote, allCards, candidatesOf, factLabel, mentionsOf, removeNote, scenesOf, setFact, speakingScenes, type Scene,
} from '../core/notes';
import { answerQuestion, dismissQuestion, laterQuestion, markAsked, pickQuestions, ruleQuestions, type Question } from '../core/questions';
import { RULE_LABEL, findConflicts, markIntended, type Conflict, type ConflictRule } from '../core/conflicts';
import { icoClose, icoPlus } from './icons';
import { buildGraph } from '../core/graph';

export interface NotesContext {
  root: HTMLElement;
  script: () => Script;
  /** 바꾸기 전에 되돌리기 스냅샷 */
  snap: () => void;
  save: () => void;
  /** 워드 보기의 그 블록으로 이동 */
  goTo: (blockId: string) => void;
  /** 작가가 마지막으로 머문 블록 id */
  currentBlock: () => string | null;
}

/** 종류 표시: 인물 색 점과 같은 방식의 작은 점 + 글자(알록달록한 배지 대신) */
const kindTag = (k: NoteKind) => `<span class="nkind k-${k}"><i></i>${KIND_LABEL[k]}</span>`;

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function createNotesView(ctx: NotesContext) {
  let shown: Question[] = [];
  /** 충돌 점검: "더 보기"로 펼친 종류 */
  const expanded = new Set<ConflictRule>();
  /** 작가가 정한 설정과 부딪히는 것 먼저, 통계로 찾은 "평소와 다른 말투"는 마지막 */
  const CF_ORDER: ConflictRule[] = ['speech', 'clock', 'timeline', 'voice'];
  const CF_LIMIT = 4;
  const later = new Set<string>();
  let asked = false;

  const focusScene = (scenes: Scene[]): Scene | undefined => {
    const s = ctx.script();
    const i = s.blocks.findIndex((b) => b.id === ctx.currentBlock());
    return (i >= 0 && scenes.find((sc) => i >= sc.start && i < sc.end)) || scenes.at(-1);
  };

  function evLink(s: Script, scenes: Scene[], id: string) {
    const i = s.blocks.findIndex((b) => b.id === id);
    if (i < 0) return '';
    const b = s.blocks[i];
    const sc = scenes.find((x) => i >= x.start && i < x.end);
    const who = b.type === 'line' ? s.chars.find((c) => c.id === b.charId)?.name || '?' : b.type === 'dir' ? '지문' : b.type === 'scene' ? '장 제목' : '막';
    const t = b.text.replace(/\s+/g, ' ');
    return `<button class="nev" data-go="${b.id}">${esc(sc?.short || '')} · ${esc(who)} “${esc(t.length > 18 ? t.slice(0, 18) + '…' : t)}”</button>`;
  }

  function qCard(s: Script, scenes: Scene[], q: Question) {
    const input = q.choices
      ? `<div class="qchoices">${q.choices.map((c) => `<button class="qbtn" data-act="answer" data-val="${esc(c)}">${esc(c)}</button>`).join('')}</div>`
      : `<form class="qinput" data-act="answer"><input name="v" placeholder="${esc(q.placeholder || '답을 적어 주세요')}" aria-label="답"><button class="qbtn">답하기</button></form>`;
    return `<div class="qcard" data-q="${esc(q.id)}"><p class="qtext">${esc(q.text)}</p>
      ${q.evidence.length ? `<p class="qev">근거 ${q.evidence.map((id) => evLink(s, scenes, id)).join('')}</p>` : ''}
      ${input}
      <div class="qact"><button data-act="later">나중에</button><button data-act="dismiss">필요 없어요</button></div></div>`;
  }

  function cardHTML(s: Script, scenes: Scene[], n: Note) {
    const short = (id: string) => scenes.find((x) => x.id === id)?.short || '';
    const firstOf = (id: string) => scenes.find((x) => x.id === id);
    let links = '';
    if (n.kind === 'char' && n.charId) {
      const sp = speakingScenes(s, n.charId, scenes);
      const lines = (sceneId: string) => {
        const sc = firstOf(sceneId)!;
        return s.blocks.slice(sc.start, sc.end).find((b) => b.type === 'line' && b.charId === n.charId)!.id;
      };
      links += sp.length ? `<p class="nlinks">대사 ${sp.map((x) => `<button data-go="${lines(x.sceneId)}">${esc(short(x.sceneId))} ${x.count}</button>`).join('')}</p>` : '<p class="nlinks gnote">아직 대사가 없어요.</p>';
    }
    if (n.kind !== 'scene') {
      const m = mentionsOf(s, n, scenes);
      const label = n.kind === 'char' ? '이름이 나온 곳' : '나온 곳';
      links += m.length
        ? `<p class="nlinks">${label} ${m.map((x) => `<button data-go="${x.blockIds[0]}">${esc(short(x.sceneId))} ${x.blockIds.length}</button>`).join('')}</p>`
        : n.kind === 'char' ? '' : '<p class="nlinks gnote">대본에 아직 나오지 않아요. 별칭을 넣어 보세요.</p>';
    } else if (n.sceneId && n.sceneId !== 'start') links += `<p class="nlinks"><button data-go="${n.sceneId}">장면으로 가기</button></p>`;
    const facts = n.facts.length
      ? `<dl class="nfacts">${n.facts.map((f) => `<div><dt>${esc(factLabel(s, f.key))}</dt><dd>${esc(f.value)}${f.from === 'answer' ? ' <span class="nfrom">질문에서</span>' : ''}</dd><button class="ib" data-delfact="${esc(f.key)}" title="지우기" aria-label="${esc(factLabel(s, f.key))} 지우기">${icoClose}</button></div>`).join('')}</dl>`
      : '';
    const own = n.kind === 'place' || n.kind === 'prop' || n.kind === 'other';
    return `<div class="ncard" data-card="${esc(n.id)}">
      <div class="nctitle">${kindTag(n.kind)}<b>${esc(n.title)}</b>${own ? `<button class="ib" data-delcard title="카드 지우기" aria-label="${esc(n.title)} 카드 지우기">${icoClose}</button>` : ''}</div>
      ${own ? `<input class="nalias" value="${esc(n.aliases.join(', '))}" placeholder="별칭 (쉼표로 구분, 예: 승강장)" aria-label="별칭">` : ''}
      ${links}${facts}
      <details class="nfactbox"><summary>${icoPlus}항목</summary><form class="nfact"><input name="k" placeholder="항목 (예: ${n.kind === 'char' ? '나이' : n.kind === 'scene' ? '날씨' : '시각'})" aria-label="항목"><input name="v" placeholder="값" aria-label="값"><button class="qbtn">적기</button></form></details>
    </div>`;
  }

  function cfItem(s: Script, scenes: Scene[], c: Conflict) {
    return `<li class="cf" data-cf="${esc(c.id)}"><span class="cfrule">${RULE_LABEL[c.rule]}</span><div class="cfbody"><p class="cftitle">${esc(c.title)}</p><p class="cfdetail">${esc(c.detail)}</p><p class="qev">${c.evidence.slice(0, 4).map((id) => evLink(s, scenes, id)).join('')}</p></div><button class="qbtn quiet" data-ok="${esc(c.id)}">의도한 변화예요</button></li>`;
  }

  /** 연결 지도(FR-NT-04): 장면은 가로축 순서대로, 인물은 위·카드는 아래 */
  function graphHTML(s: Script) {
    const g = buildGraph(s);
    if (!g.nodes.some((n) => !n.fixed)) return '<p class="gnote">대사가 생기면 장면·인물·카드의 연결이 그려져요.</p>';
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    const spine = g.nodes.filter((n) => n.kind === 'scene').sort((a, b) => a.x - b.x);
    const lines = g.edges
      .map((e) => {
        const [a, b] = [byId.get(e.a)!, byId.get(e.b)!];
        const w = Math.min(4.5, 0.8 + Math.log2(e.weight + 1));
        return `<line class="ge e-${e.kind}${e.set ? ' set' : ''}" data-a="${esc(e.a)}" data-b="${esc(e.b)}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke-width="${w.toFixed(2)}"/>`;
      })
      .join('');
    const nodes = g.nodes
      .map((n) => {
        const attrs = `class="gn k-${n.kind}" data-n="${esc(n.id)}"${n.goTo ? ` data-go="${esc(n.goTo)}"` : ''} data-show="${esc(n.cardId || '')}" transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(KIND_LABEL[n.kind] + ' ' + n.label)}"`;
        if (n.kind === 'scene') {
          const w = Math.max(44, 14 + [...n.label].length * 11);
          return `<g ${attrs}><rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="4"/><text dy="4.5" text-anchor="middle">${esc(n.label)}</text></g>`;
        }
        const r = Math.min(16, 5 + Math.sqrt(n.degree) * 1.6);
        return `<g ${attrs}><circle r="${r.toFixed(1)}"${n.color ? ` style="--c:${n.color}"` : ''}/><text dy="${(n.kind === 'char' ? -r - 6 : r + 14).toFixed(1)}" text-anchor="middle">${esc(n.label)}</text></g>`;
      })
      .join('');
    const spineLine = spine.length > 1 ? `<line class="gspine" x1="${spine[0].x}" y1="${spine[0].y}" x2="${spine.at(-1)!.x}" y2="${spine.at(-1)!.y}"/>` : '';
    return `<svg class="gmap" viewBox="0 0 ${g.width} ${g.height}" role="img" aria-label="장면·인물·카드 연결 지도">
      <text class="gband" x="8" y="16">인물</text><text class="gband" x="8" y="${g.height - 8}">장소·소품</text>
      ${spineLine}${lines}${nodes}</svg>
      <p class="gnote">선이 굵을수록 대사·등장이 많아요. 진한 선은 관계나 말투를 정한 두 인물. 점에 올리면 이어진 것만 보이고, 누르면 그곳으로 가요.</p>`;
  }

  function render() {
    const s = ctx.script();
    const scenes = scenesOf(s);
    const focus = focusScene(scenes);
    const remaining = ruleQuestions(s).length;
    // 보여 주던 질문 중 답했거나 사라진 것은 뺀다(대본을 고쳤을 수 있으니)
    const live = new Set(ruleQuestions(s).map((q) => q.id));
    shown = shown.filter((q) => live.has(q.id));
    const qa = s.qa || { dismissed: [], asked: 0, answered: 0, later: 0 };
    const conflicts = findConflicts(s);
    const cards = allCards(s, scenes);
    const cands = candidatesOf(s);
    const groups: NoteKind[] = ['char', 'scene', 'place', 'prop', 'other'];

    ctx.root.innerHTML = `<div class="nsheet">
    <section class="nsec qsec">
      <div class="nhead"><h3>막혔을 때</h3><span class="aitag">AI 보조 · 규칙 기반</span></div>
      <p class="gnote">${focus ? `지금 장면: <b>${esc(focus.title || focus.short)}</b> · ` : ''}지금까지 쓴 대본에서 아직 정하지 않은 것을 물어요. 대사는 쓰지 않아요. 답은 설정 카드에 저장돼요.</p>
      <div class="row-l"><button class="hbtn pri" id="ask">${asked ? '다른 질문 받기' : '질문 받기'}</button><span class="gnote">남은 질문 ${remaining}개 · 답 ${qa.answered} · 필요 없어요 ${qa.dismissed.length}</span></div>
      <div class="qcards">${shown.map((q) => qCard(s, scenes, q)).join('') || (asked ? '<p class="gnote">보여 줄 질문을 다 넘겼어요. 다시 누르면 남은 질문을 보여 줘요.</p>' : '')}</div>
    </section>
    <section class="nsec">
      <div class="nhead"><h3>충돌 점검</h3>${conflicts.length ? `<span class="ncount">${conflicts.length}</span>` : ''}</div>
      ${conflicts.length
        ? CF_ORDER.map((rule) => {
            // 같은 종류 안에서는 더 드문(놀람도가 큰) 것부터, 같으면 대본 순서
            const list = conflicts.filter((c) => c.rule === rule).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
            if (!list.length) return '';
            const open = expanded.has(rule) || list.length <= CF_LIMIT;
            const more = list.length - CF_LIMIT;
            return `<div class="cfgroup"><p class="cfghead">${RULE_LABEL[rule]} <span class="gnote">${list.length}건</span></p>
              <ul class="cflist">${(open ? list : list.slice(0, CF_LIMIT)).map((c) => cfItem(s, scenes, c)).join('')}</ul>
              ${list.length > CF_LIMIT ? `<button class="linkbtn cfmore" data-more="${rule}">${open ? '접기' : `${more}건 더 보기`}</button>` : ''}</div>`;
          }).join('')
        : '<p class="gnote">부딪히는 곳이 없어요. 말투는 인물 카드에 “말투 → 상대”를 정하면 비교해요.</p>'}
      ${(s.okConflicts || []).length ? `<p class="gnote">“의도한 변화”로 숨긴 것 ${s.okConflicts!.length}개 <button class="linkbtn" id="unhide">다시 보기</button></p>` : ''}
    </section>
    <section class="nsec">
      <div class="nhead"><h3>연결 지도</h3></div>
      ${graphHTML(s)}
    </section>
    <section class="nsec">
      <div class="nhead"><h3>설정 카드</h3></div>
      ${cands.length ? `<p class="gnote">대본에서 찾은 후보예요. 누르면 카드가 돼요.</p><div class="rchips ncands">${cands.slice(0, 12).map((c, i) => `<button data-cand="${i}">${kindTag(c.kind)}${esc(c.title)} <span class="gnote">${c.count}</span></button>`).join('')}</div>` : ''}
      <form id="nadd" class="nadd"><select name="kind" aria-label="종류"><option value="prop">소품</option><option value="place">장소</option><option value="other">기타</option></select><input name="title" placeholder="새 카드 (예: 첫차)" aria-label="새 카드 이름"><button class="qbtn">카드 추가</button></form>
      ${groups.map((k) => {
        const list = cards.filter((n) => n.kind === k);
        return list.length ? `<h4 class="ngroup">${KIND_LABEL[k]} <span class="gnote">${list.length}</span></h4><div class="ncards">${list.map((n) => cardHTML(s, scenes, n)).join('')}</div>` : '';
      }).join('')}
    </section></div>`;
  }

  const card = (id: string) => allCards(ctx.script()).find((n) => n.id === id);
  const change = (fn: () => void) => {
    ctx.snap();
    fn();
    ctx.save();
    render();
  };

  ctx.root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = ctx.script();
    if (t.closest('#ask')) {
      for (const q of shown) later.add(q.id);
      let next = pickQuestions(s, focusScene(scenesOf(s))?.id ?? null, 3, later);
      if (!next.length) {
        later.clear();
        next = pickQuestions(s, focusScene(scenesOf(s))?.id ?? null, 3, later);
      }
      shown = next;
      asked = true;
      markAsked(s, shown.length);
      ctx.save();
      render();
      return;
    }
    const gnode = t.closest<SVGGElement>('.gn');
    if (gnode && !gnode.dataset.go) return showCard(gnode.dataset.show || '');
    const go = t.closest<HTMLElement | SVGElement>('[data-go]');
    if (go) return ctx.goTo((go as HTMLElement).dataset.go!);
    const qEl = t.closest<HTMLElement>('[data-q]');
    const act = t.closest<HTMLElement>('[data-act]');
    if (qEl && act && act.tagName === 'BUTTON') {
      const q = shown.find((x) => x.id === qEl.dataset.q);
      if (!q) return;
      if (act.dataset.act === 'answer' && act.dataset.val) change(() => answerQuestion(s, q, act.dataset.val!));
      else if (act.dataset.act === 'later') {
        later.add(q.id);
        laterQuestion(s);
        shown = shown.filter((x) => x !== q);
        ctx.save();
        render();
      } else if (act.dataset.act === 'dismiss') change(() => dismissQuestion(s, q));
      return;
    }
    const more = t.closest<HTMLElement>('[data-more]');
    if (more) {
      const rule = more.dataset.more as ConflictRule;
      if (expanded.has(rule)) expanded.delete(rule);
      else expanded.add(rule);
      return render();
    }
    const ok = t.closest<HTMLElement>('[data-ok]');
    if (ok) return change(() => markIntended(s, ok.dataset.ok!));
    if (t.closest('#unhide')) return change(() => (s.okConflicts = []));
    const cand = t.closest<HTMLElement>('[data-cand]');
    if (cand) {
      const c = candidatesOf(s)[+cand.dataset.cand!];
      if (!c) return;
      let made = '';
      change(() => (made = addNote(s, c.kind, c.title, c.aliases).id));
      showCard(made); // 새 카드는 목록 아래 종류별 묶음에 들어가므로, 그곳으로 옮겨 보여 준다
      return;
    }
    const cardEl = t.closest<HTMLElement>('[data-card]');
    const del = t.closest<HTMLElement>('[data-delfact]');
    if (cardEl && del) return change(() => setFact(s, card(cardEl.dataset.card!)!, del.dataset.delfact!, ''));
    if (cardEl && t.closest('[data-delcard]')) return change(() => removeNote(s, cardEl.dataset.card!));
  });

  /** 지도에서 카드 노드를 누르면 아래 설정 카드로 */
  function showCard(id: string) {
    const el = ctx.root.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  /** 지도: 올린 점과 이어진 것만 보이게 */
  const highlight = (id: string | null) => {
    const svg = ctx.root.querySelector('.gmap');
    if (!svg) return;
    svg.classList.toggle('focus', !!id);
    const near = new Set<string>(id ? [id] : []);
    svg.querySelectorAll<SVGLineElement>('.ge').forEach((l) => {
      const on = !!id && (l.dataset.a === id || l.dataset.b === id);
      l.classList.toggle('on', on);
      if (on) near.add(l.dataset.a!).add(l.dataset.b!);
    });
    svg.querySelectorAll<SVGGElement>('.gn').forEach((g) => g.classList.toggle('on', near.has(g.dataset.n!)));
  };
  ctx.root.addEventListener('mouseover', (e) => highlight((e.target as Element).closest<SVGGElement>('.gn')?.dataset.n ?? null));
  ctx.root.addEventListener('focusin', (e) => highlight((e.target as Element).closest<SVGGElement>('.gn')?.dataset.n ?? null));
  ctx.root.addEventListener('keydown', (e) => {
    const g = (e.target as Element).closest<SVGGElement>('.gn');
    if (g && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      if (g.dataset.go) ctx.goTo(g.dataset.go);
      else showCard(g.dataset.show || '');
    }
  });

  ctx.root.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    const s = ctx.script();
    const data = new FormData(f);
    if (f.id === 'nadd') {
      const title = String(data.get('title') || '').trim();
      if (!title) return;
      let made = '';
      change(() => (made = addNote(s, String(data.get('kind')) as NoteKind, title).id));
      showCard(made);
      return;
    }
    if (f.classList.contains('qinput')) {
      const q = shown.find((x) => x.id === f.closest<HTMLElement>('[data-q]')!.dataset.q);
      const v = String(data.get('v') || '').trim();
      if (q && v) change(() => answerQuestion(s, q, v));
      return;
    }
    if (f.classList.contains('nfact')) {
      const c = card(f.closest<HTMLElement>('[data-card]')!.dataset.card!);
      const [k, v] = [String(data.get('k') || '').trim(), String(data.get('v') || '').trim()];
      if (c && k && v) change(() => setFact(s, c, k, v));
    }
  });

  ctx.root.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (!t.classList.contains('nalias')) return;
    const n = (ctx.script().notes || []).find((x) => x.id === t.closest<HTMLElement>('[data-card]')!.dataset.card);
    if (n) change(() => (n.aliases = t.value.split(/[,，]/).map((x) => x.trim()).filter(Boolean)));
  });

  /** 대본을 통째로 바꿨을 때(가져오기·새 대본) 질문 상태를 비운다 */
  const reset = () => {
    shown = [];
    later.clear();
    asked = false;
  };
  return { render, reset };
}
