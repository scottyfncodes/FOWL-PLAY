import { sfx } from '../audio/sfx';
import { abilitiesOf, phenotypeOf, type Bird } from '../game/birds';
import { TALENT_NAME, hasTalent } from '../game/genes';
import { openedBefore, type Obstacle, type Way } from '../game/obstacles';
import { birdArt, PAUSE_ICON } from '../ui/art';
import { h } from '../ui/dom';
import { COACH_STEPS, COACH_WALK_PX, coachNumber, coachStep, coachText } from './coach';
import { FARM_LEVEL, MISSION_X } from './level';
import { FarmRenderer, computeCamera, type Camera, type ChickenDrawState, type FlockDraw } from './render';
import { POSTS } from './signs';
import { World } from './sim';
import { spritesFor, type FrameName } from './sprites';
import type { Input, LevelDef, WorldEvent } from './types';
import { WOODS_LEVEL, WOODS_X } from './woods';

const STEP = 1 / 60;
const X_OF: Record<string, number> = { ...MISSION_X, ...WOODS_X };

export interface Outing {
  obstacle: Obstacle;
  /** The birds going, in the order the way lists their parts. */
  crew: Bird[];
  way: Way;
  /** Where it stands on the course, for the card: "3 of 12". */
  stop: string;
  /** Teach the three controls as they are needed. */
  coach: boolean;
  /** The obstacle has been solved. Called the moment it happens, before the card, so a refresh loses nothing. */
  onClear: (way: Way) => void;
  /** Back to the pen, whether or not it was cleared. */
  onClose: () => void;
}

/** The nest nearest the obstacle, so an outing starts at the problem. Undefined means the coop door. */
function nestBefore(level: LevelDef, x: number): { x: number; y: number } | undefined {
  let best: { x: number; y: number } | undefined;
  for (const e of level.entities) if (e.kind === 'checkpoint' && e.x < x - 80 && (!best || e.x > best.x)) best = { x: e.x, y: e.y };
  return best;
}

/**
 * The outing: a full-screen canvas, a stick, two buttons, and one line saying
 * what to do. With two birds a third button hands over control; the other bird
 * stays where it was left, still holding its plate down.
 */
