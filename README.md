# FOWL PLAY 🐔🧬

**Breed the chicken. Become the chicken. Solve the problem.**

The mill has stopped, so there is no more feed. Twelve obstacles stand between the coop and the mill. Breed a chicken that can get past the next one, then play as it and do it yourself.

**Play it:** https://scottyfncodes.github.io/FOWL-PLAY/

Add it to your iPhone Home Screen from Safari's share sheet: it runs as a standalone app, portrait or landscape.

## The loop

Three tabs, one for each step.

1. **Course.** The next obstacle, what is in the way, and every kind of chicken that gets past it. All twelve are listed underneath, with what each one takes.
2. **Breed.** Aimed at that obstacle. It picks the best pair you have, says what each parent has or carries, and gives the chance as one number. A clutch is three eggs: open them and keep one chick. When no pair can do it in one go it names the pair that gets closer, or the Hatchery bird that brings what is missing.
3. **Send it.** Play as the chick: squeeze, climb, dig, glide, swim, shove, peck, outrun, hide. Every obstacle cleared opens the way to the next.

Later obstacles ask for two talents in one bird, and some take two chickens: up to three go out together and you swap between them. When the mill wheel turns, the stud book opens at **the last page**: who got past each obstacle and how. Every other way past is still there to find, and finding all of them pays a bonus.

Corn pays for breeding. When it runs low, **Odd jobs** (on the Course page) are short generated courses paid per star, plus a **Daily Job** that is the same for every player, with one scored run and a shareable result.

The first outing coaches the three controls (walk, jump, peck) one at a time, and **How to play** (on the Course page for new players, and in Settings) covers the loop and every control.

## What's in the box

- **A genetics engine** with ~60 loci: Mendelian inheritance with dominant, recessive, blended, additive and epistatic behaviour, plus rare mutations. Locus names are borrowed from real poultry genetics for flavour; the rules are a toy.
- **Farm abilities derived from the body**, not from a stat sheet: size, strength, pace, jump, reach, glide, swim, beak, grip, dig, crow, nerve and habit. Most are combinations. Big wings don't glide on a heavy body; webbed feet don't swim under fluff; digging claws don't work in feathered boots. Learning those rules is the game, and they are written up as *field notes* when you run into them.
- **Carried genes**: a chicken can carry a talent without having it, and says so on its card. Pair two carriers and a chick can have it.
- **71 real chicken breeds**, each with a game genotype and farm genes. Starters and the welcome picks quietly carry the genes the first obstacles need.
- **The Fowldex**: numbered entries for every chicken you have owned (abilities, carried genes, parents, obstacles cleared), an ability catalogue with silhouettes for undiscovered ones, field notes, breeds, traits and milestones.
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
- `tools/farmtest.mjs` plays through the first obstacle and an odd job at iPhone size taking screenshots; `tools/playtest.mjs` walks the breeding side.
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
  ui/          screens (course, breed, flock, odd jobs, hatchery, fowldex, show), components, illustrator, hatch sequence
  audio/       tiny synthesised sound effects
```

The farm simulation (`src/farm/sim.ts`) is pure and fixed-step: the same chicken and the same inputs always produce the same outing, so every way past every obstacle is covered by headless tests.
