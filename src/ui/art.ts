import { phenotypeOf, type Bird } from '../game/birds';
import { chickenSvg, eggSvg } from './chickenSvg';
import { h } from './dom';

/** Two bars, drawn like everything else: the one icon in the game. */
export const PAUSE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M9 6.500v11M15 6.500v11"/></svg>';

/** A bird's portrait. Decorative wherever it is used: the name is always beside it. */
export const birdArt = (b: Bird) => h('span', { class: 'art', 'aria-hidden': 'true', html: chickenSvg(phenotypeOf(b), b.seed, { uid: b.id, crop: true }) });

export function eggArt(b: Bird) {
  const p = phenotypeOf(b);
  return h('span', { class: 'art egg-art', 'aria-hidden': 'true', html: eggSvg(p.eggColor, p.eggSpeckled) });
}
