import { createFileRoute, redirect, Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, LogIn, PawPrint } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster } from "@/components/ui/sonner";
import { signIn } from "@/rpc/auth";
import { isProviderRole } from "@/lib/domain";
import { homeFor, sessionQuery } from "@/lib/session";
import logoImg from "@/assets/logo.png";

export const Route = createFileRoute("/login")({
  // `redirect` is the page the guard bounced them off of, handed back so we can
  // return them there once they're in. It arrives from the URL, so it is
  // attacker-controlled: accept only paths inside this app. `navigate({ href })`
  // happily follows an absolute or protocol-relative URL, which would hand a
  // freshly authenticated user straight to someone else's origin.
  // The return type keeps `redirect` OPTIONAL. Typing it as `{ redirect: string
  // | undefined }` would still count the key as present, forcing every
  // `<Link to="/login">` elsewhere in the app to pass a `search` prop.
  validateSearch: (s: Record<string, unknown>): { redirect?: string } => {
    const raw = typeof s.redirect === "string" ? s.redirect : undefined;
    const internal = raw?.startsWith("/") && !raw.startsWith("//") ? raw : undefined;
    return internal ? { redirect: internal } : {};
  },
  beforeLoad: ({ context }) => {
    const user = context.user;
    if (!user) return;
    // Already signed in — send them straight to whichever home their role owns.
    if (user.isAdmin) throw redirect({ to: "/admin" });
    if (isProviderRole(user.role) && user.roleStatus === "approved") {
      throw redirect({ to: "/provider" });
    }
    throw redirect({ to: "/app" });
  },
  component: LoginPage,
});

function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const search = Route.useSearch();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please pop in your email and password so we know it's you.");
      return;
    }

    setError(null);
    setPending(true);

    try {
      const result = await signIn({ data: { email: trimmedEmail, password } });

      if (!result.ok) {
        setError(result.message);
        toast.error(result.message);
        setPending(false);
        return;
      }

      // The cached session says "signed out". Drop the whole cache and re-run the
      // router's guards, or the very next navigation is decided by stale data.
      queryClient.clear();
      await router.invalidate();

      toast.success("Welcome back! 🐾");

      // The invalidate above refilled the session cache, so this reads it rather
      // than re-hitting auth. Land them where they were headed, else on the home
      // their role owns — never back on the marketing page they just left.
      const signedIn = await queryClient.ensureQueryData(sessionQuery);

      // Stay pending through the navigation — the form is done, and re-enabling
      // the button would only invite a second submit while the page swaps.
      await router.navigate({ href: search.redirect ?? homeFor(signedIn) });
    } catch {
      const message = "We couldn't reach the kennel. Check your connection and try again.";
      setError(message);
      toast.error(message);
      setPending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-cream via-background to-secondary/15 px-5 py-12">
      <Toaster position="top-center" richColors />

      <Link
        to="/"
        className="absolute left-5 top-5 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" /> Back home
      </Link>

      <main className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link to="/" className="flex items-center gap-2" aria-label="My Friend home">
            <img src={logoImg} alt="" width={56} height={56} className="h-14 w-14" />
            <span className="text-3xl font-bold tracking-tight">My Friend</span>
          </Link>
          <h1 className="mt-6 text-3xl md:text-4xl">Welcome back</h1>
          <p className="mt-2 text-muted-foreground">Your pets have been waiting by the door. 🐾</p>
        </div>

        <Card className="rounded-3xl border-border/60 p-6 shadow-[var(--shadow-soft)] md:p-8">
          <form onSubmit={handleSubmit} className="grid gap-5" noValidate>
            {error && (
              <Alert
                variant="destructive"
                className="rounded-2xl border-destructive/30 bg-destructive/5"
              >
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div>
              <Label htmlFor="email" className="mb-2 block text-base">
                Email
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={pending}
                aria-invalid={error ? true : undefined}
                className="h-12 rounded-xl"
              />
            </div>

            <div>
              <Label htmlFor="password" className="mb-2 block text-base">
                Password
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                disabled={pending}
                aria-invalid={error ? true : undefined}
                className="h-12 rounded-xl"
              />
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={pending}
              className="h-12 rounded-full bg-primary text-base hover:bg-primary/90"
            >
              {pending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Signing you in…
                </>
              ) : (
                <>
                  <LogIn className="mr-2 h-4 w-4" aria-hidden="true" />
                  Log in
                </>
              )}
            </Button>
          </form>
        </Card>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-sm text-muted-foreground">
          <PawPrint className="h-4 w-4 text-primary" />
          New here?{" "}
          <Link to="/signup" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}
