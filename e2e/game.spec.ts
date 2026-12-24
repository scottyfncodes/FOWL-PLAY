import { devices, expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __fowl: {
      store: { commit: (fn: (s: any) => unknown) => unknown; state: Record<string, unknown> & { chickens: unknown[]; eggs: unknown[]; corn: number; discoveredTraits: Record<string, unknown>; onboarding: string; farm: { missions: Record<string, { solvedAt: number | null; attempts: number }>; flags: string[]; clues: Record<string, string[]> } } };
      farm?: { chicken: { x: number; y: number; anim: string; onGround: boolean }; world: { active: number; finished: boolean; members: { body: { x: number; y: number } }[] }; cam: { x: number; y: number; scale: number } | null };
    };
  }
}

const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('ERR_CERT') && !m.text().includes('fonts.g')) errors.push(m.text());
  });
});

async function completeWelcome(page: Page) {
  await page.goto('./');
  await expect(page.locator('.welcome h1')).toHaveText('Fowl Play');
  await page.click('.welcome .btn.primary');
  await expect(page.locator('.welcome .pick')).toHaveCount(3);
  await page.click('.welcome .pick >> nth=0');
  await expect(page.locator('.problem-card')).toBeVisible();
}

/** Open every egg of the clutch, keep one, and land on its page. */
async function hatchClutch(page: Page, keep = 0) {
  const eggs = page.locator('.nest-egg');
  await expect(eggs).toHaveCount(3);
  for (let i = 0; i < 3; i++) await eggs.nth(i).click();
  await expect(page.locator('.chicks li')).toHaveCount(3, { timeout: 6000 });
  await page.locator('.chicks li .btn').nth(keep).click();
  await expect(page.locator('.reveal .name-editor h2')).toBeVisible();
}

/** The breeding page draws first and works out the best pair a moment later. */
async function openBreed(page: Page) {
  await page.click('.nav button:has-text("Breed")');
  await expect(page.locator('.parent-slot.filled')).toHaveCount(2);
}

const chickenX = (page: Page) => page.evaluate(() => window.__fowl.farm?.chicken.x ?? -1);

test('first play: welcome, a clutch, keep one, the flock, persistence', async ({ page }) => {
  await completeWelcome(page);
  const state = () => page.evaluate(() => window.__fowl.store.state);
  expect((await state()).chickens.length).toBe(2);
  await expect(page.locator('.nav button')).toHaveCount(3);

  await openBreed(page);
  // It says what it is for, and the chance, without being asked.
  await expect(page.locator('.aim h2')).toHaveText('The Garden Gate');
  await expect(page.locator('.cta-odds')).toContainText('%');
  await page.click('.breed-cta .btn');
  await hatchClutch(page);
  const s1 = await state();
  expect(s1.chickens.length).toBe(3);
  expect(s1.eggs.length).toBe(0);
  expect(Object.keys(s1.discoveredTraits).length).toBeGreaterThan(5);
  await expect(page.locator('.reveal .abilities')).toHaveCount(1);

  await page.click('.reveal button:has-text("See the flock")');
  await expect(page.locator('.chicken-card')).toHaveCount(3);

  // Reload: everything persists and no welcome flow.
  await page.reload();
  await expect(page.locator('.welcome')).toHaveCount(0);
  await page.click('.nav button:has-text("Flock")');
  await expect(page.locator('.chicken-card')).toHaveCount(3);
  const s2 = await state();
  expect(s2.chickens.length).toBe(3);
  expect(s2.onboarding).toBe('done');
  expect(errors).toEqual([]);
});

