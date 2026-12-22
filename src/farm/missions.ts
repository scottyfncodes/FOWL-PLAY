import type { Abilities } from '../genetics/abilities';

/**
 * Every problem on the farm. A mission is discovered when a chicken first
 * reaches it, and solved when a chicken operates its mechanism (a bolt, a
 * rope, a bell). Solutions are listed here for the Fowldex and the tests:
 * the world itself only checks physics, so anything that works, works.
 */
export interface SolutionDef {
  /** Route id recorded when the mission is solved this way. */
  method: string;
  /** Short label for the Fowldex ("Squeezed through the gap"). */
  label: string;
  /** The kind of chicken that can do it alone; used by the solvability tests. */
  needs: (a: Abilities) => boolean;
  /** For routes that take more than one chicken: the whole outing party. */
  team?: (flock: Abilities[]) => boolean;
  /** Ability words for the route's stamp ("Tiny + Swim"). */
  stamp: string;
  /**
   * What each chicken on the route needs, as genetics/design needs: one list
   * per chicken. The breeding pen uses it to say who is worth pairing. Left
   * out where a route is about luck or patience rather than genes.
   */
  roles?: string[][];
}

/** Does this party (one to three chickens) have what a route takes? */
export function routeWorks(sol: SolutionDef, flock: Abilities[]): boolean {
  return sol.team ? sol.team(flock) : flock.some((a) => sol.needs(a));
}

/** Can someone other than `i` in the party do it? */
const others = (flock: Abilities[], i: number) => flock.filter((_, j) => j !== i);
const sumWeight = (flock: Abilities[]) => flock.reduce((n, a) => n + a.weight, 0);

