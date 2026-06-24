import type { RequestHandler } from "express";
import { getAuth } from "@clerk/express";

/**
 * Auth guard for JSON API routes.
 *
 * Clerk's `requireAuth()` responds to unauthenticated requests with a 302
 * redirect to the sign-in page. For browser `fetch`/XHR calls that follow
 * redirects, this lands on the SPA HTML shell (HTTP 200), which can then be
 * cached as if it were a typed JSON payload (e.g. the user profile) and
 * corrupt client state. `clerkMiddleware()` already runs globally, so we read
 * the auth context with `getAuth(req)` and return a clean JSON 401 instead.
 */
export const requireApiAuth: RequestHandler = (req, res, next) => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
};
