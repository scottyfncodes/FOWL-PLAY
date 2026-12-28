import type { Talent } from '../game/genes';
import { GRAVITY, NO_INPUT, STAGE_H, STAGE_W, type Board, type Entity, type Fox, type Input, type Ivy, type Load, type Point, type Pumpkins, type Rect, type Seesaw, type Soil, type Sound, type Stage, type Wheel, type WorldEvent } from './types';

/**
 * The simulation. Pure: no DOM, fixed timestep, deterministic for a given
 * stage, flock and input sequence. The renderer reads from it; the outing acts
 * on the events it returns.
 */

/** Which talents this body has whole. */
export type Abilities = Record<Talent, boolean>;

/** How long an early jump press is remembered before landing (seconds). */
const JUMP_BUFFER = 0.12;
/** How long after stepping off an edge a jump still works. */
const COYOTE = 0.1;
/** How fast a digger goes along a seam of soft soil. */
const DIG_SPEED = 290;
/** A wheel run at least this fast lifts water. An ordinary bird never gets there. */
const WHEEL_LIFTS = 190;

export type Anim = 'stand' | 'run' | 'jump' | 'fall' | 'swim' | 'climb' | 'dig' | 'caught' | 'splash' | 'bowled' | 'cheer';
type Busy = 'none' | 'dig' | 'caught' | 'splash' | 'bowled';

export interface Body {
  x: number;
  /** Feet. */
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  coyote: number;
  jumpBuffer: number;
  swimming: boolean;
  climbing: boolean;
  /** In the air on somebody else's account: off a seesaw or the top of the ivy. Flies until it lands. */
  flung: boolean;
  /** Running on the spot in the wheel, and which way. */
  wheel: 0 | 1 | -1;
  busy: number;
  busyKind: Busy;
  /** The seam being dug, and how far along it. */
  dig: { soil: Soil; at: number } | null;
  anim: Anim;
  animT: number;
  /** Distance run, for the footsteps. */
  odometer: number;
  pushing: boolean;
}

export interface Member {
  abilities: Abilities;
  body: Body;
  spawn: Point;
  lastInput: Input;
}

export const runSpeedFor = (a: Abilities) => (a.fast ? 270 : 150);
export const jumpHeightFor = (a: Abilities) => (a.leap ? 148 : 64);
export const bodySizeFor = (a: Abilities) => (a.strong ? { w: 35, h: 44 } : a.tiny ? { w: 22, h: 24 } : { w: 30, h: 36 });
const leapSpeed = (height: number) => Math.sqrt(2 * GRAVITY * height);

const newBody = (a: Abilities, at: Point): Body => ({
  x: at.x, y: at.y, vx: 0, vy: 0, ...bodySizeFor(a), facing: 1, onGround: false, coyote: 0, jumpBuffer: 0,
  swimming: false, climbing: false, flung: false, wheel: 0, busy: 0, busyKind: 'none', dig: null, anim: 'stand', animT: 0, odometer: 0, pushing: false,
});

const rectOf = (c: Body): Rect => ({ x: c.x - c.w / 2, y: c.y - c.h, w: c.w, h: c.h });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

type Kind = Entity['kind'];
type Of<K extends Kind> = Extract<Entity, { kind: K }>;
interface Collider {
  rect: Rect;
  oneWay: boolean;
  load?: Load;
  board?: Board;
}

export class World {
  readonly stage: Stage;
  readonly entities: Entity[];
  readonly members: Member[];
  /** Index of the bird being steered. */
  active = 0;
  time = 0;
  /** When the corn was taken. */
  solvedAt: number | null = null;
  /** The last thing worked that says which way was taken. */
  private route: string | null = null;
  private cur: Member;
  private events: WorldEvent[] = [];

  constructor(stage: Stage, flock: Abilities[]) {
    this.stage = stage;
    this.entities = JSON.parse(JSON.stringify(stage.entities)) as Entity[];
    this.members = flock.map((abilities, i) => {
      const spawn = stage.spawn[i] ?? stage.spawn[0]!;
      return { abilities, spawn, body: newBody(abilities, spawn), lastInput: NO_INPUT };
    });
    this.cur = this.members[0]!;
  }

