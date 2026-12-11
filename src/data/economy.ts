export const CURRENCY = 'Corn';

export const STARTING_CORN = 45;
/** Feed for one breeding. A three-star job pays for two or three. The very first (the welcome) is free. */
export const BREEDING_COST = 15;
export const STARTING_COOP_SLOTS = 8;
export const STARTING_INCUBATOR_SLOTS = 2;

export const REWARDS = {
  // Discoveries are a pleasant surprise, not a wage: jobs are the wage.
  traitDiscovery: { common: 2, uncommon: 6, rare: 15, exotic: 30, legendary: 60 } as Record<string, number>,
  breedDiscovery: 15,
  breedResemblance: 20,
  showImproved: 8,
};

/** Hatchery price by breed tier. */
export const HATCHERY_PRICE: Record<number, number> = { 1: 35, 2: 70, 3: 130, 4: 260 };
export const HATCHERY_REFRESH_COST = 10;
export const HATCHERY_SLOTS = 4;
/** After this many hatches the hatchery refreshes for free. */
export const HATCHERY_FREE_REFRESH_EVERY = 4;

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  /** Cost for level n (0-based index). Length = max levels. */
  costs: number[];
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'coop', name: 'Coop Extension', description: 'Four more roosting slots in the coop.', costs: [60, 110, 170, 240, 320, 420, 540, 700] },
  { id: 'incubator', name: 'Incubator Tray', description: 'One more egg can wait in the incubator.', costs: [80, 160, 280, 450] },
  { id: 'fieldNotes', name: 'Field Notes', description: 'Reveal inheritance hints for undiscovered traits in the Fowldex.', costs: [90] },
  { id: 'pedigree', name: 'Pedigree Ledger', description: 'Show ancestry three generations deep instead of two.', costs: [120] },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** Upgrades that used to exist. Saves that bought them get the corn back. */
export const RETIRED_UPGRADES: Record<string, number> = { bunting: 40, nameplates: 50 };

/** Coop themes are Show prizes now: win the ribbon, get the paint. */
export const COOP_THEMES = [
  { id: 'paper', name: 'Field Notebook', prize: 'Yours from the start.' },
  { id: 'meadow', name: 'Meadow Green', prize: 'Win any ribbon at the Show.' },
  { id: 'dusk', name: 'Dusk Blue', prize: 'Win a ribbon in the Agility Trial.' },
  { id: 'terracotta', name: 'Terracotta', prize: 'Win a gold ribbon.' },
] as const;
