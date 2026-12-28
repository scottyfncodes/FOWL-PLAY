import type { Rng } from '../core/rng';
import { LOCI, type Genotype } from './loci';

/** Mendelian inheritance: one random allele from each parent per locus. */
export function inheritGenotype(a: Genotype, b: Genotype, rng: Rng): Genotype {
  const child = {} as Genotype;
  for (const { id } of LOCI) child[id] = [rng.pick(a[id]), rng.pick(b[id])];
  return child;
}
