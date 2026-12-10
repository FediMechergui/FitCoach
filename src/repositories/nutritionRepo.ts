import { and, desc, eq, gte } from 'drizzle-orm';
import { db } from '@/db/client';
import { atomic } from '@/db/atomic';
import { calendarDate, finiteNumber } from '@/lib/validation';
import { resolveEatenAt } from '@/lib/eatenAt';
import {
  beverageEntries,
  supplementLogs,
  alcoholEntries,
  foodEntries,
  type BeverageType,
  type FoodEntry,
  type MealType,
} from '@/db/schema';
import { BEVERAGE_PRESETS } from '@/data/beverages';
import { estimateFromDescription } from '@/data/foods';
import { scaleMicros, type MicroProfile } from '@/lib/micros';
import { roundGrams, roundKcal } from '@/lib/format';
import { todayISO } from '@/lib/date';
import { PRIMARY_USER_ID } from './userRepo';
import type { FoodForm } from '@/lib/digestion';

// ── Food entries ─────────────────────────────────────────────────────────────
export interface PreciseFoodInput {
  source?: 'manual' | 'catalogue' | 'barcode' | 'ai' | 'supplement' | 'alcohol' | 'plan';
  sourceRef?: string;
  isEstimated?: boolean;
  mealType: MealType;
  foodName: string;
  quantity: number;
  servingSize?: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  /** per-serving vitamins/minerals; scaled by quantity and stored denormalized */
  micros?: Partial<MicroProfile>;
  date?: string;
  /**
   * When eating finished, epoch ms — the digestion clock reads it. Omit for
   * "just now" (the row takes the database default). See lib/eatenAt.
   */
  eatenAt?: number;
  /** liquid or solid — the digestion clock runs liquids faster; omit for solid */
  form?: FoodForm;
}

export function addPreciseFood(input: PreciseFoodInput, userId: number = PRIMARY_USER_ID): number {
  const q = finiteNumber(input.quantity, 'Servings', 0.001, 1000);
  const date = calendarDate(input.date ?? todayISO());
  for (const [label, value] of Object.entries({ calories: input.calories, protein: input.proteinG, carbs: input.carbsG, fat: input.fatG, fiber: input.fiberG ?? 0 })) finiteNumber(value, label, 0, 100000);
  const micros = input.micros ? scaleMicros(input.micros, q) : null;
  const res = db
    .insert(foodEntries)
    .values({
      userId,
      date,
      createdAt: input.eatenAt ?? resolveEatenAt({ kind: 'now' }, date) ?? Date.now(),
      mealType: input.mealType,
      logMode: 'precise',
      foodName: input.foodName,
      servingSize: input.servingSize ?? null,
      quantity: q,
      calories: input.calories * q,
      proteinG: input.proteinG * q,
      carbsG: input.carbsG * q,
      fatG: input.fatG * q,
      fiberG: (input.fiberG ?? 0) * q,
      micros: micros ? JSON.stringify(micros) : null,
      form: input.form ?? null,
      isEstimated: input.isEstimated ?? input.source === 'ai',
      source: input.source ?? 'manual',
      sourceRef: input.sourceRef ?? null,
    })
    .run();
  return Number(res.lastInsertRowId);
}

/** Save the entire meal or day before acknowledging it to the user. */
export function addPreciseFoods(inputs: PreciseFoodInput[], date: string): void {
  atomic(() => {
    for (const input of inputs) addPreciseFood({ ...input, date });
  });
}

/**
 * Honest-log mode (spec §3.5): store the plain-language description and a rough
 * macro estimate flagged `isEstimated`. If the caller overrides macros (user
 * adjusted the estimate) those are used verbatim.
 */
