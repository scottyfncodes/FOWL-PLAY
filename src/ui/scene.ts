import { FARM_LEVEL } from '../farm/level';
import { FarmRenderer, type Camera, type FlockDraw } from '../farm/render';
import { World } from '../farm/sim';
import { spritesFor } from '../farm/sprites';
import { WOODS_LEVEL } from '../farm/woods';
import { abilitiesOf, phenotypeOf, type Bird } from '../game/birds';
import { carrying } from '../game/genes';
import { openedBefore, type Obstacle } from '../game/obstacles';
import { h } from './dom';

/** What to frame for each obstacle: its middle, the lowest thing to show, how much of the world to show up from there, and where the birds wait. */
const FRAME: Record<string, { x: number; bottom: number; tall: number; wait: number }> = {
  breakfast: { x: 280, bottom: 520, tall: 170, wait: 210 },
  gardenGate: { x: 740, bottom: 522, tall: 215, wait: 600 },
  pond: { x: 1740, bottom: 565, tall: 190, wait: 1530 },
  barnDoor: { x: 2120, bottom: 522, tall: 235, wait: 2045 },
  grainChute: { x: 2380, bottom: 522, tall: 190, wait: 2215 },
  foxField: { x: 3090, bottom: 560, tall: 200, wait: 2890 },
  doorbell: { x: 4180, bottom: 520, tall: 260, wait: 4120 },
  culvert: { x: 960, bottom: 592, tall: 385, wait: 700 },
  sluice: { x: 1840, bottom: 600, tall: 380, wait: 1580 },
  weir: { x: 2700, bottom: 600, tall: 260, wait: 2470 },
  den: { x: 3540, bottom: 530, tall: 200, wait: 3330 },
  mill: { x: 4900, bottom: 600, tall: 420, wait: 4650 },
};

/** A live window on the obstacle in hand, with whoever is picked waiting in front of it. */
export class Scene {
  readonly canvas = h('canvas', { class: 'scene', 'aria-hidden': 'true' });
  private renderer = new FarmRenderer(this.canvas);
  private world!: World;
  private flock: FlockDraw[] = [];
  private raf = 0;
  private last = 0;
  private size = '';

  constructor(private obstacle: Obstacle) {
    this.renderer.marker = false;
    this.show([]);
  }

  show(birds: Bird[]) {
    const f = FRAME[this.obstacle.id]!;
    const crew = birds.length ? birds.map((b) => b.genes) : [carrying()];
    this.world = new World(this.obstacle.area === 'woods' ? WOODS_LEVEL : FARM_LEVEL, {
      flock: crew.map((genes) => ({ abilities: abilitiesOf(genes) })),
      flags: openedBefore(this.obstacle),
      spawn: { x: f.wait, y: 500 },
    });
    this.flock = birds.map((b) => ({ sprites: spritesFor(b.id, b.seed, phenotypeOf(b)), state: { frame: 'stand', rot: 0, squashX: 1, squashY: 1, alpha: 1 } }));
    // Before the birds: the second one stands a little behind the first.
    this.world.members.forEach((m, i) => { m.body.x = f.wait - i * 44; });
  }

  start() {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (now: number) => {
      if (!this.canvas.isConnected) return;
      this.raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.draw(still ? 0 : dt);
    };
    this.raf = requestAnimationFrame(frame);
  }
  stop() {
    cancelAnimationFrame(this.raf);
  }

  private draw(dt: number) {
    const box = this.canvas.parentElement;
    const w = box?.clientWidth ?? 0;
    const hgt = box?.clientHeight ?? 0;
    if (!w || !hgt) return;
    if (this.size !== `${w}x${hgt}`) {
      this.size = `${w}x${hgt}`;
      this.renderer.resize(w, hgt);
    }
    const f = FRAME[this.obstacle.id]!;
    // Tall boxes zoom out until the waiting birds fit; the ground stays on the bottom edge.
    const scale = Math.min(hgt / f.tall, w / (2 * (f.x - f.wait + 80)));
    const cam: Camera = { x: f.x - w / scale / 2, y: f.bottom - hgt / scale, scale, viewW: w, viewH: hgt };
    this.renderer.draw(this.world, cam, this.flock, dt);
  }
}
