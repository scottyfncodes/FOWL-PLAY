import type { Chicken } from '../chickens/chicken';
import type { Ribbon } from '../data/shows';

export interface Egg {
  id: string;
  parents: [string, string];
  /** Names of the parents at the time of breeding (parents may later be retired). */
  parentNames: [string, string];
  seed: number;
  createdAt: number;
  /**
   * The chicks, decided at breeding time; hatching only reveals them. A
   * breeding lays a clutch of CLUTCH_SIZE and the flock keeps one; an egg
   * found on the farm holds a single chick.
   */
  chicks: Chicken[];
}

export interface HatcheryOffer {
  id: string;
  breedId: string;
  chicken: Chicken;
  price: number;
}

export interface BreedDiscovery {
  at: number;
  how: 'owned' | 'resemblance';
  chickenId: string;
}

export interface TraitDiscovery {
  at: number;
  chickenId: string;
}

export interface ShowRecord {
  ribbon: Ribbon;
  score: number;
  chickenId: string;
  chickenName: string;
  at: number;
}

export interface BreedingRecord {
  at: number;
  parents: [string, string];
  parentNames: [string, string];
  childId: string;
  childName: string;
  seed: number;
}

export type DiscoveryEventKind = 'trait' | 'breed' | 'resemblance' | 'milestone' | 'ribbon' | 'mutation' | 'mission' | 'ability' | 'job' | 'routes';

export interface DiscoveryEvent {
  kind: DiscoveryEventKind;
  refId: string;
  chickenId: string | null;
  at: number;
  corn: number;
}

export type OnboardingStep = 'welcome' | 'pickSecond' | 'firstBreed' | 'done';

export interface MissionProgress {
  discoveredAt: number;
  solvedAt: number | null;
  /** Chicken that solved it (kept even if that chicken later retires). */
  chickenId: string | null;
  chickenName: string | null;
  /** Solution method id, e.g. 'gap' or 'glide'. */
  method: string | null;
  attempts: number;
  /** Every route this problem has been solved by, in order. */
  routes: string[];
  /** When every route was found and the bonus paid. */
  allRoutesAt: number | null;
}

export interface AbilityDiscovery {
  at: number;
  chickenId: string;
}

export interface FarmState {
  missions: Record<string, MissionProgress>;
  /** Clue ids discovered per mission, in the order they were found. */
  clues: Record<string, string[]>;
  /** Abilities seen on a chicken in the flock, by ability id. */
  discoveredAbilities: Record<string, AbilityDiscovery>;
  /** Field notes learned the hard way (e.g. "fluffy chickens sink"). */
  lore: Record<string, number>;
  /** Corn kernels already collected, by id, so the farm is not a corn farm. */
  cornTaken: string[];
  /** Mystery eggs already found. */
  eggsTaken: string[];
  /** World flags that persist between outings: opened gates, revealed tunnels. */
  flags: string[];
  lastChickenId: string | null;
  outings: number;
  /** Next Fowldex number to hand out. */
  nextNo: number;
}

/** A chicken's best run on one job, for the Agility Trial. */
export interface JobRun {
  time: number;
  par: number;
  at: number;
}

export interface JobResult {
  name: string;
  stars: number;
  best: number | null;
  par: number;
  chickenId: string | null;
  chickenName: string | null;
  at: number;
}

export type DailyMark = 'clean' | 'slow' | 'miss';

export interface DailyResult {
  no: number;
  jobId: string;
  /** False means the scored attempt was started and abandoned. */
  finished: boolean;
  stars: number;
  time: number | null;
  par: number;
  chickenName: string;
  /** One mark per obstacle, plus corn: drives the share grid. */
  marks: DailyMark[];
  at: number;
}

export interface JobsState {
  /** Results on Job Board jobs, by job id (old days are pruned). */
  results: Record<string, JobResult>;
  /** The Daily Job, one scored attempt per day, by UTC day key. */
  daily: Record<string, DailyResult>;
  /** Each chicken's best runs, by chicken id then job id. */
  runs: Record<string, Record<string, JobRun>>;
  done: number;
}

/** What the breeding page is aiming at, when the player has chosen: an obstacle, or a job off the board. */
export interface Pin {
  kind: 'mission' | 'job';
  id: string;
  /** The combinations wanted: the one picked for an obstacle, or every way a job can be run. */
  needs?: string[][];
  name: string;
}

export interface GameState {
  version: number;
  createdAt: number;
  corn: number;
  chickens: Chicken[];
  eggs: Egg[];
  discoveredTraits: Record<string, TraitDiscovery>;
  discoveredBreeds: Record<string, BreedDiscovery>;
  milestones: Record<string, number>;
  upgrades: Record<string, number>;
  theme: string;
  ribbons: Record<string, ShowRecord>;
  hatchery: { offers: HatcheryOffer[]; hatchesSinceRefresh: number };
  stats: { hatches: number; breedings: number; purchases: number; showEntries: number };
  history: BreedingRecord[];
  log: DiscoveryEvent[];
  onboarding: OnboardingStep;
  settings: { sound: boolean };
  /** First chicken the player met; used for the welcome flow. */
  starterId: string | null;
  farm: FarmState;
  jobs: JobsState;
  pin: Pin | null;
}

export const SAVE_VERSION = 4;

export function freshJobs(): JobsState {
  return { results: {}, daily: {}, runs: {}, done: 0 };
}

export function freshFarm(): FarmState {
  return { missions: {}, clues: {}, discoveredAbilities: {}, lore: {}, cornTaken: [], eggsTaken: [], flags: [], lastChickenId: null, outings: 0, nextNo: 1 };
}
