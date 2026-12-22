import { createRng, hashString, type Rng } from '../core/rng';
import { designFor, meets } from '../genetics/design';
import type { Abilities } from '../genetics/abilities';
import { World, type ChickenLook } from './sim';
import { GROUND_Y, NO_INPUT, type Entity, type Input, type LevelDef, type Prop } from './types';

/**
 * THE JOB BOARD. Short seeded courses built from the farm's own mechanism
 * kit: gaps, plates, crates, water, foxes, heights, soft soil and climbs.
 * Each obstacle wants a particular talent, so each job wants a particular
 * combination of them, and the board changes every day.
 *
 * A job is only ever posted after a chicken designed from real genes has
 * run it in the simulation: anything genetics forbids (a tiny strongman, a
 * heavy glider) is thrown away and rerolled before anyone sees it.
 */

const G = GROUND_Y;
const DT = 1 / 60;

export type JobTier = 'easy' | 'single' | 'combo';

export type ObstacleKind = 'hedge' | 'pool' | 'shallows' | 'chasm' | 'cliff' | 'soil' | 'fence' | 'plate' | 'board' | 'fox' | 'sleeper';

export interface JobObstacle {
  kind: ObstacleKind;
  /** Short name shown on the card ("Deep pool"). */
  label: string;
  /** Ways past it: each is a list of needs that must all be met (an alternative). */
  ways: string[][];
  /** Where it starts and ends along the course. */
  x0: number;
  x1: number;
}

export interface JobDef {
  id: string;
  seed: string;
  name: string;
  tier: JobTier;
  level: LevelDef;
  obstacles: JobObstacle[];
  /** Par in seconds. */
  par: number;
  /** Corn pieces on the course. */
  corn: number;
  /** The needs of the chicken the job was proved with. */
  provedWith: string[];
}

// ---------------------------------------------------------------------------
// Obstacle kit. Each builder lays its pieces from x0 and returns its width.
// Every wall is 270px tall: higher than any chicken can jump or flap.
// ---------------------------------------------------------------------------

interface Built {
  w: number;
  label: string;
  ways: string[][];
}

type Builder = (x0: number, E: Entity[], P: Prop[], rng: Rng, id: string) => Built;

const WALL_TOP = 230;
const ground = (x: number, w: number): Entity => ({ kind: 'solid', x, y: G, w, h: 100, decor: 'grass' });
const floorUnder = (x: number, w: number): Entity => ({ kind: 'solid', x, y: 590, w, h: 10, decor: 'dirt' });

