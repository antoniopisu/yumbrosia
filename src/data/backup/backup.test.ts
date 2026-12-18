import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseLocalDate as d } from '../../domain/dates';
import { needsBackupReminder, daysAgoLabel } from '../../domain/backupReminder';
import { emptyNutrients } from '../../domain/nutrients';
import { customFoodToFood, saveCustomFood } from '../customFoods';
import { db } from '../db';
import { addFoodEntry, addQuickEntry, entriesForDate } from '../diary';
import { saveGoalPlan, saveProfile } from '../profile';
import { DB_NAME } from '../schema';
import { DEFAULT_MEAL_SLOTS } from '../types';
import { toggleFavorite } from '../usage';
import {
  applyBackup,
  BackupError,
  backupToFileText,
  createBackup,
  decryptBackup,
  deleteAllData,
  diaryToCsv,
  parseBackupFile,
  summarize,
  validateBackup,
} from './backup';
import { decryptText, encryptText, WrongPasswordError } from './crypto';

const day = d('2026-12-18');

async function seed() {
  await saveProfile({ birthDate: d('1990-05-10'), sex: 'maschile', heightCm: 178, weightKg: 80.5, activity: 'moderato', direction: 'perdere' });
  await saveGoalPlan({
    startDate: day,
    targets: { kcal: 2258, protein: 113, carbs: 282, fat: 75, fiber: 25, waterMl: 2500 },
    weekdays: { 5: { kcal: 2500 } },
    origin: 'calcolato',
  });
  const food = customFoodToFood(
    await saveCustomFood({
      name: 'Yogurt; "greco"',
      basis: { unit: 'g', amount: 100 },
      nutrients: { ...emptyNutrients(), kcal: 97, protein: 9, carbs: 4, fat: 5 },
      portions: [{ label: 'vasetto', amount: 170 }],
      density: null,
    }),
  );
  await addFoodEntry({ date: day, mealId: 'colazione', food, quantity: { amount: 1, unit: 'porzione', portion: { label: 'vasetto', amount: 170 } } });
  await addQuickEntry({ date: d('2026-12-19'), mealId: 'spuntini', label: 'Caffè', nutrients: { ...emptyNutrients(), kcal: 40 } });
  await toggleFavorite(food.ref);
}

beforeEach(async () => {
  if (!db.isOpen()) await db.open();
  await Promise.all(db.tables.map((t) => t.clear()));
  await db.mealSlots.bulkAdd([...DEFAULT_MEAL_SLOTS]);
});

