import { h, type Child } from '../dom';
import { chickenArt, openModal, traitChip, notableTraits, timeAgo, toast } from '../components';
import { viewOf, type Chicken } from '../../chickens/chicken';
import type { Ctx } from '../ctx';
import { MAIN_MISSIONS, MISSIONS, MISSION_BY_ID, type MissionDef } from '../../farm/missions';
import { abilitiesOfChicken, missionClues, outingCandidates, OUTING_PARTY_MAX, solvedMainCount } from '../../state/farm';
import { chickenById } from '../../state/game';
import { dailyAttempted, formatTime, isPinned, setPin, shareText, todaysBoard, todaysDaily } from '../../state/jobs';
import { chickenCanDo, dailyNumber, dayKey, JOB_STAR_PAY, needLabel, provableNeeds, type JobDef } from '../../farm/jobs';
import { CLUE_TEXT } from '../../farm/clues';
import { abilityBadgeRow, showAbilityInfo } from '../abilityBadges';
import { sfx } from '../../audio/sfx';
import { routeStamps } from '../routes';
import type { OutingPlan } from '../../farm/play';
import type { GameState } from '../../state/types';
import { openHowToPlay } from '../howToPlay';
import { openLastPage } from '../lastPage';
import { storyDone } from '../../state/story';

type Area = 'farm' | 'woods';

export const woodsOpen = (s: GameState) => !!s.farm.missions.doorbell?.solvedAt;
const areaMain = (area: Area) => MAIN_MISSIONS.filter((m) => m.area === area);
const areaSolved = (s: GameState, area: Area) => areaMain(area).filter((m) => s.farm.missions[m.id]?.solvedAt).length;

/** The problem this area's board is about: the pinned one if it is here and open, else the next one. */
function areaProblem(s: GameState, area: Area): MissionDef | null {
  if (s.pin?.kind === 'mission') {
    const m = MISSION_BY_ID[s.pin.id];
    if (m && m.area === area && s.farm.missions[m.id] && !s.farm.missions[m.id]!.solvedAt) return m;
  }
  return areaMain(area).find((m) => !s.farm.missions[m.id]?.solvedAt) ?? null;
}

/** The first time the Woods open, the board turns to them. After that it remembers the player's choice. */
let areaChosen = false;

