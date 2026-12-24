import { h, type Child } from '../dom';
import { chickenArt, openModal, timeAgo } from '../components';
import { viewOf, type Chicken } from '../../chickens/chicken';
import type { Ctx } from '../ctx';
import { MAIN_MISSIONS, MISSIONS, MISSION_BY_ID, routeWords, routeWorks, stopNumber, type MissionDef, type SolutionDef } from '../../farm/missions';
import { abilitiesOfChicken, allRoutesBonus, currentMission, missionClues, missionSolved, outingCandidates, OUTING_PARTY_MAX, solvedMainCount } from '../../state/farm';
import { chickenById } from '../../state/game';
import { openToAll, partyFor, whoCanClear } from '../../state/breedHelp';
import { CLUE_TEXT } from '../../farm/clues';
import { abilityBadgeRow, showAbilityInfo } from '../abilityBadges';
import { sfx } from '../../audio/sfx';
import { courseStrip } from '../strip';
import { wayTags } from '../needs';
import { openJobPicker } from './jobs';
import type { OutingPlan } from '../../farm/play';
import type { GameState } from '../../state/types';
import { openHowToPlay } from '../howToPlay';
import { openLastPage } from '../lastPage';
import { storyDone } from '../../state/story';

const names = (party: Chicken[]) => party.map((c) => c.name).join(' and ');
const sentence = (text: string) => `${text}.`;

/**
 * The course: the whole way from the coop to the mill in one picture, then one
 * obstacle at a time in full. What is in the way, what to do about it, every
 * way past with the talents it takes, and who in the flock has them.
 */
export function renderFarm(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const now = currentMission(s);
  const open = MISSION_BY_ID[ctx.ui.stop ?? ''] ?? now;
  const cleared = solvedMainCount(s);
  const pick = (id: string, scroll = false) => {
    sfx.tap();
    ctx.ui.stop = id;
    ctx.rerender();
    if (scroll) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' })));
  };
  return h(
    'div',
    null,
    h('div', { class: 'screen-title' }, h('h1', null, 'The Course'), h('span', { class: 'meta' }, `${cleared} of ${MAIN_MISSIONS.length} cleared`)),
    h(
      'p',
      { class: 'lede' },
      now ? 'The mill has stopped, so there is no more feed. Get the flock from the coop to the mill and start it again. ' : 'The mill is turning and there is feed again. ',
      cleared < 3 ? h('button', { class: 'link', type: 'button', onclick: () => { sfx.tap(); openHowToPlay(); } }, 'How to play') : null,
    ),
    courseStrip(s, open?.id ?? null, (id) => pick(id)),
    open ? obstacleCard(ctx, open) : null,
    !now && storyDone(s) ? h('button', { class: 'btn block', style: { marginTop: '12px' }, onclick: () => { sfx.tap(); openLastPage(ctx); } }, 'Read the last page again') : null,
    h('div', { class: 'section-h' }, 'Every obstacle'),
    h('div', { class: 'course-list' }, MISSIONS.map((m) => obstacleRow(s, m, now, () => pick(m.id, true)))),
    missionSolved(s, 'breakfast')
      ? h('button', { class: 'page-row', type: 'button', onclick: () => { sfx.tap(); ctx.navigate('jobs'); } }, h('span', { class: 'grow' }, h('b', null, 'Odd jobs'), h('span', { class: 'd' }, 'Short courses that pay corn, when the feed runs low.')), h('span', { class: 'go', 'aria-hidden': 'true' }, '→'))
      : null,
  );
}

/** One line in the list: number, name, what it takes, how it stands. */
function obstacleRow(s: GameState, m: MissionDef, now: MissionDef | null, onclick: () => void): HTMLElement {
  const p = s.farm.missions[m.id];
  const done = !!p?.solvedAt;
  const status = done ? 'cleared' : now?.id === m.id ? 'next' : m.optional ? 'extra' : '';
  const takes = [...new Set(m.solutions.map(routeWords))];
  return h(
    'button',
    { class: `course-row ${done ? 'done' : now?.id === m.id ? 'now' : ''}`, type: 'button', onclick },
    h('span', { class: 'no' }, m.optional ? '+' : `${stopNumber(m).split(' ')[0]}.`),
    h('span', { class: 'grow' }, h('b', null, m.name), h('span', { class: 'd' }, done ? `${p.chickenName ?? 'Somebody'}, ${timeAgo(p.solvedAt ?? 0)}` : takes.includes('Anyone') ? (takes.length > 1 ? 'Anyone can, some more easily' : 'Anyone') : takes.join(' · ').replace(/ (\d)/g, '\u00a0$1'))),
    status ? h('span', { class: 'st' }, status) : null,
  );
}

