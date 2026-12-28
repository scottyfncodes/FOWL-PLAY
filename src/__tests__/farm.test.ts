import { describe, expect, it } from 'vitest';
import { FARM_LEVEL } from '../farm/level';
import { POSTS } from '../farm/signs';
import { jumpHeightFor } from '../farm/sim';
import { GROUND_Y } from '../farm/types';
import { WOODS_LEVEL } from '../farm/woods';
import { OBSTACLES, wanted } from '../game/obstacles';
import { TALENTS, type Talent } from '../game/genes';
import { DT, bird, harness, type Harness } from './farmHarness';

/**
 * The course, played headlessly. Every way past every obstacle is driven
 * through the real simulation by a bird with exactly the talents the pen asks
 * for, and birds with the wrong ones are shown to get nowhere.
 */
const FLAGS: Record<string, string[]> = {
  breakfast: [], gardenGate: ['breakfast'], pond: ['gardenGate'], barnDoor: ['gardenGate', 'pondPlank'], grainChute: ['gardenGate', 'pondPlank', 'barnDoor'],
  foxField: ['gardenGate', 'pondPlank', 'barnDoor', 'barnBack'], doorbell: ['gardenGate', 'pondPlank', 'barnDoor', 'barnBack', 'fieldGate'],
  culvert: [], sluice: ['culvert'], weir: ['culvert', 'sluice'], den: ['culvert', 'sluice', 'weir'], mill: ['culvert', 'sluice', 'weir', 'den'],
};
const SPAWN: Record<string, number> = { breakfast: 170, gardenGate: 170, pond: 1480, barnDoor: 1980, grainChute: 2200, foxField: 2770, doorbell: 3580, culvert: 600, sluice: 1530, weir: 2180, den: 3110, mill: 4540 };

const at = (id: string, ...flock: Talent[][]): Harness => {
  const area = OBSTACLES.find((o) => o.id === id)!.area;
  const [lead, ...rest] = flock.map((t) => bird(...t));
  return harness(lead!, { level: area === 'woods' ? WOODS_LEVEL : FARM_LEVEL, flags: FLAGS[id]!, spawnX: SPAWN[id]!, flock: rest });
};
/** Climb whatever is here until standing on top. */
const climbUp = (h: Harness, maxT = 5) => {
  for (let t = 0; t < maxT; t += DT) {
    h.step({ up: true });
    if (h.world.chicken.onGround && h.world.chicken.y < 400) return;
  }
};
const jumpAndPeck = (h: Harness) => {
  for (let i = 0; i < 6 && !h.solved('doorbell'); i++) {
    h.step({ right: true, jumpPressed: true, jump: true });
    for (let t = 0; t < 0.6; t += DT) h.step({ right: true, jump: true, action: true });
    h.wait(0.4);
  }
};
const holdTheMillPlate = (h: Harness) => {
  h.walkTo(4650);
  climbUp(h, 4);
  h.walkTo(4696, { jump: false });
  expect(h.world.flags.has('held:race')).toBe(true);
  h.swap();
};

