import { h } from '../dom';
import { backLink, openModal } from '../components';
import type { Chicken } from '../../chickens/chicken';
import type { Ctx } from '../ctx';
import { abilitiesOfChicken, outingCandidates } from '../../state/farm';
import { dailyAttempted, formatTime, setPin, shareText, todaysBoard, todaysDaily } from '../../state/jobs';
import { chickenCanDo, dailyNumber, dayKey, JOB_STAR_PAY, provableNeeds, type JobDef } from '../../farm/jobs';
import { needLabel } from '../../genetics/design';
import { sfx } from '../../audio/sfx';
import type { OutingPlan } from '../../farm/play';
import type { GameState } from '../../state/types';
import { outingRow } from './farm';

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

export function renderJobs(ctx: Ctx): HTMLElement {
  const s = ctx.state;
  const day = dayKey();
  let jobs: JobDef[];
  let daily: JobDef;
  try {
    jobs = todaysBoard(s, day);
    daily = todaysDaily(day);
  } catch (err) {
    console.error(err);
    return h('div', null, backLink(ctx, 'farm', 'The course'), h('div', { class: 'empty' }, 'No jobs up today.'));
  }
  const breedFor = (job: JobDef, primary = false) =>
    h('button', { class: `btn sm ${primary ? 'primary' : ''}`, onclick: () => { sfx.select(); ctx.ui.parentA = ctx.ui.parentB = null; ctx.store.commit((st) => setPin(st, { kind: 'job', id: job.id, name: job.name, needs: jobCombos(job) })); ctx.navigate('breed'); } }, 'Breed for it');
  const attempt = dailyAttempted(s, day);
  const dailyCan = whoCan(s, daily);
  const dailyCard = h(
    'div',
    { class: 'card daily-card' },
    h('div', { class: 'kicker' }, `daily job no. ${dailyNumber(day)}`),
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
        : h('div', { class: 'daily-result' }, h('p', { class: 'small muted' }, 'Nobody in the flock can do this one yet. It is up until midnight, UTC.'), h('div', { class: 'btn-row' }, breedFor(daily))),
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
        can.length ? h('button', { class: 'btn sm primary', onclick: () => { sfx.select(); ctx.chooseOuting({ kind: 'job', jobId: job.id, daily: false }); } }, r ? 'Run again' : 'Run') : breedFor(job),
      ),
    );
  });

  return h(
    'div',
    null,
    backLink(ctx, 'farm', 'The course'),
    h('div', { class: 'screen-title' }, h('h1', null, 'Odd Jobs'), h('span', { class: 'meta' }, `${JOB_STAR_PAY} corn a star`)),
    h('p', { class: 'lede' }, 'Short courses with nothing to do with the mill. They pay corn, and corn feeds a clutch. New ones every day.'),
    h('div', { class: 'job-list' }, rows),
    dailyCard,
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

/** Who runs a job: those who can do it first. */
export function openJobPicker(ctx: Ctx, plan: Extract<OutingPlan, { kind: 'job' }>) {
  const s = ctx.state;
  const list = outingCandidates(s);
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
