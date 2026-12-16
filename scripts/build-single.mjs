/**
 * 한 파일 빌드: 더블클릭으로 열리는 HTML 한 개를 만든다(교수님·사용자가 Node 없이 실행).
 *   npm run build:single   →   dist-single/makgan.html
 *
 * 일반 빌드(dist/)는 모듈 스크립트를 별도 파일로 불러와서, file://로 열면 브라우저가 막는다.
 * 여기서는 지연 로드하던 mammoth(.docx 가져오기)까지 한 덩어리로 묶은 뒤, JS·CSS를 HTML 안에 직접 넣는다.
 * 글꼴(Noto Serif KR, Pretendard)은 CDN에서 불러오며, 오프라인이면 시스템 글꼴로 대체된다.
 */
import { build } from 'vite';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'dist-single');
const stage = resolve(out, 'stage');
mkdirSync(stage, { recursive: true });

await build({
  root,
  logLevel: 'warn',
  build: {
    outDir: stage,
    emptyOutDir: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app[extname]' } },
  },
});

let html = readFileSync(resolve(stage, 'index.html'), 'utf8');
const files = readdirSync(stage);
const js = files.find((f) => f === 'app.js');
const css = files.find((f) => f === 'app.css');
if (!js) throw new Error('app.js가 없습니다: ' + files.join(', '));

// </script> 가 코드 안에 있으면 HTML이 거기서 끊기므로 이스케이프한다
const code = readFileSync(resolve(stage, js), 'utf8').replace(/<\/script/gi, '<\\/script');
html = html.replace(/<script type="module"[^>]*src="[^"]*app\.js"[^>]*><\/script>/, () => '');
if (css) {
  const style = readFileSync(resolve(stage, css), 'utf8').replace(/<\/style/gi, '<\\/style');
  html = html.replace(/<link rel="stylesheet"[^>]*href="[^"]*app\.css"[^>]*>/, () => `<style>\n${style}\n</style>`);
}
// 본문(#page 등)이 그려진 뒤 실행되도록 body 끝에 넣는다
html = html.replace('</body>', () => `<script type="module">\n${code}\n</script>\n</body>`);
if (/(src|href)="\.\//.test(html)) throw new Error('외부 파일 참조가 남아 있습니다');

const target = resolve(out, 'makgan.html');
writeFileSync(target, html);
console.log(`한 파일 빌드 완료: ${target} (${Math.round(html.length / 1024)}KB)`);
