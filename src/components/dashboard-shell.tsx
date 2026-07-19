import { Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { LogOut, Menu, X, PawPrint } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Toaster } from "@/components/ui/sonner";
import { signOut } from "@/rpc/auth";
import { unreadCountQuery } from "@/lib/queries";
import { ROLES } from "@/lib/domain";
import { useT } from "@/lib/i18n/context";
import { LanguageSwitcher } from "@/components/language-switcher";
import type { SessionUser } from "@/rpc/auth";
import logoImg from "@/assets/logo.png";

export type NavItem = {
  to: string;
  /** i18n key resolved via useT() so the nav is trilingual. */
  labelKey: string;
  /** Renders the unread-notification count next to this item. */
  unreadBadge?: boolean;
  /** Only shown to super admins — filtered out for everyone else. */
  superAdminOnly?: boolean;
};

/** The unread count, as a small pill. Renders nothing at zero. */
function UnreadBadge() {
  const { data: unread } = useQuery(unreadCountQuery);
  if (!unread) return null;

  return (
    <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
      {unread > 99 ? "99+" : unread}
    </span>
  );
}

/**
 * The frame every signed-in page sits in. Carries the landing page's look —
 * cream background, pill buttons, soft-shadowed cards — so the app doesn't feel
 * like a different product once you log in.
 */
export function DashboardShell({
  user,
  nav,
  children,
}: {
  user: SessionUser;
  nav: NavItem[];
  children: ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  // Super-admin-only items (e.g. System health) are dropped for everyone else.
  // This is a UI convenience, not the security boundary — the health page has
  // its own beforeLoad guard and the RPCs re-check super-admin in the database.
  const visibleNav = nav.filter((item) => !item.superAdminOnly || user.isSuperAdmin);

  const handleSignOut = async () => {
    await signOut();
    // Drop the cached session, then let the router re-run its guards. Without
    // the reset, beforeLoad would read a stale "still logged in" from the cache.
    queryClient.clear();
    await router.invalidate();
    toast.success("Signed out. See you soon! 🐾");
    router.navigate({ to: "/" });
  };

  const roleMeta = ROLES[user.role];

  // Staff dashboards identify the person by role, not by their personal name, so
  // an admin/operator's real name is never shown in the header chrome.
  const isStaff = user.isAdmin || user.isOperator;

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-center" richColors />

      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex shrink-0 items-center gap-2">
              <img src={logoImg} alt="My Friend" width={40} height={40} className="h-10 w-10" />
              <span className="text-xl font-bold tracking-tight">My Friend</span>
            </Link>

            <nav className="hidden items-center gap-6 text-sm font-semibold text-muted-foreground md:flex">
              {visibleNav.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: item.to === "/app" || item.to === "/admin" }}
                  className="flex items-center transition hover:text-primary [&.active]:text-primary"
                >
                  {t(item.labelKey)}
                  {item.unreadBadge && <UnreadBadge />}
                </Link>
              ))}
            </nav>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <LanguageSwitcher />
            <Badge
              variant="outline"
              className="rounded-full border-border/70 bg-cream/60 px-3 py-1.5 text-sm font-semibold"
            >
              <roleMeta.icon className="mr-1.5 h-3.5 w-3.5" />
              {t(`roles.${user.role}`)}
            </Badge>
            {!isStaff && (
              <span className="max-w-[14rem] truncate text-sm text-muted-foreground">
                {user.fullName ?? user.email}
              </span>
            )}
            <Button
              onClick={handleSignOut}
              variant="outline"
              size="sm"
              className="rounded-full"
              aria-label={t("common.logOut")}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>

          <button
            className="p-2 md:hidden"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>

        {menuOpen && (
          <div className="flex flex-col gap-3 border-t border-border/60 bg-background px-5 py-4 md:hidden">
            {visibleNav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMenuOpen(false)}
                className="flex items-center py-1 text-base font-semibold [&.active]:text-primary"
              >
                {t(item.labelKey)}
                {item.unreadBadge && <UnreadBadge />}
              </Link>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-3">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                <PawPrint className="h-4 w-4" />
                {isStaff ? roleMeta.label : (user.fullName ?? user.email)}
              </span>
              <div className="flex items-center gap-2">
                <LanguageSwitcher />
                <Button
                  onClick={handleSignOut}
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                >
                  <LogOut className="mr-1.5 h-4 w-4" /> {t("common.logOut")}
                </Button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-5 py-10">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-lg text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Shown instead of an empty table, so a new account never sees a blank page. */
export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-cream/40 px-6 py-16 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
        <Icon className="h-8 w-8 text-primary" />
      </div>
      <h3 className="text-xl">{title}</h3>
      {hint && <p className="mx-auto mt-2 max-w-md text-muted-foreground">{hint}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
