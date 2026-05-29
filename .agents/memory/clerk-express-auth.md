---
name: Clerk Express auth pattern
description: How to correctly read auth in Express route handlers with @clerk/express
---

Use `getAuth(req)` from `@clerk/express` to read auth in route handlers. The `req.auth` pattern is deprecated and causes TypeScript errors because `auth` is not typed on Express's `Request` type.

**Rule:** Always import and use `getAuth(req)` alongside `requireAuth()` middleware.

```typescript
import { requireAuth, getAuth } from "@clerk/express";

router.get("/resource", requireAuth(), async (req, res) => {
  const auth = getAuth(req);
  const clerkId = (auth.userId ?? auth.subject)!;
  // ...
});
```

**Why:** `@clerk/express` >= v1 deprecated `req.auth` and the `requireAuth()` convenience wrapper. The `clerkMiddleware()` is already applied in `app.ts`, making `getAuth(req)` available everywhere.

**How to apply:** In all route files that need the user's Clerk ID. Use `auth.userId ?? auth.subject` for the ID because `userId` is on the session variant and `subject` is on the M2M variant — this covers both safely.
