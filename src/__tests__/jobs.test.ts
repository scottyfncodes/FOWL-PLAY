import { describe, expect, it } from 'vitest';
import { boardJobs, chickenCanDo, dailyJob, dailyNumber, dayKey, generateJob, layCourse, runBot, starsFor, type ObstacleKind } from '../farm/jobs';
import { designFor } from '../genetics/design';
import { createRng } from '../core/rng';
import { ab } from './farmHarness';

const KINDS: ObstacleKind[] = ['hedge', 'pool', 'shallows', 'chasm', 'cliff', 'soil', 'fence', 'plate', 'board', 'fox', 'sleeper'];

describe('job obstacles', () => {
  for (const kind of KINDS) {
    it(`${kind}: every listed way works for a bred chicken, and an ordinary hen cannot get past`, () => {
      const { level, obstacles } = layCourse(`t-${kind}`, createRng(kind), [kind], 0);
      for (const way of obstacles[0]!.ways) {
        const d = designFor(way);
        expect(d, `${kind}: ${way.join('+')}`).not.toBeNull();
        const run = runBot(level, d!.abilities);
        expect(run.finished, `${kind}: ${way.join('+')}`).toBe(true);
      }
      const plain = runBot(level, ab({ weight: 3, jump: 2, speed: 2, strength: 1 }), 30);
      expect(plain.finished, `${kind} let a plain hen through`).toBe(false);
    });
  }
});

describe('the generator', () => {
  it('posts only jobs a bred chicken has actually finished, with every piece of corn, inside par (300 jobs)', () => {
    for (let i = 0; i < 100; i++) {
      for (const tier of ['easy', 'single', 'combo'] as const) {
        const job = generateJob(`farm${i}`, tier);
        const d = designFor(job.provedWith);
        expect(d, job.id).not.toBeNull();
        const run = runBot(job.level, d!.abilities);
        expect(run.finished, job.id).toBe(true);
        expect(run.corn, job.id).toBe(job.corn);
        expect(run.time, job.id).toBeLessThanOrEqual(job.par);
        expect(chickenCanDo(job, d!.abilities), job.id).toBe(true);
        expect(job.obstacles.length).toBe(tier === 'easy' ? 0 : tier === 'single' ? 1 : 2);
        expect(job.corn).toBeGreaterThanOrEqual(4);
      }
    }
  }, 30_000); // 300 played courses: close to the default limit on a busy machine
  it('never asks for something genetics forbids', () => {
    // A tiny strongman or a heavy glider cannot be designed, so no job may need one.
    expect(designFor(['tiny', 'strength>=3'])).toBeNull();
    expect(designFor(['heavy', 'glide'])).toBeNull();
    for (let i = 0; i < 200; i++) {
      const job = generateJob(`combo${i}`, 'combo');
      expect(designFor(job.provedWith), job.id).not.toBeNull();
    }
  });
  it('is deterministic: the same seed always lays the same course', () => {
    const a = generateJob('same', 'combo');
    const b = generateJob('same', 'combo');
    expect(JSON.stringify(a.level)).toBe(JSON.stringify(b.level));
    expect(a.par).toBe(b.par);
  });
  it('an easy job can be finished by any ordinary hen', () => {
    for (let i = 0; i < 20; i++) {
      const job = generateJob(`easy${i}`, 'easy');
      expect(runBot(job.level, ab({ weight: 4, jump: 2, speed: 2, strength: 2 })).finished, job.id).toBe(true);
    }
  });
});

describe('the board and the Daily Job', () => {
  it('three jobs a day per farm, different from day to day', () => {
    const today = boardJobs('farmA', '2026-12-11');
    expect(today.map((j) => j.tier)).toEqual(['easy', 'single', 'combo']);
    const tomorrow = boardJobs('farmA', '2026-12-12');
    expect(today.map((j) => j.id)).not.toEqual(tomorrow.map((j) => j.id));
    expect(boardJobs('farmB', '2026-12-11').map((j) => j.id)).not.toEqual(today.map((j) => j.id));
  });
  it('the Daily Job is the same for everybody on the same day', () => {
    expect(dailyJob('2026-12-11').id).toBe(dailyJob('2026-12-11').id);
    expect(dailyJob('2026-12-11').id).not.toBe(dailyJob('2026-12-12').id);
    expect(dayKey(Date.parse('2026-12-11T23:59:00Z'))).toBe('2026-12-11');
    expect(dailyNumber('2026-12-01')).toBe(1);
    expect(dailyNumber('2026-12-11')).toBe(11);
  });
  it('stars: one for finishing, one under par, one for all the corn', () => {
    const job = generateJob('stars', 'single');
    expect(starsFor(job, job.par + 5, 0)).toBe(1);
    expect(starsFor(job, job.par, 0)).toBe(2);
    expect(starsFor(job, job.par - 1, job.corn)).toBe(3);
    expect(starsFor(job, job.par + 1, job.corn)).toBe(2);
  });
});
