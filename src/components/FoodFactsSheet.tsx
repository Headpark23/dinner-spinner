import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Barcode, CheckCircle2, ExternalLink, Plus, Search } from 'lucide-react';
import { useDinner } from '../context/DinnerContext';
import { FOOD_FACTS_CREDIT, FoodProduct, Light, productClashes, trafficLight } from '../utils/foodFacts';
import { describeClashes } from '../utils/memberDiets';
import { Button, Chip, Notice, Sheet, TextInput, cx } from './ui';

/** The browser's built-in barcode reader (Chrome on Android, some desktops). Safari doesn't have it yet. */
const BarcodeDetectorCtor: any = typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;

const NUTRI_COLOURS: Record<string, string> = {
  a: 'bg-[#038141] text-white',
  b: 'bg-[#85BB2F] text-white',
  c: 'bg-[#FECB02] text-ink',
  d: 'bg-[#EE8100] text-white',
  e: 'bg-[#E63E11] text-white',
};

const LIGHT_CLASS: Record<Light, string> = {
  low: 'bg-sage-soft text-sage ring-sage/20',
  medium: 'bg-saffron-soft text-saffron ring-saffron/20',
  high: 'bg-tomato-soft text-tomato ring-tomato/20',
};

const fmt = (n: number | null, unit = 'g') => (n == null ? '–' : `${n}${unit}`);

