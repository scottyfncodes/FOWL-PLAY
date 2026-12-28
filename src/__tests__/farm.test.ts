import { describe, expect, it } from 'vitest';
import { World, jumpHeightFor } from '../farm/sim';
import { STAGES } from '../farm/stages';
import { NO_INPUT, STAGE_H, STAGE_W } from '../farm/types';
import { TALENTS, type Talent } from '../game/genes';
import { OBSTACLES, crewOf, wanted } from '../game/obstacles';
import { DT, Harness, bird } from './farmHarness';

/**
 * The course, played headlessly. Every way past every obstacle is driven
 * through the real simulation by birds with exactly the talents the pen asks
 * for, and birds with the wrong ones are shown to get nowhere.
 */
const CORN = STAGE_W - 12;
/** Back off while one is coming off the ledge; leap when one is about to arrive. */
const leapThePumpkins = (h: Harness) => {
  h.wait(1.2);
  h.walkTo(93);
  for (let t = 0; t < 16 && !h.method; t += DT) {
    const ahead = h.world.all('pumpkins')[0]!.live.filter((p) => p.x > h.c.x);
    const dropping = ahead.some((p) => p.y < 240) && h.c.x > 200 && h.c.x < 370;
    if (h.c.onGround && ahead.some((p) => p.y > 240 && p.x - h.c.x < 115)) h.leap(1);
    else h.step({ right: !dropping, left: dropping && h.c.x > 215 });
  }
};

/** How each way is played, given birds with the right talents. */
const PLAY: Record<string, (h: Harness) => void> = {
  'hay/hop': (h) => { h.walkTo(335); },
  'hedge/leap': (h) => { h.walkTo(172); h.leap(1); h.leap(1); h.walkTo(CORN); },
  'hedge/climb': (h) => { h.walkTo(192, { hop: false }); h.hold({ up: true }, 3); h.walkTo(CORN); },
  'hedge/dig': (h) => { h.walkTo(122); h.dig(); h.walkTo(CORN); },
  'hedge/tiny': (h) => { h.walkTo(CORN); },
  'pond/swim': (h) => { h.walkTo(CORN); },
  'pond/pads': (h) => {
    for (const x of [88, 132, 202, 272]) { h.walkTo(x, { secs: 1 }); h.leap(1, 0.3); }
    h.walkTo(342); h.leap(1); h.walkTo(CORN);
  },
  'pumpkins/leap': leapThePumpkins,
  'pumpkins/smash': (h) => { h.walkTo(CORN); },
  'fox/dash': (h) => { h.walkTo(CORN); },
  'fox/dig': (h) => { h.walkTo(92); h.dig(); h.walkTo(CORN); },
  'roof/climb': (h) => { h.walkTo(396); h.hold({ up: true }, 4); h.walkTo(344); },
  'roof/leap': (h) => { h.walkTo(200); h.step({ jump: true, jumpPressed: true }); h.hold({ jump: true }, 1.2); h.walkTo(262); h.step({ jump: true, jumpPressed: true }); h.hold({ jump: true }, 1.2); h.walkTo(344); },
  'cow/shove': (h) => { h.walkTo(CORN, { hop: false }); },
  'cow/under': (h) => { h.walkTo(CORN, { hop: false }); },
  'seesaw/fling': (h) => { h.walkTo(292, { hop: false }); h.world.swap(); h.walkTo(108); h.leap(1); h.wait(1.6); h.walkTo(CORN); },
  'wall/pipe': (h) => { h.walkTo(CORN); },
  'wall/over': (h) => { h.walkTo(298, { hop: false }); h.hold({ up: true, right: true }, 3); h.walkTo(CORN); },
  'bridge/leap': (h) => { h.walkTo(142, { hop: false }); h.leap(1); h.walkTo(CORN); },
  'bridge/ford': (h) => { h.walkTo(384, { hop: false }); h.hold({ up: true, right: true }, 3); h.walkTo(CORN); },
  'boulder/smash': (h) => { h.walkTo(104, { hop: false }); h.hold({ up: true, right: true }, 3); h.walkTo(262, { hop: false }); h.wait(1.5); h.walkTo(CORN); },
  'boulder/dig': (h) => { h.walkTo(104, { hop: false }); h.hold({ up: true }, 2.5); h.walkTo(154, { hop: false }); h.dig(); h.walkTo(CORN); },
  'mill/flood': (h) => {
    h.hold({ right: true }, 1.5);
    h.world.swap();
    h.walkTo(228, { hop: false }); h.wait(3);
    h.walkTo(330, { secs: 3, hop: false }); h.walkTo(228, { secs: 3, hop: false }); h.wait(3); h.walkTo(CORN);
  },
};

