import { STAGE_H, STAGE_W, type Entity, type Load, type Point, type Rect, type Solid, type Stage } from './types';

/**
 * THE COURSE. Twelve stages, one screen each, from the coop at dawn to the
 * mill at sunrise the next day. Every one is the same sentence: here is a bird,
 * there is the corn, and this is in the way.
 *
 * Only physics is written here. Which talents get past what is in
 * game/obstacles.ts, and the tests play every one of those ways for real.
 */
const box = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
const solid = (look: Solid['look'], x: number, y: number, w: number, h = STAGE_H - y, oneWay = false): Solid => ({ kind: 'solid', look, ...box(x, y, w, h), oneWay });
const turf = (y: number, x = 0, w = STAGE_W) => solid('turf', x, y, w);
const cob = (x: number, y: number): Entity => ({ kind: 'cob', x, y, taken: false });
const ivy = (x: number, top: number, bottom: number, off: 1 | -1, route?: string): Entity => ({ kind: 'ivy', ...box(x, top, 16, bottom - top), off, route });
const soil = (path: Point[], route: string): Entity => ({ kind: 'soil', ...box(path[0]!.x - 20, path[0]!.y - 4, 40, 8), path, route, dug: 0 });
const load = (e: Pick<Load, 'look' | 'x' | 'y' | 'w' | 'h' | 'goesAt'> & Partial<Load>): Load => ({ kind: 'load', state: 'still', vy: 0, rot: 0, ...e });

const hay: Stage = {
  id: 'hay',
  spawn: [{ x: 60, y: 280 }],
  open: 'hop',
  entities: [turf(280), solid('bale', 236, 234, 66, 46), solid('bale', 302, 234, 66, 46), solid('bale', 302, 188, 66, 46), cob(335, 188)],
  signs: [],
};

const hedge: Stage = {
  id: 'hedge',
  spawn: [{ x: 44, y: 270 }],
  open: 'leap',
  entities: [
    turf(270),
    soil([{ x: 122, y: 270 }, { x: 122, y: 306 }, { x: 352, y: 306 }, { x: 352, y: 270 }], 'dig'),
    solid('none', 205, 140, 90, 104),
    { kind: 'hole', ...box(205, 244, 90, 26), route: 'tiny' },
    ivy(191, 140, 270, 1, 'climb'),
    cob(424, 270),
  ],
  signs: [
    { talent: 'dig', x: 122, y: 246 },
    { talent: 'climb', x: 226, y: 192, pinned: true },
    { talent: 'leap', x: 250, y: 118 },
    { talent: 'tiny', x: 250, y: 226, pinned: true },
  ],
};

const pond: Stage = {
  id: 'pond',
  spawn: [{ x: 42, y: 240 }],
  open: 'pads',
  entities: [
    turf(240, 0, 100),
    turf(240, 380, 100),
    solid('bed', 100, 318, 280),
    { kind: 'water', ...box(100, 247, 280, 71), route: 'swim' },
    ...[132, 202, 272, 342].map((x): Entity => ({ kind: 'pad', ...box(x - 25, 245, 50, 6), dip: 0, route: 'pads' })),
    cob(434, 240),
  ],
  signs: [{ talent: 'tiny', x: 167, y: 218 }, { talent: 'swim', x: 240, y: 286, pinned: true }],
};

const pumpkins: Stage = {
  id: 'pumpkins',
  spawn: [{ x: 38, y: 280 }],
  open: 'leap',
  entities: [
    turf(280),
    solid('bale', 78, 242, 30, 38),
    solid('none', 396, 130, 84, 14),
    { kind: 'pumpkins', r: 36, ledge: { x: 396, y: 130 }, floor: 280, stopX: 108, every: 2.5, clock: 1.1, live: [{ x: 300, y: 244, vy: 0, rot: 0 }], route: 'smash' },
    cob(446, 280),
  ],
  signs: [{ talent: 'leap', x: 166, y: 160, pinned: true }, { talent: 'strong', x: 206, y: 160, pinned: true }],
};

const fox: Stage = {
  id: 'fox',
  spawn: [{ x: 38, y: 270 }],
  open: 'dash',
  entities: [
    turf(270),
    soil([{ x: 92, y: 270 }, { x: 92, y: 308 }, { x: 388, y: 308 }, { x: 388, y: 270 }], 'dig'),
    { kind: 'fox', x: 252, y: 270, home: 252, facing: -1, state: 'doze', timer: 0 },
    cob(444, 270),
  ],
  signs: [{ talent: 'dig', x: 92, y: 246 }, { talent: 'fast', x: 158, y: 246 }],
};

const roof: Stage = {
  id: 'roof',
  spawn: [{ x: 48, y: 300 }],
  open: 'leap',
  entities: [turf(300), solid('none', 116, 184, 176, 12, true), solid('none', 214, 74, 186, 14, true), ivy(388, 74, 300, -1, 'climb'), cob(344, 74)],
  signs: [{ talent: 'leap', x: 146, y: 160 }, { talent: 'climb', x: 366, y: 236, pinned: true }],
};

