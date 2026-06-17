---
name: plan_type legacy backfill on column add
description: Why introducing the plan_type column requires a legacy backfill of existing users, and the deploy-time ordering that keeps free/legacy correct.
---

# plan_type backfill: existing users must become `legacy`

`plan_type` is `NOT NULL DEFAULT 'free'`. Only `free` is gated; `legacy` and `premium` are unlimited.

**The trap:** adding a `NOT NULL DEFAULT 'free'` column to a *populated* table backfills every
existing row to `'free'` — i.e. it silently opts all pre-existing users into the gated tier. In
production this would paywall real, already-onboarded users.

**Rule:** whenever this column reaches a populated database (e.g. the first production deploy), run a
one-time backfill setting existing users to the unlimited tier:

```sql
UPDATE users SET plan_type = 'legacy';
```

Dev was already backfilled. **Production backfill is still pending and must be run right after the
first deploy** (production DB is separate and does not exist until then).

**Why:** the product requirement is that existing users are never affected; only brand-new signups
(which default to `'free'` via the column default) should be gated.

**How to apply / ordering:** run the backfill immediately at/after deploy, before new users sign up.
The `'free'` default is intentional for *new* signups, so a blanket `SET plan_type='legacy'` is only
safe at the deploy cutover. If new signups could already exist when you run it, scope it
(`WHERE created_at < <cutover>`) so you don't flip a legitimate new free user to legacy.
