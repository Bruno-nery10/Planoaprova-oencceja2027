---
name: plan_type legacy backfill on column add
description: Why introducing the plan_type column requires a legacy backfill of existing users, and how to actually run a one-time DATA backfill against Replit production (executeSql prod is read-only).
---

# plan_type backfill: existing users must become `legacy`

`plan_type` is `NOT NULL DEFAULT 'free'`. Only `free` is gated; `legacy` and `premium` are unlimited.

**The trap:** adding a `NOT NULL DEFAULT 'free'` column to a *populated* table backfills every
existing row to `'free'` — i.e. it silently opts all pre-existing users into the gated tier. In
production this paywalls real, already-onboarded users.

**Rule:** whenever this column reaches a populated database (the first production deploy), run a
one-time backfill setting pre-launch users to the unlimited tier:

```sql
UPDATE users SET plan_type = 'legacy' WHERE plan_type = 'free' AND created_at < <launch cutoff>;
```

**Why:** the product requirement is that existing users are never affected; only brand-new signups
(which default to `'free'`) should be gated.

## How to actually run a DATA backfill on Replit production

**`executeSql({environment:"production"})` is READ-ONLY (a read replica).** UPDATE/INSERT/DELETE/DDL
all fail there. Dev and production are *separate* databases — dev may be empty while prod holds the
real users, so a dev-side backfill does NOT touch production.

Working pattern for a one-time prod DATA write (NOT schema — schema is handled by the Publish flow):

1. Add a guarded admin endpoint (reuse the existing `requireAdmin` / `ADMIN_KEY` Bearer check) that
   performs the write with a **hardcoded launch cutoff** so it is idempotent and future-safe
   (users created after the cutoff are never touched; re-running is a no-op).
2. Have the user Publish again so the endpoint goes live in prod.
3. Trigger it with an authenticated POST to the production domain. The `ADMIN_KEY` secret is global
   (same value in prod). Call it from **bash/curl** using `$ADMIN_KEY` — the `code_execution`
   sandbox does NOT expose `process.env`, so secrets are only reachable via shell env vars.
4. Verify with a read-only `executeSql({environment:"production"})` SELECT.

**Status:** DONE. Production had 133 pre-launch users all defaulted to `free`; backfill set all 133
to `legacy` (cutoff `2026-06-17T20:31:15Z`). Verified: prod is now 133 `legacy`, 0 `free`.
The `POST /api/admin/backfill-legacy` endpoint was left in place — it is ADMIN_KEY-guarded and
permanently safe due to the fixed cutoff.
