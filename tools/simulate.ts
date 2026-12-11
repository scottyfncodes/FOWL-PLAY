/*
 * A typical first hour, played headlessly with the real game rules.
 *
 *   npx vite-node tools/simulate.ts            first hour, seed 1
 *   npx vite-node tools/simulate.ts 7 90       seed 7, 90 minutes
 *   npx vite-node tools/simulate.ts 7 90 a.json   ...and write the final save to a.json
 *
 * The player model: a short outing (about 4 minutes) whenever the flock can
 * solve the next problem or has eggs to warm, a Job Board job (about 1.5
 * minutes) whenever a chicken can do one, a breeding whenever there is feed
 * and room, aimed at the current problem with the breeding pen's own pair
 * advice, and a Hatchery carrier when it brings a gene the flock lacks.
 * Jobs earn two stars first time and the third on a replay. Outings collect
 * the corn lying before the problem. Everything else is the real code:
 * rewards, costs, odds, egg warming and job generation.
 */
import { writeFileSync } from 'node:fs';
import { encodeSave } from '../src/save/storage';
import { breed, breedCost, buyOffer, buyUpgrade, canBreed, coopChickens, coopIsFull, hatch, incubatorCapacity, pickSecondChicken, sendToMeadow, startNewGame, upgradeCost } from '../src/state/game';
import { applyFarmEvent, currentMission, emptyOutingReport, finishOuting } from '../src/state/farm';
import { recordJobRun, todaysBoard } from '../src/state/jobs';
import { bestPair, currentGoal, knownFor } from '../src/state/breedHelp';
import type { Chicken } from '../src/chickens/chicken';
import { abilitiesOfChicken } from '../src/state/farm';
import { MAIN_MISSIONS, routeWorks } from '../src/farm/missions';
import { chickenCanDo, dayKey } from '../src/farm/jobs';
import { FARM_LEVEL, MISSION_X } from '../src/farm/level';
import { WOODS_LEVEL, WOODS_X } from '../src/farm/woods';
import { World } from '../src/farm/sim';
import { createRng } from '../src/core/rng';
import { BREEDING_COST } from '../src/data/economy';

const seed = Number(process.argv[2] ?? 1);
const minutes = Number(process.argv[3] ?? 60);
const rng = createRng(seed);
const s = startNewGame(rng.int(1, 1e9));
pickSecondChicken(s, rng.pick(s.hatchery.offers).id);

const income: Record<string, number> = { problems: 0, 'farm corn': 0, jobs: 0, discoveries: 0, routes: 0 };
const spend: Record<string, number> = { breeding: 0, hatchery: 0, upgrades: 0 };
let clock = 2; // the welcome takes a couple of minutes
const lines: string[] = [];
const say = (what: string) => lines.push(`${String(Math.floor(clock)).padStart(3)}m  ${String(s.corn).padStart(4)} corn  ${what}`);
const day = dayKey(Date.parse('2026-12-11T12:00:00Z'));
const jobs = todaysBoard(s, day);
const jobStars: Record<string, number> = {};
const pickedUp = new Set<string>();

/** Corn lying on the way to a problem, picked up once. */
function farmCornBefore(x: number, area: 'farm' | 'woods') {
  const level = area === 'farm' ? FARM_LEVEL : WOODS_LEVEL;
  let n = 0;
  for (const e of level.entities) {
    if (e.kind !== 'corn' || e.x > x || pickedUp.has(`${area}:${e.id}`)) continue;
    pickedUp.add(`${area}:${e.id}`);
    n += 3;
  }
  return n;
}

function discoveriesFrom(before: number, paid: number) {
  income.discoveries += Math.max(0, s.corn - before - paid);
}

function tryBreed(): boolean {
  if (s.eggs.length >= incubatorCapacity(s) || coopIsFull(s)) return false;
  const cost = breedCost(s);
  if (s.corn < cost) return false;
  const goal = currentGoal(s);
  const advice = goal ? bestPair(s, goal) : null;
  const coop = coopChickens(s);
  const a = advice?.a ?? rng.pick(coop);
  const b = advice?.b ?? rng.pick(coop.filter((c) => c.id !== a.id));
  if (!canBreed(s, a, b).ok) return false;
  breed(s, a, b, rng.int(1, 1e9));
  spend.breeding += cost;
  say(`bred ${a.name} × ${b.name}${advice ? ` for ${advice.combo.join(' + ')} (${Math.round(advice.odds * 100)}%)` : ''}${cost ? ` −${cost}` : ' (free welcome egg)'}`);
  clock += 0.5;
  return true;
}

function hatchReady() {
  for (const e of [...s.eggs]) {
    if (!e.ready) continue;
    const before = s.corn;
    const r = hatch(s, e.id)!;
    discoveriesFrom(before, 0);
    say(`hatched ${r.chicken.name}${r.report.newAbilities.length ? ` (new: ${r.report.newAbilities.join(', ')})` : ''}`);
    clock += 0.5;
  }
  // Keep a roost free: retire the least useful bird when the coop fills.
  if (coopIsFull(s)) retireOne();
}

/** Retire the bird that brings least to the current goal (never the starter). */
function retireOne() {
  const goal = currentGoal(s);
  const worth = (c: Chicken) => {
    if (c.id === s.starterId) return 1e9;
    if (!goal) return c.born;
    return goal.combos.reduce((n, combo) => {
      const k = knownFor(c, combo);
      return n + k.has.length * 3 + k.carries.length * 2;
    }, 0) * 1e13 + c.born;
  };
  const victim = [...coopChickens(s)].sort((a, b) => worth(a) - worth(b))[0];
  if (victim) sendToMeadow(s, victim.id);
}

