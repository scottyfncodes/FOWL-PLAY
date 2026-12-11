import { h } from './dom';
import { openModal } from './components';
import { BREEDING_COST } from '../data/economy';
import { JOB_STAR_PAY } from '../farm/jobs';
import { OUTING_PARTY_MAX } from '../state/farm';

/** The loop, then the controls: the whole game on one ruled page. */
const LOOP: [string, string][] = [
  ['Head out', 'Take a chicken out on the farm and walk right until something is in the way. That is the problem.'],
  ['Try things', 'Jump at it, peck it, go round it. When a chicken cannot do something it often says why. Those thoughts are clues to the kind of chicken that could.'],
  ['Breed for it', `In the Breeding Pen, choose two parents. The preview shows the odds of every trait and talent their chick could have. Feed costs ${BREEDING_COST} corn, but the first pair is on the house. The egg hatches once you have been out on the farm or done a job.`],
  ['Solve it', 'Take the chick out and get past. Most problems have more than one way through, and finding every way pays a bonus.'],
  ['Earn feed', `Three short courses go up on the Job Board each day. You get a star for finishing, one for beating par and one for picking up all the corn, and every new star pays ${JOB_STAR_PAY} corn. The Daily Job is the same course for every player, with one scored run.`],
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
