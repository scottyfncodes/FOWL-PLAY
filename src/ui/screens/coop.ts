import { h } from '../dom';
import { chickenCard, toast } from '../components';
import { viewOf, type Chicken } from '../../chickens/chicken';
import { UPGRADES } from '../../data/economy';
import { buyUpgrade, coopCapacity, coopChickens, coopLoad, meadowChickens, upgradeCost, upgradeLevel } from '../../state/game';
import { sfx } from '../../audio/sfx';
import type { Ctx, Tab } from '../ctx';

const RARITY_RANK = { common: 0, uncommon: 1, rare: 2, exotic: 3, legendary: 4 };

export function renderCoop(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const coop = coopChickens(s);
  const meadow = meadowChickens(s);
  const sorted = [...coop].sort((a, b) => {
    if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
    switch (ctx.ui.coopSort) {
      case 'rarity':
        return RARITY_RANK[viewOf(b).rarity.tier] - RARITY_RANK[viewOf(a).rarity.tier] || viewOf(b).rarity.score - viewOf(a).rarity.score;
      case 'generation':
        return b.generation - a.generation || b.born - a.born;
      case 'name':
        return a.name.localeCompare(b.name);
      default:
        return b.born - a.born;
    }
  });

  const sortSelect = h(
    'select',
    { class: 'sort-select', 'aria-label': 'Sort chickens', onchange: (e: Event) => { ctx.ui.coopSort = (e.target as HTMLSelectElement).value as typeof ctx.ui.coopSort; ctx.rerender(); } },
    ...(['newest', 'rarity', 'generation', 'name'] as const).map((k) => h('option', { value: k, selected: ctx.ui.coopSort === k }, { newest: 'Newest first', rarity: 'Rarest first', generation: 'Deepest lineage', name: 'By name' }[k])),
  );

  const upgrades = UPGRADES.map((u) => {
    const cost = upgradeCost(s, u.id);
    const level = upgradeLevel(s, u.id);
    const maxed = cost === null;
    return h(
      'div',
      { class: 'upgrade' },
      h('div', null, h('div', { class: 't' }, u.name, level > 0 && u.costs.length > 1 ? h('span', { class: 'muted small' }, ` · level ${level}`) : level > 0 ? h('span', { class: 'muted small' }, ' · owned') : null), h('div', { class: 'd' }, u.description)),
      h('button', { class: 'btn sm buy', disabled: maxed || s.corn < cost, onclick: () => {
        const r = ctx.store.commit((st) => buyUpgrade(st, u.id));
        if (r.ok) { sfx.corn(); toast(`${u.name} purchased.`); } else { toast(r.reason); sfx.nope(); }
      } }, maxed ? 'Maxed' : `${cost} corn`),
    );
  });

  const highlight = ctx.ui.highlightId;
  ctx.ui.highlightId = null;

  const page = (to: Tab, title: string, text: string) =>
    h('button', { class: 'page-row', type: 'button', onclick: () => { sfx.tap(); ctx.navigate(to); } }, h('span', { class: 'grow' }, h('b', null, title), h('span', { class: 'd' }, text)), h('span', { class: 'go', 'aria-hidden': 'true' }, '→'));

  const onCard = (c: Chicken) => ctx.showChicken(c.id);

  const el = h(
    'div',
    null,
    h('div', { class: 'screen-title' }, h('h1', null, 'The Flock'), h('span', { class: 'meta' }, `${coopLoad(s)} / ${coopCapacity(s)} roosts`)),
    h('p', { class: 'lede' }, 'Green is what a chicken can do. Tap one to see what it carries, breed it or take it out.'),
    h('div', { class: 'filter-row' }, sortSelect, h('span', { class: 'small muted' }, `${coop.length} in the coop${meadow.length ? `, ${meadow.length} in the meadow` : ''}`)),
    h(
      'div',
      { class: 'grid' },
      sorted.map((c) => chickenCard(c, { onClick: onCard, isNew: c.id === highlight, maxTraits: 1 })),
    ),
    coop.length === 0 ? h('div', { class: 'empty' }, 'The coop is empty. The Hatchery is under Breed.') : null,
    meadow.length > 0
      ? h(
          'div',
          null,
          h('div', { class: 'section-h' }, `The Meadow (${meadow.length})`, h('button', { class: 'btn sm ghost', onclick: () => { ctx.ui.showMeadow = !ctx.ui.showMeadow; ctx.rerender(); } }, ctx.ui.showMeadow ? 'Hide' : 'Show')),
          ctx.ui.showMeadow ? h('div', { class: 'grid' }, meadow.map((c) => chickenCard(c, { onClick: onCard }))) : h('p', { class: 'small muted' }, 'Retired chickens live here. They still count for the Fowldex and family trees.'),
        )
      : null,
    h('div', { class: 'section-h' }, 'Around the coop'),
    page('fowldex', 'Fowldex', 'Every chicken, breed and trait you have seen.'),
    page('show', 'The Chicken Show', 'Enter a chicken, win ribbons and corn.'),
    ...upgrades,
  );
  if (highlight) {
    requestAnimationFrame(() => {
      const card = el.querySelector<HTMLElement>(`[data-chicken-id="${highlight}"]`);
      card?.classList.add('highlight');
      card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }
  return el;
}
