import { formatNumber } from '../domain/format';
import { NUTRIENT_INFO, NUTRIENT_KEYS, type NutrientKey, type NutrientTotal, type Nutrients, type Qualifier, type Qualifiers } from '../domain/nutrients';

/** Testo di un valore: "12,4 g", "tracce", "< 0,6 g", "n.d." (mai 0 al posto di un dato mancante). */
export function nutrientText(key: NutrientKey, value: number | null, qualifier?: Qualifier): string {
  const info = NUTRIENT_INFO[key];
  if (qualifier === 'tr') return 'tracce';
  if (qualifier?.startsWith('<')) return `< ${formatNumber(Number(qualifier.slice(1)), 2)} ${info.unit}`;
  if (value === null) return 'n.d.';
  return `${formatNumber(value, info.decimals)} ${info.unit}`;
}

/** Testo di un totale: "almeno" se qualche voce non ha il dato. */
export function totalText(key: NutrientKey, total: NutrientTotal): string {
  if (total.unknown) return 'n.d.';
  const info = NUTRIENT_INFO[key];
  // Sotto i 10 g un decimale, così 0,4 g non diventa "0 g".
  const decimals = info.unit === 'g' && total.value < 10 ? 1 : 0;
  const text = `${formatNumber(total.value, decimals)} ${info.unit}`;
  return total.incomplete ? `≥ ${text}` : text;
}

/** Tabella dei valori. I qualificatori valgono solo per i valori riferiti alla base (non scalati). */
export function NutrientTable({ nutrients, qualifiers, caption }: { nutrients: Nutrients; qualifiers?: Qualifiers | undefined; caption?: string }) {
  return (
    <table className="w-full text-subhead">
      {caption ? <caption className="mb-1 text-left text-footnote text-text-2">{caption}</caption> : null}
      <tbody className="divide-y divide-separator">
        {NUTRIENT_KEYS.map((key) => {
          const info = NUTRIENT_INFO[key];
          const sub = key === 'sugars' || key === 'satFat';
          return (
            <tr key={key}>
              <th scope="row" className={`py-1.5 text-left font-normal ${sub ? 'pl-4 text-text-2' : ''}`}>
                {info.label}
              </th>
              <td className="py-1.5 text-right tabular">{nutrientText(key, nutrients[key], qualifiers?.[key])}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Riga compatta kcal + macronutrienti. */
export function MacroLine({ nutrients }: { nutrients: Nutrients }) {
  const parts: [string, number | null][] = [
    ['P', nutrients.protein],
    ['C', nutrients.carbs],
    ['G', nutrients.fat],
  ];
  return (
    <span className="tabular">
      {parts.map(([label, value], i) => (
        <span key={label}>
          {i > 0 ? ' · ' : ''}
          <abbr title={label === 'P' ? 'Proteine' : label === 'C' ? 'Carboidrati' : 'Grassi'} className="no-underline">
            {label}
          </abbr>{' '}
          {value === null ? 'n.d.' : formatNumber(value, 0)}
        </span>
      ))}
    </span>
  );
}