describe('every way the pen offers works out on the stage', () => {
  for (const o of OBSTACLES) for (const way of o.ways) {
    const key = `${o.id}/${way.method}`;
    it(`${key}: ${way.team.map((t) => t.join('+') || 'anyone').join(' and ')}`, () => {
      const h = new Harness(o.id, ...way.team);
      expect(PLAY[key], `${key} has no strategy`).toBeDefined();
      PLAY[key]!(h);
      expect(h.method).toBe(way.method);
      expect(h.oops).toBe(false);
    });
  }
});

describe('the wrong bird gets nowhere', () => {
  // Every bird with one or two talents that is not enough, tried with every strategy that stage has.
  const pairs = TALENTS.flatMap((a, i) => TALENTS.slice(i + 1).map((b) => [a, b])).filter(([a, b]) => !(a === 'tiny' && b === 'strong'));
  const all: Talent[][] = [[], ...TALENTS.map((t) => [t]), ...pairs];
  for (const o of OBSTACLES.filter((x) => x.id !== 'hay' && crewOf(x) === 1)) {
    const enough = (t: Talent[]) => o.ways.some((w) => w.team[0]!.every((x) => t.includes(x)));
    it(o.id, () => {
      for (const talents of all.filter((t) => !enough(t))) for (const way of o.ways) {
        const h = new Harness(o.id, talents);
        PLAY[`${o.id}/${way.method}`]!(h);
        for (let i = 0; i < 4; i++) { h.leap(1); h.walkTo(CORN, { secs: 2, up: true }); }
        expect(h.method, `${talents.join('+') || 'ordinary'} by ${way.method}`).toBeNull();
      }
    });
  }
  it('the seesaw throws nobody but a tiny bird over the roof', () => {
    const h = new Harness('seesaw', [], ['strong']);
    PLAY['seesaw/fling']!(h);
    expect(h.method).toBeNull();
  });
  it('an ordinary bird turns the wheel and lifts nothing', () => {
    const h = new Harness('mill', [], ['swim']);
    PLAY['mill/flood']!(h);
    expect(h.method).toBeNull();
    expect(h.world.all('water')[0]!.h).toBeCloseTo(46);
  });
});

describe('mishaps', () => {
  it('the fox catches anyone slower than Fast, puts them back, and lies down again', () => {
    const h = new Harness('fox', []);
    h.walkTo(CORN, { secs: 3 });
    expect(h.events).toContainEqual({ type: 'oops', how: 'caught' });
    h.wait(3);
    expect(h.c.x).toBeLessThan(140);
    expect(h.world.all('fox')[0]!.state).toBe('doze');
  });
  it('a pumpkin bowls over anyone who is neither strong nor clear of it', () => {
    const h = new Harness('pumpkins', []);
    h.walkTo(200, { secs: 3 });
    expect(h.events).toContainEqual({ type: 'oops', how: 'bowled' });
    h.wait(1.5);
    expect(h.c.x).toBe(STAGES.pumpkins!.spawn[0]!.x);
  });
  it('boards that fell are back for the next try', () => {
    const h = new Harness('bridge', ['fast', 'leap']);
    h.walkTo(140, { hop: false });
    h.wait(2.5);
    expect(h.oops).toBe(true);
    expect(h.world.all('board').every((b) => b.trod === null)).toBe(true);
    PLAY['bridge/leap']!(h);
    expect(h.method).toBe('leap');
  });
  it('a swimmer who falls off the bridge on the near side can always get back up', () => {
    const h = new Harness('bridge', ['swim', 'fast', 'leap']);
    h.walkTo(230, { hop: false });
    h.walkTo(113, { hop: false });
    for (let i = 0; i < 5 && h.c.y > 171; i++) { h.step({ jump: true, jumpPressed: true }); h.hold({ jump: true }, 0.8); }
    expect(h.c.y).toBeLessThanOrEqual(171);
  });
  it('the seesaw can be tried again if nobody was on the low end', () => {
    const h = new Harness('seesaw', ['tiny'], ['strong']);
    h.world.swap();
    h.walkTo(100); h.leap(1); h.wait(0.5); h.walkTo(60, { hop: false });
    expect(h.world.all('seesaw')[0]!.tilt).toBe(1);
    h.world.swap();
    PLAY['seesaw/fling']!(h);
    expect(h.method).toBe('fling');
  });
  it('the water goes back down if the wheel is let go', () => {
    const h = new Harness('mill', ['fast'], ['swim']);
    h.hold({ right: true }, 4);
    const full = h.world.all('water')[0]!.h;
    expect(full).toBeGreaterThan(100);
    h.leap(-1);
    h.wait(1);
    expect(h.world.all('water')[0]!.h).toBeLessThan(full);
  });
});

