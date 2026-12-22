import { viewOf, type Chicken } from '../chickens/chicken';
import { createRng } from '../core/rng';
import { abilitiesOf, type Abilities } from '../genetics/abilities';
import { inheritGenotype, mutationRate } from '../genetics/breeding';
import { meets } from '../genetics/design';
import { copies, type Genotype, type LocusId } from '../genetics/loci';
import { computePhenotype } from '../genetics/phenotype';
import { MISSION_BY_ID, MISSIONS } from '../farm/missions';
import { needLabel } from '../farm/jobs';
import { coopChickens } from './game';
import type { GameState } from './types';

/**
 * Breeding-pen help: what the player is working towards (the pinned problem
 * or job, else the next open problem), which coop chickens are known to have
 * or carry the genes for it, and which pair has the best honest odds of a
 * chick that can do it. Odds come from the same inheritance rules as a real
 * egg, sampled with a fixed seed so they do not flicker.
 */

export interface Goal {
  /** "Culvert" or "Mill Lane Delivery". */
  name: string;
  /** Combos a single chicken would need, best first, e.g. [['tiny', 'swim'], ['climb', 'glide']]. */
  combos: string[][];
  /**
   * For a problem that takes two chickens: the roles every way through needs that nobody in the
   * coop can play yet. Unlike the other combos these are not alternatives.
   */
  required?: string[][];
}

/** One gene behind a need, for the "carries" marks. */
const GENES: Record<string, { locus: LocusId; allele: string; abilityId: string }[]> = {
  swim: [{ locus: 'web', allele: 'wb', abilityId: 'swim' }],
  climb: [{ locus: 'grip', allele: 'gr', abilityId: 'climb' }],
  dig: [{ locus: 'dig', allele: 'dg', abilityId: 'dig' }],
  wade: [{ locus: 'legLen', allele: 'lg', abilityId: 'longLegs' }],
  reach: [
    { locus: 'legLen', allele: 'lg', abilityId: 'longLegs' },
    { locus: 'spring', allele: 'Jp', abilityId: 'jumper' },
  ],
  jump: [{ locus: 'spring', allele: 'Jp', abilityId: 'jumper' }],
  sneaky: [{ locus: 'habit', allele: 'sneaky', abilityId: 'sneaky' }],
};

const needKey = (need: string) => need.replace(/>=.*$/, '');

/** The combos that would help with what the player is working on. Empty when there is nothing to aim at. */
export function currentGoal(s: GameState): Goal | null {
  const pin = s.pin;
  if (pin?.kind === 'job' && pin.needs?.length) return { name: pin.name, combos: pin.needs };
  const def = pin?.kind === 'mission' ? MISSION_BY_ID[pin.id] : MISSIONS.find((m) => s.farm.missions[m.id] && !s.farm.missions[m.id]!.solvedAt);
  if (!def) return null;
  const found = s.farm.missions[def.id]?.routes ?? [];
  const combos: string[][] = [];
  const coop = coopChickens(s).map((c) => abilitiesOf(viewOf(c).phenotype));
  const open = def.solutions.filter((sol) => !found.includes(sol.method) && sol.roles);
  for (const sol of open) {
    for (const role of sol.roles!) {
      if (!role.length || combos.some((c) => c.join() === role.join())) continue;
      // A way that takes two chickens wants every role filled: aim at the ones nobody in the coop can play yet.
      if (sol.roles!.length > 1 && coop.some((a) => role.every((n) => meets(a, n)))) continue;
      combos.push(role);
    }
  }
  if (!combos.length) return null;
  const team = open.filter((sol) => sol.roles!.length > 1);
  const required = team.length === open.length ? combos.filter((c) => team.every((sol) => sol.roles!.some((r) => r.join() === c.join()))) : [];
  return required.length ? { name: def.name, combos, required } : { name: def.name, combos };
}

export const comboLabel = (combo: string[]) => combo.map(needLabel).join(' + ');

/**
 * What a chicken is known to bring to a combo: abilities it shows, and hidden
 * genes it has been proven (or sold as) carrying. Never reveals an unproven gene.
 */
export function knownFor(c: Chicken, combo: string[]): { has: string[]; carries: string[] } {
  const a = abilitiesOf(viewOf(c).phenotype);
  const has = combo.filter((n) => meets(a, n));
  const carries: string[] = [];
  for (const n of combo) {
    if (has.includes(n)) continue;
    if ((GENES[needKey(n)] ?? []).some((g) => c.knownGenes.includes(g.abilityId))) carries.push(n);
  }
  return { has, carries };
}

/** Does this genotype have any copy of a gene behind the combo? Used only to prune the pair search. */
function relevant(g: Genotype, combo: string[]): boolean {
  return combo.some((n) => {
    const genes = GENES[needKey(n)];
    if (!genes) return true; // polygenic needs (size, speed, strength) could come from anyone
    return genes.some((x) => copies(g, x.locus, x.allele) > 0);
  });
}

