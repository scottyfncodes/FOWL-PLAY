import { h } from '../dom';
import { backLink, chickenArt, chickenCard, openModal, toast } from '../components';
import { viewOf } from '../../chickens/chicken';
import { RIBBON_LABEL, SHOW_BY_ID, SHOW_CATEGORIES } from '../../data/shows';
import { chickenById, coopChickens, enterShow, ownsTheme, selectTheme } from '../../state/game';
import { agilityRuns, agilityScore } from '../../state/jobs';
import { COOP_THEMES } from '../../data/economy';
import { applyTheme } from '../theme';
import type { Ctx } from '../ctx';
import { sfx } from '../../audio/sfx';
import { MILESTONE_BY_ID } from '../../data/milestones';
import { rosette } from '../marks';


export function renderShow(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  return h(
    'div',
    null,
    backLink(ctx, 'coop', 'The flock'),
    h('div', { class: 'screen-title' }, h('h1', null, 'The Chicken Show'), h('span', { class: 'meta' }, `${Object.values(s.ribbons).filter((r) => r.ribbon !== 'none').length} ribbons`)),
    h('p', { class: 'lede' }, 'Nine very silly categories and one stopwatch, one very serious judge. Enter any chicken; beat your own best to earn corn. Ribbons win notebook styles.'),
    ...SHOW_CATEGORIES.map((cat) => {
      const best = s.ribbons[cat.id];
      return h(
        'button',
        { class: 'show-cat', type: 'button', onclick: () => pickEntrant(ctx, cat.id) },
        h('div', null, h('div', { class: 't' }, cat.name), h('div', { class: 'd' }, cat.blurb)),
        h('div', { class: 'best' }, best ? [rosette(best.ribbon), h('div', null, `${best.chickenName} · ${best.score}`)] : h('div', { class: 'muted' }, 'No entries yet')),
      );
    }),
    h('div', { class: 'section-h' }, 'Prizes', h('span', null, 'notebook styles')),
    ...COOP_THEMES.map((t) => {
      const owned = ownsTheme(s, t.id);
      const using = s.theme === t.id;
      return h(
        'div',
        { class: `milestone prize ${owned ? 'done' : 'todo'}` },
        h('span', { class: `swatch theme-${t.id}`, 'aria-hidden': 'true' }),
        h('div', null, h('div', { class: 't' }, t.name), h('div', { class: 'd' }, t.prize)),
        h('div', { class: 'r' }, owned ? h('button', { class: `btn sm ${using ? '' : 'primary'}`, disabled: using, onclick: () => { const r = ctx.store.commit((st) => selectTheme(st, t.id)); if (r.ok) { applyTheme(ctx.state.theme); sfx.select(); } else toast(r.reason); } }, using ? 'In use' : 'Use') : h('span', { class: 'label' }, 'not won yet')),
      );
    }),
  );
}

function pickEntrant(ctx: Ctx, categoryId: string) {
  const cat = SHOW_BY_ID[categoryId];
  if (!cat) return;
  const list = coopChickens(ctx.state);
  openModal(cat.name, (close) =>
    h(
      'div',
      null,
      h('p', { class: 'lede' }, categoryId === 'agility' ? `${cat.blurb} Run odd jobs to get a chicken some times; three runs beating par win gold.` : `${cat.blurb} Who are you entering?`),
      list.length === 0 ? h('div', { class: 'empty' }, 'Nobody in the coop to enter.') : null,
      h(
        'div',
        { class: 'grid' },
        (categoryId === 'agility' ? [...list].sort((a, b) => agilityScore(ctx.state, b.id) - agilityScore(ctx.state, a.id)) : list).map((c) =>
          chickenCard(c, {
            onClick: () => { close(); judge(ctx, categoryId, c.id); },
            extra: categoryId === 'agility' ? h('div', { class: 'label' }, agilityRuns(ctx.state, c.id) ? `${agilityRuns(ctx.state, c.id)} job run${agilityRuns(ctx.state, c.id) > 1 ? 's' : ''}` : 'no job runs yet') : undefined,
          }),
        ),
      ),
    ),
    { wide: true },
  );
}

export function judge(ctx: Ctx, categoryId: string, chickenId: string) {
  const cat = SHOW_BY_ID[categoryId];
  const chicken = chickenById(ctx.state, chickenId);
  if (!cat || !chicken) return;
  const result = ctx.store.commit((s) => enterShow(s, categoryId, chickenId));
  if (!result) {
    toast('The judge declined to comment.');
    return;
  }
  const view = viewOf(chicken);
  if (result.ribbon === 'gold') sfx.rare();
  else if (result.ribbon !== 'none') sfx.discovery();
  else sfx.tap();
  const meter = h('div', { class: 'score-meter' }, h('div', { style: { width: '0%' } }));
  openModal(cat.name, () =>
    h(
      'div',
      { class: 'podium' },
      chickenArt(view),
      h('div', { class: 'label' }, chicken.name),
      h('div', { class: 'score' }, `${result.score}`),
      meter,
      h('div', null, rosette(result.ribbon), ' ', h('b', null, RIBBON_LABEL[result.ribbon])),
      h('p', { class: 'remark' }, `“${result.remark}”`),
      result.corn > 0 ? h('p', { class: 'small', style: { marginTop: '8px', fontWeight: '700' } }, `+${result.corn} corn`) : h('p', { class: 'small muted', style: { marginTop: '8px' } }, result.improved && result.score > 0 ? 'A new personal best, but no ribbon this time.' : result.score === 0 ? 'The judge wrote nothing down at all.' : 'Not a new best. The judge remembers.'),
      result.milestones.length ? h('p', { class: 'small', style: { marginTop: '6px' } }, `Milestone: ${result.milestones.map((m) => MILESTONE_BY_ID[m]?.name ?? m).join(', ')}`) : null,
    ),
  );
  requestAnimationFrame(() => setTimeout(() => { (meter.firstChild as HTMLElement).style.width = `${result.score}%`; }, 50));
}
