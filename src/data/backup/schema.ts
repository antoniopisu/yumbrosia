import { z } from 'zod';
import { isLocalDate, type LocalDate } from '../../domain/dates';
import { NUTRIENT_KEYS, type Qualifier } from '../../domain/nutrients';

/**
 * Formato dei backup. Ogni file dichiara app, tipo, versione del formato e versione dello schema
 * del database con cui è stato creato. Tutto viene validato prima di toccare i dati.
 *
 * Compatibilità: le tabelle aggiunte nelle versioni future saranno campi facoltativi con default [],
 * così i backup vecchi restano leggibili. Un backup di uno schema PIÙ RECENTE dell'app viene rifiutato.
 */
export const BACKUP_FORMAT = 1;

const localDate = z.custom<LocalDate>((v) => isLocalDate(v), { error: 'Data non valida (AAAA-MM-GG)' });
const instant = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Data e ora non valide');
const id = z.string().min(1);
const nutrientValue = z.number().nonnegative().nullable();
const nutrients = z.object(Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, nutrientValue])) as Record<(typeof NUTRIENT_KEYS)[number], typeof nutrientValue>);
const qualifier = z.custom<Qualifier>((v) => typeof v === 'string' && (v === 'tr' || /^<\d+(\.\d+)?$/.test(v)), { error: 'Qualificatore non valido' });
const basis = z.object({ unit: z.enum(['g', 'ml', 'porzione']), amount: z.number().positive() });
const portion = z.object({ label: z.string().min(1), amount: z.number().positive() });

const foodSnapshot = z.object({
  ref: id,
  source: z.enum(['usav', 'custom', 'off', 'recipe']),
  name: z.string(),
  brand: z.string().optional(),
  category: z.string().optional(),
  basis,
  nutrients,
  qualifiers: z.partialRecord(z.enum(NUTRIENT_KEYS), qualifier).optional(),
  density: z.number().positive().nullable(),
  portions: z.array(portion),
  sourceVersion: z.string().optional(),
});

const quantity = z.object({
  amount: z.number().nonnegative(),
  unit: z.enum(['g', 'ml', 'porzione']),
  portion: portion.optional(),
});

export const diaryEntrySchema = z
  .object({
    id,
    date: localDate,
    mealId: id,
    order: z.number().int(),
    createdAt: instant,
    updatedAt: instant,
    kind: z.enum(['food', 'quick']),
    food: foodSnapshot.optional(),
    quantity: quantity.optional(),
    quick: z.object({ label: z.string(), nutrients }).optional(),
    note: z.string().optional(),
  })
  .refine((e) => (e.kind === 'food' ? e.food !== undefined && e.quantity !== undefined : e.quick !== undefined), 'Voce del diario incompleta');

const sex = z.enum(['maschile', 'femminile']);
const activity = z.enum(['sedentario', 'leggero', 'moderato', 'attivo', 'molto-attivo']);
const direction = z.enum(['perdere', 'mantenere', 'aumentare']);

export const profileSchema = z.object({
  id: z.literal('me'),
  birthDate: localDate,
  sex,
  heightCm: z.number().positive(),
  weightKg: z.number().positive(),
  activity,
  direction,
  createdAt: instant,
  updatedAt: instant,
});

const macroOverride = z.object({
  kcal: z.number().nonnegative().optional(),
  protein: z.number().nonnegative().optional(),
  carbs: z.number().nonnegative().optional(),
  fat: z.number().nonnegative().optional(),
});

export const goalPlanSchema = z.object({
  id,
  startDate: localDate,
  createdAt: instant,
  targets: z.object({
    kcal: z.number().nonnegative(),
    protein: z.number().nonnegative(),
    carbs: z.number().nonnegative(),
    fat: z.number().nonnegative(),
    fiber: z.number().nonnegative().nullable(),
    waterMl: z.number().nonnegative().nullable(),
  }),
  weekdays: z.record(z.string().regex(/^[0-6]$/), macroOverride),
  origin: z.enum(['calcolato', 'manuale', 'adattivo']),
  calc: z
    .object({
      bmr: z.number(),
      tdee: z.number(),
      weightKg: z.number(),
      heightCm: z.number(),
      age: z.number(),
      sex,
      activity,
      direction,
    })
    .optional(),
});

export const weightGoalSchema = z.object({
  id,
  startDate: localDate,
  startWeightKg: z.number().positive(),
  targetWeightKg: z.number().positive(),
  targetDate: localDate,
  createdAt: instant,
});

export const mealSlotSchema = z.object({ id, name: z.string().min(1), order: z.number(), archived: z.boolean() });

export const customFoodSchema = z.object({
  id,
  name: z.string().min(1),
  brand: z.string().optional(),
  basis,
  nutrients,
  portions: z.array(portion),
  density: z.number().positive().nullable(),
  barcode: z.string().optional(),
  createdAt: instant,
  updatedAt: instant,
});

export const foodUsageSchema = z.object({
  ref: id,
  favorite: z.boolean(),
  count: z.number().int().nonnegative(),
  lastUsedAt: z.string(),
});

export const dayInfoSchema = z.object({ date: localDate, note: z.string().optional(), partial: z.boolean().optional() });

export const offProductSchema = z.object({
  barcode: z.string().regex(/^\d{6,14}$/),
  fetchedAt: instant,
  data: z.object({
    barcode: z.string(),
    name: z.string(),
    brand: z.string().optional(),
    quantity: z.string().optional(),
    basis,
    nutrients,
    qualifiers: z.partialRecord(z.enum(NUTRIENT_KEYS), qualifier).optional(),
    portions: z.array(portion),
    notes: z.array(z.string()),
    categories: z.array(z.string()).optional(),
    lastModified: z.number().nullable(),
  }),
  overrides: z.object({ nutrients, updatedAt: instant }).optional(),
});

