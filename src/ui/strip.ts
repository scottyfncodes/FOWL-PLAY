import { h } from './dom';
import { FarmRenderer } from '../farm/render';
import { World } from '../farm/sim';
import { FARM_LEVEL, MISSION_X } from '../farm/level';
import { WOODS_LEVEL, WOODS_X } from '../farm/woods';
import { GROUND_Y, type LevelDef } from '../farm/types';
import { MISSIONS, stopNumber } from '../farm/missions';
import { currentMission, lookOf, abilitiesOfChicken, missionSolved } from '../state/farm';
import { chickenById, coopChickens } from '../state/game';
import { viewOf } from '../chickens/chicken';
import { chickenArt } from './components';
import type { GameState } from '../state/types';

/** Screen px per world px. Small enough to see two or three obstacles at once, big enough to tell a pond from a plank. */
const SCALE = 0.36;
const HEIGHT = 150;
/** World y at the top of the picture: high enough for the doorbell, with a strip of earth at the bottom. */
const TOP = GROUND_Y - 116 / SCALE;

const drawn = new Map<string, HTMLCanvasElement>();
let scrolledTo = -1;

/** One level, drawn by the game's own renderer from the farm as it stands: open gates are open, planks are down. */
function picture(s: GameState, level: LevelDef): HTMLCanvasElement {
  const key = `${level.theme ?? 'farm'}:${[...s.farm.flags].sort().join(',')}:${MISSIONS.filter((m) => missionSolved(s, m.id)).length}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  const canvas = h('canvas', { class: 'strip-art', 'aria-hidden': 'true' });
  const w = Math.round(level.width * SCALE);
  const anyone = s.chickens[0]!;
  const world = new World(level, { abilities: abilitiesOfChicken(anyone), look: lookOf(anyone), flags: s.farm.flags, solved: MISSIONS.filter((m) => missionSolved(s, m.id)).map((m) => m.id), cornTaken: s.farm.cornTaken, eggsTaken: s.farm.eggsTaken });
  const r = new FarmRenderer(canvas);
  r.resize(w, HEIGHT);
  r.draw(world, { x: 0, y: TOP, scale: SCALE, viewW: w, viewH: HEIGHT }, [], 0);
  if (drawn.size > 4) drawn.clear();
  drawn.set(key, canvas);
  return canvas;
}

/** The whole course in one long picture, coop to mill, with a numbered flag at every obstacle. */
export function courseStrip(s: GameState, selected: string | null, onPick: (id: string) => void): HTMLElement {
  const farmW = Math.round(FARM_LEVEL.width * SCALE);
  const at = (id: string, area: 'farm' | 'woods') => (area === 'farm' ? MISSION_X[id]! * SCALE : farmW + WOODS_X[id]! * SCALE);
  const now = currentMission(s);
  const lead = chickenById(s, s.farm.lastChickenId);
  const stands = lead?.status === 'coop' ? lead : coopChickens(s)[0];
  const strip = h(
    'div',
    { class: 'strip', tabindex: '0', role: 'group', 'aria-label': 'The course, coop to mill. Scroll sideways.' },
    h(
      'div',
      { class: 'strip-in' },
      picture(s, FARM_LEVEL),
      picture(s, WOODS_LEVEL),
      now && stands ? h('span', { class: 'strip-lead', style: { left: `${Math.round(at(now.id, now.area) - 62)}px` }, 'aria-hidden': 'true' }, chickenArt(viewOf(stands))) : null,
      MISSIONS.map((m) => {
        const state = missionSolved(s, m.id) ? 'done' : now?.id === m.id ? 'now' : m.optional ? 'extra' : 'ahead';
        const said = { done: 'cleared', now: 'next', extra: 'an extra', ahead: 'further on' }[state];
        return h(
          'button',
          { class: `flag ${state} ${selected === m.id ? 'on' : ''}`, type: 'button', style: { left: `${Math.round(at(m.id, m.area))}px` }, 'aria-pressed': selected === m.id ? 'true' : 'false', 'aria-label': `${m.name}, ${said}`, onclick: () => onPick(m.id) },
          h('span', { class: 'no' }, state === 'done' ? '✓' : m.optional ? '+' : stopNumber(m).split(' ')[0]),
          h('span', { class: 'nm' }, m.name.replace(/^The /, '')),
        );
      }),
    ),
  );
  strip.addEventListener('scroll', () => { scrolledTo = strip.scrollLeft; }, { passive: true });
  const target = MISSIONS.find((m) => m.id === selected) ?? now;
  requestAnimationFrame(() => {
    if (!strip.isConnected) return;
    if (scrolledTo >= 0) strip.scrollLeft = scrolledTo;
    if (!target) return;
    const x = at(target.id, target.area);
    // Bring the chosen flag into view, but leave the picture alone when it already is.
    if (scrolledTo < 0 || x < strip.scrollLeft + 50 || x > strip.scrollLeft + strip.clientWidth - 50) strip.scrollTo({ left: x - strip.clientWidth / 2, behavior: scrolledTo < 0 || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  return strip;
}
