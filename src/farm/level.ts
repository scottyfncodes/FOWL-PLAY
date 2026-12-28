import { GROUND_Y, type Entity, type LevelDef, type Prop } from './types';

/**
 * THE FARM. One long side-on playground, left to right:
 * coop yard → hedge & garden gate → garden → pond → barn → fox field → farmhouse.
 * Every problem is a mechanism the flock opens for good once one chicken
 * manages it, so the next problem is always reachable by walking.
 */

const G = GROUND_Y;
const ground = (x: number, w: number, decor: 'grass' | 'wood' | 'dirt' | 'underground' = 'grass', y = G, h = 100): Entity => ({ kind: 'solid', x, y, w, h, decor });

const E: Entity[] = [];
const P: Prop[] = [];

// ---------------------------------------------------------------------------
// A. Coop yard (0–760)
// ---------------------------------------------------------------------------
E.push(ground(0, 1560));
P.push({ type: 'coop', x: 40, y: G });
P.push({ type: 'sign', x: 250, y: G, text: 'YARD' });
P.push({ type: 'cloud', x: 120, y: 90 }, { type: 'cloud', x: 700, y: 60, variant: 1 }, { type: 'cloud', x: 1500, y: 110 }, { type: 'cloud', x: 2300, y: 70, variant: 1 }, { type: 'cloud', x: 3100, y: 100 }, { type: 'cloud', x: 3900, y: 50, variant: 1 });
E.push({ kind: 'solid', x: 300, y: G - 40, w: 60, h: 40, decor: 'crate' });
E.push({ kind: 'target', id: 'sack', x: 330, y: G - 76, w: 30, h: 36, label: 'Peck the sack', pecks: 3, done: false, sets: ['breakfast'], mission: { id: 'breakfast', method: 'peck' }, look: 'sack' });

E.push({ kind: 'solid', x: 560, y: G - 44, w: 8, h: 44, decor: 'fence' });

P.push({ type: 'flowers', x: 720, y: G });

// The hedge and garden gate (760–850)
E.push({ kind: 'checkpoint', id: 'cp-gate', x: 480, y: G });
E.push({ kind: 'dig', id: 'hedgeSoil', x: 585, y: G - 4, w: 50, h: 8, to: { x: 880, y: G }, route: { mission: 'gardenGate', method: 'dig' } });
E.push({ kind: 'solid', id: 'barrow', x: 645, y: G - 50, w: 60, h: 50, decor: 'wood' });
E.push({ kind: 'climb', id: 'hedgePost', x: 750, y: 340, w: 20, h: 160, decor: 'post', route: { mission: 'gardenGate', method: 'climb' } });
E.push({ kind: 'gap', id: 'hedgeGap', x: 770, y: G - 26, w: 76, h: 26, maxWeight: 0, route: { mission: 'gardenGate', method: 'gap' } });
E.push({ kind: 'door', id: 'gardenGateDoor', x: 770, y: 340, w: 16, h: 134, flag: 'gardenGate', decor: 'fence' });
E.push({ kind: 'solid', id: 'hedge', x: 786, y: 340, w: 60, h: 134, decor: 'hedge' });
E.push({ kind: 'zone', id: 'z-hedgeTop', x: 770, y: 290, w: 76, h: 50, route: { mission: 'gardenGate', method: 'jump' } });
E.push({ kind: 'target', id: 'gateBolt', x: 850, y: G - 24, w: 16, h: 24, label: 'Peck the bolt', pecks: 2, done: false, sets: ['gardenGate'], mission: { id: 'gardenGate' }, look: 'bolt' });

// ---------------------------------------------------------------------------
// C. The garden (860–1560)
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-garden', x: 900, y: G });
P.push({ type: 'sign', x: 880, y: G, text: 'GARDEN' });
P.push({ type: 'bed', x: 920, y: G, w: 120 }, { type: 'bed', x: 1180, y: G, w: 160 }, { type: 'bed', x: 1400, y: G, w: 110 });
P.push({ type: 'scarecrow', x: 1060, y: G });



E.push({ kind: 'checkpoint', id: 'cp-pond', x: 1480, y: G });
E.push({ kind: 'solid', id: 'dock', x: 1500, y: G - 60, w: 60, h: 60, decor: 'wood' });


