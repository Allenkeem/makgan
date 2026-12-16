/**
 * 실제 브라우저 확인 + 화면 캡처.
 *   npm run build && npm run check:browser
 * 설치된 Chrome(없으면 Edge)을 playwright-core로 띄워 dist/를 연다. 브라우저를 따로 내려받지 않는다.
 * 결과: 콘솔에 항목별 통과/실패, figures/에 보기 3종 캡처.
 */
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const figures = resolve(root, 'figures');
mkdirSync(figures, { recursive: true });

const server = await preview({ root, preview: { port: 4173, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];

let browser;
for (const channel of ['chrome', 'msedge']) {
  try {
    browser = await chromium.launch({ channel });
    console.log(`브라우저: ${channel} ${browser.version()}`);
    break;
  } catch {
    /* 다음 채널 */
  }
}
if (!browser) throw new Error('Chrome이나 Edge를 찾지 못했어요.');

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push(['통과', name]);
  } catch (e) {
    results.push(['실패', name + ' — ' + (e?.message || e)]);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, locale: 'ko-KR' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(`${r.status()} ${r.url()}`));
page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errors.push(m.text()));

await page.goto(url);
await page.waitForSelector('#page .blk');
await page.evaluate(() => document.fonts.ready);

const blockCount = () => page.locator('#page .blk').count();
const lastWho = () => page.locator('#page .blk.line .who').last().textContent();

await check('예시 대본 「막차」가 열린다 (블록 127개)', async () => {
  assert((await blockCount()) === 127, `블록 ${await blockCount()}개`);
});

await check('워드 보기 캡처', async () => {
  await page.screenshot({ path: resolve(figures, 'word-view.png'), fullPage: false });
});

await check('마지막 지문 끝에서 Enter → 새 대사, 화자 자동 제안(교대 규칙: 역무원)', async () => {
  const ta = page.locator('#page .blk textarea').last();
  await ta.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  assert((await blockCount()) === 128, `블록 ${await blockCount()}개`);
  assert((await lastWho()) === '역무원', `화자 ${await lastWho()}`);
});

// 실제 한글 IME의 키 이벤트 순서는 흉내 낼 수 없다. 조합 중 Enter로 블록이 생기지 않는지만 본다.
await check('한글 조합 중 Enter로 새 블록이 생기지 않는다 (CDP 조합 시뮬레이션)', async () => {
  const cdp = await ctx.newCDPSession(page);
  const before = await blockCount();
  await cdp.send('Input.imeSetComposition', { text: '그', selectionStart: 1, selectionEnd: 1 });
  await page.keyboard.press('Enter');
  assert((await blockCount()) === before, '조합 중 Enter로 블록이 생김');
  await cdp.send('Input.insertText', { text: '그래' });
  await page.locator('#page .blk textarea').last().fill('그래');
});

await check('"역장:" 입력 → 새 인물 등록·화자 지정', async () => {
  await page.keyboard.press('Enter');
  await page.keyboard.insertText('역장:');
  await page.waitForTimeout(50);
  assert((await lastWho()) === '역장', `화자 ${await lastWho()}`);
  assert((await page.locator('#ccount').textContent()) === '5명', '인물 수');
});

await check('Alt+1 → 첫 인물(수진)로 지정', async () => {
  await page.keyboard.press('Alt+Digit1');
  assert((await lastWho()) === '수진', `화자 ${await lastWho()}`);
});

await check('Alt+Z 되돌리기', async () => {
  await page.keyboard.press('Alt+KeyZ');
  assert((await lastWho()) === '역장', `화자 ${await lastWho()}`);
});

await check('저장 후 새로고침해도 유지 (localStorage)', async () => {
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector('#page .blk');
  assert((await lastWho()) === '역장', `화자 ${await lastWho()}`);
  // 다음 확인과 캡처를 위해 예시 대본으로 되돌린다
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('#page .blk');
});

