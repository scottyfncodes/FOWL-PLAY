import { TALENT_NAME, type Talent } from '../game/genes';
import { signImage } from '../ui/tokens';
import { CORN, CREAM, INK, LEAF, Paint, WOOD, WOOD_DARK, drawCob } from './paint';
import { SCENERY, archTrim, type Scenery } from './scenery';
import { boardY, type Body, type World } from './sim';
import { drawSprite, type FrameName, type SpriteSet } from './sprites';
import { STAGE_H, STAGE_W, type Entity, type Fox, type Load, type Rect, type Seesaw, type Soil, type Water, type Wheel } from './types';

/**
 * Draws a stage. The whole of it is always on screen: the camera never moves,
 * it only works out how big the stage can be and lets scenery fill the rest.
 */
export interface Camera {
  x: number;
  y: number;
  scale: number;
  viewW: number;
  viewH: number;
}

/** A little air at either side, so nobody starts with their tail off the screen. */
const MARGIN = 10;

/** Fit the stage inside the part of the screen that nothing covers. Spare height goes to the sky first. */
export function fitStage(viewW: number, viewH: number, free: Rect = { x: 0, y: 0, w: viewW, h: viewH }): Camera {
  const scale = Math.min(free.w / (STAGE_W + MARGIN * 2), free.h / STAGE_H);
  const spareX = free.w / scale - STAGE_W;
  const spareY = free.h / scale - STAGE_H;
  return { x: -spareX / 2 - free.x / scale, y: -spareY * 0.7 - free.y / scale, scale, viewW, viewH };
}

export interface BirdLook {
  sprites: SpriteSet;
  frame: FrameName;
  rot: number;
  squashX: number;
  squashY: number;
  /** Lifted off its feet, for a hop of joy. */
  lift: number;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  colour: string;
  size: number;
  gravity: number;
  kind: 'dot' | 'feather' | 'chunk' | 'text';
  text?: string;
}

const BURSTS: Record<string, { colours: string[]; kind: Bit['kind']; size: number; speed: number; gravity: number; max: number }> = {
  dust: { colours: ['#d9cbb0'], kind: 'dot', size: 3, speed: 60, gravity: 60, max: 0.4 },
  splash: { colours: ['#bfe3e6', '#8fd0d8', '#ffffff'], kind: 'dot', size: 3.4, speed: 170, gravity: 700, max: 0.8 },
  feathers: { colours: ['#f5efe2', '#e6dcc6'], kind: 'feather', size: 6, speed: 110, gravity: 70, max: 1.3 },
  dirt: { colours: ['#7a5636', '#a47a50', '#5e4029'], kind: 'dot', size: 3.6, speed: 150, gravity: 750, max: 0.8 },
  corn: { colours: [CORN, '#fbd873', '#e09c23'], kind: 'chunk', size: 8, speed: 280, gravity: 620, max: 1.5 },
  pumpkin: { colours: ['#e2822f', '#f0a04a', '#f6dfa6', '#c4661f'], kind: 'chunk', size: 10, speed: 280, gravity: 850, max: 1.1 },
  rock: { colours: ['#a7a08f', '#8c8474', '#c2bba9'], kind: 'chunk', size: 13, speed: 300, gravity: 900, max: 1.3 },
};

