import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CupboardPanel } from '../CupboardPanel';
import {
  CashbackBrandNudgeBadge,
  CashbackItemBadge,
  CashbackOfferSheet,
  CashbackPreShopBanner,
  CashbackSavingsBanner,
  ReceiptCashbackSheet,
  ReceiptChecklistSheet,
  ReceiptReminderBar,
  type ReceiptCashbackSummary,
} from '../CashbackRadar';
import {
  findPreShopCashbackNudges,
  matchOffersToList,
  matchReceiptToOffers,
  type CashbackOffer,
} from '../../utils/matchOffersToList.js';
import { preparePhotoForUpload } from '../../utils/shrinkImage';
import { splitReceiptItems } from '../../utils/storeCupboard';
import { useDinner } from '../../context/DinnerContext';
import { DietPicker } from '../DietPicker';
import { MemberPrefs } from '../MemberPrefs';
import { useByLabel, useByStatus } from '../../utils/leftovers';
import { mealPassesRestrictions } from '../../utils/avoid';
import { ImportRecipe } from '../ImportRecipe';
import { DeliverySheet } from '../DeliverySheet';
import {
  inferCuisine,
  normalizeIngredientsAndSteps,
  normalizeStepLines,
  parseIngredientInput,
  spreadOffsets,
  type ImportedRecipe,
} from '../../utils/recipeImport';
import { mealFitsDiets } from '../../utils/diets';
import { lovedCount } from '../../utils/taste';
import { POPULAR_CUISINES } from '../../data/popularCuisines';
import { STORES, StoreId } from '../../utils/planner';
import { inFreezer, usedUp, totalPortions, oldestFirst, frozenAgo, isEatSoon } from '../../utils/freezer';
import {
  Camera,
  Receipt,
  BookOpen,
  Plus,
  Trash2,
  CircleCheck,
  CircleAlert,
  ShoppingBasket,
  Bike,
  Check,
  Star,
  X,
  Heart,
  Ban,
  Package,
  Search,
  Send,
  Dices,
  Sparkles,
  Copy,
  Snowflake,
  Minus,
  MinusCircle,
  Refrigerator,
  Undo2,
  LoaderCircle,
  ExternalLink,
  ChevronLeft,
  Utensils,
} from 'lucide-react';
import { FreshnessLevel, Meal, TimeStake, EffortLevel } from '../../types';
import { RecipeSheet } from '../RecipeSheet';
import { UsedTodaySheet, type UsedTodayInitialMeal } from '../UsedTodaySheet';
import { findExistingStockMatches, type StockMatchCandidate } from '../../utils/dailyLog';
import { PageHeader } from '../ui';
import { freezerIcon, itemIcon } from '../../utils/itemIcon';
import { searchKitchen, type KitchenHit } from '../../utils/kitchenSearch';
import { cuisinePhotoUrl, resolveMealPhoto } from '../../data/photos';
import { INITIAL_MEALS } from '../../data/initialData';
import {
  Button,
  Card,
  Chip,
  FreshDot,
  IconButton,
  Notice,
  Select,
  TextInput,
  Segmented,
  cx,
  freshnessLabel,
  timeLabel,
  effortLabel,
} from '../ui';

type Tab = 'fridge' | 'cupboard' | 'freezer' | 'vault' | 'missing' | 'camera' | 'staples' | 'banned';
type ScanType = 'snap-fridge' | 'snap-cupboard' | 'snap-freezer' | 'scan-receipt' | 'recipe-photo' | 'recipe-text';

export type PantryScope = 'fridge' | 'recipes' | 'shop';

const initialTabFor = (scope: PantryScope): Tab => {
  if (scope === 'recipes') return 'vault';
  if (scope === 'shop') return 'missing';
  // The Dinner screen's shortcuts (freezer, cupboard, likes & dislikes) ask for a tab once.
  try {
    const asked = sessionStorage.getItem('ds_pantry_tab');
    if (asked === 'freezer' || asked === 'cupboard' || asked === 'banned' || asked === 'camera') {
      sessionStorage.removeItem('ds_pantry_tab');
      return asked;
    }
  } catch {
    // ignore
  }
  return 'fridge';
};

const CHIP_LIST_INPUT = 'flex gap-2 border-t border-line pt-3';