  get bird(): Body {
    return this.members[this.active]!.body;
  }
  get solved(): boolean {
    return this.solvedAt !== null;
  }
  all<K extends Kind>(kind: K): Of<K>[] {
    return this.entities.filter((e): e is Of<K> => e.kind === kind);
  }

  /** Hand control to the next bird. Refused mid-dig and mid-mishap. */
  swap(): boolean {
    if (this.members.length < 2) return false;
    const c = this.bird;
    if (c.busyKind !== 'none') return false;
    this.handTo((this.active + 1) % this.members.length);
    return true;
  }
  private handTo(i: number) {
    if (!this.bird.wheel && !this.bird.flung) this.bird.vx = 0;
    this.active = i;
    this.members[i]!.lastInput = NO_INPUT;
    this.bird.jumpBuffer = 0;
  }

  private emit(e: WorldEvent) {
    this.events.push(e);
  }
  private sfx(name: Sound) {
    this.emit({ type: 'sfx', name });
  }
  private took(route: string | undefined) {
    if (route) this.route = route;
  }

  // -------------------------------------------------------------------------
  // Step
  // -------------------------------------------------------------------------

  step(input: Input, dt: number): WorldEvent[] {
    this.events = [];
    this.time += dt;
    const steered = this.active;
    this.members.forEach((m, i) => {
      this.cur = m;
      this.stepBody(i === steered && !this.solved ? input : NO_INPUT, dt, i === steered);
    });
    for (const e of this.entities) {
      switch (e.kind) {
        case 'fox': this.stepFox(e, dt); break;
        case 'pumpkins': this.stepPumpkins(e, dt); break;
        case 'load': this.stepLoad(e, dt); break;
        case 'pad': this.stepPad(e, dt); break;
        case 'board': this.stepBoard(e, dt); break;
        case 'seesaw': this.stepSeesaw(e); break;
        case 'wheel': this.stepWheel(e, dt); break;
        default: break;
      }
    }
    return this.events;
  }

