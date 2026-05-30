---
name: Protected route auth pattern
description: How to guard routes with Clerk + useGetMe without creating a redirect loop
---

Using only `useGetMe()` to guard protected routes causes an infinite redirect loop:
`/dashboard` → API 401 → me=undefined → redirect `/` → Clerk says signed-in → redirect `/dashboard` → loop.

**Rule:** `ProtectedRoute` must use `useUser()` from `@clerk/react` as the primary auth check. `useGetMe()` is secondary (for the app-level user profile) and must only run when Clerk confirms the user is signed in.

```typescript
function ProtectedRoute({ component: Component }) {
  const { isSignedIn, isLoaded: clerkLoaded } = useUser();
  const { data: me, isLoading: meLoading, isError: meError } = useGetMe({
    query: { queryKey: getGetMeQueryKey(), enabled: !!isSignedIn, retry: 1 },
  });

  if (!clerkLoaded) return <Spinner />;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (meLoading) return <Spinner />;
  if (meError && !me) return <Spinner />; // don't redirect on API error
  // ...
}
```

**Why:** `useGetMe()` can fail for transient reasons (API down, network issue, slow cold start). Redirecting to `/` on any error creates a loop since Clerk still considers the user signed in. Clerk's `isSignedIn` is the authoritative auth signal; the API profile is secondary.

**Also:** Always add `credentials: 'include'` to `customFetch` so Clerk session cookies are sent with API requests. The Orval-generated `customFetch` does not include this by default.

**How to apply:** Any `ProtectedRoute`-style component that checks auth via API + Clerk together.
