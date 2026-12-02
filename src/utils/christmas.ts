/**
 * Christmas dinner timings. You say what you're having and when you want to sit down; this works backwards
 * from that moment and gives every job a clock time: when the bird comes out of the fridge, when the oven goes
 * on, when the potatoes are parboiled, when the oven goes up for the crispy things, when the gravy starts.
 *
 * Assumes one ordinary home oven. The main roasts at its own temperature; when it comes out to rest, the oven
 * goes up for the roasties, pigs in blankets and stuffing. Anything that needs longer than the rest goes in
 * alongside the main on the top shelf first. Times are rounded down to five minutes, so you're never late.
 *
 * Cooking times follow common UK guidance (British Turkey, FSA defrosting). They are a plan, not a probe:
 * every meat step says to check it is cooked through.
 */

export type MainId = 'turkey' | 'chicken' | 'beef' | 'lamb' | 'gammon' | 'nutroast';
export type Doneness = 'rare' | 'medium' | 'well';
export type SideId =
  | 'roast-potatoes'
  | 'parsnips'
  | 'pigs-in-blankets'
  | 'stuffing'
  | 'yorkshires'
  | 'cauli-cheese'
  | 'sprouts'
  | 'carrots'
  | 'red-cabbage'
  | 'bread-sauce'
  | 'gravy'
  | 'pudding';

export interface ChristmasInput {
  /** YYYY-MM-DD, the day you eat. */
  date: string;
  /** HH:MM, when the plates go on the table. */
  serveTime: string;
  main: MainId;
  /** Weight in kg (ignored for the nut roast). */
  weightKg: number;
  doneness?: Doneness;
  /** Turkey or other meat that starts frozen: adds a fridge-defrost start time. */
  frozen?: boolean;
  /** The pack says a different roasting time: use these minutes instead of the worked-out time. */
  roastMinutesOverride?: number;
  sides: SideId[];
}

export type StepKind = 'prep' | 'oven' | 'hob' | 'heat' | 'rest' | 'serve';

export interface ChristmasStep {
  id: string;
  at: Date;
  label: string;
  detail?: string;
  kind: StepKind;
}

export interface ChristmasPlan {
  steps: ChristmasStep[];
  /** Jobs for the day (or evening) before, untimed. */
  dayBefore: string[];
  /** When a frozen main must go into the fridge to thaw. */
  defrostFrom?: Date;
  /** Roasting time in minutes and resting time for the main, shown on the summary. */
  roastMinutes: number;
  restMinutes: number;
  warnings: string[];
}

interface MainSpec {
  label: string;
  short: string;
  /** Oven temperature, conventional and fan. */
  temp: [number, number];
  minutes: (kg: number, doneness: Doneness) => number;
  rest: number;
  /** Minutes out of the fridge before cooking. */
  outOfFridge: number;
  weighs: boolean;
  /** Typical weight in kg for a given number of people. */
  perPersonKg: number;
  check: string;
}