export function renderFarm(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const woods = woodsOpen(s);
  if (!woods) ctx.ui.area = 'farm';
  else if (!areaChosen && areaSolved(s, 'farm') === areaMain('farm').length) ctx.ui.area = 'woods';
  const area = ctx.ui.area;
  const current = areaProblem(s, area);
  const progress = current ? s.farm.missions[current.id] : undefined;
  const solvedCount = solvedMainCount(s);
  const flock = outingCandidates(s);
  const last = chickenById(s, s.farm.lastChickenId);
  const missions = MISSIONS.filter((m) => m.area === area);

  const tabs = woods
    ? h(
        'div',
        { class: 'subtabs area-tabs', role: 'tablist' },
        (['farm', 'woods'] as const).map((a) =>
          h('button', { class: a === area ? 'active' : '', role: 'tab', 'aria-selected': a === area ? 'true' : 'false', onclick: () => { areaChosen = true; ctx.ui.area = a; sfx.tap(); ctx.rerender(); } }, a === 'farm' ? 'The farm' : 'The woods', h('span', { class: 'count' }, `${areaSolved(s, a)}/${areaMain(a).length}`)),
        ),
      )
    : null;

  const map = h(
    'div',
    { class: `farm-map ${area}` },
    missions.map((m, i) => {
      const p = s.farm.missions[m.id];
      const state = p?.solvedAt ? 'done' : p ? 'open' : 'locked';
      const isCurrent = current?.id === m.id;
      return h(
        'button',
        { class: `map-stop ${state} ${isCurrent ? 'current' : ''} ${m.optional ? 'optional' : ''}`, type: 'button', onclick: () => showMission(ctx, m), 'aria-label': p ? m.name : 'Unknown problem' },
        // Stops are numbered along the path; what is there stays unknown until a chicken gets that far.
        h('span', { class: 'ico' }, String(i + 1)),
        h('span', { class: 'lbl' }, state === 'locked' ? (isCurrent ? 'next' : '') : m.name),
        state === 'done' ? h('span', { class: 'tick' }, '✓') : null,
        isPinned(s, 'mission', m.id) ? h('span', { class: 'pin-dot', title: 'Pinned' }) : null,
      );
    }),
  );

  const pinButton = (m: MissionDef) => {
    const pinned = isPinned(s, 'mission', m.id);
    return h('button', { class: `btn sm ghost pin ${pinned ? 'on' : ''}`, 'aria-pressed': pinned ? 'true' : 'false', onclick: () => { sfx.tap(); ctx.store.commit((st) => setPin(st, pinned ? null : { kind: 'mission', id: m.id, name: m.name })); } }, pinned ? 'Pinned' : 'Pin');
  };

  let problemCard: HTMLElement;
  if (!current) {
    const nextRoutes = MISSIONS.filter((m) => m.area === area && s.farm.missions[m.id]?.solvedAt && (s.farm.missions[m.id]!.routes.length < m.solutions.length));
    problemCard = h(
      'div',
      { class: 'card problem-card done-all' },
      h('div', { class: 'kicker' }, area === 'farm' ? 'The farm' : 'The woods'),
      h('h2', null, 'Every problem solved.'),
      h('p', { class: 'lede' }, area === 'farm' ? (woods ? 'The farmer has met a chicken at the door and is thinking about it. Round the back of the house, the woods start.' : 'The farm is yours to wander.') : 'The mill is turning again and nobody knows who did it. The woods are yours to wander.'),
      nextRoutes.length ? h('p', { class: 'small', style: { marginTop: '10px' } }, `${nextRoutes.length} problem${nextRoutes.length > 1 ? 's have' : ' has'} a way in nobody has found yet. Open one on the map and try another way.`) : null,
      storyDone(s) ? h('button', { class: 'btn', style: { marginTop: '12px' }, onclick: () => { sfx.tap(); openLastPage(ctx); } }, 'The last page') : null,
    );
  } else if (!progress) {
    const first = solvedCount === 0;
    problemCard = h(
      'div',
      { class: 'card problem-card' },
      h('div', { class: 'kicker' }, first ? 'Where to begin' : 'Next'),
      h('h2', null, first ? 'Something needs doing out there.' : area === 'woods' && areaSolved(s, 'woods') === 0 ? 'Into the woods.' : 'Keep going right.'),
      h('p', { class: 'lede' }, first ? 'Take a chicken out. Walk right. The farm has problems, and every problem has a chicken.' : area === 'woods' && areaSolved(s, 'woods') === 0 ? 'Past the hedge the ground drops into a wood with water in it. Everything here takes two talents at once, and some of it takes two chickens. Take up to three.' : `${areaMain(area).filter((m) => s.farm.missions[m.id]?.solvedAt).at(-1)?.afterword ?? ''} Further right there is more. Nobody has looked yet.`.trim()),
    );
  } else {
    const clues = missionClues(s, current.id);
    const n = areaMain(area).indexOf(current) + 1;
    problemCard = h(
      'div',
      { class: 'card problem-card' },
      h('div', { class: 'problem-top' }, h('div', { class: 'kicker' }, `${area === 'farm' ? 'Farm' : 'Woods'} problem ${n} of ${areaMain(area).length}${current.coop ? ' · takes two' : ''}`), pinButton(current)),
      h('h2', null, current.name),
      h('p', { class: 'lede' }, current.problem),
      // The newest clue is the chicken's own words about what it could not do: lead with it.
      clues.length ? h('blockquote', { class: 'latest-clue' }, h('div', { class: 'label' }, 'Last time out'), CLUE_TEXT[`${current.id}:${clues[clues.length - 1]}`] ?? clues[clues.length - 1]!) : h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Nobody has poked at it properly yet. Clues turn up when a chicken tries something.'),
      clues.length > 1 ? h('div', { class: 'label', style: { marginTop: '10px' } }, 'Also known') : null,
      clues.length > 1 ? h('ul', { class: 'clue-list' }, clues.slice(0, -1).reverse().map((id) => h('li', null, CLUE_TEXT[`${current.id}:${id}`] ?? id))) : null,
      h('div', { class: 'label', style: { marginTop: '12px' } }, `Ways in: ${current.solutions.length}`),
      routeStamps(s, current),
      progress.attempts > 1 ? h('p', { class: 'small muted', style: { marginTop: '8px' } }, `${progress.attempts} outings so far.`) : null,
      h('p', { class: 'think' }, current.coop ? 'Which two chickens could do this together?' : 'What kind of chicken could do this?'),
      clues.length ? h('button', { class: 'btn sm', style: { marginTop: '6px' }, onclick: () => { sfx.select(); ctx.ui.tab = 'breed'; if (!isPinned(s, 'mission', current.id)) ctx.store.commit((st) => setPin(st, { kind: 'mission', id: current.id, name: current.name })); ctx.navigate('breed'); } }, 'Breed for it') : null,
    );
  }

  const lastParty = last && last.status === 'coop' ? last : null;
  const headOut = h(
    'div',
    { class: 'head-out' },
    h('button', { class: 'btn primary big block', disabled: flock.length === 0, onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'explore', area }); } }, area === 'woods' ? 'Head into the woods' : 'Head out'),
    lastParty ? h('button', { class: 'btn block', onclick: () => { sfx.select(); ctx.playAs(lastParty.id, { kind: 'explore', area }); } }, `Go again as ${lastParty.name}`) : null,
    flock.length === 0 ? h('p', { class: 'small muted' }, 'The coop is empty. Adopt or hatch a chicken first.') : null,
  );

  const solvedList = missions.filter((m) => s.farm.missions[m.id]?.solvedAt).sort((a, b) => (s.farm.missions[b.id]!.solvedAt ?? 0) - (s.farm.missions[a.id]!.solvedAt ?? 0));

  return h(
    'div',
    null,
    h('div', { class: 'screen-title' }, h('h1', null, 'The Farm'), h('span', { class: 'meta' }, woods ? `${solvedCount} / ${MAIN_MISSIONS.length} solved` : `${areaSolved(s, 'farm')} / ${areaMain('farm').length} solved`)),
    // New players get the one-line premise and the way into the rules; after that the board is all theirs.
    solvedCount < 2 ? h('p', { class: 'lede' }, 'A problem turns up. You work out what chicken could solve it, breed that chicken, then take it out. ', h('button', { class: 'link', type: 'button', onclick: () => { sfx.tap(); openHowToPlay(); } }, 'How to play')) : null,
    tabs,
    map,
    problemCard,
    headOut,
    jobBoard(ctx),
    solvedList.length ? h('div', { class: 'section-h' }, 'Mission log', h('span', null, 'routes found')) : null,
    ...solvedList.map((m) => {
      const p = s.farm.missions[m.id]!;
      return h(
        'button',
        { class: 'log-mission', type: 'button', onclick: () => showMission(ctx, m) },
        h('div', { class: 'grow' }, h('div', { class: 't' }, m.done), h('div', { class: 'd' }, `${p.chickenName ?? 'A chicken'} · ${timeAgo(p.solvedAt ?? 0)}`), routeStamps(s, m, { small: true })),
        h('div', { class: 'r' }, `${p.routes.length}/${m.solutions.length}`),
      );
    }),
  );
}