export function addHonestFood(
  input: {
    mealType: MealType;
    description: string;
    override?: { calories: number; proteinG: number; carbsG: number; fatG: number };
    date?: string;
    /** when eating finished, epoch ms; omit for "just now" */
    eatenAt?: number;
  },
  userId: number = PRIMARY_USER_ID
): { id: number; estimate: ReturnType<typeof estimateFromDescription> } {
  const date = calendarDate(input.date ?? todayISO());
  const est = estimateFromDescription(input.description);
  const macros = input.override ?? {
    calories: est.calories,
    proteinG: est.protein,
    carbsG: est.carbs,
    fatG: est.fat,
  };
  const res = db
    .insert(foodEntries)
    .values({
      userId,
      date,
      createdAt: input.eatenAt ?? resolveEatenAt({ kind: 'now' }, date) ?? Date.now(),
      mealType: input.mealType,
      logMode: 'honest',
      freeTextDescription: input.description,
      foodName: est.matched[0] ?? 'Honest log',
      quantity: 1,
      calories: macros.calories,
      proteinG: macros.proteinG,
      carbsG: macros.carbsG,
      fatG: macros.fatG,
      fiberG: 0,
      isEstimated: true,
    })
    .run();
  return { id: Number(res.lastInsertRowId), estimate: est };
}

export function deleteFoodEntry(id: number): void {
  atomic(() => {
  db.delete(supplementLogs).where(eq(supplementLogs.foodEntryId, id)).run();
  db.delete(alcoholEntries).where(eq(alcoholEntries.foodEntryId, id)).run();
  db.delete(foodEntries).where(eq(foodEntries.id, id)).run();
  });
}

/**
 * Edit a logged entry — the promise the diary made and never kept.
 *
 * The row stores TOTALS (per-serving x quantity at insert), so changing the
 * quantity rescales every stored figure from the implied per-serving base, and
 * the micros JSON scales with them. Meal slot and eaten-at move as given.
 * Honest-log entries have no meaningful quantity; for them only the slot and
 * the time are editable.
 */
export function updateFoodEntry(
  id: number,
  patch: { quantity?: number; mealType?: MealType; eatenAt?: number }
): void {
  if (patch.quantity != null) finiteNumber(patch.quantity, 'Servings', 0.001, 1000);
  atomic(() => {
  const row = db.select().from(foodEntries).where(eq(foodEntries.id, id)).get();
  if (!row) return;

  const updates: Record<string, unknown> = {};
  if (patch.mealType) updates.mealType = patch.mealType;
  if (patch.eatenAt != null && Number.isFinite(patch.eatenAt)) updates.createdAt = patch.eatenAt;

  const newQty = patch.quantity;
  if (
    newQty != null &&
    Number.isFinite(newQty) &&
    newQty > 0 &&
    row.logMode === 'precise' &&
    row.quantity > 0 &&
    newQty !== row.quantity
  ) {
    const f = newQty / row.quantity;
    updates.quantity = newQty;
    updates.calories = Math.round(row.calories * f * 10) / 10;
    updates.proteinG = Math.round(row.proteinG * f * 10) / 10;
    updates.carbsG = Math.round(row.carbsG * f * 10) / 10;
    updates.fatG = Math.round(row.fatG * f * 10) / 10;
    updates.fiberG = Math.round(row.fiberG * f * 10) / 10;
    if (row.micros) {
      try {
        const m = JSON.parse(row.micros) as Record<string, number>;
        const scaled: Record<string, number> = {};
        for (const [k, v] of Object.entries(m)) {
          if (typeof v === 'number' && Number.isFinite(v)) scaled[k] = Math.round(v * f * 100) / 100;
        }
        updates.micros = JSON.stringify(scaled);
      } catch {
        // A malformed micros blob stays as it was rather than being destroyed.
      }
    }
  }

  if (Object.keys(updates).length === 0) return;
  db.update(foodEntries).set(updates).where(eq(foodEntries.id, id)).run();
  if (newQty != null && row.quantity > 0 && newQty !== row.quantity) {
    const factor = newQty / row.quantity;
    for (const linked of db.select().from(supplementLogs).where(eq(supplementLogs.foodEntryId, id)).all()) {
      db.update(supplementLogs).set({ unitsTaken: linked.unitsTaken == null ? null : linked.unitsTaken * factor,
        micros: linked.micros ? JSON.stringify(scaleMicros(JSON.parse(linked.micros), factor)) : null
      }).where(eq(supplementLogs.id, linked.id)).run();
    }
    for (const linked of db.select().from(alcoholEntries).where(eq(alcoholEntries.foodEntryId, id)).all()) {
      db.update(alcoholEntries).set({ volumeMl: linked.volumeMl * factor, alcoholGrams: linked.alcoholGrams * factor,
        standardDrinks: linked.standardDrinks * factor, calories: linked.calories * factor
      }).where(eq(alcoholEntries.id, linked.id)).run();
    }
  }
  });
}

