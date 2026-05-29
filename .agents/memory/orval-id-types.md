---
name: Orval generated hook ID types
description: Orval-generated React Query hooks use number IDs; route params are strings
---

Orval generates hooks with `number` typed IDs for all path parameters (e.g. `useGetRoom(id: number)`). React route params (`useRoute`) always return strings.

**Rule:** Always `parseInt(params?.id || "0")` before passing to any Orval hook.

```typescript
const [, params] = useRoute("/rooms/:id");
const id = parseInt(params?.id || "0");
const { data } = useGetRoom(id); // expects number ✓
```

**Why:** The OpenAPI spec defines path params as `integer`, so Orval generates `number` types. Wouter route params are always `string`.

**How to apply:** Every page component that reads an ID from the URL and passes it to a generated hook.
