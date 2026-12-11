import type { Chicken } from '../chickens/chicken';
import { ancestryLabel } from '../chickens/chicken';
import { JOB_STAR_PAY, boardJobs, dailyJob, dailyNumber, dayKey, starsFor, type JobDef } from '../farm/jobs';
import { warmEggs } from './game';
import type { DailyMark, DailyResult, GameState, Pin } from './types';

/**
 * Job Board rules for the save: what a run is worth, the one scored Daily
 * attempt, and the Agility Trial score built from a chicken's best runs.
 * The courses themselves are generated (and proved) in farm/jobs.
 */

/** The farm's own seed: stable for a save, different between saves. */
export const farmSeed = (s: GameState) => `farm-${s.createdAt}`;

const boardCache = new Map<string, JobDef[]>();
const dailyCache = new Map<string, JobDef>();

/** Today's three Job Board courses for this farm. */
export function todaysBoard(s: GameState, day = dayKey()): JobDef[] {
  const key = `${farmSeed(s)}:${day}`;
  let jobs = boardCache.get(key);
  if (!jobs) {
    jobs = boardJobs(farmSeed(s), day);
    boardCache.set(key, jobs);
  }
  return jobs;
}

/** Today's Daily Job: the same course for every player. */
export function todaysDaily(day = dayKey()): JobDef {
  let job = dailyCache.get(day);
  if (!job) {
    job = dailyJob(day);
    dailyCache.set(day, job);
  }
  return job;
}

export function findJob(s: GameState, id: string, day = dayKey()): JobDef | null {
  const daily = todaysDaily(day);
  if (daily.id === id) return daily;
  return todaysBoard(s, day).find((j) => j.id === id) ?? null;
}

export interface RunOutcome {
  finished: boolean;
  time: number;
  /** Corn pieces picked up on the course. */
  corn: number;
  /** One mark per obstacle (see DailyMark). */
  marks: DailyMark[];
}

export interface RunReport {
  stars: number;
  /** Stars beyond the previous best: the ones that pay. */
  newStars: number;
  /** Star pay plus a kernel for each piece of corn picked up. */
  pay: number;
  bestTime: boolean;
  eggsWarmed: number;
  /** True when this run was the Daily's one scored attempt. */
  scored: boolean;
}

/** The scored Daily attempt counts from the moment it starts: quitting is a result too. */
export function startDaily(s: GameState, job: JobDef, chicken: Chicken, day = dayKey()): boolean {
  if (s.jobs.daily[day]) return false;
  s.jobs.daily[day] = { no: dailyNumber(day), jobId: job.id, finished: false, stars: 0, time: null, par: job.par, chickenName: chicken.name, marks: job.obstacles.map(() => 'miss'), at: Date.now() };
  return true;
}

export function dailyAttempted(s: GameState, day = dayKey()): DailyResult | null {
  return s.jobs.daily[day] ?? null;
}

/**
 * Record a run. Board jobs pay JOB_STAR_PAY for every star beyond your best;
 * the Daily pays for its stars once, on the scored attempt. The corn picked
 * up on the course is paid on every run, so there is always a way to earn feed. Any finished run
 * warms the incubator and counts towards the chicken's Agility Trial.
 */
