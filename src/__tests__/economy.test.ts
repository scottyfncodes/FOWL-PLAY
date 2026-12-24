import { describe, expect, it } from 'vitest';
import { asCarrier, breed, breedCost, canBreed, coopChickens, enterShow, hatch, ownsTheme, pickSecondChicken, refreshHatchery, selectTheme, sendToMeadow, startNewGame } from '../state/game';
import { allRoutesBonus, applyFarmEvent, emptyOutingReport, finishOuting, startOuting } from '../state/farm';
import { agilityScore, recordJobRun, shareText, startDaily, type RunOutcome } from '../state/jobs';
import { bestMate, bestPair, birdFor, clutchOdds, comboOdds, currentAim, fromOutside, knownFor, knownPair, missingNeeds, oddsWords, pairOdds, promise, spareBird, standing, STEP_BELOW, whoCanClear, worthBuying } from '../state/breedHelp';
import { genotypeFor } from '../genetics/design';
import { inheritGenotype } from '../genetics/breeding';
import { decodeSave, migrate } from '../save/storage';
import { BREEDING_COST, CLUTCH_SIZE, RETIRED_UPGRADES, UPGRADES } from '../data/economy';
import { MISSION_BY_ID, MISSIONS, routeWorks } from '../farm/missions';
import { generateJob, JOB_STAR_PAY, type JobDef } from '../farm/jobs';
import { designFor } from '../genetics/design';
import { World } from '../farm/sim';
import { FARM_LEVEL } from '../farm/level';
import { BREED_BY_ID } from '../data/breeds';
import { createChickenFromBreed, viewOf } from '../chickens/chicken';
import { abilitiesOf } from '../genetics/abilities';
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
  it('the first clutch is free; after that it costs corn, and every clutch can hatch at once', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    expect(breedCost(s)).toBe(0);
    const corn = s.corn;
    breed(s, a!, b!, 1);
    expect(s.corn).toBe(corn);
    expect(breedCost(s)).toBe(BREEDING_COST);
    const second = breed(s, a!, b!, 2)!;
    expect(s.corn).toBe(corn - BREEDING_COST);
    expect(hatch(s, second.id)).not.toBeNull();
  });
  it('a clutch is three different chicks, and only the one that is kept joins the book', () => {
    const s = started();
    const [a, b] = coopChickens(s);
    const egg = breed(s, a!, b!, 1)!;
    expect(egg.chicks.length).toBe(CLUTCH_SIZE);
    expect(new Set(egg.chicks.map((c) => c.id)).size).toBe(CLUTCH_SIZE);
    expect(new Set(egg.chicks.map((c) => c.name)).size).toBe(CLUTCH_SIZE);
    const [first, second, third] = egg.chicks;
    const r = hatch(s, egg.id, 1)!;
    expect(r.chicken.id).toBe(second!.id);
    const ids = s.chickens.map((c) => c.id);
    expect(ids).toContain(second!.id);
    expect(ids).not.toContain(first!.id);
    expect(ids).not.toContain(third!.id);
    expect(s.eggs).toEqual([]);
    expect(coopChickens(s).length).toBe(3);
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
    expect(copies(r, 'web', 'wb')).toBe(1);
    expect(knownFor({ ...c, genotype: r }, ['swim'])).toEqual({ has: [], carries: ['swim'] });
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
    expect(s.corn).toBe(100 + RETIRED_UPGRADES.bunting![0]! + RETIRED_UPGRADES.nameplates![0]!);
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
});

