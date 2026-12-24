import { h, type Child } from '../dom';
import { chickenArt, chickenCard, eggArt, openModal, toast, traitChip } from '../components';
import { ancestryLabel, viewOf, type Chicken } from '../../chickens/chicken';
import { breed, breedCost, buyOffer, buyUpgrade, canBreed, chickenById, coopChickens, coopIsFull, discoveredTraitSet, sendToMeadow, upgradeCost } from '../../state/game';
import { bestMate, bestPair, birdFor, clutchOdds, currentAim, fromOutside, knownPair, oddsWords, pairOdds, promise, spareBird, standing, type Aim, type PairAdvice } from '../../state/breedHelp';
import { currentMission } from '../../state/farm';
import { comboWords } from '../../farm/missions';
import { needLabel } from '../../genetics/design';
import { ABILITY_BY_ID } from '../../genetics/abilities';
import { BREED_BY_ID } from '../../data/breeds';
import { CLUTCH_SIZE } from '../../data/economy';
import { setPin } from '../../state/jobs';
import { previewPairing } from '../../genetics/breeding';
import type { Ctx } from '../ctx';
import type { GameState } from '../../state/types';
import { sfx } from '../../audio/sfx';
import { showTraitInfo } from '../chickenDetail';
import { askedFor, comboTags, needMarks } from '../needs';

const percent = (p: number) => (p > 0 && p < 0.01 ? 'under 1%' : `${Math.round(p * 100)}%`);
const list = (words: string[], join = 'or') => (words.length > 1 ? `${words.slice(0, -1).join(', ')} ${join} ${words[words.length - 1]}` : words.join(''));

/** What the flock is short of, and the Hatchery bird that brings it. Worked out after the page is drawn, once per flock and aim. */
interface Outside {
  key: string;
  needs: string[];
  offerId: string | null;
}
let outside: Outside | null = null;

const outsideKey = (s: GameState, aim: Aim) => `${aim.combos.map((c) => c.join('&')).join('|')}:${coopChickens(s).map((c) => c.id).join(',')}:${s.hatchery.offers.map((o) => o.id).join(',')}`;

/**
 * Sampling a few thousand eggs takes a moment, so the page draws first and the
 * advice follows. The Hatchery may be given a bird in the same step: there is
 * always one for sale that brings what is missing.
 */
function think(ctx: Ctx, aim: Aim) {
  window.setTimeout(() => {
    const s = ctx.state;
    const advice = bestPair(s, aim);
    const needs = fromOutside(s, aim, advice);
    let offerId: string | null = null;
    if (needs.length) {
      const before = s.hatchery.offers;
      offerId = birdFor(s, needs)?.id ?? null;
      if (s.hatchery.offers !== before) ctx.store.persistNow();
    }
    outside = { key: outsideKey(s, aim), needs, offerId };
    if (ctx.ui.tab === 'breed') ctx.rerender();
  }, 30);
}

