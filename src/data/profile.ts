import type { GoalPlan } from '../domain/goals';
import { db, newId, nowIso } from './db';
import type { Profile, WeightGoal } from './types';

export async function saveProfile(input: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>): Promise<void> {
  const existing = await db.profile.get('me');
  const now = nowIso();
  await db.profile.put({ ...input, id: 'me', createdAt: existing?.createdAt ?? now, updatedAt: now });
}

/** Salva un piano di obiettivi. Se esiste già un piano con la stessa data di inizio, lo sostituisce. */
export async function saveGoalPlan(input: Omit<GoalPlan, 'id' | 'createdAt'>): Promise<GoalPlan> {
  return db.transaction('rw', db.goalPlans, async () => {
    const sameDay = await db.goalPlans.where('startDate').equals(input.startDate).toArray();
    const plan: GoalPlan = { ...input, id: sameDay[0]?.id ?? newId(), createdAt: nowIso() };
    await db.goalPlans.bulkDelete(sameDay.slice(1).map((p) => p.id));
    await db.goalPlans.put(plan);
    return plan;
  });
}

export async function deleteGoalPlan(id: string): Promise<void> {
  await db.goalPlans.delete(id);
}

export async function saveWeightGoal(input: Omit<WeightGoal, 'id' | 'createdAt'>, id?: string): Promise<void> {
  await db.weightGoals.put({ ...input, id: id ?? newId(), createdAt: nowIso() });
}

export async function deleteWeightGoal(id: string): Promise<void> {
  await db.weightGoals.delete(id);
}

/** Onboarding completo: profilo + primo piano di obiettivi, in un'unica transazione. */
export async function completeOnboarding(
  profile: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'>,
  plan: Omit<GoalPlan, 'id' | 'createdAt'>,
): Promise<void> {
  await db.transaction('rw', db.profile, db.goalPlans, async () => {
    await saveProfile(profile);
    await saveGoalPlan(plan);
  });
}