/** Who could take a way right now, and what to do if nobody can. */
function wayRow(ctx: Ctx, m: MissionDef, sol: SolutionDef, open: boolean): HTMLElement {
  const s = ctx.state;
  const p = s.farm.missions[m.id];
  const found = !!p?.solvedAt && p.routes.includes(sol.method);
  const party = open ? partyFor(s, sol) : null;
  const combo = (sol.ways ?? sol.roles ?? []).find((w) => w.length);
  return h(
    'li',
    { class: party || found ? 'can' : '' },
    h('div', { class: 'grow' }, wayTags(sol), h('span', { class: 'how' }, sentence(sol.how))),
    found
      ? h('span', { class: 'who' }, 'done ✓')
      : party
        ? h('span', { class: 'who' }, openToAll(sol) ? 'anyone' : `${names(party)} can`)
        : open && combo
          ? h('button', { class: 'btn sm', 'aria-label': `Breed for ${routeWords(sol)}`, onclick: () => { sfx.select(); ctx.aimAt(m.id, sol.roles ? undefined : combo); } }, 'Breed')
          : null,
  );
}

function obstacleCard(ctx: Ctx, m: MissionDef): HTMLElement {
  const s = ctx.state;
  const now = currentMission(s);
  const p = s.farm.missions[m.id];
  const done = !!p?.solvedAt;
  // Cleared ones, the next one and the crows (once the gate is open) can be walked to; the rest are past something shut.
  const open = done || now?.id === m.id || (!!m.optional && missionSolved(s, 'gardenGate'));
  const can = open ? whoCanClear(s, m) : null;
  const rank = (sol: SolutionDef) => (p?.solvedAt && p.routes.includes(sol.method) ? 0 : partyFor(s, sol) ? 1 : 2);
  const ways = open ? [...m.solutions].sort((a, b) => rank(a) - rank(b)) : m.solutions;
  const left = done ? m.solutions.length - p.routes.length : 0;
  const before = MAIN_MISSIONS[MAIN_MISSIONS.indexOf(m) - 1];
  const clues = done ? [] : missionClues(s, m.id);
  const clue = clues.length ? CLUE_TEXT[`${m.id}:${clues[clues.length - 1]}`] : undefined;
  const anyone = !!can && openToAll(can.sol);
  const go = (party: Chicken[]) => { sfx.select(); ctx.playAs(party.map((c) => c.id), { kind: 'explore', to: m.id }); };
  const choose = (label: string) => h('button', { class: 'btn block', onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'explore', to: m.id }); } }, label);
  const breed = (primary: boolean) => h('button', { class: `btn block ${primary ? 'primary big' : ''}`, onclick: () => { sfx.select(); ctx.aimAt(m.id); } }, m.optional || done ? 'Breed for it' : `Breed for ${m.name}`);

  const actions: Child = !open
    ? h('p', { class: 'small muted' }, m.optional ? 'Through the garden gate.' : `Past ${now?.id === before?.id ? before!.name : `${now!.name} and the rest`}. One thing at a time.`)
    : done && left === 0
      ? null
      : can
        ? [
            h('button', { class: `btn block ${done ? '' : 'primary big'}`, onclick: () => go(can.party) }, done ? `Try another way with ${names(can.party)}` : `Send ${names(can.party)}`),
            anyone && !done ? h('p', { class: 'small muted' }, m.id === 'breakfast' ? 'Anyone can do this one.' : 'Anyone can try this one. A chicken made for it will find it easier.') : null,
            outingCandidates(s).length > 1 ? choose('Choose who goes') : null,
            done && left > 1 ? breed(false) : null,
          ]
        : [breed(!done), choose(done ? 'Go anyway' : 'Go and look anyway')];

  return h(
    'div',
    { class: `card problem-card ${done ? 'done-all' : ''}`, dataset: { mission: m.id } },
    h('div', { class: 'kicker' }, m.optional ? 'an extra, not in the way' : `obstacle ${stopNumber(m)}`, done ? `, cleared by ${p.chickenName ?? 'somebody'}` : now?.id === m.id ? ', next' : ''),
    h('h2', null, m.name),
    h('p', { class: 'lede' }, done ? m.afterword : m.barrier),
    done ? null : h('p', { class: 'task' }, m.task),
    clue ? h('p', { class: 'heard' }, `“${clue}”`) : null,
    m.solutions.length === 1 ? null : h('div', { class: 'label ways-h' }, done ? `ways past, ${p.routes.length} of ${m.solutions.length} found${p.allRoutesAt ? ', bonus paid' : `. all of them pays ${allRoutesBonus(m)} corn`}` : 'any one of these gets past it'),
    m.solutions.length === 1 ? null : h('ul', { class: 'way-list' }, ways.map((sol) => wayRow(ctx, m, sol, open))),
    actions ? h('div', { class: 'head-out' }, actions) : null,
  );
}

// ---------------------------------------------------------------------------
// Who goes out
// ---------------------------------------------------------------------------

/**
 * Pick the party for an obstacle: whoever can do it is already ticked, and the
 * button says what they would do there. Up to three can go; the first one
 * picked starts in control. A job is a solo run.
 */
