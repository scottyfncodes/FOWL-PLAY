/**
 * Farm world data. Everything here is plain data so the level can be
 * authored in one file, simulated without a DOM, and drawn by the renderer.
 * Coordinates are world pixels; y grows downward; the main ground surface is
 * at GROUND_Y.
 */
export const GROUND_Y = 500;
export const WORLD_H = 600;
export const GRAVITY = 1500;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Decor =
  | 'grass'
  | 'dirt'
  | 'wood'
  | 'stone'
  | 'hedge'
  | 'barn'
  | 'barnInside'
  | 'house'
  | 'porch'
  | 'roof'
  | 'crate'
  | 'plank'
  | 'branch'
  | 'trunk'
  | 'fence'
  | 'underground'
  | 'invisible';

export interface Solid extends Rect {
  kind: 'solid';
  id?: string;
  /** Can be jumped through from below and landed on from above. */
  oneWay?: boolean;
  decor: Decor;
  /** Present only while this flag is set (e.g. the pond plank). */
  ifFlag?: string;
  /** Present only while this flag is NOT set (e.g. the cover over a hidden hole). */
}

/** A low opening. Passable only by chickens up to `maxWeight`; solid otherwise. */
export interface Gap extends Rect {
  kind: 'gap';
  id: string;
  maxWeight: number;
  /** Route recorded when a chicken passes through. */
  route?: { mission: string; method: string };
  /** Invisible and solid until this flag is set (used for hidden tunnels). */
  ifFlag?: string;
  /** Cosmetic: drawn as a pipe rather than a hole. */
  pipe?: boolean;
  /** Once this flag is set (e.g. a board broken above it) the opening is bigger. */
  openFlag?: string;
  openMaxWeight?: number;
}

export interface Water extends Rect {
  kind: 'water';
  id: string;
  deep: boolean;
  /** Where a floundering chicken is put back on land (near bank / far bank). */
  shore: { x: number; y: number };
  shore2?: { x: number; y: number };
  route?: { mission: string; method: string };
  /** The water drains away while any of these flags is set. */
  dryFlags?: string[];
  /** Fast water: even a swimmer is swept off its feet. */
  rapids?: boolean;
}

export interface Crate extends Rect {
  kind: 'crate';
  id: string;
  /** Strength needed to shove it. */
  weight: number;
  vx: number;
  vy: number;
  onGround: boolean;
}

export interface Board extends Rect {
  kind: 'board';
  id: string;
  /** Strength that breaks it by shoving. */
  strength: number;
  broken: boolean;
  route?: { mission: string; method: string };
  /** Flags set when broken (e.g. to unlock a gap beneath it). */
  sets?: string[];
}

export interface Plate extends Rect {
  kind: 'plate';
  id: string;
  needWeight: number;
  pressed: boolean;
  sets: string[];
  /** Springs back up when the weight comes off, closing what it opened. Its flags should start with 'held:'. */
  hold?: boolean;
  /** On the bottom of deep water: only a single swimmer treading water above it (or a sunk crate) weighs on it. */
  sunken?: boolean;
  mission?: { id: string; method: string };
}

export interface Door extends Rect {
  kind: 'door';
  id: string;
  /** Flag that opens it. */
  flag: string;
  /** A second flag that also opens it (a gate held open now, bolted open for good later). */
  altFlag?: string;
  decor: Decor;
}

/** Something to peck: a bolt, latch, rope, sack, bell. */
export interface Target extends Rect {
  kind: 'target';
  id: string;
  label: string;
  /** Pecks needed. */
  pecks: number;
  done: boolean;
  sets: string[];
  mission?: { id: string; method?: string };
  /** Cosmetic type for the renderer. */
  look: 'bolt' | 'latch' | 'rope' | 'sack' | 'bell' | 'lever';
  /** Only usable once this flag is set. */
  ifFlag?: string;
}

export interface DigSpot extends Rect {
  kind: 'dig';
  id: string;
  to: { x: number; y: number };
  route?: { mission: string; method: string };
}

export interface Climbable extends Rect {
  kind: 'climb';
  id: string;
  decor: 'post' | 'trunk' | 'wall' | 'ladder' | 'trellis';
  route?: { mission: string; method: string };
}

export interface Fox {
  kind: 'fox';
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  facing: 1 | -1;
  state: 'patrol' | 'chase' | 'return' | 'asleep' | 'doze' | 'stir';
  timer: number;
  /** Time spent wanting to turn around; foxes take a moment. */
  turn: number;
  sight: number;
  patrolSpeed: number;
  chaseSpeed: number;
  /** Set once the mission is solved: the fox sleeps. */
  sleepFlag: string;
  mission: string;
  /** Pounces: jumping over this fox does not work. */
  pounce?: boolean;
  /** Dozes at its post instead of patrolling, and wakes for anything it notices on either side. */
  dozer?: boolean;
  /** Where a dozing fox goes back to, and which way it lies. */
  home?: number;
  dozeFacing?: 1 | -1;
}

export interface Bush extends Rect {
  kind: 'bush';
  id: string;
}

export interface Checkpoint {
  kind: 'checkpoint';
  id: string;
  x: number;
  y: number;
}

export interface Zone extends Rect {
  kind: 'zone';
  id: string;
  /** Route recorded when entered (first route recorded for a mission wins). */
  route: { mission: string; method: string };
  /** Only triggers while the chicken is standing on something. */
  onGroundOnly?: boolean;
}

export type Entity = Solid | Gap | Water | Crate | Board | Plate | Door | Target | DigSpot | Climbable | Fox | Bush | Checkpoint | Zone;

export interface LevelDef {
  id: string;
  name: string;
  /** Which backdrop to paint. */
  theme?: 'farm' | 'woods';
  width: number;
  spawn: { x: number; y: number };
  entities: Entity[];
  /** Background props for the renderer only. */
  props: Prop[];
}

export interface Prop {
  type: 'tree' | 'coop' | 'barnFront' | 'house' | 'bed' | 'scarecrow' | 'sign' | 'bush' | 'flowers' | 'rocks' | 'den' | 'well' | 'hay' | 'pondBed' | 'cloud' | 'mill';
  x: number;
  y: number;
  w?: number;
  h?: number;
  text?: string;
  variant?: number;
}

// ---------------------------------------------------------------------------
// Input & events
// ---------------------------------------------------------------------------

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  /** Jump held. */
  jump: boolean;
  /** Jump pressed this tick. */
  jumpPressed: boolean;
  /** Peck / interact pressed this tick. */
  action: boolean;
}

export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, jump: false, jumpPressed: false, action: false };

export type WorldEvent =
  | { type: 'missionSolved'; mission: string; method: string }
  | { type: 'caught' }
  | { type: 'flounder' }
  | { type: 'sfx'; name: 'jump' | 'peck' | 'crack' | 'splash' | 'crow' | 'land' | 'push' | 'dig' | 'fox' | 'bell' | 'unlock' };
