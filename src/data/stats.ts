import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { addDays, type LocalDate } from '../domain/dates';
import { useToday } from '../services/clock';
import { buildDayStats, type DayStat } from '../domain/stats';
import { db } from './db';
import { useSettings } from './hooks';

export interface StatsRange {
  from: LocalDate;
  to: LocalDate;
}

/**
 * Statistiche giornaliere di un intervallo. Il giorno in corso conta come "parziale":
 * si vede nei grafici ma non entra in medie, aderenza e stima.
 */
export function useDayStats(range: StatsRange): DayStat[] | undefined {
  const settings = useSettings();
  const today = useToday();
  const raw = useLiveQuery(async () => {
    const weightsFrom = addDays(range.from, -6); // per la media mobile del primo giorno
    const [entries, plans, activities, infos, weights] = await Promise.all([
      db.diaryEntries.where('date').between(range.from, range.to, true, true).toArray(),
      db.goalPlans.toArray(),
      db.activities.where('date').between(range.from, range.to, true, true).toArray(),
      db.dayInfo.where('date').between(range.from, range.to, true, true).toArray(),
      db.weights.where('date').between(weightsFrom, range.to, true, true).toArray(),
    ]);
    return { entries, plans, activities, infos, weights };
  }, [range.from, range.to]);

  return useMemo(() => {
    if (!raw || !settings) return undefined;
    const partialDates = new Set<LocalDate>([today, ...raw.infos.filter((i) => i.partial).map((i) => i.date)]);
    return buildDayStats({
      from: range.from,
      to: range.to,
      entries: raw.entries,
      plans: raw.plans,
      activities: raw.activities,
      partialDates,
      weights: raw.weights.map((w) => ({ date: w.date, value: w.kg })),
      includeActivity: settings.activityInBudget,
    });
  }, [raw, settings, range.from, range.to, today]);
}
