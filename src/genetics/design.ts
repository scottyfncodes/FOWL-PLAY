import { abilitiesOf, type Abilities } from './abilities';
import { wildGenotype, type Genotype } from './loci';
import { computePhenotype } from './phenotype';

/**
 * Design a real genotype for a set of needs, then check what it actually
 * does. The checks run on the genotype's own phenotype and abilities, so
 * every epistasis rule applies: a heavy glider or a tiny strongman simply
 * cannot be designed. Used to prove problems and jobs are solvable by a
 * chicken somebody could breed.
 */

export interface GeneDesign {
  /** Copies of the large-size allele across the three size loci, 0..6. */
  size: number;
  brawn: 0 | 1 | 2;
  springy: boolean;
  longLegs: boolean;
  quick: boolean;
  wing: boolean;
  web: boolean;
  grip: boolean;
  dig: boolean;
  beak: 0 | 1 | 2;
  crow: 0 | 1 | 2;
  sneaky: boolean;
  brave: boolean;
  noisy?: boolean;
}

export function genotypeFor(d: GeneDesign): Genotype {
  const g = wildGenotype();
  const size: [string, string][] = [['s', 's'], ['s', 's'], ['s', 's']];
  for (let i = 0; i < d.size; i++) size[Math.floor(i / 2)]![i % 2] = 'L';
  g.size1 = size[0]!;
  g.size2 = size[1]!;
  g.size3 = size[2]!;
  g.brawn = d.brawn === 2 ? ['Bw', 'Bw'] : d.brawn === 1 ? ['Bw', 'bw+'] : ['bw+', 'bw+'];
  if (d.springy) g.spring = ['Jp', 'Jp'];
  if (d.longLegs) g.legLen = ['lg', 'lg'];
  if (d.quick) g.speed = ['qk', 'qk'];
  if (d.wing) g.wing = ['Wg', 'Wg'];
  if (d.web) g.web = ['wb', 'wb'];
  if (d.grip) g.grip = ['gr', 'gr'];
  if (d.dig) g.dig = ['dg', 'dg'];
  g.beak = d.beak === 2 ? ['Bk', 'Bk'] : d.beak === 1 ? ['Bk', 'bk+'] : ['bk+', 'bk+'];
  g.crow = d.crow === 2 ? ['Cw', 'Cw'] : d.crow === 1 ? ['Cw', 'cw+'] : ['cw+', 'cw+'];
  if (d.sneaky) g.habit = ['sneaky', 'sneaky'];
  else if (d.noisy) g.habit = ['noisy', 'noisy'];
  if (d.brave) g.nerve = ['brave', 'brave'];
  return g;
}

export function abilitiesForDesign(d: GeneDesign): Abilities {
  return abilitiesOf(computePhenotype(genotypeFor(d), 'design'));
}

/** Which simple genes a need word asks for. */
function genesFor(need: string): Partial<GeneDesign> {
  const [key, n] = need.split('>=') as [string, string | undefined];
  const level = Number(n ?? 1);
  switch (key) {
    case 'glide': return { wing: true };
    case 'swim': return { web: true };
    case 'climb': return { grip: true };
    case 'dig': return { dig: true };
    case 'sneaky': return { sneaky: true };
    case 'brave': return { brave: true };
    case 'beak': return { beak: level >= 2 ? 2 : 1 };
    case 'crow': return level >= 3 ? { crow: 2, noisy: true } : { crow: level >= 2 ? 2 : 1 };
    case 'wade':
    case 'longLegs': return { longLegs: true };
    default: return {};
  }
}

const cache = new Map<string, { design: GeneDesign; abilities: Abilities } | null>();

/**
 * The plainest real chicken that meets every need, or null if genetics rules
 * it out. Needs are ability words: 'swim', 'tiny', 'heavy', 'jump>=4',
 * 'strength>=3', 'speed>=5', 'beak>=2', and so on.
 */
export function designFor(needs: readonly string[]): { design: GeneDesign; abilities: Abilities } | null {
  const key = [...needs].sort().join('&');
  if (cache.has(key)) return cache.get(key)!;
  let base: GeneDesign = { size: 3, brawn: 0, springy: false, longLegs: false, quick: false, wing: false, web: false, grip: false, dig: false, beak: 0, crow: 0, sneaky: false, brave: false };
  for (const n of needs) base = { ...base, ...genesFor(n) };
  const ok = (a: Abilities) => needs.every((n) => meets(a, n));
  let found: { design: GeneDesign; abilities: Abilities } | null = null;
  // Plainest first: ordinary size, then the fewest extra genes.
  const sizes = [3, 2, 4, 1, 5, 0, 6];
  outer: for (const extras of [0, 1, 2, 3, 4]) {
    for (const size of sizes) {
      for (const brawn of [0, 1, 2] as const) {
        for (const springy of [false, true]) {
          for (const longLegs of [base.longLegs, true]) {
            for (const quick of [false, true]) {
              const used = (brawn > 0 ? 1 : 0) + (springy ? 1 : 0) + (longLegs && !base.longLegs ? 1 : 0) + (quick ? 1 : 0);
              if (used !== extras) continue;
              const design = { ...base, size, brawn, springy, longLegs, quick };
              const abilities = abilitiesForDesign(design);
              if (ok(abilities)) {
                found = { design, abilities };
                break outer;
              }
            }
          }
        }
      }
    }
  }
  cache.set(key, found);
  return found;
}

/** Does a chicken meet one need word? */
export function meets(a: Abilities, need: string): boolean {
  if (need === 'heavy') return a.weight >= 5;
  if (need.includes('&')) return need.split('&').every((n) => meets(a, n));
  const m = /^(\w+)>=(\d+)$/.exec(need);
  const rec = a as unknown as Record<string, number | boolean>;
  if (m) return Number(rec[m[1]!] ?? 0) >= Number(m[2]);
  return !!rec[need];
}

const NEED_WORDS: Record<string, string> = {
  tiny: 'Tiny', heavy: 'Heavy', swim: 'Swim', glide: 'Glide', climb: 'Climb', dig: 'Dig', wade: 'Long legs', longLegs: 'Long legs', sneaky: 'Sneaky',
  jump: 'Jump', strength: 'Strong', speed: 'Fast', beak: 'Beak', brave: 'Brave', aggressive: 'Fierce', curious: 'Curious', crow: 'Crow',
};

/** How a need reads on a card: the same word, and the same number, as the badge on a chicken that meets it. */
export function needLabel(need: string): string {
  // The only weight a way asks for by number is "enough to press a plate": anything but a tiny chicken.
  if (need === 'weight>=1') return 'Not tiny';
  const m = /^(\w+)>=(\d+)$/.exec(need);
  if (m) return `${NEED_WORDS[m[1]!] ?? m[1]} ${m[2]}`;
  return NEED_WORDS[need] ?? need;
}

export const wayLabel = (way: string[]): string => way.map(needLabel).join(' + ');
