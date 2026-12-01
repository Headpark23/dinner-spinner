# Dinner Spinner homepage and pub fruit-machine redesign

## Intent

Make the app immediately understandable from one home screen. A new user should see what Dinner Spinner does, reach every primary feature in one tap, and recognise the spinner as a modern British pub fruit machine rather than a one-armed bandit.

The approved visual directions are:

- Homepage layout **Option A — Spin first**.
- Spinner **Option 3 — Pub green and brass**.
- The user must be able to choose **time, cost and effort before spinning**.
- Every homepage feature button gets a subtle, high-quality food photograph in its background.
- The homepage Spin button uses a purpose-built fruit-machine cabinet icon, not circular spin arrows.

## Goals

- Add a true home route at `/` with a short description and eight large actions: Spin, Vote, AI Chef, Recipes, Shopping List, Kitchen Pantry, Takeaway and Recipe Boxes.
- Keep Spin visually dominant, Vote clearly second, and the remaining six actions in a two-column tactile grid.
- Make every action readable at a glance and comfortable to tap on a phone.
- Give each action a relevant local food image without reducing text or icon contrast.
- Replace the spinner's side lever with a functional front control deck.
- Restyle the spinner with painted pub green, brass trim, cream reel cards, warm lamps and clear Start/Hold/Nudge controls.
- Put compact time, cost and effort selectors on the spinner page above the machine so the chosen limits are visible before Start.
- Preserve all existing hold, nudge, vote, dietary, pantry and result behaviour while extending cost filtering consistently across every spinner mode.

## Non-goals

- No changes to subscriptions, household syncing, voting rules or recipe data. Existing weighted meal selection remains, with the minimum extension needed to enforce cost limits for built multi-reel and Roast combinations.
- No gambling mechanics, coins, odds, payouts, jackpots or cash language.
- No externally hosted imagery or new image-generation dependency.
- No large redesign of feature screens beyond the homepage, pre-spin controls and reel cabinet.
- No removal of dark mode, keyboard shortcuts or reduced-motion support.

## Anti-goals

- The homepage must not become a generic equal-card dashboard.
- Photography must not make button labels harder to read.
- The fruit machine must not look like a casino slot, mobile gambling app or novelty toy.
- Decorative lamps must not pulse continuously or create distracting motion.
- The new home route must not break existing deep links such as `/spinner`, `/recipes`, `/shopping` or `/tonight`.

## Constraints

- React 19, TypeScript, Tailwind 4 and the existing Dinner context remain in place.
- Fraunces and Instrument Sans remain the type system.
- Use existing local WebP files under `public/photos`; all are already part of the app and avoid new network requests.
- Keep touch targets at least 44 px, keyboard focus visible, and decorative images `alt=""`.
- Honour `prefers-reduced-motion` for reels, lamps and page transitions.
- The core homepage must work at 320 px wide and the Spin action should remain visible without scrolling on a typical 375 × 812 phone.

## Approaches considered

### Homepage structure

1. **Spin first (selected).** One large Spin control, one full-width Vote row and a six-button grid. Best match for the app's primary promise and the user's approved Option A.
2. Equal-access grid. Predictable, but makes secondary utilities compete with Spin.
3. Grouped by task. Teaches the workflow well, but adds labels and density to a screen intended to simplify the app.
4. Plain-language list. Most explicit, but requires excessive scrolling.

### Spinner cabinet

1. Classic red top. Most recognisable, but visually loud and closer to amusement-arcade styling.
2. Modern graphite. Clean and restrained, but weaker British-pub personality.
3. **Pub green and brass (selected).** Painted green cabinet, brass fittings, warm lamps and cream reel cards. Distinctive, food-friendly and clearly pub-inspired.

### Homepage imagery

1. **Low-opacity full-bleed backgrounds (selected).** Each action has a relevant image positioned toward the quiet side of the crop, with a semantic colour wash and solid text scrim. This keeps the button tactile and the image subtle.
2. Side thumbnails. Clearer photographs but makes the controls read like article cards.
3. Photo-free stamped controls. Strong tactility but does not meet the new photography requirement.

### Routing

1. **Add Home as view 8 while keeping existing view IDs (selected).** `/` maps to Home; the existing spinner becomes `/spinner`. This avoids shifting IDs referenced across sync, notifications and components.
2. Repurpose `MachineView` as the homepage. Rejected because it couples navigation and spinner state and makes direct AI Chef/Recipe Box actions awkward.
3. Shift every existing view ID by one. Rejected as unnecessary regression risk.

## Homepage design

### Structure