// ---------------------------------------------------------------------------
// Job Board and the Daily Job
// ---------------------------------------------------------------------------

/** What a job needs, obstacle by obstacle: "Deep pool: Swim or Long legs". */
function jobNeeds(job: JobDef): HTMLElement {
  return h(
    'ul',
    { class: 'job-needs' },
    job.obstacles.map((o) =>
      h(
        'li',
        null,
        h('span', { class: 'label' }, o.label),
        h(
          'span',
          { class: 'ways' },
          o.ways.flatMap((way, i) => [i > 0 ? h('span', { class: 'or' }, 'or') : null, ...way.map((n, j) => [j > 0 ? h('span', { class: 'or' }, '+') : null, h('span', { class: 'ability' }, h('span', { class: 'n' }, needLabel(n)))]).flat()]),
        ),
      ),
    ),
    job.obstacles.length === 0 ? h('li', null, h('span', { class: 'label' }, 'nothing special'), h('span', { class: 'ways small' }, 'Any chicken can run it.')) : null,
  );
}

const jobCombos = (job: JobDef) => provableNeeds(job.obstacles).map((x) => x.needs).slice(0, 4);

function starText(n: number) {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function whoCan(s: GameState, job: JobDef): Chicken[] {
  return outingCandidates(s).filter((c) => chickenCanDo(job, abilitiesOfChicken(c)));
}

function jobBoard(ctx: Ctx): HTMLElement | null {
  const s = ctx.state;
  // The board goes up once the first problem is solved: by then the player knows how to move.
  if (!s.farm.missions.breakfast?.solvedAt) return null;
  const day = dayKey();
  let jobs: JobDef[];
  let daily: JobDef;
  try {
    jobs = todaysBoard(s, day);
    daily = todaysDaily(day);
  } catch (err) {
    console.error(err);
    return null;
  }
  const pinJob = (job: JobDef) => {
    const pinned = isPinned(s, 'job', job.id);
    return h('button', { class: `btn sm ghost pin ${pinned ? 'on' : ''}`, 'aria-pressed': pinned ? 'true' : 'false', onclick: () => { sfx.tap(); ctx.store.commit((st) => setPin(st, pinned ? null : { kind: 'job', id: job.id, name: job.name, needs: jobCombos(job) })); } }, pinned ? 'Pinned' : 'Pin');
  };
  const attempt = dailyAttempted(s, day);
  const dailyCan = whoCan(s, daily);
  const dailyCard = h(
    'div',
    { class: 'card daily-card' },
    h('div', { class: 'problem-top' }, h('div', { class: 'kicker' }, `Daily Job #${dailyNumber(day)}`), pinJob(daily)),
    h('h3', null, daily.name),
    h('p', { class: 'small muted' }, `Par ${formatTime(daily.par)} · ${daily.corn} corn · the same course for every player`),
    jobNeeds(daily),
    attempt
      ? h(
          'div',
          { class: 'daily-result' },
          h('div', { class: 'job-line' }, h('span', { class: 'stars' }, starText(attempt.stars)), h('span', null, attempt.time !== null ? formatTime(attempt.time) : 'did not finish'), h('span', { class: 'muted' }, attempt.chickenName)),
          h('pre', { class: 'share-grid' }, shareText(attempt, outingCandidates(s).find((c) => c.name === attempt.chickenName) ?? null)),
          h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: (e: Event) => void copyText(shareText(attempt, outingCandidates(s).find((c) => c.name === attempt.chickenName) ?? null), e.currentTarget as HTMLButtonElement) }, 'Copy result'), h('button', { class: 'btn', onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'job', jobId: daily.id, daily: true }); } }, 'Practice')),
          h('p', { class: 'small muted' }, 'A new Daily Job at midnight, UTC.'),
        )
      : dailyCan.length
        ? h(
            'div',
            { class: 'daily-result' },
            h('p', { class: 'small' }, `One scored run, and the clock starts when you do. ${dailyCan.length === 1 ? `${dailyCan[0]!.name} can do it.` : `${dailyCan.length} of your chickens can do it.`}`),
            h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'job', jobId: daily.id, daily: true }); } }, 'Take the scored run')),
          )
        : h('div', { class: 'daily-result' }, h('p', { class: 'small muted' }, 'Nobody in the coop can do this one yet. It is up until midnight, UTC.')),
  );

  const rows = jobs.map((job) => {
    const r = s.jobs.results[job.id];
    const can = whoCan(s, job);
    const tier = job.tier === 'easy' ? 'anyone' : job.tier === 'single' ? 'one talent' : 'two talents';
    return h(
      'div',
      { class: `job-row ${r?.stars === 3 ? 'done' : ''}` },
      h(
        'div',
        { class: 'job-head' },
        h('div', { class: 'grow' }, h('div', { class: 't' }, job.name), h('div', { class: 'sub' }, `${tier} · par ${formatTime(job.par)} · ${job.corn} corn`)),
        h('div', { class: 'stars', 'aria-label': `${r?.stars ?? 0} of 3 stars` }, starText(r?.stars ?? 0)),
      ),
      jobNeeds(job),
      h(
        'div',
        { class: 'job-foot' },
        h('span', { class: 'small muted grow' }, r?.best ? `Best ${formatTime(r.best)} by ${r.chickenName}` : can.length ? `${can.length === 1 ? `${can[0]!.name} can` : `${can.length} chickens can`} run it` : 'Nobody can run it yet'),
        pinJob(job),
        can.length ? h('button', { class: 'btn sm primary', onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'job', jobId: job.id, daily: false }); } }, r ? 'Run again' : 'Run') : null,
      ),
    );
  });

  return h(
    'section',
    { class: 'job-board', 'aria-label': 'Job Board' },
    h('div', { class: 'section-h' }, 'Job Board', h('span', null, `${JOB_STAR_PAY} corn a star`)),
    dailyCard,
    h('div', { class: 'job-list' }, rows),
  );
}

