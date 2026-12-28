import { World, type Abilities } from '../farm/sim';
import { STAGES } from '../farm/stages';
import { NO_INPUT, type Input, type WorldEvent } from '../farm/types';
import { abilitiesOf } from '../game/birds';
import { carrying, type Talent } from '../game/genes';

export const DT = 1 / 60;

/** An ordinary chicken with these whole talents. */
export const bird = (...talents: Talent[]): Abilities => abilitiesOf(carrying(...talents, ...talents));

/** One stage, played headlessly the way a thumb would: hold a direction, press jump. */
export class Harness {
  readonly world: World;
  readonly events: WorldEvent[] = [];

  constructor(stage: string, ...flock: Talent[][]) {
    this.world = new World(STAGES[stage]!, flock.map((t) => bird(...t)));
    this.wait(0.1);
  }
  get c() {
    return this.world.bird;
  }
  get method(): string | null {
    for (const e of this.events) if (e.type === 'solved') return e.method;
    return null;
  }
  get oops(): boolean {
    return this.events.some((e) => e.type === 'oops');
  }
  step(input: Partial<Input> = {}) {
    this.events.push(...this.world.step({ ...NO_INPUT, ...input }, DT));
  }
  wait(secs: number) {
    for (let t = 0; t < secs; t += DT) this.step();
  }
  /** Hold a direction until x is reached. Hops when something is in the way, unless told not to. */
  walkTo(x: number, opts: { secs?: number; hop?: boolean; up?: boolean } = {}): boolean {
    let stuck = 0;
    let hold = 0;
    for (let t = 0; t < (opts.secs ?? 8) && !this.method; t += DT) {
      const from = this.c.x;
      const dir = x > from ? 1 : -1;
      if (Math.abs(x - from) < 5) return true;
      const hop = opts.hop !== false && stuck > 0.1 && (this.c.onGround || this.c.swimming);
      if (hop) hold = 0.35;
      this.step({ right: dir > 0, left: dir < 0, up: !!opts.up, jump: hold > 0, jumpPressed: hop });
      hold = Math.max(0, hold - DT);
      stuck = Math.abs(this.c.x - from) < 0.2 ? stuck + DT : 0;
    }
    return !!this.method;
  }
  /** One full jump, steering all the way down. */
  leap(dir: 1 | -1, secs = 1.4) {
    this.step({ right: dir > 0, left: dir < 0, jump: true, jumpPressed: true });
    for (let t = 0; t < secs && !(t > 0.1 && (this.c.onGround || this.c.swimming)); t += DT) this.step({ right: dir > 0, left: dir < 0, jump: true });
  }
  hold(input: Partial<Input>, secs: number) {
    for (let t = 0; t < secs && !this.method; t += DT) this.step(input);
  }
  dig() {
    this.step({ down: true });
    this.wait(2.4);
  }
}
