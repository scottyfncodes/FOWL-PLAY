// Screenshots every screen at iPhone size from a save, e.g. one written by tools/simulate.ts:
//   npx vite-node tools/simulate.ts 2 25 mid.json && node tools/screens.mjs shots mid.json mid
// Pass "fresh" as the save to walk through the first few minutes of a new game instead.
// Needs the built site served (npm run build && npx vite preview --port 4173).
import { chromium, devices } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'shots', savePath, tag = 'save', device = 'iPhone 13', base = 'http://localhost:4173/FOWL-PLAY/'] = process.argv.slice(2);
if (!savePath) {
  console.error('usage: node tools/screens.mjs <out dir> <save file | fresh> [tag] [device] [base url]');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ ...(devices[device] ?? { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }), defaultBrowserType: undefined, deviceScaleFactor: 1 });
if (savePath !== 'fresh') await ctx.addInitScript((s) => { if (!localStorage.getItem('fowlplay.save')) localStorage.setItem('fowlplay.save', s); }, readFileSync(savePath, 'utf8'));
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
let n = 0;
const shot = (name, full = true) => page.screenshot({ path: `${out}/${tag}-${String(++n).padStart(2, '0')}-${name}.png`, fullPage: full });
const tab = async (t) => { await page.click(`.nav button:has-text("${t}")`); await page.waitForTimeout(900); };
await page.goto(base);
await page.waitForTimeout(800);
if (savePath === 'fresh') {
  await shot('welcome', false);
  await page.click('.welcome-root .btn.primary');
  await page.waitForTimeout(300);
  await shot('second', false);
  await page.click('.pick >> nth=1');
  await page.waitForTimeout(600);
}
await shot('course');
await tab('Breed');
await shot('breed');
await tab('Flock');
await shot('flock');
await page.click('.page-row:has-text("Fowldex")');
await page.waitForTimeout(300);
await shot('fowldex', false);
await tab('Flock');
await page.click('.page-row:has-text("Show")');
await page.waitForTimeout(300);
await shot('show');
await tab('Breed');
await page.click('.page-row:has-text("Hatchery")');
await page.waitForTimeout(300);
await shot('hatchery');
await tab('Course');
if (await page.locator('.page-row:has-text("Odd jobs")').count()) {
  await page.click('.page-row:has-text("Odd jobs")');
  await page.waitForTimeout(500);
  await shot('jobs');
  await tab('Course');
}
await tab('Flock');
await page.click('.chicken-card >> nth=0');
await page.waitForTimeout(400);
await shot('detail', false);
await page.click('.modal .close');
await tab('Breed');
if (await page.locator('.breed-cta .btn:enabled').count()) {
  await page.click('.breed-cta .btn');
  await page.waitForTimeout(500);
  await shot('clutch', false);
  for (let i = 0; i < 3; i++) await page.click(`.nest-egg >> nth=${i}`);
  await page.waitForTimeout(1700);
  await shot('keep', false);
  await page.click('.chicks li >> nth=0 >> .btn');
  await page.waitForTimeout(1200);
  await shot('reveal', false);
  await page.click('.reveal .actions .btn >> nth=1');
  await page.waitForTimeout(400);
}
await tab('Course');
if (await page.locator('.head-out .btn').count()) {
  await page.click('.head-out .btn >> nth=0');
  await page.waitForTimeout(1600);
  await shot('outing', false);
  if (await page.locator('.farm-chip.icon').count()) {
    await page.click('.farm-chip.icon');
    await page.waitForTimeout(500);
    await shot('pause', false);
  }
}
await browser.close();
console.log(`${n} screenshots in ${out}`);
