import { GRAVITY, GROUND_Y, NO_INPUT, type Board, type Crate, type Entity, type Fox, type Input, type LevelDef, type Rect, type Target, type WorldEvent } from './types';

/** How long an early jump press is remembered before landing (seconds). */
const JUMP_BUFFER = 0.12;
/** How far short of a bolt a peck still lands (px). */
const PECK_REACH = 18;

/**
 * The farm simulation. Pure: no DOM, fixed timestep, deterministic for a
 * given level, chicken and input sequence. The renderer reads from it; the
 * UI acts on the events it returns.
 */

/** What a chicken's body can do. The game decides these from its talents (see game/birds). */
export interface Abilities {
  /** 0..6. Matters for pressure plates and gaps; 0 fits through anything a chicken could fit through. */
  weight: number;
  /** 0..5: pushes crates, breaks weak boards. */
  strength: number;
  /** 0..5 running pace. A fox runs at about 4. */
  speed: number;
  /** 1..6 jump power. */
  jump: number;
  swim: boolean;
  climb: boolean;
  dig: boolean;
}

/** One chicken on the outing. */
export interface FlockMemberDef {
  abilities: Abilities;
}

export interface FlockMember extends FlockMemberDef {
  body: ChickenBody;
  /** Last input this chicken was given (for edge-triggered jumps). */
  lastInput: Input;
  /** One-off respawn point (a shore); otherwise the checkpoint is used. */
  respawnAt: { x: number; y: number } | null;
  zonesInside: Set<string>;
}

export interface WorldOptions {
  /** One or two chickens. The first starts in control. */
  flock: FlockMemberDef[];
  /** Spawn somewhere other than the level's spawn point. */
  spawn?: { x: number; y: number };
  /** World flags already set (doors already open). */
  flags?: Iterable<string>;
}

export type Anim = 'stand' | 'run' | 'jump' | 'fall' | 'swim' | 'climb' | 'dig' | 'peck' | 'crow' | 'caught' | 'flounder' | 'hide';

export interface ChickenBody {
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
  /** A jump pressed just before landing is kept this long, so it still fires. */
  jumpBuffer: number;
  swimming: boolean;
  climbing: boolean;
  hidden: boolean;
  /** Animation state and a clock for it. */
  anim: Anim;
  animT: number;
  /** Busy timers: pecking, crowing, digging, caught, floundering. */
  busy: number;
  busyKind: 'none' | 'peck' | 'crow' | 'dig' | 'caught' | 'flounder';
  digTo: { x: number; y: number } | null;
  /** Distance run, for footstep animation. */
  odometer: number;
  /** Whether the chicken is currently pushing something. */
  pushing: boolean;
}

export function runSpeedFor(a: Abilities): number {
  return 110 + a.speed * 30;
}
export function jumpHeightFor(a: Abilities): number {
  return 44 + a.jump * 20;
}
export function bodySizeFor(a: Abilities): { w: number; h: number } {
  return { w: Math.round(22 + a.weight * 2.5), h: Math.round(24 + a.weight * 4) };
}

function newBody(a: Abilities, x: number, y: number): ChickenBody {
  const size = bodySizeFor(a);
  return {
    x, y, vx: 0, vy: 0, w: size.w, h: size.h, facing: 1, onGround: false, coyote: 0, jumpBuffer: 0,
    swimming: false, climbing: false, hidden: false, anim: 'stand', animT: 0,
    busy: 0, busyKind: 'none', digTo: null, odometer: 0, pushing: false,
  };
}

const bodyRect = (c: ChickenBody): Rect => ({ x: c.x - c.w / 2, y: c.y - c.h, w: c.w, h: c.h });

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function cloneEntity<T extends Entity>(e: T): T {
  return JSON.parse(JSON.stringify(e)) as T;
}

export class World {
  readonly level: LevelDef;
  readonly entities: Entity[];
  readonly flags: Set<string>;
  readonly solved = new Set<string>();
  /** Everyone on the outing. Exactly one is in control at a time. */
  readonly members: FlockMember[];
  /** Index of the chicken the player is controlling. */
  active = 0;
  /** The member the physics is currently working on (the active one outside step()). */
  private cur: FlockMember;
  /** Route the chicken used, per mission, for the solve record. */
  readonly routes: Record<string, string> = {};
  checkpoint: { x: number; y: number };
  time = 0;
  private events: WorldEvent[] = [];
  /** Time spent shoving a board, by id. */
  private shoveTime: Record<string, number> = {};