await check('책 보기: 표제지 → 오른쪽 키로 넘기기(애니메이션) + 캡처', async () => {
  await page.click('[data-view="book"]');
  await page.waitForSelector('#bookv .btitle');
  const label0 = await page.textContent('#bookv .bpos');
  const total = Number(label0.split('/')[1].replace(/[^0-9]/g, ''));
  assert(total >= 9 && total <= 14, `전체 ${total}쪽`); // 「막차」 2막 4장: 10쪽 안팎
  await page.evaluate(() => scrollTo(0, 0));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(220);
  await page.screenshot({ path: resolve(figures, 'book-turning.png') }); // 넘어가는 중
  await page.waitForTimeout(600);
  const label1 = await page.textContent('#bookv .bpos');
  assert(label1.startsWith('2–3쪽'), label1);
  // 쪽이 넘치지 않는지: 모든 쪽 본문이 상자 안에 들어감
  const over = await page.evaluate(() => [...document.querySelectorAll('.bprintall .bbody')].filter((b) => b.scrollHeight > b.clientHeight + 1).length);
  assert(over === 0, `넘친 쪽 ${over}개`);
  await page.screenshot({ path: resolve(figures, 'book-view.png') });
});

await check('연결 지도(예시 대본 2막): 장면 이름에 막이 붙고 막 사이가 벌어짐 + 캡처', async () => {
  await page.click('[data-view="notes"]');
  const labels = await page.locator('#notesv .gn.k-scene text').allTextContents();
  assert(JSON.stringify(labels) === JSON.stringify(['1막 1장', '1막 2장', '2막 1장', '2막 2장']), JSON.stringify(labels));
  await page.locator('#notesv .gmap').scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, -140));
  await page.screenshot({ path: resolve(figures, 'notes-graph-acts.png') });
});

await check('인물별 보기 캡처', async () => {
  await page.click('[data-view="role"]');
  await page.waitForSelector('#rolev .rsheet');
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: resolve(figures, 'role-view.png') });
  await page.click('[data-view="edit"]');
});

await check('.docx 가져오기 (mammoth 번들 지연 로드)', async () => {
  await page.click('#bImport');
  await page.setInputFiles('#fl', resolve(root, 'src/__fixtures__/colon.docx'));
  await page.waitForFunction(() => document.querySelector('#fmsg')?.textContent?.includes('불러옴'), null, { timeout: 10000 });
  const chips = await page.locator('#ana .rchips button').allTextContents();
  assert(chips.length === 3 && chips[0].startsWith('수진'), `후보 ${JSON.stringify(chips)}`);
  await page.screenshot({ path: resolve(figures, 'import-docx.png') });
  await page.click('#go');
  assert((await blockCount()) === 14, `블록 ${await blockCount()}개`);
});

await check('EUC-KR .txt 가져오기', async () => {
  await page.click('#bImport');
  await page.setInputFiles('#fl', resolve(root, 'src/__fixtures__/colon-euckr.txt'));
  await page.waitForFunction(() => document.querySelector('#fmsg')?.textContent?.includes('불러옴'));
  const v = await page.locator('#im').inputValue();
  assert(v.includes('수진: 저기요, 막차 아직 안 끊겼죠?'), '해독 실패');
  await page.keyboard.press('Escape');
});

await check('말투 점검(AI 보조): 데모 대본에서 역무원의 실수 한 줄 표시 + 캡처', async () => {
  await page.click('#bImport');
  await page.setInputFiles('#fl', resolve(root, 'demo/voice-demo.txt'));
  await page.waitForFunction(() => document.querySelector('#fmsg')?.textContent?.includes('불러옴'));
  await page.click('#go');
  await page.click('[data-view="role"]');
  if (!(await page.isChecked('#rvoice'))) await page.check('#rvoice');
  await page.locator('#rolev [data-rc]', { hasText: '역무원' }).click();
  const flags = await page.locator('#rolev .vflag').allTextContents();
  assert(flags.length === 1 && flags[0].includes('셔터 내리니까 빨리들 나가라'), JSON.stringify(flags));
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: resolve(figures, 'voice-check.png') });
});

await check('말투 점검: 2장에서 반말로 바뀐 수진의 장별 변화 표시 + 캡처', async () => {
  await page.locator('#rolev [data-rc]', { hasText: '수진' }).click();
  const drift = page.locator('#rolev .vdrift', { hasText: '반말' });
  assert((await drift.count()) === 1, `변화 표시 ${await drift.count()}개`);
  await drift.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, -260));
  await page.screenshot({ path: resolve(figures, 'voice-drift.png') });
});

await check('설정 노트: 2장에서 막혔을 때 질문 받기 + 캡처', async () => {
  await page.click('[data-view="edit"]');
  await page.click('#bImport');
  await page.setInputFiles('#fl', resolve(root, 'demo/makcha-demo.txt'));
  await page.waitForFunction(() => document.querySelector('#fmsg')?.textContent?.includes('불러옴'));
  await page.click('#go');
  await page.locator('#page .blk textarea', { hasText: '라면 진짜 맛있다' }).click(); // 2장에 커서
  await page.click('[data-view="notes"]');
  await page.click('#ask');
  const qs = await page.locator('#notesv .qtext').allTextContents();
  assert(qs.length === 3 && qs[0].startsWith('2장'), JSON.stringify(qs));
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: resolve(figures, 'notes-questions.png') });
});

