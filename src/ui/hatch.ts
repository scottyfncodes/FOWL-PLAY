import { h, svgBox } from './dom';
import { chickenSvg, eggSvg } from './chickenSvg';
import { ancestryLabel, viewOf, type Chicken } from '../chickens/chicken';
import { chickenById, hatch, type DiscoveryReport } from '../state/game';
import type { Ctx } from './ctx';
import { sfx } from '../audio/sfx';
import { chickenArt, traitChip, notableTraits, clearToasts } from './components';
import { currentAim, promise } from '../state/breedHelp';
import { comboWords } from '../farm/missions';
import { askedFor, needMarks } from './needs';
import { TRAIT_BY_ID } from '../data/traits';
import { BREED_BY_ID } from '../data/breeds';
import { MILESTONE_BY_ID } from '../data/milestones';
import { RARITY_LABEL } from '../genetics/traits';
import { LOCUS_BY_ID } from '../genetics/loci';
import { ABILITY_BY_ID, abilitiesOf, abilityBadges } from '../genetics/abilities';
import { abilityBadgeRow, showAbilityInfo } from './abilityBadges';
import { nameEditor } from './nameEditor';

/**
 * The hatch: tap each egg and a chick comes out. A clutch is three; when the
 * last one is open they line up with what each can do towards what is being
 * bred for, and one is kept. Then the reveal card lists everything new.
 */
