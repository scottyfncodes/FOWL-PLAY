import { viewOf, type Chicken } from '../chickens/chicken';
import { createRng } from '../core/rng';
import { ABILITIES, abilitiesOf, type Abilities } from '../genetics/abilities';
import { inheritGenotype, mutationRate } from '../genetics/breeding';
import { meets } from '../genetics/design';
import { copies, type Genotype, type LocusId } from '../genetics/loci';
import { computePhenotype } from '../genetics/phenotype';
import { MISSION_BY_ID, routeWorks, type MissionDef, type SolutionDef } from '../farm/missions';
import { CLUTCH_SIZE } from '../data/economy';
import { currentMission } from './farm';
import { coopChickens, stockOffer } from './game';
import type { GameState, HatcheryOffer } from './types';

/**
 * Breeding help: what the player is breeding for (the obstacle they chose, or
 * the next one on the course), who in the flock shows or carries it, and which
 * pair has the best honest odds of a chick that can do it. Odds come from the
 * same inheritance rules as a real egg, sampled with a fixed seed so they do
 * not flicker.
 */

export interface Goal {
  /** "The Culvert" or "Mill Lane Delivery". */
  name: string;
  /** Combinations a single chicken would need; any of them will do, e.g. [['tiny', 'swim'], ['climb', 'glide']]. */
  combos: string[][];
}

/** One kind of chicken an obstacle has a use for. */
export interface Target {
  combo: string[];
  /** What such a chicken would do there. */
  how: string;
  /** Somebody in the flock who already is one. */
  ready: Chicken | null;
}

export interface Aim extends Goal {
  /** The obstacle aimed at; null for a job. */
  mission: MissionDef | null;
  /** Every kind of chicken it has a use for. */
  targets: Target[];
  /** The one the player picked, if they did. Otherwise `combos` holds every one still worth breeding. */
  picked: string[] | null;
  /** Who could already go and do it. */
  party: Chicken[] | null;
}

type Gene = { locus: LocusId; allele: string };
const SIZE = (allele: string): Gene[] => (['size1', 'size2', 'size3'] as const).map((locus) => ({ locus, allele }));
const LEGS: Gene = { locus: 'legLen', allele: 'lg' };
const SPRING: Gene = { locus: 'spring', allele: 'Jp' };
const QUICK: Gene = { locus: 'speed', allele: 'qk' };

/** The genes behind a need, all of them wanted twice over. Needs missing here are a matter of degree. */
const GENES: Record<string, Gene[]> = {
  swim: [{ locus: 'web', allele: 'wb' }],
  climb: [{ locus: 'grip', allele: 'gr' }],
  dig: [{ locus: 'dig', allele: 'dg' }],
  longLegs: [LEGS],
  wade: [LEGS],
  sneaky: [{ locus: 'habit', allele: 'sneaky' }],
  tiny: SIZE('s'),
  heavy: SIZE('L'),
  'speed>=4': [QUICK],
  'speed>=5': [QUICK, LEGS],
  'jump>=4': [SPRING],
  'jump>=5': [SPRING, LEGS],
};

const same = (a: string[], b: string[]) => a.join('&') === b.join('&');
const abilities = (c: Chicken) => abilitiesOf(viewOf(c).phenotype);

// ---------------------------------------------------------------------------
// Who can already do it
// ---------------------------------------------------------------------------

/**
 * The smallest party in the coop that can take a route, best placed first; null
 * if nobody can. `prefer` (the chicken last out) goes when any chicken would do.
 */
export function partyFor(s: GameState, sol: SolutionDef): Chicken[] | null {
  const coop = [...coopChickens(s)].sort((a, b) => Number(b.id === s.farm.lastChickenId) - Number(a.id === s.farm.lastChickenId) || b.born - a.born);
  const able = coop.map((c) => ({ c, a: abilities(c) }));
  if (!sol.team) {
    const one = able.find((x) => sol.needs(x.a));
    return one ? [one.c] : null;
  }
  for (let i = 0; i < able.length; i++) {
    for (let j = i + 1; j < able.length; j++) {
      const pair = [able[i]!, able[j]!];
      if (!routeWorks(sol, pair.map((x) => x.a))) continue;
      // The one with the first part leads, so the player starts by putting it in place.
      const first = sol.roles?.[0];
      if (first && !(first.every((n) => meets(pair[0]!.a, n)) && sol.roles![1]!.every((n) => meets(pair[1]!.a, n)))) pair.reverse();
      return pair.map((x) => x.c);
    }
  }
  for (let i = 0; i < able.length; i++) {
    for (let j = i + 1; j < able.length; j++) {
      for (let k = j + 1; k < able.length; k++) if (routeWorks(sol, [able[i]!.a, able[j]!.a, able[k]!.a])) return [able[i]!.c, able[j]!.c, able[k]!.c];
    }
  }
  return null;
}

