/*
 * A typical game, played headlessly with the real rules.
 *
 *   npx vite-node tools/simulate.ts            an hour, seed 1
 *   npx vite-node tools/simulate.ts 7 90       seed 7, 90 minutes
 *   npx vite-node tools/simulate.ts 7 90 a.json   ...and write the final save to a.json
 *
 * The player model does what the game suggests: if somebody can clear the next
 * obstacle, send them (about 2 minutes); if not, breed the pair the breeding
 * page picks and keep the chick it calls the best bet (about a minute); when
 * nobody in the flock carries what is needed, buy the bird it offers; and when
 * the feed runs out, run an odd job (about a minute and a half). Jobs earn two
 * stars first time and the third on a replay. Rewards, costs, odds and stock
 * are the real code.
 */
import { writeFileSync } from 'node:fs';
import { encodeSave } from '../src/save/storage';
import { breed, breedCost, buyOffer, canBreed, coopChickens, coopIsFull, hatch, pickSecondChicken, sendToMeadow, startNewGame, buyUpgrade, upgradeCost } from '../src/state/game';
import { abilitiesOfChicken, applyFarmEvent, currentMission, emptyOutingReport } from '../src/state/farm';
import { recordJobRun, todaysBoard } from '../src/state/jobs';
import { bestPair, birdFor, currentAim, fromOutside, promise, spareBird, whoCanClear } from '../src/state/breedHelp';
import { MAIN_MISSIONS, routeWords } from '../src/farm/missions';
import { chickenCanDo, dayKey } from '../src/farm/jobs';
import { FARM_LEVEL, MISSION_X } from '../src/farm/level';
import { WOODS_LEVEL, WOODS_X } from '../src/farm/woods';
import { createRng } from '../src/core/rng';

const seed = Number(process.argv[2] ?? 1);
const minutes = Number(process.argv[3] ?? 60);
const rng = createRng(seed);
const s = startNewGame(rng.int(1, 1e9));
pickSecondChicken(s, rng.pick(s.hatchery.offers).id);
s.createdAt = 1_700_000_000_000 + seed; // the job board is seeded by this

let clock = 2; // the welcome takes a couple of minutes
const lines: string[] = [];
const say = (what: string) => lines.push(`${String(Math.floor(clock)).padStart(3)}m  ${String(s.corn).padStart(4)} corn  ${what}`);
const jobs = todaysBoard(s, dayKey(Date.parse('2026-12-11T12:00:00Z')));
const jobStars: Record<string, number> = {};
const pickedUp = new Set<string>();

/** Corn lying on the way to an obstacle, picked up once. */
function farmCornBefore(x: number, area: 'farm' | 'woods') {
  let n = 0;
  for (const e of (area === 'farm' ? FARM_LEVEL : WOODS_LEVEL).entities) {
    if (e.kind !== 'corn' || e.x > x || pickedUp.has(`${area}:${e.id}`)) continue;
    pickedUp.add(`${area}:${e.id}`);
    n += 3;
  }
  return n;
}

function clearNext(): boolean {
  const m = currentMission(s);
  const can = m && whoCanClear(s, m);
  if (!m || !can) return false;
  s.corn += farmCornBefore((m.area === 'farm' ? MISSION_X : WOODS_X)[m.id] ?? 0, m.area);
  applyFarmEvent(s, { type: 'missionSolved', mission: m.id, method: can.sol.method }, can.party[0]!, emptyOutingReport());
  clock += 2;
  say(`cleared ${m.name} with ${can.party.map((c) => c.name).join(' and ')} (${routeWords(can.sol)}) +${m.reward}`);
  return true;
}

/** Make room by retiring the bird that brings least to what is being bred. */
function makeRoom(combos: string[][]) {
  if (!coopIsFull(s)) return;
  const cost = upgradeCost(s, 'coop');
  if (cost !== null && s.corn >= cost + 60 && buyUpgrade(s, 'coop').ok) return say(`extended the coop -${cost}`);
  const victim = spareBird(s, combos, []);
  if (victim) sendToMeadow(s, victim.id);
}

let saving = 0;
function breedNext(): boolean {
  const aim = currentAim(s);
  if (!aim) return false;
  makeRoom(aim.combos);
  const advice = bestPair(s, aim);
  const wants = fromOutside(s, aim, advice);
  if (wants.length) {
    const offer = birdFor(s, wants);
    if (offer && s.corn >= offer.price) {
      const r = buyOffer(s, offer.id);
      if (r.ok) {
        clock += 0.5;
        saving = 0;
        say(`bought ${r.result.chicken.name} the ${offer.breedId} for ${wants.join(', ')} -${offer.price}`);
        return true;
      }
    }
    // Nobody for sale would help: breed on. Otherwise earn the price first.
    if (offer) {
      saving = offer.price;
      return false;
    }
  }
  if (!advice || !canBreed(s, advice!.a, advice!.b).ok) return false;
  const cost = breedCost(s);
  const egg = breed(s, advice!.a, advice!.b, rng.int(1, 1e9))!;
  const best = egg.chicks.map((c, i) => ({ i, w: promise(c, advice!.combo) })).sort((a, b) => b.w - a.w)[0]!;
  const r = hatch(s, egg.id, best.i)!;
  clock += 1;
  say(`bred ${advice!.a.name} x ${advice!.b.name} for ${advice!.combo.join(' + ')} (${Math.round(advice!.odds * 100)}%${advice!.step ? ', a step' : ''}), kept ${r.chicken.name} (${Math.round(best.w * 100)}% there) -${cost}`);
  return true;
}

function job(): boolean {
  const open = jobs.map((j) => ({ j, stars: jobStars[j.id] ?? 0, who: coopChickens(s).find((c) => chickenCanDo(j, abilitiesOfChicken(c))) })).filter((x) => x.who).sort((a, b) => a.stars - b.stars)[0];
  if (!open) return false;
  const { j, stars, who } = open;
  const r = recordJobRun(s, j, who!, { finished: true, time: j.par - 1, corn: stars === 0 ? 0 : j.corn, marks: [] }, { daily: false, scored: false });
  jobStars[j.id] = Math.max(stars, r.stars);
  clock += 1.5;
  say(`job: ${j.name} (${j.tier}) with ${who!.name}, ${r.stars} stars +${r.pay}${saving ? `, saving for ${saving}` : ''}`);
  return true;
}

say(`start: ${coopChickens(s).map((c) => c.name).join(' and ')}`);
while (clock < minutes && currentMission(s)) {
  if (!clearNext() && !breedNext() && !job()) {
    say('nothing left to do with this flock today');
    break;
  }
}
const cleared = MAIN_MISSIONS.filter((m) => s.farm.missions[m.id]?.solvedAt).length;
console.log(lines.join('\n'));
console.log('---');
console.log(`after ${Math.floor(clock)} minutes: ${cleared}/${MAIN_MISSIONS.length} obstacles, ${s.stats.breedings} clutches, ${s.stats.purchases} birds bought, ${s.corn} corn in hand`);
// Write the save so the app can be opened in this exact state: paste it into Settings, or hand it
// to tools/screens.mjs for a screenshot of every screen.
if (process.argv[4]) writeFileSync(process.argv[4], encodeSave(s));