// ---------------------------------------------------------------------------
// D. The pond (1560–1920)
// ---------------------------------------------------------------------------
P.push({ type: 'pondBed', x: 1560, y: G, w: 360 });
E.push(ground(1560, 120, 'dirt', 520, 80));
E.push(ground(1680, 120, 'dirt', 560, 40));
E.push(ground(1800, 120, 'dirt', 520, 80));
E.push({ kind: 'water', id: 'shallow1', x: 1560, y: 490, w: 120, h: 30, deep: false, shore: { x: 1540, y: G }, shore2: { x: 1540, y: G }, route: { mission: 'pond', method: 'wade' } });
E.push({ kind: 'water', id: 'deep', x: 1680, y: 490, w: 120, h: 70, deep: true, shore: { x: 1540, y: G }, shore2: { x: 1940, y: G }, route: { mission: 'pond', method: 'swim' } });
E.push({ kind: 'water', id: 'shallow2', x: 1800, y: 490, w: 120, h: 30, deep: false, shore: { x: 1940, y: G }, shore2: { x: 1940, y: G }, route: { mission: 'pond', method: 'wade' } });
// Set just past what a springy bird covers at an ordinary run.
E.push({ kind: 'solid', id: 'stone', x: 1792, y: 482, w: 44, h: 38, decor: 'stone' });
E.push({ kind: 'zone', id: 'z-overDeep', x: 1700, y: 300, w: 80, h: 160, route: { mission: 'pond', method: 'leap' } });
E.push({ kind: 'solid', id: 'plank', x: 1556, y: 486, w: 368, h: 10, decor: 'plank', oneWay: true, ifFlag: 'pondPlank' });
E.push(ground(1920, 240));
E.push({ kind: 'target', id: 'rope', x: 1944, y: 446, w: 16, h: 34, label: 'Peck the rope', pecks: 3, done: false, sets: ['pondPlank'], mission: { id: 'pond' }, look: 'rope' });
E.push({ kind: 'checkpoint', id: 'cp-farbank', x: 1980, y: G });

// ---------------------------------------------------------------------------
// E. The barn (1960–2760)
// ---------------------------------------------------------------------------
P.push({ type: 'sign', x: 1990, y: G, text: 'BARN' });
P.push({ type: 'tree', x: 2002, y: G, h: 170, variant: 0 });
E.push({ kind: 'climb', id: 'barnTree', x: 1990, y: 330, w: 24, h: 170, decor: 'trunk', route: { mission: 'barnDoor', method: 'climb' } });
E.push({ kind: 'solid', id: 'branch', x: 1960, y: 330, w: 116, h: 10, decor: 'branch', oneWay: true });

E.push({ kind: 'climb', id: 'barnWall', x: 2080, y: 300, w: 20, h: 200, decor: 'wall', route: { mission: 'barnDoor', method: 'climb' } });
P.push({ type: 'barnFront', x: 2100, y: G, w: 624 });
E.push({ kind: 'solid', x: 2100, y: 200, w: 24, h: 100, decor: 'barn' });
E.push({ kind: 'solid', x: 2100, y: 350, w: 24, h: 30, decor: 'barn' });
E.push({ kind: 'door', id: 'barnDoorEnt', x: 2100, y: 380, w: 24, h: 74, flag: 'barnDoor', decor: 'wood' });
E.push({ kind: 'board', id: 'barnBoard', x: 2100, y: 454, w: 24, h: 20, strength: 3, broken: false, sets: ['barnBoard'], route: { mission: 'barnDoor', method: 'board' } });
E.push({ kind: 'gap', id: 'catFlap', x: 2100, y: G - 26, w: 24, h: 26, maxWeight: 0, openFlag: 'barnBoard', openMaxWeight: 5, route: { mission: 'barnDoor', method: 'flap' } });
E.push({ kind: 'solid', x: 2080, y: 190, w: 664, h: 12, decor: 'roof' });
E.push({ kind: 'solid', id: 'loft', x: 2124, y: 350, w: 400, h: 10, decor: 'wood', oneWay: true });
P.push({ type: 'hay', x: 2170, y: 350 });
E.push({ kind: 'climb', id: 'ladder', x: 2500, y: 350, w: 20, h: 150, decor: 'ladder' });
E.push({ kind: 'solid', id: 'bale1', x: 2560, y: G - 40, w: 60, h: 40, decor: 'wood' });
E.push({ kind: 'solid', id: 'bale2', x: 2620, y: G - 80, w: 60, h: 80, decor: 'wood' });

E.push(ground(2160, 564, 'wood'));
E.push(ground(2724, 106));
// Interior
E.push({ kind: 'target', id: 'barnBolt', x: 2130, y: G - 24, w: 16, h: 24, label: 'Peck the bolt', pecks: 2, done: false, sets: ['barnDoor'], mission: { id: 'barnDoor' }, look: 'bolt' });
E.push({ kind: 'crate', id: 'barnCrate', x: 2260, y: G - 44, w: 44, h: 44, weight: 2, vx: 0, vy: 0, onGround: true });
E.push({ kind: 'plate', id: 'plate', x: 2400, y: G - 6, w: 70, h: 6, needWeight: 5, pressed: false, sets: ['barnBack', 'chute'], mission: { id: 'grainChute', method: 'heavy' } });
E.push({ kind: 'solid', x: 2700, y: 200, w: 24, h: 180, decor: 'barn' });
E.push({ kind: 'door', id: 'barnBackDoor', x: 2700, y: 380, w: 24, h: 120, flag: 'barnBack', decor: 'wood' });
E.push({ kind: 'checkpoint', id: 'cp-barn', x: 2200, y: G });