```text
┌────────────────────────────────────┐
│ Dinner Spinner             Settings│
├────────────────────────────────────┤
│ Make dinner easier.                │
│ Choose, plan and organise dinner…  │
│                                    │
│ ┌────────────────────────────────┐ │
│ │ Spin for dinner      [machine] │ │
│ │ Find tonight's meal            │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ Vote together                 ›│ │
│ └────────────────────────────────┘ │
│ ┌───────────────┐ ┌──────────────┐ │
│ │ AI Chef       │ │ Recipes      │ │
│ └───────────────┘ └──────────────┘ │
│ ┌───────────────┐ ┌──────────────┐ │
│ │ Shopping list │ │ Pantry       │ │
│ └───────────────┘ └──────────────┘ │
│ ┌───────────────┐ ┌──────────────┐ │
│ │ Takeaway      │ │ Recipe boxes │ │
│ └───────────────┘ └──────────────┘ │
└────────────────────────────────────┘
```

- The header wordmark goes to Home.
- The bottom navigation is hidden on Home because the eight destinations are already present. It remains on feature screens.
- The first bottom-navigation item becomes Home and returns to `/`; Spinner and Vote remain part of the Home/Dinner tab group.
- Buttons have a visible pressed depth, a stamped icon plate and a short semantic colour rail. They must not all look identical despite sharing a grid.
- Existing joined/live-vote/vote-news/in-progress banners are not stacked above Home. Active dinner and vote state is condensed into the Spin and Vote buttons as a short status line or badge, keeping the main Spin action above the fold. Full banners remain available on their existing feature screens.

### Image mapping

All images are decorative and receive a low-opacity semantic wash plus a solid/fading text scrim. Final crops may be adjusted during visual QA.

| Action | Local image | Rationale |
|---|---|---|
| Spin | `/photos/w_veg_couscous.webp` | Colourful shared dinner with strong overhead composition |
| Vote | `/photos/w_chicken_fajitas.webp` | Components arranged for people to choose and assemble |
| AI Chef | `/photos/w_beef_wellington.webp` | Recognisable chef technique and premium finish |
| Recipes | `/photos/w_shakshuka.webp` | Appealing home-cooked dish in a pan |
| Shopping List | `/photos/w_biryani.webp` | Ingredient-rich overhead meal with useful negative space |
| Kitchen Pantry | `/photos/w_chana_masala.webp` | Clear store-cupboard-led dish |
| Takeaway | `/photos/w_smash_burger.webp` | Familiar takeaway cue |
| Recipe Boxes | `/photos/w_banh_mi.webp` | Assembled, colourful meal-kit-style presentation |

The background image layer uses `object-fit: cover`, right/centre positioning by action, and approximately 12–22% visible opacity after the colour wash. Text sits on an opaque-to-transparent gradient so WCAG contrast does not depend on the photograph.

### Fruit-machine icon

Create a reusable inline SVG component representing a pub fruit-machine front:

- rounded cabinet silhouette;
- three cream reel windows;
- a thin brass payline;
- three small front-panel buttons;
- no lever and no circular arrows.

Use it in the homepage Spin Start lamp and anywhere the new Home action needs a compact spinner symbol.

### Actions

- **Spin:** `setActiveView(0)` → `/spinner`.
- **Vote:** `setActiveView(3)` → `/tonight`.
- **AI Chef:** open `CupboardSheet` directly from Home in AI mode.
- **Recipes:** `setActiveView(5)` → `/recipes`.
- **Shopping List:** `setActiveView(6)` → `/shopping`.
- **Kitchen Pantry:** open the pantry's default inventory tab with `setActiveView(2)` → `/fridge`.
- **Takeaway:** `setActiveView(1)` → `/takeaway`.
- **Recipe Boxes:** open a dedicated sheet containing `MealKitDealsCard`, rather than making the user hunt through More.

Home owns the two sheets it launches. Existing sheets in Machine and Pantry remain unchanged.

## Spinner design

### Pre-spin choices

Place a compact `PreSpinControls` surface between the mode selector and cabinet. It contains three labelled native selects or select-like controls:

- **Time:** 20 min, 30 min, 1 hour, Any time.
- **Cost:** Use what we have, Up to £5, Up to £10, No limit.
- **Effort:** One pot, Standard, Any effort.

The selected value is visible without opening a sheet. The existing detailed “Narrow it down” sheet can remain available for explanatory text and the use-up switch.

All three controls affect every spinner mode. `A dish` continues to use the existing eligible-pool filtering. For 3-reel, 4-reel and Roast modes, build the feasible combinations allowed by the mode and any held reels, calculate each candidate's missing-ingredient cost with the existing cost engine, and exclude candidates above the selected limit before choosing a result.