export const MAINS: Record<MainId, MainSpec> = {
  turkey: {
    label: 'Whole turkey',
    short: 'turkey',
    temp: [190, 170],
    // British Turkey: 20 min per kg, plus 70 min under 4kg or 90 min over 4kg.
    minutes: (kg) => Math.round(20 * kg + (kg < 4 ? 70 : 90)),
    rest: 45,
    outOfFridge: 60,
    weighs: true,
    perPersonKg: 0.6,
    check: 'Check the thickest part of the thigh: juices run clear and a probe reads 75°C.',
  },
  chicken: {
    label: 'Roast chicken',
    short: 'chicken',
    temp: [190, 170],
    // 20 min per 450g plus 20 min.
    minutes: (kg) => Math.round((kg / 0.45) * 20 + 20),
    rest: 15,
    outOfFridge: 30,
    weighs: true,
    perPersonKg: 0.4,
    check: 'Juices from the thigh should run clear, no pink.',
  },
  beef: {
    label: 'Rib or sirloin of beef',
    short: 'beef',
    temp: [180, 160],
    // 20 min at 220°C to brown, then per 450g: rare 10, medium 15, well done 20.
    minutes: (kg, d) => Math.round(20 + (kg / 0.45) * (d === 'rare' ? 10 : d === 'well' ? 20 : 15)),
    rest: 30,
    outOfFridge: 60,
    weighs: true,
    perPersonKg: 0.3,
    check: 'A probe in the middle reads about 50°C rare, 60°C medium, 70°C well done (it climbs a few degrees while resting).',
  },
  lamb: {
    label: 'Leg of lamb',
    short: 'lamb',
    temp: [180, 160],
    // 20 min per 500g plus 20 min (pink in the middle); a bit longer well done.
    minutes: (kg, d) => Math.round((kg / 0.5) * (d === 'well' ? 25 : 20) + 20),
    rest: 20,
    outOfFridge: 45,
    weighs: true,
    perPersonKg: 0.35,
    check: 'A probe in the thickest part reads about 60°C for pink, 70°C for well done.',
  },
  gammon: {
    label: 'Glazed gammon',
    short: 'gammon',
    temp: [200, 180],
    // Simmer 20 min per 450g plus 20 min, then 30 min in the oven to glaze (glaze counted separately).
    minutes: (kg) => Math.round((kg / 0.45) * 20 + 20),
    rest: 15,
    outOfFridge: 0,
    weighs: true,
    perPersonKg: 0.25,
    check: 'Cooked gammon reads 70°C in the middle.',
  },
  nutroast: {
    label: 'Nut roast or veggie wellington',
    short: 'nut roast',
    temp: [200, 180],
    minutes: () => 50,
    rest: 10,
    outOfFridge: 0,
    weighs: false,
    perPersonKg: 0,
    check: 'Piping hot all the way through, and golden on top.',
  },
};

/** The order mains are offered in. */
export const MAIN_ORDER: MainId[] = ['turkey', 'chicken', 'beef', 'lamb', 'gammon', 'nutroast'];

interface SideSpec {
  label: string;
  /** Uses the oven after the main comes out (temperature in °C conventional). */
  ovenMinutes?: number;
  ovenTemp?: number;
  dayBefore?: string;
}

export const SIDES: Record<SideId, SideSpec> = {
  'roast-potatoes': { label: 'Roast potatoes', ovenMinutes: 60, ovenTemp: 200, dayBefore: 'Peel and chunk the potatoes; keep them covered in cold water in the fridge.' },
  parsnips: { label: 'Honey-roast parsnips', ovenMinutes: 40, ovenTemp: 200, dayBefore: 'Peel and quarter the parsnips.' },
  'pigs-in-blankets': { label: 'Pigs in blankets', ovenMinutes: 35, ovenTemp: 200, dayBefore: 'Wrap the pigs in blankets and keep them covered in the fridge.' },
  stuffing: { label: 'Stuffing', ovenMinutes: 35, ovenTemp: 200, dayBefore: 'Make the stuffing and roll it into balls or press into a dish.' },
  yorkshires: { label: 'Yorkshire puddings', ovenMinutes: 20, ovenTemp: 220, dayBefore: 'Make the Yorkshire batter and rest it in the fridge.' },
  'cauli-cheese': { label: 'Cauliflower cheese', ovenMinutes: 30, ovenTemp: 200, dayBefore: 'Assemble the cauliflower cheese, cover and chill.' },
  sprouts: { label: 'Sprouts', dayBefore: 'Trim the sprouts.' },
  carrots: { label: 'Carrots', dayBefore: 'Peel and slice the carrots.' },
  'red-cabbage': { label: 'Braised red cabbage', dayBefore: 'Braise the red cabbage. It’s better made a day ahead; just reheat.' },
  'bread-sauce': { label: 'Bread sauce' },
  gravy: { label: 'Gravy' },
  pudding: { label: 'Christmas pudding' },
};

export const SIDE_ORDER: SideId[] = [
  'roast-potatoes',
  'pigs-in-blankets',
  'stuffing',
  'parsnips',
  'sprouts',
  'carrots',
  'gravy',
  'yorkshires',
  'cauli-cheese',
  'red-cabbage',
  'bread-sauce',
  'pudding',
];

export const DEFAULT_SIDES: SideId[] = ['roast-potatoes', 'pigs-in-blankets', 'stuffing', 'parsnips', 'sprouts', 'carrots', 'gravy'];

const MIN = 60_000;

