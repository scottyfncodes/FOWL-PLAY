import { describe, expect, it } from 'vitest';
import { asCarrier, breed, breedCost, canBreed, coopChickens, enterShow, hatch, ownsTheme, pickSecondChicken, refreshHatchery, selectTheme, startNewGame, warmEggs } from '../state/game';
import { allRoutesBonus, applyFarmEvent, emptyOutingReport, finishOuting, startOuting, WARMING_SECONDS } from '../state/farm';
import { agilityScore, recordJobRun, shareText, startDaily, type RunOutcome } from '../state/jobs';
import { bestPair, comboOdds, currentGoal, knownFor } from '../state/breedHelp';
import { decodeSave, migrate } from '../save/storage';
import { BREEDING_COST, RETIRED_UPGRADES, UPGRADES } from '../data/economy';
import { MISSION_BY_ID, MISSIONS, routeWorks } from '../farm/missions';
import { generateJob, JOB_STAR_PAY, type JobDef } from '../farm/jobs';
import { designFor } from '../genetics/design';
import { World } from '../farm/sim';
import { FARM_LEVEL } from '../farm/level';
import { BREED_BY_ID } from '../data/breeds';
import { createChickenFromBreed } from '../chickens/chicken';
import { createRng } from '../core/rng';
import { copies } from '../genetics/loci';
import { ab, LOOK } from './farmHarness';
import { SAVE_VERSION } from '../state/types';

const started = (seed = 3) => {
  const s = startNewGame(seed);
  pickSecondChicken(s, s.hatchery.offers[0]!.id);
  return s;
};

describe('breeding costs feed', () => {
  it('the welcome pairing is free and hatches at once; after that it costs corn and waits', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    expect(breedCost(s)).toBe(0);
    const corn = s.corn;
    const first = breed(s, a!, b!, 1)!;
    expect(s.corn).toBe(corn);
    expect(first.ready).toBe(true);
    expect(breedCost(s)).toBe(BREEDING_COST);
    const second = breed(s, a!, b!, 2)!;
    expect(s.corn).toBe(corn - BREEDING_COST);
    expect(second.ready).toBe(false);
    expect(hatch(s, second.id)).toBeNull();
    expect(s.eggs.length).toBe(2);
  });
  it('refuses to breed without the feed, and says so', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    breed(s, a!, b!, 1);
    s.corn = BREEDING_COST - 1;
    const why = canBreed(s, a!, b!);
    expect(why.ok).toBe(false);
    if (!why.ok) expect(why.reason).toMatch(/feed/);
    expect(breed(s, a!, b!, 3)).toBeNull();
  });
  it('hatching pays only for discoveries, never a flat reward', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    const egg = breed(s, a!, b!, 1)!;
    const corn = s.corn;
    const r = hatch(s, egg.id)!;
    expect(s.corn - corn).toBe(r.report.corn);
  });
  it('an outing long enough warms every egg; a quick look in does not', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    s.corn = 500;
    breed(s, a!, b!, 1);
    hatch(s, s.eggs[0]!.id);
    const egg = breed(s, a!, b!, 2)!;
    const world = new World(FARM_LEVEL, { abilities: ab(), look: LOOK });
    expect(finishOuting(s, world)).toBe(0);
    expect(egg.ready).toBe(false);
    for (let t = 0; t < WARMING_SECONDS * 60 + 5; t++) world.step({ left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, action: false }, 1 / 60);
    expect(finishOuting(s, world)).toBe(1);
    expect(egg.ready).toBe(true);
    expect(hatch(s, egg.id)).not.toBeNull();
  });
  it('plates held down by a chicken do not stay held after the outing', () => {
    const s = started();
    const world = new World(FARM_LEVEL, { abilities: ab(), look: LOOK });
    world.flags.add('held:weir');
    world.flags.add('gardenGate');
    finishOuting(s, world);
    expect(s.farm.flags).toContain('gardenGate');
    expect(s.farm.flags).not.toContain('held:weir');
  });
  it('outings take up to three different chickens from the coop', () => {
    const s = started();
    const ids = coopChickens(s).map((c) => c.id);
    expect(startOuting(s, ids)).toBe(true);
    expect(startOuting(s, [ids[0]!, ids[0]!])).toBe(false);
    expect(startOuting(s, [])).toBe(false);
  });
});

