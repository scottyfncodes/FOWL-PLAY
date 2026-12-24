import { h } from '../dom';
import { backLink, chickenArt, confirmModal, toast } from '../components';
import { viewOf } from '../../chickens/chicken';
import { BREED_BY_ID } from '../../data/breeds';
import { HATCHERY_FREE_REFRESH_EVERY, HATCHERY_REFRESH_COST } from '../../data/economy';
import { buyOffer, refreshHatchery, coopIsFull } from '../../state/game';
import { abilitiesOf } from '../../genetics/abilities';
import { abilityBadgeRow, carrierChips } from '../abilityBadges';
import type { Ctx } from '../ctx';
import { sfx } from '../../audio/sfx';

export function renderHatchery(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const discovered = new Set(Object.keys(s.discoveredBreeds));
  const untilFree = HATCHERY_FREE_REFRESH_EVERY - s.hatchery.hatchesSinceRefresh;

  const offers = s.hatchery.offers.map((offer) => {
    const v = viewOf(offer.chicken);
    const b = BREED_BY_ID[offer.breedId];
    const known = discovered.has(offer.breedId);
    const canAfford = s.corn >= offer.price;
    return h(
      'div',
      { class: 'chicken-card offer' },
      h('div', { class: 'corner' }, h('span', { class: 'tag gen' }, known ? 'Known breed' : 'New breed'), h('span', { class: 'tier' }, '★'.repeat(b?.tier ?? 1))),
      h('button', { type: 'button', class: 'btn ghost', style: { padding: 0, minHeight: 0, width: '100%' }, onclick: () => showOffer() }, chickenArt(v)),
      h('div', { class: 'name' }, offer.chicken.name),
      h('div', { class: 'sub' }, b?.name ?? 'Mystery'),
      abilityBadgeRow(abilitiesOf(v.phenotype), { max: 4 }),
      carrierChips(offer.chicken),
      h('div', { class: 'btn-row', style: { marginTop: '8px' } }, h('button', { class: `btn sm ${canAfford ? 'primary' : ''}`, disabled: !canAfford, onclick: () => adopt() }, `Buy · ${offer.price} corn`)),
    );
    function showOffer() {
      confirmModal(`${offer.chicken.name} the ${b?.name ?? ''}`, h('span', null, b?.description ?? '', h('br'), h('br'), h('b', null, 'Eggs: '), b?.eggs ?? '', h('br'), h('b', null, 'Origin: '), b?.origin ?? ''), `Buy for ${offer.price} corn`, adopt);
    }
    function adopt() {
      const r = ctx.store.commit((st) => buyOffer(st, offer.id));
      if (!r.ok) {
        toast(r.reason);
        sfx.nope();
        return;
      }
      sfx.hatch();
      toast(`${r.result.chicken.name} has joined the flock.`);
      ctx.announce(r.result.report, r.result.chicken);
    }
  });

  return h(
    'div',
    null,
    backLink(ctx, 'breed', 'Breed'),
    h('div', { class: 'screen-title' }, h('h1', null, 'The Hatchery')),
    h('p', { class: 'lede' }, 'Birds with genes your flock may not have. What one carries is no use to it, but pair it with another that has or carries the same and a chick can have it.'),
    coopIsFull(s) ? h('div', { class: 'banner' }, h('span', { class: 'grow' }, 'The coop is full. Retire a chicken to the meadow, or extend the coop.'), h('button', { class: 'btn sm', onclick: () => ctx.navigate('coop') }, 'To the flock')) : null,
    h('div', { class: 'grid' }, offers),
    h('div', { class: 'btn-row', style: { marginTop: '10px' } }, h('button', { class: 'btn', onclick: () => {
      const r = ctx.store.commit((st) => refreshHatchery(st, true));
      if (r.ok) { sfx.select(); } else { toast(r.reason); sfx.nope(); }
    } }, `Call for new arrivals · ${HATCHERY_REFRESH_COST} corn`)),
    h('p', { class: 'small muted', style: { textAlign: 'center', marginTop: '6px' } }, `Free new arrivals after ${untilFree} more hatch${untilFree === 1 ? '' : 'es'}.`),
  );
}
