---
name: Essay correction JSONB field
description: The correction field is JSONB in the DB but absent from the generated Essay TypeScript type
---

The `essays` table has a `correction` column typed as `jsonb` in Drizzle. Because the OpenAPI `Essay` schema doesn't expose `correction` as a typed field (it's returned dynamically), the Orval-generated `Essay` TypeScript type doesn't include it.

**Rule:** Access correction data via `(essay as any).correction` on the frontend.

```typescript
const essayAny = essay as any;
if (essayAny.correction) {
  console.log(essayAny.correction.score);
}
```

**Why:** The correction object has a complex shape (score, spelling, grammar, argumentation, errors[], positives[], improved) that isn't modeled in the OpenAPI spec. Casting avoids having to add a manual type override everywhere.

**How to apply:** EssayDetail.tsx and any other component that reads essay correction data.
