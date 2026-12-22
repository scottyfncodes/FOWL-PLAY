import { h } from '../ui/dom';
import type { Ctx } from '../ui/ctx';
import { chickenById } from '../state/game';
import { abilitiesOfChicken, applyFarmEvent, currentMission, emptyOutingReport, finishOuting, lookOf, missionClues, startOuting, type OutingReport } from '../state/farm';
import { findJob, formatTime, recordJobRun, shareText, startDaily, type RunReport } from '../state/jobs';
import { viewOf, type Chicken } from '../chickens/chicken';
import { World } from './sim';
import { FARM_LEVEL, MISSION_X } from './level';
import { WOODS_LEVEL, WOODS_X } from './woods';
import { COACH_ORDER, COACH_WALK_PX, coachStep, coachText } from './coach';
import { FarmRenderer, computeCamera, type Camera, type ChickenDrawState, type FlockDraw } from './render';
import { spritesFor, type FrameName } from './sprites';
import type { Input, LevelDef, WorldEvent } from './types';
import { LORE, MISSION_BY_ID, MISSIONS, type MissionDef } from './missions';
import { starsFor, wayLabel, type JobDef } from './jobs';
import { chickenArt, clearToasts, toast } from '../ui/components';
import { sfx } from '../audio/sfx';
import { CLUE_TEXT } from './clues';
import { storyDone } from '../state/story';
import { openLastPage } from '../ui/lastPage';
import { PAUSE_ICON, markCorn } from '../ui/marks';
import type { DailyMark } from '../state/types';

const STEP = 1 / 60;

/** Where an outing goes and what it is for. */
export type OutingPlan =
  | { kind: 'explore'; area: 'farm' | 'woods'; replay?: string }
  | { kind: 'job'; jobId: string; daily: boolean };

const X_OF: Record<string, number> = { ...MISSION_X, ...WOODS_X };

/** Back to the last nest before a problem, so a replay starts close to it. */
function spawnBefore(level: LevelDef, x: number): { x: number; y: number } | undefined {
  let best: { x: number; y: number } | undefined;
  for (const e of level.entities) if (e.kind === 'checkpoint' && e.x < x - 80 && (!best || e.x > best.x)) best = { x: e.x, y: e.y };
  return best;
}

/**
 * The outing: full-screen canvas, touch controls, thought bubbles and the
 * mission cards. Up to three chickens can come; one is steered at a time and
 * the others stay exactly where they were left (still holding a plate down,
 * still hiding in a bush). Everything the simulation reports is written to
 * the save immediately, so a refresh mid-outing loses nothing important.
 *
 * A job is the same thing on a generated course, with a stopwatch and a
 * results card instead of mission cards.
 */