/**
 * Put a deleted entry back exactly as it was — the other half of the Undo
 * toast. Everything but the row id is restored verbatim.
 */
export interface FoodSnapshot extends FoodEntry {
  linkedSupplements?: Array<typeof supplementLogs.$inferSelect>;
  linkedAlcohol?: Array<typeof alcoholEntries.$inferSelect>;
}

export function restoreFoodEntry(row: FoodSnapshot): number {
  return atomic(() => {
    const { linkedSupplements, linkedAlcohol, ...values } = row;
    db.insert(foodEntries).values(values).run();
    for (const entry of linkedSupplements ?? []) db.insert(supplementLogs).values(entry).run();
    for (const entry of linkedAlcohol ?? []) db.insert(alcoholEntries).values(entry).run();
    return row.id;
  });
}

export function getFoodEntry(id: number): FoodSnapshot | undefined {
  const row = db.select().from(foodEntries).where(eq(foodEntries.id, id)).get();
  return row ? { ...row,
    linkedSupplements: db.select().from(supplementLogs).where(eq(supplementLogs.foodEntryId, id)).all(),
    linkedAlcohol: db.select().from(alcoholEntries).where(eq(alcoholEntries.foodEntryId, id)).all(),
  } : undefined;
}

export function foodEntriesForDay(date: string, userId: number = PRIMARY_USER_ID): FoodEntry[] {
  return db
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), eq(foodEntries.date, date)))
    .orderBy(foodEntries.createdAt)
    .all();
}

export interface DayNutrition {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  byMeal: Record<MealType, FoodEntry[]>;
  honestCount: number;
  preciseCount: number;
}

export function dayNutrition(date: string, userId: number = PRIMARY_USER_ID): DayNutrition {
  const entries = foodEntriesForDay(date, userId);
  const byMeal: Record<MealType, FoodEntry[]> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  };
  const total = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  let honestCount = 0;
  let preciseCount = 0;
  for (const e of entries) {
    byMeal[e.mealType].push(e);
    total.calories += e.calories;
    total.protein += e.proteinG;
    total.carbs += e.carbsG;
    total.fat += e.fatG;
    total.fiber += e.fiberG;
    if (e.logMode === 'honest') honestCount++;
    else preciseCount++;
  }
  /*
   * Clean the sum, not the individual entries. Each entry is stored exactly as
   * logged; it's adding them one at a time in binary floating point that
   * produces 419.8000000000002. Rounding here means every consumer — the Home
   * ring, the energy strip, coach tips, projections — inherits a clean number
   * instead of each having to remember to round.
   */
  return {
    calories: roundKcal(total.calories),
    protein: roundGrams(total.protein),
    carbs: roundGrams(total.carbs),
    fat: roundGrams(total.fat),
    fiber: roundGrams(total.fiber),
    byMeal,
    honestCount,
    preciseCount,
  };
}

