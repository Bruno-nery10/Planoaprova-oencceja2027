---
name: Webhook idempotency keys must never be NULL
description: Why a payments/events table's unique idempotency key must be non-null, and how to derive a stable fallback when the provider omits a transaction id.
---

# Webhook idempotency keys must never be NULL

When deduping webhook deliveries with a unique index (e.g. `(provider, externalId)` on a payments
table), the idempotency key column must never be stored as NULL.

**Why:** Postgres unique indexes treat each NULL as distinct, so two rows with NULL `externalId`
do NOT collide — `onConflictDoNothing` becomes a no-op guard that never fires. A provider that
omits its transaction id on retries would then insert a duplicate payment on every redelivery,
inflating revenue, double-counting coupon usage, and creating duplicate redemptions.

**How to apply:** prefer the provider's transaction id; when it is absent, derive a stable fallback
from a hash of the canonical payload (e.g. `sha256:` + `createHash("sha256").update(JSON.stringify(body)).digest("hex")`).
Identical retried deliveries hash to the same value and collide on the unique index; genuinely
different events hash differently and are kept.
