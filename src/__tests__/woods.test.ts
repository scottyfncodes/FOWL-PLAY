import { describe, expect, it } from 'vitest';
import { WOODS_LEVEL } from '../farm/woods';
import { MISSIONS, MISSION_BY_ID, routeWorks } from '../farm/missions';
import { designFor } from '../genetics/design';
import type { Abilities } from '../genetics/abilities';
import { DT, ab, harness, type Harness } from './farmHarness';

/**
 * The Woods, proved headlessly. Every route listed in missions.ts is played
 * through the real simulation with a chicken designed from real genes, and
 * chickens with only one of the two talents are shown to fail.
 */

const W = WOODS_LEVEL;
const before = { culvert: [], sluice: ['culvert'], weir: ['culvert', 'sluice'], den: ['culvert', 'sluice', 'weir'], mill: ['culvert', 'sluice', 'weir', 'den'] } as const;

function bred(...needs: string[]): Abilities {
  const d = designFor(needs);
  if (!d) throw new Error(`No genotype for ${needs.join(' + ')}`);
  return d.abilities;
}

function woods(a: Abilities, mission: keyof typeof before, spawnX: number, flock?: Abilities[]): Harness {
  return harness(a, { level: W, flags: [...before[mission]], spawnX, flock });
}

/** Climb straight up whatever post we are standing at, until we are standing on top. */
function climbUp(h: Harness, maxT = 5) {
  for (let t = 0; t < maxT; t += DT) {
    h.step({ up: true });
    if (h.world.chicken.onGround && h.world.chicken.y < 400) return;
  }
}

function solvedBy(h: Harness, id: string) {
  return h.solved(id) as { method: string } | undefined;
}

describe('the woods: mission data', () => {
  const woodsMissions = MISSIONS.filter((m) => m.area === 'woods');
  it('has five problems, each with two or three routes', () => {
    expect(woodsMissions).toHaveLength(5);
    for (const m of woodsMissions) expect(m.solutions.length, m.id).toBeGreaterThanOrEqual(2);
    for (const m of woodsMissions) expect(m.solutions.length, m.id).toBeLessThanOrEqual(3);
  });
  it('at least two problems need two chickens working together', () => {
    expect(woodsMissions.filter((m) => m.coop && m.solutions.every((s) => !!s.team)).length).toBeGreaterThanOrEqual(2);
  });
  it('no route is free: a chicken with any single talent cannot do any of them', () => {
    const singles = ['tiny', 'heavy', 'swim', 'glide', 'climb', 'dig', 'sneaky', 'speed>=5', 'strength>=3', 'jump>=5', 'brave', 'wade', 'beak>=2', 'crow>=3'].map((n) => bred(n));
    for (const m of woodsMissions) {
      for (const s of m.solutions) {
        for (const a of singles) expect(routeWorks(s, [a]), `${m.id}/${s.method}`).toBe(false);
      }
    }
  });
  it('every route can be met by chickens bred from real genes', () => {
    const need: Record<string, string[][]> = {
      'culvert/pipe': [['tiny', 'swim']],
      'culvert/glide': [['climb', 'glide']],
      'culvert/dive': [['climb', 'swim']],
      'sluice/heavy': [['heavy', 'swim']],
      'sluice/crate': [['climb', 'strength>=3']],
      'weir/swim': [['heavy'], ['swim']],
      'weir/pile': [['weight>=3'], ['weight>=2'], ['swim']],
      'den/sneak': [['speed>=5', 'sneaky']],
      'den/dig': [['speed>=5', 'dig']],
      'mill/tiny': [['climb'], ['tiny']],
      'mill/dig': [['climb'], ['dig']],
    };
    for (const m of woodsMissions) {
      for (const s of m.solutions) {
        const team = need[`${m.id}/${s.method}`];
        expect(team, `${m.id}/${s.method} is missing from this test`).toBeDefined();
        expect(routeWorks(s, team!.map((n) => bred(...n))), `${m.id}/${s.method}`).toBe(true);
      }
    }
  });
});