export function renderBreed(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const inCoop = (id: string | null) => {
    const c = chickenById(s, id);
    return c?.status === 'coop' ? c : null;
  };
  const aim = currentAim(s);
  const advice = aim ? knownPair(s, aim) : null;
  const ready = !aim || (advice !== undefined && outside?.key === outsideKey(s, aim));
  if (aim && !ready) think(ctx, aim);

  // The best pair is already in the pen. Choosing a parent takes over; the other is filled with its best partner.
  let a = inCoop(ctx.ui.parentA);
  let b = inCoop(ctx.ui.parentB);
  if (!a) ctx.ui.parentA = null;
  if (!b) ctx.ui.parentB = null;
  const chosen = !!(a || b);
  const combo = aim ? (advice?.combo ?? aim.combos[0]!) : [];
  if (!a && !b && advice) [a, b] = [advice.a, advice.b];
  else if (a && !b) b = bestMate(s, a, combo);
  else if (b && !a) a = bestMate(s, b, combo);
  else if (!a && !b && ready) {
    a = [...coopChickens(s)].sort((x, y) => promise(y, combo) - promise(x, combo))[0] ?? null;
    b = a && bestMate(s, a, combo);
  }
  const own = !!(a && b && advice && ![advice.a.id, advice.b.id].every((id) => id === a.id || id === b.id));

  const bird = aim && ready && outside?.offerId ? s.hatchery.offers.find((o) => o.id === outside!.offerId) ?? null : null;
  const lacking = aim && ready ? outside?.needs ?? [] : [];
  const cost = breedCost(s);
  const full = coopIsFull(s);
  const block = canBreed(s, a, b);

  const onBreed = () => {
    if (!a || !b) return;
    const egg = ctx.store.commit((st) => breed(st, a, b));
    if (!egg) {
      const why = canBreed(ctx.state, a, b);
      toast(why.ok ? 'Could not breed.' : why.reason);
      sfx.nope();
      return;
    }
    sfx.select();
    ctx.openHatch(egg.id);
  };

  const slot = (which: 'A' | 'B', c: Chicken | null) => {
    const pick = () => openPicker(ctx, which, combo, which === 'A' ? b : a, which === 'A' ? a : b);
    if (!c) return h('button', { class: 'parent-slot', type: 'button', onclick: pick }, h('div', { class: 'hint' }, ready ? 'Choose a parent' : 'Finding the best pair'));
    return h(
      'div',
      { class: 'parent-slot filled' },
      h('button', { type: 'button', class: 'pen-art', 'aria-label': `See ${c.name}`, onclick: () => ctx.showChicken(c.id) }, chickenArt(viewOf(c))),
      h('div', { class: 'name' }, c.name),
      aim ? needMarks(c, combo) : h('div', { class: 'sub' }, ancestryLabel(c)),
      h('button', { class: 'btn sm change', 'aria-label': `Change ${c.name}`, onclick: pick }, 'Change'),
    );
  };

  const odds = a && b && a.id !== b.id ? oddsOf(a, b, combo, !chosen || !own ? advice ?? null : null) : null;
  const roomTo = full ? makeRoom(ctx, aim?.combos ?? [], [a?.id, b?.id].filter((x): x is string => !!x)) : null;

  return h(
    'div',
    { class: 'breed-page' },
    h('div', { class: 'screen-title' }, h('h1', null, 'Breed'), h('span', { class: 'meta' }, cost ? `${cost} corn a clutch` : 'first clutch free')),
    s.eggs.length ? nest(ctx) : null,
    aim ? aimPanel(ctx, aim, combo) : h('p', { class: 'lede' }, 'Every obstacle is cleared, every way. Breed for the look of it.'),
    bird && lacking.length ? birdPanel(ctx, bird, lacking, !advice) : null,
    h(
      'div',
      { class: `pair ${bird && !advice ? 'second' : ''}` },
      h('div', { class: 'pair-h' }, h('span', { class: 'label' }, own ? 'your pair' : aim ? 'best pair you have' : 'the pair'), own ? h('button', { class: 'link', type: 'button', onclick: () => { ctx.ui.parentA = ctx.ui.parentB = null; sfx.tap(); ctx.rerender(); } }, 'Use the best pair') : null),
      h('div', { class: 'pen' }, slot('A', a), h('div', { class: 'times', 'aria-hidden': 'true' }, '×'), slot('B', b)),
      odds?.panel ?? null,
    ),
    roomTo,
    full
      ? null
      : h(
          'div',
          { class: 'breed-cta' },
          odds?.figure ? h('p', { class: 'cta-odds' }, h('b', null, odds.figure), h('span', null, odds.label)) : null,
          h('button', { class: `btn big ${bird && !advice ? '' : 'primary'}`, disabled: !block.ok, onclick: onBreed }, cost > 0 ? `Breed · ${cost} corn` : 'Breed'),
          !block.ok && a && b ? h('p', { class: 'why' }, block.reason, ' ', s.corn < cost ? h('button', { class: 'link', type: 'button', onclick: () => ctx.navigate('jobs') }, 'Earn some at odd jobs') : null) : null,
        ),
    a && b && a.id !== b.id ? looks(s, a, b) : null,
    h('button', { class: 'page-row', type: 'button', onclick: () => { sfx.tap(); ctx.navigate('hatchery'); } }, h('span', { class: 'grow' }, h('b', null, 'The Hatchery'), h('span', { class: 'd' }, 'Buy a bird with genes your flock does not have.')), h('span', { class: 'go', 'aria-hidden': 'true' }, '→')),
  );
}