If no combination satisfies all selected constraints, use the existing honest-relaxation pattern: select the closest available combination and show a visible message explaining which limit was relaxed. Never silently ignore the chosen budget. Roast keeps its inherent all-day/chef-mode requirements visible when that mode is selected, while its cost limit remains fully selectable and enforced.

### Cabinet

- Fixed painted pub green shell with brass outer trim and a cream-on-green marquee.
- Warm static bulbs around the marquee; only the Start press and result may animate.
- Small information meters show real state only: eligible dishes, nudges remaining and the chosen time.
- Cream reel cards sit behind convex dark glass with a brass frame and a tomato payline.
- Remove the side lever and all `leverPulled` state.
- The front control deck contains functional Hold/Nudge controls and a large cream Start button.
- Do not use cash, win, payout, jackpot or odds language. Preferred copy: “House choice”, “Ready”, “Start”, “Hold”, “Nudge”, “Kitchen open”.

### Reel behaviour

- **A dish:** three visible meal cards create the machine rhythm. The centre card is the selected dish; left and right cards are adjacent alternatives at reduced contrast. The payline/brackets clearly mark the centre as the result. Nudge advances to the next eligible dish. Start spins.
- **3/4-reel and Roast:** each reel remains a functional meal component. Every reel gets its Hold button and small Nudge control aligned beneath it; Start spins every unheld reel.
- Multi-reel Start and Nudge only choose combinations within the selected cost limit when at least one valid combination exists. Held reels constrain the candidate set before the cost check. If holds make the budget impossible, explain that the held choices exceed the limit and offer a clear way to release holds or accept the closest result.
- Retain keyboard shortcuts: Space = Start, N = Nudge, 1–4 = Hold, M = sound.
- Retain the existing reduced-motion fallback and result/confetti rules.

## Navigation and URLs

- Add view 8: Home, path `/`.
- Change view 0 path from `/` to `/spinner`.
- Preserve the `?view=spinner` and `?view=machine` aliases.
- `viewFromPath('/')` returns Home; unknown paths still fall back to Home.
- The Cabinet header wordmark goes Home.
- The new Home bottom-nav item goes Home; views 0, 3 and 8 share the Home/Dinner tab grouping.
- Direct links to all existing feature paths continue working.

## Accessibility

- All homepage buttons have an explicit accessible name independent of background imagery.
- Decorative photographs and reel-neighbour images use empty alt text.
- Selects have visible labels and programmatic labels.
- Start, Hold and Nudge retain pressed/disabled states and at least 44 px targets.
- Machine lamps never carry meaning by colour alone; labels and counts remain visible.
- Focus rings must remain visible across green, brass, cream and photographic backgrounds.
- Motion is user-triggered and removed under `prefers-reduced-motion`.

## Responsive behaviour

- At 320–760 px, Home is a single app column; the secondary action grid stays two columns down to 320 px with shorter descriptions if needed.
- At desktop widths, preserve the current centred app column and Tonight companion panel on feature screens. Home may use the same companion column only if it does not duplicate the primary actions.
- Pre-spin selects use a three-column row at 390 px and above; below that they wrap as two plus one without horizontal scrolling.
- The fruit-machine cabinet never exceeds the app column and its controls remain legible at 320 px.

## Performance

- Reuse compressed local WebP assets; no network fetches.
- Homepage images are fixed known assets and can be preloaded/eager because they are immediately visible; use `decoding="async"` and avoid layout shift with absolute image layers.
- Do not add a new animation or image dependency.

## Verification

- Add navigation tests for `/`, `/spinner` and browser back/forward mapping.
- Add component tests for the eight Home actions and direct sheet opening.
- Add tests that pre-spin time, cost and effort changes update context before Start.
- Add combination-engine tests proving `free`, `£5`, `£10` and unlimited cost rules are applied to 3-reel, 4-reel and Roast candidates, including held-reel and no-valid-combination fallbacks.
- Add a regression test that the side lever is absent and Start invokes the existing spin handler.
- Add tests for Hold/Nudge controls in single and multi-reel modes.
- Run `npm test`, `npm run lint` and `npm run build`.
- Visually verify Home and Spinner at 320 × 700, 375 × 812, 540 × 900 and desktop; check light/dark themes, keyboard focus and reduced motion.

## Builder decisions left open

- Exact photo crop/position and wash opacity per button, chosen during screenshot review while preserving text contrast.
- Whether the pre-spin controls use native `<select>` styling or the existing segmented component at widths where it fits; native selects are preferred for compactness.
- Exact lamp count and brass bevel values, provided the selected pub-green material direction remains intact.
