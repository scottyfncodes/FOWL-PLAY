import { FarmRenderer, fitStage, type BirdLook } from '../farm/render';
import { World } from '../farm/sim';
import { spritesFor } from '../farm/sprites';
import { STAGES } from '../farm/stages';
import { NO_INPUT } from '../farm/types';
import { abilitiesOf, phenotypeOf, type Bird } from '../game/birds';
import type { Obstacle } from '../game/obstacles';
import { h } from './dom';

const STEP = 1 / 60;

/** A live window on the obstacle in hand: the very stage you will play, with whoever is picked waiting at the start of it. */
export class Scene {
  readonly canvas = h('canvas', { class: 'scene', 'aria-hidden': 'true' });
  private renderer = new FarmRenderer(this.canvas);
  private world: World;
  private looks: BirdLook[] = [];
  private raf = 0;
  private last = 0;
  private size = '';

  constructor(private obstacle: Obstacle) {
    this.renderer.marker = false;
    this.world = this.fresh([]);
  }

  private fresh(birds: Bird[]) {
    // A pair picked for a one-bird stage waits side by side.
    const world = new World(STAGES[this.obstacle.id]!, birds.map((b) => abilitiesOf(b.genes)));
    world.members.forEach((m, i) => { if (i && !STAGES[this.obstacle.id]!.spawn[i]) m.body.x = Math.max(16, m.spawn.x - 26); });
    return world;
  }

  show(birds: Bird[]) {
    this.world = this.fresh(birds);
    this.looks = birds.map((b) => ({ sprites: spritesFor(b.id, b.seed, phenotypeOf(b)), frame: 'stand', rot: 0, squashX: 1, squashY: 1, lift: 0 }));
  }

  start() {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let owed = STEP;
    const frame = (now: number) => {
      if (!this.canvas.isConnected) return;
      this.raf = requestAnimationFrame(frame);
      const dt = still ? 0 : Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      // The stage goes about its business while you think: pumpkins roll, the fox snores.
      for (owed += dt; owed >= STEP; owed -= STEP) this.world.step(NO_INPUT, STEP);
      this.draw(dt);
    };
    this.raf = requestAnimationFrame(frame);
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
    this.world.members.forEach((m, i) => { this.looks[i]!.frame = m.body.swimming ? 'swim' : 'stand'; });
    this.renderer.draw(this.world, fitStage(w, hgt), this.looks, dt);
  }
}
