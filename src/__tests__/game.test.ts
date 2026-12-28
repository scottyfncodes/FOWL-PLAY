import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { abilitiesOf, phenotypeOf, strayBird, type Bird } from '../game/birds';
import { TALENTS, carrying, clutchGenes, forecast, geneOf, halves, hasTalent, type Genes, type Talent } from '../game/genes';
import { OBSTACLES, crewOf, usefulFor, wayFor } from '../game/obstacles';
import { PEN_SIZE, breed, canBreedPast, clear, currentObstacle, isWon, keep, letGo, newRun, rescue, type Run } from '../game/run';
import { choosePair, playRun, randomPair } from '../../tools/bot';

const whole = (...t: Talent[]) => carrying(...t, ...t);
const birdWith = (genes: Genes, seed = 1) => strayBird(genes, createRng(seed), new Set());

describe('two halves make a whole', () => {
  it('one half is carried, two is the talent', () => {
    expect(hasTalent(carrying('swim'), 'swim')).toBe(false);
    expect(halves(carrying('swim'), 'swim')).toBe(1);
    expect(hasTalent(whole('swim'), 'swim')).toBe(true);
  });
  it('tiny and strong are one gene, so nobody is both, and half of each is possible', () => {
    expect(geneOf('tiny')).toBe(geneOf('strong'));
    const mid = carrying('tiny', 'strong');
    expect([halves(mid, 'tiny'), halves(mid, 'strong')]).toEqual([1, 1]);
    expect(abilitiesOf(mid)).toEqual(abilitiesOf(carrying()));
  });
});

describe('a clutch is a Punnett square', () => {
  it('always deals the four squares once each, for every gene, whatever the seed', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const eggs = clutchGenes(carrying('swim', 'tiny'), carrying('swim', 'strong'), createRng(seed));
      expect(eggs).toHaveLength(4);
      expect(eggs.map((g) => halves(g, 'swim')).sort()).toEqual([0, 1, 1, 2]);
      expect(eggs.map((g) => halves(g, 'tiny')).sort()).toEqual([0, 0, 1, 1]);
      expect(eggs.filter((g) => halves(g, 'tiny') && halves(g, 'strong'))).toHaveLength(1);
    }
  });
  it('the forecast shown on the pair is exactly what hatches', () => {
    const parents = [carrying('swim'), whole('swim'), carrying(), carrying('tiny', 'strong'), whole('tiny'), carrying('leap', 'dig', 'strong')];
    for (const a of parents) for (const b of parents) for (const t of TALENTS) {
      const eggs = clutchGenes(a, b, createRng(7)).map((g) => halves(g, t)).sort((x, y) => y - x);
      expect(eggs).toEqual(forecast(a, b, t));
    }
  });
  it('a whole parent passes a half to every chick, two whole parents pass the talent to all of them', () => {
    expect(forecast(whole('dig'), carrying(), 'dig')).toEqual([1, 1, 1, 1]);
    expect(forecast(whole('dig'), whole('dig'), 'dig')).toEqual([2, 2, 2, 2]);
  });
});

describe('the drawing shows the talents', () => {
  it('size, long legs, webbed feet and the climbing toe all follow the genes, not the breed', () => {
    for (let seed = 1; seed < 40; seed++) {
      expect(phenotypeOf(birdWith(whole('tiny'), seed)).sizeScore).toBe(0);
      expect(phenotypeOf(birdWith(whole('strong'), seed)).sizeScore).toBe(6);
      expect(phenotypeOf(birdWith(carrying('tiny', 'strong'), seed)).sizeScore).toBe(3);
      expect(phenotypeOf(birdWith(whole('leap', 'swim', 'climb'), seed))).toMatchObject({ longLegs: true, webbed: true, toes: 5 });
      expect(phenotypeOf(birdWith(carrying('leap', 'swim'), seed))).toMatchObject({ longLegs: false, webbed: false, toes: 4 });
    }
  });
});

describe('who gets past what', () => {
  const by = (id: string) => OBSTACLES.find((o) => o.id === id)!;
  it('twelve obstacles, and only the first is open to anyone', () => {
    expect(OBSTACLES).toHaveLength(12);
    expect(OBSTACLES.filter((o) => usefulFor(o, birdWith(carrying()))).map((o) => o.id)).toEqual(['breakfast']);
  });
  it('a bird needs every talent a way lists, and half does not count', () => {
    expect(wayFor(by('culvert'), [birdWith(whole('tiny', 'swim'))])?.way.method).toBe('pipe');
    expect(wayFor(by('culvert'), [birdWith(carrying('tiny', 'tiny', 'swim'))])).toBeNull();
  });
  it('two-bird obstacles take the birds in either order and put them in their parts', () => {
    const strong = birdWith(whole('strong'), 1);
    const swimmer = birdWith(whole('swim'), 2);
    expect(crewOf(by('weir'))).toBe(2);
    expect(wayFor(by('weir'), [swimmer, strong])?.crew).toEqual([strong, swimmer]);
    expect(wayFor(by('weir'), [birdWith(whole('strong', 'swim'), 3)])).toBeNull();
  });
});