/** Open to any chicken at all: always possible, never the reason to send somebody in particular. */
export const openToAll = (sol: SolutionDef) => !!sol.ways?.some((w) => w.length === 0);

/** The party to send: a route somebody is made for if there is one, else a route anyone can try. */
export function whoCanClear(s: GameState, def: MissionDef): { party: Chicken[]; sol: SolutionDef } | null {
  const found = s.farm.missions[def.id]?.solvedAt ? s.farm.missions[def.id]!.routes : [];
  const open = def.solutions.filter((x) => !found.includes(x.method)).sort((a, b) => Number(openToAll(a)) - Number(openToAll(b)));
  for (const sol of open) {
    const party = partyFor(s, sol);
    if (party) return { party, sol };
  }
  return null;
}

// ---------------------------------------------------------------------------
// What to breed for
// ---------------------------------------------------------------------------

/** Every kind of chicken an obstacle has a use for, skipping ways already found on a cleared one. */
export function targetsFor(s: GameState, def: MissionDef): Target[] {
  const p = s.farm.missions[def.id];
  const found = p?.solvedAt ? p.routes : [];
  const coop = coopChickens(s).map((c) => ({ c, a: abilities(c) }));
  const out: Target[] = [];
  for (const sol of def.solutions) {
    if (found.includes(sol.method)) continue;
    for (const combo of sol.roles ?? sol.ways ?? []) {
      if (!combo.length || out.some((t) => same(t.combo, combo))) continue;
      out.push({ combo, how: sol.how, ready: coop.find((x) => combo.every((n) => meets(x.a, n)))?.c ?? null });
    }
  }
  return out;
}

/** For an obstacle that takes two: the parts still to fill, on the way closest to being filled. */
function openRoles(def: MissionDef, targets: Target[]): string[][] {
  const gaps = def.solutions
    .filter((sol) => sol.roles && sol.roles.every((r) => targets.some((t) => same(t.combo, r))))
    .map((sol) => {
      const open = sol.roles!.filter((r) => !targets.find((t) => same(t.combo, r))!.ready);
      // One chicken cannot play both parts: if the only candidate for each is the same bird, either part helps.
      return open.length ? open : sol.roles!;
    });
  const least = Math.min(...gaps.map((g) => g.length));
  return gaps.filter((g) => g.length === least).flat().filter((r, i, all) => all.findIndex((x) => same(x, r)) === i);
}

/** What the breeding page is for right now: the player's pick, else the next obstacle. Null when the course is done. */
export function currentAim(s: GameState): Aim | null {
  const pin = s.pin;
  if (pin?.kind === 'job' && pin.needs?.length) {
    const coop = coopChickens(s).map((c) => ({ c, a: abilities(c) }));
    const targets = pin.needs.map((combo) => ({ combo, how: '', ready: coop.find((x) => combo.every((n) => meets(x.a, n)))?.c ?? null }));
    const ready = targets.find((t) => t.ready)?.ready ?? null;
    return { name: pin.name, combos: pin.needs, mission: null, targets, picked: null, party: ready ? [ready] : null };
  }
  let def = pin?.kind === 'mission' ? MISSION_BY_ID[pin.id] ?? null : null;
  let targets = def ? targetsFor(s, def) : [];
  if (!targets.length) {
    def = currentMission(s);
    // The first obstacle is for anybody: breed for the one after it.
    if (def?.id === 'breakfast') def = MISSION_BY_ID.gardenGate!;
    targets = def ? targetsFor(s, def) : [];
  }
  if (!def || !targets.length) return null;
  const picked = pin?.id === def.id && pin.needs?.[0] ? targets.find((t) => same(t.combo, pin.needs![0]!))?.combo ?? null : null;
  const can = whoCanClear(s, def);
  const party = can && !openToAll(can.sol) ? can.party : null;
  const wanted = def.coop ? openRoles(def, targets) : targets.filter((t) => !t.ready).map((t) => t.combo);
  return { name: def.name, combos: picked ? [picked] : wanted.length ? wanted : targets.map((t) => t.combo), mission: def, targets, picked, party };
}