const KIT: Record<ObstacleKind, Builder> = {
  hedge: (x0, E) => {
    E.push(ground(x0, 200));
    E.push({ kind: 'solid', x: x0 + 70, y: WALL_TOP, w: 60, h: G - 26 - WALL_TOP, decor: 'hedge' });
    E.push({ kind: 'gap', id: `gap${x0}`, x: x0 + 70, y: G - 26, w: 60, h: 26, maxWeight: 0 });
    return { w: 200, label: 'Hedge with a gap', ways: [['tiny']] };
  },
  pool: (x0, E) => {
    E.push(ground(x0, 40));
    E.push({ kind: 'water', id: `pool${x0}`, x: x0 + 40, y: 504, w: 340, h: 86, deep: true, shore: { x: x0 + 20, y: G } });
    E.push(floorUnder(x0 + 40, 340));
    E.push({ kind: 'solid', x: x0 + 40, y: WALL_TOP, w: 340, h: 430 - WALL_TOP, decor: 'stone' });
    E.push(ground(x0 + 380, 40));
    return { w: 420, label: 'Deep water under a bridge', ways: [['swim']] };
  },
  shallows: (x0, E) => {
    E.push(ground(x0, 40));
    E.push({ kind: 'water', id: `shallow${x0}`, x: x0 + 40, y: 504, w: 340, h: 26, deep: false, shore: { x: x0 + 20, y: G } });
    E.push({ kind: 'solid', x: x0 + 40, y: 530, w: 340, h: 70, decor: 'dirt' });
    E.push({ kind: 'solid', x: x0 + 40, y: WALL_TOP, w: 340, h: 430 - WALL_TOP, decor: 'stone' });
    E.push(ground(x0 + 380, 40));
    return { w: 420, label: 'Shallows under a bridge', ways: [['wade'], ['swim']] };
  },
  chasm: (x0, E) => {
    E.push(ground(x0, 40));
    E.push({ kind: 'water', id: `rapids${x0}`, x: x0 + 40, y: 520, w: 280, h: 70, deep: true, rapids: true, shore: { x: x0 + 20, y: G } });
    E.push(floorUnder(x0 + 40, 280));
    E.push(ground(x0 + 320, 100));
    return { w: 420, label: 'Wide stream', ways: [['glide']] };
  },
  cliff: (x0, E) => {
    E.push(ground(x0, 260));
    E.push({ kind: 'climb', id: `cliff${x0}`, x: x0 + 70, y: WALL_TOP, w: 20, h: G - WALL_TOP, decor: 'wall' });
    E.push({ kind: 'solid', x: x0 + 90, y: WALL_TOP, w: 80, h: G - WALL_TOP, decor: 'stone' });
    return { w: 260, label: 'Rough wall', ways: [['climb']] };
  },
  soil: (x0, E) => {
    E.push(ground(x0, 240));
    E.push({ kind: 'dig', id: `soil${x0}`, x: x0 + 10, y: G - 4, w: 50, h: 8, to: { x: x0 + 180, y: G } });
    E.push({ kind: 'solid', x: x0 + 70, y: WALL_TOP, w: 60, h: G - WALL_TOP, decor: 'stone' });
    return { w: 240, label: 'Wall on soft soil', ways: [['dig']] };
  },
  fence: (x0, E, _P, rng) => {
    const n = rng.pick([3, 4, 5]);
    const height = n === 3 ? 94 : n === 4 ? 114 : 134;
    E.push(ground(x0, 200));
    E.push({ kind: 'solid', x: x0 + 90, y: G - height, w: 12, h: height, decor: 'fence' });
    return { w: 200, label: `Fence, jump ${n}`, ways: [[`jump>=${n}`], ['glide']] };
  },
  plate: (x0, E, _P, _rng, id) => {
    E.push(ground(x0, 320));
    E.push({ kind: 'crate', id: `crate${x0}`, x: x0 + 40, y: G - 44, w: 44, h: 44, weight: 2, vx: 0, vy: 0, onGround: true });
    E.push({ kind: 'plate', id: `plate${x0}`, x: x0 + 150, y: G - 6, w: 60, h: 6, needWeight: 5, pressed: false, sets: [`${id}:gate${x0}`] });
    E.push({ kind: 'door', id: `gate${x0}`, x: x0 + 210, y: WALL_TOP, w: 24, h: G - WALL_TOP, flag: `${id}:gate${x0}`, decor: 'wood' });
    return { w: 320, label: 'Plate gate', ways: [['strength>=2'], ['heavy']] };
  },
  board: (x0, E) => {
    E.push(ground(x0, 220));
    E.push({ kind: 'solid', x: x0 + 100, y: WALL_TOP, w: 24, h: 440 - WALL_TOP, decor: 'barn' });
    E.push({ kind: 'board', id: `board${x0}`, x: x0 + 100, y: 440, w: 24, h: 60, hp: 3, maxHp: 3, strength: 3, beak: 2, broken: false });
    return { w: 220, label: 'Boarded gap', ways: [['strength>=3'], ['beak>=2']] };
  },
  fox: (x0, E, P) => {
    E.push(ground(x0, 700));
    P.push({ type: 'den', x: x0 + 100, y: G });
    E.push({ kind: 'fox', id: `fox${x0}`, x: x0 + 100, y: G, minX: x0 + 80, maxX: x0 + 560, facing: 1, state: 'doze', timer: 0, turn: 0, sight: 200, patrolSpeed: 80, chaseSpeed: 330, sleepFlag: 'never', mission: 'job', nose: true, pounce: true, dozer: true, unflinching: true, home: x0 + 100, dozeFacing: 1 });
    return { w: 700, label: 'Light-sleeping fox', ways: [['speed>=5']] };
  },
  sleeper: (x0, E, P) => {
    E.push(ground(x0, 560));
    E.push({ kind: 'dig', id: `foxsoil${x0}`, x: x0 + 30, y: G - 4, w: 50, h: 8, to: { x: x0 + 420, y: G } });
    P.push({ type: 'den', x: x0 + 320, y: G });
    E.push({ kind: 'fox', id: `fox${x0}`, x: x0 + 320, y: G, minX: x0 + 170, maxX: x0 + 470, facing: -1, state: 'doze', timer: 0, turn: 0, sight: 220, patrolSpeed: 80, chaseSpeed: 330, sleepFlag: 'never', mission: 'job', pounce: true, dozer: true, unflinching: true, home: x0 + 320, dozeFacing: -1 });
    return { w: 560, label: 'Watchful fox', ways: [['sneaky'], ['dig']] };
  },
};