/** Camera view that reads an EAN/UPC barcode and hands back the digits. */
const BarcodeCamera: React.FC<{ onCode: (code: string) => void; onCancel: () => void }> = ({ onCode, onCancel }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new BarcodeDetectorCtor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const found = await detector.detect(videoRef.current);
            if (found[0]?.rawValue) return onCode(found[0].rawValue);
          } catch {
            /* a frame that couldn't be read; try the next one */
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      } catch {
        setError('The camera could not be opened. Type the numbers under the barcode instead.');
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  return (
    <div className="space-y-3">
      {error ? (
        <Notice tone="tomato">{error}</Notice>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-ink">
          <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80" />
          <p className="absolute inset-x-0 bottom-2 text-center text-[13px] font-semibold text-white drop-shadow">Hold the barcode inside the box</p>
        </div>
      )}
      <Button variant="secondary" className="w-full" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
};

const ProductDetail: React.FC<{ product: FoodProduct; onBack: () => void }> = ({ product: p, onBack }) => {
  const { diets, bannedIngredients, householdMembers, addCupboardItems } = useDinner();
  const [added, setAdded] = useState(false);
  const clashes = productClashes(p, { diets, avoid: bannedIngredients }, householdMembers);
  const checked = diets.length > 0 || bannedIngredients.length > 0 || householdMembers.some((m) => m.diets?.length || m.avoid?.length);
  const lights: { key: 'fat' | 'saturates' | 'sugars' | 'salt'; label: string }[] = [
    { key: 'fat', label: 'Fat' },
    { key: 'saturates', label: 'Saturates' },
    { key: 'sugars', label: 'Sugars' },
    { key: 'salt', label: 'Salt' },
  ];

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to results
      </button>

      <div className="flex items-start gap-3">
        {p.image ? (
          <img src={p.image} alt="" className="h-20 w-20 shrink-0 rounded-xl bg-sunk object-contain" />
        ) : (
          <div aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-sunk text-[28px]">🥫</div>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-display text-[20px] font-semibold leading-tight">{p.name}</p>
          <p className="mt-0.5 text-[13px] text-ink-3">{[p.brand, p.quantity].filter(Boolean).join(' · ') || 'Brand not listed'}</p>
          {p.nutriScore && (
            <span className={cx('mt-2 inline-flex items-center rounded-lg px-2 py-1 text-[12px] font-bold uppercase', NUTRI_COLOURS[p.nutriScore])}>
              Nutri-Score {p.nutriScore}
            </span>
          )}
        </div>
      </div>

      {clashes.length > 0 ? (
        <Notice tone="tomato" icon={<AlertTriangle className="h-4 w-4" />}>
          <p className="font-semibold">Not for everyone</p>
          <p className="mt-0.5 text-[13px]">{describeClashes(clashes)}</p>
        </Notice>
      ) : checked ? (
        <Notice tone="sage" icon={<CheckCircle2 className="h-4 w-4" />}>
          Nothing on the label clashes with your family’s diets or avoid lists.
        </Notice>
      ) : null}

      <section aria-label="Nutrition per 100g">
        <h3 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">Per 100g</h3>
        <div className="grid grid-cols-4 gap-1.5">
          {lights.map(({ key, label }) => {
            const value = p.per100[key];
            const light = trafficLight(key, value);
            return (
              <div key={key} className={cx('rounded-xl px-1.5 py-2 text-center ring-1', light ? LIGHT_CLASS[light] : 'bg-sunk text-ink-3 ring-line')}>
                <p className="text-[11px] font-semibold">{label}</p>
                <p className="text-[15px] font-bold tabular-nums">{fmt(value)}</p>
                <p className="text-[10px] uppercase tracking-wide">{light ?? 'n/a'}</p>
              </div>
            );
          })}
        </div>
        <dl className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[12px]">
          {[
            ['Energy', fmt(p.per100.kcal, ' kcal')],
            ['Protein', fmt(p.per100.protein)],
            ['Carbs', fmt(p.per100.carbs)],
            ['Fibre', fmt(p.per100.fibre)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-sunk px-1 py-2">
              <dt className="text-ink-3">{k}</dt>
              <dd className="font-semibold tabular-nums text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Allergens">
        <h3 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">Allergens on the label</h3>
        <div className="flex flex-wrap gap-1.5">
          {p.allergens.length === 0 && <Chip tone="outline">{p.ingredients ? 'None declared' : 'Not recorded yet'}</Chip>}
          {p.allergens.map((a) => (
            <Chip key={a} tone="tomato">
              {a}
            </Chip>
          ))}
          {p.traces.map((t) => (
            <Chip key={`t-${t}`} tone="saffron">
              may contain {t}
            </Chip>
          ))}
          {p.vegan && <Chip tone="sage">vegan</Chip>}
          {!p.vegan && p.vegetarian && <Chip tone="sage">vegetarian</Chip>}
        </div>
      </section>

      {p.ingredients && (
        <details className="rounded-2xl border border-line bg-card px-3.5 py-2.5 text-[13px] text-ink-2">
          <summary className="cursor-pointer font-semibold text-ink">Ingredients</summary>
          <p className="mt-1.5 leading-relaxed">{p.ingredients}</p>
        </details>
      )}

      <Button
        variant="primary"
        className="w-full"
        disabled={added}
        onClick={() => {
          addCupboardItems([{ name: p.brand ? `${p.brand} ${p.name}` : p.name, ...(p.quantity ? { quantity: p.quantity } : {}) }]);
          setAdded(true);
        }}
      >
        {added ? (
          <>
            <CheckCircle2 className="h-4 w-4" /> Added to the cupboard
          </>
        ) : (
          <>
            <Plus className="h-4 w-4" /> Add to the cupboard
          </>
        )}
      </Button>

      <p className="text-[11.5px] leading-relaxed text-ink-3">
        Always check the pack: recipes change and the database is filled in by volunteers.{' '}
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline">
          {FOOD_FACTS_CREDIT} <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </div>
  );
};

/** Look up a shop-bought product's nutrition and allergens, by name or barcode, and check it against the family's diets. */
export const FoodFactsSheet: React.FC<{ isOpen: boolean; onClose: () => void; initialQuery?: string }> = ({
  isOpen,
  onClose,
  initialQuery = '',
}) => {
  const { diets, bannedIngredients, householdMembers } = useDinner();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<FoodProduct[] | null>(null);
  const [selected, setSelected] = useState<FoodProduct | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const lastRun = useRef(0);

  const run = async (q: string) => {
    const words = q.trim();
    if (words.length < 2) return;
    const id = ++lastRun.current;
    setLoading(true);
    setError('');
    setSelected(null);
    try {
      const res = await fetch(`/api/food/search?q=${encodeURIComponent(words)}`);
      const json = await res.json().catch(() => ({}));
      if (id !== lastRun.current) return;
      if (!res.ok) throw new Error(json.error || 'Lookup failed.');
      const products: FoodProduct[] = Array.isArray(json.products) ? json.products : [];
      setResults(products);
      if (products.length === 1 && /^\d+$/.test(words.replace(/[\s-]/g, ''))) setSelected(products[0]);
    } catch (e) {
      if (id === lastRun.current) setError(e instanceof Error ? e.message : 'Lookup failed.');
    } finally {
      if (id === lastRun.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setQuery(initialQuery);
    setResults(null);
    setSelected(null);
    setError('');
    setScanning(false);
    if (initialQuery.trim().length >= 2) run(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialQuery]);

  const onCode = React.useCallback((code: string) => {
    setScanning(false);
    setQuery(code);
    run(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Check a product"
      subtitle="Nutrition and allergens for anything shop-bought"
      labelledBy="food-facts-title"
      tall
    >
      {selected ? (
        <ProductDetail product={selected} onBack={() => setSelected(null)} />
      ) : scanning ? (
        <BarcodeCamera onCode={onCode} onCancel={() => setScanning(false)} />
      ) : (
        <div className="space-y-3.5">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(query);
            }}
          >
            <TextInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Heinz baked beans, or a barcode"
              aria-label="Product name or barcode"
              enterKeyHint="search"
            />
            <Button type="submit" variant="primary" disabled={query.trim().length < 2 || loading} aria-label="Search" className="!px-3.5">
              <Search className="h-5 w-5" />
            </Button>
          </form>

          {BarcodeDetectorCtor && typeof navigator.mediaDevices?.getUserMedia === 'function' && (
            <Button variant="secondary" className="w-full" onClick={() => setScanning(true)}>
              <Barcode className="h-4 w-4 text-tomato" /> Scan a barcode
            </Button>
          )}

          {error && <Notice tone="tomato">{error}</Notice>}
          {loading && <p className="px-1 text-[13px] text-ink-3">Looking it up…</p>}

          {results && !loading && results.length === 0 && (
            <Notice>Nothing found. Try fewer words, the brand name, or the barcode numbers.</Notice>
          )}

          {results && results.length > 0 && !loading && (
            <ul className="editorial-card divide-y divide-line overflow-hidden rounded-[20px] border border-line/90 bg-card">
              {results.map((p) => {
                const clash = productClashes(p, { diets, avoid: bannedIngredients }, householdMembers).length > 0;
                return (
                  <li key={p.barcode}>
                    <button type="button" onClick={() => setSelected(p)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-sunk/60">
                      {p.image ? (
                        <img src={p.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg bg-sunk object-contain" />
                      ) : (
                        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-sunk text-[20px]">🥫</span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium">{p.name}</span>
                        <span className="block truncate text-[12px] text-ink-3">
                          {[p.brand, p.quantity, p.per100.kcal != null && `${p.per100.kcal} kcal/100g`].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      {clash ? (
                        <Chip tone="tomato" className="shrink-0">
                          <AlertTriangle className="h-3 w-3" /> Check
                        </Chip>
                      ) : p.nutriScore ? (
                        <span className={cx('shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase', NUTRI_COLOURS[p.nutriScore])}>{p.nutriScore}</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="px-1 text-[11.5px] leading-relaxed text-ink-3">
            Only what you type is sent, to look the product up. {FOOD_FACTS_CREDIT}.
          </p>
        </div>
      )}
    </Sheet>
  );
};