/** What is being bred for: the obstacle, the kinds of chicken it has a use for, and what the chosen one would do. */
function aimPanel(ctx: Ctx, aim: Aim, combo: string[]): HTMLElement {
  const s = ctx.state;
  const now = currentMission(s);
  const other = s.pin && (aim.mission?.id !== now?.id);
  const target = aim.targets.find((t) => t.combo === combo || t.combo.join() === combo.join());
  const pick = (c: string[]) => {
    sfx.tap();
    ctx.ui.parentA = ctx.ui.parentB = null;
    ctx.ui.waysOpen = false;
    if (aim.mission) ctx.store.commit((st) => setPin(st, { kind: 'mission', id: aim.mission!.id, name: aim.name, needs: [c] }));
  };
  return h(
    'section',
    { class: 'aim', 'aria-label': 'What you are breeding for' },
    h('div', { class: 'label' }, 'breeding for'),
    h('div', { class: 'aim-top' }, h('h2', null, aim.name), other && now ? h('button', { class: 'link', type: 'button', onclick: () => { sfx.tap(); ctx.ui.parentA = ctx.ui.parentB = null; ctx.store.commit((st) => setPin(st, null)); } }, `Back to ${now.id === 'breakfast' ? 'the course' : now.name}`) : null),
    aim.party && !aim.mission
      ? h('div', { class: 'aim-ready' }, h('p', null, h('b', null, aim.party[0]!.name), ' can already run it.'), h('button', { class: 'btn sm primary', onclick: () => ctx.navigate('jobs') }, 'To odd jobs'))
      : aim.party && aim.mission
      ? h('div', { class: 'aim-ready' }, h('p', null, h('b', null, aim.party.map((c) => c.name).join(' and ')), ' can already do this.'), h('button', { class: 'btn sm primary', onclick: () => { sfx.select(); ctx.playAs(aim.party!.map((c) => c.id), { kind: 'explore', to: aim.mission!.id }); } }, 'Send'))
      : h('p', { class: 'small' }, aim.mission?.coop ? 'It takes two chickens. This is the one to breed next.' : aim.mission ? 'A chicken with this would do it.' : 'A chicken with this could run it.'),
    aim.mission && target && aim.targets.length > 1 && !ctx.ui.waysOpen
      ? h('div', { class: 'aim-one' }, h('span', { class: 'needs big' }, comboTags(target.combo)), h('button', { class: 'link', type: 'button', onclick: () => { sfx.tap(); ctx.ui.waysOpen = true; ctx.rerender(); } }, `${aim.targets.length - 1} other way${aim.targets.length > 2 ? 's' : ''}`))
      : aim.mission
      ? h(
          'div',
          { class: 'aim-ways', role: 'group', 'aria-label': 'Kinds of chicken' },
          aim.targets.map((t) => {
            const on = t === target;
            return h('button', { class: `way-pick ${on ? 'on' : ''}`, type: 'button', 'aria-pressed': on ? 'true' : 'false', onclick: () => pick(t.combo) }, comboWords(t.combo), t.ready ? h('span', { class: 'has' }, ` ${t.ready.name} ✓`) : null);
          }),
        )
      : h('div', { class: 'aim-ways' }, aim.combos.slice(0, 4).map((c, i) => [i ? h('span', { class: 'or' }, 'or') : null, h('span', { class: 'needs' }, comboTags(c))])),
    target?.how ? h('p', { class: 'aim-how' }, `${target.how}.`) : null,
  );
}