  private stepBody(input: Input, dt: number, active: boolean) {
    const m = this.cur;
    const c = m.body;
    const a = m.abilities;
    c.animT += dt;
    const jumpPressed = input.jumpPressed || (input.jump && !m.lastInput.jump);
    m.lastInput = input;
    c.jumpBuffer = jumpPressed ? JUMP_BUFFER : Math.max(0, c.jumpBuffer - dt);

    if (c.busyKind !== 'none') return this.stepBusy(c, dt);

    // ---- where it is -----------------------------------------------------
    const rect = rectOf(c);
    const centre = c.y - c.h * 0.5;
    const water = this.all('water').find((e) => c.x >= e.x && c.x <= e.x + e.w && c.y >= e.y + 4 && centre <= e.y + e.h);
    const ivy = a.climb ? this.all('ivy').find((e) => overlaps(rect, e)) : undefined;
    const soil = a.dig && c.onGround ? this.soilUnder(c) : undefined;

    if (soil && input.down) return this.startDig(c, soil);
    if (water && !a.swim) return this.mishap(c, 'splash', 0.9);
    if (water && !c.swimming) {
      this.sfx('splash');
      this.took(water.route);
    }
    c.swimming = !!water;

    // ---- climbing ----------------------------------------------------------
    // A bird left halfway up just hangs on.
    if (!ivy) c.climbing = false;
    else if (input.up || (input.jump && !c.onGround) || (!active && c.climbing)) {
      c.climbing = true;
      c.flung = false;
      this.took(ivy.route);
    } else if (c.onGround) c.climbing = false;

    // ---- sideways ------------------------------------------------------------
    const dir = c.flung ? 0 : c.wheel && !active ? c.wheel : (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) c.facing = dir as 1 | -1;
    if (c.wheel && dir) c.wheel = dir as 1 | -1;
    if (!c.flung) {
      const speed = runSpeedFor(a) * (c.swimming ? 0.75 : c.climbing ? 0.5 : 1);
      const steady = c.onGround || c.climbing || c.swimming;
      c.vx = approach(c.vx, dir * speed, (c.wheel ? 700 : steady ? 2600 : 1500) * dt);
    }

    // ---- up and down -----------------------------------------------------------
    if (c.climbing && ivy) {
      if (c.y <= ivy.y + 3 && (input.up || input.jump)) this.offTheTop(c, ivy);
      else if (jumpPressed && dir) {
        c.climbing = false;
        this.jump(c, jumpHeightFor(a) * 0.6);
      } else c.vy = input.up || input.jump ? -135 : input.down ? 135 : 0;
    } else if (water) {
      const surface = water.y + c.h * 0.45;
      c.vy = (c.vy + (surface - c.y) * 120 * dt) * 0.85;
      if (jumpPressed) this.jump(c, jumpHeightFor(a) * 0.7);
    } else {
      if (c.jumpBuffer > 0 && (c.onGround || c.coyote > 0)) {
        this.jump(c, jumpHeightFor(a));
        c.wheel = 0;
      }
      c.vy = Math.min(900, c.vy + GRAVITY * dt);
    }

    // ---- move --------------------------------------------------------------------
    const wasOnGround = c.onGround;
    if (c.wheel) c.odometer += Math.abs(c.vx) * dt;
    else this.moveX(c, a, dt);
    this.moveY(c, a, dt, wasOnGround);
    if (c.onGround && !wasOnGround) {
      if (!c.swimming) this.sfx('land');
      c.flung = false;
    }
    c.coyote = c.onGround ? COYOTE : Math.max(0, c.coyote - dt);
    if (c.onGround && !c.wheel && dir) c.odometer += Math.abs(c.vx) * dt;

    for (const e of this.entities) {
      if (e.kind === 'hole' && a.tiny && overlaps(rectOf(c), e)) this.took(e.route);
      if (e.kind === 'load' && a.tiny && e.look === 'cow' && e.state === 'still' && overlaps(rectOf(c), e)) this.took(e.underRoute);
      if (e.kind === 'cob' && !e.taken && overlaps(rectOf(c), { x: e.x - 13, y: e.y - 44, w: 26, h: 44 })) this.take(e);
    }

    // ---- how it looks -------------------------------------------------------------
    const prev = c.anim;
    if (this.solved && c.onGround && !c.wheel) c.anim = 'cheer';
    else if (c.climbing) c.anim = 'climb';
    else if (c.swimming) c.anim = 'swim';
    else if (!c.onGround) c.anim = c.vy < 0 ? 'jump' : 'fall';
    else c.anim = Math.abs(c.vx) > 10 ? 'run' : 'stand';
    if (c.anim !== prev) c.animT = 0;
  }

  /** Digging, or in the middle of a mishap. */
  private stepBusy(c: Body, dt: number) {
    if (c.busyKind === 'dig' && c.dig) {
      c.dig.at += DIG_SPEED * dt;
      c.dig.soil.dug = Math.max(c.dig.soil.dug, c.dig.at);
      const p = along(c.dig.soil.path, c.dig.at);
      if (p.x !== c.x) c.facing = p.x > c.x ? 1 : -1;
      c.x = p.x;
      c.y = p.y;
      if (!p.end) return;
      this.emit({ type: 'burst', what: 'dirt', x: c.x, y: c.y });
      Object.assign(c, { busyKind: 'none', dig: null, vx: 0, vy: -260, flung: true, onGround: false });
      return;
    }
    c.busy -= dt;
    if (c.busyKind === 'bowled') {
      c.vy += GRAVITY * 0.7 * dt;
      c.x = Math.max(c.w / 2, c.x + c.vx * dt);
      c.y += c.vy * dt;
    }
    if (c.busy > 0) return;
    const m = this.cur;
    m.body = Object.assign(newBody(m.abilities, m.spawn), { animT: 0 });
    for (const b of this.all('board')) b.trod = null;
  }

