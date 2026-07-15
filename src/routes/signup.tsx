import { createFileRoute, redirect, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Mail, PawPrint, ShieldCheck } from "lucide-react";

import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUp } from "@/rpc/auth";
import { ROLES, SIGNUP_ROLES, isProviderRole, type AppRole } from "@/lib/domain";
import { cn } from "@/lib/utils";
import logoImg from "@/assets/logo.png";

export const Route = createFileRoute("/signup")({
  beforeLoad: ({ context }) => {
    // Already signed in? A signup form would only get them a confusing error.
    if (context.user) throw redirect({ to: "/app" });
  },
  component: SignUpPage,
});

/** The privileged roles are granted out of band, never chosen here — SIGNUP_ROLES already excludes them. */
type SignupRole = Exclude<AppRole, "admin" | "super_admin">;
const ROLE_OPTIONS = SIGNUP_ROLES as SignupRole[];

function SignUpPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [role, setRole] = useState<SignupRole>("customer");

  // Set only when Supabase asks for an email confirmation — it swaps the form
  // for the "check your inbox" panel, because there is no session to navigate with.
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  const signUpMutation = useMutation({
    mutationFn: (input: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      city?: string;
      role: SignupRole;
    }) => signUp({ data: input }),
    onSuccess: async (result, input) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }

      if (result.needsEmailConfirmation) {
        setConfirmationSentTo(input.email);
        return;
      }

      // Drop the cached "logged out" session, then let the router re-run its
      // guards against the fresh one.
      queryClient.clear();
      await router.invalidate();

      const firstName = input.fullName.split(" ")[0];
      toast.success(`Welcome to My Friend, ${firstName}! 🐾`);
      if (result.awaitingApproval) {
        toast.info("Your application is with our team — we'll have an answer for you shortly.");
      }
      router.navigate({ to: "/app" });
    },
    onError: () => {
      toast.error("We couldn't create your account just now. Please try again.");
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      toast.error("Please tell us your name so we know who to greet.");
      return;
    }
    if (password.length < 8) {
      toast.error(
        "Passwords need at least 8 characters — something a clever puppy couldn't guess.",
      );
      return;
    }

    signUpMutation.mutate({
      fullName: trimmedName,
      email: email.trim(),
      password,
      phone: phone.trim() || undefined,
      city: city.trim() || undefined,
      role,
    });
  };

  const providerSelected = isProviderRole(role);

  return (
    <div className="relative min-h-screen">
      <Toaster position="top-center" richColors />
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-cream via-background to-secondary/15" />

      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-5 py-12">
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> Back home
        </Link>

        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <img src={logoImg} alt="" width={48} height={48} className="h-12 w-12" />
            <span className="text-2xl font-bold tracking-tight">My Friend</span>
          </Link>
          <h1 className="mt-6 text-3xl md:text-4xl">Join My Friend</h1>
          <p className="mt-3 text-lg text-muted-foreground">
            One account for taxis, grooming and sitters — for pet parents and the pros who care for
            them.
          </p>
        </div>

        <Card className="rounded-3xl border-border/60 p-6 shadow-[var(--shadow-soft)] md:p-10">
          {confirmationSentTo ? (
            <div className="py-6 text-center">
              <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-accent/25">
                <Mail className="h-10 w-10 text-accent-foreground" />
              </div>
              <h2 className="text-2xl md:text-3xl">Check your inbox! 📬</h2>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">
                We sent a confirmation link to{" "}
                <strong className="font-semibold text-foreground">{confirmationSentTo}</strong>. Tap
                it and your account is ready — we'll be waiting with the treats.
              </p>
              <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
                Nothing there yet? Give it a minute, then peek in your spam folder.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-7 h-12 rounded-full bg-primary px-8 hover:bg-primary/90"
              >
                <Link to="/login">Go to log in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="fullName" className="mb-2 block text-base">
                    Full name
                  </Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Sarah Chen"
                    autoComplete="name"
                    required
                    className="h-12 rounded-xl"
                  />
                </div>
                <div>
                  <Label htmlFor="email" className="mb-2 block text-base">
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sarah@example.com"
                    autoComplete="email"
                    required
                    className="h-12 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="password" className="mb-2 block text-base">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  aria-describedby="password-hint"
                  className="h-12 rounded-xl"
                />
                <p id="password-hint" className="mt-2 text-sm text-muted-foreground">
                  At least 8 characters. Make it something a clever puppy couldn't guess.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="phone" className="mb-2 block text-base">
                    Phone <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 555 123 4567"
                    autoComplete="tel"
                    className="h-12 rounded-xl"
                  />
                </div>
                <div>
                  <Label htmlFor="city" className="mb-2 block text-base">
                    City <span className="text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Portland"
                    autoComplete="address-level2"
                    className="h-12 rounded-xl"
                  />
                </div>
              </div>

              {/* Native radios keep arrow-key navigation and screen-reader semantics;
                  the cards are just the visible skin over them. */}
              <fieldset>
                <legend className="mb-1 text-base font-semibold">I'm joining as…</legend>
                <p className="mb-3 text-sm text-muted-foreground">
                  Pick the one that fits. You can always talk to us if it changes.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {ROLE_OPTIONS.map((option) => {
                    const meta = ROLES[option];
                    const selected = role === option;
                    return (
                      <label
                        key={option}
                        className={cn(
                          "flex cursor-pointer items-start gap-4 rounded-2xl border-2 p-4 transition",
                          "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border hover:border-primary/50",
                        )}
                      >
                        <input
                          type="radio"
                          name="role"
                          value={option}
                          checked={selected}
                          onChange={() => setRole(option)}
                          className="sr-only"
                        />
                        <span
                          className={cn(
                            "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition",
                            selected
                              ? "bg-primary/15 text-primary"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          <meta.icon className="h-6 w-6" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{meta.label}</span>
                          <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                            {meta.blurb}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {providerSelected && (
                <div className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent/15 p-4">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent-foreground" />
                  <p className="text-sm leading-relaxed text-accent-foreground">
                    <span className="font-semibold">One friendly step first. </span>
                    Every {ROLES[role].label.toLowerCase()} gets a quick look from our team before
                    pets are handed over — it's how families know they're in good hands. Sign in
                    whenever you like; the job board opens up the moment you're approved. 🐾
                  </p>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={signUpMutation.isPending}
                className="h-14 rounded-full bg-primary text-base hover:bg-primary/90"
              >
                {signUpMutation.isPending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" /> Setting up your account…
                  </>
                ) : (
                  <>
                    <PawPrint className="h-5 w-5" /> Create my account
                  </>
                )}
              </Button>
            </form>
          )}
        </Card>

        <p className="mt-8 text-center text-muted-foreground">
          Already one of us?{" "}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
