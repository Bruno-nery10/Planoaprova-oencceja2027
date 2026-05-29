import { Router } from "express";
import { requireAuth, getAuth } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateMeBody, SetLevelBody } from "@workspace/api-zod";

const router = Router();

async function getOrCreateUser(auth: { userId?: string | null; subject?: string }) {
  const clerkId = (auth.userId ?? auth.subject)!;
  const existing = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (existing.length > 0) return existing[0];
  return null;
}

// GET /api/users/me
router.get("/users/me", requireAuth(), async (req, res) => {
  const auth = getAuth(req);
  const clerkId = auth.userId!;

  const existing = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);

  if (existing.length === 0) {
    // Auto-provision from Clerk claims
    const claims = auth.sessionClaims as Record<string, unknown> | undefined;
    const name = (claims?.["name"] as string) || (claims?.["email"] as string)?.split("@")[0] || "Aluno";
    const email = (claims?.["email"] as string) || `${clerkId}@placeholder.com`;
    const avatarUrl = (claims?.["image_url"] as string) || null;

    const [user] = await db.insert(usersTable).values({ clerkId, name, email, avatarUrl }).returning();
    return res.json(user);
  }

  return res.json(existing[0]);
});

// PUT /api/users/me
router.put("/users/me", requireAuth(), async (req, res) => {
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const auth = getAuth(req);
  const clerkId = auth.userId!;

  const [updated] = await db
    .update(usersTable)
    .set(parsed.data)
    .where(eq(usersTable.clerkId, clerkId))
    .returning();

  if (!updated) return res.status(404).json({ error: "User not found" });
  return res.json(updated);
});

// POST /api/users/me/level
router.post("/users/me/level", requireAuth(), async (req, res) => {
  const parsed = SetLevelBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const auth = getAuth(req);
  const clerkId = auth.userId!;

  const [updated] = await db
    .update(usersTable)
    .set({ level: parsed.data.level })
    .where(eq(usersTable.clerkId, clerkId))
    .returning();

  if (!updated) return res.status(404).json({ error: "User not found" });
  return res.json(updated);
});

export default router;