export function openOuting(ctx: Ctx, chickenIds: string[], plan: OutingPlan) {
  const party = chickenIds.map((id) => chickenById(ctx.state, id)).filter((c): c is Chicken => !!c && c.status === 'coop');
  if (party.length === 0) return;
  const isJob = plan.kind === 'job';
  const job: JobDef | null = isJob ? findJob(ctx.state, plan.jobId) : null;
  if (isJob && !job) {
    toast('That job has gone. The board changes at midnight.');
    return;
  }
  const team = isJob ? party.slice(0, 1) : party.slice(0, 3);
  if (!ctx.store.commit((s) => startOuting(s, team.map((c) => c.id)))) return;
  // The Daily's one scored attempt starts now: walking away still counts.
  const scored = isJob && plan.daily ? ctx.store.commit((s) => startDaily(s, job!, team[0]!)) : false;
  clearToasts();
  const s0 = ctx.state;
  const replay = plan.kind === 'explore' && plan.replay ? MISSION_BY_ID[plan.replay] ?? null : null;
  const level: LevelDef = job ? job.level : plan.kind === 'explore' && plan.area === 'woods' ? WOODS_LEVEL : FARM_LEVEL;
  // Replaying a solved problem to find another way: put its own doors back and start near it.
  const resets = new Set(replay?.resets ?? []);
  const world = new World(level, {
    abilities: abilitiesOfChicken(team[0]!),
    look: lookOf(team[0]!),
    flock: team.map((c) => ({ id: c.id, abilities: abilitiesOfChicken(c), look: lookOf(c) })),
    flags: job ? [] : s0.farm.flags.filter((f) => !resets.has(f)),
    solved: job ? [] : MISSIONS.filter((m) => s0.farm.missions[m.id]?.solvedAt && m.id !== replay?.id).map((m) => m.id),
    cornTaken: job ? [] : s0.farm.cornTaken,
    eggsTaken: job ? [] : s0.farm.eggsTaken,
    lore: Object.keys(s0.farm.lore),
    spawn: replay ? spawnBefore(level, X_OF[replay.id] ?? 0) : undefined,
  });
  const flockDraw: FlockDraw[] = team.map((c) => ({ sprites: spritesFor(viewOf(c)), state: { frame: 'stand', rot: 0, squashX: 1, squashY: 1, alpha: 1 } }));
  const report: OutingReport = emptyOutingReport();
  const activeChicken = () => team[world.active] ?? team[0]!;

  // ---- DOM ------------------------------------------------------------------
  const canvas = h('canvas', { class: 'farm-canvas' });
  const renderer = new FarmRenderer(canvas);
  const missionChip = h('button', { class: 'farm-chip mission', type: 'button', onclick: () => openBoard() }, '');
  const cornCount = h('span', null, String(ctx.state.corn));
  const cornChip = h('div', { class: 'farm-chip corn', title: 'Corn' }, markCorn(), cornCount);
  const pauseBtn = h('button', { class: 'farm-chip icon', type: 'button', 'aria-label': 'Pause', onclick: () => openPause(), html: PAUSE_ICON });
  const nameChip = h('button', { class: 'farm-chip name', type: 'button', onclick: () => swapTo(), disabled: team.length < 2 }, '');
  const clock = h('div', { class: 'farm-chip clock', 'aria-live': 'off' }, '0:00.0');
  const bubble = h('div', { class: 'thought', hidden: true });
  const hint = h('div', { class: 'action-hint', hidden: true });
  const banner = h('div', { class: 'farm-banner', hidden: true });
  const flash = h('div', { class: 'farm-flash' });
  // The first outing coaches walk, jump, peck until breakfast is served.
  let coaching = plan.kind === 'explore' && plan.area === 'farm' && !replay && !ctx.state.farm.missions.breakfast?.solvedAt;
  const coachNo = h('span', { class: 'label' }, '');
  const coachSay = h('span', null, '');
  const coach = h('div', { class: 'coach', role: 'status', 'aria-live': 'polite', hidden: true }, coachNo, coachSay);
  let usingKeys = !window.matchMedia('(pointer: coarse)').matches;
  let walkedOnce = false;
  let coachShown = '';

  const stickKnob = h('div', { class: 'stick-knob' });
  const stickUp = h('div', { class: 'stick-dir u' }, h('b', null, '▲'), h('i', null, 'climb'));
  const stickDown = h('div', { class: 'stick-dir d' }, h('i', null, 'hide'), h('b', null, '▼'));
  const stickBase = h('div', { class: 'stick-base' }, h('div', { class: 'stick-dir l' }, h('b', null, '◀')), h('div', { class: 'stick-dir r' }, h('b', null, '▶')), stickUp, stickDown, stickKnob);
  const padLeft = h('div', { class: 'pad-left stick-zone' }, stickBase);
  const jumpBtn = h('div', { class: 'pad-btn jump' }, h('span', null, 'JUMP'));
  const peckBtn = h('div', { class: 'pad-btn peck' }, h('span', null, 'PECK'));
  const swapBtn = team.length > 1 ? h('button', { class: 'pad-btn swap', type: 'button', 'aria-label': 'Swap chicken' }, h('span', null, 'SWAP')) : null;
  const controls = h('div', { class: 'farm-controls' }, padLeft, h('div', { class: 'pad-right' }, h('div', { class: 'pad-col' }, swapBtn, peckBtn), jumpBtn));
  const overlay = h('div', { class: 'farm-overlay' });
  const hudRow = isJob
    ? h('div', { class: 'farm-hud-row' }, missionChip, h('div', { class: 'grow' }), clock, cornChip, pauseBtn)
    : h('div', { class: 'farm-hud-row' }, missionChip, h('div', { class: 'grow' }), nameChip, cornChip, pauseBtn);
  const root = h(
    'div',
    { class: `farm-root ${isJob ? 'is-job' : ''} ${team.length > 1 ? 'is-party' : ''}`, role: 'application', 'aria-label': job ? job.name : plan.kind === 'explore' && plan.area === 'woods' ? 'The Woods' : 'The farm' },
    canvas,
    flash,
    h('div', { class: 'farm-hud' }, hudRow, banner, coach),
    bubble,
    hint,
    controls,
    overlay,
  );
  document.body.appendChild(root);
  document.body.classList.add('farm-open');
  // Debug / e2e hook: the live world.
  const dbg = (window as unknown as { __fowl?: Record<string, unknown> }).__fowl;
  if (dbg) dbg.farm = { world, get chicken() { return world.chicken; }, get cam() { return cam; } };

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

  const KEYMAP: Record<string, string> = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', ' ': 'jump', z: 'jump', k: 'jump', e: 'action', x: 'action', j: 'action', enter: 'action', escape: 'pause', p: 'pause', q: 'swap', tab: 'swap', '1': 'p1', '2': 'p2', '3': 'p3' };
  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const m = KEYMAP[e.key.toLowerCase()];
    if (!m) return;
    usingKeys = true;
    // Let Tab move focus around a card; it only swaps chickens while playing.
    if (m === 'swap' && e.key === 'Tab' && paused) return;
    e.preventDefault();
    if (e.repeat) return;
    if (down) {
      if (m === 'pause') {
        if (paused) {
          // Escape / P closes the pause card, but not a card that needs a choice.
          if (overlay.querySelector('.farm-card:not(.complete)')) setOverlay(null);
        } else openPause();
        return;
      }
      if (paused) return;
      if (m === 'swap') return void swapTo();
      if (m === 'p1' || m === 'p2' || m === 'p3') return void swapTo(Number(m[1]) - 1);
      if (m === 'jump' && !keys.has('jump')) jumpQueued = true;
      if (m === 'action' && !keys.has('action')) actionQueued = true;
      keys.add(m);
    } else keys.delete(m);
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
  if (swapBtn) holdButton(swapBtn, () => swapTo(), () => {});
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
    const swap = btn(3) || btn(4) || btn(5);
    if (out.jump && !pad.jump) jumpQueued = true;
    if (action && !pad.action) actionQueued = true;
    if (swap && !pad.swap && !paused) swapTo();
    if (start && !pad.start) {
      if (paused) {
        if (overlay.querySelector('.farm-card:not(.complete)')) setOverlay(null);
      } else openPause();
    }
    pad.jump = out.jump;
    pad.action = action;
    pad.start = start;
    pad.swap = swap;
    return out;
  };

  const releaseAll = () => {
    keys.clear();
    releaseStick();
    touch.jump = false;
    jumpBtn.classList.remove('on');
    peckBtn.classList.remove('on');
  };
  const onBlur = () => releaseAll();
  // Backgrounding the app (home button, notification, lock) pauses rather than leaving the chicken running.
  const onVisibility = () => {
    if (document.hidden) {
      releaseAll();
      if (!paused) openPause();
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

  // ---- swapping ---------------------------------------------------------------
  const updateNameChip = () => {
    const c = activeChicken();
    if (team.length < 2) {
      nameChip.textContent = c.name;
      return;
    }
    const next = team[(world.active + 1) % team.length]!;
    nameChip.replaceChildren(h('span', { class: 'who' }, c.name), h('span', { class: 'next' }, `${world.active + 1}/${team.length}`));
    nameChip.title = `Swap to ${next.name} (Q)`;
    nameChip.setAttribute('aria-label', `Steering ${c.name}. Swap to ${next.name}`);
    if (swapBtn) swapBtn.setAttribute('aria-label', `Swap to ${next.name}`);
  };
  function swapTo(to?: number) {
    if (team.length < 2 || paused) return;
    if (!world.swap(to)) {
      if (to === undefined || to !== world.active) showThought('Busy. Give it a moment.');
      return;
    }
    releaseAll();
    sfx.tap();
    cam = cam ? { ...cam } : null;
    const c = world.chicken;
    renderer.floatText(c.x, c.y - c.h - 26, activeChicken().name);
    updateNameChip();
  }
  updateNameChip();

  // ---- presentation state -----------------------------------------------------
  let flapUntil = 0;
  let landAt = -1;
  let jumpAt = -1;
  let cam: Camera | null = null;
  let paused = false;
  let closed = false;
  let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
  let bannerTimer: ReturnType<typeof setTimeout> | null = null;
  let lastHint: string | null = null;
  let acc = 0;
  let last = performance.now();
  let raf = 0;

  const resize = () => {
    const w = root.clientWidth;
    const hgt = root.clientHeight;
    renderer.resize(w, hgt);
    cam = null;
  };
  window.addEventListener('resize', resize);
  resize();

  const showThought = (text: string, long = false) => {
    bubble.textContent = text;
    bubble.hidden = false;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, long ? 6500 : 3800);
  };
  const showBanner = (kicker: string, title: string, body: string, ms = 5200) => {
    banner.replaceChildren(h('div', { class: 'k' }, kicker), h('div', { class: 't' }, title), ...(body ? [h('div', { class: 'd' }, body)] : []));
    banner.hidden = false;
    banner.classList.remove('pop');
    void banner.offsetWidth;
    banner.classList.add('pop');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.hidden = true; }, ms);
  };
  const flashScreen = (cls: string) => {
    flash.className = `farm-flash ${cls}`;
    void flash.offsetWidth;
    flash.classList.add('go');
    setTimeout(() => flash.classList.remove('go'), 500);
  };
  const updateMissionChip = () => {
    if (job) {
      missionChip.textContent = job.name;
      return;
    }
    if (replay) {
      missionChip.textContent = `${replay.name}: another way`;
      return;
    }
    const m = currentMission(ctx.state);
    const known = m && ctx.state.farm.missions[m.id];
    missionChip.textContent = !m ? 'All problems solved' : known ? m.name : 'Explore →';
  };
  updateMissionChip();

  // ---- jobs: the stopwatch, corn and a mark for each obstacle ----------------
  let jobTime = 0;
  let jobCorn = 0;
  let jobDone = false;
  const obstacleMarks: DailyMark[] = job ? job.obstacles.map(() => 'miss') : [];
  let mishapsAt = 0;
  const trackObstacles = () => {
    if (!job) return;
    const x = world.chicken.x;
    job.obstacles.forEach((o, i) => {
      if (obstacleMarks[i] !== 'miss' || x < o.x1) return;
      obstacleMarks[i] = world.mishaps > mishapsAt ? 'slow' : 'clean';
      mishapsAt = world.mishaps;
    });
  };
  const renderClock = () => {
    clock.textContent = formatTime(jobTime);
    clock.classList.toggle('over', !!job && jobTime > job.par);
  };

  // ---- events -----------------------------------------------------------------
  const handle = (events: WorldEvent[]) => {
    if (events.length === 0) return;
    const c = world.chicken;
    let commitNeeded = false;
    const stateEvents: WorldEvent[] = [];
    for (const ev of events) {
      switch (ev.type) {
        case 'sfx':
          sfx.farm(ev.name);
          if (ev.name === 'land') {
            landAt = world.time;
            renderer.burst(c.x, c.y, 'dust', 5);
          }
          if (ev.name === 'jump') jumpAt = world.time;
          if (ev.name === 'flap') {
            flapUntil = world.time + 0.25;
            renderer.burst(c.x, c.y - c.h * 0.5, 'feathers', 3);
          }
          if (ev.name === 'dig') renderer.burst(c.x, c.y, 'dirt', 14);
          if (ev.name === 'crow') renderer.burst(c.x + c.facing * 20, c.y - c.h, 'notes', 3);
          if (ev.name === 'unlock') renderer.burst(c.x, c.y - c.h / 2, 'sparkle', 6);
          if (ev.name === 'crack') renderer.burst(c.x + c.facing * 20, c.y - 10, 'dirt', 10);
          break;
        case 'thought':
          showThought(ev.text);
          break;
        case 'clue':
          showThought(ev.text, true);
          if (!job) {
            stateEvents.push(ev);
            commitNeeded = true;
          }
          break;
        case 'lore': {
          const l = LORE[ev.id];
          if (l) toast(`Field note: ${l.title}`, 'purple');
          stateEvents.push(ev);
          commitNeeded = true;
          break;
        }
        case 'corn':
          renderer.floatText(c.x, c.y - c.h - 10, job ? '+1' : `+${ev.amount}`, '#8f5b16');
          renderer.burst(c.x, c.y - c.h / 2, 'corn', 4);
          if (job) {
            jobCorn += 1;
            cornCount.textContent = `${jobCorn}/${job.corn}`;
          } else {
            stateEvents.push(ev);
            commitNeeded = true;
          }
          break;
        case 'egg':
          if (!job) {
            stateEvents.push(ev);
            commitNeeded = true;
          }
          break;
        case 'missionDiscovered': {
          const def = MISSION_BY_ID[ev.mission];
          const known = !!ctx.state.farm.missions[ev.mission];
          if (def && !known) {
            showBanner('A PROBLEM', def.name, def.problem, 7000);
            sfx.discovery();
          }
          stateEvents.push(ev);
          commitNeeded = true;
          break;
        }
        case 'missionSolved':
          if (ev.mission === 'breakfast' && coaching) {
            coaching = false;
            updateCoach(false);
          }
          stateEvents.push(ev);
          commitNeeded = true;
          break;
        case 'caught':
          flashScreen('red');
          renderer.burst(c.x, c.y - c.h / 2, 'feathers', 12);
          sfx.farm('caught');
          break;
        case 'flounder':
          renderer.burst(c.x, c.y, 'splash', 14);
          break;
        case 'checkpoint':
          if (!job) renderer.floatText(c.x, c.y - c.h - 14, 'nest remembered');
          break;
        case 'finish':
          if (job && !jobDone) finishJob();
          return;
        case 'exit':
          close('coop');
          return;
      }
    }
    if (commitNeeded) {
      const before = { corn: ctx.state.corn, eggs: report.eggs.length, solved: report.solved.length, routes: report.newRoutes.length };
      const who = activeChicken();
      ctx.store.commit((s) => {
        for (const ev of stateEvents) applyFarmEvent(s, ev, who, report);
      });
      if (!job) cornCount.textContent = String(ctx.state.corn);
      if (ctx.state.corn !== before.corn) {
        cornChip.classList.remove('bump');
        void cornChip.offsetWidth;
        cornChip.classList.add('bump');
      }
      for (let i = before.eggs; i < report.eggs.length; i++) {
        const egg = report.eggs[i]!;
        showBanner('FOUND', 'A mystery egg', `Nobody knows whose it is. It is in your incubator now, next to ${egg.child.name}'s future.`, 6000);
        sfx.rare();
      }
      if (report.eggsLeft > 0 && stateEvents.some((e) => e.type === 'egg')) {
        showThought('An egg! But the incubator is full. Hatch something and come back for it.', true);
        for (const ev of stateEvents) if (ev.type === 'egg') world.eggsTaken.delete(ev.id);
        for (const e of world.entities) if (e.kind === 'egg' && !ctx.state.farm.eggsTaken.includes(e.id)) e.taken = false;
      }
      for (let i = before.routes; i < report.newRoutes.length; i++) {
        const r = report.newRoutes[i]!;
        const sol = r.mission.solutions.find((x) => x.method === r.method);
        sfx.rare();
        renderer.burst(world.chicken.x, world.chicken.y - world.chicken.h, 'sparkle', 12);
        showBanner(r.allDone ? 'EVERY WAY IN' : 'NEW ROUTE', `${r.mission.name}: ${sol?.stamp ?? r.method}`, r.allDone ? `Every route found. +${r.bonus} corn.` : `${sol?.label ?? 'Another way'}. Stamped on the board.`, 6500);
      }
      for (let i = before.solved; i < report.solved.length; i++) {
        const { mission, method } = report.solved[i]!;
        // The mill is the last thing that happens: let the wheel be seen turning before the card covers it.
        if (mission.id === 'mill') {
          window.setTimeout(() => { if (!closed) openMissionComplete(mission, method); }, 2400);
        } else openMissionComplete(mission, method);
      }
      updateMissionChip();
    }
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
      case 'glide': frameName = 'glide'; break;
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
    else if (c.anim === 'glide') rot = 0.04 + Math.sin(t * 6) * 0.03;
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
  const updateCoach = (canPeck: boolean) => {
    if (coaching && ctx.state.farm.missions.breakfast?.solvedAt) coaching = false;
    if (!coaching) {
      coach.hidden = true;
      root.classList.remove('coaching');
      for (const el of [stickBase, jumpBtn, peckBtn]) el.classList.remove('coach-target');
      return;
    }
    const walked = world.chicken.x - spawnX;
    if (walked >= COACH_WALK_PX) walkedOnce = true;
    const step = coachStep({ walked, canPeck }, walkedOnce);
    const key = `${step}:${usingKeys}`;
    if (key === coachShown) return;
    coachShown = key;
    coachNo.textContent = `${COACH_ORDER.indexOf(step) + 1} of ${COACH_ORDER.length}`;
    coachSay.textContent = coachText(step, usingKeys);
    coach.hidden = false;
    root.classList.add('coaching');
    coach.classList.remove('pop');
    void coach.offsetWidth;
    coach.classList.add('pop');
    stickBase.classList.toggle('coach-target', step === 'walk');
    jumpBtn.classList.toggle('coach-target', step === 'jump');
    peckBtn.classList.toggle('coach-target', step === 'peck');
  };

  const frame = (now: number) => {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    if (!paused) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 6) {
        const input = readInput();
        handle(world.step(input, STEP));
        if (job && !jobDone) jobTime += STEP;
        trackObstacles();
        acc -= STEP;
        steps++;
        if (closed) return;
      }
      if (job) renderClock();
      const ah = world.actionHint();
      if (ah !== lastHint) {
        lastHint = ah;
        hint.hidden = !ah;
        hint.textContent = ah ?? '';
        peckBtn.classList.toggle('lit', !!ah);
      }
      if (coaching) updateCoach(!!ah);
      const sh = world.stickHints();
      stickUp.classList.toggle('avail', sh.up);
      stickDown.classList.toggle('avail', sh.down);
    }
    world.members.forEach((_, i) => present(i, flockDraw[i]!.state, i === world.active));
    cam = computeCamera(world, root.clientWidth, root.clientHeight, cam, dt, controls.offsetHeight);
    renderer.draw(world, cam, flockDraw, paused ? 0 : dt);
  };
  raf = requestAnimationFrame(frame);

  // ---- overlays: pause, board, mission complete, job results -------------------
  const setOverlay = (content: HTMLElement | null) => {
    overlay.replaceChildren(...(content ? [content] : []));
    overlay.classList.toggle('show', !!content);
    paused = !!content;
    releaseAll();
    if (!content) last = performance.now();
    else requestAnimationFrame(() => content.querySelector<HTMLElement>('.btn.primary')?.focus({ preventScroll: true }));
  };

  const openPause = () => {
    if (job) return openJobPause();
    const m = replay ?? currentMission(ctx.state);
    setOverlay(
      h(
        'div',
        { class: 'farm-card' },
        h('div', { class: 'kicker' }, 'Paused'),
        h('h2', null, team[world.active]?.name ?? team[0]!.name),
        team.length > 1 ? h('p', { class: 'small' }, `Out with ${team.filter((_, i) => i !== world.active).map((c) => c.name).join(' and ')}`) : null,
        h('p', { class: 'small muted' }, m ? `${replay ? 'Finding another way into' : 'Current problem'}: ${m.name}` : 'Every problem is solved.'),
        h('div', { class: 'farm-card-actions' }, h('button', { class: 'btn primary big', onclick: () => setOverlay(null) }, 'Keep going'), h('button', { class: 'btn', onclick: () => openBoard() }, 'The problem'), h('button', { class: 'btn', onclick: () => close('switch') }, 'Switch chickens'), h('button', { class: 'btn ghost', onclick: () => close('coop') }, 'Back to the coop')),
        h('p', { class: 'small muted controls-help' }, controlsHelp(team.length > 1)),
      ),
    );
  };

  const openJobPause = () => {
    const daily = plan.kind === 'job' && plan.daily;
    setOverlay(
      h(
        'div',
        { class: 'farm-card' },
        h('div', { class: 'kicker' }, daily ? `Daily Job${scored ? ', scored attempt' : ', practice'}` : 'Job paused'),
        h('h2', null, job!.name),
        h('p', { class: 'small muted' }, `Par ${formatTime(job!.par)} · ${job!.corn} corn on the course · the stopwatch is stopped.`),
        h('ul', { class: 'clue-list' }, job!.obstacles.map((o) => h('li', null, `${o.label}: ${o.ways.map(wayLabel).join(', or ')}`))),
        scored ? h('p', { class: 'small' }, 'This is your one scored attempt today. Leaving now records it unfinished.') : null,
        h(
          'div',
          { class: 'farm-card-actions' },
          h('button', { class: 'btn primary big', onclick: () => setOverlay(null) }, 'Keep going'),
          scored ? null : h('button', { class: 'btn', onclick: () => restartJob() }, 'Start again'),
          h('button', { class: 'btn ghost', onclick: () => close('board') }, scored ? 'Give up' : 'Back to the board'),
        ),
        h('p', { class: 'small muted controls-help' }, controlsHelp(false)),
      ),
    );
  };

  const openBoard = () => {
    if (job) return openJobPause();
    const s = ctx.state;
    const near = nearestMission(world.chicken.x, s, plan.kind === 'explore' ? plan.area : 'farm');
    const show = replay ?? near ?? currentMission(s);
    const clues = show ? missionClues(s, show.id) : [];
    setOverlay(
      h(
        'div',
        { class: 'farm-card' },
        h('div', { class: 'kicker' }, show && s.farm.missions[show.id]?.solvedAt ? 'Solved' : 'The problem'),
        h('h2', null, show ? show.name : 'Nothing yet'),
        h('p', { class: 'lede' }, show ? (s.farm.missions[show.id] ? show.problem : 'Something is out there. Go and look.') : 'Head right. The farm will explain itself.'),
        clues.length ? h('div', { class: 'section-h' }, 'What we know') : null,
        clues.length ? h('ul', { class: 'clue-list' }, clues.map((id) => h('li', null, CLUE_TEXT[`${show!.id}:${id}`] ?? id))) : null,
        h('div', { class: 'farm-card-actions' }, h('button', { class: 'btn primary big', onclick: () => setOverlay(null) }, 'Keep going'), h('button', { class: 'btn ghost', onclick: () => close('switch') }, 'Try different chickens')),
      ),
    );
  };

  const openMissionComplete = (def: MissionDef, method: string) => {
    const sol = def.solutions.find((x) => x.method === method);
    const who = activeChicken();
    const isFarmEnd = def.id === 'doorbell';
    const isWoodsEnd = def.id === 'mill';
    sfx.rare();
    renderer.burst(world.chicken.x, world.chicken.y - world.chicken.h, 'sparkle', 12);
    const routes = ctx.state.farm.missions[def.id]?.routes.length ?? 1;
    // The first time the wheel turns, the card leads to the last page of the book.
    const theEnd = isWoodsEnd && !replay && storyDone(ctx.state);
    const ending = isFarmEnd ? 'That was the last problem on the farm. The Woods are open: choose them on the Farm board next time you head out.' : isWoodsEnd ? (theEnd ? 'The wheel turns again. That was the last problem anybody knows about.' : 'The wheel turns again. Every problem has more than one way in: the board shows which you have not found.') : def.afterword;
    setOverlay(
      h(
        'div',
        { class: 'farm-card complete' },
        h('div', { class: 'kicker' }, 'Mission complete'),
        h('h2', null, def.done),
        chickenArt(viewOf(who), 'art small'),
        h('p', { class: 'lede' }, `${team.length > 1 && sol?.team ? team.map((c) => c.name).join(' and ') : who.name}: ${sol ? sol.label.toLowerCase() : 'found a way'}.`),
        h('p', { class: 'small' }, def.solutions.length > 1 ? `+${def.reward} corn · route ${routes} of ${def.solutions.length} stamped` : `+${def.reward} corn`),
        h('p', { class: 'small muted' }, ending),
        h('div', { class: 'farm-card-actions' }, isFarmEnd || isWoodsEnd ? null : h('button', { class: 'btn primary big', onclick: () => setOverlay(null) }, 'Keep exploring'), theEnd ? h('button', { class: 'btn primary big', onclick: () => close('ending') }, 'Read the last page') : h('button', { class: isFarmEnd || isWoodsEnd ? 'btn primary big' : 'btn', onclick: () => close('coop') }, 'Back to the coop')),
      ),
    );
  };

  const restartJob = () => {
    close('rerun');
  };

  function finishJob() {
    jobDone = true;
    trackObstacles();
    const daily = plan.kind === 'job' && plan.daily;
    const runner = team[0]!;
    const out = { finished: true, time: jobTime, corn: jobCorn, marks: [...obstacleMarks] };
    let r: RunReport | null = null;
    ctx.store.commit((s) => {
      r = recordJobRun(s, job!, runner, out, { daily, scored });
    });
    const res = r as RunReport | null;
    if (!res) return;
    sfx.rare();
    renderer.burst(world.chicken.x, world.chicken.y - world.chicken.h, 'sparkle', 14);
    const stars = starsFor(job!, jobTime, jobCorn);
    const starRow = h(
      'div',
      { class: 'job-stars', 'aria-label': `${stars} of 3 stars` },
      ['Finished', 'Under par', 'All the corn'].map((label, i) => {
        const got = i === 0 || (i === 1 ? jobTime <= job!.par : jobCorn >= job!.corn);
        return h('div', { class: `job-star ${got ? 'got' : ''}` }, h('b', null, got ? '★' : '☆'), h('span', null, label));
      }),
    );
    const share = daily && scored ? shareText(ctx.state.jobs.daily[Object.keys(ctx.state.jobs.daily).sort().pop()!]!, runner) : null;
    setOverlay(
      h(
        'div',
        { class: 'farm-card complete job-done' },
        h('div', { class: 'kicker' }, daily ? (scored ? 'Daily Job, scored' : 'Daily Job, practice') : 'Job done'),
        h('h2', null, job!.name),
        starRow,
        h('p', { class: 'job-time' }, h('span', null, formatTime(jobTime)), h('span', { class: 'muted' }, ` par ${formatTime(job!.par)} · corn ${jobCorn}/${job!.corn}`)),
        h('p', { class: 'small' }, res.pay > 0 ? `+${res.pay} corn${res.newStars ? ` for ${res.newStars} new star${res.newStars > 1 ? 's' : ''}` : ''}.` : 'No new stars this time.', res.bestTime && !daily ? ' A new best time.' : ''),
        res.eggsWarmed ? h('p', { class: 'small' }, `The incubator is warm: ${res.eggsWarmed} egg${res.eggsWarmed > 1 ? 's are' : ' is'} ready to hatch.`) : null,
        share ? h('pre', { class: 'share-grid' }, share) : null,
        h(
          'div',
          { class: 'farm-card-actions' },
          share ? h('button', { class: 'btn primary big', onclick: (e: Event) => void copyShare(share, e.currentTarget as HTMLButtonElement) }, 'Copy result') : null,
          daily && scored ? null : h('button', { class: share ? 'btn' : 'btn primary big', onclick: () => close('rerun') }, 'Run it again'),
          h('button', { class: share ? 'btn' : 'btn', onclick: () => close('board') }, 'Back to the board'),
        ),
      ),
    );
  }

  // ---- close -------------------------------------------------------------------
  const close = (why: 'coop' | 'switch' | 'board' | 'rerun' | 'ending') => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', resize);
    let warmed = 0;
    if (!job) ctx.store.commit((s) => { warmed = finishOuting(s, world, report.solved.length + report.newRoutes.length > 0); });
    root.remove();
    document.body.classList.remove('farm-open');
    if (dbg) delete dbg.farm;
    if (why === 'rerun' && job && plan.kind === 'job') {
      // A scored Daily can only be practised after it is done.
      openOuting(ctx, [team[0]!.id], plan);
      return;
    }
    ctx.navigate('farm');
    if (why === 'switch') {
      ctx.chooseOuting(plan.kind === 'explore' ? { kind: 'explore', area: plan.area, replay: plan.replay } : undefined);
      return;
    }
    if (job) return;
    const bits: string[] = [];
    if (report.corn > 0) bits.push(`+${report.corn} corn`);
    if (warmed > 0) bits.push(`${warmed} egg${warmed > 1 ? 's' : ''} ready to hatch`);
    if (why === 'ending') {
      openLastPage(ctx);
      return;
    }
    if (bits.length || report.solved.length > 0) toast(`${team.length > 1 ? 'Everyone is' : `${team[0]!.name} is`} back in the coop. ${bits.join(' · ')}`.trim());
  };
}

