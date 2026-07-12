import { useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Redirect, useLocation, Router as WouterRouter } from 'wouter';
import { Layout } from '@/components/layout';

import Home from '@/pages/home';
import Profile from '@/pages/profile';
import TryOn from '@/pages/try-on';
import Looks from '@/pages/looks';
import History from '@/pages/history';

const queryClient = new QueryClient();

// REQUIRED — copy verbatim. Resolves the key from window.location.hostname so the
// same build serves multiple Clerk custom domains. Do not inline the env var, leave
// publishableKey undefined, or replace publishableKeyFromHost with anything else.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim. Empty in dev (Clerk hits dev FAPI directly), auto-set
// in prod. Do NOT gate on import.meta.env.PROD / NODE_ENV — the empty dev value
// is intentional, and any branching breaks the prod proxy.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

// Clerk passes full paths to routerPush/routerReplace, but wouter's
// setLocation prepends the base — strip it to avoid doubling.
function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: 'hsl(24 20% 24%)',
    colorForeground: 'hsl(0 0% 10%)',
    colorMutedForeground: 'hsl(24 10% 45%)',
    colorDanger: 'hsl(0 60% 40%)',
    colorBackground: 'hsl(0 0% 100%)',
    colorInput: 'hsl(0 0% 100%)',
    colorInputForeground: 'hsl(0 0% 10%)',
    colorNeutral: 'hsl(40 20% 85%)',
    fontFamily: "'Outfit', sans-serif",
    borderRadius: '0px',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-white rounded-none w-[440px] max-w-full overflow-hidden border border-border/60 shadow-sm',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'font-serif text-2xl text-primary',
    headerSubtitle: 'text-muted-foreground font-light',
    socialButtonsBlockButtonText: 'text-foreground font-normal',
    formFieldLabel: 'text-xs uppercase tracking-wider text-muted-foreground',
    footerActionLink: 'text-primary hover:text-primary/80 underline underline-offset-2',
    footerActionText: 'text-muted-foreground',
    dividerText: 'text-muted-foreground uppercase text-xs tracking-wider',
    identityPreviewEditButton: 'text-primary',
    formFieldSuccessText: 'text-primary',
    alertText: 'text-destructive',
    logoBox: 'flex justify-center py-2',
    logoImage: 'h-12 w-12 rounded-md',
    socialButtonsBlockButton: 'rounded-none border-border/80 hover:bg-muted',
    formButtonPrimary: 'rounded-none bg-primary hover:bg-primary/90 h-11 text-sm font-normal tracking-wide normal-case',
    formFieldInput: 'rounded-none border-border/50 bg-white',
    footerAction: 'pb-6',
    dividerLine: 'bg-border',
    alert: 'rounded-none border-destructive/40 bg-destructive/5',
    otpCodeFieldInput: 'rounded-none border-border/50',
    formFieldRow: 'mb-4',
    main: 'px-8 pb-8',
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-12">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

export function LogoutButton({ className }: { className?: string }) {
  const { signOut } = useClerk();
  return (
    <button type="button" onClick={() => signOut({ redirectUrl: basePath || '/' })} className={className}>
      Sign out
    </button>
  );
}

// Helps the app stay up-to-date when the signed-in user changes by invalidating the QueryClient cache.
function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

// The base path is a public marketing landing page for signed-out visitors.
// Signed-in visitors are sent straight into the try-on flow.
function HomeRedirect() {
  return (
    <>
      <Show when="signed-in">
        <Redirect to="/try-on" />
      </Show>
      <Show when="signed-out">
        <Home />
      </Show>
    </>
  );
}

// Wraps the app's functional pages: signed-out visitors are routed to
// sign-in instead of seeing the page, since profile/try-on/looks/history
// all operate on private, per-account data.
function Protected({ component: Component }: { component: React.ComponentType }) {
  return (
    <>
      <Show when="signed-in">
        <Component />
      </Show>
      <Show when="signed-out">
        <Redirect to="/sign-in" />
      </Show>
    </>
  );
}

function AppRoutes() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/profile">{() => <Protected component={Profile} />}</Route>
        <Route path="/try-on">{() => <Protected component={TryOn} />}</Route>
        <Route path="/looks">{() => <Protected component={Looks} />}</Route>
        <Route path="/history">{() => <Protected component={History} />}</Route>
        <Route component={NotFound} />
      </Switch>
    </Layout>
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
      localization={{
        signIn: {
          start: {
            title: 'Welcome back',
            subtitle: 'Sign in to continue your try-on sessions',
          },
        },
        signUp: {
          start: {
            title: 'Create your account',
            subtitle: 'See garments on you before you buy',
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <AppRoutes />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