export function openOuting({ obstacle, crew, way, stop, coach: coaching, onClear, onClose }: Outing) {
  const level = obstacle.area === 'woods' ? WOODS_LEVEL : FARM_LEVEL;
  const world = new World(level, {
    flock: crew.map((b) => ({ abilities: abilitiesOf(b.genes) })),
    flags: openedBefore(obstacle),
    spawn: nestBefore(level, X_OF[obstacle.id] ?? 0),
  });
  const flockDraw: FlockDraw[] = crew.map((b) => ({ sprites: spritesFor(b.id, b.seed, phenotypeOf(b)), state: { frame: 'stand', rot: 0, squashX: 1, squashY: 1, alpha: 1 } }));
  const two = crew.length > 1;
  const steering = () => crew[world.active]!;

  // ---- DOM ------------------------------------------------------------------
  const canvas = h('canvas', { class: 'farm-canvas' });
  const renderer = new FarmRenderer(canvas);
  const pauseBtn = h('button', { class: 'farm-chip icon', type: 'button', 'aria-label': 'Pause', onclick: () => openPause(), html: PAUSE_ICON });
  const who = h('div', { class: 'farm-chip who', hidden: !two });
  const hint = h('div', { class: 'action-hint', hidden: true });
  const flash = h('div', { class: 'farm-flash' });
  const sayNo = h('span', { class: 'label', hidden: true });
  const sayText = h('span', null, way.how);
  const say = h('div', { class: 'coach', role: 'status', 'aria-live': 'polite' }, sayNo, sayText);
  let usingKeys = !window.matchMedia('(pointer: coarse)').matches;
  let walkedOnce = false;
  let coachShown = '';

  const stickKnob = h('div', { class: 'stick-knob' });
  const stickUp = h('div', { class: 'stick-dir u' }, h('b', null, '▲'), h('i', null, 'climb'));
  const stickDown = h('div', { class: 'stick-dir d' }, h('i', null, 'hide'), h('b', null, '▼'));
  const stickBase = h('div', { class: 'stick-base' }, h('div', { class: 'stick-dir l' }, h('b', null, '◀')), h('div', { class: 'stick-dir r' }, h('b', null, '▶')), stickUp, stickDown, stickKnob);
  const padLeft = h('div', { class: 'stick-zone' }, stickBase);
  const jumpBtn = h('div', { class: 'pad-btn jump' }, h('span', null, 'JUMP'));
  const peckBtn = h('div', { class: 'pad-btn peck' }, h('span', null, 'PECK'));
  const swapBtn = two ? h('button', { class: 'pad-btn swap', type: 'button', 'aria-label': 'Swap chicken' }, h('span', null, 'SWAP')) : null;
  const controls = h('div', { class: 'farm-controls' }, padLeft, h('div', { class: 'pad-right' }, h('div', { class: 'pad-col' }, swapBtn, peckBtn), jumpBtn));
  const overlay = h('div', { class: 'farm-overlay' });
  const root = h(
    'div',
    { class: `farm-root ${two ? 'is-pair' : ''}`, role: 'application', 'aria-label': obstacle.name },
    canvas,
    flash,
    h('div', { class: 'farm-hud' }, h('div', { class: 'farm-hud-row' }, h('div', { class: 'farm-chip mission' }, obstacle.name), h('div', { class: 'grow' }), who, pauseBtn), say),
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
  // Presses (jump, peck) are queued so a tap shorter than a frame is never lost.
  const keys = new Set<string>();
  let jumpQueued = false;
  let actionQueued = false;
  const touch = { left: false, right: false, up: false, down: false, jump: false };
  const buzz = (ms: number) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* not supported */
    }
  };

  const KEYMAP: Record<string, string> = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'jump', z: 'jump', k: 'jump', e: 'action', x: 'action', j: 'action', enter: 'action', escape: 'pause', p: 'pause', q: 'swap', tab: 'swap' };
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
    // Enter on the pause button is a click, not a peck.
    if (e.key === 'Enter' && document.activeElement === pauseBtn) return;
    if (m === 'swap' && e.key === 'Tab' && !two) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!down) return void keys.delete(m);
    if (m === 'pause') return openPause();
    if (m === 'swap') return swap();
    if (m === 'jump' && !keys.has('jump')) jumpQueued = true;
    if (m === 'action' && !keys.has('action')) actionQueued = true;
    keys.add(m);
  };
  const keyDown = (e: KeyboardEvent) => onKey(e, true);
  const keyUp = (e: KeyboardEvent) => onKey(e, false);

  // Touch stick. It floats: put a thumb down anywhere in the left zone and the stick
  // centres under it, so there is no aiming at a small target. Push sideways to walk,
  // up to climb, down to hide. Diagonals work (walk while climbing).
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

  // Buttons: each tracks its own finger, so holding jump while tapping peck works.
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
  holdButton(peckBtn, () => { actionQueued = true; }, () => {});
  if (swapBtn) holdButton(swapBtn, swap, () => {});
  for (const el of [padLeft, jumpBtn, peckBtn, swapBtn]) el?.addEventListener('contextmenu', (e) => e.preventDefault());
  // iOS Safari zooms on a quick second tap wherever pinch zoom is allowed, and touch-action alone
  // does not stop it on the button labels or the gaps between buttons. Cancelling touchend does.
  // The pads and the stick run on pointer events, so they lose nothing; HUD chips and cards keep their clicks.
  root.addEventListener('touchend', (e) => {
    const t = e.target as Element | null;
    if (e.cancelable && (t === canvas || t?.closest('.farm-controls'))) e.preventDefault();
  }, { passive: false });

  // Gamepad (standard mapping): left stick or d-pad to move, A to jump, X or B to peck, Y or a bumper to swap, Start to pause.
  const pad = { jump: false, action: false, start: false, swap: false };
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
    const action = btn(1) || btn(2);
    const start = btn(9);
    const swapped = btn(3) || btn(4) || btn(5);
    // With a card up, A or Start presses its main button.
    if (paused && ((out.jump && !pad.jump) || (start && !pad.start))) overlay.querySelector<HTMLElement>('.btn.primary')?.click();
    else if (!paused) {
      if (out.jump && !pad.jump) jumpQueued = true;
      if (action && !pad.action) actionQueued = true;
      if (swapped && !pad.swap) swap();
      if (start && !pad.start) openPause();
    }
    pad.jump = out.jump;
    pad.action = action;
    pad.start = start;
    pad.swap = swapped;
    return out;
  };

  const releaseAll = () => {
    keys.clear();
    releaseStick();
    touch.jump = false;
    jumpQueued = actionQueued = false;
    jumpBtn.classList.remove('on');
    peckBtn.classList.remove('on');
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
      action: actionQueued,
    };
    jumpQueued = false;
    actionQueued = false;
    return input;
  };

  // ---- presentation state -----------------------------------------------------
  let flapUntil = 0;
  let landAt = -1;
  let jumpAt = -1;
  let cam: Camera | null = null;
  let paused = false;
  let cleared = false;
  let closed = false;
  let lastHint: string | null = null;
  let acc = 0;
  let last = performance.now();
  let raf = 0;

  const resize = () => {
    renderer.resize(root.clientWidth, root.clientHeight);
    cam = null;
  };
  window.addEventListener('resize', resize);
  resize();

  /** The signs beside the ways these birds can take, lit for the one being steered, and a marker over what has to be worked. */
  const writeSigns = () => {
    const post = POSTS[obstacle.id];
    renderer.notices = {
      goals: cleared ? [] : post?.goals ?? [],
      tags: (post?.signs ?? []).flatMap((sign) => {
        const w = obstacle.ways.find((x) => x.method === sign.method)!;
        if (!crew.every((b, i) => w.team[i]?.every((t) => hasTalent(b.genes, t)))) return [];
        const part = w.team[sign.role ?? 0]!;
        return [{ x: sign.x, y: sign.y, text: part.map((t) => TALENT_NAME[t]).join(' + '), on: part.every((t) => hasTalent(steering().genes, t)) }];
      }),
    };
  };
  const nameSteered = () => {
    who.textContent = steering().name;
    writeSigns();
  };
  nameSteered();

  function swap() {
    if (!two || paused || cleared || !world.swap()) return;
    releaseAll();
    sfx.tap();
    const c = world.chicken;
    renderer.floatText(c.x, c.y - c.h - 26, steering().name);
    nameSteered();
  }

  const flashScreen = () => {
    flash.className = 'farm-flash red';
    void flash.offsetWidth;
    flash.classList.add('go');
  };

  // ---- events -----------------------------------------------------------------
  const handle = (events: WorldEvent[]) => {
    const c = world.chicken;
    for (const ev of events) {
      switch (ev.type) {
        case 'sfx':
          sfx.farm(ev.name);
          if (ev.name === 'land') {
            landAt = world.time;
            renderer.burst(c.x, c.y, 'dust', 5);
          }
          if (ev.name === 'jump') {
            jumpAt = world.time;
            flapUntil = world.time + 0.2;
          }
          if (ev.name === 'dig') renderer.burst(c.x, c.y, 'dirt', 14);
          if (ev.name === 'crow') renderer.burst(c.x + c.facing * 20, c.y - c.h, 'notes', 3);
          if (ev.name === 'unlock') renderer.burst(c.x, c.y - c.h / 2, 'sparkle', 6);
          if (ev.name === 'crack') renderer.burst(c.x + c.facing * 20, c.y - 10, 'dirt', 10);
          break;
        case 'caught':
          flashScreen();
          renderer.burst(c.x, c.y - c.h / 2, 'feathers', 12);
          sfx.farm('caught');
          break;
        case 'flounder':
          renderer.burst(c.x, c.y, 'splash', 14);
          break;
        case 'missionSolved':
          if (ev.mission === obstacle.id && !cleared) done(ev.method);
          break;
      }
    }
  };

  const done = (method: string) => {
    cleared = true;
    const took = obstacle.ways.find((w) => w.method === method) ?? way;
    onClear(took);
    writeSigns();
    say.hidden = true;
    renderer.burst(world.chicken.x, world.chicken.y - world.chicken.h, 'feathers', 10);
    // A beat to see it open. The mill is the last thing that happens, so its wheel gets a good look.
    window.setTimeout(() => {
      if (closed) return;
      sfx.rare();
      setOverlay(
        h(
          'div',
          { class: 'farm-card', role: 'dialog', 'aria-label': `${obstacle.name} cleared` },
          h('p', { class: 'label' }, `cleared, ${stop}`),
          h('h2', null, obstacle.name),
          h('div', { class: 'farm-card-art' }, crew.map((b) => birdArt(b))),
          h('p', null, `${crew.map((b) => b.name).join(' and ')} ${took.did}.`),
          h('button', { class: 'btn primary big', type: 'button', onclick: close }, 'Carry on'),
        ),
      );
    }, obstacle.id === 'mill' ? 2600 : 700);
  };

  // ---- loop ----------------------------------------------------------------------
  const present = (i: number, d: ChickenDrawState, active: boolean) => {
    const c = world.members[i]!.body;
    const t = world.time;
    let frameName: FrameName = 'stand';
    switch (c.anim) {
      case 'run': frameName = Math.floor(c.odometer / 14) % 2 === 0 ? 'walk1' : 'walk2'; break;
      case 'jump': frameName = active && t < flapUntil ? 'flap' : 'jump'; break;
      case 'fall': frameName = active && t < flapUntil ? 'flap' : 'jump'; break;
      case 'swim': frameName = 'swim'; break;
      case 'climb': frameName = Math.floor(c.y / 12) % 2 === 0 ? 'climb1' : 'climb2'; break;
      case 'peck': frameName = 'peck'; break;
      case 'crow': frameName = 'crow'; break;
      case 'dig': frameName = 'peck'; break;
      case 'hide': frameName = 'hide'; break;
      case 'caught': frameName = 'flap'; break;
      case 'flounder': frameName = 'flap'; break;
      default: frameName = 'stand';
    }
    d.frame = frameName;
    let rot = 0;
    if (c.anim === 'jump') rot = -0.18;
    else if (c.anim === 'fall') rot = 0.14;
    else if (c.anim === 'caught') rot = Math.sin(t * 40) * 0.3;
    else if (c.anim === 'flounder') rot = Math.sin(t * 25) * 0.25;
    else if (c.anim === 'run') rot = Math.sin(c.odometer / 7) * 0.05;
    else if (c.anim === 'swim') rot = Math.sin(t * 5 + i) * 0.06;
    d.rot = rot;
    let sx = 1;
    let sy = 1;
    if (c.anim === 'stand') {
      // Waiting chickens breathe slower, out of step with each other.
      const rate = active ? 3 : 1.6;
      sy = 1 + Math.sin(t * rate + i * 1.7) * 0.015;
      sx = 1 - Math.sin(t * rate + i * 1.7) * 0.01;
    }
    if (active && landAt >= 0 && t - landAt < 0.16) {
      const k = 1 - (t - landAt) / 0.16;
      sx = 1 + 0.2 * k;
      sy = 1 - 0.22 * k;
    } else if (active && jumpAt >= 0 && t - jumpAt < 0.14) {
      const k = 1 - (t - jumpAt) / 0.14;
      sx = 1 - 0.12 * k;
      sy = 1 + 0.16 * k;
    }
    if (c.anim === 'hide') {
      sy = 0.8;
      sx = 1.1;
    }
    d.squashX = sx;
    d.squashY = sy;
    d.alpha = c.hidden ? 0.55 : 1;
  };

  const spawnX = world.chicken.x;
  const updateCoach = (canPeck: boolean, onCrate: boolean) => {
    const walked = world.chicken.x - spawnX;
    if (walked >= COACH_WALK_PX) walkedOnce = true;
    const step = coachStep({ walked, canPeck, onCrate }, walkedOnce);
    const key = `${step}:${usingKeys}`;
    if (key === coachShown) return;
    coachShown = key;
    sayNo.hidden = false;
    sayNo.textContent = `${coachNumber(step)} of ${COACH_STEPS}`;
    sayText.textContent = coachText(step, usingKeys);
    say.classList.remove('pop');
    void say.offsetWidth;
    say.classList.add('pop');
    stickBase.classList.toggle('coach-target', step === 'walk' || step === 'turn');
    jumpBtn.classList.toggle('coach-target', step === 'jump');
    peckBtn.classList.toggle('coach-target', step === 'peck');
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
      const ah = cleared ? null : world.actionHint();
      if (ah !== lastHint) {
        lastHint = ah;
        hint.hidden = !ah;
        hint.textContent = ah ?? '';
        peckBtn.classList.toggle('lit', !!ah);
      }
      if (coaching && !cleared) updateCoach(!!ah, world.besideTarget('sack'));
      const sh = world.stickHints();
      stickUp.classList.toggle('avail', sh.up);
      stickDown.classList.toggle('avail', sh.down);
    }
    world.members.forEach((_, i) => present(i, flockDraw[i]!.state, i === world.active));
    cam = computeCamera(world, root.clientWidth, root.clientHeight, cam, dt, controls.offsetHeight);
    renderer.draw(world, cam, flockDraw, paused ? 0 : dt);
  };
  raf = requestAnimationFrame(frame);

  // ---- cards -------------------------------------------------------------------
  function setOverlay(card: HTMLElement | null) {
    overlay.replaceChildren(...(card ? [card] : []));
    overlay.classList.toggle('show', !!card);
    paused = !!card;
    releaseAll();
    for (const el of root.querySelectorAll('.farm-hud, .farm-controls')) el.toggleAttribute('inert', paused);
    if (card) card.querySelector<HTMLElement>('.btn.primary')?.focus({ preventScroll: true });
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
  if (matchMedia('(pointer: coarse)').matches) return `Thumb on the left to walk, push up to climb. JUMP and PECK on the right.${two ? ' SWAP changes bird.' : ''}`;
  return `Walk with the arrows or A and D, up to climb. Space jumps, E pecks${two ? ', Q swaps birds' : ''}, Esc pauses.`;
}
