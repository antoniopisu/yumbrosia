import type { Table } from 'dexie';
import type { z } from 'zod';
import { entryLabel, entryNutrients } from '../../domain/diary';
import { compareLocalDates, type LocalDate } from '../../domain/dates';
import { NUTRIENT_KEYS, type NutrientKey } from '../../domain/nutrients';
import { SOURCE_LABEL } from '../../domain/foods';
import { db } from '../db';
import { LATEST_SCHEMA_VERSION } from '../schema';
import {
  DEFAULT_MEAL_SLOTS,
  type CustomFood,
  type DayInfo,
  type DiaryEntry,
  type FoodUsage,
  type GoalPlan,
  type MealSlot,
  type OffProductRow,
  type Activity,
  type Measurement,
  type Recipe,
  type SavedMeal,
  type WaterEntry,
  type WeightEntry,
  type Profile,
  type WeightGoal,
} from '../types';
import { decryptText, encryptText } from './crypto';
import {
  BACKUP_FORMAT,
  BACKUP_TABLES,
  backupHeaderSchema,
  backupSchema,
  encryptedBackupSchema,
  type Backup,
  type BackupData,
  type BackupTable,
  type EncryptedBackup,
} from './schema';

/** Tabelle Dexie coinvolte nel backup (stesso nome delle chiavi di BackupData). */
function tables() {
  return [
    db.profile,
    db.goalPlans,
    db.weightGoals,
    db.mealSlots,
    db.customFoods,
    db.foodUsage,
    db.diaryEntries,
    db.dayInfo,
    db.offProducts,
    db.recipes,
    db.savedMeals,
    db.weights,
    db.measurements,
    db.water,
    db.activities,
  ];
}

export async function createBackup(): Promise<Backup> {
  return db.transaction('r', tables(), async () => {
    const data: BackupData = {
      profile: await db.profile.toArray(),
      goalPlans: (await db.goalPlans.toArray()) as BackupData['goalPlans'],
      weightGoals: await db.weightGoals.toArray(),
      mealSlots: await db.mealSlots.toArray(),
      customFoods: await db.customFoods.toArray(),
      foodUsage: await db.foodUsage.toArray(),
      diaryEntries: await db.diaryEntries.toArray(),
      dayInfo: await db.dayInfo.toArray(),
      offProducts: await db.offProducts.toArray(),
      recipes: await db.recipes.toArray(),
      savedMeals: await db.savedMeals.toArray(),
      weights: await db.weights.toArray(),
      measurements: await db.measurements.toArray(),
      water: await db.water.toArray(),
      activities: await db.activities.toArray(),
    };
    return {
      app: 'yumbrosia',
      kind: 'backup',
      format: BACKUP_FORMAT,
      schemaVersion: LATEST_SCHEMA_VERSION,
      appVersion: __APP_VERSION__,
      exportedAt: new Date().toISOString(),
      data,
    };
  });
}

export async function backupToFileText(backup: Backup, password?: string): Promise<string> {
  const json = JSON.stringify(backup);
  return password ? JSON.stringify(await encryptText(json, password)) : json;
}

export function backupFileName(date: LocalDate, encrypted: boolean): string {
  return `yumbrosia-backup-${date}${encrypted ? '-cifrato' : ''}.json`;
}

export class BackupError extends Error {
  constructor(message: string, readonly details: string[] = []) {
    super(message);
    this.name = 'BackupError';
  }
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 6).map((i) => (i.path.length > 0 ? `${i.path.join(' › ')}: ${i.message}` : i.message));
}

export type ParsedFile = { kind: 'backup'; backup: Backup } | { kind: 'encrypted'; envelope: EncryptedBackup };

/** Legge il testo di un file: riconosce backup in chiaro o cifrati e li valida. Non tocca i dati. */
export function parseBackupFile(text: string): ParsedFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Il file non è un backup di Yumbrosia (non è JSON valido).');
  }
  const header = backupHeaderSchema.safeParse(raw);
  if (!header.success) throw new BackupError('Il file non è un backup di Yumbrosia.');
  if (header.data.format > BACKUP_FORMAT) {
    throw new BackupError('Il backup è stato creato con una versione più recente di Yumbrosia: aggiorna prima l’app.');
  }
  if (header.data.kind === 'encrypted-backup') {
    const envelope = encryptedBackupSchema.safeParse(raw);
    if (!envelope.success) throw new BackupError('Backup cifrato non valido.', describeIssues(envelope.error));
    return { kind: 'encrypted', envelope: envelope.data };
  }
  return { kind: 'backup', backup: validateBackup(raw) };
}

export function validateBackup(raw: unknown): Backup {
  const version = (raw as { schemaVersion?: unknown } | null)?.schemaVersion;
  if (typeof version === 'number' && version > LATEST_SCHEMA_VERSION) {
    throw new BackupError('Il backup viene da una versione più recente di Yumbrosia: aggiorna prima l’app.');
  }
  const result = backupSchema.safeParse(raw);
  if (!result.success) throw new BackupError('Il backup contiene dati non validi: non è stato importato nulla.', describeIssues(result.error));
  // Qui andranno le migrazioni dei backup creati con schemi precedenti (oggi esiste solo la versione 1).
  return result.data;
}