describe('a run', () => {
  it('starts with three birds and a first gate that is one clutch away', () => {
    for (let seed = 1; seed < 60; seed++) {
      const run = newRun(seed % 2 === 0, seed);
      expect(run.birds).toHaveLength(3);
      clear(run, 'breakfast', 'peck', [run.birds[0]!]);
      expect(run.strays).toBeNull();
      const [a, b] = run.birds;
      const gate = currentObstacle(run)!;
      expect(run.birds.some((x) => usefulFor(gate, x))).toBe(false);
      breed(run, a!, b!, seed);
      expect(run.nest!.some((x) => wayFor(gate, [x]))).toBe(true);
    }
  });
  it('counts clutches, keeps one chick, and will not breed over a waiting nest', () => {
    const run = newRun(true, 5);
    const [a, b] = run.birds;
    breed(run, a!, b!, 1);
    const first = run.nest!;
    breed(run, a!, b!, 2);
    expect(run.nest).toBe(first);
    expect(run.clutches).toBe(1);
    keep(run, first[2]!.id);
    expect(run.birds.map((x) => x.id)).toContain(first[2]!.id);
    expect(run.birds).toHaveLength(4);
    breed(run, a!, a!, 3);
    expect(run.clutches).toBe(1);
  });
  it('a full pen asks who leaves, and never holds more than it can', () => {
    const run = newRun(true, 5);
    while (run.birds.length < PEN_SIZE) { breed(run, run.birds[0]!, run.birds[1]!); keep(run, run.nest![0]!.id); }
    breed(run, run.birds[0]!, run.birds[1]!);
    const extra = run.nest![1]!;
    keep(run, extra.id);
    expect(run.birds).toHaveLength(PEN_SIZE);
    expect(run.guest).toBe(extra);
    const out = run.birds[4]!;
    letGo(run, out.id);
    expect(run.birds.map((b) => b.id)).toContain(extra.id);
    expect(run.birds.map((b) => b.id)).not.toContain(out.id);
    expect(run.birds).toHaveLength(PEN_SIZE);
  });
  it('either stray always leaves a way past the next obstacle', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = newRun(false, seed);
      for (const o of OBSTACLES) {
        clear(run, o.id, o.ways[0]!.method, [run.birds[0]!], seed);
        if (!run.strays) continue;
        expect(run.strays).toHaveLength(2);
        for (const s of run.strays) expect(canBreedPast(run, [...run.birds, s]), `${currentObstacle(run)!.id} seed ${seed}`).toBe(true);
        keep(run, null); // turn both away, the worst case
      }
      expect(isWon(run)).toBe(true);
    }
  });
  it('strays come back when the last half of something is gone', () => {
    const run: Run = { ...newRun(true, 3), cleared: OBSTACLES.slice(0, 2).map((o) => ({ id: o.id, method: 'x', birds: [] })) };
    run.birds = [birdWith(carrying('climb'), 1), birdWith(carrying('strong'), 2)];
    expect(canBreedPast(run)).toBe(false);
    expect(rescue(run, 4)).toBe(true);
    for (const s of run.strays!) expect(canBreedPast(run, [...run.birds, s])).toBe(true);
    expect(rescue(run, 4)).toBe(false);
  });
});

describe('the whole course can always be finished', () => {
  it('one lone half of each talent, in two poor birds, still breeds every part of every way', () => {
    // Cross the two, keep two chicks with a half of each, cross those.
    for (const o of OBSTACLES) for (const part of o.ways.flatMap((w) => w.team)) for (let seed = 1; seed <= 10; seed++) {
      const [t1, t2] = [part[0], part[1] ?? part[0]];
      if (!t1 || !t2) continue;
      const run: Run = { birds: [birdWith(carrying(t1), 1), birdWith(carrying(t2), 2)], clutches: 0, cleared: [], nest: null, strays: null, guest: null };
      const until = (a: () => [Bird, Bird], ok: (b: Bird) => boolean): Bird => {
        for (let i = 0; i < 200; i++) {
          breed(run, ...a(), seed * 1000 + i);
          const hit = run.nest!.find(ok);
          keep(run, hit?.id ?? null);
          if (hit) return hit;
        }
        throw new Error(`${o.id}: ${part.join('+')} never came`);
      };
      const old = () => [run.birds[0]!, run.birds[1]!] as [Bird, Bird];
      const both = (b: Bird) => halves(b.genes, t1) > 0 && halves(b.genes, t2) > 0;
      const one = until(old, both);
      const two = until(old, both);
      until(() => [one, two], (b) => part.every((t) => hasTalent(b.genes, t)));
      expect(run.birds.length).toBeLessThanOrEqual(PEN_SIZE);
    }
  });
  it('a sensible player gets to the mill every time, in a sitting', () => {
    const scores = Array.from({ length: 60 }, (_, i) => playRun(i + 1, choosePair).clutches);
    expect(Math.max(...scores)).toBeLessThan(100);
  });
  it('thinking about the pair beats pairing at random', () => {
    const median = (pick: typeof choosePair) => Array.from({ length: 41 }, (_, i) => playRun(i + 1, pick).clutches).sort((a, b) => a - b)[20]!;
    expect(median(choosePair)).toBeLessThan(median(randomPair) * 0.75);
  });
});
