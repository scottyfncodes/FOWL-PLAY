import type { Point, Rect } from './types';

/** Everything on a stage is flat colour inside one brown ink line, drawn with these few strokes. */
export const INK = '#2b2118';
export const CREAM = '#fbf6e9';
export const LEAF = '#5f8f45';
export const LEAF_DARK = '#416b30';
export const WOOD = '#c99a5b';
export const WOOD_DARK = '#8f6a35';
export const CORN = '#f2b632';

type Path = (c: CanvasRenderingContext2D) => void;

export class Paint {
  /** The part of the world on screen: always the whole stage, and whatever scenery fits round it. */
  view: Rect = { x: 0, y: 0, w: 0, h: 0 };
  time = 0;
  constructor(readonly c: CanvasRenderingContext2D) {}

  shape(path: Path, fill: string | null, ink = 0, stroke = INK) {
    const { c } = this;
    c.beginPath();
    path(c);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (ink) this.stroke(stroke, ink);
  }
  private stroke(colour: string, width: number) {
    const { c } = this;
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.lineJoin = c.lineCap = 'round';
    c.stroke();
  }
  rect(x: number, y: number, w: number, h: number, fill: string, ink = 0, r = 0) {
    this.shape((c) => (r ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h)), fill, ink);
  }
  circle(x: number, y: number, r: number, fill: string | null, ink = 0, stroke = INK) {
    this.shape((c) => c.arc(x, y, r, 0, Math.PI * 2), fill, ink, stroke);
  }
  oval(x: number, y: number, rx: number, ry: number, fill: string, ink = 0, turn = 0) {
    this.shape((c) => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2), fill, ink);
  }
  poly(points: [number, number][], fill: string | null, ink = 0, stroke = INK) {
    this.shape((c) => {
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
    }, fill, ink, stroke);
  }
  line(points: [number, number][], colour = INK, width = 1.6) {
    this.shape((c) => points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))), null, width, colour);
  }
  /** Draw at a place, turned and scaled, and put the world back afterwards. */
  at(x: number, y: number, draw: () => void, turn = 0, sx = 1, sy = Math.abs(sx)) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    if (turn) c.rotate(turn);
    if (sx !== 1 || sy !== 1) c.scale(sx, sy);
    draw();
    c.restore();
  }
  fade(alpha: number, draw: () => void) {
    this.c.save();
    this.c.globalAlpha *= alpha;
    draw();
    this.c.restore();
  }
  clip(path: Path, draw: () => void) {
    this.c.save();
    this.c.beginPath();
    path(this.c);
    this.c.clip();
    draw();
    this.c.restore();
  }

  /** Leaves, smoke, wool: a heap of circles with one line round the lot. */
  clump(blobs: [number, number, number][], fill: string, ink = 0) {
    if (ink) for (const [x, y, r] of blobs) this.circle(x, y, r + ink, INK);
    for (const [x, y, r] of blobs) this.circle(x, y, r, fill);
  }

  // ---- scenery every stage shares -------------------------------------------

  sky(top: string, bottom: string, horizon: number) {
    const { c, view: v } = this;
    const g = c.createLinearGradient(0, Math.max(v.y, -260), 0, horizon);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.fillRect(v.x, v.y, v.w, v.h);
  }
  /** Rolling ground as far as the eye goes, right down to the bottom of the picture. */
  hills(base: number, amp: number, colour: string, seed = 0, step = 0.011) {
    const { view: v } = this;
    this.shape((c) => {
      c.moveTo(v.x, v.y + v.h);
      for (let x = v.x; x <= v.x + v.w + 12; x += 12) c.lineTo(x, base + Math.sin(x * step + seed) * amp + Math.sin(x * step * 2.6 + seed * 2) * amp * 0.35);
      c.lineTo(v.x + v.w, v.y + v.h);
      c.closePath();
    }, colour);
  }
  cloud(x: number, y: number, s: number, colour = 'rgba(255,255,255,0.8)') {
    const drift = ((x + this.time * 5 * s + 340) % 1160 + 1160) % 1160 - 340;
    this.shape((c) => {
      c.moveTo(drift - 34 * s, y);
      c.bezierCurveTo(drift - 44 * s, y - 16 * s, drift - 20 * s, y - 24 * s, drift - 12 * s, y - 16 * s);
      c.bezierCurveTo(drift - 4 * s, y - 34 * s, drift + 22 * s, y - 30 * s, drift + 20 * s, y - 14 * s);
      c.bezierCurveTo(drift + 40 * s, y - 20 * s, drift + 46 * s, y, drift + 34 * s, y);
      c.closePath();
    }, colour);
  }
  /** A tree far enough away to have no ink on it. */
  tree(x: number, y: number, s: number, leaf: string, trunk: string) {
    this.rect(x - 3 * s, y - 26 * s, 6 * s, 26 * s, trunk);
    this.clump([[x, y - 46 * s, 20 * s], [x - 15 * s, y - 36 * s, 15 * s], [x + 15 * s, y - 35 * s, 14 * s]], leaf);
  }
  /** The same thing over and over along the view. */
  repeat(every: number, draw: (x: number, i: number) => void, from = this.view.x, to = this.view.x + this.view.w) {
    for (let i = Math.floor(from / every); i * every < to + every; i++) draw(i * every, i);
  }
  fence(y: number, colour: string, h = 34) {
    const { view: v } = this;
    this.rect(v.x, y - h * 0.8, v.w, 4, colour);
    this.rect(v.x, y - h * 0.42, v.w, 4, colour);
    this.repeat(30, (x) => this.poly([[x - 3.5, y], [x - 3.5, y - h], [x, y - h - 5], [x + 3.5, y - h], [x + 3.5, y]], colour));
  }
  stars(colour: string, below: number) {
    const { view: v } = this;
    this.repeat(37, (x, i) => {
      const y = v.y + (((i * 97) % 83 + 83) % 83 / 83) * (below - v.y);
      this.circle(x, y, 0.8 + (((i * 31) % 3 + 3) % 3) * 0.4, colour);
    });
  }

  // ---- props more than one stage uses -----------------------------------------

  bale(x: number, y: number, w: number, h: number) {
    this.rect(x, y, w, h, '#e3bd62', 1.8, 4);
    for (let i = 0; i < 9; i++) {
      const sx = x + 6 + ((i * 23) % (w - 16));
      const sy = y + 6 + ((i * 13) % (h - 12));
      this.line([[sx, sy], [sx + 7, sy + (i % 2 ? 2 : -2)]], '#b98d35', 1.3);
    }
    for (const at of [0.26, 0.74]) this.line([[x + w * at, y + 1], [x + w * at, y + h - 1]], '#a0522f', 2);
  }
  flower(x: number, y: number, h: number, petals: string) {
    const sway = Math.sin(this.time * 1.6 + x) * 1.5;
    this.shape((c) => { c.moveTo(x, y); c.quadraticCurveTo(x, y - h / 2, x + sway, y - h); }, null, 1.6, LEAF_DARK);
    for (let i = 0; i < 5; i++) this.circle(x + sway + Math.cos(i * 1.257) * 3, y - h + Math.sin(i * 1.257) * 3, 2.4, petals);
    this.circle(x + sway, y - h, 1.8, '#e8b84a');
  }
  reeds(x: number, y: number, n: number, colour: string) {
    for (let i = 0; i < n; i++) {
      const rx = x + i * 6;
      const top = y - 24 - ((i * 11) % 17);
      const sway = Math.sin(this.time * 1.3 + i) * 2;
      this.line([[rx, y], [rx + sway, top]], colour, 2);
      if (i % 2) this.line([[rx + sway, top], [rx + sway * 1.2, top + 9]], '#7a4c2a', 4.5);
    }
  }
  lantern(x: number, y: number) {
    this.circle(x, y + 10, 26, 'rgba(255, 214, 120, 0.22)');
    this.circle(x, y + 10, 15, 'rgba(255, 214, 120, 0.35)');
    this.line([[x, y - 10], [x, y]], INK, 1.4);
    this.rect(x - 6, y, 12, 17, '#ffdf8a', 1.5, 2);
    this.rect(x - 7, y - 3, 14, 4, '#6d6861', 1.3);
    this.rect(x - 7, y + 16, 14, 4, '#6d6861', 1.3);
  }
  /** Laid stone, for walls. Rows are offset so it reads as built, not as a grid. */
  stones(r: Rect, face: string, joint: string, row = 20) {
    this.rect(r.x, r.y, r.w, r.h, face);
    this.clip((c) => c.rect(r.x, r.y, r.w, r.h), () => {
      for (let y = r.y + row, i = 0; y < r.y + r.h + row; y += row, i++) {
        this.line([[r.x, y], [r.x + r.w, y]], joint, 1.3);
        for (let x = r.x + (i % 2 ? 17 : 34); x < r.x + r.w; x += 34) this.line([[x, y - row], [x, y]], joint, 1.3);
      }
    });
  }
}

/** The ear of corn at the end of every stage. */
export function drawCob(p: Paint, at: Point, scale = 1) {
  p.at(at.x, at.y, () => {
    p.shape((c) => { c.moveTo(0, -42); c.bezierCurveTo(12, -36, 12, -14, 6, -4); c.lineTo(-6, -4); c.bezierCurveTo(-12, -14, -12, -36, 0, -42); }, CORN, 1.8);
    for (let row = 0; row < 7; row++) for (const x of [-4.6, 0, 4.6]) {
      if (row === 0 && x) continue;
      p.circle(x * (row === 1 ? 0.8 : 1), -36 + row * 4.6, 1.7, '#fbd873');
    }
    p.shape((c) => { c.moveTo(0, 0); c.bezierCurveTo(-8, -2, -15, -12, -15, -25); c.bezierCurveTo(-8, -20, -3, -13, 0, -4); c.bezierCurveTo(3, -13, 8, -20, 15, -25); c.bezierCurveTo(15, -12, 8, -2, 0, 0); }, '#83ad52', 1.8);
  }, 0, scale);
}
