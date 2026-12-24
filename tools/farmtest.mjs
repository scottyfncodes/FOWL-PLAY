// Drives the built site through a farm outing at iPhone size, taking screenshots.
import { chromium, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:4173/FOWL-PLAY/';
const mode = process.argv[4] ?? 'iphone';
const desktop = mode === 'desktop';
const device = desktop ? { viewport: { width: 1280, height: 800 } } : { ...devices[mode === 'landscape' ? 'iPhone 13 landscape' : 'iPhone 13'], defaultBrowserType: undefined };
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const context = await browser.newContext(device);
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_CERT')) errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
let n = 0;
const shot = async (name) => { await page.screenshot({ path: `${out}/${String(++n).padStart(2, '0')}-${name}.png` }); };
await page.goto(base);
await page.waitForSelector('.welcome');
await page.click('.welcome .btn.primary');
await page.click('.welcome .pick >> nth=0');
await page.waitForTimeout(500);
await shot('farm-board');
await page.click('.head-out button:has-text("Choose who goes")');
await page.waitForTimeout(400);
await shot('picker');
await page.click('.picker-foot .btn.primary');
await page.waitForTimeout(900);
await shot('farm-start');
// walk right with the keyboard until the crate blocks us, jump on it, peck the sack
const cx = () => page.evaluate(() => window.__fowl.farm?.chicken.x ?? 0);
await page.keyboard.down('ArrowRight');
for (let i = 0; i < 40 && (await cx()) < 283; i++) await page.waitForTimeout(100);
await page.keyboard.down(' ');
await page.waitForTimeout(350);
await page.keyboard.up(' ');
await page.waitForTimeout(300);
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(400);
console.log('CHICKEN', JSON.stringify(await page.evaluate(() => { const c = window.__fowl.farm?.chicken; return c ? { x: c.x, y: c.y, anim: c.anim } : null; })));
await shot('on-crate');
for (let i = 0; i < 4; i++) { await page.keyboard.press('e'); await page.waitForTimeout(300); }
await page.waitForTimeout(600);
await shot('breakfast');
const state = await page.evaluate(() => window.__fowl.store.state.farm);
console.log('FARM', JSON.stringify({ missions: state.missions, clues: state.clues }));
// Whoever is out may have no way past the hedge: then go home and walk there anyway.
if (await page.locator('.farm-card button:has-text("Keep going")').count()) await page.click('.farm-card button:has-text("Keep going")');
else {
  await page.click('.farm-card button:has-text("Back to the course")');
  await page.click('.head-out .btn:last-child');
  await page.click('.picker-foot .btn.primary');
  await page.waitForTimeout(900);
}
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(2600);
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(400);
await shot('hedge');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await shot('pause');
await page.click('.farm-card button:has-text("Back to the course")');
await page.waitForTimeout(500);
await shot('board-after');
await page.click('.nav button:has-text("Flock")');
await page.click('.page-row:has-text("Fowldex")');
await page.waitForTimeout(300);
await shot('fowldex-flock');
await page.click('.subtabs button:has-text("Abilities")');
await page.waitForTimeout(300);
await shot('fowldex-abilities');
await page.click('.nav button:has-text("Flock")');
await page.waitForTimeout(300);
await shot('coop');
await page.click('.chicken-card >> nth=0');
await page.waitForTimeout(300);
await shot('detail');

// Breed.
await page.click('.modal .close');
await page.click('.nav button:has-text("Breed")');
await page.waitForTimeout(1200);
await shot('breed');

// Odd jobs (the last sack is open by now).
await page.click('.nav button:has-text("Course")');
await page.click('.page-row:has-text("Odd jobs")');
await page.waitForTimeout(200);
await shot('odd-jobs');
await page.click('.job-row >> nth=0 >> .job-foot .btn.primary');
await page.waitForTimeout(300);
await shot('job-picker');
await page.click('.modal .outing-row .btn >> nth=0');
await page.waitForTimeout(900);
await shot('job-start');
await page.keyboard.down('ArrowRight');
let lastX = await cx();
for (let i = 0; i < 300; i++) {
  if (await page.locator('.farm-card.job-done').count()) break;
  await page.waitForTimeout(100);
  const x = await cx();
  if (Math.abs(x - lastX) < 3) { await page.keyboard.down(' '); await page.waitForTimeout(260); await page.keyboard.up(' '); }
  if (i === 30) await shot('job-running');
  lastX = x;
}
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(900);
await shot('job-done');
await page.click('.farm-card button:has-text("Back to odd jobs")');
await page.waitForTimeout(300);

// A Daily result to share.
await page.evaluate(() => window.__fowl.store.commit((s) => {
  const day = new Date().toISOString().slice(0, 10);
  const no = Number(document.querySelector('.daily-card .kicker').textContent.replace(/\D+/g, ''));
  s.jobs.daily[day] = { no, jobId: 'x', finished: true, stars: 2, time: 31.4, par: 28, chickenName: s.chickens[0].name, marks: ['clean', 'slow', 'clean', 'miss'], at: Date.now() };
}));
await page.waitForTimeout(200);
await page.evaluate(() => document.querySelector('.daily-card')?.scrollIntoView());
await shot('daily-share');

// Open the Woods: every farm problem solved.
await page.evaluate(() => window.__fowl.store.commit((s) => {
  const ids = ['breakfast', 'gardenGate', 'crows', 'pond', 'barnDoor', 'grainChute', 'foxField', 'doorbell'];
  const c = s.chickens[0];
  for (const id of ids) s.farm.missions[id] = { discoveredAt: Date.now(), solvedAt: Date.now(), chickenId: c.id, chickenName: c.name, method: null, attempts: 1, routes: [], allRoutesAt: null, ...(s.farm.missions[id] ?? {}), solvedAt: Date.now() };
}));
await page.click('.nav button:has-text("Course")');
await page.waitForTimeout(300);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(300);
await shot('woods-board');
await page.evaluate(() => document.querySelector('.problem-card')?.scrollIntoView());
await page.waitForTimeout(200);
await shot('woods-problem');
await page.click('.head-out .btn:last-child');
await page.waitForTimeout(300);
if (await page.locator('.outing-row .take').count() > 1) await page.click('.outing-row .take >> nth=1');
if (await page.locator('.outing-row .take').count() > 2) await page.click('.outing-row .take >> nth=2');
await page.waitForTimeout(200);
await shot('woods-picker');
await page.click('.picker-foot .btn.primary');
await page.waitForTimeout(1200);
await shot('woods-start');
await page.keyboard.down('ArrowRight');
await page.waitForTimeout(2200);
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(300);
await shot('woods-walk');
await page.keyboard.press('q');
await page.waitForTimeout(500);
await shot('woods-swapped');
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await shot('woods-pause');
await page.click('.farm-card button:has-text("Back to the course")');
await page.waitForTimeout(400);

await page.click('.nav button:has-text("Flock")');
await page.click('.page-row:has-text("Fowldex")');
await page.click('.subtabs button:has-text("Abilities")');
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('.dex-routes')?.scrollIntoView());
await shot('fowldex-ways');
await page.click('.nav button:has-text("Breed")');
await page.click('.page-row:has-text("The Hatchery")');
await page.waitForTimeout(300);
await shot('hatchery');
await page.click('.nav button:has-text("Flock")');
await page.click('.page-row:has-text("The Chicken Show")');
await page.waitForTimeout(300);
await shot('show');
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await shot('show-prizes');
console.log('ERRORS', errors.join('\n') || 'none');
await browser.close();