export async function decryptBackup(envelope: EncryptedBackup, password: string): Promise<Backup> {
  const text = await decryptText(envelope, password);
  const parsed = parseBackupFile(text);
  if (parsed.kind !== 'backup') throw new BackupError('Contenuto cifrato non valido.');
  return parsed.backup;
}

export interface BackupSummary {
  counts: Record<BackupTable, number>;
  days: number;
  firstDate: LocalDate | null;
  lastDate: LocalDate | null;
}

export function summarize(data: BackupData): BackupSummary {
  const counts = Object.fromEntries(BACKUP_TABLES.map((t) => [t, data[t].length])) as Record<BackupTable, number>;
  const dates = [...new Set(data.diaryEntries.map((e) => e.date))].sort(compareLocalDates);
  return { counts, days: dates.length, firstDate: dates[0] ?? null, lastDate: dates[dates.length - 1] ?? null };
}

export async function currentSummary(): Promise<BackupSummary> {
  return summarize((await createBackup()).data);
}

export type ImportMode = 'merge' | 'replace';

export interface ImportResult {
  added: number;
  updated: number;
  kept: number;
}

function newer(a: string | undefined, b: string | undefined): boolean {
  return (a ?? '') > (b ?? '');
}

/**
 * Applica un backup già validato, in UNA transazione su tutte le tabelle:
 * se qualcosa va storto Dexie annulla tutto e i dati esistenti restano come prima.
 *
 * - replace: svuota e sostituisce con il contenuto del backup.
 * - merge: aggiunge ciò che manca; a parità di identificativo vince la versione modificata più di
 *   recente; dove non c'è una data di modifica resta quella già presente. Un preferito resta tale e del
 *   conteggio d'uso vale il maggiore (sommarli gonfierebbe i frequenti a ogni ripristino dello stesso backup).
 */
export async function applyBackup(data: BackupData, mode: ImportMode): Promise<ImportResult> {
  const result: ImportResult = { added: 0, updated: 0, kept: 0 };
  await db.transaction('rw', tables(), async () => {
    if (mode === 'replace') {
      await Promise.all(tables().map((t) => t.clear()));
      await db.profile.bulkAdd(data.profile as Profile[]);
      await db.goalPlans.bulkAdd(data.goalPlans as unknown as GoalPlan[]);
      await db.weightGoals.bulkAdd(data.weightGoals as WeightGoal[]);
      await db.mealSlots.bulkAdd((data.mealSlots.length > 0 ? data.mealSlots : DEFAULT_MEAL_SLOTS) as MealSlot[]);
      await db.customFoods.bulkAdd(data.customFoods as CustomFood[]);
      await db.foodUsage.bulkAdd(data.foodUsage as FoodUsage[]);
      await db.diaryEntries.bulkAdd(data.diaryEntries as DiaryEntry[]);
      await db.dayInfo.bulkAdd(data.dayInfo as DayInfo[]);
      await db.offProducts.bulkAdd(data.offProducts as OffProductRow[]);
      await db.recipes.bulkAdd(data.recipes as Recipe[]);
      await db.savedMeals.bulkAdd(data.savedMeals as SavedMeal[]);
      await db.weights.bulkAdd(data.weights as WeightEntry[]);
      await db.measurements.bulkAdd(data.measurements as Measurement[]);
      await db.water.bulkAdd(data.water as WaterEntry[]);
      await db.activities.bulkAdd(data.activities as Activity[]);
      result.added = BACKUP_TABLES.reduce((n, t) => n + data[t].length, 0);
      return;
    }

    async function mergeBy<T>(
      table: Table<T, string>,
      rows: T[],
      key: (r: T) => string,
      pick: (incoming: T, existing: T) => T | null,
    ) {
      const existing = await table.bulkGet(rows.map(key));
      const toPut: T[] = [];
      rows.forEach((row, i) => {
        const current = existing[i];
        if (current === undefined) {
          toPut.push(row);
          result.added++;
          return;
        }
        const chosen = pick(row, current);
        if (chosen === null) result.kept++;
        else {
          toPut.push(chosen);
          result.updated++;
        }
      });
      await table.bulkPut(toPut);
    }

    const byUpdated = <T extends { updatedAt: string }>(a: T, b: T) => (newer(a.updatedAt, b.updatedAt) ? a : null);
    const byCreated = <T extends { createdAt: string }>(a: T, b: T) => (newer(a.createdAt, b.createdAt) ? a : null);
    await mergeBy<Profile>(db.profile as unknown as Table<Profile, string>, data.profile, (r) => r.id, byUpdated);
    await mergeBy<GoalPlan>(db.goalPlans as Table<GoalPlan, string>, data.goalPlans, (r) => r.id, byCreated);
    await mergeBy<WeightGoal>(db.weightGoals as Table<WeightGoal, string>, data.weightGoals, (r) => r.id, byCreated);
    await mergeBy<MealSlot>(db.mealSlots as Table<MealSlot, string>, data.mealSlots, (r) => r.id, () => null);
    await mergeBy<CustomFood>(db.customFoods as Table<CustomFood, string>, data.customFoods, (r) => r.id, byUpdated);
    await mergeBy<DiaryEntry>(db.diaryEntries as Table<DiaryEntry, string>, data.diaryEntries, (r) => r.id, byUpdated);
    await mergeBy<DayInfo>(db.dayInfo as unknown as Table<DayInfo, string>, data.dayInfo, (r) => r.date, () => null);
    const offStamp = (r: OffProductRow) => (newer(r.overrides?.updatedAt, r.fetchedAt) ? (r.overrides?.updatedAt ?? '') : r.fetchedAt);
    await mergeBy<OffProductRow>(db.offProducts as Table<OffProductRow, string>, data.offProducts, (r) => r.barcode, (a, b) =>
      newer(offStamp(a), offStamp(b)) ? a : null,
    );
    await mergeBy<Recipe>(db.recipes as Table<Recipe, string>, data.recipes, (r) => r.id, byUpdated);
    await mergeBy<SavedMeal>(db.savedMeals as Table<SavedMeal, string>, data.savedMeals, (r) => r.id, byUpdated);
    await mergeBy<WeightEntry>(db.weights as Table<WeightEntry, string>, data.weights, (r) => r.id, byUpdated);
    await mergeBy<Measurement>(db.measurements as Table<Measurement, string>, data.measurements, (r) => r.id, byUpdated);
    await mergeBy<WaterEntry>(db.water as Table<WaterEntry, string>, data.water, (r) => r.id, () => null);
    await mergeBy<Activity>(db.activities as Table<Activity, string>, data.activities, (r) => r.id, byUpdated);
    await mergeBy<FoodUsage>(db.foodUsage as Table<FoodUsage, string>, data.foodUsage, (r) => r.ref, (a, b) => {
      const merged: FoodUsage = {
        ref: a.ref,
        favorite: a.favorite || b.favorite,
        count: Math.max(a.count, b.count),
        lastUsedAt: newer(a.lastUsedAt, b.lastUsedAt) ? a.lastUsedAt : b.lastUsedAt,
      };
      return merged.favorite === b.favorite && merged.count === b.count && merged.lastUsedAt === b.lastUsedAt ? null : merged;
    });
  });
  return result;
}