  constructor(level: LevelDef, opts: WorldOptions) {
    this.level = level;
    this.entities = level.entities.map(cloneEntity);
    this.flags = new Set(opts.flags ?? []);
    for (const e of this.entities) {
      if (e.kind === 'target' && e.sets.every((f) => this.flags.has(f)) && e.sets.length > 0) e.done = true;
      if (e.kind === 'board' && e.sets && e.sets.length > 0 && e.sets.every((f) => this.flags.has(f))) e.broken = true;
      if (e.kind === 'fox' && this.flags.has(e.sleepFlag)) e.state = 'asleep';
      else if (e.kind === 'fox' && e.dozer) e.state = 'doze';
    }
    const spawn = opts.spawn ?? level.spawn;
    this.members = opts.flock.map((d, i) => ({ ...d, body: newBody(d.abilities, spawn.x - i * 34, spawn.y), lastInput: NO_INPUT, respawnAt: null, zonesInside: new Set<string>() }));
    this.cur = this.members[0]!;
    this.checkpoint = { x: spawn.x, y: spawn.y };
  }

  /** The chicken being worked on: the one in control, outside of step(). */
  get chicken(): ChickenBody {
    return this.cur.body;
  }
  get abilities(): Abilities {
    return this.cur.abilities;
  }
  get activeMember(): FlockMember {
    return this.members[this.active]!;
  }