// ---------------------------------------------------------------------------
// Shows it, carries it, or has no sign of it
// ---------------------------------------------------------------------------

export type Standing = 'shows' | 'carries' | 'part' | 'none';

/**
 * What gets in the way of a talent whatever its own gene says: silkie feathers snag and soak, a
 * fluffball sinks, feathered legs cannot dig, a giant is slow (the rules are in `abilitiesOf`).
 * 1 is clear, 0 is blocked for good: neither this bird nor its chicks by its like will ever be
 * clear. In between, a clear chick is possible. Null for a need nothing gets in the way of.
 */
function clearOf(g: Genotype, need: string): number | null {
  const silkie = [1, 0.8, 0][copies(g, 'silkie', 'h')]!;
  const fluff = [1, 1, 1, 0.5, 0][copies(g, 'fluff1', 'Fl') + copies(g, 'fluff2', 'Fl')]!;
  const light = [1, 1, 1, 1, 1, 0.5, 0][sizeOf(g)]!;
  if (need === 'swim' || need === 'glide') return Math.min(silkie, fluff);
  if (need === 'climb') return silkie;
  if (need === 'dig') {
    const legs = [copies(g, 'legFeather1', 'Pti'), copies(g, 'legFeather2', 'Pti')];
    return legs.includes(2) ? 0 : legs.includes(1) ? 0.6 : 1;
  }
  if (need.startsWith('speed')) return Math.min(light, fluff);
  if (need.startsWith('jump')) return Math.min(light, silkie);
  return null;
}
const sizeOf = (g: Genotype) => copies(g, 'size1', 'L') + copies(g, 'size2', 'L') + copies(g, 'size3', 'L');

/**
 * How far one bird's genes are towards a need, 0 to 1. One copy of a gene is
 * worth more than half of two: a bird with one of each can pass them all on.
 */
function progress(g: Genotype, a: Abilities, need: string): number {
  if (meets(a, need)) return 1;
  // Being clear counts like one more gene.
  const clear = clearOf(g, need);
  const score = (parts: number[]) => (0.95 * [...parts, ...(clear === null ? [] : [clear])].reduce((n, x) => n + x, 0)) / (parts.length + (clear === null ? 0 : 1));
  const towards = (genes: Gene[]) => genes.map((x) => [0, 0.62, 1][copies(g, x.locus, x.allele)]!);
  if (GENES[need]) return score(towards(GENES[need]));
  if (need === 'jump>=3') return Math.max(score(towards([LEGS])), score(towards([SPRING])));
  if (need === 'glide') return score([copies(g, 'wing', 'Wg') > 0 ? 1 : 0, Math.min(1, (6 - sizeOf(g)) / 4)]);
  const m = /^(\w+)>=(\d+)$/.exec(need);
  if (!m) return 0;
  // Size adds half a point of strength a step, so count the halves the ability rounds away.
  const level = m[1] === 'strength' ? sizeOf(g) / 2 + copies(g, 'brawn', 'Bw') : Number((a as unknown as Record<string, number>)[m[1]!] ?? 0);
  return 0.9 * Math.min(1, level / Number(m[2]));
}

/** What a chicken brings to one need: it can do it, it can pass all of it on, it has some of it, or nothing. */
export function standing(c: Chicken, need: string): Standing {
  const a = abilities(c);
  if (meets(a, need)) return 'shows';
  const genes = GENES[need];
  if (!genes) return progress(c.genotype, a, need) >= 0.6 ? 'part' : 'none';
  const has = genes.filter((x) => copies(c.genotype, x.locus, x.allele) > 0).length;
  return has === genes.length ? 'carries' : has > 0 && genes.length < 3 ? 'part' : 'none';
}

/** How far a set of genes gets the player towards a combination, 0 to 1. */
const promiseOf = (g: Genotype, a: Abilities, combo: string[]) => (combo.length ? combo.reduce((n, need) => n + progress(g, a, need), 0) / combo.length : 0);

/** How far a chick gets the player towards a combination: 1 can do it. The clutch's best bet has the most. */
export const promise = (c: Chicken, combo: string[]): number => promiseOf(c.genotype, abilities(c), combo);

