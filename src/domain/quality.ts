import type { Basis } from './foods';
import { ENERGY_FACTORS, estimateKcal, type Nutrients } from './nutrients';

/**
 * Controlli di plausibilità dei valori nutrizionali di un prodotto (soprattutto Open Food Facts,
 * inseriti da volontari). Non correggono nulla: segnalano, e l'utente può correggere in locale.
 */
export type QualityLevel = 'incompleto' | 'incoerente';

export interface QualityIssue {
  code: string;
  level: QualityLevel;
  message: string;
}

/** Scarto oltre il quale le kcal dichiarate sono "lontane" da quelle stimate dai macronutrienti. */
const KCAL_TOLERANCE = 0.15;
const KCAL_TOLERANCE_ABS = 20;

export function checkNutrition(n: Nutrients, basis: Basis): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const per100 = basis.unit !== 'porzione' && basis.amount > 0 ? 100 / basis.amount : null;

  if (n.kcal === null) issues.push({ code: 'kcal-mancanti', level: 'incompleto', message: 'Mancano le calorie.' });
  const missingMacros = (['protein', 'carbs', 'fat'] as const).filter((k) => n[k] === null);
  if (missingMacros.length > 0) {
    issues.push({ code: 'macro-mancanti', level: 'incompleto', message: 'Mancano alcuni macronutrienti (proteine, carboidrati o grassi).' });
  }

  const estimated = estimateKcal(n);
  if (estimated !== null && n.kcal !== null) {
    const diff = Math.abs(estimated - n.kcal);
    const absLimit = per100 !== null ? KCAL_TOLERANCE_ABS / per100 : KCAL_TOLERANCE_ABS;
    if (diff > Math.max(n.kcal * KCAL_TOLERANCE, absLimit)) {
      issues.push({
        code: 'kcal-incoerenti',
        level: 'incoerente',
        message: `Le calorie dichiarate (${Math.round(n.kcal)}) sono lontane da quelle stimate dai macronutrienti (circa ${Math.round(estimated)}, fattori UE: proteine e carboidrati ${ENERGY_FACTORS.protein}, grassi ${ENERGY_FACTORS.fat} kcal/g).`,
      });
    }
  }
  if (n.sugars !== null && n.carbs !== null && n.sugars > n.carbs + 0.5) {
    issues.push({ code: 'zuccheri', level: 'incoerente', message: 'Gli zuccheri superano i carboidrati.' });
  }
  if (n.satFat !== null && n.fat !== null && n.satFat > n.fat + 0.5) {
    issues.push({ code: 'saturi', level: 'incoerente', message: 'I grassi saturi superano i grassi totali.' });
  }
  if (per100 !== null && basis.unit === 'g') {
    const parts = [n.protein, n.carbs, n.fat, n.fiber, n.salt].map((v) => v ?? 0);
    const total = parts.reduce((a, b) => a + b, 0) * per100;
    if (total > 105) {
      issues.push({ code: 'oltre-100', level: 'incoerente', message: 'La somma di macronutrienti, fibre e sale supera 100 g per 100 g.' });
    }
  }
  return issues;
}
