import { useEffect, useRef, useState } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { ptBR } from "@clerk/localizations";
import { Switch, Route, Redirect, useLocation, Router as WouterRouter } from 'wouter';
import { QueryClient, QueryClientProvider, QueryCache, MutationCache, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetMe, getGetMeQueryKey, setAuthTokenGetter } from "@workspace/api-client-react";
import { PaywallModal } from "@/components/PaywallModal";
import { onPaywall, emitPaywall, isPlanLimitError, type PaywallReason } from "@/lib/paywallBus";

import Home from "./pages/Home";
import NotFound from "./pages/not-found";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import Rooms from "./pages/Rooms";
import RoomDetail from "./pages/RoomDetail";
import Study from "./pages/Study";
import Practice from "./pages/Practice";
import Simulations from "./pages/Simulations";
import ActiveSimulation from "./pages/ActiveSimulation";
import Redacao from "./pages/Redacao";
import EssayDetail from "./pages/EssayDetail";
import Progresso from "./pages/Progresso";
import Conquistas from "./pages/Conquistas";
import Desafio from "./pages/Desafio";
import Admin from "./pages/Admin";
import AdminLogin from "./pages/AdminLogin";
import Onboarding from "./pages/Onboarding";
import MapaAprovacao from "./pages/MapaAprovacao";
import Ranking from "./pages/Ranking";

function handlePlanLimit(error: unknown) {
  if (isPlanLimitError(error)) {
    emitPaywall("limit");
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handlePlanLimit }),
  mutationCache: new MutationCache({ onError: handlePlanLimit }),
});

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

// Only attach admin_key Bearer header for admin endpoints while on /admin pages.
// Sending it globally breaks Clerk cookie auth on student routes like /api/users/me.
export function getScopedAdminToken(url?: string): string | null {
  if (!url) return null;
  if (!window.location.pathname.startsWith(`${basePath}/admin`)) return null;
  const isAdminEndpoint =
    /\/api\/admin(\/|$|\?)/.test(url) || /\/api\/coupons(\?|$|\/\d)/.test(url);
  return isAdminEndpoint ? localStorage.getItem("admin_key") : null;
}

setAuthTokenGetter(getScopedAdminToken);

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    socialButtonsPlacement: "top" as const,
  },
  variables: {
    colorPrimary: "hsl(24 95% 53%)",
    colorForeground: "hsl(20 10% 15%)",
    colorMutedForeground: "hsl(20 5% 45%)",
    colorDanger: "hsl(0 84% 60%)",
    colorBackground: "hsl(0 0% 100%)",
    colorInput: "hsl(40 20% 90%)",
    colorInputForeground: "hsl(20 10% 15%)",
    colorNeutral: "hsl(40 20% 90%)",
    fontFamily: "'Outfit', sans-serif",
    borderRadius: "1rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-white rounded-2xl w-[440px] max-w-full overflow-hidden shadow-xl border border-border",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-2xl font-bold text-foreground",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButtonText: "text-foreground font-medium",
    formFieldLabel: "text-foreground font-medium",
    footerActionLink: "text-primary hover:text-primary/90 font-medium",
    footerActionText: "text-muted-foreground",
    dividerText: "text-muted-foreground bg-white px-2",
    formButtonPrimary: "bg-primary text-primary-foreground hover:bg-primary/90",
    formFieldInput: "bg-background border-input text-foreground rounded-lg",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/dashboard" />
      </Show>
      <Show when="signed-out">
        <Home />
      </Show>
    </>
  );
}

function ProtectedRoute({ component: Component, adminOnly = false }: { component: any, adminOnly?: boolean }) {
  const { isSignedIn, isLoaded: clerkLoaded } = useUser();
  const { data: me, isLoading: meLoading, isError: meError, refetch: refetchMe } = useGetMe({
    query: {
      queryKey: getGetMeQueryKey(),
      enabled: !!isSignedIn,
      retry: 2,
      refetchInterval: (query) => (query.state.status === "error" ? 4000 : false),
    },
  });

  // Wait for Clerk to initialize
  if (!clerkLoaded) {
    return <div className="flex h-[100dvh] items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div></div>;
  }

  // Clerk says not signed in → go to sign-in
  if (!isSignedIn) {
    return <Redirect to="/sign-in" />;
  }

  // Waiting for profile API response
  if (meLoading) {
    return <div className="flex h-[100dvh] items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div></div>;
  }

  // API error (network issue, server error, etc.) — don't redirect, show spinner with retry action
  if (meError && !me) {
    return <div className="flex h-[100dvh] items-center justify-center flex-col gap-3">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div>
      <p className="text-sm text-muted-foreground">Conectando...</p>
      <button
        type="button"
        onClick={() => void refetchMe()}
        className="text-xs text-primary hover:underline mt-1"
      >
        Tentar novamente
      </button>
    </div>;
  }

  if (me && !me.level && Component !== Onboarding) {
    return <Redirect to="/onboarding" />;
  }

  if (me && adminOnly && !me.isAdmin) {
    return <Redirect to="/dashboard" />;
  }

  if (Component === Onboarding) {
    return <Component />;
  }

  return (
    <DashboardLayout>
      <Component />
    </DashboardLayout>
  );
}