test('the loop: the course names the obstacle, breeding aims at it, the chick is sent there', async ({ page }) => {
  await completeWelcome(page);
  // A flock with nobody for the pond, and a pair that is bound to hatch somebody.
  await page.evaluate(() => {
    window.__fowl.store.commit((s) => {
      for (const id of ['breakfast', 'gardenGate']) s.farm.missions[id] = { discoveredAt: 1, solvedAt: 2, chickenId: null, chickenName: 'Ada', method: 'x', attempts: 1, routes: ['x'], allRoutesAt: null };
      s.farm.flags = ['gardenGate'];
      // One swims already and is kept back; its partner carries the gene.
      for (const c of s.chickens) Object.assign(c.genotype, { fluff1: ['fl', 'fl'], fluff2: ['fl', 'fl'], silkie: ['h+', 'h+'], web: ['wb', 'wb+'], legLen: ['L+', 'L+'], wing: ['wg+', 'wg+'] });
    });
  });
  await page.reload();
  const card = page.locator('.problem-card');
  await expect(card.locator('h2')).toHaveText('The Pond');
  await expect(card.locator('.kicker')).toContainText('obstacle 3 of 12');
  await expect(card.locator('.way-list')).toContainText('Swim');
  await card.locator('.btn:has-text("Breed for The Pond")').click();
  await expect(page.locator('.aim h2')).toHaveText('The Pond');
  await expect(page.locator('.need-marks').first()).toContainText('carries Swim');
  await expect(page.locator('.cta-odds b')).toHaveText(/^\d+%$/);
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => window.__fowl.store.commit((s) => { s.corn = 500; s.upgrades.coop = 10; }));
    await page.click('.breed-cta .btn');
    await hatchClutch(page);
    if (await page.locator('.reveal .btn:has-text("to The Pond")').count()) break;
    await page.click('.reveal .btn:has-text("Breed on")');
    await expect(page.locator('.parent-slot.filled')).toHaveCount(2);
  }
  await page.click('.reveal .btn:has-text("to The Pond")');
  // Straight to the obstacle, not back to the coop.
  await expect(page.locator('.farm-chip.mission')).toHaveText('3. The Pond');
  await page.waitForFunction(() => (window.__fowl.farm?.chicken.x ?? 0) > 800);
  expect(errors).toEqual([]);
});

test('a save from before the clutch opens with its eggs, corn and chickens', async ({ page }) => {
  await completeWelcome(page);
  await openBreed(page);
  await page.click('.breed-cta .btn');
  await expect(page.locator('.nest-egg')).toHaveCount(3);
  // What the last version of the game would have written.
  await page.evaluate(() => {
    const st = JSON.parse(JSON.stringify(window.__fowl.store.state));
    st.version = 3;
    st.corn = 100;
    st.eggs = st.eggs.map(({ chicks, ...e }: any) => ({ ...e, child: chicks[0], ready: false }));
    st.upgrades = { incubator: 1 };
    st.pin = { kind: 'mission', id: 'pond', name: 'Across the Pond' };
    for (const c of st.chickens) c.knownGenes = ['swim'];
    sessionStorage.setItem('old', JSON.stringify({ app: 'fowl-play', version: 3, savedAt: 1, state: st }));
  });
  await page.addInitScript(() => {
    const old = sessionStorage.getItem('old');
    if (old) { localStorage.setItem('fowlplay.save', old); sessionStorage.removeItem('old'); }
  });
  await page.reload();
  await expect(page.locator('#app .header')).toBeVisible();
  expect(await page.evaluate(() => window.__fowl.store.state.corn)).toBeGreaterThan(100);
  await page.click('.nav button:has-text("Breed")');
  await page.click('.egg-row .btn:has-text("Hatch")');
  await page.click('.nest-egg');
  // One egg, one chick: nothing to choose.
  await expect(page.locator('.reveal .name-editor h2')).toBeVisible({ timeout: 6000 });
  expect(await page.evaluate(() => window.__fowl.store.state.chickens.length)).toBe(3);
  expect(errors).toEqual([]);
});

