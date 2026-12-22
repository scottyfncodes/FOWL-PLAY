# FOWL PLAY 🐔🧬

**Breed the chicken. Become the chicken. Solve the problem.**

A problem appears on the farm. You work out what kind of chicken could solve it. You breed that chicken, hatch it, and then you actually play as it, using its body to get the job done.

**Play it:** https://scottyfncodes.github.io/FOWL-PLAY/

Add it to your iPhone Home Screen from Safari's share sheet: it runs as a standalone app, portrait or landscape.

## The loop

1. Take a chicken out onto **the Farm** (a side-on playground: coop yard, hedge and gate, garden, pond, barn, fox field, farmhouse).
2. Walk into a problem. A bolted gate. A pond. A barn door. A fox. A doorbell.
3. Poke at it. The chicken thinks out loud about what it can't do ("Too big for the gap. Something tiny could squeeze through.") and the clue goes on the problem board.
4. Back in the **Coop**, breed towards that chicken. The breeding pen shows honest odds and costs feed. When no pair can hatch what a problem wants in one go, it names the pair to start with, or the gene nobody in the coop has and the Hatchery could bring; the egg hatches once you have been out again, and the hatch reveals what the chick can do and which hidden genes its parents must have been carrying.
5. Pick the chick, head out, and do it yourself: squeeze, climb, dig, glide, swim, shove, peck, outrun, hide.
6. Every problem opens something for the whole flock, so the next problem is always a walk away. Past the farm, **the Woods** ask for two talents at once, and some problems take two chickens: up to three go out together and you swap between them.
7. The last problem is the mill. When its wheel turns, the stud book opens at **the last page**: who got past each problem and how, and the flock in figures. It stays on the farm board, and every other way in is still there to find.

Every problem has several kinds of chicken that solve it, and finding every way in pays a bonus. The garden gate alone yields to a tiny chicken, a springy one, a glider, a digger, a climber, or long legs that reach the latch.

Feed comes from the **Job Board**: three short generated courses a day, paid per star, plus a **Daily Job** that is the same course for every player, with one scored run and a shareable result.

The first outing coaches the three controls (walk, jump, peck) one at a time, and **How to play** (on the farm board for new players, and in Settings) covers the loop and every control.

## What's in the box

- **A genetics engine** with ~60 loci: Mendelian inheritance with dominant, recessive, blended, additive and epistatic behaviour, plus rare mutations. Locus names are borrowed from real poultry genetics for flavour; the rules are a toy.
- **Farm abilities derived from the body**, not from a stat sheet: size, strength, pace, jump, reach, glide, swim, beak, grip, dig, crow, nerve and habit. Most are combinations. Big wings don't glide on a heavy body; webbed feet don't swim under fluff; digging claws don't work in feathered boots. Learning those rules is the game, and they are written up as *field notes* when you fail at them.
- **Hidden genes** that a chicken can carry without showing. When a chick expresses one, both parents are marked as proven carriers in the Fowldex.
- **71 real chicken breeds**, each with a game genotype and farm genes. Starters and the welcome picks quietly carry the genes the first problem needs.
- **The Fowldex**: numbered entries for every chicken you have owned (abilities, hidden genes, parents, missions solved), an ability catalogue with silhouettes for undiscovered ones, field notes, breeds, traits and milestones.
- **Procedural chicken illustrations** drawn from the phenotype, reused as the playable sprite so the chicken you play is the chicken on the card.
- A **Hatchery** for fresh genes, a **Chicken Show**, upgrades, ancestry trees, mystery eggs hidden on the farm, and a versioned save with backup and import/export.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # genetics, abilities, save, farm simulation and outing tests (vitest)
npm run build      # type-check + production build into dist/
npm run e2e        # Playwright end-to-end tests against the built site (iPhone + desktop)
```

Tools (the browser ones need the built site served with `npx vite preview --port 4173`):

- `tools/simulate.ts` plays a typical first hour headlessly with the real rules and prints the economy; give it a file path as the third argument to write the final save (`npx vite-node tools/simulate.ts 2 25 mid.json`).
- `tools/screens.mjs` screenshots every screen at iPhone size from a save (`node tools/screens.mjs shots mid.json mid`).
- `tools/farmtest.mjs` plays through the first mission at iPhone size taking screenshots; `tools/playtest.mjs` walks the breeding side.
- `tools/mutts.ts` renders random many-generation crosses to check the illustrator; `tools/gallery.ts` renders every breed; `tools/icons.mjs` regenerates the app icons from `public/icons/icon.svg`.

## Assets

Everything you see is drawn in code for this project: the chickens and the farm are generated SVG and canvas drawing, sound effects are synthesised at runtime, and the app icon is original artwork (`public/icons/icon.svg`, rendered to PNG by `tools/icons.mjs`). There are no third-party images, sounds or icon sets. Fonts (Fraunces, Atkinson Hyperlegible, Courier Prime) load from Google Fonts under the SIL Open Font License.

## Deployment

Pushes to `main` run tests, build with the `/FOWL-PLAY/` base path and deploy to GitHub Pages via `.github/workflows/deploy.yml`.

## Layout

```
src/
  core/        seeded RNG, ids
  data/        breeds, ability genes per breed, traits, names, shows, milestones, economy
  genetics/    loci, phenotype, traits/rarity, abilities, breeding, resemblance
  chickens/    chicken model, naming
  farm/        the playable farm: level data, missions, DOM-free simulation, renderer, sprites, play screen
  state/       game rules, outing rules, store
  save/        storage, sanitising, migrations
  ui/          screens (farm board, coop, breed, fowldex, hatchery), components, illustrator, hatch sequence
  audio/       tiny synthesised sound effects
```

The farm simulation (`src/farm/sim.ts`) is pure and fixed-step: the same chicken and the same inputs always produce the same outing, so every route through every problem is covered by headless tests.
