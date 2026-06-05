import { db } from "@workspace/db";
import { achievementsTable, userAchievementsTable, userAnswersTable, dailyChallengeCompletionsTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";

const STREAK_MILESTONES = [
  { days: 7, condition: "7_day_streak" },
  { days: 14, condition: "14_day_streak" },
  { days: 30, condition: "30_day_streak" },
];

/** Compute current and best streak using both answer dates and daily challenge completion dates. */
export async function computeUserStreaks(userId: number): Promise<{ current: number; best: number }> {
  const [answers, completions] = await Promise.all([
    db.select({ createdAt: userAnswersTable.createdAt }).from(userAnswersTable).where(eq(userAnswersTable.userId, userId)),
    db.select({ completedAt: dailyChallengeCompletionsTable.completedAt }).from(dailyChallengeCompletionsTable).where(eq(dailyChallengeCompletionsTable.userId, userId)),
  ]);

  const daySet = new Set<string>([
    ...answers.map(a => new Date(a.createdAt).toISOString().split("T")[0] as string),
    ...completions.map(c => new Date(c.completedAt).toISOString().split("T")[0] as string),
  ]);
  const sortedDays = [...daySet].sort();

  // Current streak (counting backwards from today)
  let current = 0;
  const today = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (daySet.has(d.toISOString().split("T")[0]!)) current++;
    else break;
  }

  // Best streak (longest consecutive run in history)
  let best = sortedDays.length > 0 ? 1 : 0;
  let temp = sortedDays.length > 0 ? 1 : 0;
  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1]!);
    const curr = new Date(sortedDays[i]!);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      temp++;
      if (temp > best) best = temp;
    } else {
      temp = 1;
    }
  }

  return { current, best: Math.max(current, best) };
}

/** Unlock streak achievements for milestones the user has reached. Idempotent. */
export async function unlockStreakAchievements(userId: number, currentStreak: number): Promise<void> {
  if (currentStreak === 0) return;

  const unlockedIds = (await db.select({ achievementId: userAchievementsTable.achievementId })
    .from(userAchievementsTable)
    .where(eq(userAchievementsTable.userId, userId))).map(r => r.achievementId);

  for (const { days, condition } of STREAK_MILESTONES) {
    if (currentStreak >= days) {
      const [achievement] = await db.select().from(achievementsTable).where(eq(achievementsTable.condition, condition)).limit(1);
      if (achievement && !unlockedIds.includes(achievement.id)) {
        await db.insert(userAchievementsTable).values({ userId, achievementId: achievement.id });
        unlockedIds.push(achievement.id);
      }
    }
  }
}

/** Return the highest streak milestone (7/14/30) unlocked in the past `windowMinutes` minutes, or null. */
export async function recentlyUnlockedStreakMilestone(userId: number, windowMinutes = 60): Promise<number | null> {
  const since = new Date(Date.now() - windowMinutes * 60 * 1000);

  const streakConditions = STREAK_MILESTONES.map(m => m.condition);
  const streakAchievements = await db.select({ id: achievementsTable.id, condition: achievementsTable.condition })
    .from(achievementsTable)
    .where(inArray(achievementsTable.condition, streakConditions));

  if (streakAchievements.length === 0) return null;

  const streakAchievementIds = streakAchievements.map(a => a.id);
  const recentUnlocks = await db.select({
    achievementId: userAchievementsTable.achievementId,
    unlockedAt: userAchievementsTable.unlockedAt,
  })
    .from(userAchievementsTable)
    .where(eq(userAchievementsTable.userId, userId));

  const recent = recentUnlocks.filter(
    u => streakAchievementIds.includes(u.achievementId) && new Date(u.unlockedAt) >= since
  );

  if (recent.length === 0) return null;

  // Find the highest milestone among recently unlocked
  let highest: number | null = null;
  for (const u of recent) {
    const ach = streakAchievements.find(a => a.id === u.achievementId);
    if (ach) {
      const milestone = STREAK_MILESTONES.find(m => m.condition === ach.condition);
      if (milestone && (highest === null || milestone.days > highest)) {
        highest = milestone.days;
      }
    }
  }

  return highest;
}