/** The chance a chick of this pair can meet every need in the combo. */
export function comboOdds(a: Chicken, b: Chicken, combo: string[], samples = 240): number {
  // The same pair gets the same answer whichever way round it is asked.
  const [x, y] = a.id < b.id ? [a, b] : [b, a];
  const rng = createRng(`help:${x.id}:${y.id}:${combo.join('&')}`);
  const rate = mutationRate(a, b);
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const { genotype } = inheritGenotype(x.genotype, y.genotype, rng, rate);
    const ab: Abilities = abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff)));
    if (combo.every((n) => meets(ab, n))) hits++;
  }
  return hits / samples;
}

export interface PairAdvice {
  a: Chicken;
  b: Chicken;
  combo: string[];
  /** The chance one of their chicks can do it. For a step, roughly the chance for a chick of two of their chicks. */
  odds: number;
  /**
   * A first step: nobody can hatch the combo in one go, so this is the pair whose chicks would
   * hold the most of it between them, to be bred together afterwards.
   */
  step?: boolean;
}

/** Below these direct odds the pen looks for a first step instead of sending the player to a 1 in 50 pair. */
export const STEP_BELOW = 0.1;

const adviceCache = new Map<string, PairAdvice | null>();

/** The combo's odds from two genotypes, by the same rules as a real egg. */
function oddsOf(a: Genotype, b: Genotype, combo: string[], samples: number, seed: string, rate = 0): number {
  const rng = createRng(seed);
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const { genotype } = inheritGenotype(a, b, rng, rate);
    if (combo.every((n) => meets(abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff))), n))) hits++;
  }
  return hits / samples;
}

/**
 * How much of a combo a bird's own genes hold: the odds, need by need and for the lot, that a
 * chick of two like it would have it. Counts hidden genes the way real eggs do.
 */
function holding(g: Genotype, combo: string[], seed: string): number {
  let held = 2 * oddsOf(g, g, combo, 16, `${seed}:all`);
  for (const n of combo) held += oddsOf(g, g, [n], 16, `${seed}:${n}`);
  return held;
}

/** Does this bird have the need, or genes that could give it to a chick? */
const holds = (c: Chicken, need: string) =>
  // Size, speed and strength come from several genes: two birds with half each can make it, so no one bird decides.
  !GENES[needKey(need)] || oddsOf(c.genotype, c.genotype, [need], 24, `holds:${c.id}:${need}`) > 0;

/** The needs of a combo that nobody in the coop has or carries. */
function lacking(coop: Chicken[], combo: string[]): string[] {
  return combo.filter((n) => !coop.some((c) => holds(c, n)));
}

/**
 * What the coop is missing for the goal: the needs nobody has or carries, for the combo closest
 * to hand. Empty when some combo is all there and only wants breeding together.
 */
export function missingNeeds(s: GameState, goal: Goal): string[] {
  const coop = coopChickens(s);
  // A role every way needs comes first: no other breeding gets round it.
  for (const role of goal.required ?? []) {
    const lack = lacking(coop, role);
    if (lack.length) return lack;
  }
  let best: string[] | null = null;
  for (const combo of goal.combos.slice(0, 4)) {
    const lack = lacking(coop, combo);
    if (!best || lack.length < best.length) best = lack;
  }
  return best ?? [];
}

/**
 * What a Hatchery bird could bring to shorten a long road: the needs of the goal that no chicken
 * in the coop shows, the advised combo's first. A hidden carrier or two does not count: the player
 * cannot see them, and a line bred from one is the long road itself.
 */
export function worthBuying(s: GameState, goal: Goal, advised: string[]): string[] {
  const coop = coopChickens(s).map((c) => abilitiesOf(viewOf(c).phenotype));
  const out: string[] = [];
  for (const combo of [advised, ...goal.combos.slice(0, 4)]) {
    for (const n of combo) if (!out.includes(n) && !coop.some((a) => meets(a, n))) out.push(n);
  }
  return out.slice(0, 3);
}

/** A step this unlikely is a long road: worth saying so, and worth a look at the Hatchery. */
export const LONG_ROAD = 0.06;

/** The birds worth trying for a combo: those holding the most of it, newest first among equals. */
function candidates(coop: Chicken[], combo: string[], limit: number): Chicken[] {
  return coop
    .filter((c) => relevant(c.genotype, combo))
    .map((c) => ({ c, score: holding(c.genotype, combo, `hold:${c.id}:${combo.join('&')}`) }))
    .sort((x, y) => y.score - x.score || y.c.born - x.c.born)
    .slice(0, limit)
    .map((x) => x.c);
}