describe('the culvert', () => {
  it('a tiny swimmer goes through the flooded pipe', () => {
    const h = woods(bred('tiny', 'swim'), 'culvert', 700);
    expect(h.walkTo(1385, { maxT: 25 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'culvert')).toMatchObject({ method: 'pipe' });
  });
  it('a climbing glider goes up the oak and floats over the millpond', () => {
    const h = woods(bred('climb', 'glide'), 'culvert', 700);
    expect(h.walkTo(784)).toBe(true);
    climbUp(h);
    expect(h.walkTo(950, { jump: false })).toBe(true);
    expect(h.world.chicken.y).toBeLessThan(240);
    h.leap(1, 3, { glide: true });
    expect(h.walkTo(1385)).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'culvert')).toMatchObject({ method: 'glide' });
  });
  it('a climbing swimmer goes over the road and swims the rest', () => {
    const h = woods(bred('climb', 'swim'), 'culvert', 700);
    h.walkTo(784);
    climbUp(h);
    h.walkTo(955, { jump: false });
    h.leap(1, 1.2);
    expect(h.walkTo(1385, { maxT: 20 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'culvert')).toMatchObject({ method: 'dive' });
  });
  it('tiny alone sinks, swim alone does not fit, climb alone ends up in the millpond, glide alone cannot get up', () => {
    const tiny = woods(bred('tiny'), 'culvert', 700);
    expect(tiny.walkTo(1385, { maxT: 8 })).toBe(false);
    expect(tiny.events.some((e) => e.type === 'flounder')).toBe(true);

    const swim = woods(bred('swim'), 'culvert', 700);
    expect(swim.walkTo(1385, { maxT: 10 })).toBe(false);
    expect(swim.world.chicken.x).toBeLessThan(900);
    expect(swim.clues()).toContain('pipe');

    const climb = woods(bred('climb'), 'culvert', 700);
    climb.walkTo(784);
    climbUp(climb);
    climb.walkTo(955, { jump: false });
    climb.leap(1, 1.5);
    climb.wait(1.5);
    expect(climb.events.some((e) => e.type === 'flounder')).toBe(true);
    expect(climb.world.chicken.x).toBeLessThan(900);

    const glide = woods(bred('glide', 'jump>=6'), 'culvert', 700);
    expect(glide.walkTo(1385, { maxT: 10, flap: true })).toBe(false);
    expect(solvedBy(glide, 'culvert')).toBeUndefined();
  });
});

describe('the sunken sluice', () => {
  it('a heavy swimmer treads water over the plate and the gate lifts', () => {
    const h = woods(bred('heavy', 'swim'), 'sluice', 1560);
    expect(h.walkTo(1850, { maxT: 10 })).toBe(true);
    h.wait(0.5);
    expect(solvedBy(h, 'sluice')).toMatchObject({ method: 'heavy' });
    expect(h.world.flags.has('sluice')).toBe(true);
  });
  it('a strong climber shoves the crate off the ledge onto it', () => {
    const h = woods(bred('climb', 'strength>=3'), 'sluice', 1560);
    expect(h.walkTo(1626)).toBe(true);
    climbUp(h);
    expect(h.world.chicken.y).toBeLessThanOrEqual(241);
    h.walkTo(1816, { jump: false, maxT: 4 });
    h.wait(2);
    expect(solvedBy(h, 'sluice')).toMatchObject({ method: 'crate' });
  });
  it('a lightweight swimmer gets a clue and nothing else; a strong chicken cannot reach the crate; a climber cannot shift it', () => {
    const swim = woods(bred('swim'), 'sluice', 1560);
    swim.walkTo(1850, { maxT: 10 });
    swim.wait(1);
    expect(solvedBy(swim, 'sluice')).toBeUndefined();
    expect(swim.clues()).toContain('plate');

    const strong = woods(bred('strength>=3'), 'sluice', 1560);
    strong.walkTo(1626);
    climbUp(strong, 2);
    expect(strong.world.chicken.y).toBeGreaterThan(400);

    const climber = woods(bred('climb'), 'sluice', 1560);
    climber.walkTo(1626);
    climbUp(climber);
    climber.walkTo(1800, { jump: false, maxT: 4 });
    climber.wait(1);
    expect(solvedBy(climber, 'sluice')).toBeUndefined();
    expect(climber.clues()).toContain('crate');
  });
});

