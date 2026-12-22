import { h } from '../dom';
import { chickenArt, chickenCard, eggArt, openModal, toast, traitChip } from '../components';
import { ancestryLabel, viewOf, type Chicken } from '../../chickens/chicken';
import { breed, breedCost, canBreed, chickenById, coopChickens, discoveredTraitSet, incubatorCapacity } from '../../state/game';
import { bestPair, comboLabel, currentGoal, knownFor, knownPair, LONG_ROAD, missingNeeds, oddsWords, worthBuying, type Goal } from '../../state/breedHelp';
import { needLabel } from '../../farm/jobs';
import { setPin } from '../../state/jobs';
import { previewPairing, type BreedingPreview } from '../../genetics/breeding';
import type { Ctx } from '../ctx';
import { sfx } from '../../audio/sfx';
import { showTraitInfo } from '../chickenDetail';

const previewCache = new Map<string, BreedingPreview>();

/** What to look for at the Hatchery, in words: a gene by its badge, a level as "a faster bird". */
function lookFor(needs: string[]): string {
  const better: Record<string, string> = { speed: 'a faster bird', strength: 'a stronger bird', jump: 'a better jumper' };
  const words = needs.map((n) => (n.includes('>=') ? better[n.split('>=')[0]!] : undefined) ?? needLabel(n));
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words.join('');
}