export function openHatchOverlay(ctx: Ctx, eggId: string) {
  const egg = ctx.state.eggs.find((e) => e.id === eggId);
  if (!egg) return;
  clearToasts();
  const aim = currentAim(ctx.state);
  const parentA = chickenById(ctx.state, egg.parents[0]);
  const shell = viewOf(parentA ?? egg.chicks[0]!).phenotype;
  const many = egg.chicks.length > 1;

  const root = h('div', { class: 'hatch-root', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Hatching' });
  const stage = h('div', { class: 'hatch-stage' });
  root.appendChild(stage);
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';

  const prompt = h('div', { class: 'prompt', 'aria-live': 'polite' }, many ? 'Tap an egg' : 'Tap the egg');
  let open = 0;
  let over = false;
  const eggs = egg.chicks.map((chick, i) => {
    const art = svgBox(eggSvg(shell.eggColor, shell.eggSpeckled, 'large', { uid: `hatch-egg-${i}` }), 'egg-big');
    const crack = h('div', { class: 'crack', html: crackSvg(3) });
    art.appendChild(crack);
    const place = h('button', { class: 'nest-egg', type: 'button', 'aria-label': `Hatch egg ${i + 1}` }, art);
    let begun = false;
    const crackIt = () => {
      if (begun || over) return;
      begun = true;
      crack.classList.add('show');
      art.classList.add('wobble-3');
      sfx.crack();
      setTimeout(() => {
        const view = viewOf(chick);
        place.replaceChildren(svgBox(chickenSvg(view.phenotype, chick.seed, { uid: `hatch-${chick.id}` }), 'chick-pop'));
        place.setAttribute('aria-label', chick.name);
        place.disabled = true;
        sfx.hatch();
        open++;
        const left = egg.chicks.length - open;
        prompt.textContent = left ? (left === 1 ? 'One more' : `${left} more`) : many ? 'Three chicks' : 'Hello';
        if (!left) finish();
      }, 480);
    };
    place.addEventListener('click', crackIt);
    // On a phone, take the tap at touchend and cancel it, so Safari never reads two quick ones as a zoom.
    place.addEventListener('touchend', (e) => {
      if (!e.cancelable) return;
      e.preventDefault();
      crackIt();
    }, { passive: false });
    return { place, crackIt, begun: () => begun };
  });
  stage.append(h('div', { class: 'parents' }, `${egg.parentNames[0]} × ${egg.parentNames[1]}`), h('div', { class: `clutch ${many ? '' : 'single'}` }, eggs.map((e) => e.place)), prompt);
  eggs[0]!.place.focus({ preventScroll: true });
  // Nobody gets stuck: an egg left alone hatches by itself.
  const auto = setInterval(() => {
    const next = eggs.find((e) => !e.begun());
    if (next && root.isConnected) next.crackIt();
    else clearInterval(auto);
  }, 2400);

  const finish = () => {
    clearInterval(auto);
    setTimeout(() => (many ? choose() : keep(0)), 750);
  };

  const choose = () => {
    if (over) return;
    // What the page was breeding for: the way these chicks are furthest along.
    const combo = aim ? [...aim.combos].sort((x, y) => Math.max(...egg.chicks.map((c) => promise(c, y))) - Math.max(...egg.chicks.map((c) => promise(c, x))))[0]! : [];
    const rated = egg.chicks.map((c, i) => ({ c, i, p: promise(c, combo) })).sort((x, y) => y.p - x.p);
    const lead = rated[0]!;
    const clear = lead.p > rated[1]!.p + 0.01;
    stage.replaceChildren(
      h(
        'div',
        { class: 'reveal choose' },
        h('div', { class: 'kicker' }, aim ? `bred for ${aim.name}: ${comboWords(combo)}` : 'three chicks'),
        h('h2', null, 'Keep one'),
        h(
          'ul',
          { class: 'chicks' },
          rated.map(({ c, i, p }) => {
            const best = i === lead.i && clear && p > 0;
            const verdict = !combo.length ? null : p >= 1 ? 'can do it' : best ? 'closest to it' : null;
            return h(
              'li',
              { class: best || p >= 1 ? 'best' : '' },
              chickenArt(viewOf(c)),
              h('div', { class: 'grow' }, h('b', { class: 'name' }, c.name), verdict ? h('span', { class: 'verdict' }, verdict) : null, combo.length ? needMarks(c, combo) : null, others(c, combo)),
              h('button', { class: `btn sm ${best || (p >= 1 && !clear) ? 'primary' : ''}`, 'aria-label': `Keep ${c.name}`, onclick: () => keep(i) }, 'Keep'),
            );
          }),
        ),
        h('p', { class: 'small muted' }, 'The other two go to a good home down the lane.'),
      ),
    );
    stage.querySelector<HTMLElement>('.btn.primary')?.focus({ preventScroll: true });
  };

  const keep = (i: number) => {
    if (over) return;
    over = true;
    const result = ctx.store.commit((s) => hatch(s, egg.id, i));
    if (!result) {
      closeOverlay();
      return;
    }
    const { chicken, report } = result;
    const view = viewOf(chicken);
    const isRare = view.rarity.tier === 'exotic' || view.rarity.tier === 'legendary';
    if (isRare || report.newTraits.some((t) => ['rare', 'exotic', 'legendary'].includes(TRAIT_BY_ID[t]?.rarity ?? 'common'))) sfx.rare();
    else sfx.select();
    stage.replaceChildren(svgBox(chickenSvg(view.phenotype, chicken.seed, { uid: `hatch-${chicken.id}` }), 'chick-pop'), revealCard(ctx, chicken, report, closeOverlay));
    root.scrollTop = 0;
  };

  const closeOverlay = () => {
    clearInterval(auto);
    root.remove();
    document.body.style.overflow = '';
    ctx.rerender();
  };
}

/** The talents a chick has besides the ones asked for. */
function others(c: Chicken, combo: string[]): HTMLElement | null {
  const rest = abilityBadges(abilitiesOf(viewOf(c).phenotype)).filter((b) => !b.def.flaw && !askedFor(combo, b.def));
  return rest.length ? h('div', { class: 'also-can' }, `also ${rest.slice(0, 4).map((b) => (b.level > 1 ? `${b.def.short} ${b.level}` : b.def.short)).join(', ')}`) : null;
}

function crackSvg(stage: number): string {
  const paths = [
    'M52 40 l6 10 l-5 8 l7 9',
    'M52 40 l6 10 l-5 8 l7 9 l-6 10 l8 8 M40 62 l10 4 l6 -6',
    'M52 40 l6 10 l-5 8 l7 9 l-6 10 l8 8 l-4 9 M40 62 l10 4 l6 -6 l8 6 M30 80 l14 2 l8 -8 l10 6 l10 -4',
  ];
  return `<svg viewBox="0 0 100 120" style="position:absolute;inset:0;width:100%;height:100%"><g transform="translate(50 60) scale(1.1) translate(-50 -60)"><path d="${paths[stage - 1]}" fill="none" stroke="#2b2118" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
}

const TRAIT_KICKERS = ['Nobody quite knows what happened here.', 'The genes have been busy.', 'Write this one down.', 'Well. That is new.', 'A first for your coop.'];

export function revealCard(ctx: Ctx, chicken: Chicken, report: DiscoveryReport, onDone: () => void): HTMLElement {
  const view = viewOf(chicken);
  const newSet = new Set(report.newTraits);
  const ordered = [...notableTraits(view, 6), ...view.traits.filter((t) => newSet.has(t))].filter((t, i, arr) => arr.indexOf(t) === i && !t.startsWith('per.'));
  const chips = ordered.map((t, i) => {
    const c = traitChip(t, { isNew: newSet.has(t) });
    c.style.animationDelay = `${0.15 + i * 0.08}s`;
    return c;
  });
  const discoveries: HTMLElement[] = [];
  let delay = 0.5;
  const addDisc = (cls: string, kicker: string, title: string, desc: string) => {
    const d = h('div', { class: `discovery ${cls}` }, h('div', { class: 'k' }, kicker), h('div', { class: 't' }, title), h('div', { class: 'd' }, desc));
    d.style.animationDelay = `${delay}s`;
    delay += 0.15;
    discoveries.push(d);
  };
  // Everyday finds go in one compact list; only the big moments get their own card.
  const commonNew: string[] = [];
  const quickFinds: HTMLElement[] = [];
  const addQuick = (title: string, desc: string) => quickFinds.push(h('li', null, h('b', null, title), ` ${desc}`));
  for (const t of report.newTraits) {
    const def = TRAIT_BY_ID[t];
    if (!def) continue;
    if (def.rarity === 'common') {
      commonNew.push(def.name);
      continue;
    }
    const rare = def.rarity === 'rare' || def.rarity === 'exotic';
    if (!rare && def.rarity !== 'legendary') {
      addQuick(`${def.name}.`, def.description);
      continue;
    }
    addDisc(def.rarity === 'legendary' ? 'legendary-d' : rare ? 'rare-d' : '', `New trait discovered · ${RARITY_LABEL[def.rarity]}`, def.name, rare || def.rarity === 'legendary' ? TRAIT_KICKERS[(t.length + chicken.seed) % TRAIT_KICKERS.length]! + ' ' + def.description : def.description);
  }
  for (const b of report.newBreeds) {
    const def = BREED_BY_ID[b.id];
    if (!def) continue;
    addQuick(`${def.name} breed.`, b.how === 'resemblance' ? `${chicken.name} looks enough like one that the Fowldex counts it.` : def.description);
  }
  for (const m of report.milestones) {
    const def = MILESTONE_BY_ID[m];
    if (def) addQuick(`Milestone: ${def.name}.`, def.description);
  }
  if (report.mutated) addDisc('rare-d', 'Mutation', 'Something changed on its own', `A spontaneous change at: ${chicken.mutations.map((m) => LOCUS_BY_ID[m]?.name.toLowerCase() ?? m).join(', ')}. This was not inherited from either parent.`);
  for (const id of report.newAbilities) {
    const def = ABILITY_BY_ID[id];
    if (def && !def.flaw) addDisc('rare-d', 'New ability in the flock', def.name, def.does);
  }

  // What happens next: go and use it, or go round again.
  const aim = currentAim(ctx.state);
  const send = aim?.mission && aim.party ? { party: aim.party, to: aim.mission } : null;
  const done = (then: () => void) => () => { sfx.select(); onDone(); then(); };

  const card = h(
    'div',
    { class: 'reveal' },
    h('div', { class: 'kicker' }, 'new in the flock'),
    nameEditor(ctx, chicken.id, { tag: 'h2', prompt: 'Name it' }),
    h('div', { class: 'sub' }, `${ancestryLabel(chicken)} · Generation ${chicken.generation} · `, h('span', { class: `rarity-text ${view.rarity.tier}` }, RARITY_LABEL[view.rarity.tier])),
    h('div', { class: 'sub personality' }, view.phenotype.personality.map((x) => x[0]!.toUpperCase() + x.slice(1)).join(' · ')),
    abilityBadgeRow(abilitiesOf(view.phenotype), { big: true, onClick: (def) => showAbilityInfo(def) }),
    h('div', { class: 'chips' }, chips),
    ...discoveries,
    quickFinds.length ? h('div', { class: 'quick-finds' }, h('div', { class: 'k' }, 'New in the Fowldex'), h('ul', null, quickFinds)) : null,
    commonNew.length ? h('p', { class: 'small muted', style: { marginTop: '10px' } }, `Also new: ${commonNew.join(', ')}.`) : null,
    report.corn > 0 ? h('p', { class: 'small', style: { marginTop: '10px', fontWeight: '700' } }, `+${report.corn} corn earned`) : null,
    h(
      'div',
      { class: 'actions' },
      send
        ? h('button', { class: 'btn primary big', onclick: done(() => ctx.playAs(send.party.map((c) => c.id), { kind: 'explore', to: send.to.id })) }, `Send ${send.party.map((c) => c.name).join(' and ')} to ${send.to.name}`)
        : h('button', { class: 'btn primary big', onclick: done(() => { ctx.ui.parentA = ctx.ui.parentB = null; ctx.navigate('breed'); }) }, 'Breed on'),
      h('button', { class: 'btn', onclick: done(() => { ctx.ui.highlightId = chicken.id; ctx.navigate('coop'); }) }, 'See the flock'),
    ),
  );
  return card;
}
