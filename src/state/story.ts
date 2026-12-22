import { MAIN_MISSIONS, MISSIONS } from '../farm/missions';
import type { GameState } from './types';

/**
 * The story of this save, for the last page of the stud book: which chicken
 * got past each problem and how, and what the flock amounts to. Everything
 * here is read from the save; nothing is invented for a flock that has not done it.
 */

export interface StoryLine {
  id: string;
  /** "The Garden Gate" */
  name: string;
  /** "Ada" */
  chickenName: string;
  /** Still in the flock (coop or meadow), so the page can draw them. */
  chickenId: string | null;
  /** "squeezed through the gap" */
  how: string;
  /** The way took more than one chicken; `how` then describes the party, and this chicken led it. */
  team: boolean;
}

export interface Story {
  lines: StoryLine[];
  /** Short typed facts: label and value. Only what has happened. */
  tally: { label: string; value: string }[];
  /** Problems that still have a way in nobody has found. */
  waysLeft: number;
}

/** Every main problem is solved: the last page can be read. */
export const storyDone = (s: GameState): boolean => MAIN_MISSIONS.every((m) => !!s.farm.missions[m.id]?.solvedAt);

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function storyOf(s: GameState): Story {
  const lines: StoryLine[] = [];
  for (const m of MAIN_MISSIONS) {
    const p = s.farm.missions[m.id];
    if (!p?.solvedAt) continue;
    const sol = m.solutions.find((x) => x.method === p.method);
    lines.push({
      id: m.id,
      name: m.name,
      chickenName: p.chickenName ?? 'A chicken',
      chickenId: s.chickens.some((c) => c.id === p.chickenId) ? p.chickenId ?? null : null,
      how: sol ? lower(sol.label) : 'found a way',
      team: !!sol?.team,
    });
  }
  const solved = MISSIONS.filter((m) => s.farm.missions[m.id]?.solvedAt);
  const waysFound = solved.reduce((n, m) => n + s.farm.missions[m.id]!.routes.length, 0);
  const waysAll = MISSIONS.reduce((n, m) => n + m.solutions.length, 0);
  const deepest = s.chickens.reduce((n, c) => Math.max(n, c.generation), 1);
  const solvers = new Set(lines.map((l) => l.chickenName)).size;
  const tally: Story['tally'] = [];
  tally.push({ label: 'chickens in the book', value: String(s.chickens.length) });
  if (s.stats.hatches > 0) tally.push({ label: 'eggs hatched', value: String(s.stats.hatches) });
  if (deepest > 1) tally.push({ label: 'generations', value: String(deepest) });
  if (solvers > 0) tally.push({ label: 'chickens who solved something', value: String(solvers) });
  tally.push({ label: 'ways in found', value: `${waysFound} of ${waysAll}` });
  if (s.jobs.done > 0) tally.push({ label: 'jobs run', value: String(s.jobs.done) });
  return { lines, tally, waysLeft: solved.filter((m) => s.farm.missions[m.id]!.routes.length < m.solutions.length).length };
}