/**
 * The next step towards a combo nobody can hatch in one go: the pair whose chicks, bred with each
 * other, have the best chance of it. Two specialists make chicks that carry both halves; two
 * carriers make chicks that show it. When even that is out of reach, the pair whose grandchicks
 * would have the most of the separate needs, which gathers the genes into one line.
 */
function firstStep(coop: Chicken[], combo: string[]): PairAdvice | null {
  // No pair can gather what nobody carries: that is a trip to the Hatchery, not a breeding plan.
  if (lacking(coop, combo).length) return null;
  const pool = candidates(coop, combo, 8);
  // A lone carrier still starts a line: any mate will do, so offer it the newest of the rest.
  for (const c of [...coop].sort((x, y) => y.born - x.born)) {
    if (pool.length >= 4) break;
    if (!pool.includes(c)) pool.push(c);
  }
  let best: PairAdvice | null = null;
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i]!;
      const b = pool[j]!;
      const key = `${a.id}:${b.id}:${combo.join('&')}`;
      const rng = createRng(`step:${key}`);
      const kids: Genotype[] = [];
      for (let k = 0; k < 8; k++) kids.push(inheritGenotype(a.genotype, b.genotype, rng, 0).genotype);
      // Every pairing of eight sample chicks: a carrier is one chick in two, so fewer would often miss the pair that works.
      const pairs = (kids.length * (kids.length - 1)) / 2;
      let whole = 0;
      const part = combo.map(() => 0);
      for (let k = 0; k < kids.length; k++) {
        for (let m = k + 1; m < kids.length; m++) {
          const x = kids[k]!;
          const y = kids[m]!;
          whole += oddsOf(x, y, combo, 8, `step2:${key}:${k}:${m}`) / pairs;
          if (combo.length > 1) combo.forEach((n, i) => (part[i]! += oddsOf(x, y, [n], 4, `step2:${key}:${k}:${m}:${n}`) / pairs));
        }
      }
      // A step has to lead somewhere: if the grandchicks cannot show one of the needs at all, it is not one.
      if (whole === 0 && part.some((v) => v === 0)) continue;
      const odds = whole + (part.reduce((t, v) => t + v, 0) / combo.length) * 0.05;
      if (odds > 0 && (!best || odds > best.odds)) best = { a, b, combo, odds, step: true };
    }
  }
  return best;
}

/**
 * The coop pair with the best odds of a chick for any of the goal's combos.
 * Pairs are screened with a quick sample, then the best few are measured properly.
 * When no pair has a real chance, the answer is a first step instead (see PairAdvice.step).
 */
const adviceKey = (s: GameState, goal: Goal) => `${goal.combos.map((c) => c.join('&')).join('|')}:${coopChickens(s).map((c) => c.id).join(',')}`;

/** The advice if it has already been worked out for this coop and goal; undefined if not yet. */
export function knownPair(s: GameState, goal: Goal): PairAdvice | null | undefined {
  const key = adviceKey(s, goal);
  return adviceCache.has(key) ? adviceCache.get(key)! : undefined;
}

export function bestPair(s: GameState, goal: Goal): PairAdvice | null {
  const coop = coopChickens(s);
  const key = adviceKey(s, goal);
  if (adviceCache.has(key)) return adviceCache.get(key)!;
  const combos = goal.combos.slice(0, 4);
  let shortlist: PairAdvice[] = [];
  for (const combo of combos) {
    const pool = candidates(coop, combo, 12);
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const odds = comboOdds(pool[i]!, pool[j]!, combo, 24);
        if (odds > 0) shortlist.push({ a: pool[i]!, b: pool[j]!, combo, odds });
      }
    }
  }
  shortlist = shortlist.sort((x, y) => y.odds - x.odds).slice(0, 4);
  let best: PairAdvice | null = null;
  for (const p of shortlist) {
    const odds = comboOdds(p.a, p.b, p.combo, 400);
    if (odds > 0 && (!best || odds > best.odds)) best = { ...p, odds };
  }
  if (!best || best.odds < STEP_BELOW) {
    // A long shot is a poor plan: look for the pair whose chicks would be better parents instead.
    let step: PairAdvice | null = null;
    for (const combo of combos) {
      const st = firstStep(coop, combo);
      if (st && (!step || st.odds > step.odds)) step = st;
    }
    // Worth taking only when it leads somewhere better than the long shot it replaces.
    if (step && step.odds > (best?.odds ?? 0) * 1.5) best = step;
  }
  if (adviceCache.size > 40) adviceCache.clear();
  adviceCache.set(key, best);
  return best;
}

/** "about 1 in 4", honest and readable. */
export function oddsWords(p: number): string {
  if (p >= 0.95) return 'almost certain';
  if (p >= 0.6) return `${Math.round(p * 100)}%`;
  const n = Math.max(2, Math.round(1 / p));
  return `about 1 in ${n}`;
}
