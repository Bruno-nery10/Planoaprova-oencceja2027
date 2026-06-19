import { getAuth } from "@clerk/express";
import { timingSafeEqual } from "crypto";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import type { Request, Response } from "express";

/** Constant-time comparison of a Bearer token against ADMIN_KEY. */
export function checkAdminKey(req: Request): boolean {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) return false;
  const authHeader = req.headers["authorization"] as string | undefined;
  if (!authHeader?.startsWith("Bearer ")) return false;
  const provided = authHeader.slice(7);
  if (provided.length !== adminKey.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided), Buffer.from(adminKey));
  } catch {
    return false;
  }
}

/**
 * Authorize an admin request. Accepts either a valid ADMIN_KEY Bearer token or a
 * Clerk-authenticated user with isAdmin = true. Writes the error response and
 * returns false when unauthorized.
 */
export async function requireAdmin(req: Request, res: Response): Promise<boolean> {
  if (checkAdminKey(req)) return true;

  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, userId)).limit(1);
  if (!user || !user.isAdmin) {
    res.status(403).json({ error: "Admin access required" });
    return false;
  }
  return true;
}
