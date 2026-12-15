/**
 * 막간 화면. prototype/index.html의 DOM 코드를 TypeScript로 옮겼다.
 * 규칙·계산은 모두 src/core에 있고, 여기서는 그리기와 이벤트 연결만 한다.
 */
import { addCharacter, cfgOf, charById, emptyScript, indexOfBlock, uid, type BlockType, type Script } from '../core/model';
import { sample } from '../core/sample';
import { History } from '../core/history';
import { gwLines, paginate } from '../core/manuscript';
import { charStats, classify, metrics } from '../core/metrics';
import { detectColon } from '../core/colon';
import {
  applyColon, applyPick, assignNth, canMove, canToggle, checkRename, insertBlock, mergeIntoPrev,
  moveBlock, pressEnter, toggleLineDir,
} from '../core/editor';
import { exportText, roleItems, roleText } from '../core/exporter';
import { analyze, buildPlay, decodeFile, fileKind, type Analysis } from '../core/importer';
import { getPref, loadScript, saveScript, setPref } from '../core/storage';
import { LEVELS, LEVEL_LABEL, analyzeVoice, type VoiceReport } from '../core/voice';
import { extractDocxText } from './docx';
import { createNotesView } from './notesView';
import { icoClose, icoSpot } from './icons';

type View = 'edit' | 'gw' | 'role' | 'notes';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function startApp(): void {
  const store = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const ALT = MAC ? '⌥' : 'Alt+';
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
  const $in = (s: string) => $<HTMLInputElement>(s);
  const page = $('#page');

  let S: Script = loadScript(store) ?? sample();
  const hist = new History(100);
  let cur: string | null = null;
  let spot: string | null = null;
  let pickFor: string | null = null;
  let view: View = 'edit';
  let roleChar: string | null = null;
  let roleCue = true;
  let roleDir = true;
  /** 말투 점검(FR-AI-01 v1). AI 보조 기능이라 기본은 꺼짐 */
  let voiceOn = getPref(store, '-voice') === '1';

  const ch = (id: string | null | undefined) => charById(S, id);
  const idx = (id: string | null | undefined) => indexOfBlock(S, id);
  const grow = (ta: HTMLTextAreaElement) => {
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
  };
  const growAll = () => page.querySelectorAll('textarea').forEach(grow);

  /* ── 저장·되돌리기 (6.9, FR-BO-09) ── */
  const stat = (t: string) => ($('#status').textContent = t);
  let saveT: ReturnType<typeof setTimeout> | undefined;
  function save() {
    stat('저장 중…');
    clearTimeout(saveT);
    saveT = setTimeout(() => stat(saveScript(store, S) ? '저장됨 · 이 브라우저' : '브라우저 저장 불가 · 내보내기로 보관하세요'), 400);
  }
  const snap = () => hist.snap(S);
  function doUndo() {
    const prev = hist.pop();
    if (!prev) return;
    S = prev;
    renderAll(cur);
    save();
  }
  // 글자 입력은 1.2초 묶음마다 스냅샷 하나
  let armed = false;
  let armT: ReturnType<typeof setTimeout> | undefined;
  function textSnap() {
    if (!armed) {
      snap();
      armed = true;
    }
    clearTimeout(armT);
    armT = setTimeout(() => (armed = false), 1200);
  }

  /* ── 워드 보기 ── */
  function blockHTML(b: Script['blocks'][number]) {
    const cls = 'blk ' + b.type + (b.id === cur ? ' cur' : '') + (b.type === 'line' && spot && b.charId === spot ? ' on' : '');
    const ta = (ph: string) => `<textarea rows="1" placeholder="${ph}" aria-label="${ph}">${esc(b.text)}</textarea>`;
    if (b.type === 'act') return `<div class="${cls}" data-id="${b.id}">${ta('막 제목')}</div>`;
    if (b.type === 'scene') return `<div class="${cls}" data-id="${b.id}">${ta('장 제목 · 시간과 장소')}</div>`;
    if (b.type === 'dir') return `<div class="${cls}" data-id="${b.id}"><span class="lab">지문</span>${ta('지문 · 동작, 조명, 등퇴장')}</div>`;
    const c = ch(b.charId);
    return `<div class="${cls}" data-id="${b.id}"><button class="who${c ? '' : ' none'}" style="--c:${c ? c.color : 'transparent'}" title="인물 바꾸기">${c ? esc(c.name) : '인물?'}</button>${ta('대사')}</div>`;
  }
  function renderPage(fid?: string | null, caret?: number) {
    page.classList.toggle('spotting', !!spot);
    page.innerHTML = S.blocks.length
      ? S.blocks.map(blockHTML).join('')
      : '<div class="empty"><p>아직 아무것도 없어요.</p><button class="hbtn" id="first" style="border-color:var(--line)">첫 대사 쓰기</button></div>';
    growAll();
    const f = document.getElementById('first');
    if (f) f.onclick = () => add('line');
    if (fid) focusBlock(fid, caret);
  }
  function focusBlock(id: string, caret?: number) {
    const ta = page.querySelector<HTMLTextAreaElement>(`[data-id="${id}"] textarea`);
    if (!ta) return;
    ta.focus();
    const p = Math.min(caret ?? 0, ta.value.length);
    ta.setSelectionRange(p, p);
  }

  /* ── 옆 패널: 인물·분량·구조 ── */
  function renderSide() {
    $in('#title').value = S.title || '';
    const nL = S.blocks.filter((b) => b.type === 'line').length;
    const nS = S.blocks.filter((b) => b.type === 'scene').length;
    const M = metrics(S);
    const cf = cfgOf(S);
    const n = (x: number) => x.toLocaleString('ko-KR');
    $('#sub').textContent = `등장인물 ${S.chars.length}명 · ${nS}개 장 · 대사 ${nL}개 · ${n(M.all)}자 · 원고지 ${M.sheets}매`;
    const sum = $('#sum');
    sum.innerHTML =
      `<div><b>${n(M.all)}</b><span>글자 (공백 제외 ${n(M.nows)})</span></div><div><b>${n(M.sheets)}매</b><span>200자 원고지</span></div><div><b>약 ${n(Math.max(1, Math.round(M.min)))}분</b><span>예상 공연 시간</span></div>` +
      `<p class="kind" style="grid-column:1/-1;margin-top:6px"><strong>${classify(M.min, cf)}</strong><span>단막 &lt; ${cf.short}분 ≤ 중막 &lt; ${cf.long}분 ≤ 장막</span></p>`;
    sum.style.display = 'grid';
    sum.className = 'sum';
    $in('#cpm').value = String(cf.cpm);
    $in('#cshort').value = String(cf.short);
    $in('#clong').value = String(cf.long);
    $('#ccount').textContent = S.chars.length + '명';
    const st = charStats(S);
    $('#chars').innerHTML =
      S.chars
        .map(
          (c, i) =>
            `<div class="chr" data-c="${c.id}"><span class="dot" style="--c:${c.color}"></span><input value="${esc(c.name)}" aria-label="인물 이름">${i < 9 ? `<kbd>${ALT}${i + 1}</kbd>` : '<span></span>'}<button class="ib" data-spot aria-pressed="${spot === c.id}" title="이 인물 대사만 강조" aria-label="${esc(c.name)} 대사만 강조">${icoSpot}</button><button class="ib" data-del ${st[c.id] ? 'disabled title="대사가 있는 인물은 삭제할 수 없어요"' : 'title="삭제"'} aria-label="${esc(c.name)} 삭제">${icoClose}</button></div>`,
        )
        .join('') || '<p class="note">인물을 추가하거나 대사 칸에 “이름:”을 입력하세요.</p>';
    const lens = Object.values(st).map((x) => x.len);
    const mx = Math.max(1, ...lens);
    const tot = lens.reduce((a, b) => a + b, 0) || 1;
    $('#stats').innerHTML =
      S.chars
        .filter((c) => st[c.id])
        .sort((a, b) => st[b.id].len - st[a.id].len)
        .map(
          (c) =>
            `<div class="bar" style="--c:${c.color}"><b>${esc(c.name)}</b><i style="width:${((st[c.id].len / mx) * 100).toFixed(1)}%"></i><em>${st[c.id].count}개 · ${Math.round((st[c.id].len / tot) * 100)}%</em></div>`,
        )
        .join('') || '<p class="note">대사가 생기면 인물별 분량이 보여요.</p>';
    $('#outline').innerHTML =
      S.blocks
        .filter((b) => b.type === 'act' || b.type === 'scene')
        .map((b) => `<button class="${b.type === 'scene' ? 's' : ''}" data-go="${b.id}">${esc(b.text || '(제목 없음)')}</button>`)
        .join('') || '<p class="note">+ 막, + 장으로 구조를 만들어요.</p>';
  }
  function renderAll(fid?: string | null, caret?: number) {
    renderPage(fid, caret);
    renderSide();
    if (view === 'gw') renderGW();
    if (view === 'role') renderRole();
    if (view === 'notes') notesView.render();
  }
  let sideT: ReturnType<typeof setTimeout> | undefined;
  const sideLater = () => {
    clearTimeout(sideT);
    sideT = setTimeout(renderSide, 300);
  };

  /* ── 인물별 보기 (FR-RV-*) ── */
  function renderRole() {
    const box = $('#rolev');
    const used = S.chars.filter((c) => S.blocks.some((b) => b.type === 'line' && b.charId === c.id));
    if (!used.length) {
      box.innerHTML = '<div class="rsheet"><p class="empty">대사가 있는 인물이 아직 없어요.</p></div>';
      return;
    }
    if (!used.some((c) => c.id === roleChar)) roleChar = used[0].id;
    const c = ch(roleChar)!;
    const it = roleItems(S, c.id, { dir: roleDir });
    const lines = it.filter((x) => x.k === 'line');
    const scenes = [...new Set(lines.map((x) => x.h))];
    const len = lines.reduce((a, x) => a + [...x.b.text.replace(/\s/g, '')].length, 0);
    const V: VoiceReport | null = voiceOn ? analyzeVoice(S) : null;
    const pct = (p: number) => `${Math.round(p * 100)}%`;
    let h = '';
    let last: string | null = null;
    it.forEach((x) => {
      if (x.h !== last) {
        const d = V?.drift.find((v) => v.charId === c.id && v.scene === x.h);
        const badge = d
          ? ` <span class="vdrift" title="KL(이 장 ‖ 나머지 장) = ${d.bits.toFixed(2)}비트">이 장에서 말투 변화 · ${LEVEL_LABEL[d.rising]} 쪽으로 (${d.bits.toFixed(1)}비트)</span>`
          : '';
        h += `<p class="rh">${esc(x.h || '장 구분 없음')}${badge}</p>`;
        last = x.h;
      }
      if (x.k === 'dir') {
        h += `<button class="rl" data-go="${x.b.id}"><span class="rr dirr"><b>지문</b><span>${esc(x.b.text)}</span></span></button>`;
        return;
      }
      const q = roleCue && x.cue ? `<span class="rr cue"><b>${esc(ch(x.cue.charId)?.name || '?')}</b><span>${esc(x.cue.text)}</span></span>` : '';
      const flags = V ? V.flags.filter((f) => f.blockId === x.b.id && f.charId === c.id) : [];
      const fl = flags
        .map(
          (f) =>
            `<span class="vflag">말투 다름 · “${esc(f.sentence)}”는 ${LEVEL_LABEL[f.level]}. 평소엔 ${LEVEL_LABEL[f.usual]}이고, 이 인물이 ${LEVEL_LABEL[f.level]}을 쓸 확률은 ${pct(f.prob)} (놀람도 ${f.bits.toFixed(1)}비트)</span>`,
        )
        .join('');
      h += `<button class="rl${flags.length ? ' vhit' : ''}" data-go="${x.b.id}">${q}<span class="rr me"><b>${esc(c.name)}</b><span>${esc(x.b.text)}</span></span>${fl}</button>`;
    });
    const nFlags = (id: string) => (V ? V.flags.filter((f) => f.charId === id).length : 0);
    const prof = V?.profile[c.id];
    const profN = prof ? prof.formal + prof.polite + prof.plain : 0;
    const voiceBox = V
      ? `<div class="vprof"><b>평소 말투</b> ${
          profN
            ? LEVELS.map((l) => `<span class="vbar"><i style="width:${(prof![l] / profN) * 100}%"></i></span>${LEVEL_LABEL[l]} ${pct(prof![l] / profN)}`).join(' · ') +
              ` <span class="gnote">(말투를 판정한 문장 ${profN}개)</span>`
            : '<span class="gnote">말투를 판정할 수 있는 문장이 아직 없어요.</span>'
        }<p class="gnote">이 대본에서 이 인물이 쓴 문장 끝 어미의 분포예요. 평소와 다른 문장(놀람도 3비트 이상)과 말투가 바뀐 장을 표시만 하고, 본문은 바꾸지 않아요. 의도한 변화라면 그대로 두세요.</p></div>`
      : '';
    box.innerHTML = `<div class="rsheet"><div class="rchips">${used.map((u) => `<button data-rc="${u.id}" aria-pressed="${u.id === roleChar}"><span class="dot" style="--c:${u.color}"></span>${esc(u.name)}${nFlags(u.id) ? `<span class="vcount" title="말투 다름 ${nFlags(u.id)}곳">${nFlags(u.id)}</span>` : ''}</button>`).join('')}</div>
 <div class="rmeta"><span><b>${esc(c.name)}</b> · 대사 ${lines.length}개 · ${len.toLocaleString('ko-KR')}자 · ${scenes.length}개 장 등장</span>
 <label><input type="checkbox" id="rcue" ${roleCue ? 'checked' : ''}>앞 대사(큐)</label><label><input type="checkbox" id="rdir" ${roleDir ? 'checked' : ''}>이름이 나오는 지문</label>
 <label><input type="checkbox" id="rvoice" ${voiceOn ? 'checked' : ''}>말투 점검 <span class="aitag">AI 보조</span></label>
 <button class="hbtn" id="rcopy">배역 대본 복사</button></div>${voiceBox}${h}<p class="gnote" style="color:var(--mute);margin-top:18px">줄을 누르면 워드 보기의 그 위치로 이동해요.</p></div>`;
  }
  const currentRoleText = () => (roleChar ? roleText(S, roleChar, { cue: roleCue, dir: roleDir }) : '');
  $('#rolev').addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const rc = t.closest<HTMLElement>('[data-rc]');
    if (rc) {
      roleChar = rc.dataset.rc!;
      renderRole();
      return;
    }
    if (t.id === 'rcopy') {
      try {
        await navigator.clipboard.writeText(currentRoleText());
        t.textContent = '복사됨';
      } catch {
        openModal(`<h3>배역 대본</h3><p>아래 내용을 선택해 복사하세요.</p><textarea readonly>${esc(currentRoleText())}</textarea><div class="row"><button class="hbtn" id="mx">닫기</button></div>`);
        $('#mx').onclick = closeModal;
      }
      return;
    }
    const g = t.closest<HTMLElement>('[data-go]');
    if (g) goToBlock(g.dataset.go!);
  });
  /** 다른 보기에서 워드 보기의 그 블록으로 이동 */
  function goToBlock(id: string) {
    setView('edit');
    const el = page.querySelector(`[data-id="${id}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      focusBlock(id, 0);
    }
  }

  /* ── 설정 노트 보기 (FR-NT·FR-QS·FR-CF) ── */
  const notesView = createNotesView({ root: $('#notesv'), script: () => S, snap, save, goTo: goToBlock, currentBlock: () => cur });
  /** 대본을 통째로 바꿀 때: 이전 대본의 설정 노트와 질문 상태를 비운다(인물 id가 모두 바뀜) */
  const resetNotes = () => {
    delete S.notes;
    delete S.qa;
    delete S.okConflicts;
    notesView.reset();
  };

  $('#rolev').addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'rcue') roleCue = t.checked;
    if (t.id === 'rdir') roleDir = t.checked;
    if (t.id === 'rvoice') {
      voiceOn = t.checked;
      setPref(store, '-voice', voiceOn ? '1' : '0');
    }
    renderRole();
  });

  /* ── 원고지 보기 (FR-VW-02) ── */
  function renderGW() {
    const P = paginate(gwLines(S));
    $('#gwv').innerHTML =
      P.map(
        (r, i) =>
          `<div class="gws"><div class="gh"><span>${esc(S.title || '제목 없음')}</span><span>${i + 1} / ${P.length}</span></div><div class="gf">${r.map((row) => `<div class="gr">${row.map((c) => `<span class="gc">${esc(c)}</span>`).join('')}</div>`).join('')}</div></div>`,
      ).join('') + '<p class="gnote">원고지 보기는 읽기 전용이에요. 고치려면 워드 보기로 돌아가세요.</p>';
  }

  /* ── 보기 전환 (6.8, FR-VW-04) ── */
  function setView(v: View) {
    view = v;
    document.body.classList.toggle('gw', v === 'gw');
    document.body.classList.toggle('role', v === 'role');
    document.body.classList.toggle('notes', v === 'notes');
    if (v === 'role') renderRole();
    if (v === 'notes') notesView.render();
    document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    if (v === 'gw') renderGW();
    else growAll();
    setPref(store, '-view', v);
  }
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view as View)));
  (
    [
      ['cpm', 'cpm'],
      ['cshort', 'short'],
      ['clong', 'long'],
    ] as const
  ).forEach(([id, k]) =>
    $in('#' + id).addEventListener('change', (e) => {
      const v = +(e.target as HTMLInputElement).value;
      if (!(v > 0)) return renderSide();
      S.cfg = Object.assign(cfgOf(S), { [k]: v });
      renderSide();
      save();
    }),
  );

  /* ── 편집 ── */
  function add(type: BlockType) {
    snap();
    const nb = insertBlock(S, cur ? idx(cur) : -1, type);
    cur = nb.id;
    renderAll(nb.id, 0);
    save();
  }
  function checkColon(ta: HTMLTextAreaElement, b: Script['blocks'][number]) {
    if (b.type !== 'line' && b.type !== 'dir') return;
    const hit = detectColon(ta.value, ta.selectionStart, ta.selectionEnd);
    if (!hit) return;
    snap();
    applyColon(S, b, hit);
    renderAll(b.id, 0);
    save();
  }
  const blockOf = (ta: HTMLElement) => S.blocks[idx((ta.closest('.blk') as HTMLElement).dataset.id)];

  page.addEventListener('input', (e) => {
    const ta = e.target as HTMLTextAreaElement;
    if (ta.tagName !== 'TEXTAREA') return;
    const b = blockOf(ta);
    if (!b) return;
    textSnap();
    b.text = ta.value;
    grow(ta);
    save();
    sideLater();
    if (!(e as InputEvent).isComposing) checkColon(ta, b);
  });
  page.addEventListener('compositionend', (e) => {
    const ta = e.target as HTMLTextAreaElement;
    if (ta.tagName !== 'TEXTAREA') return;
    const b = blockOf(ta);
    if (b) checkColon(ta, b);
  });
  page.addEventListener('focusin', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.blk');
    if (!el) return;
    cur = el.dataset.id!;
    page.querySelectorAll('.blk.cur').forEach((x) => x.classList.remove('cur'));
    el.classList.add('cur');
  });
  page.addEventListener('click', (e) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('.who');
    if (w && w.tagName === 'BUTTON') openPick(w, (w.closest('.blk') as HTMLElement).dataset.id!);
  });
  /* 키 처리 순서는 제안서 6.2. 한글 조합 중에는 아무것도 하지 않는다. */
  page.addEventListener('keydown', (e) => {
    const ta = e.target as HTMLTextAreaElement;
    if (ta.tagName !== 'TEXTAREA' || e.isComposing || e.keyCode === 229) return;
    const i = idx((ta.closest('.blk') as HTMLElement).dataset.id);
    const b = S.blocks[i];
    if (!b) return;
    const p = ta.selectionStart;
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      snap();
      const f = pressEnter(S, i, ta.value, p, ta.selectionEnd);
      cur = f.id;
      renderAll(f.id, f.caret);
      save();
      return;
    }
    if (e.altKey && /^Digit[1-9]$/.test(e.code)) {
      e.preventDefault();
      const n = +e.code.slice(5);
      if (S.chars[n - 1]) {
        snap();
        assignNth(S, i, n);
        renderAll(b.id, p);
        save();
      }
      return;
    }
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && canToggle(b)) {
      e.preventDefault();
      snap();
      toggleLineDir(S, i);
      renderAll(b.id, p);
      save();
      return;
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const d = e.key === 'ArrowUp' ? -1 : 1;
      if (!canMove(S, i, d)) return;
      snap();
      moveBlock(S, i, d);
      renderAll(b.id, p);
      save();
      return;
    }
    if (e.altKey && e.code === 'KeyZ') {
      e.preventDefault();
      doUndo();
      return;
    }
    if (e.key === 'Backspace' && p === 0 && ta.selectionEnd === 0 && i > 0) {
      e.preventDefault();
      snap();
      const f = mergeIntoPrev(S, i);
      renderAll(f.id, f.caret);
      save();
      return;
    }
    if (e.key === 'ArrowUp' && !e.shiftKey && p === 0 && i > 0) {
      e.preventDefault();
      focusBlock(S.blocks[i - 1].id, 1e9);
      return;
    }
    if (e.key === 'ArrowDown' && !e.shiftKey && ta.selectionEnd === ta.value.length && i < S.blocks.length - 1) {
      e.preventDefault();
      focusBlock(S.blocks[i + 1].id, 0);
    }
  });

  /* ── 인물 선택 창 (FR-SP-04) ── */
  const pick = $('#pick');
  function openPick(btn: HTMLElement, id: string) {
    pickFor = id;
    const r = btn.getBoundingClientRect();
    pick.innerHTML =
      S.chars.map((c, i) => `<button data-c="${c.id}" role="menuitem"><span class="dot" style="--c:${c.color}"></span>${esc(c.name)}${i < 9 ? `<kbd>${ALT}${i + 1}</kbd>` : ''}</button>`).join('') +
      `<button data-c="dir" role="menuitem">지문으로 바꾸기<kbd>Tab</kbd></button><input id="pnew" placeholder="새 인물 이름 + Enter">`;
    pick.style.display = 'block';
    const w = pick.offsetWidth;
    const h = pick.offsetHeight;
    pick.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    pick.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
    pick.querySelector<HTMLElement>('button')?.focus();
  }
  const closePick = () => {
    pick.style.display = 'none';
    pickFor = null;
  };
  function doPick(v: string) {
    const i = idx(pickFor);
    if (i < 0) return closePick();
    const b = S.blocks[i];
    snap();
    applyPick(b, v);
    closePick();
    renderAll(b.id, 1e9);
    save();
  }
  pick.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (t) doPick(t.dataset.c!);
  });
  pick.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const id = pickFor;
      closePick();
      if (id) focusBlock(id, 1e9);
    }
    const t = e.target as HTMLInputElement;
    if (t.id === 'pnew' && e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const n = t.value.trim();
      if (!n) return;
      const c = S.chars.find((x) => x.name === n) || addCharacter(S, n);
      doPick(c.id);
    }
  });
  document.addEventListener('mousedown', (e) => {
    const t = e.target as HTMLElement;
    if (pick.style.display === 'block' && !pick.contains(t) && !t.closest('.who')) closePick();
  });

  /* ── 인물 관리 (FR-CH-*) ── */
  $('#chars').addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const r = t.closest<HTMLElement>('.chr');
    if (!r || t.tagName !== 'INPUT') return;
    const c = ch(r.dataset.c)!;
    const res = checkRename(S, c, t.value);
    if (res !== 'ok') {
      t.value = c.name;
      if (res === 'duplicate') stat('이미 있는 인물 이름이에요');
      return;
    }
    snap();
    c.name = t.value.trim();
    renderAll();
    save();
  });
  $('#chars').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const r = t.closest<HTMLElement>('.chr');
    if (!r) return;
    const id = r.dataset.c!;
    if (t.closest('[data-spot]')) {
      spot = spot === id ? null : id;
      renderAll();
    }
    const del = t.closest<HTMLButtonElement>('[data-del]');
    if (del && !del.disabled) {
      snap();
      S.chars = S.chars.filter((c) => c.id !== id);
      if (spot === id) spot = null;
      renderAll();
      save();
    }
  });
  $('#addc').addEventListener('submit', (e) => {
    e.preventDefault();
    const n = $in('#newc').value.trim();
    if (!n || S.chars.some((c) => c.name === n)) return;
    snap();
    addCharacter(S, n);
    $in('#newc').value = '';
    renderSide();
    save();
  });
  $('#outline').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
    if (!t) return;
    const el = page.querySelector(`[data-id="${t.dataset.go}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      focusBlock(t.dataset.go!, 0);
    }
  });
  $in('#title').addEventListener('input', (e) => {
    S.title = (e.target as HTMLInputElement).value;
    save();
  });
  document.querySelectorAll<HTMLElement>('[data-add]').forEach((b) => b.addEventListener('click', () => add(b.dataset.add as BlockType)));
  $('#bUndo').onclick = doUndo;
  $in('#nw').addEventListener('input', (e) => {
    const v = (e.target as HTMLInputElement).value;
    document.documentElement.style.setProperty('--namew', v + 'em');
    growAll();
    setPref(store, '-nw', v);
  });

  /* ── 모달: 내보내기·가져오기·새 대본 ── */
  const modal = $('#modal');
  const mbox = $('#mbox');
  function openModal(h: string) {
    mbox.innerHTML = h;
    modal.style.display = 'grid';
    mbox.querySelector<HTMLElement>('textarea,button')?.focus();
  }
  const closeModal = () => (modal.style.display = 'none');
  modal.addEventListener('mousedown', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.style.display === 'grid') closeModal();
  });

  $('#bExport').onclick = () => {
    openModal(
      `<h3>텍스트로 내보내기</h3><p>인물명과 대사가 탭으로 구분돼요. 워드·한글에 붙여 넣고 탭 위치만 맞추면 정렬이 유지됩니다.</p><textarea readonly id="ex"></textarea><div class="row"><button class="hbtn" id="mx">닫기</button><button class="hbtn pri" id="cp">복사</button></div>`,
    );
    const ex = $<HTMLTextAreaElement>('#ex');
    ex.value = exportText(S);
    $('#mx').onclick = closeModal;
    $('#cp').onclick = async () => {
      try {
        await navigator.clipboard.writeText(ex.value);
        $('#cp').textContent = '복사됨';
      } catch {
        ex.select();
        $('#cp').textContent = '선택됨 · Ctrl+C';
      }
    };
  };

  $('#bImport').onclick = () => {
    openModal(`<h3>희곡 가져오기</h3><p>.txt·.docx 파일을 올리거나 본문을 붙여 넣으세요. “이름: 대사”, “이름[탭]대사”, “이름 대사”, 이름만 있는 줄 다음 대사 등 흔한 형식을 자동으로 구분해요. 괄호 줄은 지문, “1장·#·S#1” 줄은 장, “1막·【】” 줄은 막으로 읽습니다.</p>
 <div class="row" style="justify-content:flex-start;margin:0 0 10px"><label class="hbtn" style="display:inline-flex;align-items:center">파일 선택 (.txt · .docx)<input type="file" id="fl" accept=".txt,.md,.fountain,.docx,text/plain" hidden></label><span class="gnote" id="fmsg"></span></div>
 <textarea id="im" placeholder="수진: 저기요, 막차 아직 안 끊겼죠?&#10;(역무원, 빗자루질을 멈추지 않는다.)&#10;역무원: 방금 떠났어요."></textarea><div id="ana"></div>
 <div class="row"><button class="hbtn" id="mx">취소</button><button class="hbtn pri" id="go" disabled>이대로 불러오기</button></div>`);
    let A: Analysis | null = null;
    let off = new Set<string>();
    let T: ReturnType<typeof setTimeout> | undefined;
    const im = $<HTMLTextAreaElement>('#im');
    const go = $<HTMLButtonElement>('#go');
    const names = () => A!.cand.map((c) => c.name).filter((n) => !off.has(n));
    const show = () => {
      const box = $('#ana');
      if (!A || !A.L.some((l) => l.t)) {
        box.innerHTML = '';
        go.disabled = true;
        return;
      }
      const r = buildPlay(A.L, names());
      const k = (t: string) => r.blocks.filter((b) => b.type === t).length;
      box.innerHTML = `<p style="margin:12px 0 6px;color:var(--ptext)">찾은 인물 <span class="gnote">눌러서 인물에서 빼거나 다시 넣어요</span></p><div class="rchips">${A.cand.map((c) => `<button data-n="${esc(c.name)}" aria-pressed="${!off.has(c.name)}">${esc(c.name)} <span class="gnote">${c.count}</span></button>`).join('') || '<span class="gnote">인물을 찾지 못했어요. 모든 줄이 지문으로 들어갑니다.</span>'}</div>
  <p class="gnote">막 ${k('act')} · 장 ${k('scene')} · 대사 ${k('line')} · 지문 ${k('dir')}</p>
  <div class="prev">${r.blocks
    .slice(0, 14)
    .map((b) => `<div class="rr${b.type === 'line' ? '' : ' dirr'}"><b>${b.type === 'line' ? esc(r.chars.find((c) => c.id === b.charId)!.name) : b.type === 'act' ? '막' : b.type === 'scene' ? '장' : '지문'}</b><span>${esc(b.text)}</span></div>`)
    .join('')}${r.blocks.length > 14 ? `<p class="gnote">… 외 ${r.blocks.length - 14}개 블록</p>` : ''}</div>`;
      go.disabled = !r.blocks.length;
    };
    const run = () => {
      A = analyze(im.value);
      show();
    };
    im.addEventListener('input', () => {
      clearTimeout(T);
      T = setTimeout(run, 250);
    });
    $('#ana').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]');
      if (!b) return;
      const n = b.dataset.n!;
      if (off.has(n)) off.delete(n);
      else off.add(n);
      show();
    });
    $in('#fl').addEventListener('change', async (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      const msg = $('#fmsg');
      msg.textContent = '읽는 중…';
      try {
        const buf = await f.arrayBuffer();
        const kind = fileKind(f.name);
        if (kind === 'unsupported') {
          msg.textContent = 'HWP·PDF·DOC는 아직 못 읽어요. 텍스트(.txt)로 저장하거나 본문을 복사해 붙여 넣어 주세요.';
          return;
        }
        im.value = kind === 'docx' ? await extractDocxText(buf) : decodeFile(buf);
        msg.textContent = f.name + ' 불러옴';
        off = new Set();
        run();
      } catch {
        msg.textContent = '파일을 읽지 못했어요. 본문을 복사해 붙여 넣어 주세요.';
      }
    });
    $('#mx').onclick = closeModal;
    go.onclick = () => {
      if (!A) return;
      const r = buildPlay(A.L, names());
      if (!r.blocks.length) return;
      snap();
      S.chars = r.chars;
      S.blocks = r.blocks;
      resetNotes();
      spot = null;
      roleChar = null;
      closeModal();
      setView('edit');
      renderAll();
      save();
    };
  };

  $('#bNew').onclick = () => {
    openModal(
      `<h3>새 대본을 시작할까요?</h3><p>지금 대본은 지워지지만 되돌리기로 한 번 복구할 수 있어요. 필요하면 먼저 내보내기로 보관하세요.</p><div class="row"><button class="hbtn" id="smp">예시 대본 다시 불러오기</button><button class="hbtn" id="mx">취소</button><button class="hbtn pri" id="go">새로 시작</button></div>`,
    );
    $('#mx').onclick = closeModal;
    $('#smp').onclick = () => {
      snap();
      S = sample();
      notesView.reset();
      spot = null;
      closeModal();
      renderAll();
      save();
    };
    $('#go').onclick = () => {
      snap();
      S = emptyScript(uid);
      notesView.reset();
      spot = null;
      closeModal();
      renderAll(S.blocks[2].id, 0);
      save();
    };
  };

  $('#help').innerHTML = (
    [
      ['Enter', '다음 대사 (화자 자동 제안)'],
      ['Shift+Enter', '대사 안에서 줄바꿈'],
      [ALT + '1~9', '현재 줄의 인물 지정'],
      ['이름:', '줄 맨 앞에 입력하면 인물 지정·자동 등록'],
      ['Tab', '대사 ↔ 지문 전환'],
      ['빈 대사에서 Enter', '지문으로 전환'],
      [ALT + '↑/↓', '블록 위아래 이동'],
      [ALT + 'Z', '되돌리기'],
    ] as const
  )
    .map(([k, t]) => `<li><kbd>${esc(k)}</kbd>${esc(t)}</li>`)
    .join('');

  /* ── 시작 ── */
  const w = getPref(store, '-nw');
  if (w) {
    $in('#nw').value = w;
    document.documentElement.style.setProperty('--namew', w + 'em');
  }
  renderAll();
  stat('저장됨 · 이 브라우저');
  const v = getPref(store, '-view');
  if (v === 'gw' || v === 'role' || v === 'notes') setView(v);
  document.fonts?.ready.then(growAll);
  let rz: ReturnType<typeof setTimeout> | undefined;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(growAll, 150);
  });
}
