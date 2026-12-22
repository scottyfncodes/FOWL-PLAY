import { GROUND_Y, type Entity, type LevelDef, type Prop } from './types';

/**
 * THE WOODS. Past the farmhouse, through the gap in the back hedge. Five
 * problems, and none of them gives way to one talent alone:
 *
 *   culvert → sunken sluice → weir → fox den → mill race
 *
 * Every wall here is taller than any chicken can jump or flap (the best
 * springy glider tops out around 254px), so the only ways through are the
 * ones listed in missions.ts. The weir and the mill race need two chickens
 * at once: one holds a plate down while the other goes through.
 */

const G = GROUND_Y;
let cornN = 0;
const corn = (x: number, y = G - 6): Entity => ({ kind: 'corn', id: `wcorn${++cornN}`, x, y, taken: false });
const ground = (x: number, w: number, decor: 'grass' | 'dirt' | 'underground' | 'stone' = 'grass', y = G, h = 100): Entity => ({ kind: 'solid', x, y, w, h, decor });
const floor = (x: number, w: number): Entity => ({ kind: 'solid', x, y: 590, w, h: 10, decor: 'dirt' });

const E: Entity[] = [];
const P: Prop[] = [];

// ---------------------------------------------------------------------------
// The path in (0–760)
// ---------------------------------------------------------------------------
E.push(ground(0, 820));
E.push({ kind: 'zone', id: 'exit', x: 0, y: 380, w: 62, h: 120, exit: true });
P.push({ type: 'sign', x: 250, y: G, text: 'WOODS' });
P.push({ type: 'tree', x: 120, y: G, h: 210, variant: 1 }, { type: 'tree', x: 470, y: G, h: 240, variant: 0 });
P.push({ type: 'cloud', x: 300, y: 70 }, { type: 'cloud', x: 1400, y: 90, variant: 1 }, { type: 'cloud', x: 2600, y: 60 }, { type: 'cloud', x: 3800, y: 100, variant: 1 }, { type: 'cloud', x: 4900, y: 70 });
E.push(corn(330), corn(380), corn(430));
P.push({ type: 'flowers', x: 540, y: G });

// ---------------------------------------------------------------------------
// 1. The Culvert (600–1500): tiny + swim, climb + glide, climb + swim
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-culvert', x: 600, y: G });
E.push({ kind: 'zone', id: 'z-culvert', x: 640, y: 300, w: 60, h: 200, discover: 'culvert' });
P.push({ type: 'tree', x: 784, y: G, h: 280, variant: 1 });
E.push({ kind: 'climb', id: 'ivyOak', x: 772, y: 230, w: 24, h: 270, decor: 'trunk', clue: { mission: 'culvert', id: 'oak', text: 'An ivy oak with a branch reaching over to the top of the old road. A climber could get up there. Getting down the far side is another matter.' } });
E.push({ kind: 'solid', id: 'oakBranch', x: 740, y: 230, w: 165, h: 10, decor: 'branch', oneWay: true });
E.push(corn(820, 220));
E.push({ kind: 'water', id: 'ditch', x: 820, y: 520, w: 140, h: 70, deep: true, shore: { x: 790, y: G }, shore2: { x: 790, y: G }, clue: { mission: 'culvert', id: 'ditch', text: 'The stream runs into a pipe under the old road. It is deep, and it is water all the way along.' } });
E.push({ kind: 'water', id: 'millpond', x: 960, y: 520, w: 380, h: 70, deep: true, shore: { x: 790, y: G }, shore2: { x: 790, y: G }, route: { mission: 'culvert', method: 'dive' }, clue: { mission: 'culvert', id: 'millpond', text: 'A wide millpond on the far side of the road. Nothing to stand on, and too far to jump.' } });
E.push(floor(820, 520));
// The old road: a stone embankment with a gate, and the pipe through its foot.
E.push({ kind: 'solid', id: 'dam', x: 900, y: 230, w: 60, h: 150, decor: 'stone' });
E.push({ kind: 'door', id: 'culvertDoor', x: 900, y: 380, w: 60, h: 120, flag: 'culvert', decor: 'wood' });
E.push({ kind: 'solid', x: 900, y: 500, w: 60, h: 6, decor: 'stone' });
E.push({ kind: 'gap', id: 'culvertPipe', x: 900, y: 506, w: 60, h: 34, maxWeight: 0, pipe: true, route: { mission: 'culvert', method: 'pipe' }, clue: { mission: 'culvert', id: 'pipe', text: 'A pipe under the road, half full of water. Only something tiny would fit, and only a swimmer would come out the other end.' } });
E.push({ kind: 'solid', x: 900, y: 540, w: 60, h: 50, decor: 'stone' });
E.push({ kind: 'egg', id: 'egg-dam', x: 936, y: 230, taken: false });
E.push({ kind: 'zone', id: 'z-overMill', x: 1000, y: 250, w: 300, h: 230, route: { mission: 'culvert', method: 'glide', ifAbility: 'glide' } });
E.push({ kind: 'solid', id: 'ditchPlank', x: 816, y: 500, w: 88, h: 8, decor: 'plank', oneWay: true, ifFlag: 'culvert' });
E.push({ kind: 'solid', id: 'millPlank', x: 956, y: 500, w: 388, h: 8, decor: 'plank', oneWay: true, ifFlag: 'culvert' });
E.push(ground(1340, 360));
E.push({ kind: 'target', id: 'culvertLever', x: 1400, y: G - 30, w: 16, h: 30, label: 'Pull the lever', pecks: 2, done: false, sets: ['culvert'], mission: { id: 'culvert' }, look: 'lever' });
E.push(corn(1460), corn(1500));

