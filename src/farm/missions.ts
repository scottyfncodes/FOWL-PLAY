import type { Abilities } from '../genetics/abilities';
import { meets, wayLabel } from '../genetics/design';

/**
 * The course: every obstacle between the coop and the mill, in order.
 *
 * The mill has stopped, the mill grinds the feed, and the farmer is asleep.
 * So the flock has to get from one end to the other. An obstacle is cleared
 * when a chicken works its mechanism (a bolt, a rope, a bell). What it takes
 * is written down here in the same words as the badges on the chickens, and
 * everything that lists it (the course page, the breeding page, the tags in
 * the world, the pause card) reads it from here. The world itself only checks
 * physics, so anything that works, works.
 */
export interface SolutionDef {
  /** Route id recorded when the obstacle is cleared this way. */
  method: string;
  /** What happened, for the record ("Squeezed through the gap"). */
  label: string;
  /** What to do, as an instruction ("Squeeze through the gap under the hedge"). */
  how: string;
  /** The kind of chicken that can do it alone; used by the solvability tests. */
  needs: (a: Abilities) => boolean;
  /**
   * For one chicken: the talents it takes, as need words (see genetics/design).
   * Each list is enough on its own; an empty list means any chicken will do.
   */
  ways?: string[][];
  /** For routes that take more than one chicken: the whole outing party. */
  team?: (flock: Abilities[]) => boolean;
  /** For a party where each chicken has its own part: what each one needs. */
  roles?: string[][];
  /** For a party with no fixed parts: what it takes, in words. */
  crew?: string;
}

/** Does this party (one to three chickens) have what a route takes? */
export function routeWorks(sol: SolutionDef, flock: Abilities[]): boolean {
  return sol.team ? sol.team(flock) : flock.some((a) => sol.needs(a));
}

/** A combination in badge words; an empty one is open to anybody. */
export const comboWords = (combo: string[]) => (combo.length ? wayLabel(combo) : 'Anyone');

/** What a route takes, in one line: "Tiny", "Strong 3 or Beak 2", "Two chickens: Heavy, and Swim". */
export function routeWords(sol: SolutionDef): string {
  if (sol.roles) return `Two chickens: ${sol.roles.map(comboWords).join(', and ')}`;
  if (sol.crew) return sol.crew;
  return (sol.ways ?? [[]]).map(comboWords).join(' or ');
}

/** Can someone other than `i` in the party do it? */
const others = (flock: Abilities[], i: number) => flock.filter((_, j) => j !== i);
const sumWeight = (flock: Abilities[]) => flock.reduce((n, a) => n + a.weight, 0);

/** A route for one chicken: any of these combinations gets it past. */
const solo = (method: string, how: string, label: string, ...ways: string[][]): SolutionDef => ({
  method,
  how,
  label,
  ways,
  needs: (a) => ways.some((combo) => combo.every((n) => meets(a, n))),
});

