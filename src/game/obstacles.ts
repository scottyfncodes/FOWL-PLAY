import type { Bird } from './birds';
import { hasTalent, type Talent } from './genes';

/**
 * The course: twelve obstacles between the coop and the mill, in order.
 *
 * What gets past each one is written here and nowhere else, so the pen, the
 * signs out on the course and the last card all say the same thing. The world
 * itself only knows physics.
 */
export interface Way {
  /** The route the simulation records. */
  method: string;
  /** One list of talents for each bird it takes. */
  team: Talent[][];
  /** What to do, for the outing. */
  how: string;
  /** What happened, for the record: "Pickle ...". */
  did: string;
}

export interface Obstacle {
  id: string;
  area: 'farm' | 'woods';
  name: string;
  ways: Way[];
  /** World flags left set once it is cleared: the gate stays open, the plank stays down. */
  opens: string[];
}

const solo = (method: string, talents: Talent[], how: string, did: string): Way => ({ method, team: [talents], how, did });

export const OBSTACLES: Obstacle[] = [
  { id: 'breakfast', area: 'farm', name: 'The Last Sack', opens: ['breakfast'], ways: [solo('peck', [], 'Hop up and peck the sack open.', 'pecked it open')] },
  {
    id: 'gardenGate', area: 'farm', name: 'The Garden Gate', opens: ['gardenGate'],
    ways: [
      solo('jump', ['leap'], 'Jump the hedge from the wheelbarrow, then peck the bolt.', 'jumped the hedge'),
      solo('climb', ['climb'], 'Climb the post, drop over, then peck the bolt.', 'climbed the post'),
      solo('dig', ['dig'], 'Dig in the soft soil, then peck the bolt.', 'dug under the hedge'),
      solo('gap', ['tiny'], 'Squeeze under the hedge, then peck the bolt.', 'squeezed under the hedge'),
    ],
  },
  {
    id: 'pond', area: 'farm', name: 'The Pond', opens: ['pondPlank'],
    ways: [
      solo('swim', ['swim'], 'Swim over and peck the rope.', 'swam it'),
      solo('leap', ['leap', 'fast'], 'Run, leap to the stone, leap again, then peck the rope.', 'cleared it in two leaps'),
    ],
  },
  {
    id: 'barnDoor', area: 'farm', name: 'The Barn Door', opens: ['barnDoor'],
    ways: [
      solo('board', ['strong'], 'Shove through the weak board, then turn and peck the bolt.', 'went through the board'),
      solo('climb', ['climb'], 'Climb to the loft window, drop in, then peck the bolt.', 'climbed in at the loft'),
      solo('flap', ['tiny'], 'Use the cat flap, then turn and peck the bolt.', 'used the cat flap'),
    ],
  },
  { id: 'grainChute', area: 'farm', name: 'The Grain Chute', opens: ['barnBack', 'chute'], ways: [solo('crate', ['strong'], 'Shove the crate onto the plate.', 'shoved the crate onto the plate')] },
  {
    id: 'foxField', area: 'farm', name: 'The Fox Field', opens: ['fieldGate'],
    ways: [
      solo('outrun', ['fast'], 'Hop the fox, outrun it, then peck the bolt.', 'outran the fox'),
      solo('pipe', ['tiny'], 'Take the drainpipe under the field, then peck the bolt.', 'took the drainpipe'),
    ],
  },
  {
    id: 'doorbell', area: 'farm', name: 'The Doorbell', opens: ['bellRung'],
    ways: [
      solo('reach', ['leap'], 'Jump and peck the bell.', 'jumped for the bell'),
      solo('climb', ['climb'], 'Climb the trellis and peck the bell.', 'climbed to the bell'),
    ],
  },
  {
    id: 'culvert', area: 'woods', name: 'The Culvert', opens: ['culvert'],
    ways: [
      solo('pipe', ['tiny', 'swim'], 'Swim through the flooded pipe, then pull the lever.', 'swam the pipe'),
      solo('dive', ['climb', 'swim'], 'Climb the oak, drop in behind the wall and swim to the lever.', 'dived in from the oak'),
    ],
  },
  {
    id: 'sluice', area: 'woods', name: 'The Sunken Sluice', opens: ['sluice'],
    ways: [
      solo('heavy', ['strong', 'swim'], 'Swim out and sit over the sunken plate.', 'sank the plate'),
      solo('crate', ['strong', 'climb'], 'Climb to the ledge and shove the crate in.', 'shoved the crate in'),
    ],
  },
  {
    id: 'weir', area: 'woods', name: 'The Weir', opens: ['weir'],
    ways: [{ method: 'swim', team: [['strong'], ['swim']], how: 'Stand the strong one on the plate. Swap, swim through and pull the lever.', did: 'held the gate and swam it' }],
  },
  { id: 'den', area: 'woods', name: 'The Fox Den', opens: ['den'], ways: [solo('dig', ['fast', 'dig'], 'Outrun the first fox, dig under the second, then peck the bolt.', 'outran one fox and dug under the other')] },
  {
    id: 'mill', area: 'woods', name: 'The Mill', opens: ['race'],
    ways: [
      { method: 'tiny', team: [['climb'], ['tiny']], how: 'Climb up and hold the plate. Swap, take the low arch and pull the lever.', did: 'held the sluice and took the arch' },
      { method: 'dig', team: [['climb'], ['dig']], how: 'Climb up and hold the plate. Swap, dig under the wall and pull the lever.', did: 'held the sluice and dug under' },
    ],
  },
];

/** How many birds go out. */
export const crewOf = (o: Obstacle) => o.ways[0]!.team.length;

const fits = (bird: Bird, talents: Talent[]) => talents.every((t) => hasTalent(bird.genes, t));

/** The way these birds can take, with the birds in the order their parts are written; null if there is none. */
export function wayFor(o: Obstacle, birds: Bird[]): { way: Way; crew: Bird[] } | null {
  if (birds.length !== crewOf(o)) return null;
  const orders = birds.length === 2 ? [birds, [birds[1]!, birds[0]!]] : [birds];
  for (const way of o.ways) for (const crew of orders) if (crew.every((b, i) => fits(b, way.team[i]!))) return { way, crew };
  return null;
}

/** Can this bird do it, or do one part of it? */
export const usefulFor = (o: Obstacle, bird: Bird) => o.ways.some((w) => w.team.some((t) => fits(bird, t)));

/** Every talent that counts here. */
export const wanted = (o: Obstacle): Set<Talent> => new Set(o.ways.flatMap((w) => w.team.flat()));

/** Everything the flock has already opened by the time it gets here. */
export const openedBefore = (o: Obstacle): string[] => OBSTACLES.slice(0, OBSTACLES.indexOf(o)).flatMap((x) => x.opens);
