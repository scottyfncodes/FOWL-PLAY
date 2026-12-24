import { h } from './dom';
import { chickenArt, openModal } from './components';
import { viewOf } from '../chickens/chicken';
import { chickenById } from '../state/game';
import { storyOf } from '../state/story';
import type { Ctx } from './ctx';

/**
 * The last page of the stud book: what happened once the mill turned, and the
 * flock's own record of who got past what. Opened after the last obstacle and
 * kept on the course page afterwards.
 */
export function openLastPage(ctx: Ctx) {
  const s = ctx.state;
  const story = storyOf(s);
  openModal('The last page', (close) =>
    h(
      'div',
      { class: 'last-page' },
      h('div', { class: 'kicker' }, 'the stud book, last page'),
      h('h3', null, 'The mill is turning.'),
      h('p', { class: 'lede' }, 'Nobody at the farmhouse knows who opened the gates, drained the race or rang the bell. The farmer has written "chickens?" in the diary and underlined it twice.'),
      h('p', { class: 'lede' }, 'Somebody has left the feed sack on the crate again.'),
      h('div', { class: 'section-h' }, 'Who did what'),
      h(
        'ol',
        { class: 'story-lines' },
        story.lines.map((l) => {
          const c = chickenById(s, l.chickenId);
          return h('li', null, c ? chickenArt(viewOf(c), 'art tiny') : h('span', { class: 'art tiny gone', 'aria-hidden': 'true' }), h('div', null, h('div', { class: 'what' }, l.name), h('div', { class: 'who' }, h('b', null, l.chickenName), l.team ? ` led. ${l.how.charAt(0).toUpperCase()}${l.how.slice(1)}.` : ` ${l.how}.`)));
        }),
      ),
      h('div', { class: 'section-h' }, 'The flock, in figures'),
      h('dl', { class: 'story-tally' }, story.tally.map((t) => h('div', null, h('dt', null, t.label), h('dd', null, t.value)))),
      h('p', { class: 'small muted' }, story.waysLeft > 0 ? `Past the mill the woods carry on. ${story.waysLeft} obstacle${story.waysLeft > 1 ? 's still have' : ' still has'} a way past nobody has found, and there are odd jobs every morning.` : 'Past the mill the woods carry on. Every way past has been found, and there are odd jobs every morning.'),
      h('p', { class: 'small muted' }, 'Thank you for playing Fowl Play.'),
      h('button', { class: 'btn primary big', onclick: close }, 'Close the book'),
    ),
  );
}
