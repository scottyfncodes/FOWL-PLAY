import { sanitizeGenotype } from '../genetics/loci';
import type { Bird } from './birds';
import { CLUTCH, isGenes } from './genes';
import { OBSTACLES } from './obstacles';
import { PEN_SIZE, type Cleared, type Run } from './run';

/**
 * One small save. The key changes with the course, because a score on one course
 * says nothing about another. Older keys, and the ledger of the older, longer
 * game (`fowlplay.save`), are left where they are and never touched.
 */
export const SAVE_KEY = 'fowlplay.run.v2';

export interface Save {
  run: Run | null;
  /** Fewest clutches it has ever taken to turn the mill. */
  best: number | null;
  sound: boolean;
}

export const emptySave = (): Save => ({ run: null, best: null, sound: true });

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e6 ? v : null);

function readBird(v: unknown): Bird | null {
  const b = obj(v);
  if (typeof b.id !== 'string' || !b.id || typeof b.name !== 'string' || !b.name || typeof b.seed !== 'number' || !Number.isFinite(b.seed) || !isGenes(b.genes)) return null;
  return { id: b.id, name: b.name.slice(0, 40), seed: b.seed, genes: b.genes, looks: sanitizeGenotype(b.looks) };
}
const readBirds = (v: unknown, max: number): Bird[] => (Array.isArray(v) ? v.slice(0, max).map(readBird).filter((b): b is Bird => !!b) : []);

function readRun(v: unknown): Run | null {
  const r = obj(v);
  const clutches = count(r.clutches);
  const seen = new Set<string>();
  const birds = readBirds(r.birds, PEN_SIZE).filter((b) => !seen.has(b.id) && !!seen.add(b.id));
  // Fewer than two birds cannot breed, so there is nothing left to continue.
  if (clutches === null || birds.length < 2 || !Array.isArray(r.cleared)) return null;
  // The course is cleared in order; anything after a gap did not happen.
  const cleared: Cleared[] = [];
  for (const [i, o] of OBSTACLES.entries()) {
    const c = obj(r.cleared[i]);
    if (c.id !== o.id) break;
    cleared.push({ id: o.id, method: typeof c.method === 'string' ? c.method : '', birds: readBirds(c.birds, 2) });
  }
  const nest = readBirds(r.nest, CLUTCH);
  const strays = readBirds(r.strays, 2);
  return { birds, clutches, cleared, nest: nest.length ? nest : null, strays: !nest.length && strays.length ? strays : null, guest: readBird(r.guest) };
}

/** Whatever is in storage, turned into a save that can be played. */
export function parseSave(text: string | null): Save {
  if (!text) return emptySave();
  try {
    const s = obj(JSON.parse(text));
    return { run: readRun(s.run), best: count(s.best), sound: s.sound !== false };
  } catch {
    return emptySave();
  }
}

export function loadSave(): Save {
  try {
    return parseSave(localStorage.getItem(SAVE_KEY));
  } catch {
    return emptySave();
  }
}

/** Private windows and full disks: the game plays on, it just will not be remembered. */
export function storeSave(save: Save) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* nothing to do about it */
  }
}
