import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, Show, useClerk, useUser } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { ptBR } from "@clerk/localizations";
import { Switch, Route, Redirect, useLocation, Router as WouterRouter } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useGetMe } from "@workspace/api-client-react";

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
import Onboarding from "./pages/Onboarding";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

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
  const { data: me, isLoading } = useGetMe();
  
  if (isLoading) {
    return <div className="flex h-[100dvh] items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin"></div></div>;
  }
  
  if (!me) {
    return <Redirect to="/" />;
  }
  
  if (!me.level && Component !== Onboarding) {
    return <Redirect to="/onboarding" />;
  }

  if (adminOnly && !me.isAdmin) {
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

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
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
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          
          <Route path="/onboarding">
            <Show when="signed-in">
              <ProtectedRoute component={Onboarding} />
            </Show>
          </Route>
          
          <Route path="/dashboard">
            <Show when="signed-in">
              <ProtectedRoute component={Dashboard} />
            </Show>
          </Route>
          
          <Route path="/rooms">
            <Show when="signed-in">
              <ProtectedRoute component={Rooms} />
            </Show>
          </Route>
          
          <Route path="/rooms/:id">
            <Show when="signed-in">
              <ProtectedRoute component={RoomDetail} />
            </Show>
          </Route>

          <Route path="/rooms/:id/study">
            <Show when="signed-in">
              <ProtectedRoute component={Study} />
            </Show>
          </Route>

          <Route path="/rooms/:id/practice">
            <Show when="signed-in">
              <ProtectedRoute component={Practice} />
            </Show>
          </Route>
          
          <Route path="/simulation">
            <Show when="signed-in">
              <ProtectedRoute component={Simulations} />
            </Show>
          </Route>

          <Route path="/simulation/:id">
            <Show when="signed-in">
              <ProtectedRoute component={ActiveSimulation} />
            </Show>
          </Route>

          <Route path="/redacao">
            <Show when="signed-in">
              <ProtectedRoute component={Redacao} />
            </Show>
          </Route>

          <Route path="/redacao/:id">
            <Show when="signed-in">
              <ProtectedRoute component={EssayDetail} />
            </Show>
          </Route>

          <Route path="/progresso">
            <Show when="signed-in">
              <ProtectedRoute component={Progresso} />
            </Show>
          </Route>

          <Route path="/conquistas">
            <Show when="signed-in">
              <ProtectedRoute component={Conquistas} />
            </Show>
          </Route>

          <Route path="/desafio">
            <Show when="signed-in">
              <ProtectedRoute component={Desafio} />
            </Show>
          </Route>
          
          <Route path="/admin">
            <Show when="signed-in">
              <ProtectedRoute component={Admin} adminOnly={true} />
            </Show>
          </Route>

          <Route component={NotFound} />
        </Switch>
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