export interface MissionDef {
  id: string;
  order: number;
  name: string;
  /** Deadpan headline printed when it is cleared. */
  done: string;
  /** What is in the way. */
  barrier: string;
  /** What has to be done about it. */
  task: string;
  /** What clearing it changed. */
  afterword: string;
  reward: number;
  solutions: SolutionDef[];
  /** Ids of world flags this obstacle opens. */
  opens: string[];
  /** On the way but not in the way: the course carries on without it. */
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
    name: 'The Last Sack',
    done: 'Breakfast served.',
    barrier: 'The last sack of feed on the farm is tied shut, on top of a crate.',
    task: 'Hop onto the crate and peck the sack open.',
    afterword: 'Everyone ate. That was the last of the feed until somebody starts the mill.',
    reward: 15,
    solutions: [solo('peck', 'Hop up and peck it open', 'Hopped up and pecked it open', [])],
    opens: [],
  },
  {
    id: 'gardenGate',
    area: 'farm',
    resets: ['gardenGate'],
    order: 1,
    name: 'The Garden Gate',
    done: 'Gate opened.',
    barrier: 'A tall hedge, and a gate bolted on the far side.',
    task: 'Get past the hedge and peck the bolt.',
    afterword: 'The gate stands open for the whole flock now.',
    reward: 40,
    solutions: [
      solo('gap', 'Squeeze through the gap under the hedge', 'Squeezed through the gap under the hedge', ['tiny']),
      solo('jump', 'Jump the hedge from the wheelbarrow', 'Jumped the hedge from the wheelbarrow', ['jump>=4']),
      solo('latch', 'Stretch up and peck the latch from this side', 'Reached the latch', ['longLegs', 'jump>=3']),
      solo('glide', 'Flap over from the wheelbarrow', 'Flapped over the top', ['glide']),
      solo('dig', 'Dig under the hedge', 'Dug under it', ['dig']),
      solo('climb', 'Climb the rough post and drop over', 'Climbed the post', ['climb']),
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
    barrier: 'Crows eating the garden seed. They lift off when a chicken comes close and land again when it leaves.',
    task: 'Drive them off for good. They are not in the way, only in the garden.',
    afterword: 'The crows have moved to the neighbours. The neighbours can deal with it.',
    reward: 35,
    solutions: [
      solo('crow', 'Crow until they leave', 'Crowed them off', ['crow>=2']),
      solo('aggressive', 'Pick a fight', 'Picked a fight and won', ['aggressive']),
      solo('chase', 'Chase them down', 'Chased them down', ['brave', 'speed>=3']),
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
    barrier: 'Deep water, with a plank tied upright on the far bank.',
    task: 'Get across and peck the rope. The plank comes down for everyone.',
    afterword: 'The plank lies across the pond. Dry feet for everyone.',
    reward: 50,
    solutions: [
      solo('swim', 'Swim across', 'Swam across', ['swim']),
      solo('wade', 'Wade the shallows and hop the stone', 'Waded the shallows and hopped the stone', ['longLegs']),
      solo('glide', 'Glide over from the dock', 'Glided over from the bank', ['glide']),
      solo('leap', 'Run and leap by way of the stone', 'Leapt from stone to stone', ['jump>=5', 'speed>=4']),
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
    barrier: 'The path runs through the barn, and the barn is shut.',
    task: 'Get inside and peck the bolt, or reach the latch from outside.',
    afterword: 'The barn door is bolted open. It smells of hay and secrets.',
    reward: 60,
    solutions: [
      solo('board', 'Break the weak board at the bottom of the door', 'Broke through the weak board', ['strength>=3'], ['beak>=2']),
      solo('flap', 'Go in by the cat flap', 'Used the cat flap', ['tiny']),
      solo('climb', 'Climb the wall to the loft window', 'Climbed in through the loft window', ['climb']),
      solo('latch', 'Jump up and peck the latch', 'Reached the latch', ['longLegs', 'jump>=5']),
      solo('hidden', 'Notice the old tunnel by the wall', 'Found the old tunnel under the wall', ['curious']),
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
    barrier: 'The way out of the barn. The back door opens when enough weight presses the plate in the floor.',
    task: 'Put something heavy on the plate.',
    afterword: 'The back door is open. The chute gave one handful of grain and then dust: it is fed from the mill.',
    reward: 60,
    solutions: [
      solo('heavy', 'Stand on the plate', 'Stood on the plate', ['heavy']),
      solo('crate', 'Shove the crate onto the plate', 'Shoved the crate onto the plate', ['strength>=2']),
      { method: 'pile', how: 'Stand on it together', label: 'Two chickens stood on it together', needs: () => false, team: (f) => f.length >= 2 && sumWeight(f) >= 5, crew: 'Two chickens, heavy enough together' },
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
    barrier: 'An open field with a fox in it, and a bolted gate on the far side.',
    task: 'Reach the gate and peck the bolt without being caught.',
    afterword: 'The fox has given up and gone to sleep. The field gate stays open.',
    reward: 80,
    solutions: [
      solo('pipe', 'Take the drainpipe under the field', 'Took the drainpipe under the field', ['tiny']),
      solo('sneak', 'Slip past unnoticed', 'Slipped past unnoticed', ['sneaky']),
      solo('outrun', 'Outrun the fox', 'Outran the fox', ['speed>=5']),
      solo('brave', 'Stare the fox down', 'Stared the fox down', ['brave', 'strength>=3']),
      solo('timing', 'Hide in the bushes and go when its back is turned', 'Hid in the bushes and waited for its back to turn', []),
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
    barrier: 'The farmer is asleep indoors. The doorbell is very high up, as doorbells are.',
    task: 'Ring the bell, or make enough noise to count as one.',
    afterword: 'The farmer opened the door, looked at a chicken, said "not now" and went back to bed. The mill is through the woods. It will have to be the flock.',
    reward: 120,
    solutions: [
      solo('reach', 'Jump up and press it', 'Jumped up and pressed it', ['longLegs', 'jump>=4'], ['jump>=5']),
      solo('crate', 'Push the crate under it and jump from there', 'Pushed a crate under it', ['strength>=2', 'jump>=3']),
      solo('climb', 'Climb the trellis', 'Climbed the trellis', ['climb']),
      solo('crow', 'Crow until the farmer comes out', 'Crowed until the farmer came out', ['crow>=3']),
      solo('glide', 'Climb the oak and glide to the porch roof', 'Glided onto the porch roof from the oak', ['climb', 'glide']),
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
    barrier: 'An old stone road across the path, its gate bolted, with deep water in front and behind.',
    task: 'Get over or under the road, cross the water and pull the lever.',
    afterword: 'The road gate is open and somebody has laid planks over the water.',
    reward: 100,
    solutions: [
      solo('pipe', 'Swim the flooded pipe under the road', 'Swam the flooded pipe', ['tiny', 'swim']),
      solo('glide', 'Climb the oak and glide over the water', 'Climbed the oak and glided over the millpond', ['climb', 'glide']),
      solo('dive', 'Climb the oak, drop in and swim', 'Climbed the oak and swam the millpond', ['climb', 'swim']),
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
    barrier: 'A sluice gate shuts the path. The plate that lifts it is at the bottom of a deep pond.',
    task: 'Press the plate under the water.',
    afterword: 'The sluice gate is up and a plank crosses the pond.',
    reward: 110,
    solutions: [
      solo('heavy', 'Swim out and sit low over the plate', 'Trod water right over the plate', ['heavy', 'swim']),
      solo('crate', 'Climb to the ledge and shove the crate in', 'Climbed up and shoved the crate in', ['climb', 'strength>=3']),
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
    barrier: 'A gate that only stays up while something heavy stands on its plate, and deep water behind it.',
    task: 'One chicken stands on the plate. Another swims through and pulls the lever.',
    afterword: 'The weir gate is pinned open. A plank runs under the walkway.',
    reward: 130,
    solutions: [
      { method: 'swim', how: 'A heavy one holds the gate, a swimmer goes through', label: 'A heavy hen held the gate while a swimmer went through', needs: () => false, team: (f) => f.some((a, i) => a.swim && others(f, i).some((h) => h.weight >= 5)), roles: [['heavy'], ['swim']] },
      { method: 'pile', how: 'Two hold the gate together, a swimmer goes through', label: 'Two hens held the gate together while a third swam', needs: () => false, team: (f) => f.length >= 3 && f.some((a, i) => a.swim && sumWeight(others(f, i)) >= 5), crew: 'Three chickens: Swim, and two heavy enough together' },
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
    barrier: 'Two foxes. The first wakes at the smell of a chicken and gives chase. The second watches the path.',
    task: 'Outrun the first, get past the second and peck the bolt.',
    afterword: 'Both foxes are asleep. They have earned it.',
    reward: 140,
    solutions: [
      solo('sneak', 'Outrun one and tiptoe past the other', 'Outran one fox and tiptoed past the other', ['speed>=5', 'sneaky']),
      solo('dig', 'Outrun one and dig under the other', 'Outran one fox and dug under the other', ['speed>=5', 'dig']),
    ],
    opens: ['den'],
  },
  {
    id: 'mill',
    area: 'woods',
    resets: ['race'],
    coop: true,
    order: 12,
    name: 'The Mill',
    done: 'Mill wheel turning.',
    barrier: 'Fast water between you and the lever that starts the wheel. It drains while somebody stands on the plate high on the wall.',
    task: 'One climbs up and stands on the plate. Another walks the dry bed, gets under the mill and pulls the lever.',
    afterword: 'The wheel is turning, and there is feed again.',
    reward: 160,
    solutions: [
      { method: 'tiny', how: 'A climber holds the plate, a tiny one takes the low arch', label: 'One held the sluice shut while a tiny one went through the arch', needs: () => false, team: (f) => f.some((a, i) => a.tiny && others(f, i).some((h) => h.climb && h.weight >= 1)), roles: [['climb', 'weight>=1'], ['tiny']] },
      { method: 'dig', how: 'A climber holds the plate, a digger goes under the wall', label: 'One held the sluice shut while a digger went under the wall', needs: () => false, team: (f) => f.some((a, i) => a.dig && others(f, i).some((h) => h.climb && h.weight >= 1)), roles: [['climb', 'weight>=1'], ['dig']] },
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

/** "2 of 12" for the obstacles in the way; the extra ones have no number. */
export function stopNumber(def: MissionDef): string {
  return def.optional ? 'extra' : `${MAIN_MISSIONS.indexOf(def) + 1} of ${MAIN_MISSIONS.length}`;
}
