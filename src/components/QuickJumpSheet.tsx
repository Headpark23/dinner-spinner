import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bike,
  BookOpen,
  ChefHat,
  CookingPot,
  House,
  Menu,
  PackageOpen,
  Receipt,
  Search,
  ShoppingBasket,
  UsersRound,
  X,
} from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import { Meal } from '../types';
import { searchKitchen } from '../utils/kitchenSearch';
import { HOME_VIEW } from '../utils/navigation';
import { FruitMachineIcon } from './FruitMachineIcon';
import { RecipeSheet } from './RecipeSheet';
import { Sheet, cx, timeLabel } from './ui';

interface QuickJumpSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenChef: () => void;
  onOpenBoxes: () => void;
  onOpenFamily: () => void;
}

interface JumpItem {
  key: string;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  tone: string;
  badge?: string;
  run: () => void;
}

const PLACE_LABEL = {
  fridge: 'Fridge',
  cupboard: 'Cupboard',
  freezer: 'Freezer',
  staples: 'Staples',
} as const;

export const QuickJumpSheet: React.FC<QuickJumpSheetProps> = ({
  isOpen,
  onClose,
  onOpenChef,
  onOpenBoxes,
  onOpenFamily,
}) => {
  const {
    setActiveView,
    meals,
    worldRecipes,
    pantry,
    cupboard,
    freezer,
    staples,
    shoppingList,
    agreedMeal,
    proposedMeal,
    householdCode,
  } = useDinner();

  const [query, setQuery] = useState('');
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const toBuy = shoppingList.filter((i) => !i.checked).length;
  const redCount = pantry.filter((p) => p.freshness === 'red').length;

  const jumpToKitchenTab = (tab: 'fridge' | 'cupboard' | 'freezer' | 'camera' | 'banned') => {
    try {
      if (tab !== 'fridge') sessionStorage.setItem('ds_pantry_tab', tab);
    } catch {
      // ignore storage errors
    }
    onClose();
    setActiveView(2);
  };

  const destinations: JumpItem[] = useMemo(
    () => [
      {
        key: 'home',
        label: 'Home',
        subtitle: 'Visual overview & shortcuts',
        keywords: 'home start dashboard overview',
        icon: <House className="h-4 w-4" />,
        tone: 'bg-sunk text-ink',
        run: () => {
          onClose();
          setActiveView(HOME_VIEW);
        },
      },
      {
        key: 'spin',
        label: 'Spin for dinner',
        subtitle: 'Fruit machine & reels',
        keywords: 'spin spinner machine reels pick dinner',
        icon: <FruitMachineIcon className="h-4.5 w-4.5" />,
        tone: 'bg-tomato-soft text-tomato',
        run: () => {
          onClose();
          setActiveView(0);
        },
      },
      {
        key: 'tonight',
        label: agreedMeal ? 'Cooking timeline' : 'Vote together',
        subtitle: agreedMeal ? agreedMeal.title : proposedMeal ? `Open: ${proposedMeal.title}` : 'Household vote & cook',
        keywords: 'vote tonight cook timeline ballot veto rate',
        icon: <UsersRound className="h-4 w-4" />,
        tone: 'bg-tomato-soft text-tomato',
        badge: agreedMeal ? 'Agreed' : proposedMeal ? 'Vote open' : undefined,
        run: () => {
          onClose();
          setActiveView(3);
        },
      },
      {
        key: 'ai-chef',
        label: 'AI Chef',
        subtitle: 'Cook from what you already have',
        keywords: 'ai chef cupboard generator ideas leftovers',
        icon: <ChefHat className="h-4 w-4" />,
        tone: 'bg-tomato-soft text-tomato',
        run: () => {
          onClose();
          onOpenChef();
        },
      },
      {
        key: 'recipes',
        label: 'Recipes',
        subtitle: `${meals.length} saved · world classics`,
        keywords: 'recipes dishes library vault cookbook import',
        icon: <BookOpen className="h-4 w-4" />,
        tone: 'bg-sage-soft text-sage',
        run: () => {
          onClose();
          setActiveView(5);
        },
      },
      {
        key: 'shopping',
        label: 'Shopping list',
        subtitle: toBuy > 0 ? `${toBuy} still to buy` : 'Shared household list',
        keywords: 'shopping list groceries buy basket store',
        icon: <ShoppingBasket className="h-4 w-4" />,
        tone: 'bg-saffron-soft text-saffron',
        badge: toBuy > 0 ? `${toBuy}` : undefined,
        run: () => {
          onClose();
          setActiveView(6);
        },
      },
      {
        key: 'kitchen',
        label: 'Kitchen pantry',
        subtitle: 'Fridge, cupboard & freezer',
        keywords: 'kitchen fridge cupboard freezer pantry stock',
        icon: <CookingPot className="h-4 w-4" />,
        tone: 'bg-sage-soft text-sage',
        badge: redCount > 0 ? `${redCount} use next` : undefined,
        run: () => jumpToKitchenTab('fridge'),
      },
      {
        key: 'scan-receipt',
        label: 'Scan receipt',
        subtitle: 'Auto-stock & cashback check',
        keywords: 'scan receipt camera photo cashback supermarket',
        icon: <Receipt className="h-4 w-4" />,
        tone: 'bg-sage-soft text-sage',
        run: () => jumpToKitchenTab('camera'),
      },
      {
        key: 'takeaway',
        label: 'Takeaway',
        subtitle: 'Spin local favourites & league',
        keywords: 'takeaway delivery order in pizza curry',
        icon: <Bike className="h-4 w-4" />,
        tone: 'bg-saffron-soft text-saffron',
        run: () => {
          onClose();
          setActiveView(1);
        },
      },
      {
        key: 'recipe-boxes',
        label: 'Recipe boxes',
        subtitle: 'Compare Gousto, HelloFresh & more',
        keywords: 'recipe boxes meal kits gousto hellofresh deals',
        icon: <PackageOpen className="h-4 w-4" />,
        tone: 'bg-sage-soft text-sage',
        run: () => {
          onClose();
          onOpenBoxes();
        },
      },
      {
        key: 'history',
        label: 'History & ratings',
        subtitle: 'Past dinners & scorecard',
        keywords: 'history stats scorecard ratings cooked log',
        icon: <BarChart3 className="h-4 w-4" />,
        tone: 'bg-sunk text-ink-2',
        run: () => {
          onClose();
          setActiveView(4);
        },
      },
      {
        key: 'family',
        label: householdCode ? 'Family group' : 'Start a family group',
        subtitle: 'Sync phones, fridge & votes',
        keywords: 'family group household sync invite members',
        icon: <UsersRound className="h-4 w-4" />,
        tone: 'bg-tomato-soft text-tomato',
        run: () => {
          onClose();
          onOpenFamily();
        },
      },
      {
        key: 'more',
        label: 'More & settings',
        subtitle: 'Sound, seasons, backup & privacy',
        keywords: 'more settings sound seasonal backup privacy pro',
        icon: <Menu className="h-4 w-4" />,
        tone: 'bg-sunk text-ink-2',
        run: () => {
          onClose();
          setActiveView(7);
        },
      },
    ],
    [agreedMeal, proposedMeal, meals.length, toBuy, redCount, householdCode, onClose, onOpenBoxes, onOpenChef, onOpenFamily, setActiveView]
  );

  const q = query.trim().toLowerCase();

  const matchedDestinations = useMemo(() => {
    if (!q) return destinations;
    return destinations.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.subtitle.toLowerCase().includes(q) ||
        d.keywords.includes(q)
    );
  }, [destinations, q]);

  const matchedRecipes = useMemo(() => {
    if (!q) return [];
    const seen = new Set<string>();
    const combined: Meal[] = [];
    for (const m of [...meals, ...worldRecipes]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (
        m.title.toLowerCase().includes(q) ||
        m.cuisine.toLowerCase().includes(q) ||
        m.ingredients.some((ing) => ing.toLowerCase().includes(q))
      ) {
        combined.push(m);
        if (combined.length >= 5) break;
      }
    }
    return combined;
  }, [meals, worldRecipes, q]);

  const matchedKitchen = useMemo(() => {
    if (!q) return [];
    return searchKitchen(q, { pantry, cupboard, freezer, staples }).slice(0, 5);
  }, [q, pantry, cupboard, freezer, staples]);

  const matchedShopping = useMemo(() => {
    if (!q) return [];
    return shoppingList.filter((item) => item.name.toLowerCase().includes(q)).slice(0, 4);
  }, [q, shoppingList]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (matchedDestinations.length > 0) {
      matchedDestinations[0].run();
      return;
    }
    if (matchedRecipes.length > 0) {
      setSelectedMeal(matchedRecipes[0]);
      onClose();
      return;
    }
    if (matchedKitchen.length > 0) {
      const place = matchedKitchen[0].place;
      jumpToKitchenTab(place === 'cupboard' || place === 'freezer' ? place : 'fridge');
      return;
    }
    if (matchedShopping.length > 0) {
      onClose();
      setActiveView(6);
    }
  };

  const hasAnyMatches =
    matchedDestinations.length > 0 ||
    matchedRecipes.length > 0 ||
    matchedKitchen.length > 0 ||
    matchedShopping.length > 0;

  return (
    <>
      <Sheet
        isOpen={isOpen}
        onClose={onClose}
        title="Quick jump"
        subtitle="Go anywhere or search recipes, kitchen stock, and your shopping list."
        labelledBy="quick-jump-title"
      >
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to a screen, recipe, or ingredient…"
              aria-label="Quick jump search"
              autoComplete="off"
              className="h-11 w-full rounded-2xl border border-line bg-sunk/60 pr-10 pl-10 text-[15px] text-ink placeholder:text-ink-3 focus:border-line-strong focus:bg-card focus:outline-none focus-visible:ring-2 focus-visible:ring-tomato/30 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-sunk hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>

          {matchedDestinations.length > 0 && (
            <section aria-label="Destinations">
              <p className="eyebrow mb-2 px-0.5">{q ? 'Places' : 'Jump to'}</p>
              <div className="grid grid-cols-2 gap-2">
                {matchedDestinations.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.run}
                    className="group flex items-start gap-2.5 rounded-2xl border border-line bg-card p-2.5 text-left transition-colors hover:border-line-strong hover:bg-sunk/55"
                  >
                    <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', item.tone)}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1">
                        <span className="truncate text-[13.5px] font-semibold text-ink">{item.label}</span>
                        {item.badge && (
                          <span className="shrink-0 rounded-full bg-tomato-soft px-1.5 py-0.5 text-[10px] font-bold text-tomato">
                            {item.badge}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-ink-2">{item.subtitle}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchedRecipes.length > 0 && (
            <section aria-label="Matching recipes">
              <p className="eyebrow mb-2 px-0.5">Recipes</p>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {matchedRecipes.map((meal) => (
                  <li key={meal.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMeal(meal);
                        onClose();
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sunk/55"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink">{meal.title}</span>
                        <span className="block truncate text-[12px] text-ink-2">
                          {meal.cuisine} · {timeLabel(meal.timeStake)}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {matchedKitchen.length > 0 && (
            <section aria-label="In your kitchen">
              <p className="eyebrow mb-2 px-0.5">In your kitchen</p>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {matchedKitchen.map((hit) => (
                  <li key={`${hit.place}-${hit.id}`}>
                    <button
                      type="button"
                      onClick={() =>
                        jumpToKitchenTab(hit.place === 'cupboard' || hit.place === 'freezer' ? hit.place : 'fridge')
                      }
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sunk/55"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold text-ink">{hit.name}</span>
                        <span className="block truncate text-[12px] text-ink-2">
                          {PLACE_LABEL[hit.place]}
                          {hit.detail ? ` · ${hit.detail}` : ''}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {matchedShopping.length > 0 && (
            <section aria-label="On shopping list">
              <p className="eyebrow mb-2 px-0.5">Shopping list</p>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">
                {matchedShopping.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        setActiveView(6);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-sunk/55"
                    >
                      <span className={cx('truncate text-[14px] font-medium', item.checked && 'line-through text-ink-3')}>
                        {item.name}
                      </span>
                      <span className="shrink-0 text-[12px] text-ink-2">{item.checked ? 'In basket' : 'To buy'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {q && !hasAnyMatches && (
            <p className="rounded-2xl border border-line bg-card px-4 py-3 text-[14px] text-ink-2">
              Nothing matched <strong className="text-ink">{query.trim()}</strong>. Try a screen name, dish, or ingredient.
            </p>
          )}
        </div>
      </Sheet>

      <RecipeSheet meal={selectedMeal} onClose={() => setSelectedMeal(null)} />
    </>
  );
};
