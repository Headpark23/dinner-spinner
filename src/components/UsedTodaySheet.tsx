import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  MinusCircle,
  Package,
  Plus,
  Refrigerator,
  Search,
  ShoppingBasket,
  Snowflake,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import type { Meal, MealSlot, UsedStockItem } from '../types';
import {
  MEAL_SLOTS,
  defaultSlotForHour,
  matchKitchenStockForItems,
  slotLabel,
  todayDayKey,
} from '../utils/dailyLog';
import { itemIcon } from '../utils/itemIcon';
import { Button, Card, FreshDot, IconButton, Notice, Segmented, Sheet, TextInput, cx } from './ui';

type LogMode = 'ingredients' | 'meal';
type StorageFilter = 'all' | 'fridge' | 'cupboard' | 'freezer';

const FRESHNESS_RANK: Record<'red' | 'amber' | 'green', number> = {
  red: 0,
  amber: 1,
  green: 2,
};

export interface UsedTodayInitialMeal {
  title: string;
  mealId?: string;
  cuisine?: string;
  ingredients: string[];
  slot?: MealSlot;
}

export const UsedTodaySheet: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  initialMeal?: UsedTodayInitialMeal | null;
}> = ({ isOpen, onClose, initialMeal }) => {
  const {
    pantry,
    cupboard,
    freezer,
    meals,
    dailyLog,
    logDailyEntry,
    deleteDailyEntry,
    restockSuggestions,
    addShoppingItems,
  } = useDinner();

  const [slot, setSlot] = useState<MealSlot>(() => initialMeal?.slot || defaultSlotForHour(new Date().getHours()));
  // Default to quick item removal when opened from Kitchen; default to meal when opened from "Cooked this".
  const [mode, setMode] = useState<LogMode>(() => (initialMeal ? 'meal' : 'ingredients'));
  const [storageFilter, setStorageFilter] = useState<StorageFilter>('all');
  const [mealQuery, setMealQuery] = useState(() => initialMeal?.title || '');
  const [pickedMeal, setPickedMeal] = useState<Meal | null>(null);
  const [stockSearch, setStockSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [cupboardRemove, setCupboardRemove] = useState<Record<string, boolean>>({});
  const [addUsedToShop, setAddUsedToShop] = useState(true);
  const [note, setNote] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const activeIngredients = useMemo(() => {
    if (initialMeal && mealQuery === initialMeal.title) return initialMeal.ingredients;
    if (pickedMeal) return pickedMeal.ingredients;
    return mealQuery
      .split(/[,&+/]|\band\b|\bwith\b/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
  }, [initialMeal, pickedMeal, mealQuery]);

  const autoMatches = useMemo(
    () =>
      mode === 'meal'
        ? matchKitchenStockForItems({
            ingredients: activeIngredients,
            pantry,
            cupboard,
            freezer,
          })
        : [],
    [mode, activeIngredients, pantry, cupboard, freezer]
  );

  // Build sorted, searchable stock lists (Use-next first in fridge, A-Z everywhere)
  const allStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    const fridgeList = pantry
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .map((p) => ({
        key: `fridge:${p.id}`,
        id: p.id,
        name: p.name,
        source: 'fridge' as const,
        detail: p.quantity || p.category,
        freshness: p.freshness,
      }))
      .sort(
        (a, b) =>
          FRESHNESS_RANK[a.freshness] - FRESHNESS_RANK[b.freshness] ||
          a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' })
      );

    const cupboardList = cupboard
      .filter((c) => !c.low && (!q || c.name.toLowerCase().includes(q) || c.shelf.toLowerCase().includes(q)))
      .map((c) => ({
        key: `cupboard:${c.id}`,
        id: c.id,
        name: c.name,
        source: 'cupboard' as const,
        detail: c.shelf || c.quantity || 'Cupboard',
        freshness: undefined,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' }));

    const freezerList = freezer
      .filter((f) => f.portions > 0 && (!q || f.name.toLowerCase().includes(q)))
      .map((f) => ({
        key: `freezer:${f.id}`,
        id: f.id,
        name: f.name,
        source: 'freezer' as const,
        detail: `${f.portions} ${f.portions === 1 ? 'portion' : 'portions'} left`,
        freshness: undefined,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' }));

    return { fridgeList, cupboardList, freezerList };
  }, [pantry, cupboard, freezer, stockSearch]);

  const totalStockCount =
    allStock.fridgeList.length + allStock.cupboardList.length + allStock.freezerList.length;

  const isSelected = (key: string): boolean => {
    if (key in selectedKeys) return selectedKeys[key];
    return mode === 'meal' && autoMatches.some((m) => `${m.source}:${m.id}` === key);
  };

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) => ({ ...prev, [key]: !isSelected(key) }));
  };

  const clearSelection = () => {
    const cleared: Record<string, boolean> = {};
    for (const m of autoMatches) cleared[`${m.source}:${m.id}`] = false;
    setSelectedKeys(cleared);
  };

  const chosenItems: UsedStockItem[] = useMemo(() => {
    const out: UsedStockItem[] = [];
    for (const item of allStock.fridgeList) {
      if (isSelected(item.key)) {
        out.push({
          name: item.name,
          source: 'fridge',
          sourceId: item.id,
          action: 'removed',
          addedToShop: addUsedToShop,
        });
      }
    }
    for (const item of allStock.cupboardList) {
      if (isSelected(item.key)) {
        out.push({
          name: item.name,
          source: 'cupboard',
          sourceId: item.id,
          action: cupboardRemove[item.key] ? 'removed' : 'marked-low',
          addedToShop: addUsedToShop,
        });
      }
    }
    for (const item of allStock.freezerList) {
      if (isSelected(item.key)) {
        out.push({
          name: item.name,
          source: 'freezer',
          sourceId: item.id,
          action: 'portion-used',
          addedToShop: addUsedToShop,
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allStock, selectedKeys, autoMatches, mode, cupboardRemove, addUsedToShop]);

  const matchingRecipes = useMemo(() => {
    const q = mealQuery.trim().toLowerCase();
    if (!q || (pickedMeal && pickedMeal.title.toLowerCase() === q)) return [];
    return meals
      .filter((m) => m.title.toLowerCase().includes(q) || m.cuisine.toLowerCase().includes(q))
      .slice(0, 5);
  }, [meals, mealQuery, pickedMeal]);

  const today = todayDayKey();
  const todayEntries = useMemo(() => dailyLog.filter((e) => e.day === today), [dailyLog, today]);

  // Allow submitting whenever items are selected (even in meal mode without a meal name) OR when a meal name is entered.
  const canSubmit = chosenItems.length > 0 || (mode === 'meal' && mealQuery.trim().length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const effectiveMode: LogMode = mode === 'meal' && mealQuery.trim().length > 0 ? 'meal' : 'ingredients';
    const title =
      effectiveMode === 'meal'
        ? mealQuery.trim()
        : chosenItems.length === 1
          ? `Used ${chosenItems[0].name}`
          : `Used ${chosenItems.length} items`;

    logDailyEntry({
      slot,
      kind: effectiveMode,
      title,
      mealId: pickedMeal?.id || initialMeal?.mealId,
      cuisine: pickedMeal?.cuisine || initialMeal?.cuisine,
      usedItems: chosenItems,
      note,
    });

    const deducted = chosenItems.length;
    setSavedMsg(
      deducted > 0
        ? `Removed ${deducted} ${deducted === 1 ? 'item' : 'items'} from your kitchen${addUsedToShop ? ' and added to shopping list' : ''}.`
        : `Logged ${slotLabel(slot).toLowerCase()}: “${title}”.`
    );
    setMealQuery('');
    setPickedMeal(null);
    setSelectedKeys({});
    setNote('');
  };

  const renderStockGroup = (
    title: string,
    icon: React.ReactNode,
    items: {
      key: string;
      id: string;
      name: string;
      source: 'fridge' | 'cupboard' | 'freezer';
      detail?: string;
      freshness?: 'green' | 'amber' | 'red';
    }[],
    actionHint: string,
    accentClass: string
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <p className={cx('flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em]', accentClass)}>
            {icon} {title} <span className="font-normal text-ink-3 tabular-nums">({items.length})</span>
          </p>
          <span className="text-[11px] font-medium text-ink-3">{actionHint}</span>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
          {items.map((item) => {
            const checked = isSelected(item.key);
            return (
              <li key={item.key}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleKey(item.key)}
                  className={cx(
                    'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                    checked ? 'bg-tomato-soft/75' : 'hover:bg-sunk/50'
                  )}
                >
                  <span
                    className={cx(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                      checked ? 'border-tomato bg-tomato text-white' : 'border-line-strong bg-paper'
                    )}
                  >
                    {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sunk text-[17px] leading-none">
                    {itemIcon(item.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block truncate text-[14.5px] font-medium', checked ? 'text-tomato font-semibold line-through' : 'text-ink')}>
                      {item.name}
                    </span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-ink-3">
                      {item.freshness === 'red' && <FreshDot level="red" />}
                      <span className="truncate">{item.detail}</span>
                    </span>
                  </span>
                  <span
                    className={cx(
                      'shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold',
                      checked ? 'bg-tomato text-white' : 'bg-sunk text-ink-2'
                    )}
                  >
                    {checked ? 'Removing' : 'Remove'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Mark items used up"
      subtitle="Tap what you’ve finished to remove it from your kitchen and optionally add it to your shopping list."
      labelledBy="used-today-title"
      tall
    >
      <div className="space-y-4">
        {savedMsg && (
          <Notice tone="sage" icon={<CheckCircle2 className="h-4 w-4" />} onDismiss={() => setSavedMsg(null)}>
            {savedMsg}
          </Notice>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Mode toggle: Quick item removal first, or Log a meal */}
          <Segmented<LogMode>
            label="What to log"
            size="sm"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setSelectedKeys({});
            }}
            options={[
              { value: 'ingredients', label: 'Remove used items' },
              { value: 'meal', label: 'Log a meal' },
            ]}
          />

          {mode === 'meal' && (
            <div className="space-y-3">
              <Segmented<MealSlot>
                label="Meal slot"
                size="sm"
                value={slot}
                onChange={setSlot}
                options={MEAL_SLOTS.map((s) => ({ value: s.id, label: s.short }))}
              />
              <TextInput
                value={mealQuery}
                onChange={(e) => {
                  setMealQuery(e.target.value);
                  if (pickedMeal && e.target.value !== pickedMeal.title) setPickedMeal(null);
                }}
                placeholder={
                  slot === 'breakfast'
                    ? 'e.g. Scrambled eggs on toast, porridge…'
                    : slot === 'lunch'
                      ? 'e.g. Chicken wrap, tomato soup…'
                      : 'Search your recipes or type what you had'
                }
                aria-label="Meal name"
              />
              {matchingRecipes.length > 0 && (
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                  {matchingRecipes.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPickedMeal(m);
                          setMealQuery(m.title);
                          setSelectedKeys({});
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13.5px] hover:bg-sunk"
                      >
                        <span className="truncate font-medium">{m.title}</span>
                        <span className="shrink-0 text-[12px] text-ink-3">{m.cuisine}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {autoMatches.length > 0 && (
                <p className="px-1 text-[12px] text-sage">
                  Matched {autoMatches.length} {autoMatches.length === 1 ? 'item' : 'items'} in your kitchen — untick any you still have plenty of.
                </p>
              )}
            </div>
          )}

          {/* Filter & search bar */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by storage">
                {(
                  [
                    { id: 'all', label: 'All', count: totalStockCount },
                    { id: 'fridge', label: 'Fridge', count: allStock.fridgeList.length },
                    { id: 'cupboard', label: 'Cupboard', count: allStock.cupboardList.length },
                    { id: 'freezer', label: 'Freezer', count: allStock.freezerList.length },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStorageFilter(f.id)}
                    className={cx(
                      'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[12px] font-semibold transition-colors',
                      storageFilter === f.id
                        ? 'border-ink bg-ink text-paper'
                        : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                    )}
                  >
                    <span>{f.label}</span>
                    <span className={cx('text-[11px] tabular-nums', storageFilter === f.id ? 'opacity-80' : 'text-ink-3')}>
                      {f.count}
                    </span>
                  </button>
                ))}
              </div>
              {chosenItems.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-[12px] font-semibold text-ink-3 hover:text-ink"
                >
                  Clear ({chosenItems.length})
                </button>
              )}
            </div>

            {pantry.length + cupboard.length + freezer.length > 5 && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3" />
                <TextInput
                  type="search"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Search A–Z across fridge, cupboard & freezer…"
                  aria-label="Filter kitchen stock"
                  className="pl-9"
                />
              </div>
            )}
          </div>

          {/* Ordered stock lists */}
          {totalStockCount === 0 ? (
            <Card className="p-4 text-center text-[13.5px] text-ink-2">
              {stockSearch.trim()
                ? `No items matching “${stockSearch.trim()}”.`
                : 'Nothing stocked in your fridge, cupboard or freezer yet.'}
            </Card>
          ) : (
            <div className="space-y-4">
              {(storageFilter === 'all' || storageFilter === 'fridge') &&
                renderStockGroup(
                  'Fridge',
                  <Refrigerator className="h-3.5 w-3.5" />,
                  allStock.fridgeList,
                  'Sorted: Use next → A–Z',
                  'text-sage'
                )}
              {(storageFilter === 'all' || storageFilter === 'cupboard') &&
                renderStockGroup(
                  'Cupboard',
                  <Package className="h-3.5 w-3.5" />,
                  allStock.cupboardList,
                  'A–Z · marks low',
                  'text-saffron'
                )}
              {(storageFilter === 'all' || storageFilter === 'freezer') &&
                renderStockGroup(
                  'Freezer',
                  <Snowflake className="h-3.5 w-3.5" />,
                  allStock.freezerList,
                  'A–Z · -1 portion',
                  'text-sky-700 dark:text-sky-300'
                )}
            </div>
          )}

          {chosenItems.some((c) => c.source === 'cupboard') && (
            <div className="space-y-1.5 rounded-2xl border border-line bg-sunk/50 p-3">
              <p className="text-[11.5px] font-semibold text-ink-2">Cupboard items — tap to toggle remove vs running low:</p>
              <div className="flex flex-wrap gap-1.5">
                {chosenItems
                  .filter((c) => c.source === 'cupboard' && c.sourceId)
                  .map((c) => {
                    const key = `cupboard:${c.sourceId}`;
                    const rem = !!cupboardRemove[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCupboardRemove((prev) => ({ ...prev, [key]: !rem }))}
                        className="rounded-lg border border-line bg-card px-2.5 py-1 text-[11.5px] font-medium text-ink-2 hover:text-ink"
                      >
                        {c.name}: <strong className="text-ink">{rem ? 'Delete completely' : 'Mark running low'}</strong>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {mode === 'meal' && (
            <TextInput
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (e.g. packed lunch, finished the last tin)"
              aria-label="Optional note"
            />
          )}

          {/* Sticky bottom action bar — always visible so removing items takes 1 tap */}
          <div className="sticky bottom-0 -mx-5 border-t border-line bg-paper/95 px-5 pt-3 pb-1 backdrop-blur-md">
            {chosenItems.length > 0 && (
              <label className="mb-2.5 flex cursor-pointer items-center gap-2 text-[13px] font-medium text-ink">
                <input
                  type="checkbox"
                  checked={addUsedToShop}
                  onChange={(e) => setAddUsedToShop(e.target.checked)}
                  className="h-4 w-4 accent-tomato"
                />
                <span>Also add {chosenItems.length === 1 ? 'this item' : 'these items'} to shopping list</span>
              </label>
            )}
            <Button type="submit" variant="primary" size="lg" block disabled={!canSubmit}>
              {chosenItems.length > 0 ? (
                <>
                  <MinusCircle className="h-4 w-4" />
                  Remove {chosenItems.length} {chosenItems.length === 1 ? 'item' : 'items'} from kitchen
                </>
              ) : (
                <>
                  <Utensils className="h-4 w-4" />
                  {mode === 'meal' ? `Log ${slotLabel(slot).toLowerCase()}` : 'Tap items above to remove'}
                </>
              )}
            </Button>
          </div>
        </form>

        {/* Today's log */}
        {todayEntries.length > 0 && (
          <section className="space-y-2 border-t border-line pt-4" aria-labelledby="today-log-h">
            <div className="flex items-baseline justify-between px-1">
              <h3 id="today-log-h" className="font-display text-[17px] font-semibold">
                Logged today
              </h3>
              <span className="text-[12px] text-ink-3 tabular-nums">
                {todayEntries.length} {todayEntries.length === 1 ? 'entry' : 'entries'}
              </span>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
              {todayEntries.map((entry) => (
                <li key={entry.id} className="flex items-start gap-2.5 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                        {slotLabel(entry.slot)}
                      </span>
                      <span className="truncate text-[14px] font-semibold">{entry.title}</span>
                    </div>
                    {entry.usedItems.length > 0 && (
                      <p className="mt-1 text-[12px] text-ink-2">
                        Used: {entry.usedItems.map((u) => u.name).join(', ')}
                      </p>
                    )}
                    {entry.note && <p className="mt-0.5 text-[12px] text-ink-3">“{entry.note}”</p>}
                  </div>
                  <IconButton label={`Remove ${entry.title}`} onClick={() => deleteDailyEntry(entry.id)}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Restock radar */}
        {restockSuggestions.length > 0 && (
          <section className="space-y-2 border-t border-line pt-4" aria-labelledby="restock-radar-h">
            <div className="flex items-center justify-between px-1">
              <h3 id="restock-radar-h" className="font-display text-[17px] font-semibold">
                Needs restocking
              </h3>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => addShoppingItems(restockSuggestions.map((r) => r.name), 'Restock')}
              >
                <ShoppingBasket className="h-3.5 w-3.5 text-tomato" /> Restock all ({restockSuggestions.length})
              </Button>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
              {restockSuggestions.slice(0, 6).map((item) => (
                <li key={item.name} className="flex items-center justify-between gap-2 px-3.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{item.name}</p>
                    <p className="text-[11.5px] text-ink-3">
                      {item.reason}
                      {item.usedCount > 1 ? ` · used ${item.usedCount}× recently` : ''}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => addShoppingItems([item.name], 'Restock')}
                  >
                    <Plus className="h-3.5 w-3.5" /> Shop
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
};
