import { z } from 'zod';
// Estensione .ts esplicita: questo file è importato anche dallo script Node di conversione.
import { NUTRIENT_KEYS } from '../../domain/nutrients.ts';

/**
 * Formato del JSON generato da scripts/import-usav.ts a partire dall'Excel ufficiale
 * della Banca dati svizzera dei valori nutritivi. Validato sia alla generazione sia al caricamento nell'app.
 */

const qualifier = z.union([z.literal('tr'), z.string().regex(/^<\d+(\.\d+)?$/)]);

export const usavFoodSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  syn: z.array(z.string().min(1)).optional(),
  /** "Categoria/Sottocategoria" (la prima, se la fonte ne indica più di una). */
  cat: z.string().min(1),
  /** g/ml; null se la fonte non la indica (allora niente conversione ml ↔ g). */
  density: z.number().positive().nullable(),
  /** Valori per 100 g di parte edibile, nell'ordine di `nutrients`; null = non disponibile. */
  v: z.array(z.number().nonnegative().nullable()).length(NUTRIENT_KEYS.length),
  q: z.partialRecord(z.enum(NUTRIENT_KEYS), qualifier).optional(),
});

export const usavDatasetSchema = z.object({
  format: z.literal(1),
  source: z.object({
    name: z.string(),
    publisher: z.string(),
    version: z.string(),
    releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    url: z.url(),
    downloadUrl: z.url(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    terms: z.string(),
    basis: z.literal('per 100 g di parte edibile'),
  }),
  /** Ordine dei valori in `v`: deve coincidere con NUTRIENT_KEYS. */
  nutrients: z
    .array(z.string())
    .refine((list) => list.join(',') === NUTRIENT_KEYS.join(','), 'Ordine dei nutrienti diverso da quello dell’app'),
  foods: z.array(usavFoodSchema).min(1),
});

export type UsavFood = z.infer<typeof usavFoodSchema>;
export type UsavDataset = z.infer<typeof usavDatasetSchema>;