test('naming: rename the starter on the welcome screen and a chick as it hatches', async ({ page }) => {
  await page.goto('./');
  await page.click('.welcome .name-edit');
  await page.fill('.welcome .name-form input', 'Henrietta');
  await page.click('.welcome .name-form button[type="submit"]');
  await expect(page.locator('.welcome .name-editor h2')).toHaveText('Henrietta');
  await page.click('.welcome .btn.primary.big');
  await page.click('.welcome .pick >> nth=0');
  await expect(page.locator('.problem-card')).toBeVisible();

  await openBreed(page);
  await page.click('.breed-cta .btn');
  await hatchClutch(page);
  // Naming is optional: the chick arrives with a name, and the dice suggest others.
  const generated = await page.locator('.reveal .name-editor h2').textContent();
  expect(generated?.length).toBeGreaterThan(0);
  await page.click('.reveal .name-edit');
  await page.click('.reveal .name-form button[aria-label="Suggest a name"]');
  await expect(page.locator('.reveal .name-form input')).not.toHaveValue('');
  await page.fill('.reveal .name-form input', 'Little Nugget');
  await page.press('.reveal .name-form input', 'Enter');
  await expect(page.locator('.reveal .name-editor h2')).toHaveText('Little Nugget');

  await page.reload();
  const names = await page.evaluate(() => (window.__fowl.store.state.chickens as { name: string }[]).map((c) => c.name));
  expect(names).toContain('Henrietta');
  expect(names).toContain('Little Nugget');
  expect(errors).toEqual([]);
});

test('the farm: head out, play as a chicken, open the last sack, persist it', async ({ page, isMobile }) => {
  await completeWelcome(page);
  // Climbers, so the same bird can carry on to the hedge.
  await page.evaluate(() => window.__fowl.store.commit((s) => {
    for (const c of s.chickens) Object.assign(c.genotype, { grip: ['gr', 'gr'], silkie: ['h+', 'h+'] });
  }));
  await page.reload();
  await page.click('.head-out button:has-text("Choose who goes")');
  await expect(page.locator('.outing-row')).toHaveCount(2);
  // Every chicken shows what it can do (or says it is ordinary).
  await expect(page.locator('.outing-row .abilities')).toHaveCount(2);
  // The last chicken out (or the first in the list) is already picked to lead.
  await expect(page.locator('.outing-row.picked')).toHaveCount(1);
  await page.click('.picker-foot .btn.primary');
  await expect(page.locator('.farm-root canvas')).toBeVisible();
  await expect(page.locator('.farm-chip.mission')).toBeVisible();
  if (isMobile) {
    await expect(page.locator('.pad-btn.jump')).toBeVisible();
    await expect(page.locator('.pad-left')).toBeVisible();
  }
  // The first outing is coached: walk, then jump, then peck, one at a time.
  const coach = page.locator('.coach');
  await expect(coach).toBeVisible();
  await expect(coach).toContainText('1 of 3');
  // Walk right until the crate blocks us, hop up, peck the sack.
  const x0 = await chickenX(page);
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 60 && (await chickenX(page)) < 283; i++) await page.waitForTimeout(100);
  expect(await chickenX(page)).toBeGreaterThan(x0 + 50);
  await expect(coach).toContainText('2 of 3');
  await expect(coach).toContainText('Space');
  await expect(page.locator('.farm-chip.mission')).toHaveText('1. The Last Sack');
  await page.keyboard.down(' ');
  await page.waitForTimeout(350);
  await page.keyboard.up(' ');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(400);
  // On a slow machine it can end up a step past the sack: turn back, as the coach says.
  for (let i = 0; i < 6 && !/peck/i.test((await coach.textContent()) ?? ''); i++) {
    await page.keyboard.press((await chickenX(page)) > 345 ? 'ArrowLeft' : 'ArrowRight', { delay: 40 });
    await page.waitForTimeout(250);
  }
  const onCrate = await page.evaluate(() => window.__fowl.farm?.chicken.y ?? 999);
  expect(onCrate).toBeLessThanOrEqual(461);
  await expect(coach).toContainText(/3 of 3.*peck/i);
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('e');
    await page.waitForTimeout(300);
  }
  await expect(page.locator('.farm-card.complete')).toBeVisible({ timeout: 4000 });
  await expect(page.locator('.farm-card.complete h2')).toHaveText('Breakfast served.');
  await expect(page.locator('.farm-card.complete .next-up')).toContainText('The Garden Gate');
  await expect(coach).toBeHidden();
  const farm = await page.evaluate(() => window.__fowl.store.state.farm);
  expect(farm.missions.breakfast?.solvedAt).toBeTruthy();

  // Keep going, then walk to the hedge (hopping the low fence) and learn something.
  await page.click('.farm-card button:has-text("Keep going")');
  await page.keyboard.down('ArrowRight');
  let lastX = await chickenX(page);
  for (let i = 0; i < 100 && lastX < 740; i++) {
    await page.waitForTimeout(120);
    const x = await chickenX(page);
    if (Math.abs(x - lastX) < 2) {
      await page.keyboard.down(' ');
      await page.waitForTimeout(300);
      await page.keyboard.up(' ');
    }
    lastX = x;
  }
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(300);
  const farm2 = await page.evaluate(() => window.__fowl.store.state.farm);
  expect(farm2.missions.gardenGate).toBeTruthy();

  // Pause: the card says what is in the way and what gets past it.
  await page.keyboard.press('Escape');
  await expect(page.locator('.farm-card h2')).toHaveText('The Garden Gate');
  await expect(page.locator('.farm-card .way-list li')).toHaveCount(6);
  await page.click('.farm-card button:has-text("Back to the course")');
  await expect(page.locator('.farm-root')).toHaveCount(0);
  await expect(page.locator('.course-row.done')).toContainText('The Last Sack');
  await expect(page.locator('.problem-card h2')).toContainText('The Garden Gate');

  // Persistence across reload.
  await page.reload();
  await expect(page.locator('.course-row.done')).toContainText('The Last Sack');
  const farm3 = await page.evaluate(() => window.__fowl.store.state.farm);
  expect(farm3.missions.breakfast?.solvedAt).toBeTruthy();
  expect(errors).toEqual([]);
});

