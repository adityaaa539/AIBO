// Draws the app icons from the same lines as src/ui/Wordmark.tsx. Run: node scripts/draw-icons.js
// Needs Playwright with Chromium, which is not a dependency of the app.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'src/ui/Wordmark.tsx'), 'utf8');
const [letters, loop] = source.match(/'M[^']+'/g).map((path) => path.slice(1, -1));

/** `share` is how much of the width the word fills. Android may cut off all but the middle 61%. */
const drawing = (share, lettersColor, loopColor, background) => {
  const width = 134 / share;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"
    viewBox="${67 - width / 2} ${26 - width / 2} ${width} ${width}" style="background:${background}">
    <g fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <path d="${letters}" stroke="${lettersColor}"/><path d="${loop}" stroke="${loopColor}"/>
    </g></svg>`;
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  for (const [name, svg] of [
    ['icon', drawing(0.78, '#fff', '#FF8A1F', '#000')],
    ['icon-foreground', drawing(0.54, '#fff', '#FF8A1F', 'transparent')],
    ['icon-monochrome', drawing(0.54, '#fff', '#fff', 'transparent')],
  ]) {
    await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
    await page.screenshot({ path: join(root, `assets/${name}.png`), omitBackground: true });
  }
  await browser.close();
})();
