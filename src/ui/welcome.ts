import { h } from './dom';
import { chickenArt, traitChip, notableTraits } from './components';
import { viewOf } from '../chickens/chicken';
import { BREED_BY_ID } from '../data/breeds';
import { chickenById, pickSecondChicken } from '../state/game';
import type { Ctx } from './ctx';
import { sfx } from '../audio/sfx';
import { nameEditor } from './nameEditor';

/** First-run flow: meet your chicken, choose a second one, land in the breeding pen. */
export function renderWelcome(ctx: Ctx): HTMLElement {
  const root = h('div', { class: 'welcome-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Welcome to Fowl Play' });
  const starter = chickenById(ctx.state, ctx.state.starterId);
  if (!starter) {
    ctx.store.commit((s) => { s.onboarding = 'done'; });
    return root;
  }
  const view = viewOf(starter);
  const breed = BREED_BY_ID[Object.keys(starter.ancestry)[0] ?? ''];

  const page1 = () => {
    const name = chickenById(ctx.state, starter.id)?.name ?? starter.name;
    return h(
      'div',
      { class: 'welcome' },
      h('h1', null, 'Fowl Play'),
      h('p', { class: 'tag-line' }, 'Every problem has a chicken. Breed it. Become it.'),
      chickenArt(view, 'hero-art'),
      h('div', { class: 'meet' }, h('span', null, 'This is'), nameEditor(ctx, starter.id, { tag: 'h2', onRenamed: () => root.replaceChildren(page1()) })),
      h('p', { class: 'lede' }, `${/^[AEIOU]/.test(breed?.name ?? '') ? 'An' : 'A'} ${breed?.name ?? 'chicken'}. ${breed?.description ?? ''}`),
      h('div', { class: 'chips' }, notableTraits(view, 4).map((t) => traitChip(t))),
      h('p', { class: 'lede' }, `The farm has problems only a chicken can solve. ${name} will need help: a second chicken, ideally a very different one, and eventually the chicks you breed from them.`),
      h('button', { class: 'btn primary big', onclick: () => { sfx.select(); root.replaceChildren(page2); } }, 'Pick a second chicken'),
    );
  };

  const page2 = h(
    'div',
    { class: 'welcome' },
    h('h1', null, 'Choose a friend'),
    h('p', { class: 'tag-line' }, 'One is free. The others will wait for you in the Hatchery.'),
    h(
      'div',
      { class: 'pick-grid' },
      ctx.state.hatchery.offers.map((offer) => {
        const v = viewOf(offer.chicken);
        const b = BREED_BY_ID[offer.breedId];
        return h(
          'button',
          { class: 'pick', type: 'button', onclick: () => choose(offer.id) },
          chickenArt(v),
          h('div', { class: 'n' }, offer.chicken.name),
          h('div', { class: 'b' }, b?.name ?? ''),
          h('div', { class: 'chips' }, notableTraits(v, 3).map((t) => traitChip(t))),
          h('span', { class: 'btn primary sm' }, 'Choose'),
        );
      }),
    ),
    h('p', { class: 'small muted' }, 'Tip: what a chicken can do out on the farm comes from its body. Small ones fit through things; big ones shove things. Their chicks inherit both, and sometimes things neither parent showed.'),
  );

  const choose = (offerId: string) => {
    sfx.hatch();
    // What the gift discovered goes in the Fowldex log, not over the farm: the player is about to head out.
    ctx.store.commit((s) => pickSecondChicken(s, offerId));
    const second = ctx.state.chickens.find((c) => c.origin === 'gift');
    ctx.ui.parentA = starter.id;
    ctx.ui.parentB = second?.id ?? null;
    root.remove();
    document.getElementById('app')?.removeAttribute('inert');
    ctx.navigate('farm');
  };

  root.appendChild(page1());
  return root;
}