// ---------------------------------------------------------------------------
// 2. The Sunken Sluice (1500–2200): heavy + swim, strong + climb
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-sluice', x: 1530, y: G });
E.push({ kind: 'zone', id: 'z-sluice', x: 1560, y: 300, w: 40, h: 200, discover: 'sluice' });
E.push({ kind: 'climb', id: 'sluicePost', x: 1616, y: 240, w: 20, h: 260, decor: 'post', clue: { mission: 'sluice', id: 'post', text: 'A rough post up to a ledge over the pond. There is a crate on the ledge.' } });
E.push({ kind: 'solid', id: 'sluiceLedge', x: 1600, y: 240, w: 230, h: 12, decor: 'wood', oneWay: true });
E.push({ kind: 'crate', id: 'sluiceCrate', x: 1700, y: 196, w: 44, h: 44, weight: 3, vx: 0, vy: 0, onGround: true, clue: { mission: 'sluice', id: 'crate', text: 'A heavy crate on the ledge. It would sink like a stone, if anything could shove it off.' } });
E.push(corn(1660, 230));
E.push({ kind: 'water', id: 'sluicePond', x: 1700, y: 504, w: 300, h: 86, deep: true, shore: { x: 1680, y: G }, shore2: { x: 1680, y: G }, clue: { mission: 'sluice', id: 'pond', text: 'Deep water, and something down on the bottom. A swimmer could get out there.' } });
E.push(floor(1700, 300));
E.push({ kind: 'plate', id: 'sunkPlate', x: 1820, y: 584, w: 60, h: 6, needWeight: 5, pressed: false, sunken: true, sets: ['sluice'], mission: { id: 'sluice', method: 'heavy' }, clue: { mission: 'sluice', id: 'plate', text: 'A plate on the bottom, right under me. Treading water does nothing. Something much heavier would sit low enough to press it, or something dropped on it.' } });
E.push({ kind: 'solid', id: 'sluicePlank', x: 1696, y: 500, w: 308, h: 8, decor: 'plank', oneWay: true, ifFlag: 'sluice' });
E.push(ground(2000, 700));
E.push({ kind: 'solid', x: 2100, y: 140, w: 24, h: 190, decor: 'stone' });
E.push({ kind: 'door', id: 'sluiceGate', x: 2100, y: 330, w: 24, h: 170, flag: 'sluice', decor: 'wood' });
E.push(corn(2040));

