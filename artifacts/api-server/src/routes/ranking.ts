import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, desc, sql, gt, inArray } from "drizzle-orm";

const router = Router();

/**
 * Weekly points = sum from ALL point-earning sources in the past 7 days:
 *  1. user_answers.points_earned (correct question answers)
 *  2. simulations.correct_count * 10 (completed simulations)
 *  3. daily_challenge_completions × daily_challenges.points_reward (correct daily challenges)
 */

// GET /api/ranking
router.get("/ranking", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [currentUser] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!currentUser) return res.status(404).json({ error: "User not found" });

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 7);
  weekStart.setHours(0, 0, 0, 0);

  // --- WEEKLY RANKING ---
  // Top 10 weekly: union all point sources with timestamps
  const weeklyTopResult = await db.execute(sql`
    SELECT user_id, CAST(SUM(pts) AS INTEGER) AS weekly_points
    FROM (
      SELECT user_id, COALESCE(points_earned, 0) AS pts
        FROM user_answers WHERE created_at >= ${weekStart}
      UNION ALL
      SELECT user_id, COALESCE(correct_count, 0) * 10 AS pts
        FROM simulations WHERE completed_at >= ${weekStart} AND status = 'completed'
      UNION ALL
      SELECT dcc.user_id, dc.points_reward AS pts
        FROM daily_challenge_completions dcc
        JOIN daily_challenges dc ON dc.id = dcc.challenge_id
        WHERE dcc.completed_at >= ${weekStart} AND dcc.correct = true
    ) sub
    GROUP BY user_id
    ORDER BY weekly_points DESC
    LIMIT 10
  `);
  const weeklyTopRows = weeklyTopResult.rows as Array<{ user_id: number; weekly_points: number }>;

  // Current user's own weekly points (may be 0 if inactive)
  const userWeeklyResult = await db.execute(sql`
    SELECT CAST(COALESCE(SUM(pts), 0) AS INTEGER) AS weekly_points
    FROM (
      SELECT COALESCE(points_earned, 0) AS pts
        FROM user_answers WHERE user_id = ${currentUser.id} AND created_at >= ${weekStart}
      UNION ALL
      SELECT COALESCE(correct_count, 0) * 10 AS pts
        FROM simulations WHERE user_id = ${currentUser.id} AND completed_at >= ${weekStart} AND status = 'completed'
      UNION ALL
      SELECT dc.points_reward AS pts
        FROM daily_challenge_completions dcc
        JOIN daily_challenges dc ON dc.id = dcc.challenge_id
        WHERE dcc.user_id = ${currentUser.id} AND dcc.completed_at >= ${weekStart} AND dcc.correct = true
    ) sub
  `);
  const userWeeklyPoints = Number((userWeeklyResult.rows[0] as any)?.weekly_points ?? 0);

  // True weekly rank: count users with strictly more weekly points than current user
  let userWeeklyPosition: number | null = null;
  if (userWeeklyPoints > 0) {
    const weeklyRankResult = await db.execute(sql`
      SELECT CAST(COUNT(*) + 1 AS INTEGER) AS rank
      FROM (
        SELECT user_id, SUM(pts) AS total
        FROM (
          SELECT user_id, COALESCE(points_earned, 0) AS pts FROM user_answers WHERE created_at >= ${weekStart}
          UNION ALL
          SELECT user_id, COALESCE(correct_count, 0) * 10 AS pts FROM simulations WHERE completed_at >= ${weekStart} AND status = 'completed'
          UNION ALL
          SELECT dcc.user_id, dc.points_reward AS pts FROM daily_challenge_completions dcc
            JOIN daily_challenges dc ON dc.id = dcc.challenge_id
            WHERE dcc.completed_at >= ${weekStart} AND dcc.correct = true
        ) sub
        GROUP BY user_id
        HAVING SUM(pts) > ${userWeeklyPoints}
      ) ranked
    `);
    userWeeklyPosition = Number((weeklyRankResult.rows[0] as any)?.rank ?? 1);
  }

  // Fetch user info for weekly top 10
  const weeklyUserIds = weeklyTopRows.map(r => r.user_id);
  const weeklyUsers = weeklyUserIds.length > 0
    ? await db.select({ id: usersTable.id, name: usersTable.name, avatarUrl: usersTable.avatarUrl })
        .from(usersTable)
        .where(inArray(usersTable.id, weeklyUserIds))
    : [];
  const weeklyUserMap = new Map(weeklyUsers.map(u => [u.id, u]));

  // --- ALL-TIME RANKING ---
  const allTimeTop = await db.select({
    id: usersTable.id,
    name: usersTable.name,
    avatarUrl: usersTable.avatarUrl,
    points: usersTable.points,
  }).from(usersTable).orderBy(desc(usersTable.points)).limit(10);

  // True all-time rank: count users with strictly more points
  const [{ allTimeRank }] = await db.select({
    allTimeRank: sql<number>`cast(count(*) + 1 as integer)`,
  }).from(usersTable).where(gt(usersTable.points, currentUser.points));

  // --- BUILD RESPONSE ---
  type RankingEntry = {
    rank: number;
    name: string;
    points: number;
    avatarUrl: string | null;
    isCurrentUser: boolean;
  };

  const weekly: RankingEntry[] = weeklyTopRows.map((r, i) => {
    const u = weeklyUserMap.get(r.user_id);
    return {
      rank: i + 1,
      name: u?.name ?? "Aluno",
      points: r.weekly_points ?? 0,
      avatarUrl: u?.avatarUrl ?? null,
      isCurrentUser: r.user_id === currentUser.id,
    };
  });

  const allTime: RankingEntry[] = allTimeTop.map((u, i) => ({
    rank: i + 1,
    name: u.name,
    points: u.points,
    avatarUrl: u.avatarUrl ?? null,
    isCurrentUser: u.id === currentUser.id,
  }));

  return res.json({
    weekly,
    allTime,
    userWeeklyPosition,
    userAllTimePosition: allTimeRank,
    userWeeklyPoints,
    userAllTimePoints: currentUser.points,
  });
});

export default router;
