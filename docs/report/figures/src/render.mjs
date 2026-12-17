// 보고서 그림을 PNG로 찍는다: node docs/report/figures/src/render.mjs <name> [ko|en ...]
// 설치된 Chrome(없으면 Edge)으로 HTML을 2배 해상도로 렌더한다(scripts/browser-check.mjs와 같은 방식).
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const [name = 'pipeline', ...langs] = process.argv.slice(2);
let browser;
for (const channel of ['chrome', 'msedge']) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {}
}
if (!browser) throw new Error('Chrome/Edge를 찾지 못했습니다.');
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const lang of langs.length ? langs : ['ko', 'en']) {
  await page.goto(pathToFileURL(resolve(here, `${name}.html`)).href + `?lang=${lang}`);
  await page.evaluate(() => document.fonts.ready);
  const size = await page.evaluate(() => ({ width: document.body.offsetWidth, height: document.body.offsetHeight }));
  await page.setViewportSize(size);
  const out = resolve(here, '..', `${name}-${lang}.png`);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, ...size } });
  console.log('저장:', out);
}
await browser.close();