export class FarmRenderer {
  /** Point at whichever of two birds is being steered. */
  marker = true;
  private p: Paint;
  private dpr = 1;
  private bits: Bit[] = [];
  private tilt = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    this.p = new Paint(ctx);
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  burst(x: number, y: number, what: string, n = 10) {
    const b = BURSTS[what]!;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = b.speed * (0.35 + Math.random() * 0.65);
      this.bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - b.speed * 0.5, life: 0, max: b.max * (0.7 + Math.random() * 0.4), colour: b.colours[i % b.colours.length]!, size: b.size * (0.6 + Math.random() * 0.6), gravity: b.gravity, kind: b.kind });
    }
  }
  say(x: number, y: number, text: string) {
    this.bits.push({ x, y, vx: 0, vy: -26, life: 0, max: 1.3, colour: INK, size: 15, gravity: 0, kind: 'text', text });
  }

  draw(world: World, cam: Camera, looks: BirdLook[], dt: number) {
    const { p, dpr } = this;
    const { c } = p;
    p.time += dt;
    p.view = { x: cam.x, y: cam.y, w: cam.viewW / cam.scale, h: cam.viewH / cam.scale };
    const s = SCENERY[world.stage.id]!;
    c.setTransform(dpr * cam.scale, 0, 0, dpr * cam.scale, -cam.x * dpr * cam.scale, -cam.y * dpr * cam.scale);

    for (const e of world.all('water')) if (!e.tank) this.waterBehind(e, s);
    s.back(p, world);
    for (const e of world.all('water')) this.waterBehind(e, s);
    for (const e of world.entities) if (e.kind === 'solid') this.solid(e, s);
    for (const e of world.entities) {
      switch (e.kind) {
        case 'soil': this.soil(e); break;
        case 'hole': archTrim(p, e.x, e.y, e.w, e.h); this.archRim(e); break;
        case 'wall': this.crackedWall(e); break;
        case 'board': this.board(e); break;
        case 'pad': this.pad(e); break;
        case 'seesaw': this.seesaw(e, dt); break;
        case 'wheel': this.wheel(e); break;
        case 'ivy': this.ivy(e); break;
        default: break;
      }
    }
    this.signs(world, cam.scale, false);
    for (const e of world.entities) {
      if (e.kind === 'cob' && !e.taken) this.cob(e);
      if (e.kind === 'fox') this.fox(e);
      if (e.kind === 'load' && e.look === 'boulder') this.boulder(e);
      if (e.kind === 'pumpkins') for (const q of e.live) this.pumpkin(q.x, q.y, e.r, q.rot);
    }
    world.members.forEach((m, i) => { if (i !== world.active && looks[i]) this.bird(world, m.body, looks[i]!, false); });
    const mine = looks[world.active];
    if (mine) this.bird(world, world.bird, mine, this.marker && world.members.length > 1 && !world.solved);
    // Her near legs are in front of whoever walks under her.
    for (const e of world.all('load')) if (e.look === 'cow') this.cow(e, world);
    for (const e of world.all('water')) this.waterOver(e, s);
    this.signs(world, cam.scale, true);
    this.drawBits(dt);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // -------------------------------------------------------------------------
  // Ground, water and walls
  // -------------------------------------------------------------------------

  /** Ground at the edge of the stage carries on past it, and always down to the bottom of the picture. */
  private spread(e: Rect): Rect {
    const { view: v } = this.p;
    const x0 = e.x <= 0 ? Math.min(v.x, 0) - 4 : e.x;
    const x1 = e.x + e.w >= STAGE_W ? Math.max(v.x + v.w, STAGE_W) + 4 : e.x + e.w;
    const y1 = e.y + e.h >= STAGE_H ? Math.max(v.y + v.h, STAGE_H) + 4 : e.y + e.h;
    return { x: x0, y: e.y, w: x1 - x0, h: y1 - e.y };
  }

  private solid(e: Extract<Entity, { kind: 'solid' }>, s: Scenery) {
    const { p } = this;
    const g = s.ground;
    const r = this.spread(e);
    const right = r.x + r.w;
    switch (e.look) {
      case 'turf':
        this.earth(r, g);
        this.turfTop(r, g);
        break;
      case 'bed':
        // The bottom of a pond: the same earth as the banks, with no seam between them.
        this.earth({ x: r.x - 2, y: r.y, w: r.w + 4, h: r.h }, g);
        p.line([[r.x, r.y], [right, r.y]], INK, 1.8);
        break;
      case 'rock': {
        const { face, joint } = s.rock!;
        p.rect(r.x, r.y, r.w, r.h, face);
        // Beds of stone, and cracks in them. Not brickwork.
        p.clip((c) => c.rect(r.x, r.y, r.w, r.h), () => { for (let y = r.y + 58; y < r.y + r.h; y += 116) p.shape((c) => { c.moveTo(r.x, y); for (let x = r.x; x <= right + 30; x += 30) c.lineTo(x, y + Math.sin(x * 0.05 + y) * 5); c.lineTo(right + 30, y + 44); for (let x = right + 30; x >= r.x - 30; x -= 30) c.lineTo(x, y + 44 + Math.sin(x * 0.04 + y) * 6); }, 'rgba(43,33,24,0.06)'); });
        p.clip((c) => c.rect(r.x, r.y, r.w, r.h), () => p.repeat(46, (x, i) => {
          for (let y = r.y + 26 + ((i * 17) % 20 + 20) % 20; y < r.y + r.h; y += 52) p.line([[x, y], [x + 13, y + 5], [x + 26, y + 1]], joint, 1.8);
        }, r.x, right));
        if (e.y < 300) this.turfTop(r, g);
        if (r.y + r.h < STAGE_H) p.line([[r.x, r.y + r.h], [right, r.y + r.h]], INK, 1.8);
        break;
      }
      case 'bale': p.bale(e.x, e.y, e.w, e.h); break;
      case 'plank': p.rect(e.x, e.y, e.w, e.h, WOOD, 1.7, 2); break;
      case 'none': break;
    }
  }

  private earth(r: Rect, g: Scenery['ground']) {
    const { p } = this;
    p.rect(r.x, r.y, r.w, r.h, g.earth);
    p.repeat(41, (x, i) => {
      for (let y = r.y + 30 + ((i * 29) % 23 + 23) % 23; y < r.y + r.h; y += 46) if (x > r.x + 6 && x < r.x + r.w - 12) p.oval(x, y, 4 + ((i * 7) % 3 + 3) % 3, 2.6, g.fleck);
    }, r.x, r.x + r.w);
  }

  private turfTop(r: Rect, g: Scenery['ground']) {
    const { p } = this;
    const right = r.x + r.w;
    p.shape((c) => {
      c.moveTo(r.x, r.y);
      c.lineTo(right, r.y);
      c.lineTo(right, r.y + 9);
      for (let x = right; x > r.x; x -= 14) c.quadraticCurveTo(x - 7, r.y + 16, Math.max(r.x, x - 14), r.y + 9);
      c.closePath();
    }, g.turf);
    p.repeat(19, (x, i) => {
      if (x < r.x + 4 || x > right - 6) return;
      const h = 5 + ((i * 5) % 4 + 4) % 4;
      p.poly([[x, r.y + 4], [x + 1, r.y - h], [x + 5, r.y + 4]], g.blade);
    }, r.x, right);
    p.line([[r.x, r.y], [right, r.y]], INK, 1.8);
    if (r.x > 0) p.line([[r.x, r.y], [r.x, r.y + r.h]], INK, 1.8);
    if (right < STAGE_W) p.line([[right, r.y], [right, r.y + r.h]], INK, 1.8);
  }

  private waterBehind(e: Water, s: Scenery) {
    this.p.rect(e.x, e.y, e.w, this.spread(e).h, s.water!.deep);
  }
  private waterOver(e: Water, s: Scenery) {
    const { p } = this;
    const { deep, top } = s.water!;
    const h = this.spread(e).h;
    const line = (at: number, amp: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let x = e.x; x <= e.x + e.w; x += 7) out.push([x, e.y + at + Math.sin(x * 0.07 + p.time * 2.4 + at) * amp]);
      return out;
    };
    p.fade(0.42, () => p.rect(e.x, e.y, e.w, h, deep));
    p.fade(0.55, () => {
      p.poly([...line(0, 1.6), [e.x + e.w, e.y + 7], [e.x, e.y + 7]], top);
      for (let i = 0; i < e.w / 60; i++) {
        const x = e.x + 16 + i * 60 + Math.sin(p.time * 0.8 + i) * 6;
        const y = e.y + 20 + ((i * 19) % Math.max(12, e.h - 34));
        if (x + 18 < e.x + e.w && y < e.y + e.h - 5) p.line([[x, y], [x + 18, y]], top, 2);
      }
    });
    p.line(line(0, 1.6), CREAM, 2.2);
  }

  /** The cream rim that says: somebody very small could fit in here. */
  private archRim(e: Rect) {
    const { p } = this;
    const path = (c: CanvasRenderingContext2D) => { c.moveTo(e.x, e.y + e.h); c.lineTo(e.x, e.y + 11); c.quadraticCurveTo(e.x, e.y, e.x + 13, e.y); c.lineTo(e.x + e.w - 13, e.y); c.quadraticCurveTo(e.x + e.w, e.y, e.x + e.w, e.y + 11); c.lineTo(e.x + e.w, e.y + e.h); };
    p.shape(path, null, 7, INK);
    p.shape(path, null, 4, CREAM);
  }

  private crackedWall(e: Extract<Entity, { kind: 'wall' }>) {
    const { p } = this;
    const foot = e.y + e.h;
    if (e.down) {
      for (const [x, y, w] of [[-26, 14, 26], [4, 18, 30], [38, 13, 24], [-6, 32, 26], [22, 30, 24]] as const) p.rect(e.x + x, foot - y, w, 16, '#a7a08f', 1.7, 3);
      return;
    }
    p.stones(e, '#b0a996', '#8f8775', 23);
    p.line([[e.x, e.y], [e.x, foot]], INK, 1.8);
    p.line([[e.x + e.w, e.y], [e.x + e.w, foot]], INK, 1.8);
    // Already cracked, right where something heavy would hit it.
    const mid = foot - 30;
    p.line([[e.x, mid], [e.x + 13, mid - 8], [e.x + 19, mid - 27], [e.x + 34, mid - 38], [e.x + 38, mid - 66]], INK, 2.6);
    p.line([[e.x + 13, mid - 8], [e.x + 27, mid + 3], [e.x + 34, mid + 20]], INK, 2.4);
    p.line([[e.x, mid + 14], [e.x + 12, mid + 10]], INK, 2);
    p.line([[e.x + 19, mid - 27], [e.x + 9, mid - 44], [e.x + 12, mid - 58]], INK, 2);
  }

  // -------------------------------------------------------------------------
  // One talent, one material
  // -------------------------------------------------------------------------

  private ivy(e: Rect) {
    const { p } = this;
    const mid = e.x + e.w / 2;
    const wave = (y: number) => mid + Math.sin(y * 0.09) * 3.5;
    const stem: [number, number][] = [];
    for (let y = e.y - 4; y <= e.y + e.h; y += 6) stem.push([wave(y), y]);
    p.line(stem, '#5b4326', 5);
    p.line(stem, '#8a6a3c', 2.2);
    for (let y = e.y - 2, i = 0; y < e.y + e.h - 4; y += 9, i++) {
      const side = i % 2 ? 1 : -1;
      const flutter = Math.sin(p.time * 1.7 + y * 0.2) * 0.1;
      p.at(wave(y) + side * 1.5, y, () => p.shape((c) => {
        c.moveTo(0, 0); c.quadraticCurveTo(3, -9, 9, -7); c.quadraticCurveTo(12, -10, 17, -1); c.quadraticCurveTo(13, 7, 8, 5); c.quadraticCurveTo(3, 7, 0, 0);
      }, i % 3 ? LEAF : '#78a855', 1.5), (side > 0 ? 0.25 : Math.PI - 0.25) + flutter, 0.92);
    }
  }

  private soil(e: Soil) {
    const { p } = this;
    const [a, b] = [e.path[0]!, e.path[e.path.length - 1]!];
    const trace = (far = Infinity) => (c: CanvasRenderingContext2D) => {
      let left = far;
      c.moveTo(a.x, a.y + 4);
      for (let i = 1; i < e.path.length; i++) {
        const [f, t] = [e.path[i - 1]!, e.path[i]!];
        const len = Math.hypot(t.x - f.x, t.y - f.y);
        const k = Math.min(1, left / len);
        c.lineTo(f.x + (t.x - f.x) * k, f.y + (t.y - f.y) * k + (i === e.path.length - 1 ? 4 : 0));
        left -= len;
        if (left <= 0) return;
      }
    };
    p.shape(trace(), null, 37, INK);
    p.shape(trace(), null, 33.5, '#7a5636');
    // Crumbs, all the way along, so the eye can follow it.
    let far = 0;
    for (let i = 1; i < e.path.length; i++) {
      const [f, t] = [e.path[i - 1]!, e.path[i]!];
      const len = Math.hypot(t.x - f.x, t.y - f.y);
      for (let d = 6; d < len; d += 11, far++) {
        const k = d / len;
        const off = ((far * 7) % 5 - 2) * 4.6;
        const [nx, ny] = [-(t.y - f.y) / len, (t.x - f.x) / len];
        p.circle(f.x + (t.x - f.x) * k + nx * off, f.y + (t.y - f.y) * k + ny * off, 1.8 + (far % 3) * 0.7, far % 2 ? '#a67d53' : '#5e4029');
      }
    }
    if (e.dug) p.shape(trace(e.dug), null, 27, '#38281e');
    for (const at of [a, b]) {
      p.clump([[at.x - 14, at.y - 1, 5], [at.x - 4, at.y - 4, 7], [at.x + 8, at.y - 3, 6], [at.x + 16, at.y - 1, 4]], '#8d6540', 1.7);
      p.circle(at.x - 6, at.y - 5, 1.6, '#b98e62');
      p.circle(at.x + 8, at.y - 4, 1.4, '#5e4029');
    }
    // The worm thinks so too.
    const up = 3 + Math.sin(p.time * 1.8) * 3;
    p.shape((c) => { c.moveTo(a.x + 21, a.y); c.quadraticCurveTo(a.x + 22, a.y - 8 - up, a.x + 27, a.y - 7 - up); }, null, 5.4, INK);
    p.shape((c) => { c.moveTo(a.x + 21, a.y); c.quadraticCurveTo(a.x + 22, a.y - 8 - up, a.x + 27, a.y - 7 - up); }, null, 3, '#e39a8b');
  }

  private pad(e: Extract<Entity, { kind: 'pad' }>) {
    const { p } = this;
    const x = e.x + e.w / 2;
    const y = e.y + 2 + e.dip * 26 + Math.sin(p.time * 1.6 + e.x) * 0.8;
    p.at(x, y, () => {
      p.shape((c) => { c.ellipse(0, 0, e.w / 2 + 2, 7, 0, 0.12, Math.PI * 2 - 0.3); c.lineTo(4, 0); c.closePath(); }, '#6fae52', 1.8);
      for (const a of [-2.6, -1.9, 2.4, 1.7]) p.line([[2, 0], [Math.cos(a) * 20, Math.sin(a) * 4.5]], '#4f8a3c', 1.2);
      if (e.x > 240 && e.x < 260) for (const [dx, dy] of [[-15, -4], [-10, -7], [-5, -4]] as const) p.oval(dx, dy, 3.2, 5, '#f4d9df', 1.3, dx * 0.05 + 0.5);
    }, e.dip * 0.25);
  }

  private board(e: Extract<Entity, { kind: 'board' }>) {
    const { p } = this;
    const t = e.trod ?? 0;
    const fell = Math.max(0, t - 0.35);
    if (fell > 1) return;
    const shake = t && !fell ? Math.sin(t * 90) * 1.5 : 0;
    p.at(e.x + e.w / 2 + shake, e.y + 4 + fell * fell * 520, () => {
      p.rect(-e.w / 2 + 0.5, -4, e.w - 1, 8, WOOD, 1.7, 1.5);
      p.line([[-e.w / 2 + 5, 0], [e.w / 2 - 7, 0]], WOOD_DARK, 1.2);
    }, fell * 2.4);
  }

  private seesaw(e: Seesaw, dt: number) {
    const { p } = this;
    this.tilt += (e.tilt - this.tilt) * Math.min(1, dt * 26);
    const turn = Math.atan2(e.lift * this.tilt, e.half * 2);
    p.poly([[e.x - 17, e.y], [e.x - 6, e.y - e.lift / 2 + 2], [e.x + 6, e.y - e.lift / 2 + 2], [e.x + 17, e.y]], '#8c8f96', 1.8);
    p.at(e.x, e.y - e.lift / 2, () => {
      const long = Math.hypot(e.half, e.lift / 2);
      p.rect(-long, 0, long * 2, 8, WOOD, 1.8, 2);
      p.line([[-long + 12, 4], [long - 14, 4]], WOOD_DARK, 1.2);
      // A big end and a little end.
      p.rect(-long - 1, -3, 40, 6, '#d9a441', 1.7, 2);
      p.rect(long - 23, -3, 24, 6, CREAM, 1.7, 2);
      p.circle(0, 5, 4.5, '#6d6861', 1.6);
    }, turn);
  }

  private wheel(e: Wheel) {
    const { p } = this;
    const cy = e.y - e.r;
    p.line([[e.x - 44, e.y], [e.x, cy], [e.x + 44, e.y]], INK, 9);
    p.line([[e.x - 44, e.y], [e.x, cy], [e.x + 44, e.y]], WOOD_DARK, 5.6);
    p.at(e.x, cy, () => {
      p.circle(0, 0, e.r + 1, null, 10, INK);
      p.circle(0, 0, e.r + 1, null, 6.5, WOOD);
      for (let i = 0; i < 18; i++) p.at(0, 0, () => p.line([[e.r - 4, 0], [e.r + 5, 0]], INK, 1.8), (i * Math.PI) / 9);
      for (let i = 0; i < 4; i++) p.at(0, 0, () => { p.line([[-e.r + 5, 0], [e.r - 5, 0]], INK, 4.4); p.line([[-e.r + 5, 0], [e.r - 5, 0]], WOOD, 2.2); }, (i * Math.PI) / 4);
      p.circle(0, 0, 8, '#d9a441', 1.8);
    }, e.rot);
  }

  private cob(e: { x: number; y: number }) {
    const { p } = this;
    const bob = Math.sin(p.time * 2.6) * 2.5 - 5;
    const pulse = 1 + Math.sin(p.time * 5.2) * 0.07;
    p.oval(e.x, e.y, 13, 3, 'rgba(43,33,24,0.2)');
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      const from = 26 * pulse;
      const to = from + (i % 2 ? 6 : 10);
      p.line([[e.x + cx * from, e.y - 22 + bob + cy * from], [e.x + cx * to, e.y - 22 + bob + cy * to]], INK, 4.4);
      p.line([[e.x + cx * from, e.y - 22 + bob + cy * from], [e.x + cx * to, e.y - 22 + bob + cy * to]], '#fbd052', 2.4);
    }
    drawCob(p, { x: e.x, y: e.y + bob });
  }

  // -------------------------------------------------------------------------
  // What is in the way
  // -------------------------------------------------------------------------

  private pumpkin(x: number, y: number, r: number, rot: number) {
    const { p } = this;
    p.at(x, y, () => {
      p.shape((c) => { c.moveTo(-4, -r + 3); c.quadraticCurveTo(-3, -r - 9, 6, -r - 9); c.lineTo(8, -r - 4); c.quadraticCurveTo(4, -r - 3, 5, -r + 3); }, '#6f8a3f', 1.7);
      p.circle(0, 0, r, '#e2822f', 2);
      p.oval(0, 0, r * 0.66, r - 1, '#ea9240', 1.4);
      p.oval(0, 0, r * 0.28, r - 1, '#f0a04a', 1.4);
      // Somebody had already started on it.
      p.poly([[-17, -5], [-10, -15], [-4, -5]], INK);
      p.poly([[4, -5], [10, -15], [17, -5]], INK);
      p.poly([[-20, 5], [-11, 9], [-7, 5], [-2, 10], [3, 5], [8, 10], [12, 5], [20, 5], [11, 19], [-11, 19]], INK);
    }, rot);
  }

  private boulder(e: Load) {
    const { p } = this;
    if (e.state === 'gone') return;
    const r = e.w / 2;
    if (e.state === 'still') p.oval(e.x + r, e.y + e.h, r * 0.8, 4, 'rgba(43,33,24,0.25)');
    p.at(e.x + r, e.y + r, () => {
      const pts: [number, number][] = Array.from({ length: 9 }, (_, i) => [Math.cos(i * 0.698) * r * (i % 2 ? 0.98 : 1.03), Math.sin(i * 0.698) * r * (i % 3 ? 1 : 0.94)]);
      p.poly(pts, '#9d968a', 2);
      p.poly([[-16, -14], [2, -21], [11, -6], [-7, 1]], '#b7b0a3');
      p.line([[-19, 7], [-6, 12], [2, 4], [15, 10]], '#746d62', 2);
      p.line([[14, -16], [18, -5]], '#746d62', 2);
    }, e.rot);
  }

  private cow(e: Load, world: World) {
    const { p } = this;
    if (e.state === 'gone') return;
    const shoved = world.members.some((m) => m.body.pushing);
    const going = e.state === 'going';
    const t = p.time;
    const gait = (i: number) => (going ? Math.sin(e.rot * 5 + i * 1.9) * 9 : shoved ? 5 : 0);
    const belly = e.y + e.h - 34;
    const hide = '#f6ecd9';
    const patch = '#8a5238';
    p.oval(e.x + e.w / 2, e.y + e.h, e.w * 0.48, 4, 'rgba(43,33,24,0.2)');
    const leg = (x: number, i: number, far: boolean) => {
      const foot = x + gait(i);
      p.poly([[x - 5, belly - 8], [x + 6, belly - 8], [foot + 4.5, e.y + e.h - 6], [foot - 4.5, e.y + e.h - 6]], far ? '#d9ccb4' : hide, 1.8);
      p.rect(foot - 5.5, e.y + e.h - 8, 11, 8, '#4a3a30', 1.6, 2);
    };
    leg(e.x + 27, 0, true);
    leg(e.x + 103, 1, true);
    // Tail
    const flick = Math.sin(t * 2.2) * 6 + (shoved ? -8 : 0);
    p.shape((c) => { c.moveTo(e.x + 5, e.y + 14); c.quadraticCurveTo(e.x - 12, e.y + 22, e.x - 9 + flick, e.y + 46); }, null, 5, INK);
    p.shape((c) => { c.moveTo(e.x + 5, e.y + 14); c.quadraticCurveTo(e.x - 12, e.y + 22, e.x - 9 + flick, e.y + 46); }, null, 2.4, hide);
    p.oval(e.x - 9 + flick, e.y + 49, 4, 7, patch, 1.6);
    // Udder, then the body over it.
    p.shape((c) => { c.moveTo(e.x + 30, belly - 5); c.quadraticCurveTo(e.x + 33, belly + 9, e.x + 43, belly + 9); c.quadraticCurveTo(e.x + 53, belly + 9, e.x + 56, belly - 5); }, '#eab0a4', 1.7);
    const body = (c: CanvasRenderingContext2D) => { c.moveTo(e.x + 12, e.y + 4); c.quadraticCurveTo(e.x + 60, e.y + 10, e.x + 108, e.y + 2); c.quadraticCurveTo(e.x + 124, e.y + 12, e.x + 118, e.y + 36); c.quadraticCurveTo(e.x + 112, belly + 1, e.x + 92, belly); c.lineTo(e.x + 22, belly); c.quadraticCurveTo(e.x + 1, belly, e.x + 1, e.y + 26); c.quadraticCurveTo(e.x, e.y + 6, e.x + 12, e.y + 4); };
    p.shape(body, hide, 2);
    p.clip(body, () => {
      p.oval(e.x + 34, e.y + 18, 21, 15, patch, 0, 0.3);
      p.oval(e.x + 78, e.y + 40, 17, 11, patch, 0, -0.2);
      p.oval(e.x + 108, e.y + 8, 13, 12, patch);
    });
    p.shape(body, null, 2);
    leg(e.x + 16, 2, false);
    leg(e.x + 112, 3, false);
    // Head, chewing it over.
    const chew = shoved ? 0 : Math.sin(t * 5) * 1.6;
    const nod = going ? Math.sin(e.rot * 5) * 2 : Math.sin(t * 1.1) * 1.2;
    p.at(e.x + e.w + 7, e.y + 20 + nod, () => {
      p.poly([[-9, -15], [-13, -27], [-4, -18]], CREAM, 1.6);
      p.poly([[9, -15], [14, -27], [5, -18]], CREAM, 1.6);
      p.oval(-18, -11, 10, 5, patch, 1.7, 0.3);
      p.oval(18, -11, 10, 5, patch, 1.7, -0.3);
      p.shape((c) => { c.moveTo(-13, -15); c.quadraticCurveTo(0, -23, 13, -15); c.quadraticCurveTo(15, 0, 10, 13); c.lineTo(-10, 13); c.quadraticCurveTo(-15, 0, -13, -15); }, hide, 1.9);
      p.oval(-7, -8, 6, 7, patch);
      p.oval(chew, 15, 14, 9.5, '#eab0a4', 1.9);
      p.oval(-5 + chew, 14, 1.8, 2.6, INK);
      p.oval(5 + chew, 14, 1.8, 2.6, INK);
      for (const x of [-6, 6]) {
        if (shoved || going) { p.circle(x, -5, 4.6, CREAM, 1.4); p.circle(x - 1.5, -5, 1.9, INK); }
        else { p.circle(x, -5, 2.5, INK); p.line([[x - 4, -8], [x + 4, -8]], INK, 1.6); }
      }
      p.shape((c) => c.arc(0, 28, 5, 0, Math.PI * 2), '#d9a441', 1.6);
    });
  }

  private fox(e: Fox) {
    const { p } = this;
    const t = p.time;
    const [red, sock, pale] = ['#d2703a', '#5e3222', '#f8ecd6'];
    if (e.state === 'doze') {
      const breath = 1 + Math.sin(t * 1.7) * 0.03;
      p.at(e.x, e.y, () => {
        p.oval(0, 0, 44, 5, 'rgba(43,33,24,0.2)');
        p.shape((c) => { c.moveTo(-34, -3); c.quadraticCurveTo(-36, -33, 2, -35); c.quadraticCurveTo(40, -33, 40, -3); c.closePath(); }, red, 2);
        // The tail comes right round to the nose.
        p.shape((c) => { c.moveTo(38, -14); c.quadraticCurveTo(48, 2, 20, 2); c.quadraticCurveTo(-4, 3, -16, -2); c.quadraticCurveTo(-8, -15, 8, -13); c.quadraticCurveTo(26, -10, 38, -14); }, red, 2);
        p.shape((c) => { c.moveTo(-4, -12); c.quadraticCurveTo(-16, -12, -18, -1); c.quadraticCurveTo(-8, 3, 0, 1); c.quadraticCurveTo(-5, -5, -4, -12); }, pale, 1.6);
        p.poly([[-38, -20], [-37, -36], [-26, -26]], red, 1.9);
        p.poly([[-20, -26], [-11, -36], [-9, -20]], red, 1.9);
        p.shape((c) => { c.moveTo(-41, -18); c.quadraticCurveTo(-24, -32, -7, -18); c.quadraticCurveTo(-8, -6, -24, -1); c.quadraticCurveTo(-40, -6, -41, -18); }, red, 2);
        p.shape((c) => { c.moveTo(-40, -13); c.quadraticCurveTo(-32, -13, -24, -6); c.quadraticCurveTo(-16, -13, -8, -13); c.quadraticCurveTo(-12, -4, -24, -1); c.quadraticCurveTo(-36, -4, -40, -13); }, pale);
        p.circle(-24, -2, 3.2, INK);
        for (const x of [-32, -16]) p.shape((c) => c.arc(x, -16, 3.6, 0.2, Math.PI - 0.2), null, 1.8);
      }, 0, 1, breath);
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3) % 1;
        p.fade(1 - k, () => this.word('z', e.x - 40 - k * 16 + Math.sin(k * 7) * 5, e.y - 40 - k * 42, 11 + k * 11));
      }
      return;
    }
    const run = e.state === 'chase' || (e.state === 'return' && e.timer <= 0);
    const gait = run ? t * (e.state === 'chase' ? 26 : 12) : 0;
    p.at(e.x, e.y + (run ? -Math.abs(Math.sin(gait)) * 4 : 0), () => {
      p.oval(0, 0, 34, 4, 'rgba(43,33,24,0.2)');
      const wag = Math.sin(t * (run ? 12 : 3)) * 4;
      p.shape((c) => { c.moveTo(-20, -26); c.quadraticCurveTo(-42, -44 + wag, -62, -28 + wag); c.quadraticCurveTo(-46, -12 + wag, -20, -18); }, red, 2);
      p.shape((c) => { c.moveTo(-50, -36 + wag); c.quadraticCurveTo(-57, -34 + wag, -62, -28 + wag); c.quadraticCurveTo(-55, -20 + wag, -49, -19 + wag); c.quadraticCurveTo(-54, -28 + wag, -50, -36 + wag); }, pale, 1.6);
      for (const [x, ph] of [[-16, 0], [-9, 2.4], [13, 2.9], [20, 0.5]] as const) {
        const f = run ? Math.sin(gait + ph) * 13 : 0;
        p.line([[x, -16], [x + f, -1]], INK, 8);
        p.line([[x, -16], [x + f, -1]], sock, 4.8);
      }
      p.shape((c) => { c.moveTo(-24, -24); c.quadraticCurveTo(-20, -36, 0, -33); c.quadraticCurveTo(16, -37, 28, -34); c.quadraticCurveTo(30, -14, 14, -11); c.quadraticCurveTo(-4, -9, -18, -11); c.quadraticCurveTo(-26, -14, -24, -24); }, red, 2);
      p.at(29, -38, () => {
        p.poly([[-10, -8], [-9, -25], [1, -12]], red, 1.9);
        p.poly([[1, -11], [6, -25], [11, -8]], red, 1.9);
        p.shape((c) => { c.moveTo(-13, -5); c.quadraticCurveTo(-4, -16, 10, -10); c.quadraticCurveTo(15, -5, 28, 1); c.quadraticCurveTo(20, 8, 6, 9); c.quadraticCurveTo(-10, 9, -13, -5); }, red, 2);
        p.shape((c) => { c.moveTo(-9, 4); c.quadraticCurveTo(6, -2, 28, 1); c.quadraticCurveTo(20, 8, 6, 9); c.quadraticCurveTo(-4, 9, -9, 4); }, pale);
        p.circle(27, 0, 3, INK);
        if (e.state === 'sulk') p.line([[4, -4], [11, -2]], INK, 2.2);
        else p.circle(7, -4, e.state === 'stir' ? 3 : 2.2, INK);
        if (e.state === 'chase') p.line([[2, -10], [11, -7]], INK, 2);
      }, e.state === 'stir' ? -0.15 : 0);
    }, 0, e.facing * 0.95, 0.95);
    if (e.state === 'stir') this.word('!', e.x, e.y - 74, 30);
  }

  private word(text: string, x: number, y: number, size: number) {
    const { c } = this.p;
    c.font = `700 ${size}px Fraunces, Georgia, serif`;
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.lineJoin = 'round';
    c.strokeStyle = CREAM;
    c.strokeText(text, x, y);
    c.fillStyle = INK;
    c.fillText(text, x, y);
  }

  // -------------------------------------------------------------------------
  // Signs, birds and bits
  // -------------------------------------------------------------------------

  /** An egg by every way through, solid green once somebody here can use it. */
  private signs(world: World, scale: number, afloat: boolean) {
    const { p } = this;
    const lit = (t: Talent) => world.members.some((m) => m.abilities[t]);
    const h = Math.max(31, Math.min(54, 25 / scale));
    for (const s of world.stage.signs) {
      // The ones out in the water go over it, or nobody could read them.
      if (afloat !== world.all('water').some((w) => !w.tank && s.x > w.x && s.x < w.x + w.w && s.y > w.y)) continue;
      const img = signImage(s.talent, lit(s.talent));
      if (!s.pinned) p.rect(s.x - 2, s.y + h * 0.3, 4, Math.max(4, 24 - h * 0.3), WOOD_DARK, 1.4);
      if (img.complete && img.naturalWidth) p.c.drawImage(img, s.x - (h * 32) / 38 / 2, s.y - h / 2, (h * 32) / 38, h);
      else this.word(TALENT_NAME[s.talent], s.x, s.y, 10);
    }
  }

  private bird(world: World, c: Body, look: BirdLook, marked: boolean) {
    const { p } = this;
    if (!c.swimming && c.busyKind === 'none') {
      const floor = this.floorUnder(world, c);
      const k = Math.max(0.35, 1 - (floor - c.y) / 220);
      if (floor < STAGE_H) p.oval(c.x, floor + 1, c.w * 0.72 * k, 3.6 * k, 'rgba(43,33,24,0.2)');
    }
    const digging = c.busyKind === 'dig';
    const height = c.h * 1.38 * (digging ? Math.min(1, 27 / (c.h * 1.1)) : 1);
    drawSprite(p.c, look.sprites, look.frame, { x: c.x, y: c.y + (c.swimming ? 6 : digging ? 12 : 0) - look.lift, height, facing: c.facing, rot: look.rot, squashX: look.squashX, squashY: look.squashY });
    if (!marked) return;
    const y = c.y - height - 11 + Math.sin(p.time * 4) * 2;
    p.poly([[c.x - 8, y - 9], [c.x + 8, y - 9], [c.x, y]], INK, 3, CREAM);
    p.poly([[c.x - 8, y - 9], [c.x + 8, y - 9], [c.x, y]], INK);
  }

  private floorUnder(world: World, c: Body): number {
    let best = Infinity;
    for (const e of world.entities) {
      if (e.kind === 'seesaw') {
        const y = boardY(e, c.x);
        if (y !== null && y >= c.y - 2 && y < best) best = y;
      }
      const flat = e.kind === 'solid' || e.kind === 'pad' || (e.kind === 'board' && (e.trod ?? 0) < 0.35);
      if (flat && c.x >= e.x && c.x <= e.x + e.w && e.y >= c.y - 1 && e.y < best) best = e.y;
    }
    // Nothing to stand on over water.
    return world.all('water').some((w) => c.x > w.x && c.x < w.x + w.w && w.y < best) ? Infinity : best;
  }

  private drawBits(dt: number) {
    const { p } = this;
    for (const b of this.bits) {
      b.life += dt;
      b.vy += b.gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'feather') b.vx = b.vx * (1 - dt * 2) + Math.sin(b.life * 9) * 60 * dt;
      const t = b.life / b.max;
      if (t >= 1) continue;
      p.fade(Math.min(1, (1 - t) * 2), () => {
        if (b.kind === 'text') this.word(b.text!, b.x, b.y, b.size);
        else if (b.kind === 'feather') p.at(b.x, b.y, () => p.oval(0, 0, b.size, b.size * 0.42, b.colour, 1), b.life * 3);
        else if (b.kind === 'chunk') p.at(b.x, b.y, () => p.rect(-b.size / 2, -b.size / 2, b.size, b.size * 0.8, b.colour, 1.4, b.size * 0.3), b.life * (b.vx > 0 ? 8 : -8));
        else p.circle(b.x, b.y, b.size * (1 - t * 0.5), b.colour);
      });
    }
    this.bits = this.bits.filter((b) => b.life < b.max);
  }
}