describe('the hatchery sells genes, not solutions', () => {
  it('recessive farm genes come as single copies and are listed on the bird', () => {
    const s = started(9);
    for (let i = 0; i < 25; i++) {
      s.corn = 100;
      refreshHatchery(s, true);
      for (const o of s.hatchery.offers) {
        for (const locus of ['legLen', 'web', 'grip', 'dig', 'spring'] as const) {
          const allele = { legLen: 'lg', web: 'wb', grip: 'gr', dig: 'dg', spring: 'Jp' }[locus];
          expect(copies(o.chicken.genotype, locus, allele), `${o.breedId} ${locus}`).toBeLessThan(2);
        }
        expect(copies(o.chicken.genotype, 'habit', 'sneaky')).toBeLessThan(2);
      }
    }
  });
  it('a homozygous swimmer becomes a carrier, and says what it carries', () => {
    const c = createChickenFromBreed(BREED_BY_ID.chantecler!, createRng(1), 'C', 'hatchery');
    expect(copies(c.genotype, 'web', 'wb')).toBe(2);
    const r = asCarrier(c.genotype);
    expect(copies(r.genotype, 'web', 'wb')).toBe(1);
    expect(r.carried).toContain('swim');
  });
});

describe('coop decorations and themes', () => {
  it('bunting and nameplates are gone from the shop', () => {
    expect(UPGRADES.map((u) => u.id)).not.toContain('bunting');
    expect(UPGRADES.map((u) => u.id)).not.toContain('nameplates');
  });
  it('themes are Show prizes; one bought before the change stays owned', () => {
    const s = started();
    expect(ownsTheme(s, 'meadow')).toBe(false);
    expect(selectTheme(s, 'meadow').ok).toBe(false);
    s.ribbons.tiny = { ribbon: 'bronze', score: 41, chickenId: 'x', chickenName: 'X', at: 1 };
    expect(ownsTheme(s, 'meadow')).toBe(true);
    expect(ownsTheme(s, 'terracotta')).toBe(false);
    s.upgrades['theme:terracotta'] = 1;
    expect(selectTheme(s, 'terracotta').ok).toBe(true);
    expect(ownsTheme(s, 'dusk')).toBe(false);
    s.ribbons.agility = { ribbon: 'silver', score: 70, chickenId: 'x', chickenName: 'X', at: 1 };
    expect(ownsTheme(s, 'dusk')).toBe(true);
  });
});

describe('save version 3', () => {
  const v2 = () => ({
    corn: 100,
    upgrades: { coop: 1, bunting: 1, nameplates: 1, 'theme:dusk': 1 },
    chickens: started().chickens,
    eggs: [],
    farm: { missions: { gardenGate: { discoveredAt: 1, solvedAt: 2, chickenId: 'a', chickenName: 'A', method: 'gap', attempts: 3 }, pond: { discoveredAt: 1, solvedAt: null, method: null, attempts: 1 } }, flags: ['gardenGate'], nextNo: 3 },
  });
  it('refunds retired decorations and keeps every bit of progress', () => {
    const migrated = migrate(v2(), 2);
    const s = decodeSave(JSON.stringify({ app: 'fowl-play', version: 2, savedAt: 0, state: v2() }), () => started())!;
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.corn).toBe(100 + RETIRED_UPGRADES.bunting! + RETIRED_UPGRADES.nameplates!);
    expect(s.upgrades).toEqual({ coop: 1, 'theme:dusk': 1 });
    expect(ownsTheme(s, 'dusk')).toBe(true);
    expect(s.farm.missions.gardenGate).toMatchObject({ solvedAt: 2, method: 'gap', routes: ['gap'], allRoutesAt: null });
    expect(s.farm.missions.pond?.routes).toEqual([]);
    expect(s.farm.flags).toEqual(['gardenGate']);
    expect(s.chickens.length).toBe(2);
    expect(s.jobs).toEqual({ results: {}, daily: {}, runs: {}, done: 0 });
    expect(s.pin).toBeNull();
    expect((migrated.jobs as { done: number }).done).toBe(0);
  });
  it('eggs waiting in an old incubator can hatch straight away', () => {
    const old = started();
    const [a, b] = coopChickens(old);
    old.corn = 500;
    breed(old, a!, b!, 1);
    breed(old, a!, b!, 2);
    const raw = JSON.parse(JSON.stringify(old)) as Record<string, unknown>;
    for (const e of raw.eggs as Record<string, unknown>[]) delete e.ready;
    const s = decodeSave(JSON.stringify({ app: 'fowl-play', version: 2, savedAt: 0, state: raw }), () => started())!;
    expect(s.eggs.length).toBe(2);
    expect(s.eggs.every((e) => e.ready)).toBe(true);
  });
});

