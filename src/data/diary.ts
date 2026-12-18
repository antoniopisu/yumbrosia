import type { LocalDate } from '../domain/dates';
import { snapshotOf, type Food, type Quantity } from '../domain/foods';
import type { Nutrients } from '../domain/nutrients';
import { db, newId, nowIso } from './db';
import type { DayInfo, DiaryEntry } from './types';
import { recordUse } from './usage';

export async function entriesForDate(date: LocalDate): Promise<DiaryEntry[]> {
  const list = await db.diaryEntries.where('date').equals(date).toArray();
  return list.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

async function nextOrder(date: LocalDate, mealId: string): Promise<number> {
  const list = await db.diaryEntries.where('[date+mealId]').equals([date, mealId]).toArray();
  return list.reduce((max, e) => Math.max(max, e.order + 1), 0);
}

export async function addFoodEntry(input: { date: LocalDate; mealId: string; food: Food; quantity: Quantity }): Promise<DiaryEntry> {
  const now = nowIso();
  const entry: DiaryEntry = {
    id: newId(),
    date: input.date,
    mealId: input.mealId,
    order: await nextOrder(input.date, input.mealId),
    createdAt: now,
    updatedAt: now,
    kind: 'food',
    food: snapshotOf(input.food),
    quantity: structuredClone(input.quantity),
  };
  await db.transaction('rw', db.diaryEntries, db.foodUsage, async () => {
    await db.diaryEntries.add(entry);
    await recordUse(input.food.ref);
  });
  return entry;
}

export async function addQuickEntry(input: { date: LocalDate; mealId: string; label: string; nutrients: Nutrients }): Promise<DiaryEntry> {
  const now = nowIso();
  const entry: DiaryEntry = {
    id: newId(),
    date: input.date,
    mealId: input.mealId,
    order: await nextOrder(input.date, input.mealId),
    createdAt: now,
    updatedAt: now,
    kind: 'quick',
    quick: { label: input.label, nutrients: { ...input.nutrients } },
  };
  await db.diaryEntries.add(entry);
  return entry;
}

/** Modifica quantità, pasto, data o nota. I valori nutrizionali copiati restano quelli originali. */
export async function updateEntry(
  id: string,
  changes: Partial<Pick<DiaryEntry, 'quantity' | 'mealId' | 'date' | 'note' | 'quick'>>,
): Promise<void> {
  await db.diaryEntries.update(id, { ...changes, updatedAt: nowIso() });
}

/** Elimina e restituisce la voce, per poterla ripristinare con "Annulla". */
export async function deleteEntry(id: string): Promise<DiaryEntry | undefined> {
  return db.transaction('rw', db.diaryEntries, async () => {
    const entry = await db.diaryEntries.get(id);
    if (entry) await db.diaryEntries.delete(id);
    return entry;
  });
}

export async function restoreEntries(entries: readonly DiaryEntry[]): Promise<void> {
  await db.diaryEntries.bulkPut([...entries]);
}

/** Copia le voci (nuovi id) in un'altra data e/o pasto, accodandole a quelle esistenti. */
export async function copyEntries(
  entries: readonly DiaryEntry[],
  target: { date: LocalDate; mealId?: string },
): Promise<DiaryEntry[]> {
  return db.transaction('rw', db.diaryEntries, async () => {
    const now = nowIso();
    const nextByMeal = new Map<string, number>();
    const copies: DiaryEntry[] = [];
    for (const entry of entries) {
      const mealId = target.mealId ?? entry.mealId;
      const next = nextByMeal.get(mealId) ?? (await nextOrder(target.date, mealId));
      nextByMeal.set(mealId, next + 1);
      const { note: _note, ...rest } = structuredClone(entry);
      copies.push({ ...rest, id: newId(), date: target.date, mealId, order: next, createdAt: now, updatedAt: now });
    }
    await db.diaryEntries.bulkAdd(copies);
    return copies;
  });
}

async function updateDayInfo(date: LocalDate, change: { note?: string; partial?: boolean }): Promise<void> {
  await db.transaction('rw', db.dayInfo, async () => {
    const current = await db.dayInfo.get(date);
    const note = change.note !== undefined ? change.note.trim() : current?.note;
    const partial = change.partial ?? current?.partial ?? false;
    if (!note && !partial) {
      await db.dayInfo.delete(date);
      return;
    }
    const row: DayInfo = { date };
    if (note) row.note = note;
    if (partial) row.partial = true;
    await db.dayInfo.put(row);
  });
}

export async function setDayNote(date: LocalDate, note: string): Promise<void> {
  await updateDayInfo(date, { note });
}

export async function setDayPartial(date: LocalDate, partial: boolean): Promise<void> {
  await updateDayInfo(date, { partial });
}
