import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { achievementsTable, userAchievementsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

// GET /api/achievements
router.get("/achievements", requireApiAuth, async (req, res) => {
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const all = await db.select().from(achievementsTable).orderBy(achievementsTable.sortOrder);
  const unlocked = await db.select().from(userAchievementsTable).where(eq(userAchievementsTable.userId, user.id));

  const unlockedMap = new Map(unlocked.map(u => [u.achievementId, u.unlockedAt]));

  return res.json(all.map(a => ({
    id: a.id,
    title: a.title,
    description: a.description,
    icon: a.icon,
    unlocked: unlockedMap.has(a.id),
    unlockedAt: unlockedMap.get(a.id)?.toISOString() ?? null,
  })));
});

export default router;