const cookState = z.enum(['crudo', 'cotto', 'altro']);

export const recipeSchema = z.object({
  id,
  name: z.string().min(1),
  ingredients: z.array(z.object({ id, food: foodSnapshot, quantity, state: cookState })),
  servings: z.number().positive(),
  cookedWeightG: z.number().positive().nullable(),
  note: z.string().optional(),
  createdAt: instant,
  updatedAt: instant,
});

export const savedMealSchema = z.object({
  id,
  name: z.string().min(1),
  items: z.array(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('food'), food: foodSnapshot, quantity }),
      z.object({ kind: z.literal('quick'), label: z.string(), nutrients }),
    ]),
  ),
  createdAt: instant,
  updatedAt: instant,
});

export const weightSchema = z.object({ id, date: localDate, kg: z.number().positive(), createdAt: instant, updatedAt: instant });

export const measurementSchema = z.object({
  id,
  date: localDate,
  kind: z.enum(['vita', 'fianchi', 'petto', 'collo', 'braccio', 'coscia']),
  cm: z.number().positive(),
  createdAt: instant,
  updatedAt: instant,
});

export const waterSchema = z.object({ id, date: localDate, ml: z.number().positive(), createdAt: instant });

export const activitySchema = z.object({
  id,
  date: localDate,
  name: z.string().min(1),
  minutes: z.number().nonnegative().nullable(),
  kcal: z.number().nonnegative(),
  note: z.string().optional(),
  createdAt: instant,
  updatedAt: instant,
});

/** Le chiavi primarie devono essere uniche, tabella per tabella. */
function unique<T>(key: (row: T) => string, label: string) {
  return (rows: T[], ctx: z.RefinementCtx) => {
    const seen = new Set<string>();
    for (const row of rows) {
      const k = key(row);
      if (seen.has(k)) ctx.addIssue({ code: 'custom', message: `${label}: identificativo duplicato "${k}"` });
      seen.add(k);
    }
  };
}

export const backupDataSchema = z.object({
  profile: z.array(profileSchema).max(1).default([]),
  goalPlans: z.array(goalPlanSchema).default([]).superRefine(unique((r) => r.id, 'Obiettivi')),
  weightGoals: z.array(weightGoalSchema).default([]).superRefine(unique((r) => r.id, 'Obiettivi di peso')),
  mealSlots: z.array(mealSlotSchema).default([]).superRefine(unique((r) => r.id, 'Pasti')),
  customFoods: z.array(customFoodSchema).default([]).superRefine(unique((r) => r.id, 'Alimenti personali')),
  foodUsage: z.array(foodUsageSchema).default([]).superRefine(unique((r) => r.ref, 'Uso degli alimenti')),
  diaryEntries: z.array(diaryEntrySchema).default([]).superRefine(unique((r) => r.id, 'Diario')),
  dayInfo: z.array(dayInfoSchema).default([]).superRefine(unique((r) => r.date, 'Note dei giorni')),
  /** Aggiunta nella versione 0.4 dell'app: i backup precedenti non la hanno (default []). */
  offProducts: z.array(offProductSchema).default([]).superRefine(unique((r) => r.barcode, 'Prodotti Open Food Facts')),
  /** Aggiunte nella versione 0.5 dell'app (default [] per i backup precedenti). */
  recipes: z.array(recipeSchema).default([]).superRefine(unique((r) => r.id, 'Ricette')),
  savedMeals: z.array(savedMealSchema).default([]).superRefine(unique((r) => r.id, 'Pasti salvati')),
  weights: z.array(weightSchema).default([]).superRefine(unique((r) => r.id, 'Pesate')),
  measurements: z.array(measurementSchema).default([]).superRefine(unique((r) => r.id, 'Misure')),
  water: z.array(waterSchema).default([]).superRefine(unique((r) => r.id, 'Acqua')),
  activities: z.array(activitySchema).default([]).superRefine(unique((r) => r.id, 'Attività')),
});

export type BackupData = z.infer<typeof backupDataSchema>;
export type BackupTable = keyof BackupData;
export const BACKUP_TABLES = Object.keys(backupDataSchema.shape) as BackupTable[];

/** Intestazione, letta per prima: dice se il file è nostro e se lo sappiamo leggere. */
export const backupHeaderSchema = z.object({
  app: z.literal('yumbrosia'),
  kind: z.enum(['backup', 'encrypted-backup']),
  format: z.number().int(),
});

export const backupSchema = z.object({
  app: z.literal('yumbrosia'),
  kind: z.literal('backup'),
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int().positive(),
  appVersion: z.string(),
  exportedAt: instant,
  data: backupDataSchema,
});

export type Backup = z.infer<typeof backupSchema>;

export const encryptedBackupSchema = z.object({
  app: z.literal('yumbrosia'),
  kind: z.literal('encrypted-backup'),
  format: z.literal(BACKUP_FORMAT),
  kdf: z.object({
    name: z.literal('PBKDF2'),
    hash: z.literal('SHA-256'),
    iterations: z.number().int().min(100_000),
    salt: z.string().min(16),
  }),
  cipher: z.object({ name: z.literal('AES-GCM'), iv: z.string().min(16) }),
  data: z.string().min(1),
});

export type EncryptedBackup = z.infer<typeof encryptedBackupSchema>;
