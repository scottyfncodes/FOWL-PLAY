import { phenotypeOf, type Bird } from '../game/birds';
import { chickenSvg, eggSvg } from './chickenSvg';
import { h } from './dom';

/** Two bars, drawn like everything else: the one icon in the game. */
export const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M9 6.500v11M15 6.500v11"/></svg>';

/** An ear of corn: one for every stage. */
export const cobArt = '<svg viewBox="0 0 24 34" aria-hidden="true"><path class="ear" d="M12 1.500c5 3 6 13 3.500 21h-7C6 14.500 7 4.500 12 1.500z"/><path class="husk" d="M12 32.500C6.500 31 3 25 3 17c4 2 7.500 7 9 12 1.500-5 5-10 9-12 0 8-3.500 14-9 15.500z"/></svg>';

/** A bird's portrait. Decorative wherever it is used: the name is always beside it. */
export const birdArt = (b: Bird) => h('span', { class: 'art', 'aria-hidden': 'true', html: chickenSvg(phenotypeOf(b), b.seed, { uid: b.id, crop: true }) });

export function eggArt(b: Bird) {
  const p = phenotypeOf(b);
  return h('span', { class: 'art egg-art', 'aria-hidden': 'true', html: eggSvg(p.eggColor, p.eggSpeckled) });
}
