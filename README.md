# FOWL PLAY

**Breed the chicken. Become the chicken. Solve the problem.**

Twelve obstacles stand between the coop and the mill: a hedge, a pond, a field of runaway pumpkins, a sleeping fox, a cow who will not move. Breed a chicken that can get past the next one, then play as it and do it yourself.

**Play it:** https://scottyfncodes.github.io/FOWL-PLAY/

Add it to your iPhone Home Screen from Safari's share sheet: it runs as a standalone app, portrait or landscape.

## How it plays

One screen, one rule, one score.

1. **The pen** shows the very stage you are about to play, live, and the talents that get past it. Tap one bird to send it, or two to see exactly what they would hatch.
2. **Two halves make a whole.** Seven talents: Tiny, Strong, Leap, Swim, Climb, Dig, Fast. A bird with both halves of a talent can use it; a bird with one can only pass it on. Tiny and Strong are the same gene, so no bird is ever both.
3. **Four eggs, keep one.** A clutch is a Punnett square dealt out: each gene falls all four ways, once each. Nothing is hidden and there are no percentages.
4. **Play it.** Every stage is one screen. The bird is on the left, the corn is on the right, and the thing in between is the puzzle. A stick and one button, JUMP. The later ones take two talents in one bird, or two birds at once.
5. **The score is clutches.** Fewer is better. The best one is remembered, and every new flock is different.

Each talent has one material, and it looks the same everywhere: Climb is ivy, Dig is soft soil, Tiny is a little arch or a lily pad, Swim is water, Strong is anything big and loose, Leap is height, Fast is anything that will not wait. An egg with the talent's mark hangs by every way through, and turns green when your bird can use it.

After each obstacle two strays turn up and you take one. The pen holds eight. If the last half of something you need is ever let go, a stray brings it back, so no run can get stuck.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # genes, runs, saves and every way past every obstacle (vitest)
npm run build      # type-check + production build into dist/
npm run e2e        # Playwright end-to-end tests against the built site (iPhone + desktop)
```

Tools:

- `tools/bot.ts` plays whole runs with the real rules, thinking ahead and at random, and prints how many clutches each takes (`npx vite-node tools/bot.ts`).
- `tools/gallery.ts` renders every breed; `tools/icons.mjs` regenerates the app icons from `public/icons/icon.svg`.

## Assets

Everything you see is drawn in code for this project: the chickens and the farm are generated SVG and canvas drawing, sound effects are synthesised at runtime, and the app icon is original artwork (`public/icons/icon.svg`, rendered to PNG by `tools/icons.mjs`). There are no third-party images, sounds or icon sets. Fonts (Fraunces, Atkinson Hyperlegible, Courier Prime) load from Google Fonts under the SIL Open Font License.

## Deployment

Pushes to `main` run tests, build with the `/FOWL-PLAY/` base path and deploy to GitHub Pages via `.github/workflows/deploy.yml`.

## Layout

```
src/
  game/        the game: talents and clutches, birds, the twelve obstacles, a run, the save
  farm/        the playable course: the twelve stages, DOM-free simulation, renderer, scenery, sprites, the outing
  ui/          the pen, choosing one of a few birds, title, end card, pause sheet, talent eggs, illustrator
  genetics/    how a bird looks: about sixty loci of feathers, combs and colour, inherited and drawn
  data/        real breeds (for looks) and names
  audio/       tiny synthesised sound effects
  core/        seeded RNG, ids
```

What gets past each obstacle is written once, in `src/game/obstacles.ts`; the pen, the signs on the stages and the last card all read it from there. The farm simulation (`src/farm/sim.ts`) is pure and fixed-step, so every way past every obstacle is played through by headless tests, with the birds the pen would let you send.