describe('esporta e importa', () => {
  it('ciclo completo: esporta, cancella, importa e ritrova tutto uguale', async () => {
    await seed();
    const before = await createBackup();
    const text = await backupToFileText(before);

    await Promise.all(db.tables.map((t) => t.clear()));
    const parsed = parseBackupFile(text);
    expect(parsed.kind).toBe('backup');
    if (parsed.kind !== 'backup') return;
    await applyBackup(parsed.backup.data, 'replace');

    const after = await createBackup();
    expect(after.data).toEqual(before.data);
    expect(summarize(after.data)).toMatchObject({ days: 2, firstDate: '2026-12-18', lastDate: '2026-12-19' });
  });

  it('i backup cifrati si aprono solo con la password giusta', async () => {
    await seed();
    const backup = await createBackup();
    const text = await backupToFileText(backup, 'una password lunga');
    expect(text).not.toContain('Yogurt');
    const parsed = parseBackupFile(text);
    expect(parsed.kind).toBe('encrypted');
    if (parsed.kind !== 'encrypted') return;
    expect(parsed.envelope.kdf.iterations).toBe(600_000);
    await expect(decryptBackup(parsed.envelope, 'sbagliata')).rejects.toBeInstanceOf(WrongPasswordError);
    const restored = await decryptBackup(parsed.envelope, 'una password lunga');
    expect(restored.data).toEqual(backup.data);
  });

  it('ogni cifratura usa sale e IV nuovi', async () => {
    const a = await encryptText('ciao', 'pw', 100_000);
    const b = await encryptText('ciao', 'pw', 100_000);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(await decryptText(a, 'pw')).toBe('ciao');
    const tampered = { ...a, data: b.data };
    await expect(decryptText(tampered, 'pw')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('rifiuta file estranei, dati non validi e versioni future senza toccare nulla', async () => {
    expect(() => parseBackupFile('ciao')).toThrow(BackupError);
    expect(() => parseBackupFile('{"hello":1}')).toThrow(/non è un backup/);
    const backup = await createBackup();
    expect(() => validateBackup({ ...backup, schemaVersion: 99 })).toThrow(/più recente/);
    expect(() => parseBackupFile(JSON.stringify({ ...backup, format: 2 }))).toThrow(/più recente/);
    const broken = structuredClone(backup);
    broken.data.mealSlots.push({ id: 'colazione', name: 'Doppione', order: 9, archived: false });
    try {
      validateBackup(broken);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(BackupError);
      expect((error as BackupError).details.join(' ')).toMatch(/duplicato/);
    }
    const badDate = structuredClone(backup);
    badDate.data.dayInfo.push({ date: '18/12/2026' as never, note: 'x' });
    expect(() => validateBackup(badDate)).toThrow(BackupError);
  });

  it('sostituzione in transazione: se fallisce a metà i dati esistenti restano intatti', async () => {
    await seed();
    const before = await createBackup();
    const other = structuredClone(before.data);
    other.profile = [];
    // Due voci con lo stesso id: la scrittura fallisce dopo aver svuotato le tabelle.
    const dup = other.diaryEntries[0];
    if (!dup) throw new Error('dati di prova mancanti');
    other.diaryEntries = [dup, { ...dup }];
    await expect(applyBackup(other, 'replace')).rejects.toThrow();
    expect((await createBackup()).data).toEqual(before.data);
  });

  it('unione: aggiunge, aggiorna ciò che è più recente, non duplica', async () => {
    await seed();
    const old = await createBackup();
    // Sul dispositivo: una voce modificata dopo il backup e una nuova.
    const [entry] = await entriesForDate(day);
    if (!entry) throw new Error('voce mancante');
    await db.diaryEntries.update(entry.id, { note: 'modificata dopo', updatedAt: '2099-01-01T00:00:00.000Z' });
    await addQuickEntry({ date: day, mealId: 'cena', label: 'Nuova', nutrients: { ...emptyNutrients(), kcal: 300 } });

    // Nel backup: una voce in più che il dispositivo non ha.
    const incoming = structuredClone(old.data);
    incoming.diaryEntries.push({ ...incoming.diaryEntries[1]!, id: 'dal-backup', note: 'solo nel backup' });

    const result = await applyBackup(incoming, 'merge');
    expect(result.added).toBe(1);
    const all = await db.diaryEntries.toArray();
    expect(all).toHaveLength(4);
    expect(all.find((e) => e.id === entry.id)?.note).toBe('modificata dopo');
    expect(all.some((e) => e.id === 'dal-backup')).toBe(true);
    expect(await db.profile.count()).toBe(1);
  });

  it('cancellazione totale: elimina solo il database di Yumbrosia', async () => {
    await seed();
    const other = new Dexie('conti');
    other.version(1).stores({ x: 'id' });
    await other.table('x').put({ id: 1 });
    await deleteAllData();
    expect(await Dexie.exists(DB_NAME)).toBe(false);
    expect(await Dexie.exists('conti')).toBe(true);
    other.close();
    await Dexie.delete('conti');
  });
});

describe('CSV del diario', () => {
  it('formato italiano: punto e virgola, virgola decimale, celle vuote per i dati mancanti', async () => {
    await seed();
    const csv = diaryToCsv(await db.diaryEntries.toArray(), await db.mealSlots.toArray());
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n');
    expect(lines[0]).toBe('data;pasto;alimento;marca;fonte;quantita;unita;kcal;proteine_g;carboidrati_g;zuccheri_g;grassi_g;grassi_saturi_g;fibre_g;sale_g;nota');
    expect(lines[1]).toBe('2026-12-18;Colazione;"Yogurt; ""greco""";;Personale;1;vasetto;164,9;15,3;6,8;;8,5;;;;');
    expect(lines[2]).toBe('2026-12-19;Spuntini;Caffè;;Aggiunta rapida;;;40;;;;;;;;');
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });
});

describe('promemoria del backup', () => {
  const now = new Date('2026-12-18T10:00:00');
  it('compare se il backup manca o ha più di 7 giorni, solo se ci sono dati', () => {
    expect(needsBackupReminder({ hasData: false, lastBackupAt: undefined, snoozeUntil: undefined, now })).toBe(false);
    expect(needsBackupReminder({ hasData: true, lastBackupAt: undefined, snoozeUntil: undefined, now })).toBe(true);
    expect(needsBackupReminder({ hasData: true, lastBackupAt: '2026-12-11T09:00:00', snoozeUntil: undefined, now })).toBe(false);
    expect(needsBackupReminder({ hasData: true, lastBackupAt: '2026-12-10T09:00:00', snoozeUntil: undefined, now })).toBe(true);
    expect(needsBackupReminder({ hasData: true, lastBackupAt: undefined, snoozeUntil: d('2026-12-19'), now })).toBe(false);
    expect(needsBackupReminder({ hasData: true, lastBackupAt: undefined, snoozeUntil: d('2026-12-18'), now })).toBe(true);
  });
  it('etichette relative', () => {
    expect(daysAgoLabel('2026-12-18T08:00:00', now)).toBe('oggi');
    expect(daysAgoLabel('2026-12-17T23:00:00', now)).toBe('ieri');
    expect(daysAgoLabel('2026-12-08T12:00:00', now)).toBe('10 giorni fa');
  });
});
