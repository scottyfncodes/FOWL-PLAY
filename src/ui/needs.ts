import { h, type Child } from './dom';
import { needLabel } from '../genetics/design';
import { standing } from '../state/breedHelp';
import type { SolutionDef } from '../farm/missions';
import type { AbilityDef } from '../genetics/abilities';
import type { Chicken } from '../chickens/chicken';

/** Is this ability one of the talents a combination asks for? */
export const askedFor = (combo: string[], def: AbilityDef) => combo.some((n) => needLabel(n).replace(/ \d+$/, '') === def.short);

/** One talent, as the moss tag it wears on a chicken. */
const tag = (need: string) => h('span', { class: 'ability' }, h('span', { class: 'n' }, needLabel(need)));

/** A combination as tags: "Climb + Glide". Nothing asked for reads "Anyone". */
export function comboTags(combo: string[]): Child {
  return combo.length ? combo.flatMap((n, i) => [i ? h('span', { class: 'or' }, '+') : null, tag(n)]) : h('span', { class: 'anyone' }, 'Anyone');
}

/** What one way past an obstacle takes, in tags. */
export function wayTags(sol: SolutionDef): HTMLElement {
  const joined = (parts: string[][], word: string) => parts.flatMap((p, i) => [i ? h('span', { class: 'or' }, word) : null, comboTags(p)]);
  if (sol.crew) return h('span', { class: 'needs' }, h('span', { class: 'anyone' }, sol.crew));
  return h('span', { class: 'needs' }, sol.roles ? joined(sol.roles, 'and') : joined(sol.ways ?? [[]], 'or'));
}

/** What a chicken brings to a combination: a tag for what it has, a stamp for what it carries, plain words for the rest. */
export function needMarks(c: Chicken, combo: string[]): HTMLElement {
  return h(
    'div',
    { class: 'need-marks' },
    combo.map((n) => {
      const st = standing(c, n);
      if (st === 'shows') return tag(n);
      if (st === 'carries') return h('span', { class: 'chip carrier' }, `carries ${needLabel(n)}`);
      return h('span', { class: 'lacks' }, st === 'part' ? `some of ${needLabel(n)}` : `no ${needLabel(n)}`);
    }),
  );
}
