import { Router } from "express";
import { requireAuth, getAuth, clerkClient } from "@clerk/express";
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

  async function fetchClerkProfile() {
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId);
      const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim()
        || clerkUser.emailAddresses[0]?.emailAddress?.split("@")[0]
        || "Aluno";
      const primaryEmail = clerkUser.emailAddresses.find(e => e.id === clerkUser.primaryEmailAddressId);
      const email = primaryEmail?.emailAddress || clerkUser.emailAddresses[0]?.emailAddress || `${clerkId}@placeholder.com`;
      const avatarUrl = clerkUser.imageUrl || null;
      return { name, email, avatarUrl };
    } catch {
      const claims = auth.sessionClaims as Record<string, unknown> | undefined;
      return {
        name: (claims?.["name"] as string) || (claims?.["email"] as string)?.split("@")[0] || "Aluno",
        email: (claims?.["email"] as string) || `${clerkId}@placeholder.com`,
        avatarUrl: (claims?.["image_url"] as string) || null,
      };
    }
  }

  if (existing.length === 0) {
    const profile = await fetchClerkProfile();
    const [user] = await db.insert(usersTable).values({ clerkId, ...profile }).returning();
    return res.json(user);
  }

  const user = existing[0];
  // If name is the generic fallback, try to update from Clerk
  if (user.name === "Aluno" || !user.name) {
    const profile = await fetchClerkProfile();
    if (profile.name && profile.name !== "Aluno") {
      const [updated] = await db.update(usersTable)
        .set({ name: profile.name, email: profile.email, avatarUrl: profile.avatarUrl })
        .where(eq(usersTable.clerkId, clerkId))
        .returning();
      return res.json(updated);
    }
  }

  return res.json(user);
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