/** How each way is played, given a party with the right talents. */
const PLAY: Record<string, (h: Harness) => void> = {
  'breakfast/peck': (h) => { h.walkTo(330, { maxT: 6 }); h.peck(1, 4); },
  'gardenGate/jump': (h) => { h.walkTo(698); h.leap(1); h.walkTo(890, { maxT: 6 }); h.peck(-1); },
  'gardenGate/climb': (h) => {
    h.walkTo(756);
    for (let t = 0; t < 4 && h.world.chicken.y > 345; t += DT) h.step({ up: true, right: true });
    h.walkTo(890, { maxT: 6 });
    h.peck(-1);
  },
  'gardenGate/dig': (h) => { h.walkTo(610); h.step({ action: true }); h.wait(1.2); h.walkTo(890); h.peck(-1); },
  'gardenGate/gap': (h) => { h.walkTo(890); h.peck(-1); },
  'pond/swim': (h) => { h.walkTo(1936, { maxT: 15 }); h.peck(1, 5); },
  'pond/leap': (h) => {
    h.walkTo(1550, { maxT: 4 });
    h.leap(1, 1.2, { stopAt: 1812 });
    expect(h.world.chicken.y).toBeLessThanOrEqual(483);
    h.leap(1, 1.4);
    h.walkTo(1936, { maxT: 4 });
    h.peck(1, 5);
  },
  'barnDoor/board': (h) => { h.walkTo(2170, { maxT: 8 }); h.peck(-1); },
  'barnDoor/flap': (h) => { h.walkTo(2170, { maxT: 8 }); h.peck(-1); },
  'barnDoor/climb': (h) => {
    h.walkTo(2092, { maxT: 4, jump: false });
    for (let t = 0; t < 4 && h.world.chicken.y > 352; t += DT) h.step({ up: true, right: true });
    h.walkTo(2300, { maxT: 6 });
    h.walkTo(2560, { maxT: 6 });
    h.walkTo(2170, { maxT: 8 });
    h.peck(-1);
  },
  'grainChute/crate': (h) => { h.walkTo(2430, { maxT: 12, jump: false }); },
  'foxField/outrun': (h) => { h.walkTo(3524, { maxT: 12, hopFoxes: true }); h.peck(1, 2); },
  'foxField/pipe': (h) => { h.walkTo(3528, { maxT: 16 }); h.peck(1); },
  'doorbell/reach': (h) => { h.walkTo(4284, { maxT: 8 }); jumpAndPeck(h); },
  'doorbell/climb': (h) => {
    h.walkTo(4285, { maxT: 8 });
    for (let t = 0; t < 4 && !h.solved('doorbell'); t += DT) { h.step({ up: true, right: true }); h.step({ up: true, right: true, action: true }); }
  },
  'culvert/pipe': (h) => { h.walkTo(1385, { maxT: 25 }); h.peck(1); },
  'culvert/dive': (h) => { h.walkTo(784); climbUp(h); h.walkTo(955, { jump: false }); h.leap(1, 1.2); h.walkTo(1385, { maxT: 20 }); h.peck(1); },
  'sluice/heavy': (h) => { h.walkTo(1850, { maxT: 10 }); h.wait(0.5); },
  'sluice/crate': (h) => { h.walkTo(1626); climbUp(h); h.walkTo(1816, { jump: false, maxT: 4 }); h.wait(2); },
  'weir/swim': (h) => { h.walkTo(2480); expect(h.world.flags.has('held:weir')).toBe(true); h.swap(); h.walkTo(2970, { maxT: 20 }); h.peck(1); },
  'den/dig': (h) => { h.walkTo(4015, { maxT: 20 }); h.peck(1, 1); h.wait(1.2); h.walkTo(4430); h.peck(1); },
  'mill/tiny': (h) => { holdTheMillPlate(h); h.walkTo(5135, { maxT: 12 }); h.peck(1); },
  'mill/dig': (h) => { holdTheMillPlate(h); h.walkTo(5025, { maxT: 8 }); h.peck(1, 1); h.wait(1.2); h.walkTo(5135); h.peck(1); },
};

describe('every way the pen offers works out on the course', () => {
  for (const o of OBSTACLES) {
    for (const way of o.ways) {
      const key = `${o.id}/${way.method}`;
      it(`${key}: ${way.team.map((t) => t.join('+') || 'anyone').join(' and ')}`, () => {
        const h = at(o.id, ...way.team);
        expect(PLAY[key], `${key} has no strategy`).toBeDefined();
        PLAY[key]!(h);
        expect(h.solved(o.id)).toMatchObject({ method: way.method });
      });
    }
  }
  it('a tiny climber holds the mill plate as well as any other climber', () => {
    const h = at('mill', ['climb', 'tiny'], ['dig']);
    PLAY['mill/dig']!(h);
    expect(h.solved('mill')).toMatchObject({ method: 'dig' });
  });
});