describe('a stage is one screen', () => {
  it('there is one for every obstacle, with a start for every bird and one ear of corn, all in view', () => {
    expect(Object.keys(STAGES)).toEqual(OBSTACLES.map((o) => o.id));
    for (const o of OBSTACLES) {
      const s = STAGES[o.id]!;
      expect(s.spawn, o.id).toHaveLength(crewOf(o));
      const corn = s.entities.filter((e) => e.kind === 'cob');
      expect(corn, o.id).toHaveLength(1);
      for (const p of [...s.spawn, ...s.signs, ...(corn as { x: number; y: number }[])]) {
        expect(p.x > 10 && p.x < STAGE_W - 10 && p.y > 30 && p.y < STAGE_H - 8, `${o.id} ${JSON.stringify(p)}`).toBe(true);
      }
    }
  });
  it('is signed with exactly the talents that count there', () => {
    for (const o of OBSTACLES) expect(STAGES[o.id]!.signs.map((s) => s.talent).sort(), o.id).toEqual([...wanted(o)].sort());
  });
  it('one talent, one material: every sign stands by the thing that talent works on', () => {
    const MADE_OF: Record<Talent, string[]> = { climb: ['ivy'], dig: ['soil'], tiny: ['hole', 'pad', 'load', 'seesaw'], strong: ['load', 'pumpkins', 'seesaw'], swim: ['water'], fast: ['fox', 'board', 'wheel'], leap: [] };
    for (const o of OBSTACLES) for (const t of wanted(o)) {
      if (t !== 'leap') expect(STAGES[o.id]!.entities.some((e) => MADE_OF[t].includes(e.kind)), `${o.id} ${t}`).toBe(true);
    }
  });
});

describe('controls feel', () => {
  const press = { ...NO_INPUT, jump: true, jumpPressed: true };
  const falling = (framesLeft: number) => {
    const w = new World(STAGES.fox!, [bird()]);
    for (let i = 0; i < 10; i++) w.step(NO_INPUT, DT);
    w.step(press, DT);
    for (let t = 0; t < 0.3; t += DT) w.step({ ...NO_INPUT, jump: true }, DT);
    while (!(w.bird.vy > 0 && 270 - w.bird.y < w.bird.vy * DT * framesLeft)) w.step(NO_INPUT, DT);
    const seen = w.step(press, DT);
    for (let t = 0; t < 0.5; t += DT) seen.push(...w.step({ ...NO_INPUT, jump: true }, DT));
    return seen.filter((e) => e.type === 'sfx' && e.name === 'jump').length;
  };
  it('a jump pressed just before landing still fires on touchdown', () => expect(falling(4)).toBe(1));
  it('a press long before landing is forgotten', () => expect(falling(18)).toBe(0));
  it('the stick knows when up means climb and down means dig', () => {
    const at = (x: number, ...t: Talent[]) => { const h = new Harness('hedge', t); h.walkTo(x, { hop: false }); h.wait(0.1); return h.world.stickHints(); };
    expect(at(192, 'climb').up).toBe(true);
    expect(at(192).up).toBe(false);
    expect(at(122, 'dig').down).toBe(true);
    expect(at(122).down).toBe(false);
  });
  it('a leaper jumps higher', () => expect(jumpHeightFor(bird('leap'))).toBeGreaterThan(jumpHeightFor(bird()) * 2));
});
