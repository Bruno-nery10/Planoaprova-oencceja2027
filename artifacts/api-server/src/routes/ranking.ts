import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable, userAnswersTable } from "@workspace/db";
import { eq, desc, sql, gte, gt } from "drizzle-orm";

const router = Router();

// GET /api/ranking
router.get("/ranking", requireAuth(), async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [currentUser] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!currentUser) return res.status(404).json({ error: "User not found" });

  // All-time ranking: top 10 by users.points
  const allTimeTop = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    avatarUrl: usersTable.avatarUrl,
    points: usersTable.points,
  }).from(usersTable).orderBy(desc(usersTable.points)).limit(10);

  // True all-time rank for current user: COUNT of users with strictly more points + 1
  const [{ allTimeRank }] = await db.select({
    allTimeRank: sql<number>`cast(count(*) + 1 as integer)`,
  }).from(usersTable).where(gt(usersTable.points, currentUser.points));

  // Weekly ranking: sum pointsEarned from user_answers in the last 7 days
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  weekStart.setHours(0, 0, 0, 0);

  // Top 10 weekly (including current user — resolved later)
  const weeklyRaw = await db.select({
    userId: userAnswersTable.userId,
    weeklyPoints: sql<number>`cast(sum(${userAnswersTable.pointsEarned}) as integer)`,
  })
    .from(userAnswersTable)
    .where(gte(userAnswersTable.createdAt, weekStart))
    .groupBy(userAnswersTable.userId)
    .orderBy(desc(sql`sum(${userAnswersTable.pointsEarned})`))
    .limit(10);

  // Current user's weekly points (needed for true rank even if outside top 10)
  const [userWeeklyRow] = await db.select({
    weeklyPoints: sql<number>`cast(coalesce(sum(${userAnswersTable.pointsEarned}), 0) as integer)`,
  })
    .from(userAnswersTable)
    .where(sql`${userAnswersTable.userId} = ${currentUser.id} AND ${userAnswersTable.createdAt} >= ${weekStart}`);

  const userWeeklyPoints = userWeeklyRow?.weeklyPoints ?? 0;

  // True weekly rank: COUNT of users with strictly more weekly points + 1
  const [{ weeklyRankCount }] = await db.select({
    weeklyRankCount: sql<number>`cast(count(*) + 1 as integer)`,
  }).from(
    db.select({
      userId: userAnswersTable.userId,
      total: sql<number>`sum(${userAnswersTable.pointsEarned})`,
    })
      .from(userAnswersTable)
      .where(gte(userAnswersTable.createdAt, weekStart))
      .groupBy(userAnswersTable.userId)
      .having(sql`sum(${userAnswersTable.pointsEarned}) > ${userWeeklyPoints}`)
      .as("sub")
  );

  // Fetch user info for top 10 weekly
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

  const weekly: RankingEntry[] = weeklyRaw.map((r, i) => {
    const u = weeklyUserMap.get(r.userId);
    return {
      rank: i + 1,
      name: u?.name ?? "Aluno",
      points: r.weeklyPoints ?? 0,
      avatarUrl: u?.avatarUrl ?? null,
      isCurrentUser: r.userId === currentUser.id,
    };
  });

  const allTime: RankingEntry[] = allTimeTop.map((u, i) => ({
    rank: i + 1,
    name: u.name,
    points: u.points,
    avatarUrl: u.avatarUrl ?? null,
    isCurrentUser: u.id === currentUser.id,
  }));

  // If user has no weekly points, weeklyRank is null (they're not on the board)
  const userWeeklyPosition = userWeeklyPoints > 0 ? weeklyRankCount : null;
  const userAllTimePosition = allTimeRank;

  return res.json({
    weekly,
    allTime,
    userWeeklyPosition,
    userAllTimePosition,
    userWeeklyPoints,
    userAllTimePoints: currentUser.points,
  });
});

export default router;
