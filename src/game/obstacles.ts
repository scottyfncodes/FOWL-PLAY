import type { Bird } from './birds';
import { hasTalent, type Talent } from './genes';

/**
 * The course: twelve obstacles between the coop and the mill, in order. Each is
 * one screen (see farm/stages.ts), and the corn is always at the far side.
 *
 * What gets past each one is written here and nowhere else, so the pen, the
 * signs on the stage and the last card all say the same thing. The stage itself
 * only knows physics.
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
  name: string;
  ways: Way[];
}

const solo = (method: string, talents: Talent[], how: string, did: string): Way => ({ method, team: [talents], how, did });

export const OBSTACLES: Obstacle[] = [
  { id: 'hay', name: 'The Hay Stack', ways: [solo('hop', [], 'Hop up the bales to the corn.', 'hopped up the bales')] },
  {
    id: 'hedge', name: 'The Garden Hedge',
    ways: [
      solo('leap', ['leap'], 'Leap clean over the hedge.', 'cleared the hedge in one'),
      solo('climb', ['climb'], 'Climb the ivy and drop over.', 'went up the ivy'),
      solo('dig', ['dig'], 'Dig down in the soft soil.', 'dug under the hedge'),
      solo('tiny', ['tiny'], 'Walk through the little arch.', 'strolled through the arch'),
    ],
  },
  {
    id: 'pond', name: 'The Lily Pond',
    ways: [
      solo('swim', ['swim'], 'Swim across.', 'swam it'),
      solo('pads', ['tiny'], 'Hop from pad to pad.', 'crossed on the lily pads'),
    ],
  },
  {
    id: 'pumpkins', name: 'Runaway Pumpkins',
    ways: [
      solo('leap', ['leap'], 'Leap over every pumpkin.', 'leapt every pumpkin'),
      solo('smash', ['strong'], 'Run straight through them.', 'ran right through them'),
    ],
  },
  {
    id: 'fox', name: 'The Sleeping Fox',
    ways: [
      solo('dash', ['fast'], 'Dash past before he is up.', 'was gone before the fox was up'),
      solo('dig', ['dig'], 'Dig down and go under him.', 'dug right under the fox'),
    ],
  },
  {
    id: 'roof', name: 'The Weathercock',
    ways: [
      solo('climb', ['climb'], 'Climb the ivy to the roof.', 'climbed the ivy'),
      solo('leap', ['leap'], 'Leap to the porch, then the roof.', 'took the house in two leaps'),
    ],
  },
  {
    id: 'cow', name: 'The Cow in the Way',
    ways: [
      solo('shove', ['strong'], 'Shove her along.', 'moved the cow'),
      solo('under', ['tiny'], 'Walk underneath her.', 'walked under the cow'),
    ],
  },
  {
    id: 'seesaw', name: 'The Seesaw',
    ways: [{ method: 'fling', team: [['tiny'], ['strong']], how: 'Tiny on the low end. Swap. Strong on the high end.', did: 'made the seesaw work' }],
  },
  {
    id: 'wall', name: 'The Flooded Wall',
    ways: [
      solo('pipe', ['tiny', 'swim'], 'Swim through the little arch.', 'swam through the arch'),
      solo('over', ['climb', 'swim'], 'Swim to the ivy, climb it and drop in.', 'swam, climbed and swam'),
    ],
  },
  {
    id: 'bridge', name: 'The Broken Bridge',
    ways: [
      solo('leap', ['fast', 'leap'], 'Run at the gap and leap.', 'leapt the gap at a run'),
      solo('ford', ['swim', 'climb'], 'Drop in, swim over, climb the ivy.', 'swam the river and climbed out'),
    ],
  },
  {
    id: 'boulder', name: 'The Boulder',
    ways: [
      solo('smash', ['climb', 'strong'], 'Climb up and shove the boulder off.', 'put a boulder through the wall'),
      solo('dig', ['climb', 'dig'], 'Climb up and dig down the soft seam.', 'dug from the cliff to the corn'),
    ],
  },
  {
    id: 'mill', name: 'The Mill',
    ways: [{ method: 'flood', team: [['fast'], ['swim']], how: 'Get the wheel running. Swap, and swim up with the water.', did: 'filled the tank and turned the mill' }],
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