test('fowldex, detail modal, show and hatchery all work', async ({ page }) => {
  await completeWelcome(page);
  await page.click('.nav button:has-text("Flock")');
  await page.click('.chicken-card >> nth=0');
  await expect(page.locator('.modal .detail-hero')).toBeVisible();
  await expect(page.locator('.modal button:has-text("Take it out")')).toBeVisible();
  await page.click('.modal .close');

  await page.click('.page-row:has-text("Fowldex")');
  await expect(page.locator('.dex-entry:not(.locked)')).toHaveCount(2);
  await expect(page.locator('.dex-entry.locked')).toHaveCount(3);
  await page.click('.subtabs button:has-text("Abilities")');
  await expect(page.locator('.ability-card').first()).toBeVisible();
  await page.click('.subtabs button:has-text("Breeds")');
  await expect(page.locator('.breed-card')).toHaveCount(71);
  await page.click('.breed-card.locked >> nth=0');
  await expect(page.locator('.modal')).toContainText('silhouette');
  await page.click('.modal .close');
  await page.click('.subtabs button:has-text("Traits")');
  await expect(page.locator('.trait-cat').first()).toBeVisible();
  await page.click('.subtabs button:has-text("Milestones")');
  await expect(page.locator('.milestone').first()).toBeVisible();

  await page.click('.nav button:has-text("Breed")');
  await page.click('.page-row:has-text("The Hatchery")');
  await expect(page.locator('.offer')).toHaveCount(4);
  await page.click('.nav button:has-text("Flock")');
  await page.click('.page-row:has-text("The Chicken Show")');
  await page.click('.show-cat >> nth=4');
  await page.click('.modal .chicken-card >> nth=0');
  await expect(page.locator('.podium .score')).toBeVisible();
  await page.click('.modal .close');
  expect(errors).toEqual([]);
});

test('malformed save data does not break the game', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    localStorage.setItem('fowlplay.save', '{"app":"fowl-play","version":1,"state":{"chickens":[{"id":"x","genotype":{"base":["E","zzz"]},"name":5},null,42],"corn":"nope","eggs":[{"child":null}],"farm":{"missions":"no"}}}');
  });
  await page.reload();
  await expect(page.locator('#app .header')).toBeVisible();
  const s = await page.evaluate(() => window.__fowl.store.state);
  expect(Array.isArray(s.chickens)).toBe(true);
  expect(typeof s.corn).toBe('number');
  expect(typeof s.farm.missions).toBe('object');
  expect(errors).toEqual([]);
});