// ── Beverages (water + caffeine) ─────────────────────────────────────────────
export function addBeverage(
  type: BeverageType,
  opts: { volumeMl?: number; caffeineMg?: number; date?: string } = {},
  userId: number = PRIMARY_USER_ID
): number {
  const preset = BEVERAGE_PRESETS[type];
  const volumeMl = opts.volumeMl ?? preset.defaultVolumeMl;
  const servings = preset.defaultVolumeMl > 0 ? volumeMl / preset.defaultVolumeMl : 1;
  const caffeineMg = opts.caffeineMg ?? preset.caffeinePerServingMg * servings;
  finiteNumber(volumeMl, 'Drink volume', 1, 10000);
  finiteNumber(caffeineMg, 'Caffeine', 0, 2000);
  calendarDate(opts.date ?? todayISO());
  const res = db
    .insert(beverageEntries)
    .values({
      userId,
      date: opts.date ?? todayISO(),
      type,
      volumeMl,
      caffeineMg: Math.round(caffeineMg),
    })
    .run();
  return Number(res.lastInsertRowId);
}

export function deleteBeverage(id: number): void {
  db.delete(beverageEntries).where(eq(beverageEntries.id, id)).run();
}

export interface DayBeverages {
  hydrationMl: number; // counts hydrating beverages toward the water ring
  waterMl: number; // pure water only
  caffeineMg: number;
  entries: Array<typeof beverageEntries.$inferSelect>;
}

export function dayBeverages(date: string, userId: number = PRIMARY_USER_ID): DayBeverages {
  const entries = db
    .select()
    .from(beverageEntries)
    .where(and(eq(beverageEntries.userId, userId), eq(beverageEntries.date, date)))
    .orderBy(desc(beverageEntries.createdAt))
    .all();
  let hydrationMl = 0;
  let waterMl = 0;
  let caffeineMg = 0;
  for (const e of entries) {
    if (BEVERAGE_PRESETS[e.type].hydrating) hydrationMl += e.volumeMl;
    if (e.type === 'water') waterMl += e.volumeMl;
    caffeineMg += e.caffeineMg;
  }
  return { hydrationMl, waterMl, caffeineMg, entries };
}

// ── Trend aggregation (for coach tips / stats) ───────────────────────────────
export interface DailyIntakeRow {
  date: string;
  calories: number;
  protein: number;
  fiber: number;
}

export function dailyIntakeSince(sinceISO: string, userId: number = PRIMARY_USER_ID): DailyIntakeRow[] {
  const rows = db
    .select()
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), gte(foodEntries.date, sinceISO)))
    .all();
  const map = new Map<string, DailyIntakeRow>();
  for (const e of rows) {
    const cur = map.get(e.date) ?? { date: e.date, calories: 0, protein: 0, fiber: 0 };
    cur.calories += e.calories;
    cur.protein += e.proteinG;
    cur.fiber += e.fiberG;
    map.set(e.date, cur);
  }
  return [...map.values()]
    .map((r) => ({ ...r, calories: roundKcal(r.calories), protein: roundGrams(r.protein), fiber: roundGrams(r.fiber) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function avgWaterSince(sinceISO: string, userId: number = PRIMARY_USER_ID): number | null {
  const rows = db
    .select()
    .from(beverageEntries)
    .where(and(eq(beverageEntries.userId, userId), gte(beverageEntries.date, sinceISO)))
    .all();
  if (rows.length === 0) return null;
  const byDay = new Map<string, number>();
  for (const e of rows) {
    if (BEVERAGE_PRESETS[e.type].hydrating) {
      byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.volumeMl);
    }
  }
  if (byDay.size === 0) return 0;
  const total = [...byDay.values()].reduce((s, v) => s + v, 0);
  return total / byDay.size;
}

export function avgCaffeineSince(sinceISO: string, userId: number = PRIMARY_USER_ID): number | null {
  const rows = db
    .select()
    .from(beverageEntries)
    .where(and(eq(beverageEntries.userId, userId), gte(beverageEntries.date, sinceISO)))
    .all();
  if (rows.length === 0) return null;
  const byDay = new Map<string, number>();
  for (const e of rows) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.caffeineMg);
  const total = [...byDay.values()].reduce((s, v) => s + v, 0);
  return byDay.size ? total / byDay.size : 0;
}