/** Easy bits anyone can do, with corn on them. */
const FILLERS: Builder[] = [
  (x0, E) => {
    E.push(ground(x0, 260));
    E.push({ kind: 'solid', x: x0 + 70, y: G - 40, w: 50, h: 40, decor: 'crate' });
    E.push({ kind: 'solid', x: x0 + 120, y: G - 76, w: 50, h: 76, decor: 'crate' });
    return { w: 260, label: 'Crates', ways: [] };
  },
  (x0, E) => {
    E.push(ground(x0, 200));
    E.push({ kind: 'solid', x: x0 + 90, y: G - 46, w: 10, h: 46, decor: 'fence' });
    return { w: 200, label: 'Low fence', ways: [] };
  },
  (x0, E) => {
    E.push(ground(x0, 240));
    E.push({ kind: 'solid', x: x0 + 60, y: G - 30, w: 120, h: 30, decor: 'stone' });
    return { w: 240, label: 'Stone step', ways: [] };
  },
];

const PLACES = ['Back Paddock', 'Bramble Lane', 'Old Orchard', 'Mill Path', 'Duck Run', 'Long Meadow', 'Stile Walk', 'Cart Track', 'Hollow Lane', 'Top Field'];
const ERRANDS = ['Dash', 'Errand', 'Round', 'Run', 'Scramble', 'Shortcut', 'Delivery', 'Detour'];

const KINDS: ObstacleKind[] = ['hedge', 'pool', 'shallows', 'chasm', 'cliff', 'soil', 'fence', 'plate', 'board', 'fox', 'sleeper'];
/** Single-talent jobs use the gentler half of the kit, so a first bred chicken has work. */
const SINGLE_KINDS: ObstacleKind[] = ['fence', 'plate', 'board', 'hedge', 'shallows', 'pool', 'cliff', 'soil', 'chasm'];

export function layCourse(id: string, rng: Rng, kinds: ObstacleKind[], fillers: number): { level: LevelDef; obstacles: JobObstacle[]; corn: number } {
  const E: Entity[] = [];
  const P: Prop[] = [];
  let x = 0;
  let cornN = 0;
  const corn = (cx: number, cy = G - 6) => E.push({ kind: 'corn', id: `${id}:c${++cornN}`, x: cx, y: cy, taken: false });
  // Start pad
  E.push(ground(0, 220));
  P.push({ type: 'sign', x: 60, y: G, text: 'START' });
  corn(150);
  x = 220;
  const order: (ObstacleKind | number)[] = [...kinds];
  for (let i = 0; i < fillers; i++) order.splice(rng.int(0, order.length), 0, i % FILLERS.length);
  const obstacles: JobObstacle[] = [];
  for (const k of order) {
    E.push({ kind: 'checkpoint', id: `${id}:cp${x}`, x: x + 10, y: G });
    const built = typeof k === 'number' ? FILLERS[(k + rng.int(0, FILLERS.length - 1)) % FILLERS.length]!(x, E, P, rng, id) : KIT[k](x, E, P, rng, id);
    if (typeof k !== 'number') obstacles.push({ kind: k, label: built.label, ways: built.ways, x0: x, x1: x + built.w });
    x += built.w;
    // A flat run between obstacles, with corn on the ground and one up high.
    E.push(ground(x, 160));
    corn(x + 50);
    corn(x + 110, G - 56);
    x += 160;
  }
  E.push(ground(x, 260));
  E.push({ kind: 'zone', id: `${id}:finish`, x: x + 60, y: 300, w: 40, h: 200, finish: true });
  P.push({ type: 'sign', x: x + 140, y: G, text: 'END' });
  x += 260;
  const level: LevelDef = { id, name: 'Job', theme: 'paddock', width: x, spawn: { x: 80, y: G }, entities: E, props: P };
  return { level, obstacles, corn: cornN };
}

