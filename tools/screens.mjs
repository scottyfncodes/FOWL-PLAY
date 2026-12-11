// Screenshots every screen at iPhone size from a save, e.g. one written by tools/simulate.ts:
//   npx vite-node tools/simulate.ts 2 25 mid.json && node tools/screens.mjs shots mid.json mid
// Needs the built site served (npm run build && npx vite preview --port 4173).
import { chromium, devices } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
const [out = 'shots', savePath, tag = 'save', base = 'http://localhost:4173/FOWL-PLAY/'] = process.argv.slice(2);
if (!savePath) {
  console.error('usage: node tools/screens.mjs <out dir> <save file> [tag] [base url]');
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1 });
await ctx.addInitScript((s) => { if (!localStorage.getItem('fowlplay.save')) localStorage.setItem('fowlplay.save', s); }, readFileSync(savePath, 'utf8'));
const page = await ctx.newPage();
let n = 0;
const shot = (name) => page.screenshot({ path: `${out}/${tag}-${String(++n).padStart(2, '0')}-${name}.png`, fullPage: true });
await page.goto(base);
await page.waitForTimeout(800);
await shot('farm');
for (const t of ['Coop', 'Breed', 'Hatchery']) {
  await page.click(`.nav button:has-text("${t}")`);
  await page.waitForTimeout(400);
  await shot(t.toLowerCase());
}
await page.click('.subtabs button:has-text("Chicken Show")');
await page.waitForTimeout(300);
await shot('show');
await page.click('.nav button:has-text("Fowldex")');
for (const t of ['Flock', 'Abilities', 'Breeds', 'Traits', 'Milestones']) {
  await page.click(`.subtabs button:has-text("${t}")`);
  await page.waitForTimeout(300);
  await shot(`dex-${t.toLowerCase()}`);
}
await page.click('.nav button:has-text("Coop")');
await page.click('.chicken-card >> nth=0');
await page.waitForTimeout(400);
await page.locator('.modal').screenshot({ path: `${out}/${tag}-${String(++n).padStart(2, '0')}-detail.png` });
await browser.close();
console.log(`${n} screenshots in ${out}`);
