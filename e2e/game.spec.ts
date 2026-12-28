import { expect, test, type Page } from '@playwright/test';
import { OBSTACLES } from '../src/game/obstacles';

/** The world as the outing exposes it (see src/farm/play.ts). */
interface Body { x: number; y: number; vx: number; vy: number; onGround: boolean }
declare global {
  interface Window {
    __fowl: { app: { save: { run: any; best: number | null; sound: boolean } }; farm?: { world: { stage: { id: string }; bird: Body; entities: { kind: string; x: number; y: number }[] } } };
  }
}
const KEY = 'fowlplay.run.v2';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_CERT|ERR_TUNNEL|ERR_FAILED|fonts\.g|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  // Tests are not visits.
  await page.route(/haveanapp-pulse/, (r) => r.abort());
});
test.afterEach(() => expect(errors).toEqual([]));

const run = (page: Page) => page.evaluate(() => window.__fowl.app.save.run);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const body = (page: Page) => page.evaluate(() => { const { x, y, onGround } = window.__fowl.farm!.world.bird; return { x, y, onGround }; });

/** The first stage, played with the real controls: walk to the bales, hop, hop, corn. */
async function hayStack(page: Page) {
  await button(page, 'Start').click();
  await expect(page.locator('.coach')).toContainText('1 of 2');
  await page.keyboard.down('d');
  await expect.poll(async () => (await body(page)).x).toBeGreaterThan(200);
  await expect(page.locator('.coach')).toContainText('2 of 2');
  await page.keyboard.press('Space');
  await expect.poll(async () => { const b = await body(page); return b.y < 240 && b.onGround; }).toBe(true);
  await page.keyboard.press('Space');
  await expect(page.locator('.farm-card')).toContainText('The Hay Stack');
  await page.keyboard.up('d');
  await expect(page.locator('.cob.got')).toHaveCount(1);
  await button(page, 'Carry on').click();
}

/** Put the bird being steered a step short of the corn, and walk the step. How each way gets there is proved in farm.test.ts. */
async function lastStep(page: Page) {
  await page.evaluate(() => {
    const w = window.__fowl.farm!.world;
    const corn = w.entities.find((e) => e.kind === 'cob')!;
    Object.assign(w.bird, { x: corn.x - 40, y: corn.y, vx: 0, vy: 0 });
  });
  await page.keyboard.down('d');
  await expect(page.locator('.farm-card')).toBeVisible();
  await page.keyboard.up('d');
}

test('the loop: a hop, a pair, four eggs, one kept, one hedge, one stray', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fowl Play');
  await hayStack(page);

  // The pen: the first pair is pointed out, and nothing can be sent yet.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Garden Hedge');
  await expect(page.locator('.panel')).toContainText('Two halves make a whole.');
  await expect(page.locator('.bird.point')).toHaveCount(2);
  await expect(button(page, /^Send/)).toHaveCount(0);
  await page.locator('button.bird').nth(0).click();
  await page.locator('button.bird').nth(1).click();
  await expect(page.getByRole('listitem', { name: /^Leap: of four eggs, 1 whole, 2 half/ })).toBeVisible();
  await button(page, 'Breed these two').click();

  // Exactly what was promised hatches, and a refresh does not reroll it.
  await expect(page.locator('main.pick')).not.toHaveClass(/hatching/);
  const nest = (await run(page)).nest.map((b: any) => b.name);
  await page.reload();
  expect((await run(page)).nest.map((b: any) => b.name)).toEqual(nest);
  await expect(page.locator('main.pick')).not.toHaveClass(/hatching/);
  await expect(page.locator('.candidate .token.whole.lit')).toHaveCount(1);
  await page.locator('.candidate', { has: page.locator('.token.whole.lit') }).click();
  await button(page, /^Keep [A-Z]/).click();

  // The chick is already in hand, and can go.
  await expect(page.locator('.score')).toContainText('1');
  await button(page, /^Send/).click();
  await lastStep(page);
  await expect(page.getByRole('img', { name: '2 of 12 ears of corn' })).toBeVisible();
  await button(page, 'Carry on').click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two strays at the gate');
  await page.locator('.candidate').nth(1).click();
  await button(page, /^Take [A-Z]/).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Lily Pond');
  await expect(page.locator('button.bird')).toHaveCount(5);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Lily Pond');
  await expect(page.locator('button.bird')).toHaveCount(5);
});

test('pausing an outing, going back, and starting over', async ({ page }) => {
  await page.goto('./');
  await button(page, 'Start').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.farm-card')).toContainText('paused');
  await page.keyboard.press('Escape');
  await expect(page.locator('.farm-card')).toHaveCount(0);
  await button(page, 'Pause').click();
  await button(page, 'Back to the pen').click();
  await hayStack(page);

  await button(page, 'Pause').click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('How it works');
  await button(page, 'Sound is on').click();
  await expect(button(page, 'Sound is off')).toBeVisible();
  await button(page, 'Start over').click();
  await button(page, /Tap again/).click();
  await expect(button(page, 'Start')).toBeVisible();
  expect(await run(page)).toBeNull();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).sound, KEY)).toBe(false);
});