describe('routes as stamps', () => {
  it('a new route on a solved problem is recorded; the last one pays the bonus and a milestone once', () => {
    const s = started();
    const c = s.chickens[0]!;
    const def = MISSION_BY_ID.grainChute!;
    const r = emptyOutingReport();
    applyFarmEvent(s, { type: 'missionSolved', mission: 'grainChute', method: 'heavy' }, c, r);
    expect(s.farm.missions.grainChute?.routes).toEqual(['heavy']);
    const corn = s.corn;
    applyFarmEvent(s, { type: 'missionSolved', mission: 'grainChute', method: 'crate' }, c, r);
    expect(s.corn).toBe(corn);
    expect(r.newRoutes.map((x) => x.method)).toEqual(['crate']);
    applyFarmEvent(s, { type: 'missionSolved', mission: 'grainChute', method: 'pile' }, c, r);
    expect(s.farm.missions.grainChute?.allRoutesAt).not.toBeNull();
    expect(r.newRoutes[1]).toMatchObject({ method: 'pile', allDone: true, bonus: allRoutesBonus(def) });
    expect(s.milestones.everyWay).toBeDefined();
    const after = s.corn;
    expect(after).toBeGreaterThan(corn + allRoutesBonus(def));
    applyFarmEvent(s, { type: 'missionSolved', mission: 'grainChute', method: 'pile' }, c, r);
    expect(s.corn).toBe(after);
  });
  it('every route that names roles can be done by chickens bred to those roles', () => {
    for (const m of MISSIONS) {
      for (const sol of m.solutions) {
        if (!sol.roles) continue;
        const party = sol.roles.map((role) => designFor(role));
        expect(party.every(Boolean), `${m.id}/${sol.method} roles are breedable`).toBe(true);
        expect(routeWorks(sol, party.map((p) => p!.abilities)), `${m.id}/${sol.method}`).toBe(true);
      }
    }
  });
});

describe('jobs pay for stars', () => {
  const job: JobDef = generateJob('econ-test', 'easy');
  const clean = (t: number, corn = job.corn): RunOutcome => ({ finished: true, time: t, corn, marks: job.obstacles.map(() => 'clean') });
  it('pays per new star, never twice for the same star, plus the corn picked up', () => {
    const s = started();
    const c = s.chickens[0]!;
    const corn = s.corn;
    const r1 = recordJobRun(s, job, c, clean(job.par + 5, 0), { daily: false, scored: false });
    expect(r1).toMatchObject({ stars: 1, newStars: 1, pay: JOB_STAR_PAY });
    const r2 = recordJobRun(s, job, c, clean(job.par - 1), { daily: false, scored: false });
    expect(r2).toMatchObject({ stars: 3, newStars: 2, pay: 2 * JOB_STAR_PAY + job.corn });
    const r3 = recordJobRun(s, job, c, clean(job.par - 2), { daily: false, scored: false });
    expect(r3.pay).toBe(job.corn); // only the corn on the course
    expect(r3.bestTime).toBe(true);
    expect(s.corn).toBe(corn + 3 * JOB_STAR_PAY + 2 * job.corn);
    expect(s.jobs.results[job.id]?.stars).toBe(3);
  });
  it('a three-star job funds two or three breedings', () => {
    expect((3 * JOB_STAR_PAY + job.corn) / BREEDING_COST).toBeGreaterThanOrEqual(2);
    expect((3 * JOB_STAR_PAY + job.corn) / BREEDING_COST).toBeLessThan(3.5);
  });
  it('finishing a job warms the incubator; giving up does not', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    s.corn = 500;
    breed(s, a!, b!, 1);
    hatch(s, s.eggs[0]!.id);
    const egg = breed(s, a!, b!, 2)!;
    recordJobRun(s, job, a!, { finished: false, time: 9, corn: 0, marks: [] }, { daily: false, scored: false });
    expect(egg.ready).toBe(false);
    expect(recordJobRun(s, job, a!, clean(20), { daily: false, scored: false }).eggsWarmed).toBe(1);
    expect(egg.ready).toBe(true);
  });
  it('the Daily has one scored attempt, counted from the start', () => {
    const s = started();
    const c = s.chickens[0]!;
    expect(startDaily(s, job, c, '2026-12-11')).toBe(true);
    expect(s.jobs.daily['2026-12-11']).toMatchObject({ finished: false, stars: 0, no: 11 });
    expect(startDaily(s, job, c, '2026-12-11')).toBe(false);
    const r = recordJobRun(s, job, c, clean(job.par - 1), { daily: true, scored: true, day: '2026-12-11' });
    expect(r.pay).toBe(3 * JOB_STAR_PAY + job.corn);
    const practice = recordJobRun(s, job, c, clean(job.par - 3), { daily: true, scored: false, day: '2026-12-11' });
    expect(practice.pay).toBe(job.corn);
    expect(s.jobs.daily['2026-12-11']?.stars).toBe(3);
  });
  it('the share grid reads like a daily puzzle and names the chicken', () => {
    const s = started();
    const c = s.chickens[0]!;
    recordJobRun(s, job, c, { finished: true, time: 24.3, corn: job.corn, marks: ['clean', 'slow'] }, { daily: true, scored: true, day: '2026-12-11' });
    const text = shareText(s.jobs.daily['2026-12-11']!, c);
    const lines = text.split('\n');
    expect(lines[0]).toBe('Fowl Play Daily #11');
    expect(lines[1]).toMatch(/^★+☆* 0:24\.3 \(par \d:\d\d\.\d\)$/);
    expect(lines[2]).toBe('🟩🟨');
    expect(lines[3]).toContain(c.name);
    expect(text).not.toContain('—');
  });
  it('the Agility Trial scores a chicken from its three best runs against par', () => {
    const s = started();
    const c = s.chickens[0]!;
    expect(agilityScore(s, c.id)).toBe(0);
    s.jobs.runs[c.id] = { a: { time: 20, par: 20, at: 0 }, b: { time: 20, par: 20, at: 0 }, c: { time: 20, par: 20, at: 0 } };
    expect(agilityScore(s, c.id)).toBe(70);
    s.jobs.runs[c.id] = { a: { time: 16, par: 20, at: 0 }, b: { time: 16, par: 20, at: 0 }, c: { time: 16, par: 20, at: 0 }, d: { time: 60, par: 20, at: 0 } };
    expect(agilityScore(s, c.id)).toBe(88);
    const show = enterShow(s, 'agility', c.id)!;
    expect(show.ribbon).toBe('gold');
  });
});

