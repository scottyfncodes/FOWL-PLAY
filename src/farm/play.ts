import { sfx } from '../audio/sfx';
import { abilitiesOf, phenotypeOf, type Bird } from '../game/birds';
import { OBSTACLES, type Obstacle, type Way } from '../game/obstacles';
import { birdArt, cobArt, PAUSE_ICON } from '../ui/art';
import { h } from '../ui/dom';
import { COACH_STEPS, COACH_WALK_PX, coachNumber, coachStep, coachText } from './coach';
import { FarmRenderer, fitStage, type BirdLook, type Camera } from './render';
import { World, type Body } from './sim';
import { spritesFor, type FrameName } from './sprites';
import { STAGES } from './stages';
import type { Input, WorldEvent } from './types';

const STEP = 1 / 60;

export interface Outing {
  obstacle: Obstacle;
  /** The birds going, in the order the way lists their parts. */
  crew: Bird[];
  way: Way;
  /** Where it stands on the course, counting from 1. */
  stop: number;
  /** Teach the two controls as they are needed. */
  coach: boolean;
  /** The obstacle has been solved. Called the moment it happens, before the card, so a refresh loses nothing. */
  onClear: (way: Way) => void;
  /** Back to the pen, whether or not it was cleared. */
  onClose: () => void;
}

/**
 * The outing: one stage, all of it on screen, a stick and one button, and one
 * line saying what to do. With two birds a second button hands over control;
 * the other bird carries on with what it was doing.
 */