function outing() {
  const m = currentMission(s);
  if (!m) return false;
  // Any three from the coop can go, so a route works if some party of three could do it.
  const party = coopChickens(s).map(abilitiesOfChicken);
  const route = m.solutions.find((sol) => routeWorks(sol, party));
  const before = s.corn;
  const corn = farmCornBefore((m.area === 'farm' ? MISSION_X : WOODS_X)[m.id] ?? 0, m.area);
  s.corn += corn;
  income['farm corn'] += corn;
  const solver = coopChickens(s)[0]!;
  const r = emptyOutingReport();
  applyFarmEvent(s, { type: 'missionDiscovered', mission: m.id }, solver, r);
  if (route) {
    applyFarmEvent(s, { type: 'missionSolved', mission: m.id, method: route.method }, solver, r);
    income.problems += m.reward;
  }
  const world = new World(m.area === 'farm' ? FARM_LEVEL : WOODS_LEVEL, { abilities: abilitiesOfChicken(solver), look: { bigWings: false, curly: false, silkie: false, rumpless: false, fluffy: false, webbed: false, diggerGene: false, boots: false, grippy: false } });
  world.time = 240;
  const warmed = finishOuting(s, world, r.solved.length > 0);
  clock += 4;
  say(`outing: ${route ? `solved ${m.name} (${route.stamp}) +${m.reward}` : `looked at ${m.name}, nobody can do it yet`}${corn ? `, picked up ${corn} corn` : ''}${warmed ? `, warmed ${warmed} egg${warmed > 1 ? 's' : ''}` : ''}`);
  void before;
  return !!route;
}

function job(): boolean {
  for (const j of jobs) {
    const stars = jobStars[j.id] ?? 0;
    if (stars >= 3) continue;
    const who = coopChickens(s).find((c) => chickenCanDo(j, abilitiesOfChicken(c)));
    if (!who) continue;
    const before = s.corn;
    const time = stars === 0 ? j.par - 1 : j.par - 2;
    const corn = stars === 0 ? 0 : j.corn;
    const r = recordJobRun(s, j, who, { finished: true, time, corn, marks: j.obstacles.map(() => 'clean') }, { daily: false, scored: false });
    jobStars[j.id] = r.stars;
    income.jobs += r.pay;
    discoveriesFrom(before, r.pay);
    clock += 1.5;
    say(`job: ${j.name} (${j.tier}) with ${who.name}, ${r.stars} stars +${r.pay}${r.eggsWarmed ? `, warmed ${r.eggsWarmed}` : ''}`);
    return true;
  }
  return false;
}

function shop() {
  // A sensible player extends the incubator and the coop once they can spare it.
  for (const id of ['incubator', 'coop'] as const) {
    const cost = upgradeCost(s, id);
    const needed = id === 'coop' ? coopIsFull(s) : true;
    if (cost !== null && needed && s.corn >= cost + 2 * BREEDING_COST && buyUpgrade(s, id).ok) {
      spend.upgrades += cost;
      say(`bought ${id === 'coop' ? 'a coop extension' : 'an incubator tray'} −${cost}`);
    }
  }
  const goal = currentGoal(s);
  if (!goal) return;
  if (coopIsFull(s)) retireOne();
  const wanted = new Set(goal.combos.flat().map((n) => n.replace(/>=.*/, '')));
  const offer = s.hatchery.offers.find((o) => o.price + BREEDING_COST <= s.corn && o.chicken.knownGenes.some((g) => wanted.has(g)));
  if (!offer) return;
  const before = s.corn;
  const r = buyOffer(s, offer.id);
  if (!r.ok) return;
  spend.hatchery += offer.price;
  discoveriesFrom(before - offer.price, 0);
  clock += 0.5;
  say(`bought a ${offer.breedId} carrying ${offer.chicken.knownGenes.join(', ')} −${offer.price}`);
}

say(`start: ${coopChickens(s).map((c) => c.name).join(' and ')}`);
let stuck = 0;
while (clock < minutes) {
  shop();
  hatchReady();
  let bred = false;
  while (tryBreed()) bred = true;
  const solved = outing();
  hatchReady();
  const worked = job();
  if (!bred && !solved && !worked) {
    stuck++;
    if (stuck > 6) {
      say('nothing left to do with this flock today');
      break;
    }
  } else stuck = 0;
}
const solvedCount = MAIN_MISSIONS.filter((m) => s.farm.missions[m.id]?.solvedAt).length;
console.log(lines.join('\n'));
console.log('---');
console.log(`after ${Math.floor(clock)} minutes: ${solvedCount}/${MAIN_MISSIONS.length} problems, ${s.stats.breedings} breedings, ${s.stats.hatches} hatches, ${s.stats.purchases} bought, ${s.corn} corn in hand`);
console.log('earned', JSON.stringify(income));
console.log('spent ', JSON.stringify(spend));
const byKind: Record<string, number> = {};
for (const e of s.log) byKind[e.kind] = (byKind[e.kind] ?? 0) + e.corn;
console.log('log (last 100)', JSON.stringify(byKind));
// Write the save so the app can be opened in this exact state: paste it into Settings, or hand it
// to tools/screens.mjs for a screenshot of every screen.
if (process.argv[4]) writeFileSync(process.argv[4], encodeSave(s));