// ---------------------------------------------------------------------------
// The bot that proves a job before it is posted.
// ---------------------------------------------------------------------------

export const PLAIN_LOOK: ChickenLook = { bigWings: false, curly: false, silkie: false, rumpless: false, fluffy: false, webbed: false, diggerGene: false, boots: false, grippy: false };

export interface BotRun {
  finished: boolean;
  time: number;
  corn: number;
  /** Ids of the corn picked up. */
  taken: Set<string>;
  mishaps: number;
}

const cornIds = (level: LevelDef) => level.entities.filter((e) => e.kind === 'corn').map((e) => (e as { id: string }).id);

function groundAhead(world: World, x: number, feet: number): boolean {
  for (const e of world.entities) {
    if (e.kind === 'solid' && x >= e.x && x <= e.x + e.w && feet >= e.y - 2 && feet <= e.y + 12) {
      if (e.ifFlag && !world.flags.has(e.ifFlag)) continue;
      return true;
    }
    if (e.kind === 'crate' && x >= e.x && x <= e.x + e.w) return true;
  }
  return false;
}

/** Run right, jump what blocks, climb what is climbable, glide over gaps, peck and dig what is pecked and dug. */
export function runBot(level: LevelDef, abilities: Abilities, maxT = 60, trace?: (w: World, t: number) => void): BotRun {
  const world = new World(level, { abilities, look: PLAIN_LOOK });
  let lastX = world.chicken.x;
  let stuck = 0;
  let hold = 0;
  let actCool = 0;
  let flapped = false;
  let corn = 0;
  const taken = new Set<string>();
  for (let t = 0; t < maxT; t += DT) {
    const c = world.chicken;
    const moved = Math.abs(c.x - lastX) > 0.3;
    lastX = c.x;
    stuck = (c.onGround || c.swimming) && !moved ? stuck + DT : 0;
    const input: Input = { ...NO_INPUT, right: true };
    let press = false;
    if (stuck > 0.12) press = true;
    if (c.onGround && !c.wading && !groundAhead(world, c.x + c.facing * (c.w / 2 + 14), c.y)) press = true;
    // A corn overhead: hop for it.
    for (const e of world.entities) {
      if (e.kind === 'corn' && !e.taken && e.x - c.x > -4 && e.x - c.x < 22 && e.y < c.y - c.h && c.onGround) press = true;
    }
    if (c.onGround) flapped = false;
    if (!c.onGround && !c.climbing && !c.swimming && c.vy > -40 && !flapped && abilities.glide) {
      press = true;
      flapped = true;
    }
    const hints = world.stickHints();
    if (hints.up) input.up = true;
    if (actCool <= 0 && world.actionHint()) {
      input.action = true;
      actCool = 0.25;
    }
    actCool -= DT;
    if (press && !c.climbing) {
      input.jumpPressed = true;
      hold = 0.35;
    }
    // Hold on (glide) only over open water or a drop; over solid ground, come down for the corn.
    const overDrop = !groundAhead(world, c.x, G) && !groundAhead(world, c.x + 40, G);
    input.jump = hold > 0 || (!c.onGround && !c.swimming && !c.climbing && overDrop);
    hold = Math.max(0, hold - DT);
    trace?.(world, t);
    for (const ev of world.step(input, DT)) {
      if (ev.type === 'corn') {
        corn += 1;
        taken.add(ev.id);
      }
      if (ev.type === 'finish') return { finished: true, time: t, corn, taken, mishaps: world.mishaps };
    }
  }
  return { finished: false, time: maxT, corn, taken, mishaps: world.mishaps };
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

function* combos(ways: string[][][]): Generator<string[]> {
  if (ways.length === 0) {
    yield [];
    return;
  }
  const [first, ...rest] = ways;
  for (const w of first!) for (const tail of combos(rest)) yield [...w, ...tail];
}

/** The needs a whole job has, if one chicken can meet them all. */
export function provableNeeds(obstacles: JobObstacle[]): { needs: string[]; abilities: Abilities }[] {
  const out: { needs: string[]; abilities: Abilities }[] = [];
  for (const needs of combos(obstacles.map((o) => o.ways))) {
    const unique = [...new Set(needs)];
    const d = designFor(unique);
    if (d) out.push({ needs: unique, abilities: d.abilities });
  }
  return out;
}

/** Build one job from a seed. Rerolls until a bred chicken has actually run it. */
export function generateJob(seed: string, tier: JobTier): JobDef {
  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = createRng(`${seed}#${attempt}`);
    const id = `job-${hashString(`${seed}:${tier}#${attempt}`).toString(36)}`;
    let kinds: ObstacleKind[] = [];
    if (tier === 'single') kinds = [rng.pick(SINGLE_KINDS)];
    if (tier === 'combo') {
      const a = rng.pick(KINDS);
      let b = rng.pick(KINDS);
      while (b === a) b = rng.pick(KINDS);
      kinds = [a, b];
    }
    const fillers = tier === 'easy' ? 3 : tier === 'single' ? 2 : 1;
    const { level, obstacles, corn } = layCourse(id, rng, kinds, fillers);
    // Every way past every obstacle has to be something a chicken can be bred to do.
    for (const cand of provableNeeds(obstacles)) {
      let run = runBot(level, cand.abilities);
      if (!run.finished) continue;
      // Only keep corn the proving chicken actually picked up, so three stars is always possible.
      for (let pass = 0; pass < 3 && run.taken.size < cornIds(level).length; pass++) {
        level.entities = level.entities.filter((e) => e.kind !== 'corn' || run.taken.has(e.id));
        run = runBot(level, cand.abilities);
      }
      const total = cornIds(level).length;
      if (!run.finished || run.taken.size < total || total < Math.min(4, corn)) continue;
      const name = `${rng.pick(PLACES)} ${rng.pick(ERRANDS)}`;
      level.name = name;
      return { id, seed, name, tier, level, obstacles, par: Math.ceil(run.time * 1.15 + 2), corn: total, provedWith: cand.needs };
    }
  }
  throw new Error(`No provable job for ${seed}`);
}

