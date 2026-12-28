import { makeId } from '../core/ids';
import type { Rng } from '../core/rng';
import { generateName } from '../chickens/naming';
import { BREEDS } from '../data/breeds';
import type { Abilities } from '../farm/sim';
import { inheritGenotype } from '../genetics/breeding';
import { genotypeFromSpec, type Genotype, type LocusId } from '../genetics/loci';
import { computePhenotype, type Phenotype } from '../genetics/phenotype';
import { clutchGenes, halves, hasTalent, type Genes } from './genes';

/** One chicken: seven talents that matter, and sixty loci of looks that do not. */
export interface Bird {
  id: string;
  name: string;
  /** Drives the small variations in how it is drawn. */
  seed: number;
  genes: Genes;
  /** Feathers, comb, colour: inherited like the real thing, never asked about. */
  looks: Genotype;
}

export function strayBird(genes: Genes, rng: Rng, taken: Set<string>): Bird {
  const breed = rng.pick(BREEDS);
  return { id: makeId('b'), name: named(rng, taken), seed: rng.int(0, 0x7fffffff), genes, looks: genotypeFromSpec(breed.genotype, (n) => rng.int(0, n - 1)) };
}

export function hatchClutch(a: Bird, b: Bird, rng: Rng, taken: Set<string>): Bird[] {
  return clutchGenes(a.genes, b.genes, rng).map((genes) => ({
    id: makeId('b'),
    name: named(rng, taken),
    seed: rng.int(0, 0x7fffffff),
    genes,
    looks: inheritGenotype(a.looks, b.looks, rng),
  }));
}

function named(rng: Rng, taken: Set<string>): string {
  const name = generateName(rng, taken);
  taken.add(name);
  return name;
}

/** The body the talents give it: small or large, long legs, webbed feet, digging claws, a fifth toe to grip with. */
function drawnGenotype(bird: Bird): Genotype {
  const g: Genotype = { ...bird.looks };
  const set = (locus: LocusId, on: string, off: string, n: number) => { g[locus] = [n > 0 ? on : off, n > 1 ? on : off]; };
  const large = 3 + halves(bird.genes, 'strong') - halves(bird.genes, 'tiny');
  const score = hasTalent(bird.genes, 'strong') ? 6 : hasTalent(bird.genes, 'tiny') ? 0 : large;
  set('size1', 'L', 's', score);
  set('size2', 'L', 's', score - 2);
  set('size3', 'L', 's', score - 4);
  set('legLen', 'lg', 'L+', halves(bird.genes, 'leap'));
  set('web', 'wb', 'wb+', halves(bird.genes, 'swim'));
  set('dig', 'dg', 'dg+', halves(bird.genes, 'dig'));
  set('polydactyl', 'Po', 'po+', hasTalent(bird.genes, 'climb') ? 2 : 0);
  return g;
}

const drawn = new WeakMap<Bird, Phenotype>();
export function phenotypeOf(bird: Bird): Phenotype {
  let p = drawn.get(bird);
  if (!p) drawn.set(bird, (p = computePhenotype(drawnGenotype(bird), bird.seed)));
  return p;
}

/** What the talents let it do out there. Everyone else is an ordinary, medium, game but limited chicken. */
export function abilitiesOf(genes: Genes): Abilities {
  const has = (t: Parameters<typeof hasTalent>[1]) => hasTalent(genes, t);
  return {
    weight: has('strong') ? 5 : has('tiny') ? 0 : 3,
    strength: has('strong') ? 4 : has('tiny') ? 0 : 1,
    speed: has('fast') ? 5 : 3,
    jump: has('leap') ? 5 : 2,
    swim: has('swim'),
    climb: has('climb'),
    dig: has('dig'),
  };
}
