# FOWL PLAY: notes for contributors and agents

- Run `npm test`, `npm run build` and `npm run e2e` before pushing. CI runs tests and the build on every PR; `main` deploys to GitHub Pages.
- Live: https://scottyfncodes.github.io/FOWL-PLAY/

## Design guardrails

Avoid generic AI-site patterns. Design should always be intentional. Always on purpose.

### Icons & type
- Don't default to Lucide for every icon. Use fewer icons, and pick or draw ones that fit the project.
- No emojis in headings, cards, or button labels.
- No sparkle/AI star icons anywhere.
- Don't default to Inter, Geist, or Space Grotesk. Choose type that fits the project's personality.

### Layout
- No row of 3 identical feature cards with icon + title + one-liner.
- No bento grids of mismatched stat tiles.
- No fake terminal windows or "npx something init" snippets unless the product has a real CLI.
- No placeholder product shots ("screenshot coming soon", gradient boxes in browser chrome). Use real screens or cut the section.

### Color & effects
- No default purple-on-black palette.
- No liquid glass / frosted blur cards over gradient backgrounds.
- No blurred radial gradient orbs as decoration.
- No dot-grid background texture.
- No rainbow-coded cards where each tile gets its own pastel. Color should mean something.

### Motion
- Arrows on buttons only where they mean "go somewhere," no animated arrow nudges.
- Hover effects only on clickable things, and subtle. No lift-and-scale on every card.

### Copy
- No em dashes in UI copy.
- No "It's not X, it's Y" lines.
- No hype phrasing ("blazing fast", "fort-knox secure", "AI magic").
- No made-up stats ("10x", "99.9%", "120+", "∞") unless they're real.

## The game in one breath

One screen, one rule, one button, one score. Before adding anything, ask what it replaces.
- The rule: two halves make a whole. Seven talents, a clutch of exactly four eggs, no percentages, no currency, no second screen to manage.
- What gets past an obstacle lives only in `src/game/obstacles.ts`. Any new way needs a played-through proof in `src/__tests__/farm.test.ts`.
- A stage is one screen (480x340, `src/farm/stages.ts`): bird on the left, golden corn on the right, the puzzle between, nothing off screen and no scrolling. If it needs the text to make sense, redraw it.
- One talent, one material, everywhere: ivy is Climb, soft soil is Dig, a little arch or lily pad is Tiny, water is Swim, a big loose thing is Strong, height is Leap, a thing that will not wait is Fast. Never use one of those as decoration where it does nothing.
- The controls are a stick and JUMP (and SWAP with two birds). No other button.
- Each stage has its own place and time of day (`src/farm/scenery.ts`), and something that happens when it is won. Scenery is flat and unlined; ink lines are for what can be touched.
- `npx vite-node tools/bot.ts` shows what a rules change does to the length of a run.
- The old game's save (`fowlplay.save`) is never read or touched.

## Visual system: the stud book

The app is styled as a page of a breeder's ledger. Keep new UI inside it (tokens and rules live at the top of `src/styles/main.css`).
- Type: Fraunces for names and titles, Atkinson Hyperlegible for reading, Courier Prime for typed facts (labels, counts). Labels are lower case, never letterspaced caps.
- Ink: terracotta only for the button to press; moss only for a talent that counts at the obstacle in hand. Everything else is brown on straw. A tapped bird gets an ink outline.
- A talent is an egg with a drawn mark: solid when whole, half filled when half. Use `token` in `src/ui/tokens.ts`; never invent a second way to show one.
- The pen fits one screen with no scrolling from 320x568 up. The scene gives up height first.
- Lists are ruled ledger rows. Cards are for a bird you are choosing.