  private jump(c: Body, height: number) {
    c.vy = -leapSpeed(height);
    c.onGround = false;
    c.coyote = 0;
    c.jumpBuffer = 0;
    this.sfx('jump');
  }

  /** The top of the ivy: a hop onto whatever it grows up. */
  private offTheTop(c: Body, ivy: Ivy) {
    c.climbing = false;
    c.flung = true;
    c.vy = -210;
    c.vx = ivy.off * 105;
    c.facing = ivy.off;
  }

  private startDig(c: Body, soil: Soil) {
    c.busyKind = c.anim = 'dig';
    c.dig = { soil, at: 0 };
    c.vx = c.vy = 0;
    this.took(soil.route);
    this.sfx('dig');
    this.emit({ type: 'burst', what: 'dirt', x: c.x, y: c.y });
  }

  private soilUnder(c: Body) {
    return this.all('soil').find((e) => overlaps(rectOf(c), { x: e.x, y: e.y - 6, w: e.w, h: 20 }));
  }

  private mishap(c: Body, how: 'caught' | 'splash' | 'bowled', secs: number) {
    if (c.busyKind !== 'none') return;
    Object.assign(c, { busy: secs, busyKind: how, anim: how, animT: 0, vx: 0, vy: 0, climbing: false, swimming: false, flung: false, wheel: 0, onGround: false });
    if (how === 'bowled') Object.assign(c, { vx: -190, vy: -330 });
    if (how === 'splash') this.sfx('splash');
    this.emit({ type: 'oops', how });
  }

  private take(e: Of<'cob'>) {
    if (this.solved) return;
    e.taken = true;
    this.solvedAt = this.time;
    this.bird.vx = 0;
    this.sfx('pop');
    this.emit({ type: 'solved', method: this.route ?? this.stage.open });
  }

  // -------------------------------------------------------------------------
  // Moving and bumping into things
  // -------------------------------------------------------------------------

  /** What this bird cannot pass through right now. */
  private colliders(a: Abilities): Collider[] {
    const out: Collider[] = [];
    for (const e of this.entities) {
      switch (e.kind) {
        case 'solid': out.push({ rect: e, oneWay: !!e.oneWay }); break;
        case 'hole': if (!a.tiny) out.push({ rect: e, oneWay: false }); break;
        case 'pad': if (a.tiny) out.push({ rect: e, oneWay: true }); break;
        case 'board': if (e.trod === null || e.trod < 0.35) out.push({ rect: e, oneWay: true, board: e }); break;
        case 'wall': if (!e.down) out.push({ rect: e, oneWay: false }); break;
        case 'load':
          if (e.state !== 'still') break;
          out.push({ rect: a.tiny && e.under ? { x: e.x, y: e.y, w: e.w, h: e.h - e.under } : e, oneWay: false, load: e });
          break;
        default: break;
      }
    }
    return out;
  }

  private moveX(c: Body, a: Abilities, dt: number) {
    c.pushing = false;
    const dx = c.vx * dt;
    if (!dx) return;
    const next: Rect = { x: c.x - c.w / 2 + dx, y: c.y - c.h + 1, w: c.w, h: c.h - 2 };
    const all = this.colliders(a);
    for (const col of all) {
      if (col.oneWay || !overlaps(next, col.rect)) continue;
      if (col.load && a.strong && dx > 0) {
        const e = col.load;
        if (e.look === 'cow' && Math.floor(e.rot) !== Math.floor(e.rot + dt)) this.sfx('moo');
        const moved = dx * 0.6;
        e.x += moved;
        e.rot += e.look === 'cow' ? dt : moved / (e.w / 2);
        c.x += moved;
        c.odometer += Math.abs(moved);
        c.pushing = true;
        this.took(e.route);
        return;
      }
      // A lip no higher than the ankle is stepped onto, and a bank is waddled up out of the water.
      const reach = c.swimming ? 32 : 12;
      if (col.rect.y >= c.y - reach && col.rect.y < c.y && (c.onGround || c.climbing || c.swimming)) {
        const lifted: Rect = { x: next.x, y: col.rect.y - c.h + 1, w: c.w, h: c.h - 2 };
        if (all.every((o) => o.oneWay || !overlaps(lifted, o.rect))) {
          c.y = col.rect.y;
          c.x += dx;
          c.vy = 0;
          c.onGround = true;
          c.climbing = false;
          return;
        }
      }
      c.x = dx > 0 ? col.rect.x - c.w / 2 - 0.01 : col.rect.x + col.rect.w + c.w / 2 + 0.01;
      c.vx = 0;
      return;
    }
    const before = c.x;
    c.x = Math.max(c.w / 2, Math.min(STAGE_W - c.w / 2, c.x + dx));
    // Walking through the middle of the wheel is getting into it.
    for (const w of this.all('wheel')) {
      if (c.onGround && (before - w.x) * (c.x - w.x) <= 0 && before !== w.x) {
        c.x = w.x;
        c.wheel = dx > 0 ? 1 : -1;
      }
    }
  }