export interface MissionDef {
  id: string;
  order: number;
  name: string;
  /** Deadpan headline printed when it is solved. */
  done: string;
  /** The tangible problem, as first encountered. */
  problem: string;
  /** Shown on the board after solving. */
  afterword: string;
  reward: number;
  solutions: SolutionDef[];
  /** Ids of world flags this mission opens. */
  opens: string[];
  /** Optional side mission: not required for the main chain. */
  optional?: boolean;
  /** Which map it is on. */
  area: 'farm' | 'woods';
  /** Flags to clear when replaying it to find another way. */
  resets: string[];
  /** Needs more than one chicken on the outing. */
  coop?: boolean;
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'breakfast',
    area: 'farm',
    resets: ['breakfast'],
    order: 0,
    name: 'Breakfast',
    done: 'Breakfast served.',
    problem: 'Somebody left the feed sack on the crate again. It needs opening, and nobody with thumbs is around.',
    afterword: 'The sack is open. Everyone ate. Nobody said thank you.',
    reward: 15,
    solutions: [{ method: 'peck', label: 'Hopped up and pecked it open', needs: () => true, stamp: 'Anyone' }],
    opens: [],
  },
  {
    id: 'gardenGate',
    area: 'farm',
    resets: ['gardenGate'],
    order: 1,
    name: 'The Garden Gate',
    done: 'Gate opened.',
    problem: 'The garden is behind a hedge and a bolted gate. There is a gap at the bottom, a wheelbarrow, a rough post, soft soil, and a latch far too high for a chicken. What kind of chicken gets in?',
    afterword: 'The gate stands open for the whole flock now.',
    reward: 40,
    solutions: [
      { method: 'gap', label: 'Squeezed through the gap under the hedge', needs: (a) => a.tiny, stamp: 'Tiny', roles: [['tiny']] },
      { method: 'jump', label: 'Jumped the hedge from the wheelbarrow', needs: (a) => a.jump >= 4, stamp: 'Jump 4', roles: [['jump>=4']] },
      { method: 'glide', label: 'Flapped over the top', needs: (a) => a.glide, stamp: 'Glide', roles: [['glide']] },
      { method: 'dig', label: 'Dug under it', needs: (a) => a.dig, stamp: 'Dig', roles: [['dig']] },
      { method: 'climb', label: 'Climbed the post', needs: (a) => a.climb, stamp: 'Climb', roles: [['climb']] },
      { method: 'latch', label: 'Reached the latch', needs: (a) => a.jump + (a.longLegs ? 1 : 0) >= 4, stamp: 'Reach 4', roles: [['reach>=4']] },
    ],
    opens: ['gardenGate'],
  },
  {
    id: 'crows',
    area: 'farm',
    resets: ['crowsGone'],
    order: 2,
    name: 'Crows in the Beds',
    done: 'Crows dispersed.',
    problem: 'A gang of crows is eating the garden seed. They lift off when a chicken comes close and land again the moment it leaves.',
    afterword: 'The crows have moved to the neighbours. The neighbours can deal with it.',
    reward: 35,
    solutions: [
      { method: 'crow', label: 'Crowed them off', needs: (a) => a.crow >= 2, stamp: 'Crow 2', roles: [['crow>=2']] },
      { method: 'aggressive', label: 'Picked a fight and won', needs: (a) => a.aggressive, stamp: 'Fierce' },
      { method: 'chase', label: 'Chased them down', needs: (a) => a.brave && a.speed >= 3, stamp: 'Brave + Fast', roles: [['brave', 'speed>=3']] },
    ],
    opens: [],
    optional: true,
  },
  {
    id: 'pond',
    area: 'farm',
    resets: ['pondPlank'],
    order: 3,
    name: 'The Pond',
    done: 'Plank dropped.',
    problem: 'The pond sits between the garden and the barn. A plank is propped on the far bank, tied up with a rope. Get over there and cut it loose.',
    afterword: 'The plank lies across the pond. Dry feet for everyone.',
    reward: 50,
    solutions: [
      { method: 'swim', label: 'Swam across', needs: (a) => a.swim, stamp: 'Swim', roles: [['swim']] },
      { method: 'wade', label: 'Waded the shallows and hopped the stone', needs: (a) => a.wade, stamp: 'Long legs', roles: [['wade']] },
      { method: 'glide', label: 'Glided over from the bank', needs: (a) => a.glide, stamp: 'Glide', roles: [['glide']] },
      { method: 'leap', label: 'Leapt from stone to stone', needs: (a) => a.jump >= 5 && a.speed >= 4, stamp: 'Jump 5 + Fast', roles: [['jump>=5', 'speed>=4']] },
    ],
    opens: ['pondPlank'],
  },
  {
    id: 'barnDoor',
    area: 'farm',
    resets: ['barnDoor', 'barnBoard'],
    order: 4,
    name: 'The Barn Door',
    done: 'Barn opened.',
    problem: 'The barn is shut. There is a weak board at the bottom of the door, a cat flap, a latch absurdly high up, a loft window, and a tree that leans towards it.',
    afterword: 'The barn door is bolted open. It smells of hay and secrets.',
    reward: 60,
    solutions: [
      { method: 'board', label: 'Broke through the weak board', needs: (a) => a.strength >= 3 || a.beak >= 2, stamp: 'Strong or Beak', roles: [['strength>=3']] },
      { method: 'flap', label: 'Used the cat flap', needs: (a) => a.tiny, stamp: 'Tiny', roles: [['tiny']] },
      { method: 'latch', label: 'Reached the latch', needs: (a) => a.jump + (a.longLegs ? 1 : 0) >= 6, stamp: 'Reach 6' },
      { method: 'climb', label: 'Climbed in through the loft window', needs: (a) => a.climb, stamp: 'Climb', roles: [['climb']] },
      { method: 'hidden', label: 'Found the old tunnel under the wall', needs: (a) => a.curious, stamp: 'Curious' },
    ],
    opens: ['barnDoor'],
  },
  {
    id: 'grainChute',
    area: 'farm',
    resets: ['barnBack', 'chute'],
    order: 5,
    name: 'The Grain Chute',
    done: 'Chute opened.',
    problem: 'Inside the barn, a pressure plate works the grain chute and the back door. It wants a lot of weight on it. There is a crate.',
    afterword: 'Grain everywhere. The back door swings open onto the field.',
    reward: 60,
    solutions: [
      { method: 'heavy', label: 'Stood on the plate', needs: (a) => a.weight >= 5, stamp: 'Heavy', roles: [['heavy']] },
      { method: 'crate', label: 'Shoved the crate onto the plate', needs: (a) => a.strength >= 2, stamp: 'Strong', roles: [['strength>=2']] },
      { method: 'pile', label: 'Two chickens stood on it together', needs: () => false, team: (f) => f.length >= 2 && sumWeight(f) >= 5, stamp: 'Two chickens' },
    ],
    opens: ['barnBack'],
  },
  {
    id: 'foxField',
    area: 'farm',
    resets: ['fieldGate'],
    order: 6,
    name: 'The Fox Field',
    done: 'Field crossed.',
    problem: 'Between the barn and the farmhouse is a field. A fox lives in it. The gate on the far side is bolted from this side, which was thoughtless.',
    afterword: 'The fox has given up and gone to sleep. The field gate stays open.',
    reward: 80,
    solutions: [
      { method: 'pipe', label: 'Took the drainpipe under the field', needs: (a) => a.tiny, stamp: 'Tiny', roles: [['tiny']] },
      { method: 'sneak', label: 'Slipped past unnoticed', needs: (a) => a.sneaky, stamp: 'Sneaky', roles: [['sneaky']] },
      { method: 'outrun', label: 'Outran the fox', needs: (a) => a.speed >= 5, stamp: 'Fast 5', roles: [['speed>=5']] },
      { method: 'brave', label: 'Stared the fox down', needs: (a) => a.brave && a.strength >= 3, stamp: 'Brave + Strong', roles: [['brave', 'strength>=3']] },
      { method: 'timing', label: 'Hid in the bushes and waited for its back to turn', needs: () => true, stamp: 'Patience' },
    ],
    opens: ['fieldGate'],
  },
  {
    id: 'doorbell',
    area: 'farm',
    resets: ['bellRung', 'farmerOut'],
    order: 7,
    name: 'The Doorbell',
    done: 'Doorbell pressed.',
    problem: 'The farmhouse has a doorbell. It is very high up, as doorbells are. Ring it.',
    afterword: 'The farmer answered the door and found a chicken. Round the back of the house, the hedge has a gap in it. The woods start there.',
    reward: 120,
    solutions: [
      { method: 'reach', label: 'Jumped up and pressed it', needs: (a) => a.jump + (a.longLegs ? 1 : 0) >= 5, stamp: 'Reach 5', roles: [['reach>=5']] },
      { method: 'crate', label: 'Pushed a crate under it', needs: (a) => a.strength >= 2 && a.jump >= 3, stamp: 'Strong + Jump', roles: [['strength>=2', 'jump>=3']] },
      { method: 'climb', label: 'Climbed the trellis', needs: (a) => a.climb, stamp: 'Climb', roles: [['climb']] },
      { method: 'glide', label: 'Glided onto the porch roof from the oak', needs: (a) => a.glide && a.climb, stamp: 'Glide + Climb', roles: [['glide', 'climb']] },
      { method: 'crow', label: 'Crowed until the farmer came out', needs: (a) => a.crow >= 3, stamp: 'Crow 3', roles: [['crow>=3']] },
    ],
    opens: [],
  },
  // ---------------------------------------------------------------------------
  // The Woods: every way through takes two talents, in one chicken or in two.
  // ---------------------------------------------------------------------------
  {
    id: 'culvert',
    area: 'woods',
    resets: ['culvert'],
    order: 8,
    name: 'The Culvert',
    done: 'Culvert crossed.',
    problem: 'The path runs into an old stone road with a stream under it. The gate in the road is bolted from the far side. There is a flooded pipe, an ivy oak, and a wide millpond beyond.',
    afterword: 'The road gate is open and somebody has laid planks over the water.',
    reward: 100,
    solutions: [
      { method: 'pipe', label: 'Swam the flooded pipe', needs: (a) => a.tiny && a.swim, stamp: 'Tiny + Swim', roles: [['tiny', 'swim']] },
      { method: 'glide', label: 'Climbed the oak and glided over the millpond', needs: (a) => a.climb && a.glide, stamp: 'Climb + Glide', roles: [['climb', 'glide']] },
      { method: 'dive', label: 'Climbed the oak and swam the millpond', needs: (a) => a.climb && a.swim, stamp: 'Climb + Swim', roles: [['climb', 'swim']] },
    ],
    opens: ['culvert'],
  },
  {
    id: 'sluice',
    area: 'woods',
    resets: ['sluice'],
    order: 9,
    name: 'The Sunken Sluice',
    done: 'Sluice raised.',
    problem: 'A sluice gate blocks the path. The plate that lifts it lies on the bottom of a deep pond. A crate sits on a ledge high above the water.',
    afterword: 'The sluice gate is up and a plank crosses the pond.',
    reward: 110,
    solutions: [
      { method: 'heavy', label: 'Trod water right over the plate', needs: (a) => a.weight >= 5 && a.swim, stamp: 'Heavy + Swim', roles: [['heavy', 'swim']] },
      { method: 'crate', label: 'Climbed up and shoved the crate in', needs: (a) => a.climb && a.strength >= 3, stamp: 'Climb + Strong 3', roles: [['climb', 'strength>=3']] },
    ],
    opens: ['sluice'],
  },
  {
    id: 'weir',
    area: 'woods',
    resets: ['weir'],
    coop: true,
    order: 10,
    name: 'The Weir',
    done: 'Weir opened.',
    problem: 'The weir gate only lifts while something heavy stands on its plate, and the lever is across deep water on the other side. One chicken cannot be in two places.',
    afterword: 'The weir gate is pinned open. A plank runs under the walkway.',
    reward: 130,
    solutions: [
      { method: 'swim', label: 'A heavy hen held the gate while a swimmer went through', needs: () => false, team: (f) => f.some((a, i) => a.swim && others(f, i).some((h) => h.weight >= 5)), stamp: 'Heavy, then Swim', roles: [['swim'], ['heavy']] },
      { method: 'pile', label: 'Two hens held the gate together while a third swam', needs: () => false, team: (f) => f.length >= 3 && f.some((a, i) => a.swim && sumWeight(others(f, i)) >= 5), stamp: 'Two holders, then Swim' },
    ],
    opens: ['weir'],
  },
  {
    id: 'den',
    area: 'woods',
    resets: ['den'],
    order: 11,
    name: 'The Fox Den',
    done: 'Den passed.',
    problem: 'Two foxes keep the hollow. The first dozes by its den and smells everything that passes. The second watches the path. Neither is impressed by bravado.',
    afterword: 'Both foxes are asleep. They have earned it.',
    reward: 140,
    solutions: [
      { method: 'sneak', label: 'Outran one fox and tiptoed past the other', needs: (a) => a.speed >= 5 && a.sneaky, stamp: 'Fast 5 + Sneaky', roles: [['speed>=5', 'sneaky']] },
      { method: 'dig', label: 'Outran one fox and dug under the other', needs: (a) => a.speed >= 5 && a.dig, stamp: 'Fast 5 + Dig', roles: [['speed>=5', 'dig']] },
    ],
    opens: ['den'],
  },
  {
    id: 'mill',
    area: 'woods',
    resets: ['race'],
    coop: true,
    order: 12,
    name: 'The Mill Race',
    done: 'Mill wheel turning.',
    problem: 'The mill race runs fast and deep. High on the mill wall, a plate shuts the sluice, but only while somebody stands on it. The lever is underneath the mill.',
    afterword: 'The wheel turns again. Past the mill the woods carry on, further than anybody has walked.',
    reward: 160,
    solutions: [
      { method: 'tiny', label: 'One held the sluice shut while a tiny one went through the arch', needs: () => false, team: (f) => f.some((a, i) => a.tiny && others(f, i).some((h) => h.climb && h.weight >= 1)), stamp: 'Climb, then Tiny', roles: [['tiny'], ['climb', 'weight>=1']] },
      { method: 'dig', label: 'One held the sluice shut while a digger went under the wall', needs: () => false, team: (f) => f.some((a, i) => a.dig && others(f, i).some((h) => h.climb && h.weight >= 1)), stamp: 'Climb, then Dig', roles: [['dig'], ['climb', 'weight>=1']] },
    ],
    opens: ['race'],
  },
];