test('layout has no horizontal overflow', async ({ page }) => {
  await completeWelcome(page);
  await solveBreakfast(page);
  const pages: [string, string | null][] = [['Course', null], ['Course', 'Odd jobs'], ['Breed', null], ['Breed', 'The Hatchery'], ['Flock', null], ['Flock', 'Fowldex'], ['Flock', 'The Chicken Show']];
  for (const width of [0, 320]) {
    if (width) await page.setViewportSize({ width, height: 568 });
    for (const [tab, row] of pages) {
      await page.click(`.nav button:has-text("${tab}")`);
      if (row) await page.click(`.page-row:has-text("${row}")`);
      if (tab === 'Breed' && !row) await expect(page.locator('.parent-slot.filled')).toHaveCount(2);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${row ?? tab} at ${width || 'device'} width overflows`).toBeLessThanOrEqual(0);
    }
  }
});

test('the farm opens clear: the welcome gift does not drop toasts over it', async ({ page }) => {
  await completeWelcome(page);
  await expect(page.locator('.problem-card')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('How to play opens from the course and from Settings', async ({ page }) => {
  await completeWelcome(page);
  await page.click('button.link:has-text("How to play")');
  const sheet = page.locator('.modal:has(.how)');
  await expect(sheet.locator('.how-loop li')).toHaveCount(3);
  await expect(sheet.locator('.how-controls tbody tr')).toHaveCount(6);
  await sheet.locator('.modal-head .close').click();
  await expect(sheet).toHaveCount(0);
  await page.click('[aria-label="Settings"]');
  await page.click('.setting-row:has-text("How to play") button');
  await expect(page.locator('.how-loop')).toBeVisible();
});

test('the Breed button is on screen without scrolling', async ({ page }) => {
  await completeWelcome(page);
  await openBreed(page);
  await expect(page.locator('.breed-cta .btn')).toBeEnabled();
  // Looks are there for whoever wants them, folded away.
  await page.click('.looks summary');
  await expect(page.locator('.chip.unknown').first()).toContainText('Never seen');
  const [btnBottom, navTop] = await page.evaluate(() => [
    document.querySelector('.breed-cta .btn')!.getBoundingClientRect().bottom,
    document.querySelector('.nav')!.getBoundingClientRect().top,
  ]);
  expect(btnBottom).toBeLessThanOrEqual(navTop);
});

test('Fowldex lists found abilities first and hints at the rest', async ({ page }) => {
  await completeWelcome(page);
  await page.click('.nav button:has-text("Flock")');
  await page.click('.page-row:has-text("Fowldex")');
  await page.click('.subtabs button:has-text("Abilities")');
  const cards = page.locator('.ability-card');
  await expect(cards.first()).not.toHaveClass(/locked/);
  await expect(page.locator('.ability-card.locked .d').first()).not.toBeEmpty();
});

/** Mark breakfast solved, as if the player had done it, so the odd jobs open. */
async function solveBreakfast(page: Page) {
  await page.evaluate(() => {
    window.__fowl.store.commit((s) => {
      const c = s.chickens[0];
      s.farm.missions.breakfast = { discoveredAt: Date.now(), solvedAt: Date.now(), chickenId: c.id, chickenName: c.name, method: 'peck', attempts: 1, routes: ['peck'], allRoutesAt: null };
    });
  });
}

test('a flock outing: take two, swap with Q, the one left behind stays put', async ({ page, isMobile }) => {
  await completeWelcome(page);
  await page.click('.head-out button:has-text("Choose who goes")');
  await page.click('.outing-row .take >> nth=1');
  await expect(page.locator('.outing-row.picked')).toHaveCount(2);
  await expect(page.locator('.picker-foot .btn.primary')).toContainText(' and ');
  await page.click('.picker-foot .btn.primary');
  await expect(page.locator('.farm-root.is-party')).toBeVisible();
  if (isMobile) await expect(page.locator('.pad-btn.swap')).toBeVisible();
  else await expect(page.locator('.farm-chip.name .next')).toHaveText('1/2');

  const world = () => page.evaluate(() => { const w = window.__fowl.farm!.world; return { active: w.active, xs: w.members.map((m) => m.body.x) }; });
  await page.waitForTimeout(300);
  const start = await world();
  expect(start.active).toBe(0);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(300);
  const walked = await world();
  expect(walked.xs[0]).toBeGreaterThan(start.xs[0]! + 40);

  // Swap: the second chicken takes over, the first stays where it was left.
  await page.keyboard.press('q');
  await page.waitForTimeout(200);
  expect((await world()).active).toBe(1);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(300);
  const after = await world();
  expect(after.xs[0]).toBeCloseTo(walked.xs[0]!, 0);
  expect(after.xs[1]).not.toBeCloseTo(walked.xs[1]!, 0);

  // On a phone the SWAP button does the same.
  if (isMobile) {
    await page.locator('.pad-btn.swap').tap();
    await page.waitForTimeout(200);
    expect((await world()).active).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('a job: run the easy course to the flag, earn stars and corn', async ({ page }) => {
  await completeWelcome(page);
  await solveBreakfast(page);
  await page.click('.nav button:has-text("Course")');
  await page.click('.page-row:has-text("Odd jobs")');
  await expect(page.locator('.job-row')).toHaveCount(3);
  const corn0 = await page.evaluate(() => window.__fowl.store.state.corn);

  // The first job is the easy one: anyone can run it.
  await page.click('.job-row >> nth=0 >> .job-foot .btn.primary');
  await page.click('.modal .outing-row .btn >> nth=0');
  await expect(page.locator('.farm-root.is-job')).toBeVisible();
  await expect(page.locator('.farm-chip.clock')).toBeVisible();

  // Run right, hopping whatever is in the way, until the flag.
  await page.keyboard.down('ArrowRight');
  let lastX = await chickenX(page);
  for (let i = 0; i < 300; i++) {
    if (await page.locator('.farm-card.job-done').count()) break;
    await page.waitForTimeout(100);
    const x = await chickenX(page);
    if (Math.abs(x - lastX) < 3) {
      await page.keyboard.down(' ');
      await page.waitForTimeout(260);
      await page.keyboard.up(' ');
    }
    lastX = x;
  }
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('.farm-card.job-done')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('.job-star.got').first()).toBeVisible();
  await expect(page.locator('.job-time')).toContainText('par');
  const s1 = await page.evaluate(() => window.__fowl.store.state as unknown as { corn: number; jobs: { results: Record<string, { stars: number }> } });
  expect(s1.corn).toBeGreaterThan(corn0);
  expect(Object.values(s1.jobs.results)[0]!.stars).toBeGreaterThanOrEqual(1);

  await page.click('.farm-card button:has-text("Back to odd jobs")');
  await expect(page.locator('.job-row >> nth=0 >> .stars')).not.toHaveText('☆☆☆');
  expect(errors).toEqual([]);
});

test('the Daily Job: one scored run, and a result to copy and share', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await completeWelcome(page);
  await solveBreakfast(page);
  await page.click('.nav button:has-text("Course")');
  await page.click('.page-row:has-text("Odd jobs")');
  const card = page.locator('.daily-card');
  await expect(card).toBeVisible();
  const no = Number((await card.locator('.kicker').textContent())!.replace(/\D+/g, ''));

  // A scored attempt as the game records it.
  await page.evaluate((no) => {
    window.__fowl.store.commit((s) => {
      const day = new Date().toISOString().slice(0, 10);
      s.jobs.daily[day] = { no, jobId: 'x', finished: true, stars: 2, time: 31.4, par: 28, chickenName: s.chickens[0].name, marks: ['clean', 'slow', 'clean', 'miss'], at: Date.now() };
    });
  }, no);
  await expect(card.locator('button:has-text("Take the scored run")')).toHaveCount(0);
  const grid = card.locator('.share-grid');
  await expect(grid).toContainText(`Fowl Play Daily #${no}`);
  await expect(grid).toContainText('★★☆ 0:31.4 (par 0:28.0)');
  await expect(grid).toContainText('🟩🟨🟩🟥');
  await expect(grid).toContainText('scottyfncodes.github.io/FOWL-PLAY');

  await card.locator('button:has-text("Copy result")').click();
  await expect(card.locator('button:has-text("Copied")')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await grid.textContent());
  expect(errors).toEqual([]);
});

test('breeding costs feed, says when it is short, and a clutch left alone waits', async ({ page }) => {
  await completeWelcome(page);
  await openBreed(page);
  // The first clutch is on the house.
  await expect(page.locator('.breed-cta .btn')).toHaveText('Breed');
  await page.click('.breed-cta .btn');
  await hatchClutch(page);
  await page.click('.reveal button:has-text("See the flock")');

  await openBreed(page);
  await expect(page.locator('.breed-cta .btn')).toContainText('15 corn');
  const corn0 = await page.evaluate(() => window.__fowl.store.state.corn);
  await page.click('.breed-cta .btn');
  await expect(page.locator('.nest-egg')).toHaveCount(3);
  expect(await page.evaluate(() => window.__fowl.store.state.corn)).toBe(corn0 - 15);
  // Close the game with the eggs still in the nest: they are there next time, and the tab says so.
  await page.reload();
  await expect(page.locator('.nav .badge')).toHaveText('1');
  await openBreed(page);
  await expect(page.locator('.egg-row')).toContainText('a clutch of 3');
  await page.evaluate(() => window.__fowl.store.commit((s) => { s.corn = 3; }));
  await expect(page.locator('.breed-cta .btn')).toBeDisabled();
  await expect(page.locator('.breed-cta .why')).toContainText('12 more');
  await page.click('.breed-cta .why .link');
  await expect(page.locator('h1')).toHaveText('Odd Jobs');
  expect(errors).toEqual([]);
});

test('rapid taps on the pads cannot zoom the page on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'double-tap zoom is a touch behaviour');
  await completeWelcome(page);
  await page.click('.head-out .btn.primary');
  await expect(page.locator('.pad-btn.peck')).toBeVisible();
  // Safari zooms on the second of two quick taps unless touchend is cancelled. Check every place a thumb lands.
  const cancelled = await page.evaluate(() => {
    const targets = ['.pad-btn.peck span', '.pad-btn.peck', '.pad-btn.jump span', '.pad-right', '.stick-zone', '.farm-canvas'].map((sel) => document.querySelector(sel)!);
    return targets.map((el) => {
      const ev = new TouchEvent('touchend', { bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
  });
  expect(cancelled).toEqual([true, true, true, true, true, true]);
  // The pause button is a real button: its tap still goes through.
  const pause = await page.evaluate(() => {
    const ev = new TouchEvent('touchend', { bubbles: true, cancelable: true });
    document.querySelector('.farm-hud button:last-child')!.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(pause).toBe(false);
  // Pecking still works after quick taps.
  for (let i = 0; i < 4; i++) await page.locator('.pad-btn.peck').tap();
  expect(errors).toEqual([]);
});

test('phone feel: no double-tap zoom anywhere, pinch zoom kept, the eggs hatch by taps', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'touch behaviour');
  await completeWelcome(page);
  // manipulation = pan and pinch zoom allowed, double-tap zoom off.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe('manipulation');
  const meta = await page.getAttribute('meta[name="viewport"]', 'content');
  expect(meta).not.toContain('user-scalable=no');
  expect(meta).not.toContain('maximum-scale');

  await openBreed(page);
  await page.click('.breed-cta .btn');
  await expect(page.locator('.nest-egg')).toHaveCount(3);
  // A tap on an egg is taken at touchend and cancelled, so two quick ones cannot zoom.
  const first = await page.evaluate(() => {
    const ev = new TouchEvent('touchend', { bubbles: true, cancelable: true });
    document.querySelector('.nest-egg')!.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(first).toBe(true);
  await expect(page.locator('.hatch-stage .prompt')).toHaveText('2 more');
  // No old notice sits over the eggs.
  await expect(page.locator('.toast:not(.leaving)')).toHaveCount(0);
  await page.locator('.nest-egg').nth(1).tap();
  await page.locator('.nest-egg').nth(2).tap();
  await expect(page.locator('.chicks li')).toHaveCount(3, { timeout: 6000 });
  expect(errors).toEqual([]);
});

test('on a phone held sideways the chicken walks above the controls, not under the thumb', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'iphone', 'one landscape phone run is enough');
  const context = await browser.newContext({ ...devices['iPhone 13 landscape'], defaultBrowserType: undefined } as never);
  const page = await context.newPage();
  await completeWelcome(page);
  await page.click('.head-out .btn.primary');
  await expect(page.locator('.farm-root canvas')).toBeVisible();
  await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const f = window.__fowl.farm!;
    const c = f.chicken as unknown as { x: number; y: number };
    const cam = f.cam!;
    const feetY = (c.y - cam.y) * cam.scale;
    const controlsTop = document.querySelector('.farm-controls')!.getBoundingClientRect().top;
    return { feetY, controlsTop, h: innerHeight };
  });
  expect(r.h).toBeLessThan(400);
  expect(r.feetY).toBeLessThan(r.controlsTop);
  await context.close();
});

test('the end: the mill wheel turns, then the last page of the stud book', async ({ page }) => {
  await completeWelcome(page);
  // Everything but the mill race is behind this flock.
  await page.evaluate(() =>
    window.__fowl.store.commit((s) => {
      const order = ['breakfast', 'gardenGate', 'pond', 'barnDoor', 'grainChute', 'foxField', 'doorbell', 'culvert', 'sluice', 'weir', 'den'];
      const routes: Record<string, string> = { breakfast: 'peck', gardenGate: 'squeeze', pond: 'swim', barnDoor: 'board', grainChute: 'heavy', foxField: 'outrun', doorbell: 'reach', culvert: 'dive', sluice: 'crate', weir: 'swim', den: 'dig' };
      const who = s.chickens as { id: string; name: string }[];
      order.forEach((id, i) => {
        const c = who[i % who.length]!;
        s.farm.missions[id] = { discoveredAt: 1, solvedAt: 2, chickenId: c.id, chickenName: c.name, method: routes[id], attempts: 1, routes: [routes[id]], allRoutesAt: null };
      });
      s.farm.flags = ['gardenGate', 'pondPlank', 'barnDoor', 'barnBack', 'fieldGate', 'culvert', 'sluice', 'weir', 'den'];
    }),
  );
  await page.reload();
  await expect(page.locator('.problem-card h2')).toHaveText('The Mill');
  await expect(page.locator('button:has-text("The last page")')).toHaveCount(0);
  await page.click('.head-out .btn:last-child');
  await page.click('.picker-foot .btn.primary');
  await page.waitForFunction(() => !!window.__fowl.farm);
  // Down in the wheel pit, at the lever.
  await page.evaluate(() => {
    const w = window.__fowl.farm!.world as unknown as { chicken: { x: number; y: number; vx: number; vy: number } };
    w.chicken.x = 5132;
    w.chicken.y = 588;
    w.chicken.vx = 0;
    w.chicken.vy = 0;
  });
  await page.waitForTimeout(500);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('e');
    await page.waitForTimeout(350);
  }
  // The wheel is left to turn for a moment before the card covers it.
  await expect(page.locator('.farm-card.complete')).toHaveCount(0);
  await expect(page.locator('.farm-card.complete h2')).toHaveText('Mill wheel turning.', { timeout: 6000 });
  await page.click('.farm-card.complete button:has-text("Read the last page")');
  const pageEl = page.locator('.last-page');
  await expect(pageEl.locator('h3')).toHaveText('The mill is turning.');
  await expect(pageEl.locator('.story-lines li')).toHaveCount(12);
  await expect(pageEl.locator('.story-lines li').first()).toContainText('The Last Sack');
  await expect(pageEl.locator('.story-lines li').last()).toContainText('The Mill');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await pageEl.locator('button:has-text("Close the book")').click();
  await expect(pageEl).toHaveCount(0);
  // It stays on the course page afterwards.
  await page.click('button:has-text("The last page")');
  await expect(page.locator('.last-page h3')).toBeVisible();
  expect(errors).toEqual([]);
});
