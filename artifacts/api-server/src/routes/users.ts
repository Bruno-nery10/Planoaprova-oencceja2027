import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { usersTable, accessGrantsTable } from "@workspace/db";
import { eq, and, isNull, sql } from "drizzle-orm";
import { UpdateMeBody, SetLevelBody } from "@workspace/api-zod";
import { getTrialStatus } from "../utils/planLimits";

const router = Router();

type UserRow = typeof usersTable.$inferSelect;

/** Attach computed trialStatus to every user response sent to the frontend. */
function serializeUserProfile(user: UserRow) {
  return { ...user, trialStatus: getTrialStatus(user) };
}

/**
 * Consume a pending manual access grant (add-by-email). Matched on normalized
 * email; only upgrades a still-"free" user. Marks the grant consumed so it is
 * applied exactly once. Returns the possibly-upgraded user row.
 */
async function consumeAccessGrant(user: UserRow): Promise<UserRow> {
  const [grant] = await db
    .select()
    .from(accessGrantsTable)
    .where(and(isNull(accessGrantsTable.consumedAt), sql`lower(${accessGrantsTable.email}) = ${user.email.toLowerCase()}`))
    .limit(1);

  if (!grant) return user;

  await db
    .update(accessGrantsTable)
    .set({ consumedAt: new Date(), consumedByUserId: user.id })
    .where(eq(accessGrantsTable.id, grant.id));

  if (user.planType === "free") {
    const [updated] = await db
      .update(usersTable)
      .set({ planType: grant.planType })
      .where(eq(usersTable.id, user.id))
      .returning();
    return updated ?? user;
  }
  return user;
}

// GET /api/users/me
router.get("/users/me", requireApiAuth, async (req, res) => {
  const auth = getAuth(req);
  const clerkId = auth.userId!;

  const existing = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);

  async function fetchClerkProfile() {
    try {
      const clerkUser = await clerkClient.users.getUser(clerkId);
      const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim()
        || clerkUser.emailAddresses[0]?.emailAddress?.split("@")[0]
        || "Aluno";
      const primaryEmail = clerkUser.emailAddresses.find(e => e.id === clerkUser.primaryEmailAddressId)
        || clerkUser.emailAddresses[0];
      const email = primaryEmail?.emailAddress?.trim() || `${clerkId}@placeholder.com`;
      const emailVerified = Boolean(
        primaryEmail?.emailAddress && primaryEmail.verification?.status === "verified"
      );
      const avatarUrl = clerkUser.imageUrl || null;
      return { name, email, emailVerified, avatarUrl };
    } catch {
      const claims = auth.sessionClaims as Record<string, unknown> | undefined;
      return {
        name: (claims?.["name"] as string) || (claims?.["email"] as string)?.split("@")[0] || "Aluno",
        email: (claims?.["email"] as string)?.trim() || `${clerkId}@placeholder.com`,
        emailVerified: false,
        avatarUrl: (claims?.["image_url"] as string) || null,
      };
    }
  }

  /** Link an existing verified-email row (e.g., dev->prod Clerk ID migration) to the active clerkId. */
  async function relinkExistingByEmail(profile: Awaited<ReturnType<typeof fetchClerkProfile>>) {
    if (!profile.emailVerified || profile.email.endsWith("@placeholder.com")) return null;
    const [byEmail] = await db
      .select()
      .from(usersTable)
      .where(sql`lower(${usersTable.email}) = ${profile.email.toLowerCase()}`)
      .limit(1);
    if (!byEmail) return null;

    const [relinked] = await db
      .update(usersTable)
      .set({
        clerkId,
        email: profile.email,
        avatarUrl: profile.avatarUrl ?? byEmail.avatarUrl,
        ...(byEmail.name === "Aluno" || !byEmail.name ? { name: profile.name } : {}),
      })
      .where(eq(usersTable.id, byEmail.id))
      .returning();
    return relinked ?? byEmail;
  }

  if (existing.length === 0) {
    const profile = await fetchClerkProfile();
    const relinked = await relinkExistingByEmail(profile);
    if (relinked) {
      const user = await consumeAccessGrant(relinked);
      return res.json(serializeUserProfile(user));
    }

    const inserted = await db
      .insert(usersTable)
      .values({ clerkId, name: profile.name, email: profile.email, avatarUrl: profile.avatarUrl })
      .onConflictDoNothing()
      .returning();

    let created = inserted[0];
    if (!created) {
      const [retryByClerk] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
      created = retryByClerk ?? (await relinkExistingByEmail(profile)) ?? undefined;
    }
    if (!created) {
      return res.status(409).json({ error: "Account conflict while provisioning user" });
    }

    const user = await consumeAccessGrant(created);
    return res.json(serializeUserProfile(user));
  }

  let user = existing[0]!;
  // If name is the generic fallback, try to update from Clerk
  if (user.name === "Aluno" || !user.name) {
    const profile = await fetchClerkProfile();
    if (profile.name && profile.name !== "Aluno") {
      const [updated] = await db.update(usersTable)
        .set({ name: profile.name, email: profile.email, avatarUrl: profile.avatarUrl })
        .where(eq(usersTable.clerkId, clerkId))
        .returning();
      if (updated) user = updated;
    }
  }

  user = await consumeAccessGrant(user);
  return res.json(serializeUserProfile(user));
});

// PUT /api/users/me
router.put("/users/me", requireApiAuth, async (req, res) => {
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
  return res.json(serializeUserProfile(updated));
});

// POST /api/users/me/level
router.post("/users/me/level", requireApiAuth, async (req, res) => {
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
  return res.json(serializeUserProfile(updated));
});

export default router;