function AdminRoute() {
  const hasAdminKey = !!localStorage.getItem("admin_key");
  const { isSignedIn, isLoaded: clerkLoaded } = useUser();
  const { data: me, isLoading: meLoading } = useGetMe({
    query: { queryKey: getGetMeQueryKey(), enabled: !!isSignedIn, retry: 1 },
  });

  if (hasAdminKey) {
    return (
      <DashboardLayout>
        <Admin />
      </DashboardLayout>
    );
  }

  if (!clerkLoaded || (isSignedIn && meLoading)) {
    return <div className="flex h-[100dvh] items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" /></div>;
  }

  if (!isSignedIn) return <Redirect to="/admin-login" />;
  if (me && !me.isAdmin) return <Redirect to="/dashboard" />;

  return (
    <DashboardLayout>
      <Admin />
    </DashboardLayout>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      // Only reset cached data when the authenticated user genuinely changes
      // from one real account to a different one. Clerk can momentarily emit a
      // null user during token refresh/handshake (common under dev-key rate
      // limiting); clearing on those transient null↔same-id transitions would
      // wipe the just-written profile mid-onboarding and cause a redirect loop.
      if (!userId) return;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function PaywallProvider({ children }: { children: React.ReactNode }) {
  const { isSignedIn } = useUser();
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<PaywallReason>("limit");
  const queryClient = useQueryClient();

  const { data: me } = useGetMe({
    query: {
      queryKey: getGetMeQueryKey(),
      enabled: !!isSignedIn,
      refetchInterval: open ? 5000 : false,
    },
  });

  // Global PLAN_LIMIT errors (from any query/mutation)
  useEffect(() => {
    return onPaywall((r) => {
      setReason(r);
      setOpen(true);
    });
  }, []);

  const planType = me?.planType;
  const trialStatus = me?.trialStatus;
  const isLimited = trialStatus?.limited ?? false;
  const isExpired = trialStatus?.expired ?? false;
  const expiresAt = trialStatus?.expiresAt;
  const isAdminRoute = location.startsWith("/admin");
  const isLocked = Boolean(isSignedIn && isExpired && !me?.isAdmin && !isAdminRoute);

  // Proactive trial-expiry popup driven by server-computed trialStatus + periodic guard.
  useEffect(() => {
    if (!isLimited || me?.isAdmin || isAdminRoute) return;
    const triggerExpiry = () => {
      emitPaywall("trial");
      void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
    };
    if (isExpired) {
      emitPaywall("trial");
      return;
    }
    if (!expiresAt) return;
    const targetMs = new Date(expiresAt).getTime();
    const remaining = targetMs - Date.now();
    if (remaining <= 0) {
      triggerExpiry();
      return;
    }
    const timer = setTimeout(triggerExpiry, Math.min(remaining, 2_000_000_000));
    const interval = setInterval(() => {
      if (Date.now() >= targetMs) {
        triggerExpiry();
      }
    }, 15_000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [isLimited, isExpired, expiresAt, me?.isAdmin, isAdminRoute, queryClient]);

  // Auto-close the paywall ONLY when the user upgrades or renews (not while an
  // essential user hits a monthly/audio limit).
  const prevPlanRef = useRef<string | undefined>(undefined);
  const prevExpiredRef = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const prevPlan = prevPlanRef.current;
    const prevExpired = prevExpiredRef.current;
    prevPlanRef.current = planType;
    prevExpiredRef.current = isExpired;

    if (!planType) return;
    if (planType === "legacy") {
      setOpen(false);
      return;
    }
    if (isExpired) return;

    const upgraded =
      (prevPlan === "free" && (planType === "essential" || planType === "premium")) ||
      (prevPlan === "essential" && planType === "premium");
    const renewed = prevExpired === true && !isExpired;
    if (upgraded || renewed) {
      setOpen(false);
    }
  }, [planType, isExpired]);

  return (
    <>
      {children}
      <PaywallModal
        open={open || isLocked}
        reason={isLocked ? "trial" : reason}
        locked={isLocked}
        onClose={() => { if (!isLocked) setOpen(false); }}
      />
    </>
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={ptBR}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <PaywallProvider>
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          
          <Route path="/onboarding">
            <ProtectedRoute component={Onboarding} />
          </Route>
          
          <Route path="/dashboard">
            <ProtectedRoute component={Dashboard} />
          </Route>
          
          <Route path="/rooms">
            <ProtectedRoute component={Rooms} />
          </Route>
          
          <Route path="/rooms/:id">
            <ProtectedRoute component={RoomDetail} />
          </Route>

          <Route path="/rooms/:id/study">
            <ProtectedRoute component={Study} />
          </Route>

          <Route path="/rooms/:id/practice">
            <ProtectedRoute component={Practice} />
          </Route>
          
          <Route path="/simulation">
            <ProtectedRoute component={Simulations} />
          </Route>

          <Route path="/simulation/:id">
            <ProtectedRoute component={ActiveSimulation} />
          </Route>

          <Route path="/redacao">
            <ProtectedRoute component={Redacao} />
          </Route>

          <Route path="/redacao/:id">
            <ProtectedRoute component={EssayDetail} />
          </Route>

          <Route path="/progresso">
            <ProtectedRoute component={Progresso} />
          </Route>

          <Route path="/mapa-aprovacao">
            <ProtectedRoute component={MapaAprovacao} />
          </Route>

          <Route path="/conquistas">
            <ProtectedRoute component={Conquistas} />
          </Route>

          <Route path="/ranking">
            <ProtectedRoute component={Ranking} />
          </Route>

          <Route path="/desafio">
            <ProtectedRoute component={Desafio} />
          </Route>
          
          <Route path="/admin-login" component={AdminLogin} />

          <Route path="/admin">
            <AdminRoute />
          </Route>

          <Route component={NotFound} />
        </Switch>
        </PaywallProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <TooltipProvider>
      <WouterRouter base={basePath}>
        <ClerkProviderWithRoutes />
      </WouterRouter>
      <Toaster />
    </TooltipProvider>
  );
}

export default App;