async function copyText(text: string, btn: HTMLButtonElement) {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Select and copy';
    const pre = btn.closest('.daily-result')?.querySelector('.share-grid');
    if (pre) {
      const range = document.createRange();
      range.selectNodeContents(pre);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    }
  }
  sfx.select();
}

// ---------------------------------------------------------------------------
// One problem, in full
// ---------------------------------------------------------------------------

export function showMission(ctx: Ctx, m: MissionDef) {
  const s = ctx.state;
  const p = s.farm.missions[m.id];
  const clues = missionClues(s, m.id);
  const who = p?.chickenId ? chickenById(s, p.chickenId) : null;
  const missing = p?.solvedAt ? m.solutions.filter((x) => !p.routes.includes(x.method)) : [];
  const pinned = isPinned(s, 'mission', m.id);
  openModal(p ? m.name : 'Not found yet', (close) =>
    h(
      'div',
      null,
      !p ? h('p', { class: 'lede' }, 'Nobody has got this far. Take a chicken out and keep going right.') : h('p', { class: 'lede' }, m.problem),
      p
        ? h('div', { class: 'stamp-block' }, h('div', { class: 'label' }, `Ways in: ${p.routes.length} of ${m.solutions.length} found${p.allRoutesAt ? ', bonus paid' : ''}`), routeStamps(s, m))
        : null,
      p?.solvedAt
        ? h('div', { class: 'notice' }, h('b', null, `Mission complete: ${m.done} `), `${p.chickenName ?? 'A chicken'}: ${m.solutions.find((x) => x.method === p.method)?.label.toLowerCase() ?? 'found a way'}. ${m.afterword}`)
        : null,
      clues.length ? h('div', { class: 'section-h' }, 'What we know') : null,
      clues.length ? h('ul', { class: 'clue-list' }, clues.map((id) => h('li', null, CLUE_TEXT[`${m.id}:${id}`] ?? id))) : null,
      p?.solvedAt
        ? h(
            'div',
            null,
            h('div', { class: 'section-h' }, 'Ways in'),
            h('p', { class: 'small muted' }, missing.length ? `Find every way in for a bonus of ${Math.round(m.reward / 2)} corn.` : 'Every way in, found.'),
            h('ul', { class: 'clue-list' }, m.solutions.map((x) => h('li', { class: p.routes.includes(x.method) ? 'used' : '' }, `${x.label} (${x.stamp})`, p.routes.includes(x.method) ? ' ✓' : ''))),
          )
        : null,
      who ? h('button', { class: 'btn sm', style: { marginTop: '8px' }, onclick: () => { close(); ctx.showChicken(who.id); } }, `See ${who.name}`) : null,
      p
        ? h(
            'div',
            { class: 'btn-row', style: { marginTop: '12px' } },
            !p.solvedAt ? h('button', { class: 'btn primary', onclick: () => { close(); ctx.chooseOuting({ kind: 'explore', area: m.area }); } }, 'Head out') : null,
            p.solvedAt && missing.length ? h('button', { class: 'btn primary', onclick: () => { close(); ctx.chooseOuting({ kind: 'explore', area: m.area, replay: m.id }); } }, 'Try another way') : null,
            missing.length || !p.solvedAt ? h('button', { class: `btn ${pinned ? '' : 'ghost'}`, 'aria-pressed': pinned ? 'true' : 'false', onclick: () => { ctx.store.commit((st) => setPin(st, pinned ? null : { kind: 'mission', id: m.id, name: m.name })); close(); toast(pinned ? 'Unpinned.' : `Pinned: ${m.name}. The breeding pen will aim for it.`); } }, pinned ? 'Unpin' : 'Pin') : null,
          )
        : null,
    ),
  );
}

