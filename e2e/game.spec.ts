import { expect, test, type Page } from '@playwright/test';

/** The world as the outing exposes it (see src/farm/play.ts). */
interface Body { x: number; y: number; vx: number; vy: number; onGround: boolean }
declare global {
  interface Window {
    __fowl: { app: { save: { run: any; best: number | null; sound: boolean } }; farm?: { world: { chicken: Body; active: number; members: { body: Body }[]; entities: { kind: string; id?: string; x: number; y: number; h: number }[] } } };
  }
}
const KEY = 'fowlplay.run.v1';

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
const bodyX = (page: Page) => page.evaluate(() => window.__fowl.farm!.world.chicken.x);

/** The first outing, played with the real controls: walk to the crate, hop up, peck. */
async function lastSack(page: Page) {
  await button(page, 'Start').click();
  await expect(page.locator('.coach')).toContainText('1 of 3');
  await page.keyboard.down('d');
  await expect.poll(() => bodyX(page)).toBeGreaterThan(262);
  await page.keyboard.up('d');
  await expect(page.locator('.coach')).toContainText('2 of 3');
  await page.keyboard.down('Space');
  await page.keyboard.down('d');
  await expect.poll(() => page.evaluate(() => { const c = window.__fowl.farm!.world.chicken; return c.x > 312; })).toBe(true);
  await page.keyboard.up('d');
  await page.keyboard.up('Space');
  await expect(page.locator('.coach')).toContainText('3 of 3');
  await expect(page.locator('.action-hint')).toBeVisible();
  for (let i = 0; i < 12 && !(await page.locator('.farm-card').isVisible()); i++) {
    await page.keyboard.press('e');
    await page.waitForTimeout(300);
  }
  await expect(page.locator('.farm-card')).toContainText('The Last Sack');
  await button(page, 'Carry on').click();
}

/** Stand the bird being steered beside a bolt and work it with the real button. How each way gets there is proved in farm.test.ts. */
async function work(page: Page, id: string) {
  await page.evaluate((target) => {
    const w = window.__fowl.farm!.world;
    const t = w.entities.find((e) => e.id === target)!;
    Object.assign(w.chicken, { x: t.x - 12, y: t.y + t.h, vx: 0, vy: 0 });
  }, id);
  for (let i = 0; i < 12 && !(await page.locator('.farm-card').isVisible()); i++) {
    // Forced: the button pulses while there is something to peck.
    await page.locator('.pad-btn.peck').click({ force: true });
    await page.waitForTimeout(300);
  }
  await expect(page.locator('.farm-card')).toBeVisible();
}

test('the loop: a sack, a pair, four eggs, one kept, one gate, one stray', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fowl Play');
  await lastSack(page);

  // The pen: the first pair is pointed out, and nothing can be sent yet.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Garden Gate');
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
  await work(page, 'gateBolt');
  await expect(page.locator('.farm-card')).toContainText('cleared, 2 of 12');
  await button(page, 'Carry on').click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two strays at the gate');
  await page.locator('.candidate').nth(1).click();
  await button(page, /^Take [A-Z]/).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Pond');
  await expect(page.locator('button.bird')).toHaveCount(5);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Pond');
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
  await lastSack(page);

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
  const all = [genes('climb', 'climb'), genes('tiny', 'tiny'), genes('dig', 'fast'), genes('swim'), genes('leap'), genes('strong'), genes('swim'), genes('leap')];
  const ids = ['breakfast', 'gardenGate', 'pond', 'barnDoor', 'grainChute', 'foxField', 'doorbell', 'culvert', 'sluice', 'weir', 'den'];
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

  // The climber goes first, whichever was tapped first; swapping hands over.
  await expect(page.locator('.farm-chip.who')).toHaveText('Bird 0');
  await page.evaluate(() => {
    const w = window.__fowl.farm!.world;
    const plate = w.entities.find((e) => e.kind === 'plate' && e.x > 4600)!;
    Object.assign(w.chicken, { x: plate.x + 20, y: plate.y, vx: 0, vy: 0 });
  });
  await page.waitForTimeout(300);
  await button(page, 'Swap chicken').click();
  await expect(page.locator('.farm-chip.who')).toHaveText('Bird 1');
  await work(page, 'millLever');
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
  await expect(page.locator('.candidate', { hasText: 'Bird 2' })).toContainText('last Dig, Fast');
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