async function copyShare(text: string, btn: HTMLButtonElement) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // Older browsers: select the grid so a long-press copy works.
    const pre = btn.closest('.farm-card')?.querySelector('.share-grid');
    if (pre) {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      ok = document.execCommand?.('copy') ?? false;
    }
  }
  btn.textContent = ok ? 'Copied' : 'Select and copy';
  sfx.select();
}

function nearestMission(x: number, s: { farm: { missions: Record<string, unknown> } }, area: 'farm' | 'woods') {
  let best: MissionDef | null = null;
  let bestD = Infinity;
  for (const m of MISSIONS) {
    if (m.area !== area || !s.farm.missions[m.id]) continue;
    const d = Math.abs((X_OF[m.id] ?? 0) - x);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return bestD < 700 ? best : null;
}

function controlsHelp(party: boolean): string {
  const touchFirst = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (touchFirst) return `Thumb anywhere on the left to walk: push up to climb a post, down to hide in a bush. Hold JUMP to flap or glide. PECK lights up when there is something to peck.${party ? ' SWAP hands control to the next chicken; the others stay put.' : ''}`;
  return `Move: ← → or A D · Jump: space (hold to flap or glide) · Peck: E or X · Climb: ↑ against a post · Hide: ↓ in a bush${party ? ' · Swap chicken: Q or Tab, or 1 2 3' : ''} · Pause: Esc or P · Gamepads work too.`;
}
