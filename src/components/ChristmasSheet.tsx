import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, Check, Flame, Minus, Plus, Snowflake, Soup, Timer, UtensilsCrossed } from 'lucide-react';
import { Button, Notice, Segmented, Select, Sheet, TextInput, cx } from './ui';
import {
  ChristmasInput,
  ChristmasStep,
  DEFAULT_SIDES,
  Doneness,
  MAINS,
  MAIN_ORDER,
  MainId,
  SIDES,
  SIDE_ORDER,
  SideId,
  christmasDay,
  formatClock,
  formatDuration,
  planChristmas,
  suggestedWeight,
} from '../utils/christmas';
import { notificationsSupported, showStepNotification } from '../utils/stepAlerts';
import { useWakeLock } from '../utils/useWakeLock';
import { sound } from '../utils/audio';

const STORAGE = 'dinner_spinner_state_v1_christmas';

interface Saved extends ChristmasInput {
  people: number;
  done: string[];
}

const defaults = (): Saved => ({
  date: christmasDay(),
  serveTime: '14:00',
  main: 'turkey',
  weightKg: 5,
  doneness: 'medium',
  frozen: false,
  sides: DEFAULT_SIDES,
  people: 8,
  done: [],
});

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE);
    if (raw) return { ...defaults(), ...JSON.parse(raw) };
  } catch {
    // fall back to defaults
  }
  return defaults();
}

const KIND_ICON: Record<ChristmasStep['kind'], React.ReactNode> = {
  prep: <UtensilsCrossed className="h-4 w-4" />,
  heat: <Flame className="h-4 w-4" />,
  oven: <Flame className="h-4 w-4" />,
  hob: <Soup className="h-4 w-4" />,
  rest: <Timer className="h-4 w-4" />,
  serve: <Check className="h-4 w-4" />,
};

