import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable, userAnswersTable } from "@workspace/db";
import { eq, desc, sql, gte } from "drizzle-orm";

const router = Router();

// GET /api/ranking
router.get("/ranking", requireAuth(), async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [currentUser] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!currentUser) return res.status(404).json({ error: "User not found" });

  // All-time ranking: use users.points
  const allTimeUsers = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    avatarUrl: usersTable.avatarUrl,
    points: usersTable.points,
  }).from(usersTable).orderBy(desc(usersTable.points)).limit(20);

  // Weekly ranking: sum pointsEarned from user_answers in the last 7 days
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  weekStart.setHours(0, 0, 0, 0);

  const weeklyRaw = await db.select({
    userId: userAnswersTable.userId,
    weeklyPoints: sql<number>`cast(sum(${userAnswersTable.pointsEarned}) as integer)`,
  })
    .from(userAnswersTable)
    .where(gte(userAnswersTable.createdAt, weekStart))
    .groupBy(userAnswersTable.userId)
    .orderBy(desc(sql`sum(${userAnswersTable.pointsEarned})`))
    .limit(20);

  const weeklyUserIds = weeklyRaw.map(r => r.userId);
  const weeklyUsers = weeklyUserIds.length > 0
    ? await db.select({ id: usersTable.id, name: usersTable.name, avatarUrl: usersTable.avatarUrl })
        .from(usersTable)
        .where(sql`${usersTable.id} = ANY(${sql.raw(`ARRAY[${weeklyUserIds.join(",")}]`)})`)
    : [];
  const weeklyUserMap = new Map(weeklyUsers.map(u => [u.id, u]));

  type RankingEntry = {
    rank: number;
    name: string;
    points: number;
    avatarUrl: string | null;
    isCurrentUser: boolean;
  };

  const weekly: RankingEntry[] = weeklyRaw.slice(0, 10).map((r, i) => {
    const u = weeklyUserMap.get(r.userId);
    return {
      rank: i + 1,
      name: u?.name ?? "Aluno",
      points: r.weeklyPoints ?? 0,
      avatarUrl: u?.avatarUrl ?? null,
      isCurrentUser: r.userId === currentUser.id,
    };
  });

  const allTime: RankingEntry[] = allTimeUsers.slice(0, 10).map((u, i) => ({
    rank: i + 1,
    name: u.name,
    points: u.points,
    avatarUrl: u.avatarUrl ?? null,
    isCurrentUser: u.id === currentUser.id,
  }));

  // User positions
  const userWeeklyRank = weeklyRaw.findIndex(r => r.userId === currentUser.id);
  const userAllTimeRank = allTimeUsers.findIndex(u => u.id === currentUser.id);

  const userWeeklyEntry = weeklyRaw.find(r => r.userId === currentUser.id);
  const userAllTimeEntry = allTimeUsers.find(u => u.id === currentUser.id);

  return res.json({
    weekly,
    allTime,
    userWeeklyPosition: userWeeklyRank >= 0 ? userWeeklyRank + 1 : null,
    userAllTimePosition: userAllTimeRank >= 0 ? userAllTimeRank + 1 : null,
    userWeeklyPoints: userWeeklyEntry?.weeklyPoints ?? 0,
    userAllTimePoints: userAllTimeEntry?.points ?? currentUser.points,
  });
});

export default router;
