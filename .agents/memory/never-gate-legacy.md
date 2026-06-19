---
name: Never-gate-legacy invariant lives at the server action layer
description: Why the "legacy/premium users are never gated" rule must be enforced on the server's mutation paths, not only hidden in the admin UI.
---

# Never-gate-legacy invariant lives at the server action layer

Product rule: only brand-new `free` users are gated by trial limits. `legacy` (Fundador) and
`premium` users must NEVER become gated.

**Why:** it is tempting to enforce this by only *showing* the downgrade action (e.g. "remove
premium") in the admin UI for premium users. But the API endpoint is reachable directly by any
admin-key / Clerk-admin caller. An unconditional `set planType = 'free'` would silently convert a
`legacy` user into a gated `free` user, breaking the invariant for real onboarded users.

**How to apply:** guard every admin mutation that can lower a plan. `remove_premium` (and similar)
must only downgrade when the target is currently `premium`; leave `legacy` untouched. Enforce the
invariant in the server action handler, not just in the UI that calls it.
