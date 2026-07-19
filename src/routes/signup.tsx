import { createFileRoute, redirect, Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Briefcase, Check, Loader2, Mail, PawPrint, ShieldCheck } from "lucide-react";

import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LanguageSwitcher } from "@/components/language-switcher";
import { signUp } from "@/rpc/auth";
import { PARTNER_ROLES, ROLES, type ProviderRole } from "@/lib/domain";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import logoImg from "@/assets/logo.png";

export const Route = createFileRoute("/signup")({
  beforeLoad: ({ context }) => {
    // Already signed in? A signup form would only get them a confusing error.
    if (context.user) throw redirect({ to: "/app" });
  },
  component: SignUpPage,
});

type AccountType = "customer" | "partner";

const ACCOUNT_TYPES: {
  value: AccountType;
  icon: typeof PawPrint;
  titleKey: string;
  descKey: string;
}[] = [
  {
    value: "customer",
    icon: PawPrint,
    titleKey: "auth.asPetParent",
    descKey: "auth.asPetParentDesc",
  },
  { value: "partner", icon: Briefcase, titleKey: "auth.asPartner", descKey: "auth.asPartnerDesc" },
];

type SignupInput = {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  city?: string;
  accountType: AccountType;
  roles?: ProviderRole[];
};

function SignUpPage() {
  const { t } = useT();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("customer");
  const [selectedRoles, setSelectedRoles] = useState<ProviderRole[]>([]);

  // Set only when Supabase asks for an email confirmation — it swaps the form
  // for the "check your inbox" panel, because there is no session to navigate with.
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  const signUpMutation = useMutation({
    mutationFn: (input: SignupInput) => signUp({ data: input }),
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
      toast.success(`${t("auth.joinTitle")} — ${firstName}! 🐾`);
      if (result.awaitingApproval) {
        toast.info(t("auth.partnerReviewNote"));
      }
      router.navigate({ to: "/app" });
    },
    onError: () => {
      toast.error("We couldn't create your account just now. Please try again.");
    },
  });

  const toggleRole = (role: ProviderRole) => {
    setSelectedRoles((current) =>
      current.includes(role) ? current.filter((r) => r !== role) : [...current, role],
    );
  };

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
    if (accountType === "partner" && selectedRoles.length === 0) {
      toast.error("Pick at least one partner role so we know what you offer.");
      return;
    }

    signUpMutation.mutate({
      fullName: trimmedName,
      email: email.trim(),
      password,
      phone: phone.trim() || undefined,
      city: city.trim() || undefined,
      accountType,
      roles: accountType === "partner" ? selectedRoles : undefined,
    });
  };

  const isPartner = accountType === "partner";

  return (
    <div className="relative min-h-screen">
      <Toaster position="top-center" richColors />
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-cream via-background to-secondary/15" />

      <LanguageSwitcher className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6" />

      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center px-5 py-12">
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" /> {t("common.back")}
        </Link>

        <div className="mb-8 text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <img src={logoImg} alt="" width={48} height={48} className="h-12 w-12" />
            <span className="text-2xl font-bold tracking-tight">My Friend</span>
          </Link>
          <h1 className="mt-6 text-3xl md:text-4xl">{t("auth.joinTitle")}</h1>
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
              <h2 className="text-2xl md:text-3xl">{t("auth.checkInbox")} 📬</h2>
              <p className="mx-auto mt-3 max-w-md text-muted-foreground">
                {t("auth.checkInboxDesc")}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                We sent the link to{" "}
                <strong className="font-semibold text-foreground">{confirmationSentTo}</strong>.
                Nothing there yet? Give it a minute, then peek in your spam folder.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-7 h-12 rounded-full bg-primary px-8 hover:bg-primary/90"
              >
                <Link to="/login">{t("common.logIn")}</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="fullName" className="mb-2 block text-base">
                    {t("auth.fullName")}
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
                    {t("auth.email")}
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
                  {t("auth.password")}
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
                  {t("auth.passwordHint")}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="phone" className="mb-2 block text-base">
                    {t("auth.phone")}{" "}
                    <span className="text-muted-foreground">({t("common.optional")})</span>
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
                    {t("auth.city")}{" "}
                    <span className="text-muted-foreground">({t("common.optional")})</span>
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
                <legend className="mb-3 text-base font-semibold">{t("auth.joinAs")}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {ACCOUNT_TYPES.map((option) => {
                    const selected = accountType === option.value;
                    return (
                      <label
                        key={option.value}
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
                          name="accountType"
                          value={option.value}
                          checked={selected}
                          onChange={() => setAccountType(option.value)}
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
                          <option.icon className="h-6 w-6" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{t(option.titleKey)}</span>
                          <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                            {t(option.descKey)}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {isPartner && (
                <div className="grid gap-3">
                  <div>
                    <p className="text-base font-semibold">{t("auth.pickRoles")}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {PARTNER_ROLES.map((role) => {
                      const meta = ROLES[role];
                      const selected = selectedRoles.includes(role);
                      return (
                        <label
                          key={role}
                          className={cn(
                            "relative flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 transition",
                            "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                            selected
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-primary/50",
                          )}
                        >
                          <input
                            type="checkbox"
                            name="roles"
                            value={role}
                            checked={selected}
                            onChange={() => toggleRole(role)}
                            className="sr-only"
                          />
                          <span
                            className={cn(
                              "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition",
                              selected
                                ? "bg-primary/15 text-primary"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <meta.icon className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 pr-6">
                            <span className="block font-semibold">{t("roles." + role)}</span>
                            <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                              {meta.blurb}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border-2 transition",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-transparent text-transparent",
                            )}
                            aria-hidden="true"
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-accent/40 bg-accent/15 p-4">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent-foreground" />
                    <p className="text-sm leading-relaxed text-accent-foreground">
                      {t("auth.partnerReviewNote")}
                    </p>
                  </div>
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
                    <Loader2 className="h-5 w-5 animate-spin" /> {t("common.saving")}
                  </>
                ) : (
                  <>
                    <PawPrint className="h-5 w-5" /> {t("auth.createAccount")}
                  </>
                )}
              </Button>
            </form>
          )}
        </Card>

        <p className="mt-8 text-center text-muted-foreground">
          <Link to="/login" className="font-semibold text-primary hover:underline">
            {t("auth.haveAccount")}
          </Link>
        </p>
      </div>
    </div>
  );
}
