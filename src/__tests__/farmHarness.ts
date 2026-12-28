import { FARM_LEVEL } from '../farm/level';
import { World, type Abilities } from '../farm/sim';
import { NO_INPUT, type Input, type LevelDef, type WorldEvent } from '../farm/types';
import { abilitiesOf } from '../game/birds';
import { carrying, type Talent } from '../game/genes';

export const DT = 1 / 60;

/** An ordinary chicken with these whole talents. */
export function bird(...talents: Talent[]): Abilities {
  return abilitiesOf(carrying(...talents, ...talents));
}

export interface Harness {
  world: World;
  events: WorldEvent[];
  step(input?: Partial<Input>): void;
  /** Walk towards x, auto-jumping when blocked. Returns true if arrived. */
  walkTo(x: number, opts?: { maxT?: number; jump?: boolean; up?: boolean; hopFoxes?: boolean }): boolean;
  /** Jump while moving in a direction, holding the button, for t seconds. */
  leap(dir: 1 | -1, t?: number, opts?: { stopAt?: number }): void;
  peck(facing: 1 | -1, times?: number): void;
  wait(t: number): void;
  /** Hand control to another chicken on the outing. */
  swap(to?: number): boolean;
  solved(id: string): WorldEvent | undefined;
}

export function harness(a: Abilities, opts: { flags?: string[]; spawnX?: number; level?: LevelDef; flock?: Abilities[] } = {}): Harness {
  const flock = [a, ...(opts.flock ?? [])].map((abilities) => ({ abilities }));
  const spawn = opts.spawnX !== undefined ? { x: opts.spawnX, y: 500 } : undefined;
  const world = new World(opts.level ?? FARM_LEVEL, { flags: opts.flags ?? [], flock, spawn });
  const events: WorldEvent[] = [];
  const step = (input: Partial<Input> = {}) => {
    events.push(...world.step({ ...NO_INPUT, ...input }, DT));
  };
  const walkTo: Harness['walkTo'] = (x, o = {}) => {
    const maxT = o.maxT ?? 20;
    let blockedFor = 0;
    let lastX = world.chicken.x;
    let hold = 0; // keep the jump button down for a moment after pressing, like a player does
    for (let t = 0; t < maxT; t += DT) {
      const c = world.chicken;
      const dir = x > c.x ? 1 : -1;
      if (Math.abs(c.x - x) < 4) {
        // Arrived: let the chicken land before handing control back.
        for (let w = 0; w < 1.5 && !(c.onGround || c.swimming || c.climbing); w += DT) step();
        return true;
      }
      const grounded = c.onGround || c.swimming;
      const blocked = Math.abs(c.x - lastX) < 0.2 && grounded;
      blockedFor = blocked ? blockedFor + DT : 0;
      lastX = c.x;
      const jumpNow = o.jump !== false && blocked && blockedFor > 0.15 && grounded;
      let hopNow = false;
      let waitNow = false;
      if (o.hopFoxes && c.onGround) {
        for (const e of world.entities) {
          if (e.kind !== 'fox' || e.state === 'asleep' || Math.sign(e.x - c.x) !== dir) continue;
          const d = Math.abs(e.x - c.x);
          const facingMe = Math.sign(c.x - e.x) === e.facing;
          if (facingMe && d < (e.state === 'chase' ? 110 : 70)) hopNow = true;
          else if (!facingMe && d < 70) waitNow = true; // never hop onto a fox's back; follow it
        }
      }
      if (jumpNow || hopNow) hold = 0.3;
      const jumpHeld = hold > 0;
      hold = Math.max(0, hold - DT);
      step({ right: !waitNow && dir > 0, left: !waitNow && dir < 0, up: !!o.up, jump: jumpHeld, jumpPressed: jumpNow || hopNow });
      if (c.busyKind === 'caught' || c.busyKind === 'flounder') return false;
    }
    return false;
  };
  const leap: Harness['leap'] = (dir, t = 1.2, o = {}) => {
    for (let w = 0; w < 1.5 && !(world.chicken.onGround || world.chicken.swimming); w += DT) step();
    step({ right: dir > 0, left: dir < 0, jump: true, jumpPressed: true });
    for (let s = 0; s < t; s += DT) {
      const c = world.chicken;
      const held = s < 0.3;
      const go = o.stopAt === undefined || (dir > 0 ? c.x < o.stopAt : c.x > o.stopAt);
      step({ right: go && dir > 0, left: go && dir < 0, jump: held, jumpPressed: false });
    }
  };
  const peck: Harness['peck'] = (facing, times = 4) => {
    for (let t = 0; t < 1 && !(world.chicken.onGround || world.chicken.swimming); t += DT) step();
    for (let i = 0; i < times; i++) {
      step({ right: facing > 0, left: facing < 0 });
      step({ action: true });
      for (let t = 0; t < 0.3; t += DT) step();
    }
  };
  const wait = (t: number) => { for (let s = 0; s < t; s += DT) step(); };
  const swap = (to?: number) => world.swap(to);
  return {
    world,
    events,
    step,
    walkTo,
    leap,
    peck,
    wait,
    swap,
    solved: (id) => events.find((e) => e.type === 'missionSolved' && e.mission === id),
  };
}