  private moveY(c: Body, a: Abilities, dt: number, wasOnGround: boolean) {
    const dy = c.vy * dt;
    const feet = c.y;
    const next: Rect = { x: c.x - c.w / 2 + 2, y: c.y - c.h + dy, w: c.w - 4, h: c.h };
    c.onGround = false;
    let land: number | null = null;
    let trod: Board | undefined;
    for (const col of this.colliders(a)) {
      if (!overlaps(next, col.rect)) continue;
      if (dy >= 0) {
        if (feet <= col.rect.y + 1 && (land === null || col.rect.y < land)) {
          land = col.rect.y;
          trod = col.board;
        }
      } else if (!col.oneWay && feet - c.h >= col.rect.y + col.rect.h - 1) {
        c.y = col.rect.y + col.rect.h + c.h;
        c.vy = 0;
        return;
      }
    }
    // The seesaw is a slope: feet stick to it going up and coming down.
    for (const s of this.all('seesaw')) {
      const y = boardY(s, c.x);
      if (y === null || dy < 0 || feet > y + 10 || c.y + dy < y - (wasOnGround ? 8 : 0)) continue;
      if (land === null || y < land) {
        land = y;
        trod = undefined;
      }
    }
    if (land !== null) {
      c.y = land;
      c.vy = 0;
      c.onGround = true;
      if (trod && trod.trod === null) {
        trod.trod = 0;
        this.sfx('creak');
      }
      return;
    }
    c.y += dy;
    if (c.y > STAGE_H + 60) this.mishap(c, 'splash', 0.6);
  }

  // -------------------------------------------------------------------------
  // The things in the way
  // -------------------------------------------------------------------------

  private stepPad(e: Of<'pad'>, dt: number) {
    let under = 0;
    for (const { body: c, abilities: a } of this.members) {
      if (!overlaps(rectOf(c), { x: e.x + 6, y: e.y - 4, w: e.w - 12, h: 14 })) continue;
      if (a.tiny && c.onGround) {
        under = Math.max(under, 0.12);
        this.cur = this.members.find((m) => m.body === c)!;
        this.took(e.route);
      } else if (!a.tiny) under = 1;
    }
    if (under === 1 && e.dip < 0.1) this.sfx('pad');
    e.dip = approach(e.dip, under, dt * (under > e.dip ? 7 : 1.4));
  }

  private stepBoard(e: Board, dt: number) {
    if (e.trod !== null) e.trod += dt;
  }