export const MISSION_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export const MAIN_MISSIONS = MISSIONS.filter((m) => !m.optional);

/** Field notes learned by failing at things. */
export const LORE: Record<string, { title: string; text: string }> = {
  heavyWings: { title: 'Big wings are not enough', text: 'A big-winged chicken flapped hard and dropped like a sack of feed. Wings need a light body under them.' },
  frizzleNoGlide: { title: 'Curly feathers do not fly', text: 'Frizzled feathers let the air straight through. No lift at all.' },
  rumplessNoGlide: { title: 'No tail, no steering', text: 'A rumpless chicken tried to glide and went sideways. Tails matter.' },
  fluffySink: { title: 'Fluff soaks through', text: 'Webbed feet, fluffy feathers: the feet paddled, the feathers sank. Swimmers need sleek plumage.' },
  bootsNoDig: { title: 'Boots get in the way', text: 'Digging claws under feathered feet just make mud. Clean legs only.' },
  silkieNoClimb: { title: 'Silkie fluff snags', text: 'Gripping toes under silkie plumage: every attempt to climb ended in a tangle. The toes are there, though, and they can be passed on.' },
  silkieGrounded: { title: 'Silkie feathers are not wings', text: 'Silkie plumage is beautiful and completely useless in the air.' },
  slowGiant: { title: 'Giants are slow', text: 'Sheer size costs pace. A fox knows this.' },
  skittishFreeze: { title: 'Skittish chickens freeze', text: 'The moment the fox looked up, this chicken stopped dead. Nerve is a trait too.' },
};
