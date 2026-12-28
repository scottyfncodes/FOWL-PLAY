import type { Rng } from '../core/rng';

/**
 * The whole rule of the game: a talent takes two halves.
 *
 * Every bird carries two alleles of each gene, one from each parent. Two alike
 * and the bird has the talent; one, and it carries half and can only pass it
 * on. Six genes, seven talents: Tiny and Strong are the two ends of the size
 * gene, so a bird can carry half of each but never be both.
 */
export const TALENTS = ['tiny', 'strong', 'leap', 'swim', 'climb', 'dig', 'fast'] as const;
export type Talent = (typeof TALENTS)[number];

export const GENE_IDS = ['size', 'leap', 'swim', 'climb', 'dig', 'fast'] as const;
export type GeneId = (typeof GENE_IDS)[number];

/** A talent's half, or nothing. */
export type Allele = Talent | '-';
export type Genes = Record<GeneId, [Allele, Allele]>;

export const TALENT_NAME: Record<Talent, string> = { tiny: 'Tiny', strong: 'Strong', leap: 'Leap', swim: 'Swim', climb: 'Climb', dig: 'Dig', fast: 'Fast' };

export const geneOf = (t: Talent): GeneId => (t === 'tiny' || t === 'strong' ? 'size' : t);
/** What a gene's alleles may be. */
export const allelesOf = (g: GeneId): Allele[] => (g === 'size' ? ['-', 'tiny', 'strong'] : ['-', g]);

/** How many halves of a talent a bird has: 0, 1 or 2. */
export function halves(genes: Genes, t: Talent): number {
  const [a, b] = genes[geneOf(t)];
  return (a === t ? 1 : 0) + (b === t ? 1 : 0);
}
export const hasTalent = (genes: Genes, t: Talent) => halves(genes, t) === 2;

/** Everything a bird has or carries, whole talents first. */
export function talentsOf(genes: Genes): { talent: Talent; whole: boolean }[] {
  return TALENTS.filter((t) => halves(genes, t) > 0)
    .map((talent) => ({ talent, whole: hasTalent(genes, talent) }))
    .sort((a, b) => Number(b.whole) - Number(a.whole));
}

/** A bird that carries half of each of these. */
export function carrying(...talents: Talent[]): Genes {
  const genes = Object.fromEntries(GENE_IDS.map((g) => [g, ['-', '-']])) as unknown as Genes;
  for (const t of talents) {
    const pair = genes[geneOf(t)];
    pair[pair[0] === '-' ? 0 : 1] = t;
  }
  return genes;
}

export const CLUTCH = 4;

/**
 * A clutch is a Punnett square: four eggs, one for each way a gene can come
 * down from two parents. So "one in four" is always exactly one of the four.
 * Each gene is dealt out separately, which leaves one thing to luck: whether
 * two talents land in the same egg.
 */
export function clutchGenes(a: Genes, b: Genes, rng: Rng): Genes[] {
  const eggs = Array.from({ length: CLUTCH }, () => ({}) as Genes);
  for (const g of GENE_IDS) {
    const squares: [Allele, Allele][] = a[g].flatMap((x) => b[g].map((y): [Allele, Allele] => [x, y]));
    rng.shuffle(squares).forEach((pair, i) => { eggs[i]![g] = pair; });
  }
  return eggs;
}

/** What a pair's four eggs hold for one talent, best first: halves per egg. */
export function forecast(a: Genes, b: Genes, t: Talent): number[] {
  const g = geneOf(t);
  return a[g].flatMap((x) => b[g].map((y) => (x === t ? 1 : 0) + (y === t ? 1 : 0))).sort((x, y) => y - x);
}

export function isGenes(v: unknown): v is Genes {
  if (!v || typeof v !== 'object') return false;
  return GENE_IDS.every((g) => {
    const pair = (v as Record<string, unknown>)[g];
    return Array.isArray(pair) && pair.length === 2 && pair.every((x) => allelesOf(g).includes(x as Allele));
  });
}
