---
name: Express route params typing
description: TypeScript quirk with req.params in Express route handlers
---

In some Express + TypeScript configs, `req.params.id` is typed as `string | string[]`. Using it directly with `parseInt()` causes TS2345.

**Rule:** Always use `req.params["id"] as string` (bracket notation + cast) before `parseInt()`.

```typescript
const id = parseInt(req.params["id"] as string);
```

**Why:** The TypeScript definitions for Express `ParamsDictionary` can intersect with query-like types. Bracket notation with `as string` satisfies the type checker without runtime cost.

**How to apply:** Any route handler that reads `:id` or other numeric path params.