/** The needs of a combination this chicken shows, and the ones it only carries. */
export function knownFor(c: Chicken, combo: string[]): { has: string[]; carries: string[] } {
  return { has: combo.filter((n) => standing(c, n) === 'shows'), carries: combo.filter((n) => standing(c, n) === 'carries') };
}

// ---------------------------------------------------------------------------
// Odds
// ---------------------------------------------------------------------------

/** The chance a chick of this pair can meet every need in the combo. */
export function comboOdds(a: Chicken, b: Chicken, combo: string[], samples = 240): number {
  // The same pair gets the same answer whichever way round it is asked.
  const [x, y] = a.id < b.id ? [a, b] : [b, a];
  const rng = createRng(`help:${x.id}:${y.id}:${combo.join('&')}`);
  const rate = mutationRate(a, b);
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const { genotype } = inheritGenotype(x.genotype, y.genotype, rng, rate);
    const ab: Abilities = abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff)));
    if (combo.every((n) => meets(ab, n))) hits++;
  }
  return hits / samples;
}

export interface PairAdvice {
  a: Chicken;
  b: Chicken;
  combo: string[];
  /** The chance one of their chicks can do it. For a step, the chance of a chick that gets the flock closer. */
  odds: number;
  /**
   * A step on the way: nobody can hatch the combination in one go, so this is the pair whose
   * chicks get furthest towards it, to be bred on from.
   */
  step?: boolean;
  /** A step sideways: no chick can pass the best bird in the coop, so the odds are of one that gathers more of the genes than any of them. */
  stall?: boolean;
}

/** Below these direct odds the page looks for a step on the way instead of sending the player to a 1 in 50 pair. */
export const STEP_BELOW = 0.1;

/** A step this unlikely is a long road: worth a bird from the Hatchery. */
export const LONG_ROAD = 0.2;

const adviceCache = new Map<string, PairAdvice | null>();

/** The gene without which a talent of degree is out of the question. */
const SOURCE: Record<string, Gene> = {
  glide: { locus: 'wing', allele: 'Wg' },
  beak: { locus: 'beak', allele: 'Bk' },
  crow: { locus: 'crow', allele: 'Cw' },
  brave: { locus: 'nerve', allele: 'brave' },
  aggressive: { locus: 'nerve', allele: 'aggressive' },
};

/** No amount of breeding gets this flock there: the genes are not in it. */
function outOfReach(coop: Chicken[], need: string): boolean {
  if (missingGenes(coop, need).length) return true;
  const [key, level] = need.split('>=') as [string, string | undefined];
  if (key === 'strength') {
    // The strongest bird this flock could ever breed: every large-size gene it has, twice, and brawn if anybody has it.
    const some = (x: Gene) => coop.some((c) => copies(c.genotype, x.locus, x.allele) > 0);
    return SIZE('L').filter(some).length + (some({ locus: 'brawn', allele: 'Bw' }) ? 2 : 0) < Number(level);
  }
  const source = SOURCE[key];
  return !!source && !coop.some((c) => meets(abilities(c), need) || copies(c.genotype, source.locus, source.allele) > 0);
}

/** The needs of a combo that are out of reach for this coop. */
const lacking = (coop: Chicken[], combo: string[]): string[] => combo.filter((n) => outOfReach(coop, n));
const missingGenes = (coop: Chicken[], need: string): Gene[] => (GENES[need] ?? []).filter((x) => !coop.some((c) => copies(c.genotype, x.locus, x.allele) > 0));

/**
 * What the coop is missing for the goal: the needs with a gene nobody has or carries, for the
 * combo closest to hand. Empty when some combo is all there and only wants breeding together.
 */
export function missingNeeds(s: GameState, goal: Goal): string[] {
  const coop = coopChickens(s);
  return goal.combos.map((combo) => lacking(coop, combo)).sort((a, b) => a.length - b.length)[0] ?? [];
}

/** What a Hatchery bird could bring to shorten a long road: the needs of the goal nobody in the coop shows, the advised combo's first. */
export function worthBuying(s: GameState, goal: Goal, advised: string[]): string[] {
  const coop = coopChickens(s).map(abilities);
  const out: string[] = [];
  for (const combo of [advised, ...goal.combos]) {
    for (const n of combo) if (!out.includes(n) && !coop.some((a) => meets(a, n))) out.push(n);
  }
  return out.slice(0, 3);
}

