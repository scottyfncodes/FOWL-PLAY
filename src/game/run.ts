import { createRng, freshSeed, type Rng } from '../core/rng';
import { hatchClutch, strayBird, type Bird } from './birds';
import { carrying, halves, type Genes, type Talent } from './genes';
import { OBSTACLES, type Obstacle, type Way } from './obstacles';

/**
 * One go at the course, from three birds to a turning mill. The score is the
 * number of clutches it took. Everything here is plain data and plain
 * functions; the screens only call these.
 */
export const PEN_SIZE = 8;

export interface Cleared {
  id: string;
  method: string;
  birds: Bird[];
}

export interface Run {
  birds: Bird[];
  clutches: number;
  cleared: Cleared[];
  /** Four eggs, waiting for one to be kept. */
  nest: Bird[] | null;
  /** Two strays at the gate, waiting for one to be taken. */
  strays: Bird[] | null;
  /** A bird with nowhere to roost: the pen is full and somebody has to go. */
  guest: Bird | null;
}

export const currentObstacle = (run: Run): Obstacle | null => OBSTACLES[run.cleared.length] ?? null;
export const isWon = (run: Run) => run.cleared.length >= OBSTACLES.length;
const namesIn = (run: Run) => new Set([...run.birds, ...run.cleared.flatMap((c) => c.birds)].map((b) => b.name));

const OPENERS: Talent[] = ['leap', 'climb', 'dig', 'tiny'];

/**
 * Three birds, two of which carry half of the same talent, so the first gate
 * is always one clutch away. The very first run is always about leaping.
 */
export function newRun(first: boolean, seed = freshSeed()): Run {
  const rng = createRng(seed);
  const opener = first ? 'leap' : rng.pick(OPENERS);
  const rest = first ? (['swim', 'strong', 'fast', 'climb'] as Talent[]) : rng.shuffle((['tiny', 'strong', 'leap', 'swim', 'climb', 'dig', 'fast'] as Talent[]).filter((t) => t !== opener));
  const taken = new Set<string>();
  const birds = [[opener, rest[0]!], [opener, rest[1]!], [rest[2]!, rest[3]!]].map((t) => strayBird(carrying(...t), rng, taken));
  return { birds, clutches: 0, cleared: [], nest: null, strays: null, guest: null };
}

export function breed(run: Run, a: Bird, b: Bird, seed = freshSeed()) {
  if (a.id === b.id || run.nest) return;
  run.nest = hatchClutch(a, b, createRng(seed), namesIn(run));
  run.clutches += 1;
}

/** Keep one of the four eggs, or one of the two strays. */
export function keep(run: Run, id: string | null) {
  const bird = [...(run.nest ?? []), ...(run.strays ?? [])].find((b) => b.id === id);
  run.nest = null;
  run.strays = null;
  if (!bird) return;
  if (run.birds.length < PEN_SIZE) run.birds.push(bird);
  else run.guest = bird;
}

/** Somebody has to go. Letting the newcomer go leaves the pen as it was. */
export function letGo(run: Run, id: string) {
  if (!run.guest) return;
  run.birds = [...run.birds, run.guest].filter((b) => b.id !== id).slice(0, PEN_SIZE);
  run.guest = null;
}

export function clear(run: Run, id: string, method: string, birds: Bird[], seed = freshSeed()) {
  if (currentObstacle(run)?.id !== id) return;
  run.cleared.push({ id, method, birds });
  // The gate opens on the flock you were dealt; after that, every obstacle cleared brings somebody new to the farm.
  if (run.cleared.length > 1 && !isWon(run)) run.strays = twoStrays(run, createRng(seed));
}

const copiesIn = (birds: Bird[], t: Talent) => birds.reduce((n, b) => n + halves(b.genes, t), 0);
const missingFrom = (birds: Bird[], way: Way) => [...new Set(way.team.flat())].filter((t) => copiesIn(birds, t) === 0);

/** Can the flock breed its way past, given enough clutches? One half of each talent anywhere is enough. */
export function canBreedPast(run: Run, birds = run.birds): boolean {
  const o = currentObstacle(run);
  return !o || o.ways.some((w) => missingFrom(birds, w).length === 0);
}

/** If the last half of something was let go, somebody turns up with it, so no run ever sticks. */
export function rescue(run: Run, seed = freshSeed()): boolean {
  if (run.nest || run.strays || run.guest || canBreedPast(run)) return false;
  run.strays = twoStrays(run, createRng(seed));
  return true;
}

/**
 * Two strays, each carrying half of two talents. Either one opens a way past
 * the next obstacle, and they differ in what else they bring, so the choice is
 * about what comes later.
 */
export function twoStrays(run: Run, rng: Rng): Bird[] {
  const ahead = OBSTACLES.slice(run.cleared.length, run.cleared.length + 4);
  const ways = rng.shuffle(ahead[0]?.ways ?? []);
  // What is wanted soonest and held least comes first.
  const scarce = [...new Set(ahead.flatMap((o) => rng.shuffle(o.ways.flatMap((w) => w.team.flat()))))]
    .map((t, i) => ({ t, rank: copiesIn(run.birds, t) * 2 + i * 0.5 }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.t);
  const taken = namesIn(run);
  const given = new Set<Talent>();
  const pack = (i: number): Genes => {
    const way = ways[i % Math.max(1, ways.length)];
    const bag = way ? missingFrom(run.birds, way).slice(0, 2) : [];
    for (const t of [...scarce.filter((x) => !given.has(x)), ...scarce]) if (bag.length < 2 && !bag.includes(t)) bag.push(t);
    bag.forEach((t) => given.add(t));
    return carrying(...bag);
  };
  return [0, 1].map((i) => strayBird(pack(i), rng, taken));
}
