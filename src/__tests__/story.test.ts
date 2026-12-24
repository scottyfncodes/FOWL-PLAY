import { describe, expect, it } from 'vitest';
import { startNewGame, pickSecondChicken, coopChickens, sendToMeadow } from '../state/game';
import { applyFarmEvent, emptyOutingReport } from '../state/farm';
import { MAIN_MISSIONS, MISSIONS } from '../farm/missions';
import { WOODS_LEVEL } from '../farm/woods';
import { storyDone, storyOf } from '../state/story';
import type { GameState } from '../state/types';

const game = () => {
  const s = startNewGame(7);
  pickSecondChicken(s, s.hatchery.offers[0]!.id);
  return s;
};

function solve(s: GameState, ids: string[]) {
  const coop = coopChickens(s);
  ids.forEach((id, i) => {
    const m = MISSIONS.find((x) => x.id === id)!;
    const who = coop[i % coop.length]!;
    const r = emptyOutingReport();
    applyFarmEvent(s, { type: 'missionDiscovered', mission: id }, who, r);
    applyFarmEvent(s, { type: 'missionSolved', mission: id, method: m.solutions[0]!.method }, who, r);
  });
}

describe('the last page', () => {
  it('opens only when every main problem is solved, and the mill is the last of them', () => {
    const s = game();
    expect(storyDone(s)).toBe(false);
    solve(s, MAIN_MISSIONS.slice(0, -1).map((m) => m.id));
    expect(storyDone(s)).toBe(false);
    expect(MAIN_MISSIONS[MAIN_MISSIONS.length - 1]!.id).toBe('mill');
    solve(s, ['mill']);
    expect(storyDone(s)).toBe(true);
  });

  it('records who got past each problem and how, in order, from the save', () => {
    const s = game();
    solve(s, MAIN_MISSIONS.map((m) => m.id));
    const story = storyOf(s);
    expect(story.lines.map((l) => l.id)).toEqual(MAIN_MISSIONS.map((m) => m.id));
    const [a, b] = coopChickens(s);
    expect(story.lines[0]).toMatchObject({ name: 'The Last Sack', chickenName: a!.name, chickenId: a!.id, how: 'hopped up and pecked it open', team: false });
    expect(story.lines[1]!.chickenName).toBe(b!.name);
    // a way that took a party says so
    expect(story.lines.find((l) => l.id === 'weir')!.team).toBe(true);
    // no line reads as a sentence fragment starting with a capital
    for (const l of story.lines) expect(l.how.charAt(0)).toBe(l.how.charAt(0).toLowerCase());
  });

  it('keeps the name of a chicken who has left the book, without a portrait', () => {
    const s = game();
    solve(s, ['breakfast']);
    const who = coopChickens(s)[0]!;
    s.chickens = s.chickens.filter((c) => c.id !== who.id);
    expect(storyOf(s).lines[0]).toMatchObject({ chickenName: who.name, chickenId: null });
    // a chicken retired to the meadow is still in the book
    const t = game();
    solve(t, ['breakfast']);
    sendToMeadow(t, coopChickens(t)[1]!.id);
    expect(storyOf(t).lines[0]!.chickenId).toBe(coopChickens(t)[0]!.id);
  });

  it('counts only what has happened', () => {
    const s = game();
    solve(s, ['breakfast']);
    const labels = storyOf(s).tally.map((t) => t.label);
    expect(labels).toContain('chickens in the book');
    expect(labels).not.toContain('eggs hatched');
    expect(labels).not.toContain('generations');
    expect(labels).not.toContain('jobs run');
    const ways = storyOf(s).tally.find((t) => t.label === 'ways in found')!.value;
    expect(ways).toBe(`1 of ${MISSIONS.reduce((n, m) => n + m.solutions.length, 0)}`);
    solve(s, MAIN_MISSIONS.map((m) => m.id));
    expect(storyOf(s).waysLeft).toBe(MISSIONS.filter((m) => !m.optional && m.solutions.length > 1).length);
  });
});

describe('the mill', () => {
  it('stands in the Woods as scenery behind the race, where the last lever is', () => {
    const mill = WOODS_LEVEL.props.filter((p) => p.type === 'mill');
    expect(mill).toHaveLength(1);
    const lever = WOODS_LEVEL.entities.find((e) => e.kind === 'target' && e.id === 'millLever')!;
    expect(Math.abs(lever.x - mill[0]!.x)).toBeLessThan(260);
    // the wheel turns on the flag the lever sets
    expect(lever.kind === 'target' && lever.sets).toContain('race');
  });
});