/** How many of the genes a combination takes are somewhere in this bird, showing or not. Room to be clear of what gets in the way counts as one. */
function gathered(g: Genotype, combo: string[]): number {
  let n = 0;
  for (const need of combo) {
    for (const x of GENES[need] ?? []) if (copies(g, x.locus, x.allele) > 0) n++;
    if ((clearOf(g, need) ?? 0) > 0) n++;
  }
  return n;
}

/**
 * The birds worth trying for a combo: those furthest towards all of it, the two best at each part,
 * and somebody with every gene it takes, so a flock of lookalikes still gets new blood.
 */
function candidates(coop: Chicken[], combo: string[], limit: number): Chicken[] {
  const ranked = (of: (c: Chicken) => number) => coop.map((c) => ({ c, score: of(c) })).sort((x, y) => y.score - x.score || y.c.born - x.c.born).map((x) => x.c);
  const overall = ranked((c) => promise(c, combo));
  const pool = new Set(overall.slice(0, limit));
  if (combo.length > 1) for (const n of combo) for (const c of ranked((x) => promise(x, [n])).slice(0, 2)) pool.add(c);
  for (const x of combo.flatMap((n) => GENES[n] ?? [])) {
    const has = (c: Chicken) => copies(c.genotype, x.locus, x.allele) > 0;
    const carrier = [...pool].some(has) ? null : overall.find(has);
    if (carrier) pool.add(carrier);
  }
  return [...pool];
}

/**
 * The next step towards a combo nobody can hatch in one go: the pair whose chicks get furthest,
 * among the pairs that can have a chick further along than any bird in the coop. Two specialists
 * make chicks that carry both halves. When no pair can (a flock of lookalikes, or a lone carrier),
 * it is the pair most likely to have a chick that gathers more of the genes than any bird has yet.
 */
function nextStep(coop: Chicken[], combo: string[]): PairAdvice | null {
  // No pair can gather what nobody carries: that is a trip to the Hatchery, not a breeding plan.
  if (lacking(coop, combo).length) return null;
  const pool = candidates(coop, combo, 7);
  const top = Math.max(...pool.map((c) => promise(c, combo)));
  // Once one bird has gathered every gene, another like it is what helps.
  const every = combo.reduce((k, need) => k + (GENES[need]?.length ?? 0) + (clearOf(pool[0]!.genotype, need) === null ? 0 : 1), 0);
  const aimFor = Math.min(every, Math.max(...pool.map((c) => gathered(c.genotype, combo))) + 1);
  let ahead: { p: PairAdvice; reach: number } | null = null;
  let whole: { p: PairAdvice; reach: number } | null = null;
  const n = 40;
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const [x, y] = pool[i]!.id < pool[j]!.id ? [pool[i]!, pool[j]!] : [pool[j]!, pool[i]!];
      const rng = createRng(`step:${x.id}:${y.id}:${combo.join('&')}`);
      let better = 0;
      let all = 0;
      let reach = 0;
      for (let k = 0; k < n; k++) {
        const { genotype } = inheritGenotype(x.genotype, y.genotype, rng, 0);
        const p = promiseOf(genotype, abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff))), combo);
        if (p > top + 0.01) better++;
        if (gathered(genotype, combo) >= aimFor) all++;
        // The best chicks are the ones that get kept: weigh them up.
        reach += p ** 4 / n;
      }
      const pair = { a: pool[i]!, b: pool[j]!, combo, step: true };
      if (better > 1 && (!ahead || reach > ahead.reach)) ahead = { p: { ...pair, odds: better / n }, reach };
      if (all && (!whole || all / n + reach > whole.p.odds + whole.reach)) whole = { p: { ...pair, odds: all / n, stall: true }, reach };
    }
  }
  return (ahead ?? whole)?.p ?? null;
}

const adviceKey = (s: GameState, goal: Goal) => `${goal.combos.map((c) => c.join('&')).join('|')}:${coopChickens(s).map((c) => c.id).join(',')}`;

/** The advice if it has already been worked out for this coop and goal; undefined if not yet. */
export function knownPair(s: GameState, goal: Goal): PairAdvice | null | undefined {
  return adviceCache.get(adviceKey(s, goal));
}

/**
 * The coop pair with the best odds of a chick for any of the goal's combos.
 * Pairs are screened with a quick sample, then the best few are measured properly.
 * When no pair has a real chance, the answer is a step on the way (see PairAdvice.step).
 */
