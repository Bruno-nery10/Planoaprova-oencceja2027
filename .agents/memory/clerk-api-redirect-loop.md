---
name: Clerk API 401 vs 302 redirect loop
description: Why JSON API routes must return 401 (not Clerk's 302) and why the fetch client must reject redirected non-JSON responses
---

# Clerk requireAuth() 302 → cached-HTML redirect loop

**Rule:** Authenticated JSON API routes must answer unauthenticated requests with a JSON 401, never a redirect. Guard them with a `getAuth(req).userId` middleware (clerkMiddleware is already global) that returns `401 {error}`. Do NOT use `@clerk/express` `requireAuth()` on API routes.

**Why:** `requireAuth()` responds to unauthenticated requests with HTTP 302 → the sign-in URL, which here is the SPA HTML shell at `/`. This happens even with `Accept: application/json` (verified by curl). Browser `fetch` (Orval `customFetch`, default responseType `auto`) follows the redirect, gets `200 text/html`, and returns the HTML **string** typed as the JSON model. That HTML then got cached (e.g. as the user profile via `setQueryData(getGetMeQueryKey())`), so the route gate saw a truthy profile with no `level` → bounced to `/onboarding`, where the empty-looking profile showed the name step → infinite loop. Under Clerk DEV-key churn (429s/302s) this fired intermittently even for already-signed-in users in production.

**How to apply:**
- Server: guard API routes with a `getAuth`-based 401 middleware, not `requireAuth()`.
- Client (`lib/api-client-react/custom-fetch.ts`): send a JSON Accept header for `auto` too, and for json/auto reject a successful response that was `response.redirected` to a non-JSON media type (throw `ResponseParseError`, never return the body so it can't be cached).
- Cache reset on auth change (`ClerkQueryClientCacheInvalidator`): only `queryClient.clear()` on a real non-null → different-non-null user switch; ignore transient null↔same-id churn (Clerk emits a null user during token refresh/handshake), otherwise you wipe the just-written profile mid-flow and re-trigger the loop.
- Onboarding screens should react to the authoritative profile: redirect completed users (level set) to the dashboard, advance name→level when a valid name arrives, and never regress back to an earlier step.