export function openOutingPicker(ctx: Ctx, plan?: OutingPlan) {
  const s = ctx.state;
  if (plan?.kind === 'job') return openJobPicker(ctx, plan);
  const m = MISSION_BY_ID[plan?.to ?? ''] ?? currentMission(s);
  if (!m) return;
  const how: OutingPlan = { kind: 'explore', to: m.id };
  const can = whoCanClear(s, m);
  const found = missionSolved(s, m.id) ? s.farm.missions[m.id]!.routes : [];
  const open = m.solutions.filter((x) => !found.includes(x.method));
  /** What this chicken is good for here: a way of its own, or its part in one for two. */
  const fit = (c: Chicken): string | null => {
    const a = abilitiesOfChicken(c);
    const own = open.find((x) => !openToAll(x) && x.needs(a));
    if (own) return own.how;
    const team = open.find((x) => x.roles && partyFor(s, x)?.includes(c));
    return team ? team.how : null;
  };
  const fits = new Map(outingCandidates(s).map((c) => [c.id, fit(c)]));
  const list = [...outingCandidates(s)].sort((a, b) => Number(!!fits.get(b.id)) - Number(!!fits.get(a.id)) || Number(b.id === s.farm.lastChickenId) - Number(a.id === s.farm.lastChickenId) || b.born - a.born);
  const party: string[] = can ? can.party.map((c) => c.id) : list[0] ? [list[0].id] : [];
  openModal(m.name, (close) => {
    const go = h('button', { class: 'btn primary big block' }, '');
    const verdict = h('p', { class: 'verdict', 'aria-live': 'polite' }, '');
    const rows = new Map<string, HTMLElement>();
    const refresh = () => {
      for (const [id, row] of rows) {
        const i = party.indexOf(id);
        row.classList.toggle('picked', i >= 0);
        const btn = row.querySelector<HTMLButtonElement>('.take')!;
        btn.textContent = i < 0 ? 'Take' : i === 0 ? 'Leads' : 'Comes too';
        btn.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
        btn.disabled = i < 0 && party.length >= OUTING_PARTY_MAX;
      }
      const going = party.map((id) => chickenById(s, id)!);
      const works = open.filter((x) => routeWorks(x, going.map(abilitiesOfChicken)));
      const best = works.find((x) => !openToAll(x)) ?? works[0];
      verdict.textContent = !going.length ? '' : best ? sentence(best.how) : `${going.length > 1 ? 'They have' : `${going[0]!.name} has`} no way past this one.`;
      verdict.classList.toggle('no', !best);
      go.disabled = going.length === 0;
      go.textContent = going.length ? `Send ${going.length > 2 ? 'all three' : names(going)}` : 'Pick a chicken';
    };
    go.onclick = () => {
      if (!party.length) return;
      sfx.select();
      close();
      ctx.playAs([...party], how);
    };
    const toggle = (id: string) => {
      const i = party.indexOf(id);
      if (i >= 0) party.splice(i, 1);
      else if (party.length < OUTING_PARTY_MAX) party.push(id);
      sfx.tap();
      refresh();
    };
    const body = h(
      'div',
      null,
      h('p', { class: 'lede' }, m.coop ? `${m.task} The one who leads starts in control; the others wait where you leave them.` : `${m.task} Up to three can go.`),
      list.length === 0 ? h('div', { class: 'empty' }, 'Nobody is in the coop.') : null,
      h(
        'div',
        { class: 'pick-list' },
        list.map((c) => {
          const row = outingRow(ctx, c, h('button', { class: 'btn take', type: 'button', onclick: () => toggle(c.id) }, 'Take'), fits.get(c.id) ? h('span', { class: 'fit yes' }, 'can do it') : null);
          row.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            toggle(c.id);
          });
          rows.set(c.id, row);
          return row;
        }),
      ),
      h('div', { class: 'picker-foot' }, verdict, go),
    );
    refresh();
    return body;
  }, { wide: true });
}

export function outingRow(ctx: Ctx, c: Chicken, action: HTMLElement, note?: Child): HTMLElement {
  const view = viewOf(c);
  const a = abilitiesOfChicken(c);
  return h(
    'div',
    { class: 'outing-row' },
    h('button', { class: 'outing-art', type: 'button', 'aria-label': `Inspect ${c.name}`, onclick: () => ctx.showChicken(c.id) }, chickenArt(view)),
    h(
      'div',
      { class: 'grow' },
      h('div', { class: 'name' }, h('span', { class: 'no' }, `No.${String(c.no).padStart(3, '0')} `), c.name, c.favorite ? ' ★' : ''),
      h('div', { class: 'sub' }, `Gen ${c.generation}`, note ? ' · ' : '', note ?? null),
      abilityBadgeRow(a, { max: 7, onClick: (def) => showAbilityInfo(def), empty: 'No special talents.' }),
    ),
    action,
  );
}