/** The chance, as one figure that stays beside the button, and a panel that says what it is a chance of. */
function oddsOf(a: Chicken, b: Chicken, combo: string[], advice: PairAdvice | null): { figure: string | null; label: string; panel: HTMLElement } {
  const o = pairOdds(a, b, combo);
  const also = o.also.filter((x) => !ABILITY_BY_ID[x.id]!.flaw && !askedFor(combo, ABILITY_BY_ID[x.id]!)).slice(0, 5);
  const want = comboWords(combo);
  let figure: string | null = null;
  let label = 'chance';
  let what: Child = null;
  if (combo.length) {
    if (advice?.step) {
      figure = percent(clutchOdds(advice.odds));
      label = 'a step closer';
      what = [h('b', null, 'A step on the way. '), `No pair can hatch ${want} in one go yet. ${advice.stall ? 'This is the chance of a chick that carries more of what it takes. It may not show it, but its own chicks can.' : 'This is the chance of a chick that gets you closer. Keep that one and breed on from it.'}`];
    } else if (o.can > 0) {
      figure = percent(clutchOdds(o.can));
      what = [h('b', null, `${figure} chance of a chick with ${want}. `), `That is ${oddsWords(o.can)} eggs, and a clutch is ${CLUTCH_SIZE}. Keep the best one.`];
    } else if (o.carries > 0.02) {
      figure = percent(clutchOdds(o.carries));
      label = 'to carry it';
      what = [h('b', null, `${figure} chance of a chick that carries ${want}. `), 'It could not use it, but its own chicks might.'];
    } else {
      const none = combo.filter((n) => standing(a, n) === 'none' && standing(b, n) === 'none');
      what = none.length ? `This pair has no ${list(none.map(needLabel))} to pass on.` : `This pair is a long way from ${want}.`;
    }
  }
  const panel = h(
    'div',
    { class: 'odds-panel' },
    what ? h('p', { class: 'odds-main' }, what) : null,
    also.length ? h('div', { class: 'odds-also' }, h('span', { class: 'label' }, combo.length ? 'chicks may also have' : 'chicks may have'), h('div', { class: 'chips' }, also.map((x) => h('span', { class: 'also' }, ABILITY_BY_ID[x.id]!.short, h('span', { class: 'odds' }, percent(x.chance)))))) : null,
  );
  return { figure, label, panel };
}

/** A bird for sale that brings what the flock is missing. */
function birdPanel(ctx: Ctx, offer: GameState['hatchery']['offers'][number], needs: string[], stuck: boolean): HTMLElement {
  const s = ctx.state;
  const c = offer.chicken;
  const brings = needs.filter((n) => standing(c, n) !== 'none');
  const poor = s.corn < offer.price;
  const buy = () => {
    const r = ctx.store.commit((st) => buyOffer(st, offer.id));
    if (!r.ok) {
      toast(r.reason);
      sfx.nope();
      return;
    }
    ctx.ui.parentA = ctx.ui.parentB = null;
    sfx.hatch();
    toast(`${c.name} has joined the flock.`);
    ctx.rerender();
  };
  return h(
    'section',
    { class: 'bird', 'aria-label': 'For sale at the Hatchery' },
    h('button', { class: 'pen-art', type: 'button', 'aria-label': `${c.name}, ${BREED_BY_ID[offer.breedId]?.name ?? ''}`, onclick: () => ctx.navigate('hatchery') }, chickenArt(viewOf(c))),
    h(
      'div',
      { class: 'grow' },
      h('p', null, stuck ? `This flock has no way to ${needs.length > 1 ? 'these' : 'this'} yet: ${list(needs.map(needLabel), 'and')}. ` : `It is a long road with this flock. `, h('b', null, `${c.name} the ${BREED_BY_ID[offer.breedId]?.name ?? 'chicken'}`), brings.length ? ` brings ${list(brings.map(needLabel), 'and')}.` : ' would help.'),
      h('div', { class: 'btn-row' }, h('button', { class: `btn sm ${poor || !stuck ? '' : 'primary'}`, disabled: poor || coopIsFull(s), onclick: buy }, `Buy ${c.name} · ${offer.price} corn`), poor ? h('button', { class: 'btn sm', onclick: () => ctx.navigate('jobs') }, `Earn ${offer.price - s.corn} more`) : null),
    ),
  );
}

/** The coop is full: say who could go, and do it in one tap. */
function makeRoom(ctx: Ctx, combos: string[][], keep: string[]): HTMLElement {
  const s = ctx.state;
  const spare = spareBird(s, combos, keep);
  const cost = upgradeCost(s, 'coop');
  return h(
    'div',
    { class: 'banner room' },
    h('span', { class: 'grow' }, `The coop is full${spare ? `. ${spare.name} ${combos.length && Math.max(...combos.map((k) => promise(spare, k))) > 0.5 ? 'is the easiest to spare' : 'brings least to this'}, and the meadow is nice.` : '.'}`),
    h(
      'div',
      { class: 'btn-row' },
      spare ? h('button', { class: 'btn sm primary', onclick: () => { ctx.store.commit((st) => sendToMeadow(st, spare.id)); sfx.select(); toast(`${spare.name} wandered off to the meadow.`); } }, `Retire ${spare.name}`) : null,
      cost !== null && s.corn >= cost ? h('button', { class: 'btn sm', onclick: () => { const r = ctx.store.commit((st) => buyUpgrade(st, 'coop')); if (r.ok) sfx.corn(); } }, `Extend the coop · ${cost} corn`) : null,
      spare ? null : h('button', { class: 'btn sm', onclick: () => ctx.navigate('coop') }, 'To the flock'),
    ),
  );
}