// ---------------------------------------------------------------------------
// F. The fox field (2760–3560)
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-field', x: 2770, y: G });
P.push({ type: 'sign', x: 2790, y: G, text: 'FIELD' });
P.push({ type: 'den', x: 3470, y: G });
E.push({ kind: 'bush', id: 'bush1', x: 2950, y: G - 40, w: 56, h: 40 });
E.push({ kind: 'bush', id: 'bush2', x: 3170, y: G - 40, w: 56, h: 40 });
E.push({ kind: 'bush', id: 'bush3', x: 3380, y: G - 40, w: 56, h: 40 });
E.push({ kind: 'fox', id: 'fox', x: 3150, y: G, minX: 2900, maxX: 3420, facing: -1, state: 'patrol', timer: 0, turn: 0, sight: 210, patrolSpeed: 75, chaseSpeed: 265, sleepFlag: 'fieldGate', mission: 'foxField' });

// The drainpipe: carved out of the ground for tiny chickens.
E.push(ground(2830, 668, 'underground', 546, 54));
E.push(ground(2858, 612, 'dirt', G, 20));
E.push(ground(3498, 902));
E.push({ kind: 'gap', id: 'pipe', x: 2858, y: 520, w: 612, h: 26, maxWeight: 0, pipe: true, route: { mission: 'foxField', method: 'pipe' } });

P.push({ type: 'rocks', x: 3440, y: G });
E.push({ kind: 'door', id: 'fieldGateDoor', x: 3540, y: 340, w: 16, h: 160, flag: 'fieldGate', decor: 'fence' });
E.push({ kind: 'target', id: 'fieldBolt', x: 3526, y: G - 24, w: 14, h: 24, label: 'Peck the bolt', pecks: 1, done: false, sets: ['fieldGate'], mission: { id: 'foxField' }, look: 'bolt' });

// ---------------------------------------------------------------------------
// G. The farmhouse (3560–4400)
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-house', x: 3580, y: G });
P.push({ type: 'sign', x: 3620, y: G, text: 'HOUSE' });
P.push({ type: 'tree', x: 3713, y: G, h: 180, variant: 1 });
E.push({ kind: 'climb', id: 'oak', x: 3700, y: 320, w: 26, h: 180, decor: 'trunk' });
E.push({ kind: 'solid', id: 'oakBranch', x: 3660, y: 320, w: 130, h: 10, decor: 'branch', oneWay: true });

P.push({ type: 'well', x: 3840, y: G });

E.push({ kind: 'solid', x: 3900, y: G - 20, w: 30, h: 20, decor: 'stone' });
E.push({ kind: 'solid', x: 3930, y: G - 40, w: 30, h: 40, decor: 'stone' });
E.push({ kind: 'solid', id: 'porch', x: 3960, y: G - 40, w: 340, h: 40, decor: 'porch' });
E.push({ kind: 'solid', id: 'porchRoof', x: 3950, y: 300, w: 340, h: 12, decor: 'roof', oneWay: true });
P.push({ type: 'house', x: 3960, y: G, w: 440 });
E.push({ kind: 'crate', id: 'porchCrate', x: 4000, y: G - 84, w: 44, h: 44, weight: 2, vx: 0, vy: 0, onGround: true });
E.push({ kind: 'zone', id: 'z-crateRoute', x: 4240, y: 400, w: 60, h: 16, route: { mission: 'doorbell', method: 'crate' }, onGroundOnly: true });
E.push({ kind: 'climb', id: 'trellis', x: 4270, y: 300, w: 20, h: 160, decor: 'trellis', route: { mission: 'doorbell', method: 'climb' } });
E.push({ kind: 'target', id: 'bell', x: 4290, y: 276, w: 12, h: 22, label: 'Press the bell', pecks: 1, done: false, sets: ['bellRung'], mission: { id: 'doorbell', method: 'reach' }, look: 'bell' });
E.push({ kind: 'solid', x: 4300, y: 200, w: 100, h: 260, decor: 'house' });

export const FARM_LEVEL: LevelDef = {
  id: 'farm',
  name: 'The Farm',
  width: 4400,
  spawn: { x: 170, y: G },
  entities: E,
  props: P,
};

/** Rough x positions of each mission, for the map on the Farm board. */
export const MISSION_X: Record<string, number> = {
  breakfast: 330,
  gardenGate: 800,
  pond: 1740,
  barnDoor: 2110,
  grainChute: 2430,
  foxField: 3150,
  doorbell: 4290,
};