export const PantryView: React.FC<{ scope: PantryScope }> = ({ scope }) => {
  const {
    surpriseStep,
    setSurpriseStep,
    pantry,
    togglePantryFreshness,
    addPantryItem,
    removePantryItem,
    staples,
    addStaple,
    removeStaple,
    bannedIngredients,
    diets,
    restrictions,
    toggleDiet,
    toggleBannedIngredient,
    likedIngredients,
    addLikedIngredient,
    removeLikedIngredient,
    cupboard,
    addCupboardItems,
    householdCode,
    shelvedMeals,
    meals,
    addMeal,
    deleteMeal,
    toggleFavoriteMeal,
    activeMealResult,
    setActiveMealResult,
    mode,
    proposedMeal,
    agreedMeal,
    sendToVote,
    setActiveView,
    authHeaders,
    getMealPantryMatch,
    worldRecipes,
    rejectedMealIds,
    restoreRejected,
    rejectMeal,
    hideLibraryRecipe,
    shoppingList,
    shoppingOnline,
    householdMembers,
    meId,
    setMeId,
    addShoppingItems,
    toggleShoppingItem,
    removeShoppingItem,
    clearCheckedShopping,
    freezer,
    addFreezerItem,
    useFreezerPortion,
    putBackFreezerPortion,
    removeFreezerItem,
    removeCupboardItem,
    restorePantryItem,
    restoreCupboardItem,
    restoreFreezerItem,
    removeShoppingByName,
    clearUsedFreezer,
    store,
    setStore,
    restockSuggestions,
  } = useDinner();
  const storeInfo = STORES.find((x) => x.id === store) || STORES[0];

  const [recipeScope, setRecipeScope] = useState<'ours' | 'world'>(() => {
    try {
      const v = sessionStorage.getItem('ds_pantry_scope');
      sessionStorage.removeItem('ds_pantry_scope');
      return v === 'world' ? 'world' : 'ours';
    } catch {
      return 'ours';
    }
  });
  const [worldCuisine, setWorldCuisine] = useState('all');
  const [analyzeTry, setAnalyzeTry] = useState(1);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [sheetMeal, setSheetMeal] = useState<Meal | null>(null);
  const [newShopName, setNewShopName] = useState('');
  const [shopNudge, setShopNudge] = useState<{ name: string; matches: StockMatchCandidate[] } | null>(null);
  const [freezeName, setFreezeName] = useState('');
  const [freezePortions, setFreezePortions] = useState(4);
  const [freezeNote, setFreezeNote] = useState('');
  const [kitchenQuery, setKitchenQuery] = useState('');
  /** The last "Used up" from the search, kept so it can be undone. */
  const [lastUsedUp, setLastUsedUp] = useState<{
    hit: KitchenHit;
    addedToList: boolean;
    fridge?: (typeof pantry)[number];
    cupboard?: (typeof cupboard)[number];
    freezer?: (typeof freezer)[number];
  } | null>(null);
  const usedUpNote = lastUsedUp ? `${lastUsedUp.hit.name} is out of the kitchen and on the shopping list.` : null;
  const setUsedUpNote = (v: null) => setLastUsedUp(v);

  /** From a search result: take the item out of the kitchen and put it on the shopping list. */
  const useUpAndReorder = (hit: KitchenHit) => {
    const snapshot = {
      hit,
      fridge: hit.place === 'fridge' ? pantry.find((p) => p.id === hit.id) : undefined,
      cupboard: hit.place === 'cupboard' ? cupboard.find((c) => c.id === hit.id) : undefined,
      freezer: hit.place === 'freezer' ? freezer.find((f) => f.id === hit.id) : undefined,
    };
    if (hit.place === 'fridge') removePantryItem(hit.id);
    else if (hit.place === 'cupboard') removeCupboardItem(hit.id);
    else if (hit.place === 'freezer') removeFreezerItem(hit.id);
    else removeStaple(hit.name);
    const already = shoppingList.some((s) => !s.checked && s.name.trim().toLowerCase() === hit.name.trim().toLowerCase());
    if (!already) addShoppingItems([hit.name]);
    setLastUsedUp({ ...snapshot, addedToList: !already });
  };

  const undoUsedUp = () => {
    if (!lastUsedUp) return;
    const { hit, addedToList } = lastUsedUp;
    if (lastUsedUp.fridge) restorePantryItem(lastUsedUp.fridge);
    else if (lastUsedUp.cupboard) restoreCupboardItem(lastUsedUp.cupboard);
    else if (lastUsedUp.freezer) restoreFreezerItem(lastUsedUp.freezer);
    else if (hit.place === 'staples') addStaple(hit.name);
    if (addedToList) removeShoppingByName(hit.name);
    setLastUsedUp(null);
  };
  const stocked = oldestFirst(inFreezer(freezer));
  const finished = usedUp(freezer);
  const freezerPortions = totalPortions(freezer);
  const toBuy = shoppingList.filter((i) => !i.checked);
  const gotIt = shoppingList.filter((i) => i.checked);
  const worldCuisines = Array.from(new Set(worldRecipes.map((r) => r.cuisine))).sort();

  const [activeTab, setActiveTab] = useState<Tab>(() => initialTabFor(scope));

  // Scan / AI state
  const [analyzing, setAnalyzing] = useState<ScanType | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisSuccess, setAnalysisSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Same handler, but phones open the rear camera straight away instead of the photo library.
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const [currentUploadType, setCurrentUploadType] = useState<ScanType>('snap-fridge');
  const [aiRecipePrompt, setAiRecipePrompt] = useState('');

  // Fridge
  const [newItemName, setNewItemName] = useState('');
  const [newItemFreshness, setNewItemFreshness] = useState<FreshnessLevel>('green');
  const [newItemUseBy, setNewItemUseBy] = useState('');
  const [fridgeCategory, setFridgeCategory] = useState<string>('All');
  const [newStapleName, setNewStapleName] = useState('');
  const [newBannedName, setNewBannedName] = useState('');
  const [newLovedName, setNewLovedName] = useState('');

  const [copiedShopping, setCopiedShopping] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [cashbackBannerDismissed, setCashbackBannerDismissed] = useState(false);
  const [preShopBannerDismissed, setPreShopBannerDismissed] = useState(false);
  const [liveCashbackOffers, setLiveCashbackOffers] = useState<CashbackOffer[]>([]);
  const [activeCashbackItem, setActiveCashbackItem] = useState<{
    itemId?: string;
    itemName: string;
    offers: CashbackOffer[];
    isNudge?: boolean;
  } | null>(null);
  const [receiptChecklistOpen, setReceiptChecklistOpen] = useState(false);
  const [receiptCashbackResult, setReceiptCashbackResult] = useState<ReceiptCashbackSummary | null>(null);
  const [receiptCashbackOpen, setReceiptCashbackOpen] = useState(false);
  const cashbackSummary = useMemo(
    () => matchOffersToList(shoppingList, liveCashbackOffers),
    [shoppingList, liveCashbackOffers]
  );
  const cashbackNudges = useMemo(
    () =>
      findPreShopCashbackNudges(shoppingList, liveCashbackOffers, {
        exactMatchesByItemId: cashbackSummary.matchesByItemId,
      }),
    [shoppingList, liveCashbackOffers, cashbackSummary.matchesByItemId]
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cashback/offers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.offers)) {
          setLiveCashbackOffers(data.offers);
        }
      })
      .catch(() => {
        // Offline or upstream unavailable: keep empty array (never show sample offers).
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [usedTodayOpen, setUsedTodayOpen] = useState(false);
  const [usedTodayInitial, setUsedTodayInitial] = useState<UsedTodayInitialMeal | null>(null);

  // Vault
  const [vaultSearch, setVaultSearch] = useState('');
  const [vaultFilter, setVaultFilter] = useState<'all' | 'favorites' | '5star' | '20m' | 'clearout'>('all');
  const [showAddRecipe, setShowAddRecipe] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCuisine, setCustomCuisine] = useState('British');
  const [customTime, setCustomTime] = useState<TimeStake>('30m');
  const [customEffort, setCustomEffort] = useState<EffortLevel>('one-pot');
  const [customIngredients, setCustomIngredients] = useState('');
  const [customSteps, setCustomSteps] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');

  const addFormRef = useRef<HTMLDivElement | null>(null);

  /** Fills the add-a-recipe form with something imported, so it can be checked and edited before saving. */
  const applyDraft = (r: ImportedRecipe, note: string) => {
    const cleaned = normalizeIngredientsAndSteps(r.ingredients || [], r.prepSteps || []);
    const mins = r.timeStake === '20m' ? 20 : r.timeStake === '30m' ? 30 : r.timeStake === '60m' ? 60 : 90;
    const stepsWithOffsets = cleaned.steps.length ? spreadOffsets(cleaned.steps, mins) : [];
    const nextCuisine =
      r.cuisine && r.cuisine.trim().toLowerCase() !== 'other'
        ? r.cuisine
        : inferCuisine(r.title, cleaned.ingredients);
    setCustomTitle(r.title);
    setCustomDesc(r.description);
    setCustomCuisine(nextCuisine);
    setCustomTime(r.timeStake);
    setCustomEffort(r.effort);
    setCustomIngredients(cleaned.ingredients.join('\n'));
    setCustomSteps(stepsWithOffsets.join('\n'));
    setCustomImageUrl(r.imageUrl || '');
    setShowAddRecipe(true);
    flash(note);
    requestAnimationFrame(() => addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const flash = (msg: string) => {
    setAnalysisError(null);
    setAnalysisSuccess(msg);
  };

  const triggerCameraUpload = (type: ScanType, source: 'camera' | 'library' = 'camera') => {
    setCurrentUploadType(type);
    setAnalysisError(null);
    setAnalysisSuccess(null);
    const input = source === 'camera' ? cameraInputRef.current : fileInputRef.current;
    if (input) {
      input.value = '';
      input.click();
    }
  };

  const processApiResult = (type: ScanType, data: any) => {
    const note = data.demoMode ? ' (sample data)' : '';
    if (type === 'snap-fridge' && data.detectedItems) {
      data.detectedItems.forEach((item: any) =>
        addPantryItem({
          name: item.name,
          category: item.category || 'Produce',
          freshness: ['green', 'amber', 'red'].includes(item.freshness) ? item.freshness : 'green',
          quantity: item.estimatedQuantity || '1',
        })
      );
      flash(`Added ${data.detectedItems.length} items to your fridge${note}.`);
      setActiveTab('fridge');
      if (surpriseStep === 'scan') {
        // "Surprise me from the fridge": the photo is in, so go and spin from it.
        setSurpriseStep('spin');
        setActiveView(0);
      }
    } else if (type === 'snap-cupboard' && data.detectedItems) {
      addCupboardItems(data.detectedItems.map((item: any) => ({ name: item.name, shelf: item.category, quantity: item.estimatedQuantity })));
      flash(
        data.detectedItems.length
          ? `Added ${data.detectedItems.length} things to the cupboard${note}.`
          : 'Couldn’t make anything out on that shelf. Try a closer, brighter photo.'
      );
      setActiveTab('cupboard');
    } else if (type === 'snap-freezer' && data.detectedItems) {
      data.detectedItems.forEach((item: any) => {
        const qtyStr = String(item.estimatedQuantity || '');
        const match = qtyStr.match(/(\d+)/);
        const portions = match ? Math.max(1, Math.min(12, parseInt(match[1], 10))) : 1;
        addFreezerItem({
          name: item.name,
          portions,
          note: qtyStr || undefined,
        });
      });
      flash(
        data.detectedItems.length
          ? `Added ${data.detectedItems.length} items to your freezer${note}.`
          : 'Couldn’t make anything out in that drawer. Try a brighter photo.'
      );
      setActiveTab('freezer');
    } else if (type === 'scan-receipt' && data.items) {
      // Route scanned supermarket receipt items into fridge, store cupboard, and freezer.
      const { cupboard: cupboardBatch, fridge: fridgeBatch, freezer: freezerBatch } = splitReceiptItems<any>(data.items);
      if (cupboardBatch.length) {
        addCupboardItems(cupboardBatch.map((item: any) => ({ name: item.name, quantity: item.quantity })));
      }
      fridgeBatch.forEach((item: any) =>
        addPantryItem({
          name: item.name,
          category: item.category || 'Produce',
          freshness: 'green',
          quantity: item.quantity || '1',
        })
      );
      freezerBatch.forEach((item: any) =>
        addFreezerItem({
          name: item.name,
          portions: 1,
          note: item.quantity || (data.storeName ? `From ${data.storeName} receipt` : 'From receipt'),
        })
      );
      const total = fridgeBatch.length + cupboardBatch.length + freezerBatch.length;
      const destParts: string[] = [];
      if (fridgeBatch.length) destParts.push(`${fridgeBatch.length} to fridge`);
      if (cupboardBatch.length) destParts.push(`${cupboardBatch.length} to cupboard`);
      if (freezerBatch.length) destParts.push(`${freezerBatch.length} to freezer`);
      const where = destParts.length ? ` (${destParts.join(', ')})` : '';

      const serverCb = data.cashback;
      const fallbackMatch = !serverCb
        ? matchReceiptToOffers(data.items, liveCashbackOffers, {
            storeName: data.storeName,
            receiptDate: data.receiptDate,
          })
        : null;
      const matchedItems = serverCb?.matchedItems ?? fallbackMatch?.matchedItems ?? [];
      const totalSavings = serverCb?.totalSavings ?? fallbackMatch?.totalPotentialSavings ?? 0;
      const matchedPlatforms = serverCb?.matchedPlatforms ?? fallbackMatch?.matchedPlatformNames ?? [];
      const offersChecked = serverCb?.offersChecked ?? liveCashbackOffers.length;
      const sources = serverCb?.sources ?? [];

      const cashbackNote =
        matchedItems.length > 0
          ? totalSavings > 0
            ? ` · £${Number(totalSavings).toFixed(2)} exact cashback matched!`
            : ` · ${matchedItems.length} exact cashback ${matchedItems.length === 1 ? 'offer' : 'offers'} matched!`
          : '';

      flash(
        total
          ? `Added ${total} ${total === 1 ? 'item' : 'items'}${where} from ${data.storeName || 'your receipt'}${cashbackNote}`
          : 'Couldn’t find any food items on that receipt.'
      );

      if (total > 0) {
        setReceiptCashbackResult({
          storeName: data.storeName,
          receiptDate: data.receiptDate,
          addedCounts: {
            fridge: fridgeBatch.length,
            cupboard: cupboardBatch.length,
            freezer: freezerBatch.length,
          },
          offersChecked,
          sources,
          matchedItems,
          totalSavings,
          matchedPlatforms,
        });
        setReceiptCashbackOpen(true);
      }

      if (fridgeBatch.length > 0) setActiveTab('fridge');
      else if (cupboardBatch.length > 0) setActiveTab('cupboard');
      else if (freezerBatch.length > 0) setActiveTab('freezer');
      else setActiveTab('fridge');
    } else if ((type === 'recipe-photo' || type === 'recipe-text') && data.meal) {
      applyDraft(
        {
          title: data.meal.title || 'New recipe',
          description: data.meal.description || '',
          cuisine: data.meal.cuisine || 'Other',
          timeStake: data.meal.timeStake || '30m',
          effort: data.meal.effort || 'standard',
          ingredients: data.meal.ingredients || [],
          prepSteps: data.meal.prepSteps || [],
          tags: data.meal.tags || ['Scanned'],
        },
        `Drafted “${data.meal.title}”${note}. Check it over, then save.`
      );
      setActiveTab('vault');
    } else {
      setAnalysisError('Nothing usable came back. Try a clearer photo.');
    }
  };

  const callAnalyze = async (type: ScanType, body: Record<string, unknown>) => {
    setAnalyzing(type);
    setAnalysisError(null);
    setAnalysisSuccess(null);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      // The reader is sometimes swamped. If so, wait a few seconds and ask again, up to three goes in all.
      let res!: Response;
      let data: any = {};
      for (let n = 1; n <= 3; n++) {
        setAnalyzeTry(n);
        const controller = new AbortController();
        timeout = setTimeout(() => controller.abort(), 40000);
        res = await fetch('/api/pantry/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ type, ...body }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        data = await res.json().catch(() => ({}));
        if (!(res.status === 503 && data.busy) || n === 3) break;
        await new Promise((r) => setTimeout(r, 4000));
      }
      if (!res.ok) {
        throw new Error(
          res.status === 401
            ? 'Start a family group first, because the scanner and recipe writer are for groups. You can still add a recipe by hand or from a web link.'
            : res.status === 413
              ? 'That photo is too big to send. Try a smaller one.'
              : data.error || 'The scanner couldn’t read that.'
        );
      }
      processApiResult(type, data);
      if (type === 'recipe-text') setAiRecipePrompt('');
    } catch (err: any) {
      setAnalysisError(
        err?.name === 'AbortError'
          ? 'That took too long. Check your connection and try again.'
          : err?.message || 'Something went wrong. Please try again.'
      );
    } finally {
      clearTimeout(timeout);
      setAnalyzing(null);
      setAnalyzeTry(1);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const type = currentUploadType;
    const reader = new FileReader();
    // Full-size phone photos are too big to upload (the host stops at about 4.5 MB), so shrink first.
    reader.onload = async () => {
      setAnalyzing(type);
      const prepared = await preparePhotoForUpload(reader.result as string, file.type || 'image/jpeg');
      if (!prepared.ok) {
        setAnalyzing(null);
        setAnalysisError(prepared.error);
        return;
      }
      callAnalyze(type, { imageBase64: prepared.imageBase64, mimeType: prepared.mimeType });
    };
    reader.onerror = () => setAnalysisError('Couldn’t read that image file.');
    reader.readAsDataURL(file);
  };

  const redCount = pantry.filter((p) => p.freshness === 'red').length;

  const filteredWorld = worldRecipes.filter((r) => {
    if (worldCuisine === 'other') {
      if (POPULAR_CUISINES.some((c) => c.id === r.cuisine)) return false;
    } else if (worldCuisine !== 'all' && r.cuisine !== worldCuisine) return false;
    if (rejectedMealIds.includes(r.id)) return false;
    if (!mealPassesRestrictions(r, restrictions.avoid, mealFitsDiets(r.ingredients, restrictions.diets))) return false;
    const q = vaultSearch.trim().toLowerCase();
    return (
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.cuisine.toLowerCase().includes(q) ||
      (r.origin || '').toLowerCase().includes(q) ||
      r.ingredients.some((i) => i.toLowerCase().includes(q))
    );
  });

  // The World Kitchen opens on a short list of picks (varied cuisines, loved ingredients first). Remove one, or add it
  // to our recipes, and the next dish takes its place. Searching or choosing a cuisine looks through the whole library.
  const WORLD_PICKS = 30;
  const inOurs = new Set(meals.map((m) => m.id));
  const worldAvailable = worldRecipes.filter(
    (r) => !rejectedMealIds.includes(r.id) && !inOurs.has(r.id) && mealPassesRestrictions(r, restrictions.avoid, mealFitsDiets(r.ingredients, restrictions.diets))
  );
  const browsingPicks = recipeScope === 'world' && worldCuisine === 'all' && !vaultSearch.trim();
  const worldPicks = (() => {
    const ranked = [...worldAvailable].sort((a, b) => lovedCount(b, likedIngredients) - lovedCount(a, likedIngredients));
    const byCuisine = new Map<string, Meal[]>();
    for (const r of ranked) byCuisine.set(r.cuisine, [...(byCuisine.get(r.cuisine) || []), r]);
    const lanes = [...byCuisine.values()];
    const out: Meal[] = [];
    for (let i = 0; out.length < WORLD_PICKS && lanes.some((l) => l.length > i); i++) {
      for (const lane of lanes) if (lane[i] && out.length < WORLD_PICKS) out.push(lane[i]);
    }
    return out;
  })();

  const eligibleVaultMeals = meals.filter((meal) =>
    mealPassesRestrictions(meal, restrictions.avoid, mealFitsDiets(meal.ingredients, restrictions.diets))
  );
  const hiddenRecipesByPrefs = meals.length - eligibleVaultMeals.length;

  const filteredVaultMeals = eligibleVaultMeals.filter((meal) => {
    const q = vaultSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      meal.title.toLowerCase().includes(q) ||
      meal.cuisine.toLowerCase().includes(q) ||
      meal.ingredients.some((i) => i.toLowerCase().includes(q));
    if (!matchesSearch) return false;
    if (vaultFilter === 'favorites') return meal.isFavorite;
    if (vaultFilter === '5star') return meal.rating === 5;
    if (vaultFilter === '20m') return meal.timeStake === '20m';
    if (vaultFilter === 'clearout') return getMealPantryMatch(meal).redMatchedItems.length > 0;
    return true;
  });

  const handleSaveManualRecipe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim()) return;
    const rawIngs = parseIngredientInput(customIngredients);
    const rawSteps = normalizeStepLines(customSteps.split(/\r?\n/));
    const cleaned = normalizeIngredientsAndSteps(rawIngs, rawSteps);
    const mins = customTime === '20m' ? 20 : customTime === '30m' ? 30 : customTime === '60m' ? 60 : 90;
    const stepList = cleaned.steps.length > 0 ? spreadOffsets(cleaned.steps, mins) : [];
    const saved = addMeal({
      title: customTitle.trim(),
      description: customDesc.trim() || `A ${customCuisine} favourite, ready in ${timeLabel(customTime).toLowerCase()}.`,
      cuisine: customCuisine,
      timeStake: customTime,
      effort: customEffort,
      ingredients: cleaned.ingredients,
      prepSteps:
        stepList.length > 0
          ? stepList
          : ['Prep and chop everything (-20m)', 'Cook the main (-12m)', 'Finish the sauce and season (-4m)', 'Serve (-0m)'],
      tags: ['Family recipe', customCuisine],
      source: 'own',
      ...(customImageUrl ? { imageUrl: customImageUrl } : {}),
    });
    // A new recipe goes straight onto the spinner (unless tonight's dinner is already being voted on or cooked).
    const onSpinner = mode === 'single' && !proposedMeal && !agreedMeal && mealFitsDiets(saved.ingredients, diets);
    if (onSpinner) setActiveMealResult(saved);
    flash(onSpinner ? `Saved “${customTitle.trim()}” to your recipes. It's on the spinner now.` : `Saved “${customTitle.trim()}” to your recipes. It's in the spinner's mix.`);
    setCustomTitle('');
    setCustomDesc('');
    setCustomIngredients('');
    setCustomSteps('');
    setCustomImageUrl('');
    setShowAddRecipe(false);
  };

  const tabs: { id: Tab; label: string; count?: number }[] =
    scope === 'fridge'
      ? [
          { id: 'fridge', label: 'In the fridge', count: pantry.length },
          { id: 'cupboard', label: 'Cupboard', count: cupboard.length || undefined },
          { id: 'freezer', label: 'Freezer', count: freezerPortions || undefined },
          { id: 'banned', label: 'Likes & dislikes', count: likedIngredients.length + bannedIngredients.length || undefined },
          { id: 'camera', label: 'Add by photo' },
          { id: 'staples', label: 'Always have' },
        ]
      : [];

  const fridgeCategories = useMemo(() => {
    const cats = Array.from(new Set(pantry.map((p) => (p.category || 'Fridge').trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'en-GB', { sensitivity: 'base' })
    );
    return cats;
  }, [pantry]);

  // A plain render helper (not a component) so rows keep focus across re-renders.
  const renderFreshnessGroup = (level: FreshnessLevel, title: string) => {
    const items = pantry
      .filter((p) => p.freshness === level && (fridgeCategory === 'All' || (p.category || 'Fridge').trim() === fridgeCategory))
      .sort((a, b) => {
        if (a.useBy && b.useBy && a.useBy !== b.useBy) return a.useBy.localeCompare(b.useBy);
        if (a.useBy && !b.useBy) return -1;
        if (!a.useBy && b.useBy) return 1;
        return a.name.localeCompare(b.name, 'en-GB', { sensitivity: 'base' });
      });
    if (items.length === 0) return null;
    return (
      <section aria-label={title}>
        <h3 className="mb-1.5 flex items-center gap-2 px-1 text-[13px] font-semibold text-ink-2">
          <FreshDot level={level} /> {title}
          <span className="font-normal text-ink-3 tabular-nums">{items.length}</span>
        </h3>
        <ul className="editorial-card divide-y divide-line overflow-hidden rounded-[20px] border border-line/90 bg-card">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2.5 py-1.5 pr-1.5 pl-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunk text-[18px] leading-none"
              >
                {itemIcon(item.name)}
              </span>
              <div className="min-w-0 flex-1 py-1">
                <p className="truncate text-[15px] font-medium">{item.name}</p>
                <p className="truncate text-[12px] text-ink-3">
                  {item.category}
                  {item.quantity ? ` · ${item.quantity}` : ''}
                </p>
                {useByLabel(item.useBy) && (
                  <p
                    className={cx(
                      'truncate text-[12px] font-medium',
                      (useByStatus(item.useBy) === 'over' || useByStatus(item.useBy) === 'today') && 'text-tomato',
                      useByStatus(item.useBy) === 'soon' && 'text-saffron',
                      useByStatus(item.useBy) === 'ok' && 'text-ink-3'
                    )}
                  >
                    {useByLabel(item.useBy)}
                  </p>
                )}
              </div>
              <button
                onClick={() => togglePantryFreshness(item.id)}
                aria-label={`${item.name}: ${freshnessLabel(item.freshness)}. Tap to change`}
                title="Tap to change: Fresh → Eat soon → Use next"
                className={cx(
                  'h-9 shrink-0 rounded-full px-3 text-[12px] font-semibold transition-colors',
                  item.freshness === 'red' && 'bg-tomato-soft text-tomato ring-1 ring-tomato/20',
                  item.freshness === 'amber' && 'bg-saffron-soft text-saffron ring-1 ring-saffron/20',
                  item.freshness === 'green' && 'bg-sage-soft text-sage ring-1 ring-sage/15'
                )}
              >
                {freshnessLabel(item.freshness)}
              </button>
              <IconButton label={`Remove ${item.name}`} onClick={() => removePantryItem(item.id)}>
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  const allScanRows: {
    type: ScanType;
    icon: React.ReactNode;
    iconTone: string;
    title: string;
    shortTitle: string;
    shortBenefit: string;
    body: string;
  }[] = [
    {
      type: 'snap-fridge',
      icon: <Refrigerator className="h-5 w-5" />,
      iconTone: 'bg-sage-soft text-sage',
      title: 'Scan fridge',
      shortTitle: 'Scan fridge',
      shortBenefit: 'Spots what needs eating next',
      body: 'Lists fresh ingredients and flags what needs using up so Spin can rescue them before they spoil.',
    },
    {
      type: 'snap-cupboard',
      icon: <Package className="h-5 w-5" />,
      iconTone: 'bg-saffron-soft text-saffron',
      title: 'Scan cupboard',
      shortTitle: 'Scan cupboard',
      shortBenefit: 'Logs tins, spices & sauces',
      body: 'Captures your dry goods, jars and spices so Dinner Spinner matches recipes to what you already own.',
    },
    {
      type: 'snap-freezer',
      icon: <Snowflake className="h-5 w-5" />,
      iconTone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
      title: 'Scan freezer',
      shortTitle: 'Scan freezer',
      shortBenefit: 'Tracks frozen meals & veg',
      body: 'Logs frozen veg, meat and batch-cooked portions so nothing gets forgotten at the back of a drawer.',
    },
    {
      type: 'scan-receipt',
      icon: <Receipt className="h-5 w-5" />,
      iconTone: 'bg-tomato-soft text-tomato',
      title: 'Scan receipt',
      shortTitle: 'Scan receipt',
      shortBenefit: 'Auto-stocks all 3 + cashback',
      body: 'Sorts your supermarket shop into fridge, cupboard & freezer in one snap and checks live UK cashback.',
    },
    {
      type: 'recipe-photo',
      icon: <BookOpen className="h-5 w-5" />,
      iconTone: 'bg-sunk text-ink-2',
      title: 'Recipe page or plate',
      shortTitle: 'Recipe photo',
      shortBenefit: 'Turns a photo into a recipe',
      body: 'Turns a cookbook page or dish photo into a saved recipe with a cooking timeline.',
    },
  ];
  // Recipe photos now live in the "Add a recipe" panel with the other ways in.
  const scanRows = allScanRows.filter((r) => scope !== 'recipes' && r.type !== 'recipe-photo');

  const renderScan = () => (
    <div className="space-y-4">
      <Card className="p-3.5">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tomato-soft text-tomato">
            <Camera className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold text-ink">Skip the typing — scan in seconds</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-2">
              Keeping your kitchen stocked lets Spin suggest meals from what you already have, cut down waste, avoid double-buying, and spot receipt cashback.
            </p>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full bg-sage-soft px-2.5 py-0.5 text-sage">Smarter spins</span>
          <span className="rounded-full bg-saffron-soft px-2.5 py-0.5 text-saffron">Less food waste</span>
          <span className="rounded-full bg-tomato-soft px-2.5 py-0.5 text-tomato">Live UK cashback</span>
        </div>
      </Card>

      <ul className="space-y-2">
        {scanRows.map((row) => (
          <li key={row.type}>
            <Card as="div" className="flex items-center gap-3 p-3">
              <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', row.iconTone)}>
                {analyzing === row.type ? <LoaderCircle className="h-5 w-5 animate-spin" /> : row.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{row.title}</p>
                <p className="text-[12px] leading-snug text-ink-2">{row.body}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Button size="sm" variant="primary" disabled={!!analyzing} onClick={() => triggerCameraUpload(row.type, 'camera')}>
                  <Camera className="h-3.5 w-3.5" /> Scan
                </Button>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!!analyzing}
                    onClick={() => triggerCameraUpload(row.type, 'library')}
                    className="min-h-6 text-[12px] font-semibold text-ink-3 hover:text-ink disabled:opacity-50"
                  >
                    Library
                  </button>
                  {row.type !== 'recipe-photo' && row.type !== 'scan-receipt' && (
                    <button
                      type="button"
                      disabled={!!analyzing}
                      onClick={() => callAnalyze(row.type, { textPrompt: 'Sample', demo: true })}
                      className="min-h-6 text-[12px] font-semibold text-ink-3 hover:text-ink disabled:opacity-50"
                    >
                      Sample
                    </button>
                  )}
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {analyzing && (
        <p className="rounded-xl bg-saffron-soft px-3 py-2.5 text-[13px] text-ink" role="status">
          <span className="font-semibold">Working on it. Please wait, this can take up to a minute.</span>{' '}
          {analyzeTry > 1 ? `The reader is busy, so we're trying again (go ${analyzeTry} of 3). ` : ''}Keep this screen open until it finishes.
        </p>
      )}
      {receiptCashbackResult && (
        <Button variant="secondary" block onClick={() => setReceiptCashbackOpen(true)}>
          <Receipt className="h-4 w-4 text-sage" />
          View last receipt cashback check
          {receiptCashbackResult.matchedItems.length > 0
            ? ` (${receiptCashbackResult.matchedItems.length} ${receiptCashbackResult.matchedItems.length === 1 ? 'match' : 'matches'})`
            : ''}
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        type="file"
        ref={cameraInputRef}
        onChange={handleFileChange}
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {scope === 'fridge' && (
        <PageHeader
          title="Kitchen"
          subtitle={
            redCount > 0
              ? `${redCount} ${redCount === 1 ? 'thing needs' : 'things need'} using up. Turn on “use up first” on Spin to rescue them.`
              : 'Fridge, cupboard and freezer in one place.'
          }
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setUsedTodayInitial(null);
                setUsedTodayOpen(true);
              }}
              className="border-tomato/30 bg-tomato-soft/60 text-tomato hover:border-tomato/55 hover:bg-tomato-soft"
            >
              <MinusCircle className="h-3.5 w-3.5" /> Used up
            </Button>
          }
        />
      )}
      {scope === 'shop' && (
        <PageHeader
          title="Shopping"
          subtitle="One list for the whole household. Open a recipe and tick what you have; the rest lands here."
        />
      )}
      {scope === 'recipes' && (
        <PageHeader
          title="Recipes"
          subtitle="Your dishes and 119 world classics. Tap one for the method, then add it to your rotation."
          action={
            <Button variant={showAddRecipe ? 'secondary' : 'primary'} size="sm" onClick={() => setShowAddRecipe((v) => !v)} aria-expanded={showAddRecipe}>
              {showAddRecipe ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showAddRecipe ? 'Close' : 'Add recipe'}
            </Button>
          }
        />
      )}

      {scope === 'fridge' && (() => {
        const q = kitchenQuery.trim();
        const hits = q ? searchKitchen(q, { pantry, cupboard, freezer, staples }) : [];
        const onList = q && shoppingList.some((s) => !s.checked && s.name.trim().toLowerCase() === q.toLowerCase());
        const PLACE_LABEL = { fridge: 'Fridge', cupboard: 'Cupboard', freezer: 'Freezer', staples: 'Always have' } as const;
        return (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
              <input
                type="search"
                value={kitchenQuery}
                onChange={(e) => {
                  setKitchenQuery(e.target.value);
                  setUsedUpNote(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setKitchenQuery('');
                }}
                placeholder="Do we have…? Search fridge, cupboard & freezer"
                aria-label="Search the kitchen"
                enterKeyHint="search"
                autoComplete="off"
                className="h-11 w-full rounded-2xl border border-line bg-card pr-10 pl-10 text-[15px] text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-tomato/30 [&::-webkit-search-cancel-button]:hidden"
              />
              {kitchenQuery && (
                <button
                  type="button"
                  onClick={() => setKitchenQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:bg-sunk hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {usedUpNote && (
              <p role="status" className="fade-up flex items-center gap-2 rounded-2xl border border-sage/30 bg-sage-soft/60 px-3.5 py-2.5 text-[13.5px] text-ink">
                <Check className="h-4 w-4 shrink-0 text-sage" strokeWidth={2.6} />
                <span className="min-w-0 flex-1">{usedUpNote}</span>
                <button type="button" onClick={undoUsedUp} className="shrink-0 rounded-full px-2 py-1 text-[13px] font-semibold text-tomato hover:underline">
                  Undo
                </button>
                <button type="button" onClick={() => setUsedUpNote(null)} aria-label="Dismiss" className="shrink-0 text-ink-3 hover:text-ink">
                  <X className="h-4 w-4" />
                </button>
              </p>
            )}

            {q && (
              <div aria-live="polite">
                {hits.length > 0 ? (
                  <ul className="editorial-card divide-y divide-line overflow-hidden rounded-[20px] border border-line/90 bg-card">
                    {hits.slice(0, 12).map((h) => (
                      <li key={`${h.place}-${h.id}`} className="flex items-center gap-1 pr-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab(h.place);
                            setKitchenQuery('');
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pr-1 pl-3 text-left hover:bg-sunk/60"
                        >
                          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunk text-[18px] leading-none">
                            {h.place === 'freezer' ? freezerIcon(h.name) : itemIcon(h.name)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium text-ink">{h.name}</span>
                            <span className="flex min-w-0 items-center gap-1 text-[12px]">
                              <span
                                className={cx(
                                  'inline-flex shrink-0 items-center gap-0.5 font-semibold',
                                  h.place === 'freezer' ? 'text-sky-700 dark:text-sky-300' : 'text-sage'
                                )}
                              >
                                {h.place === 'freezer' && <Snowflake className="h-3 w-3" />}
                                {PLACE_LABEL[h.place]}
                              </span>
                              {h.place !== 'staples' && (
                                <span className={cx('truncate', h.warn ? 'text-tomato' : 'text-ink-3')}>· {h.detail}</span>
                              )}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => useUpAndReorder(h)}
                          aria-label={`${h.name} is used up: remove it from the kitchen and add it to the shopping list`}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-tomato/30 bg-tomato-soft/60 px-2.5 text-[12.5px] font-semibold text-tomato hover:border-tomato/60"
                        >
                          <ShoppingBasket className="h-3.5 w-3.5" /> Used up
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-[20px] border border-line bg-card px-3.5 py-3">
                    <p className="min-w-0 text-[14px] text-ink-2">
                      No <strong className="text-ink">{q}</strong> in the kitchen.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!!onList}
                      onClick={() => addShoppingItems([q])}
                    >
                      {onList ? (
                        <>
                          <Check className="h-4 w-4" /> On the list
                        </>
                      ) : (
                        <>
                          <ShoppingBasket className="h-4 w-4" /> Add to list
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {scope === 'fridge' && activeTab !== 'camera' && (
        <section
          aria-label="Scan your kitchen"
          className="editorial-card rounded-[22px] border border-tomato/20 bg-gradient-to-br from-card via-card to-tomato-soft/35 p-3.5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tomato text-white shadow-xs">
                <Camera className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-[17px] leading-tight font-semibold text-ink">Scan your kitchen</h2>
                <p className="mt-0.5 text-[12px] leading-snug text-ink-2">
                  Snap a shelf or receipt — no typing, smarter spins, less waste &amp; live cashback.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('camera')}
              className="shrink-0 rounded-full px-2 py-1 text-[11.5px] font-semibold text-tomato hover:bg-tomato-soft/70"
            >
              Library
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {scanRows.map((row) => (
              <button
                key={row.type}
                type="button"
                disabled={!!analyzing}
                onClick={() => triggerCameraUpload(row.type, 'camera')}
                className="group flex items-center gap-2.5 rounded-2xl border border-line/90 bg-card/95 p-2.5 text-left transition-[transform,border-color,background-color] duration-150 hover:border-line-strong hover:bg-sunk/40 active:scale-[0.98] disabled:opacity-60"
              >
                <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl', row.iconTone)}>
                  {analyzing === row.type ? <LoaderCircle className="h-4 w-4 animate-spin" /> : row.icon}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-bold leading-tight text-ink">{row.shortTitle}</span>
                  <span className="mt-0.5 block truncate text-[11px] leading-tight text-ink-3">{row.shortBenefit}</span>
                </span>
              </button>
            ))}
          </div>

          {analyzing && (
            <p className="mt-2.5 rounded-xl bg-saffron-soft px-3 py-2 text-[12.5px] text-ink" role="status">
              <span className="font-semibold">Scanning photo…</span> This can take up to a minute. Keep this screen open.
            </p>
          )}
        </section>
      )}

      {tabs.length > 0 && (
        <div className="space-y-2.5" role="tablist" aria-label="Kitchen sections">
          {/* Primary 3-way Kitchen Storage Cards */}
          <div className="grid grid-cols-3 gap-2">
            {tabs.slice(0, 3).map((tab) => {
              const selected = activeTab === tab.id;
              const meta =
                tab.id === 'fridge'
                  ? {
                      title: 'Fridge',
                      unit: 'items',
                      icon: <Refrigerator className="h-4.5 w-4.5" aria-hidden="true" />,
                      activeCard: 'border-sage/45 bg-sage-soft text-sage shadow-[0_6px_16px_-10px_rgba(51,98,68,0.55)]',
                      iconIdle: 'bg-sage-soft/75 text-sage',
                      iconActive: 'bg-sage text-white',
                      alert: redCount > 0,
                    }
                  : tab.id === 'cupboard'
                    ? {
                        title: 'Cupboard',
                        unit: 'stocked',
                        icon: <Package className="h-4.5 w-4.5" aria-hidden="true" />,
                        activeCard: 'border-saffron/45 bg-saffron-soft text-saffron shadow-[0_6px_16px_-10px_rgba(156,100,14,0.45)]',
                        iconIdle: 'bg-saffron-soft/80 text-saffron',
                        iconActive: 'bg-saffron text-white',
                        alert: false,
                      }
                    : {
                        title: 'Freezer',
                        unit: 'portions',
                        icon: <Snowflake className="h-4.5 w-4.5" aria-hidden="true" />,
                        activeCard:
                          'border-sky-600/40 bg-sky-50 text-sky-800 shadow-[0_6px_16px_-10px_rgba(2,132,199,0.4)] dark:border-sky-400/40 dark:bg-sky-950/60 dark:text-sky-200',
                        iconIdle: 'bg-sky-100/80 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
                        iconActive: 'bg-sky-600 text-white dark:bg-sky-500',
                        alert: false,
                      };
              return (
                <button
                  key={tab.id}
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={cx(
                    'relative flex flex-col items-start gap-1.5 rounded-2xl border p-2.5 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.98]',
                    selected
                      ? meta.activeCard
                      : 'border-line bg-card text-ink shadow-[var(--shadow-card)] hover:border-line-strong'
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={cx(
                        'flex h-8 w-8 items-center justify-center rounded-xl transition-colors',
                        selected ? meta.iconActive : meta.iconIdle
                      )}
                    >
                      {meta.icon}
                    </span>
                    <span className={cx('font-display text-[20px] font-bold leading-none tabular-nums', selected ? '' : 'text-ink')}>
                      {tab.count ?? 0}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className={cx('block truncate text-[13.5px] font-bold leading-tight', selected ? '' : 'text-ink')}>
                      {meta.title}
                    </span>
                    <span className={cx('block text-[11px] leading-tight', selected ? 'opacity-80' : 'text-ink-3')}>
                      {meta.alert ? `${redCount} use next` : meta.unit}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Icon-led secondary kitchen tools strip */}
          <div className="grid grid-cols-3 gap-1.5">
            {tabs.slice(3).map((tab) => {
              const selected = activeTab === tab.id;
              const toolIcon =
                tab.id === 'camera' ? (
                  <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : tab.id === 'staples' ? (
                  <Star className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                );
              const shortLabel =
                tab.id === 'camera' ? 'Scan photo' : tab.id === 'staples' ? 'Staples' : 'Likes/Avoid';
              return (
                <button
                  key={tab.id}
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={cx(
                    'flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-[12px] font-semibold transition-colors',
                    selected
                      ? 'border-ink bg-ink text-paper shadow-xs'
                      : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                  )}
                >
                  {toolIcon}
                  <span className="truncate">{shortLabel}</span>
                  {tab.count !== undefined && (
                    <span className={cx('text-[11px] font-normal tabular-nums', selected ? 'opacity-80' : 'text-ink-3')}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {surpriseStep === 'scan' && scope === 'fridge' && (
        <Card className="space-y-3 p-4">
          <p className="text-[15px] font-semibold">Surprise me from the fridge</p>
          <p className="text-[14px] text-ink-2">Take a photo of the open fridge. What it sees is added, then you get a dinner from what is in the house.</p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" block disabled={!!analyzing} onClick={() => triggerCameraUpload('snap-fridge')}>
              <Camera className="h-4 w-4" /> Take the photo
            </Button>
            <Button
              variant="quiet"
              block
              onClick={() => {
                setSurpriseStep('spin');
                setActiveView(0);
              }}
            >
              Skip the photo, spin from what is listed
            </Button>
          </div>
        </Card>
      )}

      {analysisSuccess && (
        <Notice tone="sage" icon={<CircleCheck className="h-4 w-4" />} onDismiss={() => setAnalysisSuccess(null)}>
          {analysisSuccess}
        </Notice>
      )}
      {analysisError && (
        <Notice tone="tomato" icon={<CircleAlert className="h-4 w-4" />} onDismiss={() => setAnalysisError(null)}>
          {analysisError}
        </Notice>
      )}

      <div role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`} className="space-y-4">
        {/* FRIDGE */}
        {activeTab === 'fridge' && (
          <>
            <Card className="space-y-2.5 p-3">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newItemName.trim()) return;
                  addPantryItem({ name: newItemName.trim(), category: 'Fridge', freshness: newItemFreshness, quantity: '', ...(newItemUseBy ? { useBy: newItemUseBy } : {}) });
                  setNewItemName('');
                  setNewItemUseBy('');
                }}
              >
                <TextInput
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder="Add to fridge…"
                  aria-label="New fridge item"
                />
                <Select
                  value={newItemFreshness}
                  onChange={(e) => setNewItemFreshness(e.target.value as FreshnessLevel)}
                  aria-label="Freshness"
                  className="w-[112px] shrink-0"
                >
                  <option value="green">Fresh</option>
                  <option value="amber">Eat soon</option>
                  <option value="red">Use next</option>
                </Select>
                <Button type="submit" variant="primary" disabled={!newItemName.trim()} aria-label="Add item" className="!px-3">
                  <Plus className="h-5 w-5" />
                </Button>
              </form>
              <label className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-2">
                <span className="font-medium">Use by (optional):</span>
                <input
                  type="date"
                  value={newItemUseBy}
                  onChange={(e) => setNewItemUseBy(e.target.value)}
                  className="h-8 rounded-lg border border-line bg-paper px-2 text-[12.5px] text-ink"
                />
                <span className="text-[11.5px] text-ink-3">Auto-flags as Use next 2 days out.</span>
              </label>
            </Card>
            {pantry.length === 0 ? (
              <Card className="p-6 text-center">
                <p className="font-display text-[19px] font-semibold">The fridge is empty</p>
                <p className="mt-1 text-[14px] text-ink-2">Add items above, or scan a receipt to fill it in one go.</p>
                <Button variant="secondary" className="mt-4" onClick={() => setActiveTab('camera')}>
                  <Receipt className="h-4 w-4" /> Scan a receipt
                </Button>
              </Card>
            ) : (
              <>
                {fridgeCategories.length > 1 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter fridge by aisle">
                    {['All', ...fridgeCategories].map((cat) => {
                      const active = fridgeCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setFridgeCategory(cat)}
                          className={cx(
                            'h-8 rounded-full border px-3 text-[12px] font-semibold transition-colors',
                            active
                              ? 'border-sage bg-sage text-white'
                              : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'
                          )}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}
                {renderFreshnessGroup('red', 'Use next')}
                {renderFreshnessGroup('amber', 'Eat soon')}
                {renderFreshnessGroup('green', 'Fresh')}
              </>
            )}
          </>
        )}

        {/* FREEZER */}
        {activeTab === 'freezer' && (
          <>
            <Card className="p-3.5">
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!freezeName.trim()) return;
                const match = meals.find((m) => m.title.toLowerCase() === freezeName.trim().toLowerCase());
                addFreezerItem({ name: freezeName, portions: freezePortions, mealId: match?.id, note: freezeNote });
                setFreezeName('');
                setFreezeNote('');
              }}
            >
              <div>
                <h2 className="font-display text-[16.5px] font-semibold text-ink">Type what’s going in</h2>
                <p className="text-[12.5px] text-ink-2">For tubs, bags and anything a photo can’t read.</p>
              </div>
              <TextInput
                value={freezeName}
                onChange={(e) => setFreezeName(e.target.value)}
                placeholder="e.g. Chilli, bolognese, frozen peas"
                aria-label="What's going in the freezer"
                list="freezer-dish-suggestions"
                enterKeyHint="done"
              />
              <datalist id="freezer-dish-suggestions">
                {meals.map((m) => (
                  <option key={m.id} value={m.title} />
                ))}
              </datalist>
              <TextInput
                value={freezeNote}
                onChange={(e) => setFreezeNote(e.target.value)}
                placeholder="Container or label (optional), e.g. blue tub"
                aria-label="Container or label (optional)"
                maxLength={120}
              />
              <div className="flex items-center gap-2">
                <div className="flex h-11 items-center rounded-xl border border-line bg-card" role="group" aria-label="Portions">
                  <button
                    type="button"
                    onClick={() => setFreezePortions((n) => Math.max(1, n - 1))}
                    aria-label="Fewer portions"
                    className="flex h-11 w-11 items-center justify-center text-ink-2 hover:text-ink"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[5.5rem] text-center text-[15px] tabular-nums" aria-live="polite">
                    {freezePortions} {freezePortions === 1 ? 'portion' : 'portions'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFreezePortions((n) => Math.min(99, n + 1))}
                    aria-label="More portions"
                    className="flex h-11 w-11 items-center justify-center text-ink-2 hover:text-ink"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <Button type="submit" variant="primary" disabled={!freezeName.trim()} className="flex-1">
                  <Snowflake className="h-4 w-4" /> Add
                </Button>
              </div>
            </form>
            </Card>

            {stocked.length === 0 && finished.length === 0 ? (
              <Card className="p-6 text-center">
                <p className="font-display text-[19px] font-semibold">The freezer list is empty</p>
                <p className="mt-1 text-[14px] text-ink-2">
                  After a batch cook, add it here with how many portions you froze. Tick one off each time you eat it.
                </p>
              </Card>
            ) : (
              <>
                {stocked.length > 0 && (
                  <section aria-label="In the freezer">
                    <h3 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">
                      In the freezer{' '}
                      <span className="font-normal text-ink-3 tabular-nums">
                        {stocked.length} {stocked.length === 1 ? 'meal' : 'meals'} · {freezerPortions}{' '}
                        {freezerPortions === 1 ? 'portion' : 'portions'}
                      </span>
                    </h3>
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
                      {stocked.map((item) => (
                        <li key={item.id} className="flex items-center gap-2.5 py-1.5 pr-1 pl-3">
                          <span
                            aria-hidden="true"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunk text-[18px] leading-none"
                          >
                            {freezerIcon(item.name)}
                          </span>
                          <div className="min-w-0 flex-1 py-1">
                            <p className="truncate text-[15px] font-medium">{item.name}</p>
                            <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-ink-3">
                              <span>{frozenAgo(item)}</span>
                              {item.note && <span className="truncate">· {item.note}</span>}
                              {isEatSoon(item) && <Chip tone="saffron">Eat soon</Chip>}
                            </p>
                          </div>
                          <span
                            className="shrink-0 text-[13px] text-ink-2 tabular-nums"
                            aria-label={`${item.portions} of ${item.totalPortions} portions left`}
                          >
                            {item.portions}/{item.totalPortions}
                          </span>
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => useFreezerPortion(item.id)}
                            aria-label={`Tick off one portion of ${item.name}`}
                          >
                            <Check className="h-4 w-4" strokeWidth={3} /> Ate one
                          </Button>
                          <IconButton label={`Remove ${item.name} from the freezer`} onClick={() => removeFreezerItem(item.id)}>
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {finished.length > 0 && (
                  <details className="text-[14px]">
                    <summary className="cursor-pointer font-semibold text-ink-2">Finished ({finished.length})</summary>
                    <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-card">
                      {finished.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 py-1 pr-1 pl-3">
                          <span className="min-w-0 truncate text-ink-3 line-through">{item.name}</span>
                          <Button
                            variant="quiet"
                            size="sm"
                            onClick={() => putBackFreezerPortion(item.id)}
                            aria-label={`Put one portion of ${item.name} back`}
                          >
                            <Undo2 className="h-4 w-4" /> Put one back
                          </Button>
                        </li>
                      ))}
                    </ul>
                    <Button variant="quiet" size="sm" className="mt-2" onClick={clearUsedFreezer}>
                      Clear finished
                    </Button>
                  </details>
                )}
              </>
            )}
          </>
        )}

        {/* RECIPES */}
        {activeTab === 'vault' && (
          <>
            {showAddRecipe && (
              <Card as="div" className="fade-up space-y-4 p-4">
                <div ref={addFormRef} className="scroll-mt-[68px]">
                  <p className="text-[15px] font-semibold">Add a recipe</p>
                  <p className="mb-3 text-[13px] text-ink-2">Bring in one you already have, or type it below. You’ll check it before it’s saved.</p>
                  <ImportRecipe onDraft={applyDraft} />
                </div>
                {analysisSuccess && (
                  <p role="status" className="rounded-xl bg-sage-soft px-3 py-2 text-[13px] text-sage">
                    {analysisSuccess}
                  </p>
                )}
                <p className="border-t border-line pt-4 text-[13px] font-semibold text-ink-2">Check it over, or type it in yourself</p>
                {(
                  <form onSubmit={handleSaveManualRecipe} className="space-y-2">
                    <TextInput value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} placeholder="Dish name" aria-label="Dish name" required />
                    <TextInput value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} placeholder="One line about it (optional)" aria-label="Description" />
                    <div className="grid grid-cols-3 gap-2">
                      <Select value={customCuisine} onChange={(e) => setCustomCuisine(e.target.value)} aria-label="Cuisine">
                        {Array.from(new Set(['British', 'Italian', 'Indian', 'Mexican', 'Chinese', 'Thai', 'Greek', 'French', 'Japanese', customCuisine, 'Other'])).map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                      <Select value={customTime} onChange={(e) => setCustomTime(e.target.value as TimeStake)} aria-label="Time">
                        <option value="20m">20 min</option>
                        <option value="30m">30 min</option>
                        <option value="60m">1 hour</option>
                        <option value="all-day">All day</option>
                      </Select>
                      <Select value={customEffort} onChange={(e) => setCustomEffort(e.target.value as EffortLevel)} aria-label="Effort">
                        <option value="one-pot">One pot</option>
                        <option value="standard">Standard</option>
                        <option value="chef-mode">Chef mode</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between px-1 text-[12.5px]">
                        <label htmlFor="draft-ingredients" className="font-semibold text-ink-2">
                          Ingredients
                        </label>
                        <span className="text-ink-3 tabular-nums">
                          {parseIngredientInput(customIngredients).length} items · one per line
                        </span>
                      </div>
                      <textarea
                        id="draft-ingredients"
                        value={customIngredients}
                        onChange={(e) => setCustomIngredients(e.target.value)}
                        rows={5}
                        placeholder={'500g chicken thighs, diced\n1 onion, finely chopped\n2 garlic cloves, crushed'}
                        aria-label="Ingredients"
                        className="w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-[14px] leading-relaxed placeholder:text-ink-3 focus:border-tomato/60 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between px-1 text-[12.5px]">
                        <label htmlFor="draft-steps" className="font-semibold text-ink-2">
                          Method steps
                        </label>
                        <span className="text-ink-3 tabular-nums">
                          {normalizeStepLines(customSteps.split(/\r?\n/)).length} steps · one per line
                        </span>
                      </div>
                      <textarea
                        id="draft-steps"
                        value={customSteps}
                        onChange={(e) => setCustomSteps(e.target.value)}
                        rows={5}
                        placeholder={'Fry the onion for 5 mins (-25m)\nBrown the chicken (-15m)\nSimmer and serve (-0m)'}
                        aria-label="Steps"
                        className="w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-[14px] leading-relaxed placeholder:text-ink-3 focus:border-tomato/60 focus:outline-none"
                      />
                    </div>
                    <Button type="submit" variant="primary" block disabled={!customTitle.trim()}>
                      Save recipe
                    </Button>
                  </form>
                )}
              </Card>
            )}

            <Segmented<'ours' | 'world'>
              label="Recipe collection"
              value={recipeScope}
              onChange={setRecipeScope}
              options={[
                { value: 'ours', label: `Our recipes · ${eligibleVaultMeals.length}` },
                { value: 'world', label: `World kitchen · ${worldAvailable.length}` },
              ]}
            />
            {recipeScope === 'ours' && hiddenRecipesByPrefs > 0 && (
              <p className="px-1 text-[12px] text-ink-3">
                {hiddenRecipesByPrefs} {hiddenRecipesByPrefs === 1 ? 'recipe' : 'recipes'} hidden by household dislikes or diets.
              </p>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-3" />
              <TextInput
                type="search"
                value={vaultSearch}
                onChange={(e) => setVaultSearch(e.target.value)}
                placeholder={recipeScope === 'world' ? 'Search 46 cuisines' : 'Search dishes or ingredients'}
                aria-label="Search recipes"
                className="pl-10"
              />
            </div>

            {recipeScope === 'ours' ? (
              <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-none" role="radiogroup" aria-label="Filter recipes">
                {(
                  [
                    ['all', 'All'],
                    ['favorites', 'Favourites'],
                    ['5star', 'Five-star'],
                    ['20m', '20 min'],
                    ['clearout', 'Uses up fridge'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    role="radio"
                    aria-checked={vaultFilter === id}
                    onClick={() => setVaultFilter(id)}
                    className={cx(
                      'h-10 shrink-0 rounded-full border px-3.5 text-[13px] font-medium transition-colors',
                      vaultFilter === id ? 'border-ink bg-ink text-paper' : 'border-line text-ink-2 hover:border-line-strong'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-none" role="radiogroup" aria-label="Cuisine">
                  {[{ id: 'all', label: 'All' }, ...POPULAR_CUISINES, { id: 'other', label: 'Other' }].map((c) => (
                    <button
                      key={c.id}
                      role="radio"
                      aria-checked={worldCuisine === c.id}
                      onClick={() => setWorldCuisine(c.id)}
                      className={cx(
                        'flex h-10 shrink-0 items-center gap-2 rounded-full border pl-2 pr-3.5 text-[13px] font-medium transition-colors',
                        worldCuisine === c.id ? 'border-ink bg-ink text-paper' : 'border-line bg-card/80 text-ink-2 hover:border-line-strong'
                      )}
                    >
                      <img
                        src={cuisinePhotoUrl(c.id)}
                        alt=""
                        width={22}
                        height={22}
                        loading="lazy"
                        className="h-[22px] w-[22px] shrink-0 rounded-full object-cover ring-1 ring-black/12"
                      />
                      {c.label}
                    </button>
                  ))}
                </div>
                {worldCuisine !== 'all' && (
                  <button
                    onClick={() => setWorldCuisine('all')}
                    className="inline-flex min-h-11 items-center gap-1 px-1 text-[14px] font-semibold text-ink-2 hover:text-ink"
                  >
                    <ChevronLeft className="h-4 w-4" /> Back to all cuisines
                  </button>
                )}
              </div>
            )}

            {(recipeScope === 'ours' ? filteredVaultMeals : browsingPicks ? worldPicks : filteredWorld).length === 0 ? (
              <p className="py-8 text-center text-[14px] text-ink-2">Nothing matches. Try another search.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3">
                {(recipeScope === 'ours' ? filteredVaultMeals : browsingPicks ? worldPicks : filteredWorld).map((meal) => {
                  const match = getMealPantryMatch(meal);
                  const added = recipeScope === 'world' && meals.some((m) => m.id === meal.id);
                  const resolvedPhoto = resolveMealPhoto(meal);
                  return (
                    <li key={meal.id} className="flex flex-col">
                      <div className="editorial-card group relative flex flex-1 flex-col overflow-hidden rounded-[20px] border border-line/90 bg-card transition-all hover:border-line-strong">
                        <button
                          onClick={() => setSheetMeal(meal)}
                          className="flex flex-1 flex-col text-left"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-sunk">
                            <img
                              src={resolvedPhoto.url}
                              alt=""
                              loading="lazy"
                              onError={(e) => {
                                if (!e.currentTarget.src.endsWith(resolvedPhoto.fallbackUrl)) {
                                  e.currentTarget.src = resolvedPhoto.fallbackUrl;
                                }
                              }}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/52 via-transparent to-black/15" />
                            <span className="absolute bottom-2 left-2 rounded-full bg-black/58 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                              {timeLabel(meal.timeStake)}
                            </span>
                            {meal.rating === 5 && (
                              <span className="absolute top-2 left-2 inline-flex items-center gap-0.5 rounded-full bg-brass px-2 py-0.5 text-[10.5px] font-bold text-enamel shadow-xs">
                                <Star className="h-2.5 w-2.5 fill-current" /> 5★
                              </span>
                            )}
                            {added && (
                              <span className="absolute bottom-2 right-2 rounded-full bg-sage px-2 py-0.5 text-[10.5px] font-bold text-white">
                                Added
                              </span>
                            )}
                            {recipeScope === 'ours' && meal.isFavorite && (
                              <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-card/90 text-tomato shadow-xs">
                                <Heart className="h-3.5 w-3.5 fill-current" aria-label="Favourite" />
                              </span>
                            )}
                          </div>

                          <div className="flex flex-1 flex-col justify-between p-3">
                            <div>
                              <span className="line-clamp-2 font-display text-[15.5px] leading-[1.18] font-semibold text-ink">
                                {meal.title}
                              </span>
                              <span className="mt-1 block truncate text-[11.5px] text-ink-2">
                                {recipeScope === 'world' ? meal.origin || meal.cuisine : meal.cuisine}
                                {meal.tweaks && (meal.tweaks.extraIngredients.length + meal.tweaks.extraSteps.length > 0) ? ' · tweaked' : ''}
                              </span>
                            </div>

                            <div className="mt-2.5">
                              {recipeScope === 'ours' && match.redMatchedItems.length > 0 ? (
                                <span className="inline-block max-w-full truncate rounded-full bg-tomato-soft px-2 py-0.5 text-[11px] font-semibold text-tomato">
                                  Uses up {match.redMatchedItems[0]}
                                </span>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[11px] text-ink-3 tabular-nums">
                                    <span>Stock</span>
                                    <span className="font-semibold text-ink-2">
                                      {match.matchedCount}/{match.totalCount}
                                    </span>
                                  </div>
                                  <div className="h-1 overflow-hidden rounded-full bg-line">
                                    <div className="h-full rounded-full bg-sage" style={{ width: `${match.matchPercentage}%` }} />
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </button>

                        {!added && (
                          <button
                            aria-label={`Remove ${meal.title}`}
                            aria-expanded={confirmRemove === meal.id}
                            onClick={() => setConfirmRemove(confirmRemove === meal.id ? null : meal.id)}
                            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/48 text-white/85 backdrop-blur-xs transition-colors hover:bg-tomato hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {confirmRemove === meal.id && (
                        <div className="fade-up mt-1.5 rounded-2xl border border-tomato/25 bg-tomato-soft p-3 text-[13px] text-tomato">
                          <p>
                            {recipeScope === 'ours'
                              ? `Remove “${meal.title}”? We’ll swap in a similar dish.`
                              : `Hide “${meal.title}” from World Kitchen?`}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Button variant="secondary" size="sm" onClick={() => setConfirmRemove(null)}>
                              Keep
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => {
                                setConfirmRemove(null);
                                if (recipeScope === 'ours') {
                                  const replacement = rejectMeal(meal.id);
                                  flash(
                                    replacement
                                      ? `“${meal.title}” removed. “${replacement.title}” has taken its place.`
                                      : `“${meal.title}” removed.`
                                  );
                                } else {
                                  hideLibraryRecipe(meal.id);
                                  flash(`“${meal.title}” taken out of the World Kitchen.`);
                                }
                              }}
                            >
                              {recipeScope === 'ours' ? 'Swap' : 'Hide'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {browsingPicks && worldAvailable.length > worldPicks.length && (
              <p className="px-1 text-center text-[12px] text-ink-3">
                Showing {worldPicks.length} of {worldAvailable.length} dishes. Search or choose a cuisine to see them all.
              </p>
            )}

            {recipeScope === 'ours' && (
              <div className="space-y-3 border-t border-line pt-3">
                {rejectedMealIds.length > 0 && (
                  <details className="text-[14px]">
                    <summary className="cursor-pointer font-semibold text-ink-2">
                      Hidden dishes ({rejectedMealIds.length})
                    </summary>
                    <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-card">
                      {rejectedMealIds.map((id) => {
                        const dish = worldRecipes.find((r) => r.id === id) || INITIAL_MEALS.find((m) => m.id === id);
                        return (
                          <li key={id} className="flex items-center justify-between gap-2 px-3 py-2">
                            <span className="truncate">{dish?.title || id}</span>
                            <Button variant="quiet" size="sm" onClick={() => restoreRejected(id)}>
                              Bring back
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </>
        )}

        {/* SHOPPING */}
        {activeTab === 'missing' && (
          <>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-sunk px-3 py-2.5 text-[13px]">
              <span className="flex items-center gap-2 text-ink-2">
                <span
                  className={cx(
                    'h-2 w-2 shrink-0 rounded-full',
                    shoppingOnline ? 'bg-sage' : shoppingOnline === false ? 'bg-saffron' : 'bg-line-strong'
                  )}
                />
                {shoppingOnline
                  ? 'Shared with everyone in the household'
                  : shoppingOnline === false
                  ? 'Offline. Changes sync when you’re back'
                  : 'Only on this phone. Turn on sharing in Household & backup'}
              </span>
              <label className="flex shrink-0 items-center gap-1.5">
                <span className="text-ink-2">I’m</span>
                <select
                  value={meId}
                  onChange={(e) => setMeId(e.target.value)}
                  aria-label="Who is using this phone"
                  className="rounded-lg border border-line bg-card px-2 py-1 text-[13px] font-semibold"
                >
                  <option value="">Choose…</option>
                  {householdMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {!cashbackBannerDismissed && cashbackSummary.matchedItems.length > 0 && (
              <CashbackSavingsBanner
                totalSavings={cashbackSummary.totalPotentialSavings}
                matchedCount={cashbackSummary.matchedItems.length}
                onDismiss={() => setCashbackBannerDismissed(true)}
              />
            )}

            {!preShopBannerDismissed && cashbackNudges.nudgedItems.length > 0 && (
              <CashbackPreShopBanner
                nudgeCount={cashbackNudges.nudgedItems.length}
                potentialSavings={cashbackNudges.totalPotentialNudgeSavings}
                onDismiss={() => setPreShopBannerDismissed(true)}
              />
            )}

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newShopName.trim();
                if (!clean) return;
                const matches = findExistingStockMatches(clean, { pantry, cupboard, freezer });
                if (matches.length > 0) {
                  setShopNudge({ name: clean, matches });
                  return;
                }
                addShoppingItems([clean]);
                setNewShopName('');
                setShopNudge(null);
              }}
            >
              <TextInput
                value={newShopName}
                onChange={(e) => {
                  setNewShopName(e.target.value);
                  if (shopNudge) setShopNudge(null);
                }}
                placeholder="Add to the list"
                aria-label="Add to the shopping list"
              />
              <Button type="submit" variant="primary" disabled={!newShopName.trim()} aria-label="Add" className="!px-3">
                <Plus className="h-5 w-5" />
              </Button>
            </form>

            {/* Live subtle heads-up while typing */}
            {!shopNudge &&
              newShopName.trim().length >= 3 &&
              (() => {
                const live = findExistingStockMatches(newShopName, { pantry, cupboard, freezer });
                if (live.length === 0) return null;
                return (
                  <p className="fade-up flex items-center gap-1.5 px-1 text-[12.5px] font-medium text-saffron">
                    <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Already in your kitchen:{' '}
                      {live
                        .slice(0, 3)
                        .map((m) => `${m.name} (${m.source})`)
                        .join(', ')}
                    </span>
                  </p>
                );
              })()}

            {/* Confirm nudge when submitting an item already in Fridge, Cupboard, or Freezer */}
            {shopNudge && (
              <Card
                role="alertdialog"
                aria-labelledby="shop-nudge-title"
                className="fade-up space-y-3 border-saffron/45 bg-gradient-to-br from-card to-saffron-soft/45 p-4"
              >
                <div className="flex items-start gap-2.5">
                  <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-saffron" />
                  <div className="min-w-0 flex-1">
                    <p id="shop-nudge-title" className="text-[14.5px] font-semibold text-ink">
                      You already have “{shopNudge.name}” in your kitchen
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {shopNudge.matches.map((m) => (
                        <li key={`${m.source}:${m.id}`} className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">
                          <span className="font-medium text-ink">{m.name}</span>
                          <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] font-semibold capitalize text-ink-2">
                            {m.source}
                          </span>
                          {m.freshness && (
                            <span className="text-[11.5px] text-ink-3">{freshnessLabel(m.freshness)}</span>
                          )}
                          {m.detail && !m.freshness && (
                            <span className="text-[11.5px] text-ink-3">{m.detail}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setShopNudge(null);
                      setNewShopName('');
                    }}
                  >
                    Skip, we have it
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      addShoppingItems([shopNudge.name]);
                      setShopNudge(null);
                      setNewShopName('');
                    }}
                  >
                    Buy anyway
                  </Button>
                </div>
              </Card>
            )}

            {shoppingList.length === 0 ? (
              <Card className="p-6 text-center">
                <p className="font-display text-[19px] font-semibold">The list is empty</p>
                <p className="mt-1 text-[14px] text-ink-2">
                  Open a recipe and tick what you have. Whatever’s left lands here for whoever does the shop.
                </p>
                <Button variant="secondary" className="mt-4" onClick={() => setActiveView(5)}>
                  Browse recipes
                </Button>
              </Card>
            ) : (
              <>
                {toBuy.length > 0 && (
                  <div className="flex items-center justify-between gap-3 px-1">
                    <label htmlFor="store-pick" className="text-[13px] text-ink-2">
                      Search items at
                    </label>
                    <Select id="store-pick" value={store} onChange={(e) => setStore(e.target.value as StoreId)} className="!text-[14px]">
                      {STORES.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
                {[
                  { title: 'To buy', items: toBuy },
                  { title: 'In the basket', items: gotIt },
                ].map(
                  (group) =>
                    group.items.length > 0 && (
                      <section key={group.title} aria-label={group.title}>
                        <h3 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">
                          {group.title} <span className="font-normal text-ink-3 tabular-nums">{group.items.length}</span>
                        </h3>
                        <ul className="divide-y divide-line rounded-2xl border border-line bg-card">
                          {group.items.map((item) => {
                            const itemOffers = cashbackSummary.matchesByItemId[item.id];
                            const bestOffer = itemOffers?.[0];
                            const itemNudges = !bestOffer ? cashbackNudges.nudgesByItemId[item.id] : undefined;
                            const bestNudge = itemNudges?.[0];
                            return (
                              <li key={item.id} className="flex flex-col">
                                <div className="flex items-center gap-1 pr-1">
                                  <button
                                    role="checkbox"
                                    aria-checked={item.checked}
                                    onClick={() => toggleShoppingItem(item.id)}
                                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
                                  >
                                    <span
                                      className={cx(
                                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                                        item.checked ? 'border-sage bg-sage text-white' : 'border-line-strong'
                                      )}
                                    >
                                      {item.checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className={cx(
                                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sunk text-[19px] leading-none',
                                        item.checked && 'opacity-40 grayscale'
                                      )}
                                    >
                                      {itemIcon(item.name)}
                                    </span>
                                    <span className="min-w-0">
                                      <span className={cx('block line-clamp-2 text-[15px] leading-snug', item.checked && 'text-ink-3 line-through')}>
                                        {item.name}
                                      </span>
                                      <span className="block truncate text-[12px] text-ink-3">
                                        {item.checked
                                          ? `Got it${item.checkedBy ? ` · ${item.checkedBy}` : ''}`
                                          : [item.quantity, item.forMeal && `for ${item.forMeal}`, item.addedBy && `added by ${item.addedBy}`]
                                              .filter(Boolean)
                                              .join(' · ')}
                                      </span>
                                    </span>
                                  </button>
                                  {!item.checked && (
                                    <a
                                      href={storeInfo.url(item.name)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Find ${item.name} at ${storeInfo.label} (opens a new tab)`}
                                      className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-3 hover:bg-sunk hover:text-ink"
                                    >
                                      <ExternalLink className="h-4 w-4" />
                                    </a>
                                  )}
                                  <IconButton label={`Remove ${item.name}`} onClick={() => removeShoppingItem(item.id)}>
                                    <X className="h-4 w-4" />
                                  </IconButton>
                                </div>
                                {bestOffer && (
                                  <div className="pr-3 pb-2.5 pl-12">
                                    <CashbackItemBadge
                                      offer={bestOffer}
                                      extraCount={itemOffers.length - 1}
                                      onClick={() => setActiveCashbackItem({ itemId: item.id, itemName: item.name, offers: itemOffers })}
                                    />
                                  </div>
                                )}
                                {!bestOffer && bestNudge && (
                                  <div className="pr-3 pb-2.5 pl-12">
                                    <CashbackBrandNudgeBadge
                                      offer={bestNudge}
                                      extraCount={(itemNudges?.length ?? 1) - 1}
                                      onClick={() =>
                                        setActiveCashbackItem({
                                          itemId: item.id,
                                          itemName: item.name,
                                          offers: itemNudges ?? [bestNudge],
                                          isNudge: true,
                                        })
                                      }
                                    />
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    )
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      const text = `Shopping list:\n${toBuy.map((i) => `- ${i.name}`).join('\n') || 'All done!'}`;
                      try {
                        await navigator.clipboard.writeText(text);
                        setCopiedShopping(true);
                        setTimeout(() => setCopiedShopping(false), 2000);
                      } catch {
                        setAnalysisError('Couldn’t copy to the clipboard on this device.');
                      }
                    }}
                  >
                    {copiedShopping ? <Check className="h-4 w-4 text-sage" /> : <Copy className="h-4 w-4" />}
                    {copiedShopping ? 'Copied' : 'Copy list'}
                  </Button>
                  <Button
                    variant="success"
                    disabled={gotIt.length === 0}
                    onClick={() => {
                      const { cupboard: cb, fridge: fr, freezer: fz } = splitReceiptItems(gotIt);
                      if (cb.length) addCupboardItems(cb.map((i) => ({ name: i.name })));
                      fr.forEach((i) => addPantryItem({ name: i.name, category: 'Shopping', freshness: 'green', quantity: '' }));
                      fz.forEach((i) => addFreezerItem({ name: i.name, portions: 1, note: 'From shopping list' }));
                      clearCheckedShopping();
                      const destParts: string[] = [];
                      if (fr.length) destParts.push(`${fr.length} in fridge`);
                      if (cb.length) destParts.push(`${cb.length} in cupboard`);
                      if (fz.length) destParts.push(`${fz.length} in freezer`);
                      const detail = destParts.length ? ` (${destParts.join(', ')})` : '';
                      flash(`Put ${gotIt.length} ${gotIt.length === 1 ? 'item' : 'items'} away${detail}.`);
                    }}
                  >
                    <ShoppingBasket className="h-4 w-4" /> Put away
                  </Button>
                </div>
                <Button variant="primary" block onClick={() => setDeliveryOpen(true)} disabled={toBuy.length === 0}>
                  <Bike className="h-4 w-4" /> Get it delivered
                </Button>
                <Button
                  variant="secondary"
                  block
                  disabled={!!analyzing}
                  onClick={() => triggerCameraUpload('scan-receipt', 'camera')}
                >
                  <Receipt className="h-4 w-4 text-sage" /> Scan till receipt &amp; check cashback
                </Button>
                <p className="text-center text-[12px] text-ink-3">
                  “Put away” moves ticked items into the kitchen, or scan your till receipt to stock fridge, cupboard &amp; freezer and claim cashback.
                </p>
                <DeliverySheet isOpen={deliveryOpen} onClose={() => setDeliveryOpen(false)} items={toBuy.map((i) => i.name)} />
              </>
            )}
            {cashbackSummary.checkedMatchedItems.length > 0 && (
              <ReceiptReminderBar
                checkedSavings={cashbackSummary.checkedPotentialSavings}
                platformNames={cashbackSummary.checkedPlatformNames}
                onOpen={() => setReceiptChecklistOpen(true)}
              />
            )}
            <ReceiptChecklistSheet
              isOpen={receiptChecklistOpen}
              onClose={() => setReceiptChecklistOpen(false)}
              checkedMatches={cashbackSummary.checkedMatchedItems}
              checkedSavings={cashbackSummary.checkedPotentialSavings}
              platformNames={cashbackSummary.checkedPlatformNames}
              onSelectOffer={(itemName, offers) => setActiveCashbackItem({ itemName, offers })}
            />
            {restockSuggestions.length > 0 && (
              <Card className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-[16.5px] leading-tight font-semibold">Needs restocking</p>
                    <p className="mt-0.5 text-[12px] text-ink-2">
                      Recently used up or marked low in your kitchen.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => addShoppingItems(restockSuggestions.map((r) => r.name), 'Restock')}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add all ({restockSuggestions.length})
                  </Button>
                </div>
                <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper/60">
                  {restockSuggestions.slice(0, 8).map((item) => (
                    <li key={item.name} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">{item.name}</p>
                        <p className="text-[11.5px] text-ink-3">
                          {item.reason}
                          {item.usedCount > 1 ? ` · used ${item.usedCount}×` : ''}
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => addShoppingItems([item.name], 'Restock')}>
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}

        {/* SCAN */}
        {activeTab === 'camera' && renderScan()}

        {activeTab === 'cupboard' && <CupboardPanel onScan={() => triggerCameraUpload('snap-cupboard')} />}

        {/* STAPLES */}
        {activeTab === 'staples' && (
          <Card className="space-y-3 p-4">
            <p className="text-[14px] text-ink-2">Things you always have. They count as in stock for every recipe.</p>
            <ul className="flex flex-wrap gap-1.5">
              {staples.map((staple) => (
                <li key={staple} className="inline-flex items-center gap-1 rounded-full bg-sunk py-1 pr-1 pl-3 text-[13px]">
                  {staple}
                  <button onClick={() => removeStaple(staple)} aria-label={`Remove ${staple}`} className="rounded-full p-1 text-ink-3 hover:text-ink">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <form
              className={CHIP_LIST_INPUT}
              onSubmit={(e) => {
                e.preventDefault();
                addStaple(newStapleName);
                setNewStapleName('');
              }}
            >
              <TextInput value={newStapleName} onChange={(e) => setNewStapleName(e.target.value)} placeholder="e.g. Soy sauce" aria-label="New staple" />
              <Button type="submit" variant="secondary" disabled={!newStapleName.trim()}>
                Add
              </Button>
            </form>
          </Card>
        )}

        {/* AVOID */}
        {activeTab === 'banned' && (
          <div className="space-y-3">
          <p className="px-1 text-[13px] text-ink-2">
            {householdCode ? 'Shared with your family group.' : 'On this phone only. Start a family group to share them.'}
          </p>
          <Card className="space-y-3 p-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              <Heart className="h-4 w-4 fill-sage text-sage" /> Likes
            </p>
            <p className="text-[14px] text-ink-2">
              Add what you enjoy and we’ll bring in more dishes built on it, and favour it when replacing anything.
            </p>
            {likedIngredients.length === 0 ? (
              <p className="text-[14px] text-ink-3">Nothing here yet.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {likedIngredients.map((ing) => (
                  <li key={ing} className="inline-flex items-center gap-1 rounded-full bg-sage-soft py-1 pr-1 pl-3 text-[13px] text-sage">
                    {ing}
                    <button onClick={() => removeLikedIngredient(ing)} aria-label={`Stop favouring ${ing}`} className="rounded-full p-1 opacity-70 hover:opacity-100">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className={CHIP_LIST_INPUT}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newLovedName.trim()) return;
                const note = addLikedIngredient(newLovedName.trim());
                if (note) flash(note);
                setNewLovedName('');
              }}
            >
              <TextInput value={newLovedName} onChange={(e) => setNewLovedName(e.target.value)} placeholder="e.g. Chilli" aria-label="Ingredient you love" />
              <Button type="submit" variant="secondary" disabled={!newLovedName.trim()}>
                Like
              </Button>
            </form>
          </Card>
          <Card className="space-y-3 p-4">
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              <Ban className="h-4 w-4 text-tomato" /> Dislikes
            </p>
            <p className="text-[14px] text-ink-2">
              Dishes with these leave your recipes and are replaced by ones you might like. Take an ingredient off and its
              dishes come back.
            </p>
            {bannedIngredients.length === 0 ? (
              <p className="text-[14px] text-ink-3">Nothing on the list.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {bannedIngredients.map((ing) => (
                  <li key={ing} className="inline-flex items-center gap-1 rounded-full bg-tomato-soft py-1 pr-1 pl-3 text-[13px] text-tomato">
                    {ing}
                    <button
                      onClick={() => {
                        const note = toggleBannedIngredient(ing);
                        if (note) flash(note);
                      }}
                      aria-label={`Allow ${ing} again`}
                      className="rounded-full p-1 opacity-70 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className={CHIP_LIST_INPUT}
              onSubmit={(e) => {
                e.preventDefault();
                if (!newBannedName.trim()) return;
                const note = toggleBannedIngredient(newBannedName.trim());
                if (note) flash(note);
                setNewBannedName('');
              }}
            >
              <TextInput value={newBannedName} onChange={(e) => setNewBannedName(e.target.value)} placeholder="e.g. Olives" aria-label="Ingredient to avoid" />
              <Button type="submit" variant="secondary" disabled={!newBannedName.trim()}>
                Avoid
              </Button>
            </form>
            {shelvedMeals.length > 0 && (
              <p className="text-[13px] text-ink-3">
                {shelvedMeals.length} {shelvedMeals.length === 1 ? 'dish is' : 'dishes are'} set aside because of this list.
              </p>
            )}

          </Card>
          <Card className="space-y-3 p-4">
            <p className="text-[15px] font-semibold">Diets and each person’s needs</p>
            <DietPicker value={diets} onToggle={toggleDiet} />
            <MemberPrefs />
          </Card>
          </div>
        )}
      </div>
      {sheetMeal && (
        <RecipeSheet
          meal={sheetMeal}
          onClose={() => setSheetMeal(null)}
          onReplaced={(gone, replacement) =>
            flash(
              replacement
                ? `“${gone.title}” is hidden for good. “${replacement.title}” has taken its place.`
                : `“${gone.title}” is hidden for good.`
            )
          }
        />
      )}
      {usedTodayOpen && (
        <UsedTodaySheet
          isOpen={usedTodayOpen}
          onClose={() => {
            setUsedTodayOpen(false);
            setUsedTodayInitial(null);
          }}
          initialMeal={usedTodayInitial}
        />
      )}
      <ReceiptCashbackSheet
        isOpen={receiptCashbackOpen}
        onClose={() => setReceiptCashbackOpen(false)}
        summary={receiptCashbackResult}
        onSelectOffer={(itemName, offers) => {
          setReceiptCashbackOpen(false);
          setActiveCashbackItem({ itemName, offers });
        }}
      />
      <CashbackOfferSheet
        isOpen={!!activeCashbackItem}
        onClose={() => setActiveCashbackItem(null)}
        itemName={activeCashbackItem?.itemName ?? ''}
        offers={activeCashbackItem?.offers ?? []}
        isNudge={Boolean(activeCashbackItem?.isNudge)}
        onSwapItem={
          activeCashbackItem?.isNudge && activeCashbackItem.itemId
            ? (targetProductName) => {
                removeShoppingItem(activeCashbackItem.itemId!);
                addShoppingItems([targetProductName]);
                flash(`Swapped “${activeCashbackItem.itemName}” to “${targetProductName}” for cashback.`);
              }
            : undefined
        }
      />
    </div>
  );
};
