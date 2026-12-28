import type { Bird } from '../game/birds';
import type { Talent } from '../game/genes';
import { sfx } from '../audio/sfx';
import { birdArt, eggArt } from './art';
import { h } from './dom';
import { tokenRow } from './tokens';

export interface PickOptions {
  title: string;
  /** What to do, or what is at stake. */
  line: string;
  birds: Bird[];
  want: Set<Talent>;
  /** The confirm button, for the bird tapped. */
  yes: (b: Bird) => string;
  /** The way out without choosing, if there is one. */
  no?: string;
  /** A note under a bird: "the last Dig". */
  note?: (b: Bird) => string | null;
  /** They come out of eggs, one after another. */
  hatch?: boolean;
  onPick: (b: Bird | null) => void;
}

/** Tap one of a few birds, then say so. Hatching, strays and a full pen are all this. */
export function pickScreen(opts: PickOptions): HTMLElement {
  let chosen: Bird | null = null;
  const yes = h('button', { class: 'btn primary big', type: 'button', disabled: true, onclick: () => chosen && opts.onPick(chosen) }, 'Tap one');
  const cells = opts.birds.map((b) => {
    const note = opts.note?.(b);
    return h(
      'button',
      {
        class: 'candidate', type: 'button', 'aria-pressed': 'false',
        onclick: () => {
          if (root.classList.contains('hatching')) return finish();
          chosen = b;
          sfx.tap();
          cells.forEach((c, i) => {
            c.classList.toggle('on', opts.birds[i] === b);
            c.setAttribute('aria-pressed', String(opts.birds[i] === b));
          });
          yes.disabled = false;
          yes.textContent = opts.yes(b);
        },
      },
      opts.hatch ? eggArt(b) : null,
      birdArt(b),
      h('b', null, b.name),
      tokenRow(b.genes, opts.want, { label: opts.birds.length <= 4 }),
      note ? h('span', { class: 'label note' }, note) : null,
    );
  });
  const root = h(
    'main',
    { class: `pick n${opts.birds.length}` },
    h('div', { class: 'pick-head' }, h('h1', null, opts.title), h('p', null, opts.line)),
    h('div', { class: 'candidates' }, cells),
    h('div', { class: 'go' }, yes, opts.no ? h('button', { class: 'btn quiet', type: 'button', onclick: () => opts.onPick(null) }, opts.no) : null),
  );

  const timers: ReturnType<typeof setTimeout>[] = [];
  const crack = (i: number) => {
    const c = cells[i]!;
    if (c.classList.contains('out')) return;
    c.classList.add('out');
    sfx.crack();
  };
  /** A tap anywhere hurries the eggs along. */
  const finish = () => {
    timers.forEach(clearTimeout);
    if (!root.classList.contains('hatching')) return;
    cells.forEach((_, i) => crack(i));
    root.classList.remove('hatching');
    sfx.hatch();
  };
  if (opts.hatch) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) cells.forEach((c) => c.classList.add('out'));
    else {
      root.classList.add('hatching');
      cells.forEach((_, i) => timers.push(setTimeout(() => crack(i), 450 + i * 260)));
      timers.push(setTimeout(finish, 450 + cells.length * 260 + 150));
      root.addEventListener('click', finish);
    }
  }
  return root;
}
