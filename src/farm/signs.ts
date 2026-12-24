/**
 * Signs on the course: a small tag beside every way past an obstacle, saying
 * what it takes in the same words as the badges, and a marker over the thing
 * that has to be worked. A tag lights up when the chicken being steered has
 * what it says. The words come from the obstacle's own ways (see missions), so
 * each sign only names the route it stands beside.
 */
export interface Sign {
  /** Which route it stands beside. */
  method: string;
  x: number;
  y: number;
  /** Which of a team route's parts it is about. */
  role?: number;
}

export interface Post {
  signs: Sign[];
  /** What has to be worked: bolts, ropes, plates, levers. */
  goals: { x: number; y: number }[];
}

export const POSTS: Record<string, Post> = {
  breakfast: { signs: [], goals: [{ x: 330, y: 432 }] },
  gardenGate: {
    signs: [
      { method: 'dig', x: 610, y: 462 },
      { method: 'glide', x: 676, y: 386 },
      { method: 'jump', x: 676, y: 402 },
      { method: 'climb', x: 738, y: 424 },
      { method: 'latch', x: 724, y: 330 },
      { method: 'gap', x: 806, y: 462 },
    ],
    goals: [{ x: 858, y: 470 }],
  },
  crows: { signs: [{ method: 'crow', x: 1180, y: 420 }, { method: 'aggressive', x: 1180, y: 436 }, { method: 'chase', x: 1180, y: 452 }], goals: [] },
  pond: {
    signs: [{ method: 'glide', x: 1520, y: 400 }, { method: 'wade', x: 1600, y: 474 }, { method: 'swim', x: 1700, y: 474 }, { method: 'leap', x: 1740, y: 430 }],
    goals: [{ x: 1952, y: 440 }],
  },
  barnDoor: {
    signs: [{ method: 'latch', x: 2076, y: 268 }, { method: 'climb', x: 2002, y: 396 }, { method: 'board', x: 2064, y: 428 }, { method: 'flap', x: 2086, y: 456 }, { method: 'hidden', x: 2010, y: 512 }],
    goals: [{ x: 2138, y: 470 }],
  },
  grainChute: { signs: [{ method: 'crate', x: 2282, y: 440 }, { method: 'heavy', x: 2435, y: 456 }], goals: [{ x: 2435, y: 484 }] },
  foxField: {
    signs: [{ method: 'pipe', x: 2844, y: 480 }, { method: 'sneak', x: 2890, y: 400 }, { method: 'outrun', x: 2890, y: 416 }, { method: 'brave', x: 2890, y: 432 }, { method: 'timing', x: 2978, y: 452 }],
    goals: [{ x: 3533, y: 470 }],
  },
  doorbell: {
    signs: [{ method: 'glide', x: 3713, y: 424 }, { method: 'crate', x: 4022, y: 396 }, { method: 'crow', x: 4186, y: 440 }, { method: 'climb', x: 4236, y: 400 }, { method: 'reach', x: 4270, y: 250 }],
    goals: [{ x: 4296, y: 268 }],
  },
  culvert: { signs: [{ method: 'glide', x: 784, y: 410 }, { method: 'dive', x: 784, y: 426 }, { method: 'pipe', x: 870, y: 486 }], goals: [{ x: 1408, y: 462 }] },
  sluice: { signs: [{ method: 'crate', x: 1640, y: 424 }, { method: 'heavy', x: 1850, y: 472 }], goals: [{ x: 1850, y: 574 }] },
  weir: { signs: [{ method: 'swim', role: 0, x: 2480, y: 456 }, { method: 'swim', role: 1, x: 2680, y: 476 }], goals: [{ x: 2998, y: 462 }] },
  den: { signs: [{ method: 'sneak', x: 3330, y: 424 }, { method: 'dig', x: 3330, y: 440 }], goals: [{ x: 4457, y: 470 }] },
  mill: { signs: [{ method: 'tiny', role: 0, x: 4650, y: 420 }, { method: 'dig', role: 1, x: 5012, y: 548 }, { method: 'tiny', role: 1, x: 5096, y: 530 }], goals: [{ x: 5158, y: 550 }] },
};
