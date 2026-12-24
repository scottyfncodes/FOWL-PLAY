import type { Store } from '../state/store';
import type { GameState } from '../state/types';
import type { DiscoveryReport } from '../state/game';
import type { Chicken } from '../chickens/chicken';
import type { OutingPlan } from '../farm/play';

/** The three pages in the tab bar, then the ones reached from them. */
export type Tab = 'farm' | 'breed' | 'coop' | 'jobs' | 'hatchery' | 'fowldex' | 'show';

export interface UiState {
  tab: Tab;
  /** Parents the player chose. While neither is set, the breeding page puts in the best pair itself. */
  parentA: string | null;
  parentB: string | null;
  coopSort: 'newest' | 'rarity' | 'generation' | 'name';
  showMeadow: boolean;
  almanacTab: 'flock' | 'abilities' | 'breeds' | 'traits' | 'milestones';
  /** Every kind of chicken an obstacle has a use for is listed on the breeding page, not just the one in hand. */
  waysOpen: boolean;
  /** The obstacle open on the course page; null for the next one. */
  stop: string | null;
  /** Chicken to flash when the coop next renders. */
  highlightId: string | null;
}

export interface Ctx {
  store: Store;
  readonly state: GameState;
  ui: UiState;
  navigate(tab: Tab): void;
  rerender(): void;
  showChicken(id: string): void;
  openHatch(eggId: string): void;
  /** Announce discoveries from any report with toasts + sound. */
  announce(report: DiscoveryReport, chicken?: Chicken | null): void;
  /** Go and breed with this chicken as one parent. */
  breedWith(chickenId: string): void;
  /** Go and breed for an obstacle, or for one kind of chicken it has a use for. */
  aimAt(missionId: string, combo?: string[]): void;
  openSettings(): void;
  toastCorn(amount: number): void;
  /** Head out with these chickens (the first one starts in control). Defaults to the next obstacle. */
  playAs(chickenIds: string | string[], plan?: OutingPlan): void;
  /** Choose who goes, for an obstacle or a job. */
  chooseOuting(plan?: OutingPlan): void;
}