/** December special: say what you're having and when you'll eat, get a timed plan that lands it on the table. */
export const ChristmasSheet: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [s, setS] = useState<Saved>(load);
  const [packTime, setPackTime] = useState(s.roastMinutesOverride ? String(s.roastMinutesOverride) : '');
  const [remind, setRemind] = useState(false);
  const [remindNote, setRemindNote] = useState<string | null>(null);
  const [due, setDue] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    localStorage.setItem(STORAGE, JSON.stringify(s));
  }, [s]);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, [isOpen]);

  const update = (patch: Partial<Saved>) => setS((prev) => ({ ...prev, ...patch }));
  const spec = MAINS[s.main];
  const plan = useMemo(() => planChristmas(s), [s]);
  const done = new Set(s.done);
  const isToday = new Date(s.date + 'T12:00:00').toDateString() === now.toDateString();
  const next = isToday ? plan.steps.find((st) => !done.has(st.id) && st.at.getTime() >= now.getTime() - 15 * 60_000) : undefined;

  useWakeLock(isOpen && isToday && plan.steps.some((st) => !done.has(st.id)));

  // Reminders for every step still to come today, while the app is open.
  useEffect(() => {
    if (!remind) return;
    const timers = plan.steps
      .filter((st) => !done.has(st.id) && st.at.getTime() > Date.now())
      .map((st) =>
        window.setTimeout(() => {
          const text = `${formatClock(st.at)}: ${st.label}`;
          setDue(text);
          sound.playNudge();
          void showStepNotification(text, 'Christmas dinner', `xmas-${st.id}`);
        }, st.at.getTime() - Date.now())
      );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [remind, plan, s.done]);

  const toggleReminders = async () => {
    if (remind) {
      setRemind(false);
      setRemindNote(null);
      return;
    }
    if (!notificationsSupported()) {
      setRemindNote('This browser can’t show reminders. Keep this page open and follow the times.');
      return;
    }
    const result = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (result === 'granted') {
      setRemind(true);
      setRemindNote('Reminders are on for each step. Keep Dinner Spinner open (the screen stays on while this plan is showing).');
    } else {
      setRemindNote('Notifications are blocked for this site. Allow them in your browser settings to get reminders.');
    }
  };

  const toggleDone = (id: string) =>
    update({ done: done.has(id) ? s.done.filter((d) => d !== id) : [...s.done, id] });

  const toggleSide = (id: SideId) =>
    update({ sides: s.sides.includes(id) ? s.sides.filter((x) => x !== id) : [...s.sides, id] });

  const setMain = (main: MainId) => {
    const w = suggestedWeight(main, s.people);
    setPackTime('');
    update({ main, weightKg: w || s.weightKg, roastMinutesOverride: undefined, frozen: false, done: [] });
  };

  const setPeople = (people: number) => {
    const p = Math.min(30, Math.max(1, people));
    update({ people: p, weightKg: suggestedWeight(s.main, p) || s.weightKg });
  };

  const dayLabel = new Date(s.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      tall
      title="Christmas dinner planner"
      subtitle="Tell us what you’re having and when you want to eat. We’ll work back to the minute."
      labelledBy="christmas-title"
    >
      <div className="space-y-5">
        {/* When */}
        <section className="space-y-2">
          <p className="eyebrow">When are you eating?</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-ink-2">Day</span>
              <TextInput type="date" value={s.date} onChange={(e) => e.target.value && update({ date: e.target.value, done: [] })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-ink-2">On the table at</span>
              <TextInput type="time" step={300} value={s.serveTime} onChange={(e) => e.target.value && update({ serveTime: e.target.value })} />
            </label>
          </div>
        </section>

        {/* What */}
        <section className="space-y-3">
          <p className="eyebrow">What are you having?</p>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5">
            <span className="text-[14.5px] font-medium">People eating</span>
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Fewer people" onClick={() => setPeople(s.people - 1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line hover:bg-sunk">
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-7 text-center text-[17px] font-semibold tabular-nums" aria-live="polite">{s.people}</span>
              <button type="button" aria-label="More people" onClick={() => setPeople(s.people + 1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-line hover:bg-sunk">
                <Plus className="h-4 w-4" />
              </button>
            </span>
          </div>

          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-ink-2">The main</span>
            <Select value={s.main} onChange={(e) => setMain(e.target.value as MainId)} className="w-full">
              {MAIN_ORDER.map((id) => (
                <option key={id} value={id}>
                  {MAINS[id].label}
                </option>
              ))}
            </Select>
          </label>

          {spec.weighs && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-ink-2">Weight (kg)</span>
                <TextInput
                  type="number"
                  inputMode="decimal"
                  min={0.5}
                  max={15}
                  step={0.1}
                  value={s.weightKg}
                  onChange={(e) => update({ weightKg: Number(e.target.value) || 0 })}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-ink-2">Pack time (optional, min)</span>
                <TextInput
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder={String(spec.minutes(s.weightKg || 1, s.doneness ?? 'medium'))}
                  value={packTime}
                  onChange={(e) => {
                    setPackTime(e.target.value);
                    const n = Number(e.target.value);
                    update({ roastMinutesOverride: n > 0 ? n : undefined });
                  }}
                />
              </label>
              <p className="col-span-2 -mt-1 text-[12px] text-ink-3">
                About {suggestedWeight(s.main, s.people)} kg feeds {s.people} with a little left over.{' '}
                {s.main === 'gammon' ? 'Simmering' : 'Roasting'}: {formatDuration(plan.roastMinutes)}, then {formatDuration(plan.restMinutes)} resting.
              </p>
            </div>
          )}

          {(s.main === 'beef' || s.main === 'lamb') && (
            <Segmented<Doneness>
              label="How you like it"
              value={s.doneness ?? 'medium'}
              onChange={(d) => update({ doneness: d })}
              options={[
                { value: 'rare', label: s.main === 'lamb' ? 'Pink' : 'Rare' },
                { value: 'medium', label: 'Medium' },
                { value: 'well', label: 'Well done' },
              ]}
            />
          )}

          {(s.main === 'turkey' || s.main === 'chicken' || s.main === 'beef' || s.main === 'lamb') && (
            <button
              type="button"
              role="switch"
              aria-checked={!!s.frozen}
              onClick={() => update({ frozen: !s.frozen })}
              className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-left"
            >
              <Snowflake className="h-5 w-5 shrink-0 text-ink-2" />
              <span className="flex-1 text-[14.5px] font-medium">It’s frozen</span>
              <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', s.frozen ? 'bg-sage' : 'bg-line-strong')}>
                <span className={cx('absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', s.frozen && 'translate-x-5')} />
              </span>
            </button>
          )}

          <div>
            <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">On the side</span>
            <div className="flex flex-wrap gap-1.5">
              {SIDE_ORDER.map((id) => {
                const on = s.sides.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleSide(id)}
                    className={cx(
                      'min-h-9 rounded-full border px-3 text-[13px] font-semibold transition-colors',
                      on ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-ink-2 hover:text-ink'
                    )}
                  >
                    {on && <Check className="-ml-0.5 mr-1 inline h-3.5 w-3.5" />}
                    {SIDES[id].label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {plan.warnings.map((w) => (
          <Notice key={w} tone="tomato">
            {w}
          </Notice>
        ))}

        {/* Day before */}
        {plan.dayBefore.length > 0 && (
          <section className="rounded-2xl border border-line bg-card p-3.5">
            <p className="eyebrow">The day before</p>
            <ul className="mt-2 space-y-1.5 text-[14px] text-ink">
              {plan.dayBefore.map((t) => (
                <li key={t} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brass" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* The timeline */}
        <section>
          <div className="mb-2 flex items-end justify-between gap-2">
            <div>
              <p className="eyebrow">Your timings</p>
              <p className="font-display text-[19px] font-semibold leading-tight">
                {dayLabel}, served at {s.serveTime}
              </p>
            </div>
            {s.done.length > 0 && (
              <button type="button" onClick={() => update({ done: [] })} className="shrink-0 text-[13px] font-semibold text-tomato hover:underline">
                Reset ticks
              </button>
            )}
          </div>

          {isToday && (
            <div className="mb-3 space-y-2">
              <Button variant={remind ? 'secondary' : 'primary'} block onClick={toggleReminders}>
                {remind ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                {remind ? 'Turn off step reminders' : 'Remind me at each step'}
              </Button>
              {remindNote && <Notice>{remindNote}</Notice>}
              {due && (
                <Notice tone="sage" onDismiss={() => setDue(null)}>
                  Now: {due}
                </Notice>
              )}
            </div>
          )}

          <ol className="relative space-y-0 rounded-2xl border border-line bg-card">
            {plan.steps.map((st, i) => {
              const isDone = done.has(st.id);
              const isNext = next?.id === st.id;
              const newHour = i === 0 || plan.steps[i - 1].at.getHours() !== st.at.getHours();
              return (
                <li
                  key={st.id}
                  className={cx(
                    'flex gap-3 px-3.5 py-3',
                    i > 0 && 'border-t border-line',
                    isNext && 'bg-tomato-soft/60',
                    st.kind === 'serve' && 'bg-sage-soft/50'
                  )}
                >
                  <span className={cx('w-12 shrink-0 pt-0.5 text-[15px] font-semibold tabular-nums', newHour ? 'text-ink' : 'text-ink-2', isDone && 'text-ink-3 line-through')}>
                    {formatClock(st.at)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('flex items-center gap-1.5 text-[14.5px] font-semibold leading-snug', isDone && 'text-ink-3 line-through')}>
                      <span className={cx('shrink-0', st.kind === 'serve' ? 'text-sage' : st.kind === 'rest' ? 'text-saffron' : 'text-tomato')}>{KIND_ICON[st.kind]}</span>
                      {st.label}
                      {isNext && <span className="ml-1 rounded-full bg-tomato px-2 py-0.5 text-[10.5px] font-bold text-white">Next</span>}
                    </span>
                    {st.detail && !isDone && <span className="mt-0.5 block text-[13px] leading-snug text-ink-2">{st.detail}</span>}
                  </span>
                  <button
                    type="button"
                    aria-label={isDone ? `Mark “${st.label}” not done` : `Mark “${st.label}” done`}
                    aria-pressed={isDone}
                    onClick={() => toggleDone(st.id)}
                    className={cx(
                      'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors',
                      isDone ? 'border-sage bg-sage text-white' : 'border-line-strong text-transparent hover:text-ink-3'
                    )}
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[12px] leading-snug text-ink-3">
            Times assume one oven and are rounded down to the five minutes, so you’re never late. Ovens vary: always check meat is
            cooked through before it comes out. Times follow common UK guidance; your pack’s instructions win.
          </p>
        </section>
      </div>
    </Sheet>
  );
};
