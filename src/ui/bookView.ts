/**
 * 책 보기 (FR-VW-02, 2026-12-15 원고지 보기를 대체). 대본을 희곡집처럼 쪽으로 나눠 펼친 두 쪽으로 보여 준다.
 * - 판형: 신국판(152×225mm) 비율. 1쪽은 표제지(제목 + 등장인물), 본문은 2쪽부터. 막은 새 쪽에서 시작.
 * - 쪽 나누기: 브라우저가 실제로 그린 높이를 재서 정한다. 장 제목은 쪽 끝에 홀로 남기지 않고, 긴 대사·지문은 낱말 단위로 나눠 다음 쪽에 잇는다.
 * - 넘기기: ← → 키, 양옆 버튼, 쪽 누르기. 종이가 넘어가는 애니메이션(동작 줄이기 설정이면 바로 넘김).
 * - 대사를 누르면 워드 보기의 그 줄로. "인쇄 · PDF로 저장"은 한 장에 한 쪽씩.
 * 대본은 읽기만 한다.
 */
import type { Script } from '../core/model';
import { charById, cfgOf } from '../core/model';
import { metrics } from '../core/metrics';
import { icoNext, icoPrev, icoPrint } from './icons';

export interface BookContext {
  root: HTMLElement;
  script: () => Script;
  goTo: (blockId: string) => void;
  /** 책 보기가 지금 보이는지(키보드 넘기기용) */
  isActive: () => boolean;
}

interface Piece {
  kind: 'act' | 'scene' | 'dir' | 'line';
  blockId: string;
  name?: string;
  text: string;
  /** 쪽을 넘겨 이어지는 조각이면 true(인물명을 다시 쓰지 않음) */
  cont?: boolean;
  head: string;
}

interface Page {
  pieces: Piece[];
  /** 쪽 머리(오른쪽 쪽): 이 쪽 첫 조각의 막·장 */
  head: string;
}

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
const reduced = () => mq('(prefers-reduced-motion: reduce)');
/** 펼친 두 쪽이 들어갈 폭(쪽 380px × 2 + 넘기기 버튼)이 안 되면 한 쪽씩 */
const SPREAD_MIN = 2 * 380 + 120;

function piecesOf(s: Script): Piece[] {
  const out: Piece[] = [];
  let act = '';
  let scene = '';
  for (const b of s.blocks) {
    if (b.type === 'act') {
      act = b.text;
      scene = '';
    } else if (b.type === 'scene') scene = b.text;
    const head = [act, scene].filter(Boolean).join(' · ');
    if (b.type === 'line') out.push({ kind: 'line', blockId: b.id, name: charById(s, b.charId)?.name || '?', text: b.text, head });
    else if (b.text.trim()) out.push({ kind: b.type, blockId: b.id, text: b.text, head });
  }
  return out;
}

function pieceHTML(p: Piece): string {
  const t = esc(p.text).replace(/\n/g, '<br>');
  if (p.kind === 'act') return `<h3 class="bact" data-go="${p.blockId}">${t}</h3>`;
  if (p.kind === 'scene') return `<h4 class="bscene" data-go="${p.blockId}">${t}</h4>`;
  if (p.kind === 'dir') return `<p class="bdir" data-go="${p.blockId}">${p.cont ? '' : '('}${t}</p>`; // 닫는 괄호는 텍스트 끝에 붙어 마지막 조각을 따라간다
  return `<div class="bline" data-go="${p.blockId}"><b>${p.cont ? '' : esc(p.name)}</b><span>${t}</span></div>`;
}

