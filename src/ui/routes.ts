import { h } from './dom';
import type { MissionDef } from '../farm/missions';
import type { GameState } from '../state/types';

/**
 * A problem's routes as square rubber stamps. A found route is stamped in
 * ink; one not found yet is a dashed outline. Until a problem is solved the
 * outlines stay blank, so the board never hands out the answer.
 */
export function routeStamps(s: GameState, m: MissionDef, opts: { small?: boolean } = {}): HTMLElement {
  const p = s.farm.missions[m.id];
  const found = new Set(p?.routes ?? []);
  const solved = !!p?.solvedAt;
  return h(
    'div',
    { class: `stamps ${opts.small ? 'small' : ''}`, 'aria-label': `${found.size} of ${m.solutions.length} routes found` },
    m.solutions.map((sol, i) =>
      found.has(sol.method)
        ? h('span', { class: 'stamp found', title: sol.label, style: { '--tilt': `${((i * 37) % 5) - 2}deg` } }, sol.stamp)
        : h('span', { class: 'stamp', title: solved ? `Not found yet: ${sol.label}` : 'Not found yet' }, solved ? sol.stamp : '?'),
    ),
  );
}

export const routesFoundCount = (s: GameState, m: MissionDef) => s.farm.missions[m.id]?.routes.length ?? 0;