// ---------------------------------------------------------------------------
// Who goes out
// ---------------------------------------------------------------------------

/**
 * Pick the party. Exploring, up to three chickens can go (the first one
 * picked starts in control). A job is a solo run. Rows show what each
 * chicken can do, never what the problem needs.
 */
export function openOutingPicker(ctx: Ctx, plan?: OutingPlan) {
  const s = ctx.state;
  const how: OutingPlan = plan ?? { kind: 'explore', area: ctx.ui.area };
  const list = [...outingCandidates(s)].sort((a, b) => (a.id === s.farm.lastChickenId ? -1 : b.id === s.farm.lastChickenId ? 1 : 0) || (a.favorite === b.favorite ? b.born - a.born : a.favorite ? -1 : 1));
  if (how.kind === 'job') return openJobPicker(ctx, how, list);
  const replay = how.replay ? MISSION_BY_ID[how.replay] : null;
  const party: string[] = s.farm.lastChickenId && list.some((c) => c.id === s.farm.lastChickenId) ? [s.farm.lastChickenId] : list[0] ? [list[0].id] : [];
  const problem = replay ?? areaProblem(s, how.area);
  openModal(replay ? 'Try another way' : 'Who goes out?', (close) => {
    const go = h('button', { class: 'btn primary big block' }, '');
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
      const names = party.map((id) => chickenById(s, id)?.name ?? '?');
      go.disabled = party.length === 0;
      go.textContent = party.length === 0 ? 'Pick a chicken' : party.length === 1 ? `Head out with ${names[0]}` : `Head out, ${party.length} together`;
      go.setAttribute('aria-label', party.length ? `Head out with ${names.join(', ')}` : 'Pick a chicken');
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
      h('p', { class: 'lede' }, replay ? `${replay.name}, again. Its doors are shut, the corn stays picked up, and a new route gets a new stamp.` : problem && s.farm.missions[problem.id] ? `The problem: ${problem.name.toLowerCase()}. Take up to three: the one who leads starts in control, the others wait where you leave them.` : 'Pick who goes. Take up to three: the one who leads starts in control, the others wait where you leave them.'),
      list.length === 0 ? h('div', { class: 'empty' }, 'Nobody is in the coop.') : null,
      h(
        'div',
        { class: 'pick-list' },
        list.map((c) => {
          const row = outingRow(ctx, c, h('button', { class: 'btn take', type: 'button', onclick: () => toggle(c.id) }, 'Take'));
          row.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            toggle(c.id);
          });
          rows.set(c.id, row);
          return row;
        }),
      ),
      h('div', { class: 'picker-foot' }, go),
    );
    refresh();
    return body;
  }, { wide: true });
}