describe('breeding pen help', () => {
  it('aims at the pinned problem and only names routes not yet found', () => {
    const s = started();
    s.pin = { kind: 'mission', id: 'culvert', name: 'The Culvert' };
    expect(currentGoal(s)?.combos).toEqual([['tiny', 'swim'], ['climb', 'glide'], ['climb', 'swim']]);
    s.farm.missions.culvert = { discoveredAt: 1, solvedAt: 2, chickenId: null, chickenName: null, method: 'pipe', attempts: 1, routes: ['pipe'], allRoutesAt: null };
    expect(currentGoal(s)?.combos).toEqual([['climb', 'glide'], ['climb', 'swim']]);
  });
  it('a pinned job brings its own needs', () => {
    const s = started();
    s.pin = { kind: 'job', id: 'job-x', name: 'Mill Lane Delivery', needs: [['swim', 'dig']] };
    expect(currentGoal(s)?.combos).toEqual([['swim', 'dig']]);
  });
  it('marks only genes a chicken shows or is known to carry, never a secret one', () => {
    const rng = createRng(4);
    const c = createChickenFromBreed(BREED_BY_ID.marans!, rng, 'M', 'hatchery');
    c.genotype.web = ['wb', 'wb+'];
    expect(knownFor(c, ['swim'])).toEqual({ has: [], carries: [] });
    c.knownGenes = ['swim'];
    expect(knownFor(c, ['swim'])).toEqual({ has: [], carries: ['swim'] });
  });
  it('suggests the pair with honest odds: two carriers give about one in four', () => {
    const s = started();
    const rng = createRng(5);
    const m1 = createChickenFromBreed(BREED_BY_ID.marans!, rng, 'M1', 'hatchery');
    const m2 = createChickenFromBreed(BREED_BY_ID.barnevelder!, rng, 'M2', 'hatchery');
    m1.genotype.web = ['wb', 'wb+'];
    m2.genotype.web = ['wb+', 'wb'];
    for (const c of [m1, m2]) c.genotype.fluff1 = c.genotype.fluff2 = ['fl', 'fl'];
    s.chickens.push(m1, m2);
    const best = bestPair(s, { name: 'Pond', combos: [['swim']] })!;
    expect([best.a.id, best.b.id].sort()).toEqual([m1.id, m2.id].sort());
    expect(best.odds).toBeGreaterThan(0.15);
    expect(best.odds).toBeLessThan(0.35);
    expect(comboOdds(m1, m2, ['swim'], 400)).toBe(best.odds);
  });
  it('warming is idempotent', () => {
    const s = started();
    expect(warmEggs(s)).toBe(0);
  });
});