/** Eggs waiting: found on the course, or a clutch left for later. */
function nest(ctx: Ctx): HTMLElement {
  return h(
    'section',
    { class: 'nest', 'aria-label': 'Eggs to hatch' },
    ctx.state.eggs.map((egg) => {
      const parent = chickenById(ctx.state, egg.parents[0]);
      return h(
        'div',
        { class: 'egg-row', dataset: { eggId: egg.id } },
        eggArt(viewOf(parent ?? egg.chicks[0]!)),
        h('div', { class: 'grow' }, h('b', null, egg.chicks.length > 1 ? `${egg.parentNames[0]} × ${egg.parentNames[1]}` : 'One egg'), h('span', { class: 'd' }, egg.chicks.length > 1 ? `a clutch of ${egg.chicks.length}` : `${egg.parentNames[0]} × ${egg.parentNames[1]}`)),
        h('button', { class: 'btn primary sm', onclick: () => ctx.openHatch(egg.id) }, 'Hatch'),
      );
    }),
  );
}

/** Feathers, combs and colours: folded away, because no obstacle has ever cared. */
function looks(s: GameState, a: Chicken, b: Chicken): HTMLElement {
  const body = h('div', { class: 'looks-body' });
  const el = h('details', { class: 'looks' }, h('summary', null, 'What they might look like'), body);
  el.addEventListener('toggle', () => {
    if (!el.open || body.childElementCount) return;
    const seen = discoveredTraitSet(s);
    const p = previewPairing(a, b, seen);
    const row = (label: string, of: typeof p.certain, max: number) =>
      of.length
        ? h('div', { class: 'row' }, h('span', { class: 'label' }, label), h('div', { class: 'chips' }, of.slice(0, max).map((o) => (seen.has(o.traitId) ? traitChip(o.traitId, { showOdds: o.chance, onClick: () => showTraitInfo(o.traitId) }) : h('span', { class: 'chip unknown', title: 'A trait nobody in your flock has shown yet.' }, 'Never seen', h('span', { class: 'odds' }, percent(o.chance)))))))
        : null;
    for (const r of [row('certain', p.certain, 8), row('likely', p.likely, 8), row('possible', p.possible, 10)]) if (r) body.appendChild(r);
  });
  return el;
}

function openPicker(ctx: Ctx, which: 'A' | 'B', combo: string[], other: Chicken | null, current: Chicken | null) {
  // Whoever brings most to what is being bred comes first.
  const birds = coopChickens(ctx.state).filter((c) => c.id !== other?.id).sort((x, y) => promise(y, combo) - promise(x, combo) || y.born - x.born);
  openModal('Choose a parent', (close) =>
    h(
      'div',
      null,
      h('p', { class: 'lede' }, combo.length ? `To pair with ${other?.name ?? 'the other one'}. The most ${comboWords(combo)} comes first.` : `To pair with ${other?.name ?? 'the other one'}.`),
      birds.length === 0 ? h('div', { class: 'empty' }, 'No other chickens in the coop.') : null,
      h(
        'div',
        { class: 'grid' },
        birds.map((c) =>
          chickenCard(c, {
            extra: combo.length ? needMarks(c, combo) : undefined,
            maxTraits: 0,
            selected: current?.id === c.id,
            onClick: () => {
              ctx.ui.parentA = which === 'A' ? c.id : other?.id ?? null;
              ctx.ui.parentB = which === 'B' ? c.id : other?.id ?? null;
              sfx.select();
              close();
              ctx.rerender();
            },
          }),
        ),
      ),
    ),
    { wide: true },
  );
}

