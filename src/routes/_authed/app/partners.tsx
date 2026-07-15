import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Globe, Heart, MapPin, Phone, Search, Star } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { partnersQuery } from "@/lib/queries";
import { CUSTOMER_NAV } from "@/lib/nav";
import { PARTNERS, PARTNER_LIST, type PartnerKind } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { PartnerRow } from "@/rpc/partners";

export const Route = createFileRoute("/_authed/app/partners")({
  component: PartnersPage,
});

/**
 * Partners are typed in by admins, so a website can arrive as "petpantry.com".
 * Without a scheme the browser resolves that against /app/partners and the link
 * quietly goes nowhere useful.
 */
function externalHref(website: string): string {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

/** The bare domain reads better in a card than the full URL with its scheme and trailing slash. */
function prettyWebsite(website: string): string {
  return website.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

function PartnersPage() {
  const { user } = Route.useRouteContext();
  const { data: partners, isPending, error } = useQuery(partnersQuery);

  const [search, setSearch] = useState("");
  const [kinds, setKinds] = useState<PartnerKind[]>([]);

  // Only offer a pill for a kind that someone in the directory actually is —
  // a "Trainer" filter that always returns nothing is worse than no filter.
  const availableKinds = useMemo(() => {
    const present = new Set((partners ?? []).map((p) => p.kind));
    return PARTNER_LIST.filter((kind) => present.has(kind));
  }, [partners]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (partners ?? []).filter((partner) => {
      // No pills selected means "show me everyone", not "show me nobody".
      if (kinds.length > 0 && !kinds.includes(partner.kind)) return false;
      if (!needle) return true;
      return [partner.name, partner.city, partner.description]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(needle));
    });
  }, [partners, search, kinds]);

  const toggleKind = (kind: PartnerKind) =>
    setKinds((current) =>
      current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind],
    );

  const clearFilters = () => {
    setSearch("");
    setKinds([]);
  };

  const total = partners?.length ?? 0;
  const isFiltering = search.trim() !== "" || kinds.length > 0;

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      <PageHeader
        title="Trusted partners"
        subtitle="Hand-picked local vets, salons, trainers and stores — give them a call and say My Friend sent you. 🐾"
      />

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't fetch the directory</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {isPending && !error && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="rounded-3xl border-border/60 p-6">
              <div className="flex items-start gap-4">
                <Skeleton className="h-14 w-14 shrink-0 rounded-2xl" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
              <div className="mt-5 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {!isPending && !error && total > 0 && (
        <>
          <div className="mb-6 space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, city or what they do…"
                aria-label="Search partners"
                className="h-12 rounded-xl pl-11"
              />
            </div>

            {availableKinds.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {availableKinds.map((kind) => {
                  const meta = PARTNERS[kind];
                  const active = kinds.includes(kind);
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => toggleKind(kind)}
                      aria-pressed={active}
                      className={cn(
                        badgeVariants({ variant: "outline" }),
                        "cursor-pointer gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition",
                        active
                          ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                          : "border-border/70 bg-cream/60 hover:border-primary/40 hover:text-primary",
                      )}
                    >
                      <meta.icon className="h-3.5 w-3.5" />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-sm text-muted-foreground">
              {filtered.length === 1 ? "1 partner" : `${filtered.length} partners`}
              {isFiltering && total !== filtered.length ? ` of ${total}` : ""}
            </p>
          </div>

          {filtered.length > 0 ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((partner) => (
                <li key={partner.id}>
                  <PartnerCard partner={partner} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Heart}
              title="No partners match that"
              hint="Try a different name or city — or drop the filters and browse the whole pack."
              action={
                <Button variant="outline" className="rounded-full" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          )}
        </>
      )}

      {!isPending && !error && total === 0 && (
        <EmptyState
          icon={Heart}
          title="The directory is still filling up"
          hint="We're busy sniffing out the best vets, salons, trainers and stores near you. Check back soon! 🐾"
        />
      )}
    </DashboardShell>
  );
}

function PartnerCard({ partner }: { partner: PartnerRow }) {
  const meta = PARTNERS[partner.kind];
  const Icon = meta.icon;

  // Address and city are one thought — "12 Oak St, Springfield" — so they share a row.
  const location = [partner.address, partner.city].filter(Boolean).join(", ");
  const website = partner.website?.trim() ?? "";
  const phone = partner.phone?.trim() ?? "";
  const hasContact = phone !== "" || location !== "" || website !== "";

  return (
    <Card className="flex h-full flex-col rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]">
      <div className="flex items-start gap-4">
        <div
          className={cn(
            "flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl",
            meta.tile,
          )}
        >
          <Icon className="h-7 w-7" />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg">{partner.name}</h3>
          <p className="text-sm text-muted-foreground">{meta.label}</p>
          {partner.rating != null && (
            <div className="mt-1 flex items-center gap-1 text-sm">
              <Star className="h-4 w-4 fill-primary text-primary" />
              <span className="font-semibold">{partner.rating}</span>
              <span className="text-muted-foreground">· Nearby</span>
            </div>
          )}
        </div>
      </div>

      {partner.description && (
        <p className="mt-4 line-clamp-2 text-sm text-muted-foreground">{partner.description}</p>
      )}

      {hasContact && (
        <ul className="mt-4 space-y-2 border-t border-border/60 pt-4 text-sm">
          {phone !== "" && (
            <li>
              <a
                href={`tel:${phone}`}
                className="flex items-center gap-2 text-muted-foreground transition hover:text-primary"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span className="truncate">{phone}</span>
              </a>
            </li>
          )}

          {location !== "" && (
            <li className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" />
              <span className="truncate">{location}</span>
            </li>
          )}

          {website !== "" && (
            <li>
              <a
                href={externalHref(website)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-muted-foreground transition hover:text-primary"
              >
                <Globe className="h-4 w-4 shrink-0" />
                <span className="truncate">{prettyWebsite(website)}</span>
              </a>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}