  private stepLoad(e: Load, dt: number) {
    if (e.state === 'gone') return;
    if (e.state === 'still') {
      if (e.look === 'cow' ? e.x > e.goesAt : e.x + e.w / 2 > e.goesAt + e.w / 2) {
        e.state = 'going';
        this.sfx(e.look === 'cow' ? 'moo' : 'creak');
      }
      return;
    }
    if (e.look === 'cow') {
      e.x += 125 * dt;
      e.rot += dt * 2;
      if (e.x > STAGE_W + 260) e.state = 'gone';
      return;
    }
    // The boulder: off the ledge, down, and along until it meets the wall.
    const floor = this.entities.find((s): s is Of<'solid'> => s.kind === 'solid' && s.look === 'turf')!.y;
    const roll = e.vy === 0 && e.y + e.h >= floor ? 250 : 120;
    e.x += roll * dt;
    e.rot += (roll * dt) / (e.w / 2);
    if (e.y + e.h < floor) {
      e.vy += GRAVITY * dt;
      e.y = Math.min(floor - e.h, e.y + e.vy * dt);
      if (e.y + e.h >= floor) {
        e.vy = 0;
        this.sfx('smash');
        this.emit({ type: 'burst', what: 'dirt', x: e.x + e.w / 2, y: floor });
      }
    }
    const wall = this.all('wall').find((w) => !w.down && overlaps(e, w));
    if (wall) {
      wall.down = true;
      e.state = 'gone';
      this.took(wall.route);
      this.sfx('smash');
      for (const y of [30, 90, 150]) this.emit({ type: 'burst', what: 'rock', x: wall.x + wall.w / 2, y: floor - y });
    }
  }

  private stepPumpkins(e: Pumpkins, dt: number) {
    e.clock += dt;
    if (e.clock >= e.every && !this.solved) {
      e.clock = 0;
      e.live.push({ x: e.ledge.x + 46, y: e.ledge.y - e.r, vy: 0, rot: 0 });
    }
    const burst = (p: { x: number; y: number }) => {
      this.sfx('smash');
      this.emit({ type: 'burst', what: 'pumpkin', x: p.x, y: p.y });
      e.live = e.live.filter((q) => q !== p);
    };
    for (const p of [...e.live]) {
      p.x -= 115 * dt;
      p.rot -= (115 * dt) / e.r;
      const rest = (p.x > e.ledge.x ? e.ledge.y : e.floor) - e.r;
      if (p.y < rest || p.vy < 0) {
        p.vy += GRAVITY * dt;
        p.y += p.vy * dt;
        if (p.y >= rest) {
          p.y = rest;
          p.vy = p.vy > 260 ? p.vy * -0.3 : 0;
          if (p.vy) this.sfx('land');
        }
      }
      if (p.x - e.r <= e.stopX) {
        burst(p);
        continue;
      }
      for (const m of this.members) {
        const c = m.body;
        if (c.busyKind !== 'none' || this.solved) continue;
        const b = rectOf(c);
        const nx = Math.max(b.x, Math.min(p.x, b.x + b.w));
        const ny = Math.max(b.y, Math.min(p.y, b.y + b.h));
        if (Math.hypot(nx - p.x, ny - p.y) > e.r * 0.86) continue;
        if (m.abilities.strong) {
          this.took(e.route);
          burst(p);
        } else this.mishap(c, 'bowled', 1);
        break;
      }
    }
  }

  private stepSeesaw(e: Seesaw) {
    const heavy = this.members.find((m) => m.abilities.strong && m.body.onGround && onBoard(e, m.body) && m.body.x < e.x - 8);
    if (heavy && e.tilt === 1) {
      const low = this.members.filter((m) => m !== heavy && m.body.busyKind === 'none' && m.body.onGround && m.body.x > e.x + 12 && onBoard(e, m.body, 12));
      e.tilt = -1;
      heavy.body.y = boardY(e, heavy.body.x)!;
      this.sfx('boing');
      for (const m of low) {
        const c = m.body;
        // A tiny bird goes over the roof. Anybody else just gets a fright.
        const rise = m.abilities.tiny ? e.y - e.to.y + 46 : 80;
        c.vy = -leapSpeed(rise);
        c.flung = m.abilities.tiny;
        c.onGround = false;
        c.coyote = 0;
        if (!m.abilities.tiny) continue;
        const drop = rise - (e.y - e.to.y) + (c.y - e.y);
        const secs = -c.vy / GRAVITY + Math.sqrt(Math.max(0, 2 * drop) / GRAVITY);
        c.vx = (e.to.x - c.x) / secs;
        c.facing = 1;
        this.took(e.route);
        this.handTo(this.members.indexOf(m));
        this.emit({ type: 'swapped' });
      }
    } else if (e.tilt === -1 && !heavy) e.tilt = 1;
  }