export function recordJobRun(s: GameState, job: JobDef, chicken: Chicken, out: RunOutcome, opts: { daily: boolean; scored: boolean; day?: string }): RunReport {
  const now = Date.now();
  const day = opts.day ?? dayKey();
  const stars = out.finished ? starsFor(job, out.time, out.corn) : 0;
  const report: RunReport = { stars, newStars: 0, pay: 0, bestTime: false, eggsWarmed: 0, scored: false };
  if (out.finished) {
    s.jobs.done += 1;
    report.eggsWarmed = warmEggs(s);
    const runs = (s.jobs.runs[chicken.id] ??= {});
    const prev = runs[job.id];
    if (!prev || out.time < prev.time) runs[job.id] = { time: Math.round(out.time * 100) / 100, par: job.par, at: now };
  }
  // Every piece of corn picked up on a course is yours, every run: the floor under the star pay.
  const pickings = out.corn;
  if (opts.daily) {
    if (opts.scored) {
      report.scored = true;
      s.jobs.daily[day] = { no: dailyNumber(day), jobId: job.id, finished: out.finished, stars, time: out.finished ? Math.round(out.time * 10) / 10 : null, par: job.par, chickenName: chicken.name, marks: out.marks, at: now };
      report.newStars = stars;
      report.pay = stars * JOB_STAR_PAY;
    }
  } else {
    const prev = s.jobs.results[job.id];
    const before = prev?.stars ?? 0;
    report.newStars = Math.max(0, stars - before);
    report.pay = report.newStars * JOB_STAR_PAY;
    report.bestTime = out.finished && (!prev || prev.best === null || out.time < prev.best);
    if (out.finished) {
      s.jobs.results[job.id] = {
        name: job.name,
        stars: Math.max(before, stars),
        best: report.bestTime ? Math.round(out.time * 10) / 10 : prev?.best ?? null,
        par: job.par,
        chickenId: report.bestTime ? chicken.id : prev?.chickenId ?? chicken.id,
        chickenName: report.bestTime ? chicken.name : prev?.chickenName ?? chicken.name,
        at: now,
      };
      pruneResults(s);
    }
  }
  report.pay += pickings;
  if (report.pay > 0) {
    s.corn += report.pay;
    s.log.push({ kind: 'job', refId: job.name, chickenId: chicken.id, at: now, corn: report.pay });
    if (s.log.length > 100) s.log.splice(0, s.log.length - 100);
  }
  return report;
}

/** Old days' board results are only history; keep the save small. */
function pruneResults(s: GameState) {
  const entries = Object.entries(s.jobs.results);
  if (entries.length <= 60) return;
  entries.sort((a, b) => b[1].at - a[1].at);
  s.jobs.results = Object.fromEntries(entries.slice(0, 60));
}

/**
 * Agility Trial score, 0..100: the mean of this chicken's three best runs as
 * a fraction of par (missing runs count as nothing), so three runs right on
 * par score 70 and only beating par on three courses wins gold.
 */
export function agilityScore(s: GameState, chickenId: string): number {
  const runs = Object.values(s.jobs.runs[chickenId] ?? {});
  const ratios = runs.map((r) => Math.min(1.4, r.par / Math.max(1, r.time))).sort((a, b) => b - a);
  const top = ratios.slice(0, 3);
  while (top.length < 3) top.push(0);
  return Math.round(((top[0]! + top[1]! + top[2]!) / 3) * 70);
}

export const agilityRuns = (s: GameState, chickenId: string) => Object.keys(s.jobs.runs[chickenId] ?? {}).length;

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const sec = t - m * 60;
  return `${m}:${sec.toFixed(1).padStart(4, '0')}`;
}

const MARK: Record<DailyMark, string> = { clean: '🟩', slow: '🟨', miss: '🟥' };

/** The copyable result, in the style of a daily puzzle. */
export function shareText(r: DailyResult, chicken: Chicken | null): string {
  const stars = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  const time = r.time !== null ? `${formatTime(r.time)} (par ${formatTime(r.par)})` : 'did not finish';
  const who = chicken ? `${chicken.name}, ${ancestryLabel(chicken)}` : r.chickenName;
  return [`Fowl Play Daily #${r.no}`, `${stars} ${time}`, r.marks.map((m) => MARK[m]).join(''), who, 'scottyfncodes.github.io/FOWL-PLAY'].join('\n');
}

export function setPin(s: GameState, pin: Pin | null) {
  s.pin = pin;
}

export const isPinned = (s: GameState, kind: Pin['kind'], id: string) => s.pin?.kind === kind && s.pin.id === id;