// ---------------------------------------------------------------------------
// 3. The Weir (2150–3050): co-op. Heavy holds the gate, a swimmer goes through.
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-weir', x: 2180, y: G });
E.push({ kind: 'zone', id: 'z-weir', x: 2300, y: 300, w: 40, h: 200, discover: 'weir' });
P.push({ type: 'sign', x: 2360, y: G, text: 'WEIR' });
E.push({ kind: 'plate', id: 'weirPlate', x: 2440, y: G - 6, w: 80, h: 6, needWeight: 5, pressed: false, hold: true, sets: ['held:weir'], pileRoute: { mission: 'weir', method: 'pile' }, clue: { mission: 'weir', id: 'plate', text: 'This plate lifts the weir gate while something heavy stands on it, and drops it the moment they step off. One chicken cannot be in two places.' } });
E.push(corn(2560));
E.push({ kind: 'solid', x: 2600, y: 120, w: 24, h: 260, decor: 'stone' });
E.push({ kind: 'door', id: 'weirGate', x: 2600, y: 380, w: 24, h: 120, flag: 'held:weir', altFlag: 'weir', decor: 'wood' });
E.push({ kind: 'water', id: 'weirPool', x: 2624, y: 504, w: 320, h: 86, deep: true, shore: { x: 2570, y: G }, shore2: { x: 2570, y: G }, route: { mission: 'weir', method: 'swim' }, clue: { mission: 'weir', id: 'pool', text: 'Deep water under the walkway. A swimmer would get across.' } });
E.push(floor(2624, 320));
E.push({ kind: 'solid', id: 'walkway', x: 2624, y: 400, w: 320, h: 20, decor: 'wood' });
E.push({ kind: 'solid', id: 'weirPlank', x: 2620, y: 500, w: 328, h: 8, decor: 'plank', oneWay: true, ifFlag: 'weir' });
E.push(ground(2944, 960));
E.push({ kind: 'target', id: 'weirLever', x: 2990, y: G - 30, w: 16, h: 30, label: 'Pull the lever', pecks: 2, done: false, sets: ['weir'], mission: { id: 'weir' }, look: 'lever' });
E.push(corn(2780, 390), corn(3060));

// ---------------------------------------------------------------------------
// 4. The Fox Den (3100–4500): fast + sneaky, fast + dig
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-den', x: 3110, y: G });
E.push({ kind: 'zone', id: 'z-den', x: 3200, y: 300, w: 40, h: 200, discover: 'den' });
P.push({ type: 'sign', x: 3250, y: G, text: 'DEN' });
P.push({ type: 'den', x: 3400, y: G });
E.push({ kind: 'fox', id: 'denFoxA', x: 3400, y: G, minX: 3380, maxX: 3840, facing: 1, state: 'doze', timer: 0, turn: 0, sight: 200, patrolSpeed: 80, chaseSpeed: 330, sleepFlag: 'den', mission: 'den', nose: true, pounce: true, dozer: true, unflinching: true, home: 3400, dozeFacing: 1 });
E.push({ kind: 'zone', id: 'z-denHint', x: 3300, y: 380, w: 40, h: 120, clue: { mission: 'den', id: 'foxA', text: 'A fox dozing at its den, nose twitching. It will smell anything that goes past, sneaky or not, and it gets up fast.' } });
E.push(corn(3600), corn(3800));
E.push({ kind: 'zone', id: 'z-denSafe', x: 3920, y: 380, w: 40, h: 120, clue: { mission: 'den', id: 'foxB', text: 'Another fox up ahead, watching the path. This one goes by sight.' } });
E.push({ kind: 'dig', id: 'denSoil', x: 3990, y: G - 4, w: 50, h: 8, to: { x: 4340, y: G }, route: { mission: 'den', method: 'dig' }, clue: { mission: 'den', id: 'soil', text: 'Soft earth. Fox earth, all tunnels. A digger could come up behind it.' } });
P.push({ type: 'den', x: 4250, y: G });
E.push({ kind: 'fox', id: 'denFoxB', x: 4250, y: G, minX: 4100, maxX: 4400, facing: -1, state: 'doze', timer: 0, turn: 0, sight: 220, patrolSpeed: 80, chaseSpeed: 330, sleepFlag: 'den', mission: 'den', pounce: true, dozer: true, unflinching: true, home: 4250, dozeFacing: -1 });
E.push(ground(3904, 856));
E.push({ kind: 'target', id: 'denBolt', x: 4450, y: G - 24, w: 14, h: 24, label: 'Peck the bolt', pecks: 1, done: false, sets: ['den'], mission: { id: 'den' }, look: 'bolt' });
E.push(corn(4500));