await check('설정 노트: 질문에 답하고 카드를 추가하면 충돌 4건 + 캡처', async () => {
  // "수진은 경호에게 어떤 말투를 쓰나요?" 가 나올 때까지 질문을 넘긴다
  for (let k = 0; k < 8 && !(await page.locator('#notesv .qcard', { hasText: '수진은 경호에게' }).count()); k++) await page.click('#ask');
  await page.locator('#notesv .qcard', { hasText: '수진은 경호에게' }).locator('[data-val="존댓말"]').click();
  await page.fill('#nadd input[name="title"]', '첫차');
  await page.click('#nadd button');
  const titles = await page.locator('#notesv .cftitle').allTextContents();
  assert(titles.length === 4, JSON.stringify(titles));
  await page.locator('#notesv .nsec').nth(1).scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, -120));
  await page.screenshot({ path: resolve(figures, 'notes-conflicts.png') });
  await page.locator('#notesv h4', { hasText: '인물' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(figures, 'notes-cards.png') });
});

await check('연결 지도: 인물에 올리면 이어진 것만 보이고, 카드를 누르면 아래 카드로 + 캡처', async () => {
  const map = page.locator('#notesv .gmap');
  await map.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, -140));
  const nodes = await page.locator('#notesv .gn').count();
  assert(nodes >= 7, `노드 ${nodes}개`);
  await page.locator('#notesv .gn', { hasText: '수진' }).hover();
  const lit = await page.locator('#notesv .gmap.focus .gn.on').count();
  assert(lit >= 4, `강조된 노드 ${lit}개`);
  await page.screenshot({ path: resolve(figures, 'notes-graph.png') });
  await page.mouse.move(5, 5);
  await page.locator('#notesv .gn', { hasText: '첫차' }).click();
  await page.waitForTimeout(400);
  assert(await page.locator('#notesv .ncard.flash').count() === 1, '카드로 이동 실패');
});

await check('설정 노트: 근거 링크를 누르면 워드 보기의 그 줄로', async () => {
  await page.locator('#notesv .cf .nev').first().click();
  assert(await page.evaluate(() => document.body.className === '' && document.activeElement?.tagName === 'TEXTAREA'), '이동 실패');
});

await check('한 파일 빌드: 더블클릭처럼 file://로, 인터넷 없이 열고 .docx까지 가져오기', async () => {
  const single = resolve(root, 'dist-single/makgan.html');
  if (!existsSync(single)) throw new Error('dist-single/makgan.html 없음 — npm run build:single 먼저');
  const off = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await off.setOffline(true); // 글꼴 CDN도 막힌 상태 = 오프라인
  const q = await off.newPage();
  const errs2 = [];
  q.on('pageerror', (e) => errs2.push(e.message));
  await q.goto(pathToFileURL(single).href);
  await q.waitForSelector('#page .blk', { timeout: 10000 });
  assert((await q.locator('#page .blk').count()) === 127, '예시 대본이 안 열림');
  await q.click('[data-view="book"]');
  await q.waitForSelector('#bookv .btitle');
  await q.click('[data-view="notes"]');
  await q.click('#ask');
  assert((await q.locator('#notesv .qcard').count()) === 3, '질문 받기 실패');
  await q.click('[data-view="edit"]');
  await q.click('#bImport');
  await q.setInputFiles('#fl', resolve(root, 'src/__fixtures__/colon.docx'));
  await q.waitForFunction(() => document.querySelector('#fmsg')?.textContent?.includes('불러옴'), null, { timeout: 10000 });
  assert(errs2.length === 0, errs2.join(' | '));
  await off.close();
});

await check('페이지 오류 없음', async () => {
  assert(errors.length === 0, errors.join(' | '));
});

await browser.close();
await new Promise((r) => server.httpServer.close(r));

for (const [s, n] of results) console.log(`${s === '통과' ? '✓' : '✗'} ${n}`);
const failed = results.filter(([s]) => s !== '통과').length;
console.log(`\n${results.length - failed}/${results.length} 통과 · 캡처: figures/`);
process.exit(failed ? 1 : 0);
