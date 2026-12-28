import { TALENT_NAME, talentsOf, type Genes, type Talent } from '../game/genes';
import { h } from './dom';

/**
 * A talent is an egg. A whole one is solid; a half is half filled. The marks
 * inside are drawn for this game: a mousehole, a weight, a hop over a post,
 * waves, a ladder, a spade, a foot leaving speed lines.
 */
const MARK: Record<Talent, string> = {
  tiny: '<path d="M5 18.5V13a7 7 0 0 1 14 0v5.5M3 18.5h18"/><circle cx="12" cy="15.5" r="1.7" fill="currentColor" stroke="none"/>',
  strong: '<path d="M8.4 9.5h7.2l3 9.5H5.4z" fill="currentColor"/><path d="M9.8 9.3a3 3 0 1 1 4.4 0"/>',
  leap: '<path d="M12 19v-6.5"/><path d="M4 17.5C4.500 8 9 5 12 5s6.600 2.600 7.600 10"/><path d="M16.300 12.600l3.400 3.200 2-4.200"/>',
  swim: '<path d="M3.500 9.500q2.800-3 5.700 0t5.600 0 5.700 0M3.500 15.500q2.800-3 5.700 0t5.600 0 5.700 0"/>',
  climb: '<path d="M8 4v16.500M16 4v16.500M8 7.500h8M8 12.200h8M8 17h8"/>',
  dig: '<path d="M12 3.500v8M9 3.500h6"/><path d="M7.300 11.500h9.400v3.300c0 3-2.200 5-4.700 6.200-2.500-1.200-4.700-3.200-4.700-6.200z" fill="currentColor"/>',
  fast: '<path d="M10.500 5l6 7-6 7M4.500 7.500l3.900 4.500-3.900 4.500"/>',
};

const EGG = 'M16 1.500C23 1.500 29.500 13 29.500 22.500 29.500 31.300 23.600 36.500 16 36.500S2.500 31.300 2.500 22.500C2.500 13 9 1.500 16 1.500z';
let n = 0;

/** An egg with a talent's mark in it, whole or half. `lit` when it counts at the obstacle in hand. */
export function token(t: Talent, whole: boolean, lit: boolean, opts: { label?: boolean } = {}): HTMLElement {
  const id = `tk${++n}`;
  const mark = (cls: string) => `<g class="${cls}" transform="translate(4.600 9.200) scale(.95)" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round">${MARK[t]}</g>`;
  const svg = whole
    ? `<path d="${EGG}" class="fill"/>${mark('on')}`
    : `<defs><clipPath id="${id}l"><rect width="16" height="38"/></clipPath><clipPath id="${id}r"><rect x="16" width="16" height="38"/></clipPath></defs>` +
      `<path d="${EGG}" class="shell"/><path d="${EGG}" class="fill" clip-path="url(#${id}l)"/><g clip-path="url(#${id}r)">${mark('off')}</g><g clip-path="url(#${id}l)">${mark('on')}</g>`;
  const text = whole ? TALENT_NAME[t] : `half ${TALENT_NAME[t]}`;
  return h(
    'span',
    { class: `token ${whole ? 'whole' : 'half'} ${lit ? 'lit' : ''}`, ...(opts.label ? {} : { role: 'img', 'aria-label': text }) },
    h('span', { class: 'egg', 'aria-hidden': 'true', html: `<svg viewBox="0 0 32 38">${svg}</svg>` }),
    opts.label ? h('span', { class: 'word' }, text) : null,
  );
}

/** Everything a bird has and carries, as a row of eggs. */
export function tokenRow(genes: Genes, wanted: Set<Talent>, opts: { label?: boolean } = {}): HTMLElement {
  const list = talentsOf(genes).sort((a, b) => Number(b.whole) - Number(a.whole) || Number(wanted.has(b.talent)) - Number(wanted.has(a.talent)));
  return h('span', { class: `tokens n${list.length}` }, list.length ? list.map((x) => token(x.talent, x.whole, wanted.has(x.talent), opts)) : h('span', { class: 'none' }, 'no talents'));
}

/** A bare egg for the pair chart: 2 halves, 1, or none. */
const mini = (count: number) => {
  const id = `mn${++n}`;
  return `<svg viewBox="0 0 32 38" class="mini m${count}"><defs><clipPath id="${id}"><rect width="16" height="38"/></clipPath></defs><path d="${EGG}" class="shell"/>${count ? `<path d="${EGG}" class="fill" ${count === 1 ? `clip-path="url(#${id})"` : ''}/>` : ''}</svg>`;
};

/** One line of the pair chart: a talent, and what the four eggs will hold of it. */
export function forecastRow(t: Talent, eggs: number[], lit: boolean): HTMLElement {
  const whole = eggs.filter((x) => x === 2).length;
  const half = eggs.filter((x) => x === 1).length;
  const said = [whole ? `${whole} whole` : '', half ? `${half} half` : ''].filter(Boolean).join(', ');
  return h(
    'li',
    { class: `cast ${lit ? 'lit' : ''} ${whole ? 'has' : ''}`, 'aria-label': `${TALENT_NAME[t]}: of four eggs, ${said}` },
    h('span', { class: 'word', 'aria-hidden': 'true' }, TALENT_NAME[t]),
    h('span', { class: 'eggs', 'aria-hidden': 'true', html: eggs.map(mini).join('') }),
  );
}

