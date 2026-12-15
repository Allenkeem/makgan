// @vitest-environment jsdom
/**
 * 화면 스모크 테스트 (jsdom). 실제 브라우저·한글 IME 검증을 대신하지는 못한다.
 * index.html 마크업에 startApp()을 붙이고 주요 흐름이 끝까지 도는지만 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startApp } from '../ui/app';
import { STORAGE_KEY } from '../core/model';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script'));
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const blocks = () => $$('#page .blk');
const speakers = () => $$('#page .blk.line .who').map((w) => w.textContent);

function key(ta: HTMLTextAreaElement, init: KeyboardEventInit) {
  ta.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
}
function type(ta: HTMLTextAreaElement, value: string) {
  ta.value = value;
  ta.setSelectionRange(value.length, value.length);
  ta.dispatchEvent(new InputEvent('input', { bubbles: true }));
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  document.body.className = '';
  document.body.innerHTML = body;
  startApp();
});
afterEach(() => vi.useRealTimers());

describe('화면', () => {
  it('처음 열면 예시 대본 「막차」', () => {
    expect($<HTMLInputElement>('#title').value).toBe('막차');
    expect(blocks()).toHaveLength(21);
    expect($('#sub').textContent).toContain('원고지 4매');
    expect($('#ccount').textContent).toBe('3명');
    expect($$('#outline button').map((b) => b.textContent)).toHaveLength(3);
  });

  it('마지막 대사 끝에서 Enter → 새 대사, 화자는 상대(수진)', () => {
    const ta = blocks().at(-1)!.querySelector('textarea')!;
    ta.setSelectionRange(ta.value.length, ta.value.length);
    key(ta, { key: 'Enter' });
    expect(blocks()).toHaveLength(22);
    expect(speakers().at(-1)).toBe('수진');
    expect(document.activeElement).toBe(blocks().at(-1)!.querySelector('textarea'));
  });

  it('한글 조합 중 Enter는 무시', () => {
    const ta = blocks().at(-1)!.querySelector('textarea')!;
    key(ta, { key: 'Enter', isComposing: true });
    key(ta, { key: 'Enter', keyCode: 229 });
    expect(blocks()).toHaveLength(21);
  });

  it('"이름:" 입력으로 새 인물 등록, 되돌리기로 복구', () => {
    const ta = blocks().at(-1)!.querySelector('textarea')!;
    ta.setSelectionRange(ta.value.length, ta.value.length);
    key(ta, { key: 'Enter' });
    type(blocks().at(-1)!.querySelector('textarea')!, '역장:');
    expect(speakers().at(-1)).toBe('역장');
    expect($('#ccount').textContent).toBe('4명');
    $('#bUndo').click();
    expect($('#ccount').textContent).toBe('3명');
  });

  it('Alt+2 / Tab', () => {
    const ta = blocks()[3].querySelector('textarea')!; // 수진 대사
    key(ta, { key: '™', code: 'Digit2', altKey: true }); // macOS ⌥2처럼 key가 기호여도 code로 판별
    expect(blocks()[3].querySelector('.who')!.textContent).toBe('경호');
    key(blocks()[3].querySelector('textarea')!, { key: 'Tab' });
    expect(blocks()[3].classList.contains('dir')).toBe(true);
  });

  it('보기 3종', () => {
    $('[data-view="book"]').click();
    expect(document.body.classList.contains('book')).toBe(true);
    expect($('#bookv .bspread .btitle h2').textContent).toBe('막차'); // 1쪽 = 표제지
    expect($$('#bookv .bspread .btitle .bcast li').map((li) => li.textContent)).toEqual(['수진', '경호', '역무원']);
    expect($('#bookv .bpos').textContent).toMatch(/^1쪽 \/ \d+쪽$/);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect($('#bookv .bpos').textContent).toMatch(/^2/); // jsdom은 높이를 재지 못해 본문이 한 쪽에 들어간다
    expect($('#bookv .bspread .bline b').textContent).toBe('수진');

    $('[data-view="role"]').click();
    expect($$('#rolev .rchips button').map((b) => b.textContent)).toEqual(['수진', '경호', '역무원']);
    expect($('#rolev .rmeta').textContent).toContain('대사 5개 · 60자 · 2개 장 등장');
    expect(localStorage.getItem(STORAGE_KEY + '-view')).toBe('role');

    $('[data-view="edit"]').click();
    expect(document.body.className).toBe('');
  });

  it('말투 점검(AI 보조): 기본은 꺼짐, 켜면 표시만 하고 본문은 그대로', () => {
    $('[data-view="role"]').click();
    expect($$('#rolev .vflag')).toHaveLength(0);
    expect($$('#rolev .vcount')).toHaveLength(0);
    const before = localStorage.getItem(STORAGE_KEY);

    const box = $<HTMLInputElement>('#rvoice');
    box.checked = true;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect($$('#rolev .rchips .vcount').map((b) => b.closest('button')!.textContent)).toEqual(['역무원2']);
    $<HTMLElement>('#rolev [data-rc] .vcount').closest('button')!.click();
    const flags = $$('#rolev .vflag').map((f) => f.textContent);
    expect(flags).toHaveLength(2);
    expect(flags[0]).toContain('“사람들이 늦는 거지”는 반말');
    expect($('#rolev .vprof').textContent).toContain('해요체 67%');
    expect(localStorage.getItem(STORAGE_KEY + '-voice')).toBe('1');
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before); // 대본은 바뀌지 않음
  });

  it('가져오기: 분석 → 확인 → 불러오기', () => {
    $('#bImport').click();
    const im = $<HTMLTextAreaElement>('#im');
    im.value = '1장\n수진: 안녕\n(웃는다)\n경호: 응';
    im.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    expect($$('#ana .rchips button').map((b) => b.dataset.n)).toEqual(['수진', '경호']);
    expect($<HTMLButtonElement>('#go').disabled).toBe(false);
    $('#go').click();
    expect(blocks().map((b) => b.className.split(' ')[1])).toEqual(['scene', 'line', 'dir', 'line']);
    expect($('#ccount').textContent).toBe('2명');
  });

  it('400ms 뒤 localStorage에 저장', () => {
    type(blocks()[3].querySelector('textarea')!, '바뀐 대사');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    vi.advanceTimersByTime(400);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).blocks[3].text).toBe('바뀐 대사');
    expect($('#status').textContent).toBe('저장됨 · 이 브라우저');
  });

  it('내보내기는 탭 구분 텍스트', () => {
    $('#bExport').click();
    expect($<HTMLTextAreaElement>('#ex').value).toContain('수진\t저기요, 막차 아직 안 끊겼죠?');
  });
});