/** Rounds down to the five minutes before, so a step is never later than it should be. */
const floor5 = (d: Date) => {
  const out = new Date(d);
  out.setSeconds(0, 0);
  out.setMinutes(out.getMinutes() - (out.getMinutes() % 5));
  return out;
};

const minus = (d: Date, minutes: number) => floor5(new Date(d.getTime() - minutes * MIN));

const fan = (c: number) => `${c}°C (fan ${c - 20}°C)`;

export const formatClock = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export const formatDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
};

/** The weight that comfortably feeds this many people (with a little left over), to the nearest half kilo. */
export function suggestedWeight(main: MainId, people: number): number {
  const spec = MAINS[main];
  if (!spec.weighs) return 0;
  const kg = Math.max(1, people) * spec.perPersonKg;
  return Math.max(1, Math.round(kg * 2) / 2);
}

/** The serve time as a Date on the chosen day (local time). */
export function serveDate(input: Pick<ChristmasInput, 'date' | 'serveTime'>): Date {
  const [y, mo, d] = input.date.split('-').map(Number);
  const [h, m] = input.serveTime.split(':').map(Number);
  return new Date(y, mo - 1, d, h || 0, m || 0, 0, 0);
}

/** Christmas Day this year as YYYY-MM-DD. */
export const christmasDay = (now: Date = new Date()) => `${now.getFullYear()}-12-25`;

/** The Christmas planner is a December feature. */
export const isChristmasSeason = (now: Date = new Date()) => now.getMonth() === 11;