  private stepWheel(e: Wheel, dt: number) {
    const runner = this.members.find((m) => m.body.wheel);
    e.spin = approach(e.spin, runner ? Math.abs(runner.body.vx) : 0, 260 * dt);
    e.rot += ((runner?.body.wheel ?? 1) * e.spin * dt) / e.r;
    const work = Math.max(0, Math.min(1, (e.spin - WHEEL_LIFTS) / 60));
    for (const w of this.all('water')) {
      if (!w.tank) continue;
      const want = w.tank.min + (w.tank.max - w.tank.min) * work;
      const depth = approach(w.h, want, (want > w.h ? 46 : 28) * dt);
      w.y += w.h - depth;
      w.h = depth;
    }
  }

  private stepFox(e: Fox, dt: number) {
    if (this.solved) {
      e.state = 'sulk';
      return;
    }
    const c = this.members[this.active]?.body;
    if (!c) return; // Nobody has been picked yet.
    const dx = c.x - e.x;
    const about = c.busyKind === 'none';
    switch (e.state) {
      case 'doze':
        if (about && Math.abs(dx) < 110) {
          e.state = 'stir';
          e.timer = 0.55;
          this.sfx('fox');
        }
        break;
      case 'stir':
        // A moment to get up. It is all a fast bird needs.
        e.timer -= dt;
        if (e.timer <= 0) e.state = 'chase';
        break;
      case 'chase':
        e.facing = dx > 0 ? 1 : -1;
        e.x += e.facing * 255 * dt;
        if (about && Math.abs(e.x - c.x) < (c.w + 26) / 2 && c.y > e.y - 150) {
          this.cur = this.members[this.active]!;
          this.mishap(c, 'caught', 1.1);
          e.state = 'return';
          e.timer = 0.9; // He sees them off before he turns for home.
        } else if (!about || Math.abs(e.x - e.home) > 205) e.state = 'return';
        break;
      case 'return': {
        e.timer -= dt;
        if (e.timer > 0) break;
        const d = e.home - e.x;
        e.facing = d > 0 ? 1 : -1;
        e.x += e.facing * 110 * dt;
        if (Math.abs(d) < 3) {
          e.x = e.home;
          e.state = 'doze';
          e.facing = -1;
        }
        break;
      }
      default: break;
    }
  }

  // -------------------------------------------------------------------------
  // Questions the screen asks
  // -------------------------------------------------------------------------

  /** Whether pushing up or down on the stick would do something here. */
  stickHints(): { up: boolean; down: boolean } {
    const c = this.bird;
    const a = this.members[this.active]!.abilities;
    if (c.busyKind !== 'none' || this.solved) return { up: false, down: false };
    return { up: a.climb && this.all('ivy').some((e) => overlaps(rectOf(c), e)), down: a.dig && c.onGround && !!this.soilUnder(c) };
  }
}

/** Height of the seesaw's board at x, or null off its ends. */
export function boardY(e: Seesaw, x: number): number | null {
  const t = (x - e.x) / e.half;
  return Math.abs(t) > 1 ? null : e.y - (e.lift * (1 - e.tilt * t)) / 2;
}
const onBoard = (e: Seesaw, c: Body, slack = 3) => {
  // The low end is on the ground, so standing on the very tip of it counts.
  const y = boardY(e, Math.max(e.x - e.half, Math.min(e.x + e.half, c.x)))!;
  return Math.abs(c.x - e.x) < e.half + slack && Math.abs(c.y - y) < 6;
};

/** A point this far along a path. */
function along(path: Point[], far: number): Point & { end: boolean } {
  let left = far;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left < len) return { x: a.x + ((b.x - a.x) * left) / len, y: a.y + ((b.y - a.y) * left) / len, end: false };
    left -= len;
  }
  return { ...path[path.length - 1]!, end: true };
}