const CSV_NUTRIENT_HEADERS: Record<NutrientKey, string> = {
  kcal: 'kcal',
  protein: 'proteine_g',
  carbs: 'carboidrati_g',
  sugars: 'zuccheri_g',
  fat: 'grassi_g',
  satFat: 'grassi_saturi_g',
  fiber: 'fibre_g',
  salt: 'sale_g',
};

function csvCell(value: string): string {
  return /[;"\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Numero con virgola decimale (Excel in italiano), massimo 2 decimali; vuoto se il dato manca. */
function csvNumber(value: number | null): string {
  if (value === null) return '';
  return (Math.round(value * 100) / 100).toString().replace('.', ',');
}

/**
 * Diario in CSV per Excel/Numbers in italiano: separatore ";", virgola decimale, UTF-8 con BOM.
 * Un dato mancante resta una cella vuota, non 0.
 */
export function diaryToCsv(entries: readonly DiaryEntry[], meals: readonly MealSlot[]): string {
  const mealName = new Map(meals.map((m) => [m.id, m.name]));
  const mealOrder = new Map(meals.map((m) => [m.id, m.order]));
  const sorted = [...entries].sort(
    (a, b) =>
      compareLocalDates(a.date, b.date) ||
      (mealOrder.get(a.mealId) ?? 99) - (mealOrder.get(b.mealId) ?? 99) ||
      a.order - b.order,
  );
  const header = ['data', 'pasto', 'alimento', 'marca', 'fonte', 'quantita', 'unita', ...NUTRIENT_KEYS.map((k) => CSV_NUTRIENT_HEADERS[k]), 'nota'];
  const lines = [header.join(';')];
  for (const e of sorted) {
    const n = entryNutrients(e);
    const quantity = e.quantity;
    const unit = quantity ? (quantity.unit === 'porzione' ? (quantity.portion?.label ?? 'porzione') : quantity.unit) : '';
    const row = [
      e.date,
      mealName.get(e.mealId) ?? e.mealId,
      entryLabel(e),
      e.food?.brand ?? '',
      e.kind === 'quick' ? 'Aggiunta rapida' : e.food ? SOURCE_LABEL[e.food.source] : '',
      quantity ? csvNumber(quantity.amount) : '',
      unit,
      ...NUTRIENT_KEYS.map((k) => csvNumber(n[k])),
      e.note ?? '',
    ];
    lines.push(row.map((c) => csvCell(c)).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export async function diaryCsv(): Promise<string> {
  const [entries, meals] = await Promise.all([db.diaryEntries.toArray(), db.mealSlots.toArray()]);
  return diaryToCsv(entries, meals);
}

/** Cancella TUTTI i dati di Yumbrosia su questo dispositivo: solo il nostro database, non quelli di altre app. */
export async function deleteAllData(): Promise<void> {
  db.close();
  await db.delete();
}
