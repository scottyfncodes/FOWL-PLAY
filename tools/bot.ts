import { createRng, type Rng } from '../src/core/rng';
import type { Bird } from '../src/game/birds';
import { forecast, halves, type Talent } from '../src/game/genes';
import { OBSTACLES, usefulFor, wanted, wayFor, type Way } from '../src/game/obstacles';
import { breed, canBreedPast, clear, currentObstacle, isWon, keep, letGo, newRun, rescue, type Run } from '../src/game/run';

/**
 * Plays whole runs headlessly with the real rules, to see how many clutches
 * the course takes. `npx vite-node tools/bot.ts` prints the spread for a player
 * who thinks one obstacle ahead and for one who pairs birds at random.
 */
type Pick = (run: Run, rng: Rng, tried: Map<string, number>) => [Bird, Bird];
const pairKey = (a: Bird, b: Bird) => [a, b].map((x) => JSON.stringify(x.genes)).sort().join();

/** How near a bird is to one part of a way: whole talents count for more than two halves apart. */
const near = (b: Bird, part: Talent[]) => part.reduce((n, t) => n + [0, 1, 2.5][halves(b.genes, t)]!, 0);
const score = (run: Run, b: Bird) => {
  // Halves the next obstacle needs are worth more the fewer of them there are.
  const flock = [...run.birds, ...(run.guest ? [run.guest] : [])];
  const copies = (t: Talent) => flock.reduce((n, x) => n + halves(x.genes, t), 0) || 0.5;
  const rare = [...wanted(currentObstacle(run)!)].reduce((n, t) => n + (halves(b.genes, t) * 12) / copies(t), 0);
  const ahead = OBSTACLES.slice(run.cleared.length, run.cleared.length + 4);
  return ahead.reduce((n, o, i) => n + (Math.max(...o.ways.flatMap((w) => w.team.map((p) => near(b, p) / p.length))) + (usefulFor(o, b) ? 3 : 0)) / (1 + i * 1.5), rare);
};

/** The pair with the best odds of finishing a part still missing, then of getting closest to it. */
export const choosePair: Pick = (run, _rng, tried) => {
  const o = currentObstacle(run)!;
  const parts = o.ways.flatMap((w: Way) => w.team).filter((p) => !run.birds.some((b) => p.every((t) => halves(b.genes, t) === 2)));
  let best: [Bird, Bird] = [run.birds[0]!, run.birds[1]!];
  let bestScore = -Infinity;
  for (const a of run.birds) for (const b of run.birds) {
    if (a.id >= b.id) continue;
    for (const p of parts) {
      const odds = p.reduce((n, t) => (n * forecast(a.genes, b.genes, t).filter((x) => x === 2).length) / 4, 1);
      const reach = p.reduce((n, t) => n + forecast(a.genes, b.genes, t).reduce((m, x) => m + x, 0), 0);
      // The same cross again is only worth it when it can finish the job.
      const s = odds * 100 + reach / p.length - (tried.get(pairKey(a, b)) ?? 0) * (odds > 0 ? 1 : 4);
      if (s > bestScore) { bestScore = s; best = [a, b]; }
    }
  }
  return best;
};
export const randomPair: Pick = (run, rng) => rng.shuffle(run.birds).slice(0, 2) as [Bird, Bird];

export function playRun(seed: number, pick: Pick): { clutches: number; per: number[] } {
  const rng = createRng(seed);
  const run = newRun(false, seed);
  const per: number[] = [];
  let before = 0;
  const tried = new Map<string, number>();
  for (let turn = 0; !isWon(run) && turn < 2000; turn++) {
    const by = (xs: Bird[]) => [...xs].sort((a, b) => score(run, b) - score(run, a));
    if (run.guest) {
      // Never the last half of something the next obstacle needs.
      const all = [...run.birds, run.guest];
      const safe = all.filter((b) => canBreedPast(run, all.filter((x) => x !== b)));
      letGo(run, by(safe.length ? safe : all).pop()!.id);
      continue;
    }
    if (run.nest || run.strays) { keep(run, by(run.nest ?? run.strays!)[0]!.id); continue; }
    if (rescue(run, rng.int(1, 1e9))) continue;
    const o = currentObstacle(run)!;
    const crews = o.ways[0]!.team.length === 1 ? run.birds.map((b) => [b]) : run.birds.flatMap((a) => run.birds.filter((b) => b !== a).map((b) => [a, b]));
    const go = crews.map((c) => wayFor(o, c)).find(Boolean);
    if (go) { clear(run, o.id, go.way.method, go.crew, rng.int(1, 1e9)); per.push(run.clutches - before); before = run.clutches; tried.clear(); continue; }
    // Going round in circles: try something else, like anybody would.
    const [a, b] = (tried.size && run.clutches - before) % 8 === 7 ? randomPair(run, rng, tried) : pick(run, rng, tried);
    tried.set(pairKey(a, b), (tried.get(pairKey(a, b)) ?? 0) + 1);
    breed(run, a, b, rng.int(1, 1e9));
  }
  return { clutches: isWon(run) ? run.clutches : Infinity, per };
}

if (process.argv[1]?.endsWith('vite-node') || process.argv[1]?.endsWith('bot.ts')) {
  for (const [name, pick] of [['sensible', choosePair], ['random', randomPair]] as const) {
    const runs = Array.from({ length: 200 }, (_, i) => playRun(i + 1, pick));
    const s = runs.map((r) => r.clutches).sort((a, b) => a - b);
    // A bot that gives up is a bot going in circles: game.test.ts proves there is always a way through.
    console.log(name, `finished ${s.filter(Number.isFinite).length} of ${s.length}.`, 'clutches: best', s[0], 'median', s[100], '90th', s[180]);
    console.log('  per obstacle', OBSTACLES.map((o, i) => `${o.id} ${(runs.reduce((n, r) => n + (r.per[i] ?? 0), 0) / runs.length).toFixed(1)}`).join(', '));
  }
}
