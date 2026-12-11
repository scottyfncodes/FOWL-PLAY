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
  for (const sol of def.solutions) {
    if (found.includes(sol.method) || !sol.roles) continue;
    for (const role of sol.roles) if (role.length && !combos.some((c) => c.join() === role.join())) combos.push(role);
  }
  return combos.length ? { name: def.name, combos } : null;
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
  const rng = createRng(`help:${a.id}:${b.id}:${combo.join('&')}`);
  const rate = mutationRate(a, b);
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const { genotype } = inheritGenotype(a.genotype, b.genotype, rng, rate);
    const ab: Abilities = abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff)));
    if (combo.every((n) => meets(ab, n))) hits++;
  }
  return hits / samples;
}

export interface PairAdvice {
  a: Chicken;
  b: Chicken;
  combo: string[];
  odds: number;
}

const adviceCache = new Map<string, PairAdvice | null>();

/**
 * The coop pair with the best odds of a chick for any of the goal's combos.
 * Pairs are screened with a quick sample, then the best few are measured properly.
 */
export function bestPair(s: GameState, goal: Goal): PairAdvice | null {
  const coop = coopChickens(s);
  const key = `${goal.combos.map((c) => c.join('&')).join('|')}:${coop.map((c) => c.id).join(',')}`;
  if (adviceCache.has(key)) return adviceCache.get(key)!;
  let shortlist: PairAdvice[] = [];
  for (const combo of goal.combos.slice(0, 4)) {
    const pool = coop.filter((c) => relevant(c.genotype, combo)).slice(0, 12);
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