export function renderBreed(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const a = chickenById(s, ctx.ui.parentA);
  const b = chickenById(s, ctx.ui.parentB);
  if (a && a.status !== 'coop') ctx.ui.parentA = null;
  if (b && b.status !== 'coop') ctx.ui.parentB = null;
  const A = a?.status === 'coop' ? a : null;
  const B = b?.status === 'coop' ? b : null;

  const slot = (which: 'A' | 'B', c: Chicken | null) => {
    const pick = () => openPicker(ctx, which);
    if (!c) {
      return h('button', { class: 'parent-slot', type: 'button', onclick: pick }, h('div', { class: 'plus' }, '+'), h('div', { class: 'hint' }, which === 'A' ? 'Choose parent one' : 'Choose parent two'));
    }
    const v = viewOf(c);
    return h(
      'div',
      { class: 'parent-slot filled' },
      h('button', { class: 'btn sm ghost swap', 'aria-label': 'Change parent', onclick: pick }, '↻'),
      h('button', { type: 'button', class: 'btn ghost', style: { padding: 0, minHeight: 0, width: '100%' }, onclick: () => ctx.showChicken(c.id) }, chickenArt(v)),
      h('div', { class: 'name' }, c.name),
      h('div', { class: 'sub' }, ancestryLabel(c)),
    );
  };

  const block = canBreed(s, A, B);
  let preview: HTMLElement | null = null;
  if (A && B && A.id !== B.id) {
    const key = `${A.id}:${B.id}`;
    let p = previewCache.get(key);
    if (!p) {
      p = previewPairing(A, B, discoveredTraitSet(s));
      previewCache.set(key, p);
    }
    // Unknown count depends on discoveries, so recompute cheaply from cached odds.
    const discovered = discoveredTraitSet(s);
    const unknown = [...p.certain, ...p.likely, ...p.possible].filter((o) => !discovered.has(o.traitId)).length;
    const chipsFor = (list: typeof p.certain, max: number) =>
      list.slice(0, max).map((o) => {
        const c = traitChip(o.traitId, { showOdds: discovered.has(o.traitId) ? o.chance : undefined, onClick: discovered.has(o.traitId) ? () => showTraitInfo(o.traitId) : undefined });
        if (!discovered.has(o.traitId)) {
          c.replaceChildren('Never seen', h('span', { class: 'odds' }, `${Math.round(o.chance * 100)}%`));
          c.title = 'A trait nobody in your flock has shown yet. Breed to find out what it is.';
          c.className = 'chip unknown';
        }
        return c;
      });
    preview = h(
      'div',
      { class: 'card preview' },
      h('div', { class: 'pair-title' }, `${ancestryLabel(A)} × ${ancestryLabel(B)}`),
      p.certain.length ? h('div', { class: 'row' }, h('span', { class: 'label' }, 'Certain'), h('div', { class: 'chips' }, chipsFor(p.certain, 8))) : null,
      p.likely.length ? h('div', { class: 'row' }, h('span', { class: 'label' }, 'Likely'), h('div', { class: 'chips' }, chipsFor(p.likely, 8))) : null,
      p.possible.length ? h('div', { class: 'row' }, h('span', { class: 'label' }, 'Possible'), h('div', { class: 'chips' }, chipsFor(p.possible, 10))) : null,
      h('p', { class: 'small muted', style: { marginTop: '10px' } }, unknown > 0 ? `${unknown} trait${unknown > 1 ? 's' : ''} marked "Never seen": these parents carry genes your flock has not shown yet. Hatch the egg to find out what they are.` : 'You have seen everything this pairing can obviously do. Mutations are always possible.'),
    );
  }

  const onBreed = () => {
    if (!A || !B) return;
    const egg = ctx.store.commit((st) => breed(st, A, B));
    if (!egg) {
      const why = canBreed(ctx.state, A, B);
      toast(why.ok ? 'Could not breed.' : why.reason);
      sfx.nope();
      return;
    }
    sfx.select();
    requestAnimationFrame(() => {
      const eggEl = document.querySelector<HTMLElement>(`[data-egg-id="${egg.id}"]`);
      eggEl?.classList.add('highlight');
      eggEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const cap = incubatorCapacity(s);
  const slots: HTMLElement[] = s.eggs.map((egg) => {
    const parentA = chickenById(s, egg.parents[0]);
    const eggView = parentA ? viewOf(parentA) : viewOf(egg.child);
    return h(
      'div',
      { class: `egg-slot ${egg.ready ? 'ready' : 'warming'}`, dataset: { eggId: egg.id } },
      eggArt(eggView),
      h('div', { class: 'egg-name' }, `${egg.parentNames[0]} × ${egg.parentNames[1]}`),
      egg.ready
        ? h('button', { class: 'btn primary sm', onclick: () => ctx.openHatch(egg.id) }, 'Hatch')
        : h('div', { class: 'warming-note' }, h('span', { class: 'label' }, 'warming'), h('span', null, 'Hatches after your next outing or job')),
    );
  });
  const warming = s.eggs.filter((e) => !e.ready).length;
  for (let i = s.eggs.length; i < cap; i++) slots.push(h('div', { class: 'egg-slot empty-slot' }, 'empty nest'));

  const firstTime = s.onboarding === 'firstBreed';
  const cost = breedCost(s);
  const goal = firstTime ? null : currentGoal(s);
  return h(
    'div',
    null,
    h('div', { class: 'screen-title' }, h('h1', null, 'Breeding Pen'), h('span', { class: 'meta' }, `${coopChickens(s).length} chickens available`)),
    h('p', { class: 'lede' }, firstTime ? 'Pick two parents. The preview shows what the genes could do; the egg shows what they did.' : `Pick two parents. Each breeding takes ${cost} corn of feed, and the egg hatches after your next outing or job.`),
    firstTime && (!A || !B) ? h('div', { class: 'hint-callout' }, 'Tap a slot to choose a parent') : null,
    goal ? aimPanel(ctx, goal) : null,
    h('div', { class: 'pen' }, slot('A', A), h('div', { class: 'times' }, '×'), slot('B', B)),
    preview,
    h(
      'div',
      { class: 'breed-cta' },
      h('button', { class: `btn primary big ${firstTime && block.ok ? 'pulse' : ''}`, disabled: !block.ok, onclick: onBreed }, cost > 0 ? `Breed · ${cost} corn` : 'Breed'),
      !block.ok && (A || B) ? h('p', { class: 'why' }, block.reason) : null,
    ),
    h('div', { class: 'section-h' }, 'Incubator', h('span', null, `${s.eggs.length}/${cap}`)),
    warming ? h('p', { class: 'small muted incubator-note' }, `${warming === 1 ? 'One egg is' : `${warming} eggs are`} warming. Finish an outing or a job and ${warming === 1 ? 'it hatches' : 'they hatch'}.`, ' ', h('button', { class: 'btn sm', onclick: () => ctx.navigate('farm') }, 'To the farm')) : null,
    h('div', { class: 'incubator' }, slots),
  );
}

/**
 * What the pen is aiming at: the pinned problem or job, or the next open
 * problem. Names the combos it needs and the pair in the coop with the best
 * honest odds of a chick that has one.
 */
function aimPanel(ctx: Ctx, goal: Goal): HTMLElement {
  const s = ctx.state;
  // Working out the pair samples a few thousand eggs: do it after this frame, then draw again.
  const advice = knownPair(s, goal);
  if (advice === undefined) {
    window.setTimeout(() => {
      bestPair(ctx.state, goal);
      if (ctx.ui.tab === 'breed') ctx.rerender();
    }, 40);
  }
  // With no pair to suggest, or a role every way needs still unfilled, say what the coop lacks.
  const missing = advice === null || goal.required?.length ? missingNeeds(s, goal) : [];
  const alsoNeeds = advice && missing.length ? missing : [];
  const shortOf = advice === null && !missing.length ? worthBuying(s, goal, goal.combos[0] ?? []) : [];
  const longRoad = advice && advice.odds < LONG_ROAD ? worthBuying(s, goal, advice.combo) : [];
  const roadNote = longRoad.length ? ` It is a long road. The Hatchery could shorten it: look for ${lookFor(longRoad)}.` : '';
  const pinned = !!s.pin;
  return h(
    'div',
    { class: 'aim' },
    h('div', { class: 'aim-top' }, h('span', { class: 'label' }, pinned ? 'pinned' : 'aiming for'), h('b', null, goal.name), pinned ? h('button', { class: 'btn sm ghost', onclick: () => ctx.store.commit((st) => setPin(st, null)) }, 'Unpin') : null),
    h(
      'div',
      { class: 'aim-combos' },
      goal.combos.map((combo, i) => h('span', { class: 'combo' }, i > 0 ? h('span', { class: 'or' }, 'or') : null, combo.map((n) => h('span', { class: 'ability' }, h('span', { class: 'n' }, needLabel(n)))))),
    ),
    advice === undefined
      ? h('div', { class: 'aim-advice' }, h('p', { class: 'muted' }, 'Working out the best pair in your coop.'))
      : advice
      ? h(
          'div',
          { class: 'aim-advice' },
          advice.step
            ? h('p', null, `Nobody here can hatch ${comboLabel(advice.combo)} in one go. Start with `, h('b', null, `${advice.a.name} × ${advice.b.name}`), `: their chicks carry the most of it. Keep two of those chicks and breed them together.`, roadNote, alsoNeeds.length ? ` It also takes a second chicken, and nobody here has or carries ${alsoNeeds.map(needLabel).join(' or ')}: that is one for the Hatchery.` : '')
            : h('p', null, `Best odds in your coop: `, h('b', null, `${advice.a.name} × ${advice.b.name}`), `, ${oddsWords(advice.odds)} for ${comboLabel(advice.combo)}.`, roadNote, alsoNeeds.length ? ` It also takes a second chicken, and nobody here has or carries ${alsoNeeds.map(needLabel).join(' or ')}: that is one for the Hatchery.` : ''),
          [ctx.ui.parentA, ctx.ui.parentB].includes(advice.a.id) && [ctx.ui.parentA, ctx.ui.parentB].includes(advice.b.id)
            ? h('span', { class: 'label' }, 'in the pen')
            : h('button', { class: 'btn sm primary', onclick: () => { ctx.ui.parentA = advice.a.id; ctx.ui.parentB = advice.b.id; sfx.select(); ctx.rerender(); } }, 'Use this pair'),
        )
      : h(
          'div',
          { class: 'aim-advice' },
          h('p', null, missing.length ? [`Nobody in the coop has or carries `, h('b', null, missing.map(needLabel).join(' or ')), `. No pairing here can make it: the Hatchery sells birds that bring new genes, and a found egg can bring anything.`] : ['Nobody in the coop carries enough of it yet. ', shortOf.length ? ['At the Hatchery, look for ', h('b', null, lookFor(shortOf)), '. A found egg can bring anything.'] : 'The Hatchery sells carriers, and a found egg can bring anything.']),
          h('button', { class: 'btn sm', onclick: () => ctx.navigate('hatchery') }, 'To the Hatchery'),
        ),
  );
}

/** Marks for the picker: what this chicken shows, and what it is known to carry, towards the goal. */
function goalMarks(c: Chicken, goal: Goal | null): HTMLElement | null {
  if (!goal) return null;
  const has = new Set<string>();
  const carries = new Set<string>();
  for (const combo of goal.combos) {
    const k = knownFor(c, combo);
    k.has.forEach((n) => has.add(n));
    k.carries.forEach((n) => carries.add(n));
  }
  if (!has.size && !carries.size) return null;
  return h(
    'div',
    { class: 'goal-marks' },
    [...has].map((n) => h('span', { class: 'ability' }, h('span', { class: 'n' }, needLabel(n)))),
    [...carries].map((n) => h('span', { class: 'chip carrier' }, `carries ${needLabel(n).toLowerCase()}`)),
  );
}

function openPicker(ctx: Ctx, which: 'A' | 'B') {
  const other = which === 'A' ? ctx.ui.parentB : ctx.ui.parentA;
  const goal = currentGoal(ctx.state);
  const marks = new Map(coopChickens(ctx.state).map((c) => [c.id, goalMarks(c, goal)]));
  // Chickens with something towards the goal come first.
  const list = coopChickens(ctx.state).filter((c) => c.id !== other).sort((a, b) => Number(!!marks.get(b.id)) - Number(!!marks.get(a.id)));
  openModal(which === 'A' ? 'Parent one' : 'Parent two', (close) =>
    h(
      'div',
      null,
      goal ? h('p', { class: 'small muted', style: { marginBottom: '10px' } }, `Marked: what each chicken has or is known to carry towards ${goal.name}.`) : null,
      list.length === 0 ? h('div', { class: 'empty' }, 'No other chickens in the coop. Visit the Hatchery.') : null,
      h(
        'div',
        { class: 'grid' },
        list.map((c) =>
          chickenCard(c, {
            extra: marks.get(c.id) ?? undefined,
            selected: (which === 'A' ? ctx.ui.parentA : ctx.ui.parentB) === c.id,
            onClick: () => {
              if (which === 'A') ctx.ui.parentA = c.id;
              else ctx.ui.parentB = c.id;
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
