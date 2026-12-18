import { z } from 'zod';

/**
 * Validazione delle risposte di Open Food Facts. Volutamente tollerante sui campi facoltativi
 * (i dati sono inseriti da volontari), rigorosa sui tipi: ciò che non torna diventa "mancante".
 */
const numberish = z.union([z.number(), z.string()]).transform((v, ctx) => {
  const n = typeof v === 'number' ? v : Number(v.replace(',', '.'));
  if (!Number.isFinite(n)) {
    ctx.addIssue({ code: 'custom', message: 'numero non valido' });
    return z.NEVER;
  }
  return n;
});

const nutrientEntry = z.looseObject({
  value: numberish.nullable().optional(),
  unit: z.string().optional(),
  modifier: z.string().optional(),
});

const nutrientSet = z.looseObject({
  per: z.string().optional(),
  per_quantity: numberish.optional(),
  per_unit: z.string().optional(),
  preparation: z.string().optional(),
  source: z.string().optional(),
  nutrients: z.record(z.string(), nutrientEntry.catch({})).optional(),
});

export const offProductSchema = z.looseObject({
  code: z.string().optional(),
  product_name: z.string().optional().catch(undefined),
  product_name_it: z.string().optional().catch(undefined),
  generic_name: z.string().optional().catch(undefined),
  generic_name_it: z.string().optional().catch(undefined),
  brands: z.union([z.string(), z.array(z.string())]).optional().catch(undefined),
  quantity: z.string().optional().catch(undefined),
  product_quantity: numberish.optional().catch(undefined),
  product_quantity_unit: z.string().optional().catch(undefined),
  serving_quantity: numberish.optional().catch(undefined),
  serving_quantity_unit: z.string().optional().catch(undefined),
  categories_tags: z.array(z.string()).optional().catch(undefined),
  last_modified_t: z.number().optional().catch(undefined),
  nutrition: z
    .looseObject({
      aggregated_set: nutrientSet.optional().catch(undefined),
      input_sets: z.array(nutrientSet.catch({})).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

export type OffApiProduct = z.infer<typeof offProductSchema>;
export type OffNutrientSet = z.infer<typeof nutrientSet>;

export const productResponseSchema = z.looseObject({
  status: z.string().optional(),
  result: z.looseObject({ id: z.string().optional() }).optional(),
  product: offProductSchema.optional(),
});

/** Risultati di ricerca: Search-a-licious ("hits") o API v1 ("products"), con i valori per 100 g/ml. */
export const searchHitSchema = z.looseObject({
  code: z.string(),
  product_name: z.string().optional().catch(undefined),
  product_name_it: z.string().optional().catch(undefined),
  brands: z.union([z.string(), z.array(z.string())]).optional().catch(undefined),
  quantity: z.string().optional().catch(undefined),
  product_quantity_unit: z.string().optional().catch(undefined),
  nutriments: z.record(z.string(), z.unknown()).optional().catch(undefined),
});

export const saSearchResponseSchema = z.looseObject({ hits: z.array(searchHitSchema.catch({ code: '' })) });
export const v1SearchResponseSchema = z.looseObject({ products: z.array(searchHitSchema.catch({ code: '' })) });

export type OffSearchHit = z.infer<typeof searchHitSchema>;