describe('the wrong bird gets nowhere', () => {
  // Every single talent that is not a way past, tried with every strategy that obstacle has.
  for (const o of OBSTACLES.filter((x) => x.id !== 'breakfast')) {
    const enough = (t: Talent[]) => o.ways.some((w) => w.team.length === 1 && w.team[0]!.every((x) => t.includes(x)));
    const wrong = [[] as Talent[], ...TALENTS.map((t) => [t])].filter((t) => !enough(t));
    it(`${o.id}: ${wrong.map((t) => t[0] ?? 'ordinary').join(', ')}`, () => {
      for (const talents of wrong) {
        for (const way of o.ways) {
          const h = at(o.id, talents);
          try { PLAY[`${o.id}/${way.method}`]!(h); } catch { /* a strategy may expect something this bird cannot do */ }
          expect(h.solved(o.id), `${talents[0] ?? 'ordinary'} by ${way.method}`).toBeUndefined();
        }
      }
    });
  }
  it('the fox catches anyone slower than Fast, and puts them back at the nest', () => {
    const h = at('foxField', []);
    h.walkTo(3530, { maxT: 12 });
    expect(h.events.some((e) => e.type === 'caught')).toBe(true);
    h.wait(1.5);
    expect(h.world.chicken.x).toBeLessThan(2800);
  });
  it('one bird cannot hold a plate and use it', () => {
    const h = at('weir', ['strong', 'swim']);
    h.walkTo(2480);
    expect(h.world.flags.has('held:weir')).toBe(true);
    h.walkTo(2590, { maxT: 3 });
    expect(h.world.flags.has('held:weir')).toBe(false);
    expect(h.world.chicken.x).toBeLessThan(2600);
  });
});

describe('the course stays open behind the flock', () => {
  it('an ordinary bird can walk the rest of the farm and the whole woods once everything is solved', () => {
    const farm = harness(bird(), { flags: [...FLAGS.doorbell!, 'bellRung'], spawnX: 900 });
    expect(farm.walkTo(3900, { maxT: 60 })).toBe(true);
    const woods = harness(bird(), { level: WOODS_LEVEL, flags: [...FLAGS.mill!, 'race'] });
    expect(woods.walkTo(5400, { maxT: 60 })).toBe(true);
    for (const h of [farm, woods]) expect(h.events.some((e) => e.type === 'flounder' || e.type === 'caught')).toBe(false);
  });
});

describe('signs', () => {
  it('stand beside every way, and only beside ways the pen knows', () => {
    for (const o of OBSTACLES.filter((x) => x.id !== 'breakfast')) {
      const signed = new Set(POSTS[o.id]!.signs.map((s) => s.method));
      expect([...signed].sort(), o.id).toEqual(o.ways.map((w) => w.method).sort());
      expect(POSTS[o.id]!.goals.length).toBe(1);
      expect(wanted(o).size).toBeGreaterThan(0);
    }
  });
});

describe('controls feel', () => {
  const fallingNearGround = (framesLeft: number) => {
    const h = harness(bird());
    h.wait(1);
    h.step({ jump: true, jumpPressed: true });
    for (let t = 0; t < 0.3; t += DT) h.step({ jump: true });
    for (let n = 0; n < 600; n++) {
      const c = h.world.chicken;
      if (c.vy > 0 && GROUND_Y - c.y < c.vy * DT * framesLeft) break;
      h.step();
    }
    expect(h.world.chicken.onGround).toBe(false);
    return h;
  };
  const jumpsAfter = (h: Harness, from: number) => h.events.slice(from).filter((e) => e.type === 'sfx' && e.name === 'jump').length;

  it('a jump pressed just before landing still fires on touchdown', () => {
    const h = fallingNearGround(4);
    const from = h.events.length;
    h.step({ jump: true, jumpPressed: true });
    for (let t = 0; t < 0.15; t += DT) h.step({ jump: true });
    expect(jumpsAfter(h, from)).toBe(1);
  });
  it('a press long before landing is forgotten', () => {
    const h = fallingNearGround(30);
    const from = h.events.length;
    h.step({ jump: true, jumpPressed: true });
    h.wait(1);
    expect(jumpsAfter(h, from)).toBe(0);
  });
  it('the stick knows when up means climb', () => {
    const climber = harness(bird('climb'), { flags: ['gardenGate'], spawnX: 760 });
    climber.wait(0.5);
    expect(climber.world.stickHints().up).toBe(true);
    const plain = harness(bird(), { flags: ['gardenGate'], spawnX: 760 });
    plain.wait(0.5);
    expect(plain.world.stickHints().up).toBe(false);
  });
  it('a leaper jumps higher', () => expect(jumpHeightFor(bird('leap'))).toBeGreaterThan(jumpHeightFor(bird())));
});
