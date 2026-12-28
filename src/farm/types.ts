import type { Talent } from '../game/genes';

/**
 * A stage is one screen of world: everything in it, from the birds to the corn,
 * is always in view. It is plain data, so it can be authored in one file,
 * simulated without a DOM, and drawn by the renderer. Units are world pixels;
 * y grows downward.
 */
export const STAGE_W = 480;
export const STAGE_H = 340;
export const GRAVITY = 1500;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

/** Ground, walls and ledges. `none` is drawn by the stage's own scenery. */
export interface Solid extends Rect {
  kind: 'solid';
  look: 'turf' | 'rock' | 'bed' | 'bale' | 'plank' | 'none';
  /** Jumped through from below, landed on from above. */
  oneWay?: boolean;
}

/*
 * One talent, one material. Whatever the stage, ivy is what a climber climbs,
 * soft soil is where a digger digs, and so on, so a picture says who gets past.
 */

/** Climb. */
export interface Ivy extends Rect {
  kind: 'ivy';
  route?: string;
  /** Which way it hops off at the top. */
  off: 1 | -1;
}
/** Dig: a patch of soft soil, and the seam of it that runs to where the digger comes up. */
export interface Soil extends Rect {
  kind: 'soil';
  route?: string;
  path: Point[];
  /** How far along it somebody has dug. */
  dug: number;
}
/** Tiny: a little arch. */
export interface Hole extends Rect {
  kind: 'hole';
  route?: string;
}
/** Tiny: lily pads carry a tiny bird and duck out from under any other. */
export interface Pad extends Rect {
  kind: 'pad';
  route?: string;
  /** How far under it is, 0 to 1. */
  dip: number;
}
/** Swim. A tank fills while the wheel is run. */
export interface Water extends Rect {
  kind: 'water';
  route?: string;
  tank?: { min: number; max: number };
}
/** Strong: a cow or a boulder. A cow lets a tiny bird walk under her. */
export interface Load extends Rect {
  kind: 'load';
  look: 'cow' | 'boulder';
  route?: string;
  /** Room under the belly. */
  under?: number;
  underRoute?: string;
  /** Pushed past here it goes on by itself. */
  goesAt: number;
  state: 'still' | 'going' | 'gone';
  vy: number;
  rot: number;
}
/** What the boulder is for. */
export interface Wall extends Rect {
  kind: 'wall';
  route?: string;
  down: boolean;
}
/** Fast: loose boards that drop once they are trodden on. */
export interface Board extends Rect {
  kind: 'board';
  /** Seconds since it was stepped on; null while it holds. */
  trod: number | null;
}
/** Fast: he wakes, and only a fast bird is gone by then. */
export interface Fox {
  kind: 'fox';
  x: number;
  y: number;
  home: number;
  facing: 1 | -1;
  state: 'doze' | 'stir' | 'chase' | 'return' | 'sulk';
  timer: number;
}
/** Leap over them or be strong enough to burst them. */
export interface Pumpkins {
  kind: 'pumpkins';
  route?: string;
  r: number;
  /** Rolls off this ledge, drops to the floor, and bursts at `stopX`. */
  ledge: Point;
  floor: number;
  stopX: number;
  every: number;
  clock: number;
  live: { x: number; y: number; vy: number; rot: number }[];
}
/** Two birds: one stands on the low end, a strong one lands on the high end. */
export interface Seesaw {
  kind: 'seesaw';
  route?: string;
  x: number;
  y: number;
  half: number;
  lift: number;
  /** 1 while the left end is up, -1 while a strong bird holds it down. */
  tilt: 1 | -1;
  /** Where a tiny bird comes down. */
  to: Point;
}
/** Two birds: a fast one keeps the wheel turning while the other works. */
export interface Wheel {
  kind: 'wheel';
  route?: string;
  x: number;
  y: number;
  r: number;
  spin: number;
  rot: number;
}
/** The way out of every stage. Touch it and the stage is done. */
export interface Cob extends Point {
  kind: 'cob';
  taken: boolean;
}

export type Entity = Solid | Ivy | Soil | Hole | Pad | Water | Load | Wall | Board | Fox | Pumpkins | Seesaw | Wheel | Cob;

/** A talent's egg, posted beside the material it works on. */
export interface Sign extends Point {
  talent: Talent;
  /** Pinned to a wall instead of stood on a stake. */
  pinned?: boolean;
}

export interface Stage {
  id: string;
  /** Where each bird starts. */
  spawn: Point[];
  entities: Entity[];
  signs: Sign[];
  /** The way recorded when nothing the bird touched says otherwise. */
  open: string;
}

export interface Input {
  left: boolean;
  right: boolean;
  /** Climb. */
  up: boolean;
  /** Dig. */
  down: boolean;
  /** Jump held. */
  jump: boolean;
  /** Jump pressed this tick. */
  jumpPressed: boolean;
}

export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, jump: false, jumpPressed: false };

export type Sound = 'jump' | 'splash' | 'land' | 'push' | 'dig' | 'fox' | 'pop' | 'moo' | 'smash' | 'boing' | 'pad' | 'creak';

export type WorldEvent =
  | { type: 'solved'; method: string }
  | { type: 'oops'; how: 'caught' | 'splash' | 'bowled' }
  /** Something burst here. */
  | { type: 'burst'; what: 'pumpkin' | 'rock' | 'dirt'; x: number; y: number }
  /** Control passed to another bird without being asked for. */
  | { type: 'swapped' }
  | { type: 'sfx'; name: Sound };