export function createBookView(ctx: BookContext) {
  const single = () => (ctx.root.clientWidth || innerWidth) < SPREAD_MIN || mq('(max-width: 900px)');
  let pages: Page[] = [];
  let spread = 0;
  let animating = false;
  let fontsHooked = false;

  /** 쪽 나누기: 보이지 않는 측정용 쪽에 조각을 하나씩 넣어 넘치는지 잰다 */
  function paginate(s: Script): Page[] {
    const all = piecesOf(s);
    // 지문의 닫는 괄호는 마지막 조각에만: 전체 텍스트 끝에 붙여 두고 나눌 때 함께 따라가게 한다
    for (const p of all) if (p.kind === 'dir') p.text = p.text.replace(/\n/g, ' ') + ')';
    const probe = document.createElement('div');
    probe.className = 'bpage bmeasure';
    probe.innerHTML = '<div class="bhead"></div><div class="bbody"></div><div class="bfoot"></div>';
    ctx.root.appendChild(probe);
    const body = probe.querySelector<HTMLElement>('.bbody')!;
    const out: Page[] = [];
    let cur: Page = { pieces: [], head: '' };
    const overflow = () => body.scrollHeight > body.clientHeight + 1;
    const flush = () => {
      if (cur.pieces.length) out.push(cur);
      cur = { pieces: [], head: '' };
      body.innerHTML = '';
    };
    const put = (p: Piece) => {
      if (!cur.pieces.length) cur.head = p.head;
      cur.pieces.push(p);
      body.insertAdjacentHTML('beforeend', pieceHTML(p));
    };
    const pop = () => {
      cur.pieces.pop();
      body.lastElementChild?.remove();
    };
    const queue = [...all];
    let guard = 0;
    while (queue.length && guard++ < 20000) {
      const p = queue.shift()!;
      if (p.kind === 'act' && cur.pieces.length) flush(); // 막은 새 쪽에서
      if (p.kind === 'scene' && queue[0]) {
        // 장 제목은 다음 조각의 첫 줄과 함께 들어갈 때만 이 쪽에
        put(p);
        put({ ...queue[0], text: queue[0].text.split(/\s+/).slice(0, 6).join(' ') });
        const ok = !overflow();
        pop();
        pop();
        if (!ok && cur.pieces.length) flush();
        put(p);
        continue;
      }
      put(p);
      if (!overflow()) continue;
      pop();
      if (p.kind === 'line' || p.kind === 'dir') {
        // 낱말 단위로 이 쪽에 들어가는 만큼만
        const words = p.text.split(/(\s+)/);
        let lo = 0;
        let hi = words.length;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          put({ ...p, text: words.slice(0, mid).join('') });
          const fits = !overflow();
          pop();
          if (fits) lo = mid;
          else hi = mid - 1;
        }
        const firstFew = words.slice(0, lo).join('').trim();
        if (lo > 0 && firstFew) {
          put({ ...p, text: firstFew });
          flush();
          queue.unshift({ ...p, text: words.slice(lo).join('').trim(), cont: true });
          continue;
        }
      }
      if (cur.pieces.length) {
        flush();
        queue.unshift(p);
      } else {
        put(p); // 빈 쪽에도 안 들어가는 조각: 그대로 둔다(잘림)
        flush();
      }
    }
    flush();
    probe.remove();
    return out;
  }

  /** 쪽 번호 n(1 = 표제지)의 HTML */
  function pageHTML(s: Script, n: number): string {
    if (n < 1 || n > pages.length + 1) return '<div class="bpage bblank" aria-hidden="true"></div>';
    if (n === 1) {
      const cast = s.chars.filter((c) => s.blocks.some((b) => b.type === 'line' && b.charId === c.id));
      return `<div class="bpage btitle" data-page="1"><div class="bbody"><h2>${esc(s.title || '제목 없음')}</h2>
        ${cast.length ? `<p class="bcastlabel">등장인물</p><ul class="bcast">${cast.map((c) => `<li>${esc(c.name)}</li>`).join('')}</ul>` : ''}</div></div>`;
    }
    const pg = pages[n - 2];
    const head = n % 2 === 0 ? esc(s.title || '제목 없음') : esc(pg.head);
    return `<div class="bpage ${n % 2 === 0 ? 'bleft' : 'bright'}" data-page="${n}"><div class="bhead">${head}</div><div class="bbody">${pg.pieces.map(pieceHTML).join('')}</div><div class="bfoot">${n}</div></div>`;
  }

  /** 펼침면 k의 왼쪽·오른쪽 쪽 번호. 0번은 (빈 면, 1쪽) */
  const spreadPages = (k: number): [number, number] => [2 * k, 2 * k + 1];
  const total = () => pages.length + 1;
  const maxSpread = () => (single() ? total() - 1 : Math.floor(total() / 2));

  function draw() {
    const s = ctx.script();
    spread = Math.max(0, Math.min(spread, maxSpread()));
    const stage = ctx.root.querySelector<HTMLElement>('.bspread')!;
    let label: string;
    if (single()) {
      stage.innerHTML = pageHTML(s, spread + 1);
      label = `${spread + 1}쪽 / ${total()}쪽`;
    } else {
      const [l, r] = spreadPages(spread);
      stage.innerHTML = pageHTML(s, l) + pageHTML(s, r);
      const shown = [l, r].filter((n) => n >= 1 && n <= total());
      label = `${shown.join('–')}쪽 / ${total()}쪽`;
    }
    ctx.root.querySelector('.bpos')!.textContent = label;
    ctx.root.querySelector<HTMLButtonElement>('.bnav.prev')!.disabled = spread <= 0;
    ctx.root.querySelector<HTMLButtonElement>('.bnav.next')!.disabled = spread >= maxSpread();
  }

  /** 종이 넘기기: 넘어가는 면(앞 = 지금 쪽, 뒤 = 다음 쪽)을 겹쳐 돌린다 */
  function turn(dir: 1 | -1) {
    if (animating) return;
    const target = spread + dir;
    if (target < 0 || target > maxSpread()) return;
    if (reduced() || single() || typeof Element.prototype.animate !== 'function') {
      spread = target;
      draw();
      return;
    }
    const s = ctx.script();
    const stage = ctx.root.querySelector<HTMLElement>('.bspread')!;
    const [l, r] = spreadPages(spread);
    const [nl, nr] = spreadPages(target);
    // 바닥: 넘어가는 동안 보일 쪽들
    stage.innerHTML = dir === 1 ? pageHTML(s, l) + pageHTML(s, nr) : pageHTML(s, nl) + pageHTML(s, r);
    const leaf = document.createElement('div');
    leaf.className = `bleaf ${dir === 1 ? 'to-left' : 'to-right'}`;
    leaf.innerHTML = `<div class="bface front">${pageHTML(s, dir === 1 ? r : l)}</div><div class="bface back">${pageHTML(s, dir === 1 ? nl : nr)}</div>`;
    stage.appendChild(leaf);
    animating = true;
    const anim = leaf.animate(
      dir === 1 ? [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }] : [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }],
      { duration: 520, easing: 'cubic-bezier(.3,.1,.25,1)' },
    );
    const done = () => {
      animating = false;
      spread = target;
      draw();
    };
    anim.onfinish = done;
    anim.oncancel = done;
  }

  function render() {
    const s = ctx.script();
    pages = paginate(s);
    const m = metrics(s);
    ctx.root.innerHTML = `<div class="bwrap">
      <div class="bbar"><span class="gnote">희곡집 판형(신국판) 기준 <b>${total()}쪽</b> · 원고지 ${m.sheets}매 · 예상 ${Math.max(1, Math.round(m.min))}분 (분당 ${cfgOf(s).cpm}자)</span>
        <button class="hbtn" id="bprint">${icoPrint}<span>인쇄 · PDF로 저장</span></button></div>
      <div class="bstage">
        <button class="bnav prev" aria-label="이전 쪽">${icoPrev}</button>
        <div class="bspread"></div>
        <button class="bnav next" aria-label="다음 쪽">${icoNext}</button>
      </div>
      <p class="bpos" aria-live="polite"></p>
      <p class="gnote bhint">← → 키나 쪽을 눌러 넘겨요. 대사를 누르면 워드 보기의 그 줄로 가요.</p>
    </div>
    <div class="bprintall" aria-hidden="true">${Array.from({ length: total() }, (_, i) => pageHTML(s, i + 1)).join('')}</div>`;
    draw();
    if (!fontsHooked && document.fonts && document.fonts.status !== 'loaded') {
      fontsHooked = true;
      document.fonts.ready.then(() => ctx.isActive() && render());
    }
  }

  ctx.root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('#bprint')) return window.print();
    const nav = t.closest<HTMLButtonElement>('.bnav');
    if (nav) return turn(nav.classList.contains('next') ? 1 : -1);
    const go = t.closest<HTMLElement>('[data-go]');
    if (go && !animating) return ctx.goTo(go.dataset.go!);
    const pg = t.closest<HTMLElement>('.bspread .bpage');
    if (pg && !single()) turn(pg.classList.contains('bleft') || pg.classList.contains('bblank') ? -1 : 1);
  });
  document.addEventListener('keydown', (e) => {
    if (!ctx.isActive() || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      turn(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      turn(-1);
    }
  });
  let rz: ReturnType<typeof setTimeout> | undefined;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => ctx.isActive() && ctx.root.querySelector('.bspread') && draw(), 150);
  });

  /** 다른 대본을 열었을 때 첫 펼침면부터 */
  const reset = () => {
    spread = 0;
  };
  return { render, reset, turn, pageCount: () => total() };
}