/** Can this chicken meet every obstacle on the job some way? */
export function chickenCanDo(job: JobDef, a: Abilities): boolean {
  return job.obstacles.every((o) => o.ways.some((w) => w.every((n) => meets(a, n))));
}

// ---------------------------------------------------------------------------
// The board: three jobs a day for each farm, and one Daily Job for everyone.
// ---------------------------------------------------------------------------

/** UTC day key: everybody in the world gets the same Daily Job. */
export function dayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Daily Job number, counted from the first one. */
export function dailyNumber(day: string): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse('2026-12-01T00:00:00Z')) / 86400000) + 1;
}

export function boardJobs(farmSeed: string, day: string): JobDef[] {
  return (['easy', 'single', 'combo'] as const).map((tier, i) => generateJob(`${farmSeed}:${day}:${i}`, tier));
}

export function dailyJob(day: string): JobDef {
  const rng = createRng(`daily:${day}`);
  return generateJob(`daily:${day}`, rng.next() < 0.7 ? 'combo' : 'single');
}

/** 1 for finishing, 1 for beating par, 1 for every piece of corn. */
export function starsFor(job: JobDef, time: number, corn: number): number {
  return 1 + (time <= job.par ? 1 : 0) + (corn >= job.corn ? 1 : 0);
}

/** Corn paid per new star earned on a job. */
export const JOB_STAR_PAY = 12;

/** How a need reads on a card. */
export function needLabel(need: string): string {
  // The only weight a way asks for by number is "enough to press a plate": anything but a tiny chicken.
  if (need === 'weight>=1') return 'Not tiny';
  const m = /^(\w+)>=(\d+)$/.exec(need);
  const names: Record<string, string> = { tiny: 'Tiny', heavy: 'Heavy', swim: 'Swim', glide: 'Glide', climb: 'Climb', dig: 'Dig', wade: 'Long legs', sneaky: 'Sneaky', jump: 'Jump', strength: 'Strong', speed: 'Fast', beak: 'Beak', reach: 'Reach', brave: 'Brave', crow: 'Crow', weight: 'Weight' };
  if (m) return `${names[m[1]!] ?? m[1]} ${m[2]}`;
  return names[need] ?? need;
}

export function wayLabel(way: string[]): string {
  return way.map(needLabel).join(' + ');
}