export function bestPair(s: GameState, goal: Goal): PairAdvice | null {
  const coop = coopChickens(s);
  const key = adviceKey(s, goal);
  if (adviceCache.has(key)) return adviceCache.get(key)!;
  let shortlist: PairAdvice[] = [];
  for (const combo of goal.combos) {
    if (lacking(coop, combo).length) continue;
    const pool = candidates(coop, combo, 8);
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const odds = comboOdds(pool[i]!, pool[j]!, combo, 24);
        if (odds > 0) shortlist.push({ a: pool[i]!, b: pool[j]!, combo, odds });
      }
    }
  }
  shortlist = shortlist.sort((x, y) => y.odds - x.odds).slice(0, 4);
  let best: PairAdvice | null = null;
  for (const p of shortlist) {
    const odds = comboOdds(p.a, p.b, p.combo, 400);
    if (odds > 0 && (!best || odds > best.odds)) best = { ...p, odds };
  }
  if (!best || best.odds < STEP_BELOW) {
    // A long shot is a poor plan: look for the pair whose chicks would be better parents instead.
    const steps = goal.combos.map((combo) => nextStep(coop, combo)).filter((x): x is PairAdvice => !!x && x.odds > 0);
    const near = (p: PairAdvice) => Math.max(promise(p.a, p.combo), promise(p.b, p.combo)) + p.odds;
    best = steps.sort((x, y) => near(y) - near(x))[0] ?? best;
  }
  if (adviceCache.size > 40) adviceCache.clear();
  adviceCache.set(key, best);
  return best;
}

/** The chance that at least one egg in a clutch has something each egg has with chance `p`. */
export const clutchOdds = (p: number): number => 1 - (1 - p) ** CLUTCH_SIZE;

/** "about 1 in 4", honest and readable. */
export function oddsWords(p: number): string {
  if (p >= 0.95) return 'almost every';
  if (p >= 0.6) return `${Math.round(p * 10)} in 10`;
  if (p <= 0.01) return 'fewer than 1 in 100';
  return `about 1 in ${Math.max(2, Math.round(1 / p))}`;
}

export interface PairOdds {
  /** Chance an egg can do every part of the combination. */
  can: number;
  /** Chance an egg at least shows or carries every part of it. */
  carries: number;
  /** Other talents an egg could show, likeliest first. */
  also: { id: string; chance: number }[];
}

const pairCache = new Map<string, PairOdds>();

/** Everything the breeding page says about a pair, from one honest sample. */
export function pairOdds(a: Chicken, b: Chicken, combo: string[]): PairOdds {
  const [x, y] = a.id < b.id ? [a, b] : [b, a];
  const key = `${x.id}:${y.id}:${combo.join('&')}`;
  const hit = pairCache.get(key);
  if (hit) return hit;
  const rng = createRng(`pair:${key}`);
  const rate = mutationRate(a, b);
  const n = 240;
  let carries = 0;
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const { genotype } = inheritGenotype(x.genotype, y.genotype, rng, rate);
    const ab = abilitiesOf(computePhenotype(genotype, rng.int(0, 0x7fffffff)));
    for (const def of ABILITIES) if (def.level(ab) !== null) seen.set(def.id, (seen.get(def.id) ?? 0) + 1);
    if (combo.length && combo.every((need) => meets(ab, need) || !!GENES[need]?.every((g) => copies(genotype, g.locus, g.allele) > 0))) carries++;
  }
  const out: PairOdds = {
    can: combo.length ? comboOdds(a, b, combo, 400) : 0,
    carries: carries / n,
    also: [...seen].map(([id, hits]) => ({ id, chance: hits / n })).filter((o) => o.chance >= 0.04).sort((p, q) => q.chance - p.chance),
  };
  if (pairCache.size > 60) pairCache.clear();
  pairCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// A bird from outside, when the flock has run out of road
// ---------------------------------------------------------------------------

/** Two birds with a gene are enough to breed from; fewer is a shortage. */
const ENOUGH = 2;
const isClear = (g: Genotype, need: string) => (clearOf(g, need) ?? 1) >= 0.8;

const fewClear = (coop: Chicken[], need: string) => coop.filter((o) => isClear(o.genotype, need)).length < ENOUGH;

/** Webbed feet in a flock of fluffballs are no use: once the genes are there, any bird with nothing in the way is what is short. */
const genesNeedOnlyRoom = (coop: Chicken[], c: Chicken, need: string) => clearOf(c.genotype, need) !== null && !missingGenes(coop, need).length && fewClear(coop, need) && isClear(c.genotype, need);

