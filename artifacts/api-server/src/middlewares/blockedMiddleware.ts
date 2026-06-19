import type { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Paths that must remain reachable even for blocked accounts.
const EXCLUDED_PREFIXES = ["/api/healthz", "/api/webhooks", "/api/admin/session"];

/**
 * Route-level enforcement of the `blocked` flag. Runs after Clerk middleware so
 * `getAuth(req)` is available. Blocked, non-admin users get a 403 { code: "BLOCKED" }
 * on every /api route except health, webhooks and the admin-session endpoint.
 * Fails open on auth/DB errors so a transient failure never locks everyone out.
 */
export async function blockedMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.method === "OPTIONS") return next();

  const path = req.path;
  if (!path.startsWith("/api")) return next();
  if (EXCLUDED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) return next();

  try {
    const auth = getAuth(req);
    if (!auth.userId) return next();

    const [user] = await db
      .select({ blocked: usersTable.blocked, isAdmin: usersTable.isAdmin })
      .from(usersTable)
      .where(eq(usersTable.clerkId, auth.userId))
      .limit(1);

    if (user && user.blocked && !user.isAdmin) {
      res.status(403).json({ code: "BLOCKED", error: "Sua conta foi bloqueada. Entre em contato com o suporte." });
      return;
    }
  } catch {
    // fail open
  }
  return next();
}