  /**
   * Hand control to another chicken on the outing (the next one, by default).
   * Refused while the current one is mid-dig, caught or floundering. The one
   * left behind stays exactly where it is.
   */
  swap(to?: number): boolean {
    if (this.members.length < 2) return false;
    const c = this.activeMember.body;
    if (c.busyKind === 'dig' || c.busyKind === 'caught' || c.busyKind === 'flounder') return false;
    const next = to ?? (this.active + 1) % this.members.length;
    if (next === this.active || next < 0 || next >= this.members.length) return false;
    c.vx = 0;
    this.active = next;
    this.cur = this.activeMember;
    this.cur.lastInput = NO_INPUT;
    this.cur.body.jumpBuffer = 0;
    return true;
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  get body(): Rect {
    return bodyRect(this.chicken);
  }

  /** Where the beak is. */
  beak(): { x: number; y: number } {
    const c = this.chicken;
    return { x: c.x + c.facing * (c.w * 0.5 + 8), y: c.y - c.h * 0.72 };
  }

  /** Close enough to peck, with some to spare: being a step short, or standing right on it, still counts. */
  private inReach(e: Target): boolean {
    if (e.done || (e.ifFlag && !this.flags.has(e.ifFlag))) return false;
    const beak = this.beak();
    const x0 = Math.min(this.chicken.x, beak.x);
    const x1 = Math.max(this.chicken.x, beak.x);
    return e.x - x1 <= PECK_REACH && x0 - (e.x + e.w) <= PECK_REACH && beak.y <= e.y + e.h + 4 && beak.y >= e.y - 30;
  }

  private emit(e: WorldEvent) {
    this.events.push(e);
  }

  private setFlags(flags: string[] | undefined) {
    if (!flags) return;
    for (const f of flags) {
      if (!this.flags.has(f)) {
        this.flags.add(f);
        this.emit({ type: 'sfx', name: 'unlock' });
      }
    }
  }

  /** Record how a mission is being approached. The first route recorded wins. */
  private route(r: { mission: string; method: string } | undefined) {
    if (!r || this.solved.has(r.mission) || this.routes[r.mission]) return;
    this.routes[r.mission] = r.method;
  }

  private solve(mission: string, method: string | undefined) {
    if (this.solved.has(mission)) return;
    this.solved.add(mission);
    // Nothing marks the way across the open field: whoever did not take the pipe outran the fox.
    this.emit({ type: 'missionSolved', mission, method: this.routes[mission] ?? method ?? 'outrun' });
  }

  /** Water that is actually there right now (a race can be drained). */
  wet(e: Extract<Entity, { kind: 'water' }>): boolean {
    return !e.dryFlags || !e.dryFlags.some((f) => this.flags.has(f));
  }

  doorOpen(e: Extract<Entity, { kind: 'door' }>): boolean {
    return this.flags.has(e.flag) || (!!e.altFlag && this.flags.has(e.altFlag));
  }

  private gapPassable(e: Extract<Entity, { kind: 'gap' }>): boolean {
    if (e.ifFlag && !this.flags.has(e.ifFlag)) return false;
    const max = e.openFlag && this.flags.has(e.openFlag) ? (e.openMaxWeight ?? 6) : e.maxWeight;
    return this.abilities.weight <= max;
  }

  /** Rectangles the chicken cannot pass through right now. */
  private colliders(): { rect: Rect; e: Entity | null; oneWay: boolean }[] {
    const out: { rect: Rect; e: Entity | null; oneWay: boolean }[] = [];
    for (const e of this.entities) {
      switch (e.kind) {
        case 'solid':
          if (e.ifFlag && !this.flags.has(e.ifFlag)) break;
          out.push({ rect: e, e, oneWay: !!e.oneWay });
          break;
        case 'door':
          if (!this.doorOpen(e)) out.push({ rect: e, e, oneWay: false });
          break;
        case 'gap':
          if (!this.gapPassable(e)) out.push({ rect: e, e, oneWay: false });
          break;
        case 'board':
          if (!e.broken) out.push({ rect: e, e, oneWay: false });
          break;
        case 'crate':
          out.push({ rect: e, e, oneWay: false });
          break;
        default:
          break;
      }
    }
    return out;
  }

  private cratesAsSolids(except: Crate | null): Rect[] {
    const out: Rect[] = [];
    for (const e of this.entities) {
      if (e.kind === 'solid' && (!e.ifFlag || this.flags.has(e.ifFlag)) && !e.oneWay) out.push(e);
      else if (e.kind === 'door' && !this.doorOpen(e)) out.push(e);
      else if (e.kind === 'board' && !e.broken) out.push(e);
      else if (e.kind === 'crate' && e !== except) out.push(e);
      else if (e.kind === 'gap' && !this.gapPassable(e)) out.push(e);
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Step
  // -------------------------------------------------------------------------

  step(input: Input, dt: number): WorldEvent[] {
    this.events = [];
    this.time += dt;
    // Chickens left behind keep their weight on things and their grip on posts.
    for (const m of this.members) {
      if (m === this.activeMember) continue;
      this.cur = m;
      this.stepBody(NO_INPUT, dt, false);
    }
    this.cur = this.activeMember;
    this.stepBody(input, dt, true);
    this.updatePlates();
    this.updateCrates(dt);
    this.updateFoxes(dt);
    return this.events;
  }

  private stepBody(input: Input, dt: number, active: boolean): void {
    const c = this.chicken;
    const a = this.abilities;
    const m = this.cur;
    c.animT += dt;
    const jumpPressed = input.jumpPressed || (input.jump && !m.lastInput.jump);
    const actionPressed = input.action;
    m.lastInput = input;
    c.jumpBuffer = jumpPressed ? JUMP_BUFFER : Math.max(0, c.jumpBuffer - dt);

    // ---- busy states -----------------------------------------------------
    if (c.busy > 0) {
      c.busy -= dt;
      if (c.busyKind === 'dig' && c.busy <= 0 && c.digTo) {
        c.x = c.digTo.x;
        c.y = c.digTo.y;
        c.vx = 0;
        c.vy = 0;
        c.digTo = null;
      }
      if ((c.busyKind === 'caught' || c.busyKind === 'flounder') && c.busy <= 0) this.respawn();
      if (c.busy <= 0) {
        c.busyKind = 'none';
        c.anim = 'stand';
      } else {
        // A peck is quick and does not stop the world: momentum and gravity carry on.
        if (c.busyKind === 'peck') {
          if (!c.climbing && !c.swimming) c.vy += GRAVITY * dt;
          if (!c.onGround && !c.climbing) this.moveX(dt);
          else c.vx = 0;
          if (!c.climbing && !c.swimming) this.moveY(dt);
          if (c.onGround) c.coyote = 0.1;
        }
        return;
      }
    }
    const run = runSpeedFor(a);
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) c.facing = dir as 1 | -1;

    // ---- environment queries --------------------------------------------
    const body = this.body;
    const centre = { x: c.x, y: c.y - c.h * 0.5 };
    const inWater = this.entities.find((e): e is Extract<Entity, { kind: 'water' }> => e.kind === 'water' && centre.x >= e.x && centre.x <= e.x + e.w && c.y >= e.y + 4 && centre.y <= e.y + e.h && this.wet(e));
    const climbZone = a.climb ? this.entities.find((e): e is Extract<Entity, { kind: 'climb' }> => e.kind === 'climb' && overlaps(body, e)) : undefined;
    const bush = this.entities.find((e): e is Extract<Entity, { kind: 'bush' }> => e.kind === 'bush' && overlaps(body, e));

    // ---- hiding --------------------------------------------------------------
    // A chicken left crouching in a bush stays hidden.
    c.hidden = !!bush && c.onGround && dir === 0 && (input.down || (!active && c.hidden));

    // ---- water ---------------------------------------------------------------
    c.swimming = false;
    if (inWater) {
      if (inWater.rapids) {
        this.flounder(inWater);
        return;
      }
      if (inWater.deep) {
        if (a.swim) {
          c.swimming = true;
          this.route(inWater.route);
        } else {
          this.flounder(inWater);
          return;
        }
      } else if (a.swim) {
        c.swimming = true;
      } else {
        this.flounder(inWater);
        return;
      }
    }

    // ---- climbing ------------------------------------------------------------
    // A chicken left halfway up a post just hangs on.
    const clinging = !active && c.climbing && !!climbZone;
    c.climbing = clinging;
    if (climbZone && (input.up || (input.jump && !c.onGround) || (c.climbing && !c.onGround))) {
      c.climbing = true;
      this.route(climbZone.route);
    }
    if (climbZone && !c.onGround && !input.down && (input.jump || input.up)) c.climbing = true;

    // ---- horizontal ----------------------------------------------------------
    let speed = run;
    if (c.swimming) speed *= 0.7;
    if (c.climbing) speed *= 0.4;
    const target = dir * speed;
    const accel = c.onGround || c.climbing || c.swimming ? 2600 : 1500;
    if (target > c.vx) c.vx = Math.min(target, c.vx + accel * dt);
    else if (target < c.vx) c.vx = Math.max(target, c.vx - accel * dt);
    if (dir === 0 && Math.abs(c.vx) < 4) c.vx = 0;

    // ---- vertical ------------------------------------------------------------
    if (c.climbing) {
      c.vy = input.up ? -110 : input.down ? 110 : input.jump ? -110 : 0;
      if (clinging) c.vx = 0;
      if (jumpPressed && dir !== 0) {
        c.climbing = false;
        c.jumpBuffer = 0;
        c.vy = -Math.sqrt(2 * GRAVITY * jumpHeightFor(a) * 0.7);
        this.emit({ type: 'sfx', name: 'jump' });
      }
    } else if (c.swimming) {
      const surface = inWater!.y + c.h * 0.45;
      c.vy += (surface - c.y) * 12 * dt * 10;
      c.vy *= 0.85;
      if (jumpPressed) {
        c.jumpBuffer = 0;
        c.vy = -Math.sqrt(2 * GRAVITY * jumpHeightFor(a) * 0.8);
        this.emit({ type: 'sfx', name: 'splash' });
      }
    } else {
      if (c.jumpBuffer > 0 && (c.onGround || c.coyote > 0)) {
        c.vy = -Math.sqrt(2 * GRAVITY * jumpHeightFor(a));
        c.onGround = false;
        c.coyote = 0;
        c.jumpBuffer = 0;
        this.emit({ type: 'sfx', name: 'jump' });
      }
      // Short hop: releasing early cuts the jump.
      if (!input.jump && c.vy < -200) c.vy = -200;
      c.vy += GRAVITY * dt;
      if (c.vy > 900) c.vy = 900;
    }

    // ---- move & collide -----------------------------------------------------
    const wasOnGround = c.onGround;
    this.moveX(dt);
    this.moveY(dt);
    if (c.onGround && !wasOnGround) this.emit({ type: 'sfx', name: 'land' });
    if (c.onGround) c.coyote = 0.1;
    else c.coyote = Math.max(0, c.coyote - dt);
    if (c.onGround && dir !== 0) c.odometer += Math.abs(c.vx) * dt;
    // Passing through a low opening counts as a route.
    for (const e of this.entities) {
      if (e.kind === 'gap' && e.route && this.gapPassable(e) && overlaps(this.body, e)) this.route(e.route);
    }

    // ---- actions, nests, zones --------------------------------------------
    if (active) {
      if (actionPressed) this.act();
      this.checkNests();
      this.checkZones();
    }

    // ---- animation ------------------------------------------------------
    const prev = c.anim;
    if (c.busyKind !== 'none') {
      // set by act()
    } else if (c.hidden) c.anim = 'hide';
    else if (c.climbing) c.anim = 'climb';
    else if (c.swimming) c.anim = 'swim';
    else if (!c.onGround) c.anim = c.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(c.vx) > 10) c.anim = 'run';
    else c.anim = 'stand';
    if (c.anim !== prev) c.animT = 0;
  }

  private moveX(dt: number) {
    const c = this.chicken;
    if (c.vx === 0) {
      c.pushing = false;
      return;
    }
    const dx = c.vx * dt;
    const next: Rect = { x: c.x - c.w / 2 + dx, y: c.y - c.h + 1, w: c.w, h: c.h - 2 };
    c.pushing = false;
    for (const col of this.colliders()) {
      if (col.oneWay) continue;
      if (!overlaps(next, col.rect)) continue;
      const e = col.e;
      if (e && e.kind === 'crate') {
        if (this.abilities.strength >= e.weight) {
          // Shove it along; it may be blocked itself.
          const pushed = this.pushCrate(e, dx * 0.85);
          if (pushed !== 0) {
            c.pushing = true;
            c.x += pushed;
            this.emit({ type: 'sfx', name: 'push' });
            return;
          }
        }
      }
      if (e && e.kind === 'board' && !e.broken) {
        if (this.abilities.strength >= e.strength) {
          this.shoveTime[e.id] = (this.shoveTime[e.id] ?? 0) + dt;
          if ((this.shoveTime[e.id] ?? 0) > 0.45) this.breakBoard(e);
        }
      }
      // Ledge assist: a lip no higher than the ankle is stepped onto, not bumped.
      if (col.rect.y >= c.y - 12 && col.rect.y < c.y && (c.onGround || c.climbing)) {
        const lifted: Rect = { x: next.x, y: col.rect.y - c.h + 1, w: c.w, h: c.h - 2 };
        const clear = this.colliders().every((o) => o.oneWay || !overlaps(lifted, o.rect));
        if (clear) {
          c.y = col.rect.y;
          c.x += dx;
          c.onGround = true;
          c.climbing = false;
          return;
        }
      }
      // Resolve.
      if (dx > 0) c.x = col.rect.x - c.w / 2 - 0.01;
      else c.x = col.rect.x + col.rect.w + c.w / 2 + 0.01;
      c.vx = 0;
      return;
    }
    c.x += dx;
    if (c.x < c.w / 2) {
      c.x = c.w / 2;
      c.vx = 0;
    }
    if (c.x > this.level.width - c.w / 2) {
      c.x = this.level.width - c.w / 2;
      c.vx = 0;
    }
  }

  private moveY(dt: number) {
    const c = this.chicken;
    const dy = c.vy * dt;
    const prevFeet = c.y;
    const next: Rect = { x: c.x - c.w / 2 + 2, y: c.y - c.h + dy, w: c.w - 4, h: c.h };
    c.onGround = false;
    let landed: { rect: Rect; e: Entity | null } | null = null;
    for (const col of this.colliders()) {
      if (!overlaps(next, col.rect)) continue;
      if (dy >= 0) {
        // Falling: land on top if we were above it.
        if (prevFeet <= col.rect.y + 1) {
          if (!landed || col.rect.y < landed.rect.y) landed = col;
        } else if (!col.oneWay) {
          // Overlapping from the side while falling: ignore (x resolved it).
        }
      } else if (!col.oneWay) {
        // Rising: bump head.
        const head = c.y - c.h + dy;
        if (head < col.rect.y + col.rect.h && prevFeet - c.h >= col.rect.y + col.rect.h - 1) {
          c.y = col.rect.y + col.rect.h + c.h;
          c.vy = 0;
          return;
        }
      }
    }
    if (landed) {
      c.y = landed.rect.y;
      c.vy = 0;
      c.onGround = true;
      return;
    }
    c.y += dy;
    // World floor: never fall out of the world.
    if (c.y > this.levelFloor()) {
      c.y = this.levelFloor();
      c.vy = 0;
      c.onGround = true;
    }
  }

  private levelFloor(): number {
    return GROUND_Y + 200;
  }

  // -------------------------------------------------------------------------
  // Crates & plates
  // -------------------------------------------------------------------------

  private pushCrate(crate: Crate, dx: number): number {
    const next: Rect = { x: crate.x + dx, y: crate.y + 1, w: crate.w, h: crate.h - 2 };
    for (const s of this.cratesAsSolids(crate)) {
      if (overlaps(next, s)) return 0;
    }
    if (next.x < 0 || next.x + next.w > this.level.width) return 0;
    crate.x += dx;
    return dx;
  }

  private updateCrates(dt: number) {
    for (const e of this.entities) {
      if (e.kind !== 'crate') continue;
      e.vy += GRAVITY * dt;
      const dy = e.vy * dt;
      const next: Rect = { x: e.x + 1, y: e.y + dy, w: e.w - 2, h: e.h };
      let landedY: number | null = null;
      for (const s of this.cratesAsSolids(e)) {
        if (overlaps(next, s) && e.y + e.h <= s.y + 1) landedY = landedY === null ? s.y : Math.min(landedY, s.y);
      }
      // One-way platforms hold crates too.
      for (const s of this.entities) {
        if (s.kind === 'solid' && s.oneWay && (!s.ifFlag || this.flags.has(s.ifFlag)) && overlaps(next, s) && e.y + e.h <= s.y + 1) landedY = landedY === null ? s.y : Math.min(landedY, s.y);
      }
      if (landedY !== null) {
        e.y = landedY - e.h;
        e.vy = 0;
        e.onGround = true;
      } else {
        e.y += dy;
        e.onGround = false;
        if (e.y + e.h > this.levelFloor()) {
          e.y = this.levelFloor() - e.h;
          e.vy = 0;
          e.onGround = true;
        }
      }
    }
  }

  private updatePlates() {
    for (const e of this.entities) {
      if (e.kind !== 'plate') continue;
      const zone: Rect = { x: e.x, y: e.y - 6, w: e.w, h: e.h + 6 };
      let weight = 0;
      let onIt = 0;
      let crates = 0;
      for (const m of this.members) {
        const c = m.body;
        if (e.sunken) {
          // Only one bird at a time can tread water right over it, and only a heavy one rides low enough.
          if (c.swimming && c.x + c.w / 2 > e.x && c.x - c.w / 2 < e.x + e.w && c.y < e.y && m.abilities.weight > weight) {
            weight = m.abilities.weight;
            onIt = 1;
          }
          continue;
        }
        const feet: Rect = { x: c.x - c.w / 2, y: c.y - 4, w: c.w, h: 6 };
        if (c.onGround && overlaps(feet, zone)) {
          weight += m.abilities.weight;
          onIt += 1;
        }
      }
      for (const k of this.entities) {
        if (k.kind === 'crate' && k.onGround && overlaps({ x: k.x, y: k.y + k.h - 4, w: k.w, h: 6 }, zone)) {
          weight += 6;
          crates += 1;
          onIt += 1;
        }
      }
      const pressed = onIt > 0 && weight >= e.needWeight;
      if (pressed && !e.pressed) {
        e.pressed = true;
        this.setFlags(e.sets);
        this.emit({ type: 'sfx', name: 'unlock' });
        if (e.mission) {
          if (!this.routes[e.mission.id]) this.routes[e.mission.id] = crates > 0 ? 'crate' : 'heavy';
          this.solve(e.mission.id, e.mission.method);
        }
      } else if (!pressed && e.pressed && e.hold && !this.doorBlocked(e.sets)) {
        // A holding plate lets go as soon as the weight comes off (unless something is standing in the doorway).
        e.pressed = false;
        for (const f of e.sets) this.flags.delete(f);
        this.emit({ type: 'sfx', name: 'land' });
      }
    }
  }

  /** Is a chicken or crate standing in a doorway one of these flags opens? Doors never close on anyone. */
  private doorBlocked(flags: string[]): boolean {
    for (const d of this.entities) {
      if (d.kind !== 'door' || !flags.includes(d.flag)) continue;
      if (this.members.some((m) => overlaps(bodyRect(m.body), d))) return true;
      if (this.entities.some((k) => k.kind === 'crate' && overlaps(k, d))) return true;
    }
    return false;
  }

  private breakBoard(b: Board) {
    if (b.broken) return;
    b.broken = true;
    this.emit({ type: 'sfx', name: 'crack' });
    this.setFlags(b.sets);
    this.route(b.route);
  }

  // -------------------------------------------------------------------------
  // Actions: peck / dig / crow
  // -------------------------------------------------------------------------

  private act() {
    const c = this.chicken;
    const a = this.abilities;
    // 1. Targets in reach.
    for (const e of this.entities) {
      if (e.kind !== 'target' || !this.inReach(e)) continue;
      this.peckAnim();
      e.pecks -= 1;
      this.emit({ type: 'sfx', name: 'peck' });
      if (e.pecks <= 0) {
        e.done = true;
        this.setFlags(e.sets);
        this.emit({ type: 'sfx', name: e.look === 'bell' ? 'bell' : 'unlock' });
        if (e.mission) this.solve(e.mission.id, e.mission.method);
      }
      return;
    }
    // 2. Boards: a peck is no use, but it is allowed.
    if (this.entities.some((e) => e.kind === 'board' && !e.broken && overlaps(this.body, { x: e.x - 14, y: e.y - 10, w: e.w + 28, h: e.h + 10 }))) {
      this.peckAnim();
      this.emit({ type: 'sfx', name: 'peck' });
      return;
    }
    // 3. Dig spots.
    for (const e of this.entities) {
      if (e.kind !== 'dig') continue;
      if (!overlaps(this.body, { x: e.x, y: e.y - 10, w: e.w, h: e.h + 10 })) continue;
      if (a.dig) {
        c.busy = 0.9;
        c.busyKind = 'dig';
        c.anim = 'dig';
        c.animT = 0;
        c.digTo = e.to;
        c.vx = 0;
        this.route(e.route);
        this.emit({ type: 'sfx', name: 'dig' });
      } else {
        this.peckAnim();
      }
      return;
    }
    // 4. Nothing to peck: crow (only with both feet on the ground).
    if (c.onGround && !c.climbing && !c.swimming) this.crow();
  }

  private peckAnim() {
    const c = this.chicken;
    c.busy = 0.18;
    c.busyKind = 'peck';
    c.anim = 'peck';
    c.animT = 0;
  }

  /** For the joy of it. A fox on patrol looks round. */
  private crow() {
    const c = this.chicken;
    c.busy = 0.55;
    c.busyKind = 'crow';
    c.anim = 'crow';
    c.animT = 0;
    c.vx = 0;
    this.emit({ type: 'sfx', name: 'crow' });
    for (const e of this.entities) if (e.kind === 'fox' && e.state === 'patrol' && Math.abs(e.x - c.x) < 120) e.facing = c.x > e.x ? 1 : -1;
  }

  // -------------------------------------------------------------------------
  // Nests & zones
  // -------------------------------------------------------------------------

  /** The last nest walked past is where a mishap puts you back. */
  private checkNests() {
    const c = this.chicken;
    for (const e of this.entities) {
      if (e.kind === 'checkpoint' && Math.abs(e.x - c.x) < 24 && Math.abs(e.y - c.y) < 30) this.checkpoint = { x: e.x, y: e.y };
    }
  }

  private checkZones() {
    const body = this.body;
    for (const e of this.entities) {
      if (e.kind !== 'zone') continue;
      const inside = overlaps(body, e) && (!e.onGroundOnly || this.chicken.onGround);
      const was = this.cur.zonesInside.has(e.id);
      if (inside && !was) {
        this.cur.zonesInside.add(e.id);
        this.route(e.route);
      } else if (!inside && was) this.cur.zonesInside.delete(e.id);
    }
  }

  // -------------------------------------------------------------------------
  // Creatures
  // -------------------------------------------------------------------------

  private updateFoxes(dt: number) {
    const c = this.chicken;
    for (const e of this.entities) {
      if (e.kind !== 'fox') continue;
      if (this.flags.has(e.sleepFlag)) e.state = 'asleep';
      if (e.state === 'asleep') continue;
      const dx = c.x - e.x;
      const dist = Math.abs(dx);
      const inField = c.x > e.minX - 60 && c.x < e.maxX + 60;
      const aboveGround = c.y > GROUND_Y - 120 && c.y <= GROUND_Y + 8;
      const lookingAt = Math.sign(dx) === e.facing;
      const visible = !c.hidden && inField && c.busyKind !== 'caught' && lookingAt && dist < e.sight && aboveGround;
      /** Only a chicken on the ground can be grabbed; jumping over a fox is legal, unless it pounces. */
      const grabbable = c.busyKind !== 'caught' && (e.pounce ? aboveGround : c.y > GROUND_Y - 34);
      /** Foxes take a moment to turn around; a chicken can use that. */
      const face = (want: 1 | -1) => {
        if (e.facing === want) {
          e.turn = 0;
          return;
        }
        e.turn += dt;
        if (e.turn > 0.25) {
          e.facing = want;
          e.turn = 0;
        }
      };
      const notice = () => {
        e.state = 'chase';
        e.turn = 0;
        this.emit({ type: 'sfx', name: 'fox' });
      };
      switch (e.state) {
        case 'doze': {
          if (visible) {
            // A dozing fox takes a moment to get up. That moment is all a quick chicken needs.
            e.state = 'stir';
            e.timer = 0.65;
            this.emit({ type: 'sfx', name: 'fox' });
          }
          break;
        }
        case 'stir': {
          e.timer -= dt;
          if (e.timer <= 0) {
            notice();
            e.facing = dx > 0 ? 1 : -1;
          }
          break;
        }
        case 'patrol': {
          e.x += e.facing * e.patrolSpeed * dt;
          if (e.x > e.maxX) e.facing = -1;
          if (e.x < e.minX) e.facing = 1;
          if (visible) notice();
          break;
        }
        case 'chase': {
          face(dx > 0 ? 1 : -1);
          e.x += e.facing * e.chaseSpeed * dt;
          if (c.hidden || dist > 520 || !inField || !aboveGround) {
            e.state = 'return';
            break;
          }
          if (dist < (c.w + 26) / 2 && grabbable) this.caught(e);
          break;
        }
        case 'return': {
          const home = e.home ?? (e.minX + e.maxX) / 2;
          const d = home - e.x;
          e.facing = d > 0 ? 1 : -1;
          e.x += e.facing * e.patrolSpeed * 1.4 * dt;
          if (Math.abs(d) < 10) {
            e.state = e.dozer ? 'doze' : 'patrol';
            if (e.dozer) e.facing = e.dozeFacing ?? -1;
          }
          if (visible && !c.hidden) e.state = 'chase';
          break;
        }
        default:
          break;
      }
      e.x = Math.max(e.minX - 80, Math.min(e.maxX + 80, e.x));
    }
  }

  private caught(fox: Fox) {
    const c = this.chicken;
    c.busy = 1.1;
    c.busyKind = 'caught';
    c.anim = 'caught';
    c.animT = 0;
    c.vx = 0;
    c.vy = 0;
    fox.state = 'return';
    this.emit({ type: 'caught' });
  }

  private flounder(water: Extract<Entity, { kind: 'water' }>) {
    const c = this.chicken;
    c.busy = 0.9;
    c.busyKind = 'flounder';
    c.anim = 'flounder';
    c.animT = 0;
    c.vx = 0;
    c.vy = 0;
    c.y = water.y + c.h * 0.6;
    this.emit({ type: 'flounder' });
    this.emit({ type: 'sfx', name: 'splash' });
    const far = water.shore2 && c.x > water.x + water.w / 2 ? water.shore2 : water.shore;
    this.cur.respawnAt = { x: far.x, y: far.y };
  }

  private respawn() {
    const c = this.chicken;
    const at = this.cur.respawnAt ?? this.checkpoint;
    this.cur.respawnAt = null;
    c.x = at.x;
    c.y = at.y;
    c.vx = 0;
    c.vy = 0;
    c.onGround = false;
    c.hidden = false;
  }

  // -------------------------------------------------------------------------
  // Queries for the UI
  // -------------------------------------------------------------------------

  /** Which of the stick's vertical directions mean something here: climbing a post, hiding in a bush. */
  stickHints(): { up: boolean; down: boolean } {
    const body = this.body;
    const up = this.abilities.climb && this.entities.some((e) => e.kind === 'climb' && overlaps(body, e));
    const down = this.chicken.onGround && this.entities.some((e) => e.kind === 'bush' && overlaps(body, e));
    return { up, down };
  }

  /** Standing level with a thing to peck and next to it, facing it or not. */
  besideTarget(id: string): boolean {
    const c = this.chicken;
    return c.onGround && this.entities.some((e) => e.kind === 'target' && e.id === id && !e.done && Math.abs(c.x - (e.x + e.w / 2)) < 60 && Math.abs(c.y - (e.y + e.h)) <= 6);
  }

  /** Is there something the action button would peck right now? */
  actionHint(): string | null {
    for (const e of this.entities) if (e.kind === 'target' && this.inReach(e)) return e.label;
    for (const e of this.entities) {
      if (e.kind === 'dig' && this.abilities.dig && overlaps(this.body, { x: e.x, y: e.y - 10, w: e.w, h: e.h + 10 })) return 'Dig';
    }
    return null;
  }
}