// ---------------------------------------------------------------------------
// 5. The Mill Race (4520–5320): co-op. A climber holds the sluice shut up top,
//    and a tiny chicken or a digger goes along the dry bed underneath.
// ---------------------------------------------------------------------------
E.push({ kind: 'checkpoint', id: 'cp-mill', x: 4540, y: G });
E.push({ kind: 'zone', id: 'z-mill', x: 4570, y: 300, w: 40, h: 200, discover: 'mill' });
E.push({ kind: 'climb', id: 'millWall', x: 4640, y: 200, w: 20, h: 300, decor: 'wall', clue: { mission: 'mill', id: 'wall', text: 'Rough stone all the way up to the sluice. Climbable, for the right feet.' } });
E.push({ kind: 'solid', id: 'millLedge', x: 4600, y: 200, w: 140, h: 12, decor: 'wood', oneWay: true });
E.push({ kind: 'plate', id: 'millPlate', x: 4668, y: 194, w: 56, h: 6, needWeight: 1, pressed: false, hold: true, sets: ['held:race'], clue: { mission: 'mill', id: 'plate', text: 'This plate shuts the sluice while something stands on it. Somebody has to stay up here, and a tiny chicken is too light to press it.' } });
E.push(corn(4700, 190));
E.push({ kind: 'water', id: 'race', x: 4760, y: 510, w: 300, h: 80, deep: true, rapids: true, dryFlags: ['held:race', 'race'], shore: { x: 4730, y: G }, shore2: { x: 4730, y: G }, clue: { mission: 'mill', id: 'race', text: 'The mill race. Far too fast to swim. If the sluice were shut, the bed would be bare.' } });
E.push(floor(4760, 480));
E.push({ kind: 'dig', id: 'millSoil', x: 5000, y: 586, w: 50, h: 8, to: { x: 5180, y: 590 }, route: { mission: 'mill', method: 'dig' }, clue: { mission: 'mill', id: 'soil', text: 'Soft silt piled against the mill wall. A digger could go under.' } });
// The mill itself and its wheel are scenery behind all this; the wheel turns once the lever is pulled.
P.push({ type: 'mill', x: 5030, y: G });
E.push({ kind: 'solid', id: 'millHouse', x: 5060, y: 140, w: 60, h: 240, decor: 'stone' });
E.push({ kind: 'door', id: 'millDoor', x: 5060, y: 380, w: 60, h: 120, flag: 'race', decor: 'wood' });
E.push({ kind: 'solid', x: 5060, y: 500, w: 60, h: 56, decor: 'stone' });
E.push({ kind: 'gap', id: 'millArch', x: 5060, y: 556, w: 60, h: 34, maxWeight: 0, route: { mission: 'mill', method: 'tiny' }, clue: { mission: 'mill', id: 'arch', text: 'A low arch under the mill where the water runs through. Tiny chickens only.' } });
E.push({ kind: 'target', id: 'millLever', x: 5150, y: 560, w: 16, h: 30, label: 'Pull the lever', pecks: 2, done: false, sets: ['race'], mission: { id: 'mill' }, look: 'lever' });
E.push({ kind: 'egg', id: 'egg-mill', x: 5215, y: 590, taken: false });
E.push({ kind: 'solid', x: 5240, y: 545, w: 40, h: 45, decor: 'stone' });
E.push({ kind: 'solid', id: 'racePlank', x: 4756, y: 500, w: 308, h: 8, decor: 'plank', oneWay: true, ifFlag: 'race' });
E.push({ kind: 'solid', id: 'pitPlank', x: 5116, y: 500, w: 168, h: 8, decor: 'plank', oneWay: true, ifFlag: 'race' });
E.push(ground(5280, 320));
P.push({ type: 'sign', x: 5420, y: G, text: 'ONWARD' });
P.push({ type: 'tree', x: 5520, y: G, h: 260, variant: 0 });
E.push(corn(5340), corn(5380));

export const WOODS_LEVEL: LevelDef = {
  id: 'woods',
  name: 'The Woods',
  theme: 'woods',
  width: 5600,
  spawn: { x: 140, y: G },
  entities: E,
  props: P,
};

/** Rough x positions of each Woods problem, for the map. */
export const WOODS_X: Record<string, number> = {
  culvert: 930,
  sluice: 1850,
  weir: 2600,
  den: 3900,
  mill: 4900,
};