describe('save version 4', () => {
  /** A version 3 save: one chick per egg, an incubator that could be extended, genes "proven" by breeding. */
  const v3 = () => {
    const old = started();
    const [a, b] = coopChickens(old);
    old.corn = 500;
    const eggs = [breed(old, a!, b!, 1)!, breed(old, a!, b!, 2)!];
    const raw = JSON.parse(JSON.stringify(old)) as Record<string, unknown>;
    raw.eggs = eggs.map(({ chicks, ...e }) => ({ ...e, child: chicks[0], ready: false }));
    for (const c of raw.chickens as Record<string, unknown>[]) c.knownGenes = ['swim'];
    raw.upgrades = { coop: 1, incubator: 2 };
    raw.pin = { kind: 'mission', id: 'pond', name: 'Across the Pond' };
    return { raw, corn: old.corn, kids: eggs.map((e) => e.chicks[0]!.id) };
  };
  it('turns eggs into clutches of one that hatch straight away, and pays back the incubator', () => {
    const { raw, corn, kids } = v3();
    const s = decodeSave(JSON.stringify({ app: 'fowl-play', version: 3, savedAt: 0, state: raw }), () => started())!;
    expect(s.eggs.map((e) => e.chicks.map((c) => c.id))).toEqual(kids.map((k) => [k]));
    expect(s.upgrades).toEqual({ coop: 1 });
    expect(s.corn).toBe(corn + RETIRED_UPGRADES.incubator!.slice(0, 2).reduce((n, x) => n + x, 0));
    expect(s.pin).toBeNull();
    expect(s.chickens.length).toBe(2);
    expect(hatch(s, s.eggs[0]!.id)!.chicken.id).toBe(kids[0]);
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
  it('running the job that was being bred for sends the breeding page back to the course', () => {
    const s = started();
    s.pin = { kind: 'job', id: job.id, name: job.name, needs: [['swim']] };
    recordJobRun(s, job, s.chickens[0]!, { finished: false, time: 9, corn: 0, marks: [] }, { daily: false, scored: false });
    expect(s.pin).not.toBeNull();
    recordJobRun(s, job, s.chickens[0]!, clean(20), { daily: false, scored: false });
    expect(s.pin).toBeNull();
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
  const done = (method: string) => ({ discoveredAt: 1, solvedAt: 2, chickenId: null, chickenName: null, method, attempts: 1, routes: [method], allRoutesAt: null });

  /** A flock of specialists: each bird has one talent and none of the genes for the others. */
  const specialists = (s: ReturnType<typeof started>, needs: string[]) => {
    const rng = createRng(11);
    s.chickens = s.chickens.filter(() => false);
    return needs.map((n, i) => {
      const c = createChickenFromBreed(BREED_BY_ID.marans!, rng, `S${i}`, 'hatchery');
      c.genotype = genotypeFor(designFor([n])!.design);
      c.status = 'coop';
      // fixed ids: the pen's sampling is seeded by them, so the same flock gets the same advice every run
      c.id = `spec-${needs.join('-')}-${i}`;
      s.chickens.push(c);
      return c;
    });
  };

  it('aims at the next obstacle, skipping the one anybody can do', () => {
    const s = started();
    expect(currentAim(s)?.mission?.id).toBe('gardenGate');
    s.farm.missions.breakfast = done('hop');
    s.farm.missions.gardenGate = done('gap');
    expect(currentAim(s)?.mission?.id).toBe('pond');
  });
  it('an obstacle the player chose comes first, with every kind of chicken it still has a use for', () => {
    const s = started();
    specialists(s, ['strength>=1']);
    s.pin = { kind: 'mission', id: 'culvert', name: 'The Culvert' };
    expect(currentAim(s)?.combos).toEqual([['tiny', 'swim'], ['climb', 'glide'], ['climb', 'swim']]);
    s.pin.needs = [['climb', 'swim']];
    expect(currentAim(s)).toMatchObject({ combos: [['climb', 'swim']], picked: ['climb', 'swim'] });
    delete s.pin.needs;
    s.farm.missions.culvert = done('pipe');
    expect(currentAim(s)?.combos).toEqual([['climb', 'glide'], ['climb', 'swim']]);
  });
  it('says who can already do it, and never sends anybody on the strength of a route open to all', () => {
    const s = started();
    const [plain] = specialists(s, ['strength>=1']);
    s.pin = { kind: 'mission', id: 'pond', name: 'The Pond' };
    expect(currentAim(s)?.party).toBeNull();
    const [swimmer] = specialists(s, ['swim']);
    s.chickens.push(plain!);
    expect(currentAim(s)?.party?.map((c) => c.id)).toEqual([swimmer!.id]);
    // the fox field has a way anyone can try: it can be cleared, but it is still worth breeding for
    s.pin = { kind: 'mission', id: 'foxField', name: 'The Fox Field' };
    expect(whoCanClear(s, MISSION_BY_ID.foxField!)).not.toBeNull();
  });
  it('clearing the obstacle that was chosen sends the page back to the next one', () => {
    const s = started();
    s.pin = { kind: 'mission', id: 'pond', name: 'The Pond' };
    applyFarmEvent(s, { type: 'missionSolved', mission: 'pond', method: 'swim' }, s.chickens[0]!, emptyOutingReport());
    expect(s.pin).toBeNull();
  });
  it('a chosen job brings its own needs', () => {
    const s = started();
    s.pin = { kind: 'job', id: 'job-x', name: 'Mill Lane Delivery', needs: [['swim', 'dig']] };
    expect(currentAim(s)).toMatchObject({ mission: null, combos: [['swim', 'dig']] });
  });
  it('one copy of a gene is carried, two copies show', () => {
    const c = createChickenFromBreed(BREED_BY_ID.marans!, createRng(4), 'M', 'hatchery');
    c.genotype.fluff1 = c.genotype.fluff2 = ['fl', 'fl'];
    c.genotype.web = ['wb+', 'wb+'];
    expect(standing(c, 'swim')).toBe('none');
    const carrier = { ...c, id: 'carrier', genotype: { ...c.genotype, web: ['wb', 'wb+'] as [string, string] } };
    expect(standing(carrier, 'swim')).toBe('carries');
    const swimmer = { ...c, id: 'swimmer', genotype: { ...c.genotype, web: ['wb', 'wb'] as [string, string] } };
    expect(standing(swimmer, 'swim')).toBe('shows');
    // the best chick of a clutch is the one furthest along
    expect(promise(swimmer, ['swim'])).toBe(1);
    expect(promise(carrier, ['swim'])).toBeGreaterThan(promise(c, ['swim']));
  });
  it('the clutch figure is what three eggs really give', () => {
    expect(clutchOdds(0)).toBe(0);
    expect(clutchOdds(0.25)).toBeCloseTo(0.578, 3);
    expect(oddsWords(0.25)).toBe('about 1 in 4');
    const s = started();
    const [a, b] = specialists(s, ['swim', 'swim']);
    s.corn = 1e6;
    s.upgrades.coop = 40;
    a!.genotype.web = ['wb', 'wb+'];
    b!.genotype.web = ['wb', 'wb+'];
    let hits = 0;
    for (let i = 0; i < 200; i++) {
      const egg = breed(s, a!, b!, 1000 + i)!;
      if (egg.chicks.some((c) => abilitiesOf(viewOf(c).phenotype).swim)) hits++;
      s.eggs = [];
    }
    expect(Math.abs(hits / 200 - clutchOdds(pairOdds(a!, b!, ['swim']).can))).toBeLessThan(0.13);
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
  it('the same pair has the same odds whichever way round it is asked', () => {
    const rng = createRng(5);
    const a = createChickenFromBreed(BREED_BY_ID.marans!, rng, 'A', 'hatchery');
    const b = createChickenFromBreed(BREED_BY_ID.barnevelder!, rng, 'B', 'hatchery');
    a.genotype.web = ['wb', 'wb+'];
    b.genotype.web = ['wb+', 'wb'];
    expect(comboOdds(a, b, ['swim'], 200)).toBe(comboOdds(b, a, ['swim'], 200));
  });

  it('when nobody can hatch the combo in one go, it names a first step instead of a long shot', () => {
    const s = started();
    const [climber, swimmer] = specialists(s, ['climb', 'swim']);
    const goal = { name: 'Culvert', combos: [['climb', 'swim']] };
    // a climber and a swimmer cannot have a chick that does both: the genes are recessive
    expect(comboOdds(climber!, swimmer!, ['climb', 'swim'], 400)).toBeLessThan(STEP_BELOW);
    const advice = bestPair(s, goal)!;
    expect(advice.step).toBe(true);
    expect([advice.a.id, advice.b.id].sort()).toEqual([climber!.id, swimmer!.id].sort());
    // and the step is real: two of their chicks have a fair chance of it
    const rng = createRng(3);
    const kid = (name: string) => ({ ...climber!, id: name, genotype: inheritGenotype(climber!.genotype, swimmer!.genotype, rng, 0).genotype });
    expect(comboOdds(kid('k1'), kid('k2'), ['climb', 'swim'], 400)).toBeGreaterThan(0.02);
    expect(missingNeeds(s, goal)).toEqual([]);
  });

  it('when a gene is nowhere in the coop it says which, and offers no pair', () => {
    const s = started();
    specialists(s, ['swim', 'swim']);
    const goal = { name: 'Culvert', combos: [['climb', 'swim']] };
    expect(bestPair(s, goal)).toBeNull();
    expect(missingNeeds(s, goal)).toEqual(['climb']);
    // on a long road, what nobody shows is what a Hatchery bird could bring: the advised way's needs first
    expect(worthBuying(s, { name: 'Culvert', combos: [['tiny', 'swim'], ['climb', 'swim']] }, ['tiny', 'swim'])).toEqual(['tiny', 'climb']);
  });

  it('the advice is worked out once per coop and goal, and can be asked for without working it out', () => {
    const s = started();
    // a flock and a goal no other test has asked about
    specialists(s, ['swim', 'climb', 'dig']);
    const goal = { name: 'Culvert test', combos: [['swim', 'dig']] };
    expect(knownPair(s, goal)).toBeUndefined();
    const advice = bestPair(s, goal);
    expect(knownPair(s, goal)).toBe(advice);
  });

  it('a way that takes two chickens aims at the role nobody can play yet', () => {
    const s = started();
    s.pin = { kind: 'mission', id: 'mill', name: 'The Mill' };
    specialists(s, ['tiny']);
    // a tiny chicken is there: the pen asks for the holder, who must be heavy enough to press the plate
    expect(currentAim(s)?.combos).toEqual([['climb', 'weight>=1']]);
    const tinyClimber = createChickenFromBreed(BREED_BY_ID.marans!, createRng(2), 'TC', 'hatchery');
    tinyClimber.genotype = genotypeFor(designFor(['tiny', 'climb'])!.design);
    tinyClimber.status = 'coop';
    s.chickens.push(tinyClimber);
    // a tiny climber cannot hold the sluice: the role is still open
    expect(currentAim(s)?.combos).toEqual([['climb', 'weight>=1']]);
  });

  it('never rules out a pairing for a need that comes from several genes', () => {
    const s = started();
    // quick feet on one bird, long legs on another: neither is Fast 5, their grandchicks can be
    const quick = createChickenFromBreed(BREED_BY_ID.marans!, createRng(2), 'Q', 'hatchery');
    quick.genotype = genotypeFor({ ...designFor(['dig'])!.design, quick: true });
    const leggy = createChickenFromBreed(BREED_BY_ID.marans!, createRng(3), 'L', 'hatchery');
    leggy.genotype = genotypeFor({ ...designFor(['dig'])!.design, longLegs: true });
    quick.id = 'spec-quick';
    leggy.id = 'spec-leggy';
    s.chickens = [quick, leggy];
    for (const c of s.chickens) c.status = 'coop';
    const goal = { name: 'Den', combos: [['speed>=5', 'dig']] };
    expect(missingNeeds(s, goal)).toEqual([]);
    const advice = bestPair(s, goal)!;
    expect(advice.step).toBe(true);
    expect(worthBuying(s, goal, advice.combo)).toEqual(['speed>=5']);
  });

  it('offers no first step that leads nowhere: fast feet cannot be bred from a slow flock', () => {
    const s = started();
    specialists(s, ['dig', 'dig', 'sneaky']);
    const goal = { name: 'Den', combos: [['speed>=5', 'dig'], ['speed>=5', 'sneaky']] };
    expect(bestPair(s, goal)).toBeNull();
    expect(worthBuying(s, goal, goal.combos[0]!)).toEqual(['speed>=5']);
  });

  it('the Hatchery always has a bird with what the flock is missing', () => {
    for (const need of ['swim', 'climb', 'dig', 'longLegs', 'sneaky', 'tiny', 'heavy', 'speed>=5', 'jump>=5']) {
      const s = started();
      specialists(s, ['strength>=1']);
      const offer = birdFor(s, [need]);
      expect(offer, need).not.toBeNull();
      expect(s.hatchery.offers.map((o) => o.id)).toContain(offer!.id);
      expect(standing(offer!.chicken, need), need).not.toBe('none');
      // asking again does not swap the bird
      expect(birdFor(s, [need])!.id).toBe(offer!.id);
    }
  });
  it('a one in a hundred pair is never the only plan: a bird that really helps is on offer', () => {
    const s = started();
    // climbers with no muscle and no way to get any: Climb + Strong 3 is out of reach at home
    for (const c of specialists(s, ['climb', 'climb', 'climb'])) Object.assign(c, { id: `weak-${c.id}`, genotype: genotypeFor({ ...designFor(['climb'])!.design, brawn: 0, size: 1 }) });
    const goal = { name: 'Sluice', combos: [['climb', 'strength>=3']] };
    const needs = fromOutside(s, goal, bestPair(s, goal));
    expect(needs).toContain('strength>=3');
    const offer = birdFor(s, needs)!;
    expect(abilitiesOf(viewOf(offer.chicken).phenotype).strength).toBeGreaterThanOrEqual(3);
    // a pair with a fair chance needs nobody
    const easy = { name: 'Doorbell', combos: [['climb']] };
    expect(fromOutside(s, easy, bestPair(s, easy))).toEqual([]);
  });
  it('one chosen parent is given its best partner', () => {
    const s = started();
    const [a, , swimmer] = specialists(s, ['swim', 'dig', 'swim', 'strength>=1']);
    expect(bestMate(s, a!, ['swim'])?.id).toBe(swimmer!.id);
  });
  it('a full coop names somebody who brings least, never one of the pair', () => {
    const s = started();
    const [a, b, c] = specialists(s, ['swim', 'swim', 'strength>=1']);
    const spare = spareBird(s, [['swim']], [a!.id, b!.id]);
    expect(spare?.id).toBe(c!.id);
    sendToMeadow(s, c!.id);
    expect(spareBird(s, [['swim']], [a!.id, b!.id])).toBeNull();
    // the only bird with a gene the goal needs stays, however little else it brings
    const [x, y, dull] = specialists(s, ['swim', 'climb', 'strength>=1']);
    expect(spareBird(s, [['swim', 'climb']], [])?.id).toBe(dull!.id);
    expect([x!.id, y!.id]).not.toContain(dull!.id);
  });

  it('a lone carrier still starts a line', () => {
    const s = started();
    const [, plain] = specialists(s, ['swim', 'strength>=1']);
    const carrier = s.chickens[0]!;
    carrier.genotype.web = ['wb', 'wb+'];
    const advice = bestPair(s, { name: 'Weir', combos: [['swim']] })!;
    expect(advice.step).toBe(true);
    expect([advice.a.id, advice.b.id].sort()).toEqual([carrier.id, plain!.id].sort());
  });
});