/** A flock standing at the mill with everything it needs. */
const atTheMill = (birds: number) => {
  const genes = (...t: string[]) => Object.fromEntries(['size', 'leap', 'swim', 'climb', 'dig', 'fast'].map((g) => [g, [...t.filter((x) => x === g || (g === 'size' && (x === 'tiny' || x === 'strong'))), '-', '-'].slice(0, 2)]));
  const all = [genes('fast', 'fast'), genes('swim', 'swim'), genes('dig', 'climb'), genes('tiny'), genes('leap'), genes('strong'), genes('tiny'), genes('leap')];
  const ids = OBSTACLES.slice(0, -1).map((o) => o.id);
  return { run: { birds: all.slice(0, birds).map((g, i) => ({ id: `t${i}`, name: `Bird ${i}`, seed: i, genes: g, looks: {} })), clutches: 9, cleared: ids.map((id) => ({ id, method: 'x', birds: [] })), nest: null, strays: null, guest: null }, best: 12, sound: false };
};
const seed = (page: Page, save: unknown) => page.addInitScript(([k, v]) => { if (!localStorage.getItem(k!)) localStorage.setItem(k!, v!); }, [KEY, JSON.stringify(save)]);

test('the mill takes two birds, and finishing sets a best score', async ({ page }) => {
  await seed(page, atTheMill(4));
  await page.goto('./');
  await page.locator('button.bird').nth(1).click();
  await expect(page.locator('.panel')).toContainText('Has half the job covered.');
  await page.locator('button.bird').nth(0).click();
  await button(page, 'Send both').click();

  // The runner goes first, whichever was tapped first; swapping hands over, and the runner runs on.
  await expect(page.locator('.farm-chip.who')).toHaveText('Bird 0');
  await page.keyboard.down('d');
  await expect.poll(async () => (await body(page)).x).toBeGreaterThan(100);
  await page.waitForTimeout(600);
  await page.keyboard.up('d');
  await button(page, 'Swap chicken').click();
  await expect(page.locator('.farm-chip.who')).toHaveText('Bird 1');
  // Up with the water: right round one shelf, left round the next, and out over the top.
  await page.waitForTimeout(3000);
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  await expect.poll(async () => (await body(page)).y).toBeLessThan(200);
  await page.keyboard.up('d');
  await page.keyboard.down('a');
  await expect.poll(async () => (await body(page)).y).toBeLessThan(142);
  await page.keyboard.up('a');
  await page.keyboard.down('d');
  await expect.poll(async () => { await page.keyboard.press('Space'); return page.locator('.coach').isHidden(); }).toBe(true);
  await page.keyboard.up('d');
  await page.keyboard.up('w');
  await expect(page.locator('.farm-card')).toBeVisible();
  await button(page, 'Carry on').click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('9 clutches');
  await expect(page.locator('main.end')).toContainText('Your best yet.');
  await expect(page.locator('.record li')).toHaveCount(12);
  await button(page, 'New flock').click();
  await expect(page.locator('.farm-root')).toBeVisible();
  expect((await run(page)).clutches).toBe(0);
  expect(await page.evaluate(() => window.__fowl.app.save.best)).toBe(9);
});

test('a full pen asks who leaves, and warns about the last of a talent', async ({ page }) => {
  await seed(page, atTheMill(8));
  await page.goto('./');
  await page.locator('button.bird').nth(0).click();
  await page.locator('button.bird').nth(1).click();
  await button(page, 'Breed').click();
  await expect(page.locator('main.pick')).not.toHaveClass(/hatching/);
  await page.locator('.candidate').first().click();
  await button(page, /^Keep [A-Z]/).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The pen is full');
  await expect(page.locator('.candidate')).toHaveCount(9);
  await expect(page.locator('.candidate', { hasText: 'Bird 2' })).toContainText('last Climb, Dig');
  await page.locator('.candidate', { hasText: 'Bird 3' }).click();
  await button(page, 'Let Bird 3 go').click();
  await expect(page.locator('button.bird')).toHaveCount(8);
});

test('the save from the old game is left alone', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fowlplay.save', '{"version":9,"corn":512}'));
  await page.goto('./');
  await button(page, 'Start').click();
  await expect(page.locator('.farm-root')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('fowlplay.save'))).toBe('{"version":9,"corn":512}');
});

test('the pen fits one screen, from a small phone to a desktop', async ({ page }) => {
  await seed(page, atTheMill(8));
  for (const [width, height] of [[320, 568], [390, 664], [844, 390], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.locator('button.bird').nth(0).click();
    await page.locator('button.bird').nth(1).click();
    const at = `${width}x${height}`;
    for (const name of ['Breed', 'Send both']) {
      const box = (await button(page, name).boundingBox())!;
      expect(box.y + box.height, at).toBeLessThanOrEqual(height);
      expect(box.height, at).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), at).toBe(true);
  }
});