const cow: Stage = {
  id: 'cow',
  spawn: [{ x: 48, y: 280 }],
  open: 'under',
  entities: [
    turf(280),
    solid('none', 140, 96, 230, 92),
    load({ look: 'cow', ...box(196, 194, 120, 86), under: 34, route: 'shove', underRoute: 'under', goesAt: 330 }),
    cob(434, 280),
  ],
  signs: [{ talent: 'strong', x: 164, y: 214, pinned: true }, { talent: 'tiny', x: 256, y: 262, pinned: true }],
};

const seesaw: Stage = {
  id: 'seesaw',
  spawn: [{ x: 76, y: 280 }, { x: 36, y: 280 }],
  open: 'fling',
  entities: [turf(280), solid('none', 372, 90, 108), { kind: 'seesaw', x: 215, y: 280, half: 85, lift: 46, tilt: 1, to: { x: 412, y: 90 } }, cob(446, 90)],
  signs: [{ talent: 'strong', x: 138, y: 196, pinned: true }, { talent: 'tiny', x: 318, y: 256 }],
};

const wall: Stage = {
  id: 'wall',
  spawn: [{ x: 30, y: 230 }],
  open: 'over',
  entities: [
    turf(230, 0, 58),
    turf(230, 416, 64),
    solid('bed', 58, 318, 358),
    // Wide enough that nobody reaches the ivy without swimming.
    { kind: 'water', ...box(58, 238, 358, 80) },
    solid('none', 318, 88, 46, 134),
    { kind: 'hole', ...box(318, 222, 46, 32), route: 'pipe' },
    solid('none', 318, 254, 46, 64),
    ivy(304, 88, 268, 1, 'over'),
    cob(450, 230),
  ],
  signs: [{ talent: 'swim', x: 170, y: 284, pinned: true }, { talent: 'climb', x: 341, y: 128, pinned: true }, { talent: 'tiny', x: 341, y: 200, pinned: true }],
};

const bridge: Stage = {
  id: 'bridge',
  spawn: [{ x: 34, y: 170 }],
  open: 'leap',
  entities: [
    solid('rock', 0, 170, 100),
    solid('rock', 400, 170, 80),
    ...[100, 126, 374].map((x): Entity => ({ kind: 'board', ...box(x, 170, 26, 8), trod: null })),
    { kind: 'water', ...box(100, 298, 300, 70) },
    // Steps up the near side only, so nobody who falls in and can swim is ever stuck.
    solid('plank', 100, 282, 26, 8, true),
    solid('plank', 100, 228, 22, 8, true),
    ivy(386, 170, 330, 1, 'ford'),
    cob(446, 170),
  ],
  signs: [{ talent: 'fast', x: 62, y: 146 }, { talent: 'leap', x: 90, y: 146 }, { talent: 'swim', x: 246, y: 316, pinned: true }, { talent: 'climb', x: 420, y: 238, pinned: true }],
};

const boulder: Stage = {
  id: 'boulder',
  spawn: [{ x: 42, y: 285 }],
  open: 'dig',
  entities: [
    turf(285),
    solid('rock', 120, 125, 130, 160),
    ivy(106, 125, 285, 1),
    soil([{ x: 154, y: 125 }, { x: 154, y: 312 }, { x: 424, y: 312 }, { x: 424, y: 285 }], 'dig'),
    load({ look: 'boulder', ...box(184, 69, 56, 56), goesAt: 226 }),
    // The corn is in an old working, walled up. The rock over it goes up out of sight.
    solid('rock', 340, -400, 140, 550),
    { kind: 'wall', ...box(340, 150, 46, 135), down: false, route: 'smash' },
    cob(448, 285),
  ],
  signs: [{ talent: 'climb', x: 136, y: 218, pinned: true }, { talent: 'dig', x: 154, y: 101 }, { talent: 'strong', x: 212, y: 44, pinned: true }],
};

const mill: Stage = {
  id: 'mill',
  spawn: [{ x: 26, y: 290 }, { x: 282, y: 250 }],
  open: 'flood',
  entities: [
    turf(290),
    { kind: 'wheel', x: 106, y: 290, r: 62, spin: 0, rot: 0 },
    solid('none', 200, 54, 12, 236),
    solid('none', 344, 84, 12, 206),
    solid('none', 356, 84, 124, 12),
    solid('plank', 212, 206, 74, 8),
    solid('plank', 272, 150, 72, 8),
    { kind: 'water', ...box(212, 244, 132, 46), tank: { min: 46, max: 200 } },
    cob(440, 84),
  ],
  signs: [{ talent: 'fast', x: 106, y: 192, pinned: true }, { talent: 'swim', x: 324, y: 238, pinned: true }],
};

export const STAGES: Record<string, Stage> = Object.fromEntries([hay, hedge, pond, pumpkins, fox, roof, cow, seesaw, wall, bridge, boulder, mill].map((s) => [s.id, s]));