/** What one more bird would add to a coop that is short of a need: 0 when the coop has enough already, or the bird brings none of it. */
function brings(coop: Chicken[], c: Chicken, need: string): number {
  const genes = GENES[need];
  if (!genes) {
    // A matter of degree: a bird that can do it, or failing that one with the gene it starts from.
    if (coop.filter((x) => meets(abilities(x), need)).length >= ENOUGH) return 0;
    if (meets(abilities(c), need)) return 2;
    const source = SOURCE[need.split('>=')[0]!];
    return source && !coop.some((x) => copies(x.genotype, source.locus, source.allele) > 0) && copies(c.genotype, source.locus, source.allele) > 0 ? 1 : 0;
  }
  // Size is six small genes: a bird with a couple of them does not count as bringing it.
  if (standing(c, need) === 'none') return genesNeedOnlyRoom(coop, c, need) ? 1 : 0;
  let sum = 0;
  for (const x of genes) {
    const carriers = coop.filter((o) => copies(o.genotype, x.locus, x.allele) > 0).length;
    if (carriers < ENOUGH && copies(c.genotype, x.locus, x.allele) > 0) sum += carriers ? 1 : 2;
  }
  if ((sum && fewClear(coop, need) && isClear(c.genotype, need)) || (!sum && genesNeedOnlyRoom(coop, c, need))) sum += 1;
  return sum;
}

const isShort = (coop: Chicken[], need: string): boolean => {
  const genes = GENES[need];
  if (!genes) return coop.filter((c) => meets(abilities(c), need)).length < ENOUGH;
  return genes.some((x) => coop.filter((c) => copies(c.genotype, x.locus, x.allele) > 0).length < ENOUGH) || fewClear(coop, need);
};

/**
 * When the flock needs a bird from outside, and for what: a gene nobody has, or one the flock is
 * short of when the road is long. Once two birds have everything there is nothing left to buy,
 * only to breed. Empty when the flock can manage by itself.
 */
export function fromOutside(s: GameState, goal: Goal, advice: PairAdvice | null): string[] {
  if (advice && !advice.stall && advice.odds >= (advice.step ? LONG_ROAD : STEP_BELOW)) return [];
  const missing = advice ? [] : missingNeeds(s, goal);
  if (missing.length) return missing;
  const coop = coopChickens(s);
  return (advice?.combo ?? goal.combos[0]!).filter((n) => isShort(coop, n));
}

/**
 * The Hatchery always has somebody who brings what the flock is short of. This is that bird; one
 * goes up for sale if nobody there does yet.
 */
export function birdFor(s: GameState, needs: string[]): HatcheryOffer | null {
  const coop = coopChickens(s);
  return needs.length ? stockOffer(s, (c) => needs.reduce((n, need) => n + brings(coop, c, need), 0)) : null;
}

/** The best partner in the coop for one bird: best odds first, then whoever is furthest along. */
export function bestMate(s: GameState, c: Chicken, combo: string[]): Chicken | null {
  const rated = coopChickens(s).filter((x) => x.id !== c.id).map((x) => ({ x, odds: comboOdds(c, x, combo, 60), p: promise(x, combo) }));
  return rated.sort((a, b) => b.odds - a.odds || b.p - a.p || b.x.born - a.x.born)[0]?.x ?? null;
}

/**
 * Who could go to the meadow to make room: the bird that brings least to what is being bred for.
 * Never the first chicken, a favourite, or one of the last two with something the goal needs.
 */
export function spareBird(s: GameState, combos: string[][], keep: string[]): Chicken | null {
  const coop = coopChickens(s);
  const needs = [...new Set(combos.flat())];
  // Precious: the coop would be short of something it brings if it left.
  const precious = (c: Chicken) => needs.some((n) => brings(coop.filter((o) => o.id !== c.id), c, n) > 0);
  const worth = (c: Chicken) => Math.max(0, ...combos.map((combo) => promise(c, combo))) + (precious(c) ? 1 : 0);
  const spare = coop.filter((c) => c.id !== s.starterId && !c.favorite && !keep.includes(c.id));
  return spare.map((c) => ({ c, w: worth(c) })).sort((a, b) => a.w - b.w || a.c.born - b.c.born)[0]?.c ?? null;
}
