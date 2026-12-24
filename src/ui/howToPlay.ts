import { h } from './dom';
import { openModal } from './components';
import { BREEDING_COST, CLUTCH_SIZE } from '../data/economy';
import { JOB_STAR_PAY } from '../farm/jobs';
import { OUTING_PARTY_MAX } from '../state/farm';

/** The loop, then the controls: the whole game on one ruled page. */
const LOOP: [string, string][] = [
  ['See what is in the way', 'The course runs from the coop to the mill. Each obstacle says what it is, what to do about it, and which talents get past.'],
  ['Breed for it', `The Breed page puts your best pair together and tells you the odds. A clutch is ${CLUTCH_SIZE} eggs: hatch them all, keep the best one. It costs ${BREEDING_COST} corn; the first is free.`],
  ['Send the chicken', 'Take it out and get past. Signs along the way show what each route needs, and light up green when the chicken you are steering has it.'],
];

/** The three words on a chicken, and what they mean for its chicks. */
const WORDS: [string, string][] = [
  ['Has it', 'A green tag. The chicken can do it, and so can some of its chicks.'],
  ['Carries it', 'A dotted stamp. The chicken cannot do it, but pair it with another that has or carries the same and a chick can.'],
  ['Short of corn?', `Odd jobs are three short courses a day. Every new star pays ${JOB_STAR_PAY} corn.`],
];

const CONTROLS: [string, string, string][] = [
  ['Walk', 'slide on the left', '← → or A D'],
  ['Jump, hold to flap', 'JUMP', 'Space'],
  ['Peck', 'PECK', 'E'],
  ['Climb, hide', 'slide up, down', '↑ ↓'],
  ['Next chicken', 'SWAP', 'Q'],
  ['Pause', 'the ‖ button', 'Esc'],
];

export function openHowToPlay() {
  openModal('How to play', () =>
    h(
      'div',
      { class: 'how' },
      h('ol', { class: 'how-loop' }, LOOP.map(([t, d]) => h('li', null, h('b', null, t), h('p', null, d)))),
      h('dl', { class: 'how-words' }, WORDS.map(([t, d]) => h('div', null, h('dt', null, t), h('dd', null, d)))),
      h('div', { class: 'section-h' }, 'Controls'),
      h(
        'table',
        { class: 'how-controls' },
        h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'touch'), h('th', null, 'keys'))),
        h('tbody', null, CONTROLS.map(([what, touch, keys]) => h('tr', null, h('th', { scope: 'row' }, what), h('td', null, touch), h('td', null, keys)))),
      ),
      h('p', { class: 'small muted' }, `Up to ${OUTING_PARTY_MAX} chickens can go out together. The ones you are not steering wait where you left them.`),
    ),
  );
}