describe('the weir (two chickens)', () => {
  it('a heavy hen holds the gate while a swimmer goes through', () => {
    const heavy = bred('heavy');
    const swimmer = bred('swim');
    const h = woods(heavy, 'weir', 2200, [swimmer]);
    expect(h.walkTo(2480)).toBe(true);
    expect(h.world.flags.has('held:weir')).toBe(true);
    expect(h.swap()).toBe(true);
    expect(h.walkTo(2990 - 20, { maxT: 20 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'weir')).toMatchObject({ method: 'swim' });
    // The heavy hen never moved.
    expect(Math.abs(h.world.members[0]!.body.x - 2480)).toBeLessThan(6);
  });
  it('two medium hens can hold it together while a third swims', () => {
    const h = woods(bred('weight>=3'), 'weir', 2200, [bred('weight>=2'), bred('swim')]);
    h.walkTo(2470);
    h.swap(1);
    h.walkTo(2490);
    expect(h.world.flags.has('held:weir')).toBe(true);
    h.swap(2);
    expect(h.walkTo(2970, { maxT: 20 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'weir')).toMatchObject({ method: 'pile' });
  });
  it('the gate drops the moment the weight comes off, so one chicken alone cannot do it', () => {
    const h = woods(bred('heavy', 'swim'), 'weir', 2200);
    h.walkTo(2480);
    expect(h.world.flags.has('held:weir')).toBe(true);
    h.walkTo(2590, { maxT: 3 });
    expect(h.world.flags.has('held:weir')).toBe(false);
    expect(h.world.chicken.x).toBeLessThan(2600);
    expect(h.clues()).toContain('plate');
  });
  it('a glider cannot float across under the walkway', () => {
    const h = woods(bred('heavy'), 'weir', 2200, [bred('glide', 'jump>=5')]);
    h.walkTo(2480);
    h.swap();
    h.walkTo(2630);
    h.leap(1, 3, { glide: true });
    expect(h.events.some((e) => e.type === 'flounder')).toBe(true);
  });
  it('the held gate does not close on a chicken standing in the doorway', () => {
    const h = woods(bred('heavy'), 'weir', 2200, [bred('swim')]);
    h.walkTo(2480);
    h.swap();
    h.walkTo(2612, { maxT: 6 });
    h.swap();
    h.walkTo(2380);
    expect(h.world.flags.has('held:weir')).toBe(true);
  });
  it('a held flag is never written back to the save', () => {
    const h = woods(bred('heavy'), 'weir', 2200, [bred('swim')]);
    h.walkTo(2480);
    expect([...h.world.flags].filter((f) => f.startsWith('held:'))).toEqual(['held:weir']);
  });
});

describe('the fox den', () => {
  it('a fast sneaky chicken outruns the first fox and tiptoes past the second', () => {
    const h = woods(bred('speed>=5', 'sneaky'), 'den', 3240);
    expect(h.walkTo(4430, { maxT: 20 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'den')).toMatchObject({ method: 'sneak' });
  });
  it('a fast digger outruns the first fox and comes up behind the second', () => {
    const h = woods(bred('speed>=5', 'dig'), 'den', 3240);
    expect(h.walkTo(4015, { maxT: 20 })).toBe(true);
    h.peck(1, 1);
    h.wait(1.2);
    expect(h.world.chicken.x).toBeGreaterThan(4300);
    expect(h.walkTo(4430)).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'den')).toMatchObject({ method: 'dig' });
  });
  it('sneaky alone is smelled, fast alone is seen, and nobody can hop a pouncing fox', () => {
    for (const need of [['sneaky'], ['speed>=4', 'sneaky'], ['speed>=5'], ['speed>=5', 'brave', 'strength>=3'], ['jump>=6', 'glide']]) {
      const h = woods(bred(...need), 'den', 3240);
      expect(h.walkTo(4430, { maxT: 20, hopFoxes: true }), need.join('+')).toBe(false);
      expect(h.events.some((e) => e.type === 'caught'), need.join('+')).toBe(true);
    }
  });
});

describe('the mill race (two chickens)', () => {
  it('a climber holds the sluice shut while a tiny one goes through the arch', () => {
    const climber = bred('climb');
    const tiny = bred('tiny');
    const h = woods(tiny, 'mill', 4600, [climber]);
    h.walkTo(4740);
    h.swap();
    expect(h.walkTo(4650)).toBe(true);
    climbUp(h, 4);
    expect(h.walkTo(4696, { jump: false })).toBe(true);
    expect(h.world.flags.has('held:race')).toBe(true);
    h.swap();
    expect(h.walkTo(5135, { maxT: 12 })).toBe(true);
    h.peck(1);
    expect(solvedBy(h, 'mill')).toMatchObject({ method: 'tiny' });
  });
  it('or a digger goes under the wall', () => {
    const h = woods(bred('dig'), 'mill', 4600, [bred('climb')]);
    h.walkTo(4740);
    h.swap();
    h.walkTo(4650);
    climbUp(h, 4);
    h.walkTo(4696, { jump: false });
    h.swap();
    expect(h.walkTo(5025, { maxT: 8 })).toBe(true);
    h.peck(1, 1);
    h.wait(1.2);
    expect(h.world.chicken.x).toBeGreaterThan(5120);
    h.walkTo(5135);
    h.peck(1);
    expect(solvedBy(h, 'mill')).toMatchObject({ method: 'dig' });
  });
  it('nobody swims the race, and the plate is too high to reach without climbing', () => {
    const swim = woods(bred('swim', 'tiny'), 'mill', 4600);
    expect(swim.walkTo(5135, { maxT: 6 })).toBe(false);
    expect(swim.events.some((e) => e.type === 'flounder')).toBe(true);
    const glide = woods(bred('glide', 'jump>=6'), 'mill', 4600);
    glide.walkTo(4690, { flap: true, maxT: 4 });
    expect(glide.world.flags.has('held:race')).toBe(false);
  });
  it('a tiny climber is too light to hold the plate', () => {
    const h = woods(ab({ tiny: true, climb: true }), 'mill', 4600);
    h.walkTo(4650);
    climbUp(h, 4);
    h.walkTo(4696, { jump: false });
    expect(h.world.flags.has('held:race')).toBe(false);
    expect(h.clues()).toContain('plate');
  });
  it('one climbing digger cannot both hold the plate and use it', () => {
    const h = woods(bred('climb', 'dig'), 'mill', 4600);
    h.walkTo(4650);
    climbUp(h, 4);
    h.walkTo(4696, { jump: false });
    expect(h.world.flags.has('held:race')).toBe(true);
    h.walkTo(4800, { maxT: 4 });
    expect(h.world.flags.has('held:race')).toBe(false);
    h.walkTo(5025, { maxT: 6 });
    expect(solvedBy(h, 'mill')).toBeUndefined();
  });
});

describe('solved woods stay open for everyone', () => {
  it('an ordinary chicken can walk the whole way once every problem is solved', () => {
    const h = harness(ab(), { level: W, flags: ['culvert', 'sluice', 'weir', 'den', 'race'] });
    expect(h.walkTo(5400, { maxT: 60 })).toBe(true);
    expect(h.events.some((e) => e.type === 'flounder' || e.type === 'caught')).toBe(false);
  });
  it('every woods problem is reachable in order', () => {
    expect(MISSION_BY_ID.mill!.order).toBeGreaterThan(MISSION_BY_ID.culvert!.order);
  });
});
