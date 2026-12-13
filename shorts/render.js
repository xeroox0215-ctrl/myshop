// Render intro.html to frames with a deterministic timeline.
const { chromium } = require('/tmp/node_modules/playwright-core');
const fs = require('fs');

const FPS = 24, DUR = 15.0, OUT = process.argv[2] || '/tmp/frames';
const URL = process.argv[3] || 'http://127.0.0.1:8899/shorts/intro.html';
const FROM = Number(process.argv[4] || 0), TO = Number(process.argv[5] || Math.round(FPS * DUR));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(URL, { waitUntil: 'load' });
  await page.evaluate(() => window.__ready);
  await page.waitForTimeout(300);
  for (let i = FROM; i < TO; i++) {
    await page.evaluate((t) => window.seek(t), i / FPS);
    await page.screenshot({ type: 'jpeg', quality: 90, path: `${OUT}/f${String(i).padStart(4, '0')}.jpg` });
    if (i % 60 === 0) console.log('frame', i);
  }
  await browser.close();
  console.log('done', FROM, TO);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