export function openOuting({ obstacle, crew, way, stop, coach: coaching, onClear, onClose }: Outing) {
  const world = new World(STAGES[obstacle.id]!, crew.map((b) => abilitiesOf(b.genes)));
  const looks: BirdLook[] = crew.map((b) => ({ sprites: spritesFor(b.id, b.seed, phenotypeOf(b)), frame: 'stand', rot: 0, squashX: 1, squashY: 1, lift: 0 }));
  const two = crew.length > 1;
  const steering = () => crew[world.active]!;

  // ---- DOM ------------------------------------------------------------------
  const canvas = h('canvas', { class: 'farm-canvas' });
  const renderer = new FarmRenderer(canvas);
  const pauseBtn = h('button', { class: 'farm-chip icon', type: 'button', 'aria-label': 'Pause', onclick: () => openPause(), html: PAUSE_ICON });
  const who = h('div', { class: 'farm-chip who', hidden: !two });
  /** Floats over a bird that could climb or dig right where it is. */
  const hint = h('div', { class: 'stage-hint', hidden: true });
  const flash = h('div', { class: 'farm-flash' });
  const sayNo = h('span', { class: 'label', hidden: true });
  const sayText = h('span', null, way.how);
  const say = h('div', { class: 'coach', role: 'status', 'aria-live': 'polite' }, sayNo, sayText);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  let usingKeys = !coarse;
  let walkedOnce = false;
  let coachShown = '';

  const stickKnob = h('div', { class: 'stick-knob' });
  const stickUp = h('div', { class: 'stick-dir u' }, h('b', null, '▲'), h('i', null, 'climb'));
  const stickDown = h('div', { class: 'stick-dir d' }, h('i', null, 'dig'), h('b', null, '▼'));
  const stickBase = h('div', { class: 'stick-base' }, h('div', { class: 'stick-dir l' }, h('b', null, '◀')), h('div', { class: 'stick-dir r' }, h('b', null, '▶')), stickUp, stickDown, stickKnob);
  const padLeft = h('div', { class: 'stick-zone' }, stickBase);
  const jumpBtn = h('div', { class: 'pad-btn jump' }, h('span', null, 'JUMP'));
  const swapBtn = two ? h('button', { class: 'pad-btn swap', type: 'button', 'aria-label': 'Swap chicken' }, h('span', null, 'SWAP')) : null;
  const controls = h('div', { class: 'farm-controls' }, padLeft, h('div', { class: 'pad-right' }, swapBtn, jumpBtn));
  const overlay = h('div', { class: 'farm-overlay' });
  const hud = h('div', { class: 'farm-hud' }, h('div', { class: 'farm-chip mission' }, obstacle.name), say, h('div', { class: 'grow' }), who, pauseBtn);
  const root = h(
    'div',
    { class: `farm-root ${two ? 'is-pair' : ''}`, role: 'application', 'aria-label': obstacle.name },
    canvas,
    flash,
    hud,
    hint,
    controls,
    overlay,
  );
  document.body.appendChild(root);
  document.body.classList.add('farm-open');
  // Debug / e2e hook: the live world.
  const dbg = (window as unknown as { __fowl?: Record<string, unknown> }).__fowl;
  if (dbg) dbg.farm = { world, get cam() { return cam; } };

  // ---- input -----------------------------------------------------------------
  // Three sources feed one Input: keyboard, the touch stick and buttons, and a gamepad.
  // Jump presses are queued so a tap shorter than a frame is never lost.
  const keys = new Set<string>();
  let jumpQueued = false;
  const touch = { left: false, right: false, up: false, down: false, jump: false };
  const buzz = (ms: number) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* not supported */
    }
  };

  const KEYMAP: Record<string, string> = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'jump', z: 'jump', k: 'jump', enter: 'jump', escape: 'pause', p: 'pause', q: 'swap', tab: 'swap' };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const m = KEYMAP[e.key.toLowerCase()];
    if (!m) return;
    usingKeys = true;
    // A card is up: only Escape and P belong to the game, the rest work its buttons.
    if (paused) {
      if (down && m === 'pause' && !e.repeat && !cleared) setOverlay(null);
      return;
    }
    // Enter on a button is a click, not a jump.
    if (e.key === 'Enter' && document.activeElement instanceof HTMLButtonElement) return;
    if (m === 'swap' && e.key === 'Tab' && !two) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!down) return void keys.delete(m);
    if (m === 'pause') return openPause();
    if (m === 'swap') return swap();
    if (m === 'jump' && !keys.has('jump')) jumpQueued = true;
    keys.add(m);
  };
  const keyDown = (e: KeyboardEvent) => onKey(e, true);
  const keyUp = (e: KeyboardEvent) => onKey(e, false);

  // Touch stick. It floats: put a thumb down anywhere in the left zone and the stick
  // centres under it, so there is no aiming at a small target. Push sideways to walk,
  // up to climb, down to dig. Diagonals work (walk while climbing).
  const STICK_R = 46;
  let stickId: number | null = null;
  let stickCx = 0;
  let stickCy = 0;
  const placeStick = (x: number | null, y: number | null) => {
    if (x === null || y === null) {
      stickBase.style.removeProperty('left');
      stickBase.style.removeProperty('top');
      stickBase.classList.remove('active');
    } else {
      stickBase.style.left = `${x}px`;
      stickBase.style.top = `${y}px`;
      stickBase.classList.add('active');
    }
  };
  const updateStick = (e: PointerEvent) => {
    let dx = e.clientX - stickCx;
    let dy = e.clientY - stickCy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) {
      dx = (dx / d) * STICK_R;
      dy = (dy / d) * STICK_R;
    }
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    const was = { ...touch };
    touch.left = dx < -STICK_R * 0.3;
    touch.right = dx > STICK_R * 0.3;
    touch.up = dy < -STICK_R * 0.5;
    touch.down = dy > STICK_R * 0.5;
    stickBase.classList.toggle('l-on', touch.left);
    stickBase.classList.toggle('r-on', touch.right);
    stickBase.classList.toggle('u-on', touch.up);
    stickBase.classList.toggle('d-on', touch.down);
    if ((touch.up && !was.up) || (touch.down && !was.down)) buzz(6);
  };
  const releaseStick = () => {
    stickId = null;
    touch.left = touch.right = touch.up = touch.down = false;
    stickKnob.style.transform = '';
    stickBase.classList.remove('l-on', 'r-on', 'u-on', 'd-on');
    placeStick(null, null);
  };
  controls.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') usingKeys = false; }, true);
  padLeft.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    e.preventDefault();
    stickId = e.pointerId;
    padLeft.setPointerCapture(e.pointerId);
    const z = padLeft.getBoundingClientRect();
    const m = STICK_R + 12;
    const x = Math.max(m, Math.min(z.width - m, e.clientX - z.left));
    const y = Math.max(m, Math.min(z.height - m, e.clientY - z.top));
    placeStick(x, y);
    stickCx = z.left + x;
    stickCy = z.top + y;
    updateStick(e);
  });
  padLeft.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) updateStick(e);
  });
  const stickEnd = (e: PointerEvent) => {
    if (e.pointerId === stickId) releaseStick();
  };
  padLeft.addEventListener('pointerup', stickEnd);
  padLeft.addEventListener('pointercancel', stickEnd);
  padLeft.addEventListener('lostpointercapture', stickEnd);

  // Buttons: each tracks its own finger, so jump and swap never fight over one.
  const holdButton = (el: HTMLElement, onDown: () => void, onUp: () => void) => {
    let id: number | null = null;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId;
      el.setPointerCapture(e.pointerId);
      el.classList.add('on');
      buzz(10);
      onDown();
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      el.classList.remove('on');
      onUp();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  };
  holdButton(jumpBtn, () => { touch.jump = true; jumpQueued = true; }, () => { touch.jump = false; });
  if (swapBtn) holdButton(swapBtn, swap, () => {});
  for (const el of [padLeft, jumpBtn, swapBtn]) el?.addEventListener('contextmenu', (e) => e.preventDefault());
  // iOS Safari zooms on a quick second tap wherever pinch zoom is allowed, and touch-action alone
  // does not stop it on the button labels or the gaps between buttons. Cancelling touchend does.
  // The pads and the stick run on pointer events, so they lose nothing; HUD chips and cards keep their clicks.
  root.addEventListener('touchend', (e) => {
    const t = e.target as Element | null;
    if (e.cancelable && (t === canvas || t?.closest('.farm-controls'))) e.preventDefault();
  }, { passive: false });

  // Gamepad (standard mapping): left stick or d-pad to move, A to jump, X, Y or a bumper to swap, Start to pause.
  const pad = { jump: false, start: false, swap: false };
  const readGamepad = () => {
    const out = { left: false, right: false, up: false, down: false, jump: false };
    const gp = navigator.getGamepads ? Array.from(navigator.getGamepads()).find((g) => g && g.connected) : null;
    if (!gp) return out;
    const btn = (i: number) => !!gp.buttons[i]?.pressed;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    out.left = ax < -0.35 || btn(14);
    out.right = ax > 0.35 || btn(15);
    out.up = ay < -0.55 || btn(12);
    out.down = ay > 0.55 || btn(13);
    out.jump = btn(0);
    const start = btn(9);
    const swapped = btn(2) || btn(3) || btn(4) || btn(5);
    // With a card up, A or Start presses its main button.
    if (paused && ((out.jump && !pad.jump) || (start && !pad.start))) overlay.querySelector<HTMLElement>('.btn.primary')?.click();
    else if (!paused) {
      if (out.jump && !pad.jump) jumpQueued = true;
      if (swapped && !pad.swap) swap();
      if (start && !pad.start) openPause();
    }
    pad.jump = out.jump;
    pad.start = start;
    pad.swap = swapped;
    return out;
  };

  const releaseAll = () => {
    keys.clear();
    releaseStick();
    touch.jump = false;
    jumpQueued = false;
    jumpBtn.classList.remove('on');
  };
  const onBlur = () => releaseAll();
  // Backgrounding the app (home button, notification, lock) pauses rather than leaving the chicken running.
  const onVisibility = () => {
    if (document.hidden) {
      releaseAll();
      if (!paused && !cleared) openPause();
    }
  };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);

  const readInput = (): Input => {
    const gp = readGamepad();
    const input: Input = {
      left: keys.has('left') || touch.left || gp.left,
      right: keys.has('right') || touch.right || gp.right,
      up: keys.has('up') || touch.up || gp.up,
      down: keys.has('down') || touch.down || gp.down,
      jump: keys.has('jump') || touch.jump || gp.jump,
      jumpPressed: jumpQueued,
    };
    jumpQueued = false;
    return input;
  };

  // ---- presentation state -----------------------------------------------------
  let landAt = -1;
  let jumpAt = -1;
  let cam!: Camera;
  let paused = false;
  let cleared = false;
  let closed = false;
  let shownHint = '';
  let acc = 0;
  let last = performance.now();
  let raf = 0;

  /** The stage gets every bit of screen that the words above and the thumbs below do not. */
  const resize = () => {
    const [w, hgt] = [root.clientWidth, root.clientHeight];
    renderer.resize(w, hgt);
    const top = hud.offsetHeight + 4;
    const upright = hgt > w;
    const side = !upright && coarse ? 100 : 0;
    cam = fitStage(w, hgt, { x: side, y: top, w: w - side * 2, h: hgt - top - (upright ? controls.offsetHeight : 0) });
  };
  window.addEventListener('resize', resize);
  resize();
  who.textContent = steering().name;

  function swap() {
    if (!two || paused || cleared || !world.swap()) return;
    releaseAll();
    sfx.tap();
    handedOver();
  }
  function handedOver() {
    who.textContent = steering().name;
    renderer.say(world.bird.x, world.bird.y - world.bird.h - 34, steering().name);
  }

  const flashScreen = () => {
    flash.className = 'farm-flash red';
    void flash.offsetWidth;
    flash.classList.add('go');
  };

  // ---- events -----------------------------------------------------------------
  const handle = (events: WorldEvent[]) => {
    const c = world.bird;
    for (const ev of events) {
      switch (ev.type) {
        case 'sfx':
          sfx.farm(ev.name);
          if (ev.name === 'land') {
            landAt = world.time;
            renderer.burst(c.x, c.y, 'dust', 5);
          }
          if (ev.name === 'jump') jumpAt = world.time;
          if (ev.name === 'splash') renderer.burst(c.x, c.y - 4, 'splash', 14);
          if (ev.name === 'moo') renderer.say(world.all('load')[0]!.x + 118, world.all('load')[0]!.y - 22, 'moo');
          if (ev.name === 'boing') renderer.burst(world.all('seesaw')[0]!.x - 60, world.all('seesaw')[0]!.y - 4, 'dust', 14);
          break;
        case 'burst':
          renderer.burst(ev.x, ev.y, ev.what, ev.what === 'dirt' ? 12 : 16);
          break;
        case 'swapped':
          handedOver();
          break;
        case 'oops':
          if (ev.how !== 'splash') {
            flashScreen();
            sfx.farm('caught');
          }
          renderer.burst(c.x, c.y - c.h / 2, 'feathers', 12);
          break;
        case 'solved':
          done(ev.method);
          break;
      }
    }
  };

  const done = (method: string) => {
    cleared = true;
    const took = obstacle.ways.find((w) => w.method === method) ?? way;
    onClear(took);
    say.hidden = hint.hidden = true;
    jumpBtn.classList.remove('coach-target');
    const corn = world.all('cob')[0]!;
    renderer.burst(corn.x, corn.y - 24, 'corn', 34);
    // A beat to enjoy it. The mill is the last thing that happens, so its wheel gets a good look.
    window.setTimeout(() => {
      if (closed) return;
      sfx.rare();
      setOverlay(
        h(
          'div',
          { class: 'farm-card', role: 'dialog', 'aria-label': `${obstacle.name} cleared` },
          h('div', { class: 'cobs', role: 'img', 'aria-label': `${stop} of ${OBSTACLES.length} ears of corn` }, OBSTACLES.map((_, i) => h('span', { class: `cob ${i < stop ? 'got' : ''} ${i === stop - 1 ? 'new' : ''}`, html: cobArt }))),
          h('h2', null, obstacle.name),
          h('div', { class: 'farm-card-art' }, crew.map((b) => birdArt(b))),
          h('p', null, `${crew.map((b) => b.name).join(' and ')} ${took.did}.`),
          h('button', { class: 'btn primary big', type: 'button', onclick: close }, 'Carry on'),
        ),
      );
    }, obstacle.id === 'mill' ? 3400 : 1500);
  };

  // ---- loop ----------------------------------------------------------------------
  const frameFor = (c: Body, t: number): FrameName => {
    switch (c.anim) {
      case 'run': return Math.floor(c.odometer / 14) % 2 ? 'walk2' : 'walk1';
      case 'jump': return t - jumpAt < 0.16 ? 'flap' : 'jump';
      case 'fall': return Math.floor(t * 12) % 2 ? 'flap' : 'jump';
      case 'swim': return 'swim';
      case 'climb': return Math.floor(c.y / 12) % 2 ? 'climb2' : 'climb1';
      case 'dig': return Math.floor(t * 14) % 2 ? 'peck' : 'walk1';
      case 'cheer': return Math.floor(c.animT * 2.4) % 2 ? 'crow' : 'flap';
      case 'caught': case 'splash': case 'bowled': return Math.floor(t * 14) % 2 ? 'flap' : 'jump';
      default: return 'stand';
    }
  };
  const present = (i: number, d: BirdLook, active: boolean) => {
    const c = world.members[i]!.body;
    const t = world.time;
    d.frame = frameFor(c, t);
    d.lift = c.anim === 'cheer' ? Math.abs(Math.sin(c.animT * 7.5)) * 12 : c.anim === 'caught' ? 16 + Math.sin(t * 20) * 3 : 0;
    d.rot = 0;
    if (c.flung) d.rot = c.vy < 0 ? -0.5 : 0.35;
    else if (c.anim === 'jump') d.rot = -0.18;
    else if (c.anim === 'fall') d.rot = 0.14;
    else if (c.anim === 'caught') d.rot = Math.sin(t * 40) * 0.3;
    else if (c.anim === 'splash') d.rot = Math.sin(t * 25) * 0.25;
    else if (c.anim === 'bowled') d.rot = -c.animT * 13;
    else if (c.pushing) d.rot = 0.16 + Math.sin(c.odometer / 6) * 0.04;
    else if (c.anim === 'run') d.rot = Math.sin(c.odometer / 7) * 0.05 + (Math.abs(c.vx) > 200 ? 0.14 : 0);
    else if (c.anim === 'swim') d.rot = Math.sin(t * 5 + i) * 0.06;
    d.squashX = d.squashY = 1;
    if (c.anim === 'stand') {
      // Waiting chickens breathe slower, out of step with each other.
      const breath = Math.sin(t * (active ? 3 : 1.6) + i * 1.7);
      d.squashY = 1 + breath * 0.015;
      d.squashX = 1 - breath * 0.01;
    }
    if (active && landAt >= 0 && t - landAt < 0.16) {
      const k = 1 - (t - landAt) / 0.16;
      d.squashX = 1 + 0.2 * k;
      d.squashY = 1 - 0.22 * k;
    } else if (active && jumpAt >= 0 && t - jumpAt < 0.14) {
      const k = 1 - (t - jumpAt) / 0.14;
      d.squashX = 1 - 0.12 * k;
      d.squashY = 1 + 0.16 * k;
    }
  };

  const spawnX = world.bird.x;
  const updateCoach = () => {
    const walked = world.bird.x - spawnX;
    if (walked >= COACH_WALK_PX) walkedOnce = true;
    const step = coachStep(walkedOnce);
    const key = `${step}:${usingKeys}`;
    if (key === coachShown) return;
    coachShown = key;
    sayNo.hidden = false;
    sayNo.textContent = `${coachNumber(step)} of ${COACH_STEPS}`;
    sayText.textContent = coachText(step, usingKeys);
    say.classList.remove('pop');
    void say.offsetWidth;
    say.classList.add('pop');
    stickBase.classList.toggle('coach-target', step === 'walk');
    jumpBtn.classList.toggle('coach-target', step === 'jump');
  };

  const frame = (now: number) => {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (paused) readGamepad();
    else {
      acc += dt;
      for (let steps = 0; acc >= STEP && steps < 6; steps++) {
        handle(world.step(readInput(), STEP));
        acc -= STEP;
      }
      if (coaching && !cleared) updateCoach();
      const can = world.stickHints();
      stickUp.classList.toggle('avail', can.up);
      stickDown.classList.toggle('avail', can.down);
      const text = can.up && !world.bird.climbing ? 'up to climb' : can.down ? 'down to dig' : '';
      if (text !== shownHint) {
        shownHint = text;
        hint.hidden = !text;
        hint.textContent = text;
      }
      if (text) hint.style.transform = `translate(${(world.bird.x - cam.x) * cam.scale}px, ${(world.bird.y - world.bird.h * 1.4 - 10 - cam.y) * cam.scale}px) translate(-50%, -100%)`;
    }
    world.members.forEach((_, i) => present(i, looks[i]!, i === world.active));
    renderer.draw(world, cam, looks, paused ? 0 : dt);
  };
  raf = requestAnimationFrame(frame);

  // ---- cards -------------------------------------------------------------------
  function setOverlay(card: HTMLElement | null) {
    overlay.replaceChildren(...(card ? [card] : []));
    overlay.classList.toggle('show', !!card);
    paused = !!card;
    releaseAll();
    for (const el of root.querySelectorAll('.farm-hud, .farm-controls')) el.toggleAttribute('inert', paused);
    // After a win the next jump press may already be on its way: give it a moment to miss the button.
    if (card) window.setTimeout(() => card.querySelector<HTMLElement>('.btn.primary')?.focus({ preventScroll: true }), cleared ? 700 : 0);
    else last = performance.now();
  }

  function openPause() {
    if (paused || cleared) return;
    setOverlay(
      h(
        'div',
        { class: 'farm-card', role: 'dialog', 'aria-label': 'Paused' },
        h('p', { class: 'label' }, 'paused'),
        h('h2', null, obstacle.name),
        h('p', null, way.how),
        h('button', { class: 'btn primary big', type: 'button', onclick: () => setOverlay(null) }, 'Keep going'),
        h('button', { class: 'btn', type: 'button', onclick: close }, 'Back to the pen'),
        h('p', { class: 'small muted' }, controlsHelp(two)),
      ),
    );
  }

  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', resize);
    root.remove();
    document.body.classList.remove('farm-open');
    if (dbg) delete dbg.farm;
    onClose();
  }
}

export function controlsHelp(two: boolean): string {
  if (matchMedia('(pointer: coarse)').matches) return `Thumb on the left to walk. Push up to climb ivy, down to dig soft soil. JUMP on the right.${two ? ' SWAP changes bird.' : ''}`;
  return `Walk with the arrows or A and D. Up climbs ivy, down digs soft soil. Space jumps${two ? ', Q swaps birds' : ''}, Esc pauses.`;
}
