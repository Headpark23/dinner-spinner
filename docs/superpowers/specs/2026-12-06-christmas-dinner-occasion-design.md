# Christmas Dinner & Occasion Planner Design

**Date:** 2026-12-06  
**Status:** Draft for approval  
**Selected Approach:** Approach A — Reusable Occasion Engine with Christmas Dinner as first flagship launch

---

## 1. Intent & Why

Cooking Christmas dinner is the highest-stakes meal of the year: oven bottlenecks, dry turkey, forgotten trimmings, and a huge supermarket bill. Dinner Spinner already helps households decide what to eat, manage a shopping list, run timed cooking steps, and claim UK grocery cashback — extending it with a chef-backed **Christmas Dinner Planner** solves the biggest seasonal dinner headache while laying down a clean **Occasions Engine** so future events (House Party, Sunday Roast, Summer BBQ, Easter, New Year's Eve, Date Night) can ship as data packs with zero UI rewrite.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Top 20 Chefs Knowledge Base:** Curated, practical Christmas dinner tips researched from 20 renowned chefs, filterable by stage/dish (Centrepiece, Roasties, Veg & Sides, Gravy & Sauces, Prep Ahead, Leftovers & Pudding) and searchable.
- **Dynamic Backwards Countdown Timeline:** User picks centrepiece (Whole Turkey, Turkey Crown, Roast Beef, Glazed Gammon, or Plant-Based Wellington), guest count (2–16), and target serving time (e.g. `14:00`). The engine computes:
  - **Prep-ahead schedule** (1–2 weeks before, Dec 22 shopping deadline, Christmas Eve prep).
  - **Christmas Day minute-by-minute schedule** anchored backwards from serving time, incorporating bird/joint weight scaling, resting time (to free the oven for roasties), and live check-off progress persisted in `localStorage`.
  - **Step alerts** using Dinner Spinner's existing `stepDelays` / `showStepNotification` (`src/utils/stepAlerts.ts`).
- **Scaled Shopping List + One-Tap Sync:** Quantities scale automatically with guest count and chosen centrepiece, grouped by supermarket aisle (Butcher/Main, Veg & Produce, Dairy & Fats, Pantry & Seasoning, Baking & Pudding, Drinks & Foil). One-tap **Add to Shopping List** pushes items straight into `DinnerContext.addShoppingItems(..., 'Christmas Dinner')`.
- **UK Cashback Savings Hub:**
  - Live item matching against `/api/cashback-offers` via existing `matchOffersToList` (`src/utils/matchOffersToList.js`) for the generated Christmas list, displaying total matched £ savings and per-item cashback badges (`CashbackOfferSheet`).
  - Actionable **Christmas Cashback Stack** using existing `AFFILIATE_PLATFORMS` (`src/config/affiliateConfig.js`): JamDoughnut instant supermarket gift-card cashback (2–5% off the whole shop), Shopmium & CheckoutSmart live item claims, GreenJinn / TopCashback Snap & Save / Quidco ClickSnap checks, and Shoppix / Storewards receipt uploads.
- **Reusable Occasion Architecture:** Every view, timeline calculator, scaler, and cashback hook operates on a generic `OccasionPack` type so adding future occasions requires only adding a new pack file and registering it.

### Non-Goals
- Replacing or altering the 8 approved `HOME_ACTIONS` tiles (protected by `homeActions.test.ts`).
- Building a separate payment/checkout flow or scraping live supermarket prices.
- Shipping empty "coming soon" stubs for other occasions inside the December release.

### Anti-Goals
- Generic, unattributed filler tips — every tip must be a concrete, actionable technique from a real chef.
- Static hardcoded timings that ignore guest count, centrepiece choice, or serving time.
- Disconnected shopping list that does not sync with Dinner Spinner's existing `shoppingList` and `CashbackRadar`.

---

## 3. Approaches Considered

| Approach | Summary | Tradeoff |
|---|---|---|
| **A (Selected)** | **Reusable Occasion Engine + Christmas Dinner first.** Generic `OccasionPack` types, timeline/scaling utilities, and `OccasionPlannerView` populated with `christmasPack` at `/christmas`. | ~20% extra upfront modelling, zero rewrite when adding Party, Sunday Roast, BBQ, Easter, or NYE later. |
| **B** | Standalone hardcoded `/christmas` component. | Slightly faster today, requires duplicating or refactoring UI/logic for every future occasion. |
| **C** | Full `/occasions` hub on Day 1 with stubbed future events. | Dilutes the seasonal Christmas experience with unfinished tiles. |

---

## 4. Architecture & Codebase Integration

### Navigation & Entry Points
- `src/utils/navigation.ts`: Add `CHRISTMAS_VIEW = 10`, path `'/christmas'`, query aliases `'christmas' | 'xmas' | '10'`, label `'Christmas'`.
- `src/utils/appShell.ts`: Map `10: 'more'` in `TAB_OF_VIEW`.
- `src/components/views/HomeView.tsx`: Add a prominent, festive **Christmas Dinner Planner** spotlight card directly below the Spin/Vote hero (separate from `HOME_ACTIONS`, preserving `homeActions.test.ts` verbatim).
- `src/components/views/MoreView.tsx`: Add a **Christmas Dinner** row in `toolRows` pointing to `setActiveView(10)`.
- `src/App.tsx`: Render `<OccasionView occasionId="christmas" />` when `activeView === 10`.

### Data Model (`src/types/occasion.ts`)
- `OccasionPack`: `id`, `title`, `subtitle`, `badge`, `heroPhoto`, `defaultGuests`, `minGuests`, `maxGuests`, `defaultServeTime`, `centrepieces`, `prepAheadPhases`, `daySteps`, `chefTips`, `shoppingItems`, `cashbackStack`, `leftoverIdeas`.
- `OccasionCentrepiece`: `id`, `name`, `tagline`, `dietTag` (`'meat' | 'vegetarian' | 'vegan'`), `weightKgPerGuest`, `minWeightKg`, `cookMinsPerKg`, `baseCookMins`, `restMins`, `ovenTempC`, `probeTargetC`, `extraShoppingItems`.
- `OccasionDayStep`: `id`, `title`, `detail`, `offsetFromServeMins` (or `'centrepiece-in' | 'centrepiece-out'` dynamic anchor so roast time scales automatically with guest count and centrepiece!), `category`, `chefCredit?`, `centrepieceIds?`.
- `OccasionChefTip`: `id`, `chef`, `specialty`, `category` (`'centrepiece' | 'roasties' | 'sides' | 'gravy' | 'prep' | 'leftovers'`), `headline`, `tip`, `appliesToStepId?`.
- `OccasionShoppingItem`: `id`, `name`, `aisle`, `baseQty`, `unit`, `perGuests` (scales cleanly, e.g. `150g` per guest or `1 jar` per 6 guests), `estimatedGbp`, `cashbackHint?`, `centrepieceIds?`.

### Pure Engine (`src/utils/occasionEngine.ts` + unit tests)
- `calculateCentrepieceTiming(centrepiece, guests)`: computes recommended weight (kg), total cook time (rounded to nearest 5 mins), and resting window.
- `buildOccasionTimeline(pack, centrepieceId, guests, serveTime)`: computes exact `HH:MM` wall-clock timestamps for every Christmas Day step (handling oven-in, foil-off/baste, meat-out-to-rest, roasties-in at higher temp, veg/gravy finish, carve & serve), sorted chronologically and compatible with `stepDelays()` in `src/utils/stepAlerts.ts`.
- `buildOccasionShoppingList(pack, centrepieceId, guests)`: merges shared + centrepiece-specific items, scales quantities cleanly for `guests`, computes estimated basket cost in GBP, and formats `ShoppingInput[]` ready for `addShoppingItems`.

### Top 20 Chefs Included (`src/data/occasions/christmas.ts`)
1. **Gordon Ramsay** — Herb butter under turkey skin, 1-hour foil rest, wine-deglazed pan-juice gravy
2. **Jamie Oliver** — Make-ahead roasted-wing gravy frozen weeks early; stuffing under breast skin + crispy stuffing balls
3. **Mary Berry** — Minute-by-minute prep timetable; Christmas Eve red cabbage, cranberry sauce & parboiled spuds
4. **Nigella Lawson** — Stress-free make-ahead/freezable bread sauce; spiced port red cabbage; chestnuts & pancetta sprouts
5. **Delia Smith** — Loose foil tent + streaky bacon over breast; room-temp stuffing safety; egg-bound vs crumbly stuffing
6. **Heston Blumenthal** — Low-and-slow roast + 250°C final blast; butter-glazed carrots (no boiling); steam-dried ultra-crisp roasties
7. **Rick Stein** — Overnight aromatic salt-sugar brine; Dec 22 non-perishable shopping deadline; "don't overcook it"
8. **Tom Kerridge** — Upside-down turkey start so juices run into breast; gentle-simmer roasties; hot-honey pigs in blankets
9. **James Martin** — Cold-water parboil + vigorous pan shake; take meat out 1 hr early so oven isn't overloaded; hot beef dripping/butter/oil
10. **Marcus Wareing** — Christmas Eve heavy peeling & chopping ("chill zone"); sprouts elevated with flaked almonds & pomegranate
11. **Angela Hartnett** — "Less is more" menu discipline (skip 12 unwanted sides and experimental recipes on the big day)
12. **Raymond Blanc** — Smaller bird (4–5kg) stays tender; digital probe accuracy (65°C breast / 70°C thigh)
13. **Michel Roux Jr.** — Overnight uncovered fridge-dried parboiled potatoes; ask guests to bring a course instead of gifts
14. **Yotam Ottolenghi** — Alternative/smaller centrepieces or veg showstoppers; warm Middle Eastern spices (ras el hanout, maple-thyme) & pomegranate
15. **J. Kenji López-Alt** — Dry-brine uncovered in fridge 24–48h; alkaline (baking soda) parboil for ultra-crisp roasties; reverse sear for beef
16. **Samin Nosrat** — Cut rich/beige plate fatigue with bright acid (salsa verde, crème fraîche mash, vinegar-soaked dried fruit)
17. **Marco Pierre White** — Deconstruct crown/legs for even cooking; clarified butter + chicken stock cube in hot potato tray, don't disturb
18. **Ainsley Harriott** — Fail-safe prep-ahead strategy so the host joins guests; spiced Boxing Day bubble & squeak + Christmas pudding snow dome
19. **Nadiya Hussain** — Bold spice twists on sprouts & festive bakes; joyful low-stress family cooking
20. **Paul Hollywood** — Overnight cognac/citrus fruit soak for puddings; hot-water crust layered Boxing Day leftovers pie

### UI Experience (`src/components/views/OccasionView.tsx`)
Matches Dinner Spinner's warm editorial design system (`bg-paper`, `bg-card`, `font-display`, `tomato` / `sage` / `saffron` accents):
1. **Festive Header & Config Bar:** Centrepiece selector pills, Guest count stepper (`2–16`), Serve time picker (`12:00`–`19:00`), live summary pills (e.g. `4.5 kg turkey · 2h 30m cook · 1h rest · £68 est.`).
2. **4 Clean Sub-Tabs:**
   - **Timings:** Prep-ahead collapsible checklist (Weeks before / Dec 22 / Christmas Eve) + live Christmas Day backwards timeline with checkboxes, chef-tip callouts inline, and a **"Turn on step alerts"** toggle wired to `stepAlerts.ts`.
   - **Top 20 Chefs:** Filter chips by category (`All`, `Centrepiece`, `Roasties`, `Veg & Sides`, `Gravy`, `Prep Ahead`, `Leftovers`) + search box, showing chef cards with signature technique and why it works.
   - **Shopping List:** Scaled aisle-grouped checklist with estimated cost, live cashback badges on matched items, **"Add all to Shopping List"** button (calls `addShoppingItems`), and individual item add buttons.
   - **Cashback:** Live matched offers summary (reusing `/api/cashback-offers` + `matchOffersToList` + `CashbackOfferSheet`) + the **Christmas Cashback Stack** calculator (showing estimated extra £ savings by combining JamDoughnut instant supermarket gift cards with Shopmium, CheckoutSmart, GreenJinn, TopCashback Snap & Save, Quidco ClickSnap, Shoppix & Storewards).

---

## 5. Future Occasions Roadmap (Unlocked by Approach A)

Once Christmas Dinner is live and proven, we can add an `/occasions` directory and drop in new `OccasionPack` modules without touching the engine or UI shell:
1. **House Party / Grazing & Buffet** (finger food, batch cocktails/mocktails, cold-prep timeline, supermarket party-food cashback)
2. **Classic Sunday Roast** (beef/chicken/lamb/nut roast, Yorkshire pudding timing, gravy & roasties)
3. **Summer BBQ & Garden Party** (marinating prep-ahead, grill-order timeline, sides & drinks scaling)
4. **Easter Sunday Feast** (roast lamb, spring veg, hot cross buns & simnel baking)
5. **New Year's Eve Dinner / Canapés** (multi-course or grazing table timed for midnight)
6. **Date Night In** (3-course restaurant-at-home timeline for 2)
7. **Kids' Birthday Party** (allergen-friendly party table, prep-ahead bakes, budget basket)
8. **Big Match / Movie Night** (wings, nachos, loaded fries, halftime oven timing)

---

## 6. Verification Plan
- Unit tests in `src/utils/occasionEngine.test.ts` (registered in `package.json` `test` script): weight/cook-time math, backwards timeline timestamps & ordering, shopping list scaling, and 20-chef data integrity.
- Update `src/utils/navigation.test.ts` for `/christmas` route and `viewLabel(10)`.
- Run `npm run lint` (`tsc --noEmit`), `npm test`, and `npm run build` to verify zero TypeScript, test, or bundle errors.