function openJobPicker(ctx: Ctx, plan: Extract<OutingPlan, { kind: 'job' }>, list: Chicken[]) {
  const s = ctx.state;
  const job = plan.daily ? todaysDaily() : todaysBoard(s).find((j) => j.id === plan.jobId);
  if (!job) return;
  const scored = plan.daily && !dailyAttempted(s);
  const sorted = [...list].sort((a, b) => Number(chickenCanDo(job, abilitiesOfChicken(b))) - Number(chickenCanDo(job, abilitiesOfChicken(a))));
  openModal(scored ? 'The scored run' : 'Who runs it?', (close) =>
    h(
      'div',
      null,
      h('p', { class: 'lede' }, `${job.name}: par ${formatTime(job.par)}, ${job.corn} corn on the course. ${scored ? 'One scored run today, and it counts from the moment you start.' : 'Jobs are run alone.'}`),
      jobNeeds(job),
      h(
        'div',
        { class: 'pick-list', style: { marginTop: '12px' } },
        sorted.map((c) => {
          const ok = chickenCanDo(job, abilitiesOfChicken(c));
          const btn = h('button', { class: `btn ${ok ? 'primary' : ''}`, onclick: () => { sfx.select(); close(); ctx.playAs(c.id, plan); } }, 'Run');
          const row = outingRow(ctx, c, btn, ok ? h('span', { class: 'fit yes' }, 'can do it') : h('span', { class: 'fit' }, 'missing a talent'));
          return row;
        }),
      ),
    ),
    { wide: true },
  );
}

function outingRow(ctx: Ctx, c: Chicken, action: HTMLElement, note?: Child): HTMLElement {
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
      abilityBadgeRow(a, { max: 7, onClick: (def) => showAbilityInfo(def), empty: 'No special talents yet. Good for poking at a problem to see what it needs.' }),
      h('div', { class: 'tags' }, notableTraits(view, 2).map((t) => traitChip(t))),
    ),
    action,
  );
}

export { MISSION_BY_ID };