export function planChristmas(input: ChristmasInput): ChristmasPlan {
  const spec = MAINS[input.main];
  const doneness = input.doneness ?? 'medium';
  const kg = spec.weighs ? Math.max(0.5, input.weightKg || 0) : 0;
  const serve = serveDate(input);
  const sides = new Set(input.sides);
  const steps: ChristmasStep[] = [];
  const warnings: string[] = [];
  const dayBefore: string[] = [];
  const add = (id: string, at: Date, kind: StepKind, label: string, detail?: string) =>
    steps.push({ id, at: floor5(at), kind, label, detail });

  const worked = spec.minutes(kg, doneness);
  const roastMinutes =
    input.roastMinutesOverride && input.roastMinutesOverride > 0 ? Math.round(input.roastMinutesOverride) : worked;
  const restMinutes = spec.rest;

  // The main comes out to rest, then is carved just before serving.
  const carveAt = minus(serve, 10);
  const mainOut = minus(serve, restMinutes);
  let mainIn: Date;
  const name = spec.short;

  if (input.main === 'gammon') {
    // Simmer on the hob, then glaze in the oven for the last 30 minutes before resting.
    const glazeIn = minus(mainOut, 30);
    const simmerFrom = minus(glazeIn, roastMinutes);
    mainIn = glazeIn;
    add('main-simmer', simmerFrom, 'hob', 'Put the gammon on to simmer', `Cover with cold water, bring to the boil, then simmer gently for ${formatDuration(roastMinutes)}.`);
    add('preheat', minus(glazeIn, 20), 'heat', `Oven on to ${fan(spec.temp[0])}`);
    add('main-in', glazeIn, 'oven', 'Lift out the gammon, score the fat, glaze and roast', `30 min in the oven until sticky. ${spec.check}`);
  } else {
    mainIn = minus(mainOut, roastMinutes);
    if (spec.outOfFridge > 0) {
      add('main-out-fridge', minus(mainIn, spec.outOfFridge), 'prep', `Take the ${name} out of the fridge`, 'Cooks more evenly from room temperature. Pat dry and season.');
    }
    if (input.main === 'beef') {
      add('preheat', minus(mainIn, 20), 'heat', `Oven on to ${fan(220)}`);
      add('main-in', mainIn, 'oven', 'Beef in the oven', `20 min to brown at ${fan(220)}, then turn down to ${fan(spec.temp[0])}.`);
      add('main-down', new Date(mainIn.getTime() + 20 * MIN), 'heat', `Turn the oven down to ${fan(spec.temp[0])}`);
    } else {
      add('preheat', minus(mainIn, 20), 'heat', `Oven on to ${fan(spec.temp[0])}`);
      const cover = input.main === 'turkey' ? ' Cover loosely with foil; take the foil off for the last 45 min to brown.' : '';
      add('main-in', mainIn, 'oven', `${capital(name)} in the oven`, `About ${formatDuration(roastMinutes)} at ${fan(spec.temp[0])}.${cover}`);
      if (input.main === 'turkey' && roastMinutes > 120) {
        add('main-baste', new Date(mainIn.getTime() + Math.round(roastMinutes / 2) * MIN), 'oven', 'Baste the turkey', 'Spoon the juices over; it keeps the breast moist.');
      }
    }
  }
  add('main-rest', mainOut, 'rest', `${capital(name)} out to rest`, `${spec.check} Cover with foil and a clean tea towel; it rests for ${formatDuration(restMinutes)}.`);

  if (input.frozen && spec.weighs) {
    // FSA: thaw in the fridge, allowing 10 to 12 hours per kg. Plan on 12.
    const hours = Math.ceil(12 * kg);
    const defrostFrom = new Date(mainIn.getTime() - hours * 60 * MIN - spec.outOfFridge * MIN);
    dayBefore.unshift(`Frozen ${name}: start thawing it in the fridge (at 4°C or below) by ${defrostFrom.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. Allow 10–12 hours per kg.`);
    return finish({ defrostFrom });
  }
  return finish({});

  function finish(extra: { defrostFrom?: Date }): ChristmasPlan {
    // --- Oven sides. After the main comes out the oven goes up; longer jobs start alongside the main. ---
    const ovenSides = SIDE_ORDER.filter((s) => sides.has(s) && SIDES[s].ovenMinutes);
    const hotTemp = ovenSides.some((s) => SIDES[s].ovenTemp === 200) ? 200 : 220;
    const hasOvenAfter = ovenSides.length > 0 && input.main !== 'gammon' && input.main !== 'nutroast';
    if (hasOvenAfter) {
      add('oven-up', mainOut, 'heat', `Turn the oven up to ${fan(hotTemp)}`, `The ${name} is out, so the oven is free for the crispy things.`);
    }

    for (const id of ovenSides) {
      const side = SIDES[id];
      if (id === 'yorkshires') continue; // handled below: they need the hottest oven at the very end
      const inAt = minus(serve, side.ovenMinutes!);
      const shareNote =
        hasOvenAfter && inAt < mainOut
          ? ` Goes in alongside the ${name} on the top shelf; it crisps up once the oven goes up.`
          : '';
      if (id === 'roast-potatoes') {
        add('potatoes-parboil', minus(inAt, 25), 'hob', 'Parboil the potatoes', 'Salted boiling water for 10 min, drain, steam dry for 5 min, then shake to rough up the edges.');
        add('potatoes-fat', minus(inAt, 10), 'oven', 'Roasting tin with fat into the oven to heat', 'Goose fat, beef dripping or oil, about 1cm deep. It should sizzle when the potatoes go in.');
        add('potatoes-in', inAt, 'oven', 'Potatoes into the hot fat', `About ${formatDuration(side.ovenMinutes!)}; turn them halfway.${shareNote}`);
        add('potatoes-turn', minus(serve, 30), 'oven', 'Turn the roast potatoes');
      } else if (id === 'parsnips') {
        add('parsnips-in', inAt, 'oven', 'Parsnips in the oven', `Toss in oil, roast ${formatDuration(side.ovenMinutes!)}. Drizzle with honey for the last 10 min.${shareNote}`);
        add('parsnips-honey', minus(serve, 10), 'oven', 'Honey over the parsnips');
      } else if (id === 'cauli-cheese') {
        add('cauli-in', inAt, 'oven', 'Cauliflower cheese in the oven', `${formatDuration(side.ovenMinutes!)} until bubbling.${shareNote}`);
      } else {
        add(`${id}-in`, inAt, 'oven', `${side.label} in the oven`, `About ${formatDuration(side.ovenMinutes!)}.${shareNote}`);
      }
    }

    if (sides.has('yorkshires')) {
      const inAt = minus(serve, 20);
      add('yorkies-oven', minus(inAt, 10), 'heat', `Turn the oven up to ${fan(220)}, oil in the Yorkshire tin`, 'Put the tin on the top shelf for 10 min so the oil is smoking hot; move anything else down.');
      add('yorkies-in', inAt, 'oven', 'Yorkshire batter into the tin', '20 min. Don’t open the door.');
    }

    // --- Hob and sauces. ---
    if (sides.has('sprouts')) add('sprouts-on', minus(serve, 10), 'hob', 'Sprouts on', 'Boil or steam 6–8 min until just tender; toss in butter (and bacon if you like).');
    if (sides.has('carrots')) add('carrots-on', minus(serve, 15), 'hob', 'Carrots on', 'Boil or steam 10–12 min; butter and a pinch of pepper.');
    if (sides.has('red-cabbage')) add('cabbage-warm', minus(serve, 20), 'hob', 'Reheat the red cabbage', 'Low heat with a lid, stirring now and then.');
    if (sides.has('bread-sauce')) {
      add('bread-sauce-infuse', minus(serve, 45), 'hob', 'Bread sauce: infuse the milk', 'Warm milk with an onion studded with cloves and a bay leaf, then leave off the heat.');
      add('bread-sauce-finish', minus(serve, 10), 'hob', 'Finish the bread sauce', 'Fish out the onion, stir in breadcrumbs and butter, season, keep warm.');
    }
    if (sides.has('gravy')) {
      const gravyAt = input.main === 'gammon' || input.main === 'nutroast' ? minus(serve, 20) : new Date(mainOut.getTime() + 5 * MIN);
      add('gravy', gravyAt, 'hob', 'Make the gravy', input.main === 'nutroast' || input.main === 'gammon' ? 'Stock, a splash of wine, thicken and simmer 10 min.' : 'Roasting tin on the hob: stir in flour, add stock and the resting juices, simmer 10 min.');
    }

    add('carve', carveAt, 'prep', input.main === 'nutroast' ? 'Slice the nut roast' : `Carve the ${name}`, 'Warm the plates in the bottom of the oven or with hot water.');
    add('serve', serve, 'serve', 'Dinner is served', 'Sit down. Crackers. You did it.');

    if (sides.has('pudding')) {
      add('pudding', serve, 'hob', 'Christmas pudding on to steam', 'Steam 1 hour so it’s ready after the main (or microwave per the pack just before).');
      dayBefore.push('Make the brandy butter or custard for the pudding.');
    }

    for (const id of SIDE_ORDER) if (sides.has(id) && SIDES[id].dayBefore) dayBefore.push(SIDES[id].dayBefore!);
    if (sides.has('gravy') && input.main === 'turkey') dayBefore.push('Optional: make gravy stock from the turkey giblets.');
    dayBefore.push('Check the bird or joint fits in the oven, and that you have foil, a roasting tin and a timer.');

    steps.sort((a, b) => a.at.getTime() - b.at.getTime() || order(a) - order(b));

    // --- Warnings. ---
    const first = steps[0];
    if (first && first.at.getHours() < 7 && first.at.toDateString() === serve.toDateString()) {
      warnings.push(`An early start: the first job is at ${formatClock(first.at)}. A later dinner or a smaller ${name} would push it back.`);
    }
    if (first && first.at.toDateString() !== serve.toDateString()) {
      warnings.push(`The first job is the day before, at ${formatClock(first.at)}. Try a later dinner or a smaller ${name}.`);
    }
    const inOven = ovenSides.filter((s) => s !== 'yorkshires' && minus(serve, SIDES[s].ovenMinutes!) < mainOut).length;
    if (hasOvenAfter && inOven >= 3) {
      warnings.push(`The oven is crowded before the ${name} comes out. Consider cooking the stuffing ahead and reheating it, or a second shelf.`);
    }
    if (input.roastMinutesOverride && Math.abs(input.roastMinutesOverride - worked) > 45) {
      warnings.push(`Your pack time (${formatDuration(roastMinutes)}) is quite different from the usual ${formatDuration(worked)} for this size. Double-check the weight.`);
    }

    return { steps, dayBefore, roastMinutes, restMinutes, warnings, ...extra };
  }
}

const KIND_ORDER: Record<StepKind, number> = { prep: 0, heat: 1, hob: 2, oven: 3, rest: 4, serve: 5 };
const order = (s: ChristmasStep) => KIND_ORDER[s.kind];
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
