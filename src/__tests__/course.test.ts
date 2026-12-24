import { describe, expect, it } from 'vitest';
import { MAIN_MISSIONS, MISSIONS, routeWords, routeWorks, stopNumber } from '../farm/missions';
import { POSTS } from '../farm/signs';
import { designFor, meets, needLabel } from '../genetics/design';
import { ABILITIES } from '../genetics/abilities';
import { FARM_LEVEL } from '../farm/level';
import { WOODS_LEVEL } from '../farm/woods';
import { ab } from './farmHarness';

/** What the course page and the signs promise has to be what the world does. */
describe('the course says what each obstacle is and needs', () => {
  it('every obstacle has a plain description, a job to do and an instruction for every way past', () => {
    for (const m of MISSIONS) {
      expect(m.barrier.length, m.id).toBeGreaterThan(10);
      expect(m.task.length, m.id).toBeGreaterThan(10);
      for (const sol of m.solutions) expect(sol.how, `${m.id}/${sol.method}`).toMatch(/^[A-Z].*[^.]$/);
    }
    expect(MAIN_MISSIONS.map(stopNumber)).toEqual(MAIN_MISSIONS.map((_, i) => `${i + 1} of ${MAIN_MISSIONS.length}`));
  });

  it('a chicken bred to any listed combination really can take that way', () => {
    for (const m of MISSIONS) {
      for (const sol of m.solutions) {
        if (sol.team) continue;
        expect(sol.ways?.length, `${m.id}/${sol.method} lists what it needs`).toBeGreaterThan(0);
        for (const way of sol.ways!) {
          if (!way.length) continue;
          // the designer never draws up a fierce bird: that temper comes only from the breeds that have it
          const bird = way.includes('aggressive') ? { abilities: ab({ aggressive: true }) } : designFor(way);
          expect(bird, `${m.id}: ${way.join(' + ')} can be bred`).not.toBeNull();
          expect(routeWorks(sol, [bird!.abilities]), `${m.id}: ${way.join(' + ')}`).toBe(true);
        }
      }
    }
  });

  it('a need is written with the same word as the green tag on the chicken', () => {
    const tags = ABILITIES.map((a) => a.short);
    for (const sol of MISSIONS.flatMap((m) => m.solutions)) {
      for (const need of (sol.ways ?? sol.roles ?? []).flat()) {
        if (need === 'weight>=1') continue; // "Not tiny": the absence of a tag
        expect(tags, need).toContain(needLabel(need).replace(/ \d+$/, ''));
      }
      expect(routeWords(sol)).not.toMatch(/[A-Z]?[a-z]+[A-Z]|>=/);
    }
    expect(meets(designFor(['weight>=1'])!.abilities, 'weight>=1')).toBe(true);
  });

  it('signs stand in the right level and only name ways that exist', () => {
    for (const m of MISSIONS) {
      const post = POSTS[m.id];
      expect(post, m.id).toBeDefined();
      const level = m.area === 'woods' ? WOODS_LEVEL : FARM_LEVEL;
      for (const sign of post!.signs) {
        const sol = m.solutions.find((x) => x.method === sign.method);
        expect(sol, `${m.id}/${sign.method}`).toBeDefined();
        if (sign.role !== undefined) expect(sol!.roles?.[sign.role]).toBeDefined();
        expect(sign.x).toBeGreaterThan(0);
        expect(sign.x).toBeLessThan(level.width);
      }
    }
  });
});
