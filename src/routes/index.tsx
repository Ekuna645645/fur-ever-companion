import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Car,
  Scissors,
  Home,
  Bell,
  Heart,
  Star,
  PawPrint,
  Menu,
  X,
  CalendarCheck,
  ShieldCheck,
  ArrowRight,
  LogIn,
  MapPin,
  Phone,
} from "lucide-react";

import { PARTNERS } from "@/lib/domain";
import { partnersQuery } from "@/lib/queries";
import { homeFor } from "@/lib/session";
import heroImg from "@/assets/hero-pets.jpg";
import logoImg from "@/assets/logo.png";

export const Route = createFileRoute("/")({
  component: Index,
});

const services = [
  {
    icon: Car,
    title: "Pet Taxi",
    desc: "Safe, comfy rides with professional pet-friendly drivers.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: Scissors,
    title: "Grooming",
    desc: "Bathing, trims & nail care at trusted salons.",
    color: "bg-secondary/10 text-secondary",
  },
  {
    icon: Home,
    title: "Pet Sitter",
    desc: "Reliable, background-checked sitters in your home.",
    color: "bg-accent/20 text-foreground",
  },
  {
    icon: Bell,
    title: "Live Updates",
    desc: "Watch your booking go from requested to on its way.",
    color: "bg-primary/10 text-primary",
  },
  {
    icon: Heart,
    title: "Trusted Partners",
    desc: "Vetted vets, trainers and stores near you.",
    color: "bg-secondary/10 text-secondary",
  },
];

const steps = [
  {
    icon: PawPrint,
    title: "Tell us about your pet",
    desc: "Add your crew once — name, breed, the quirks that matter.",
  },
  {
    icon: CalendarCheck,
    title: "Book in under a minute",
    desc: "Pick a service, a time and a place. That's the whole form.",
  },
  {
    icon: ShieldCheck,
    title: "A vetted pro accepts",
    desc: "Approved drivers, groomers and sitters claim your job — you see exactly who.",
  },
];

const testimonials = [
  {
    name: "Sarah & Luna",
    text: "Booking grooming used to be a nightmare. Now it takes 30 seconds!",
    emoji: "🐕",
  },
  {
    name: "Marco & Whiskers",
    text: "The pet taxi driver was so kind. Whiskers actually purred the whole ride.",
    emoji: "🐈",
  },
  {
    name: "Priya & Biscuit",
    text: "I can see the moment a sitter accepts. No more wondering.",
    emoji: "🐾",
  },
];

function Index() {
  const { user } = Route.useRouteContext();
  const [menuOpen, setMenuOpen] = useState(false);

  // The partner directory is admin-managed, and readable by logged-out visitors:
  // the "partners: anyone reads active" policy grants anon SELECT on active rows.
  const { data: partners = [], isPending } = useQuery(partnersQuery);

  // Signed-in visitors get sent to their own desk; everyone else to signup.
  const ctaTo = user ? homeFor(user) : "/signup";
  const ctaLabel = user ? "Go to my dashboard" : "Get Started — it's free";

  const nav = [
    { href: "#services", label: "Services" },
    { href: "#how", label: "How it works" },
    { href: "#partners", label: "Partners" },
  ];

  return (
    <div className="min-h-screen">
      {/* NAV */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3">
          <a href="#home" className="flex shrink-0 items-center gap-2">
            <img src={logoImg} alt="My Friend logo" width={44} height={44} className="h-11 w-11" />
            <span className="text-2xl font-bold tracking-tight">My Friend</span>
          </a>

          <nav className="hidden items-center gap-7 text-sm font-semibold text-muted-foreground md:flex">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="transition hover:text-primary">
                {n.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Badge className="rounded-full bg-accent px-3 py-1.5 text-sm text-accent-foreground">
                <PawPrint className="mr-1 h-3.5 w-3.5" /> Hi, {user.fullName ?? "friend"}!
              </Badge>
            ) : (
              <Button asChild variant="outline" className="rounded-full">
                <Link to="/login">
                  <LogIn className="mr-1 h-4 w-4" /> Log in
                </Link>
              </Button>
            )}
            <Button
              asChild
              className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Link to={ctaTo}>{user ? "My dashboard" : "Get Started"}</Link>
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
            {nav.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                className="py-1 text-base font-semibold"
              >
                {n.label}
              </a>
            ))}
            {!user && (
              <Button asChild variant="outline" className="mt-2 rounded-full">
                <Link to="/login" onClick={() => setMenuOpen(false)}>
                  Log in
                </Link>
              </Button>
            )}
            <Button asChild className="rounded-full">
              <Link to={ctaTo} onClick={() => setMenuOpen(false)}>
                {user ? "My dashboard" : "Get Started"}
              </Link>
            </Button>
          </div>
        )}
      </header>

      {/* HERO */}
      <section id="home" className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-cream via-background to-secondary/15" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <Badge className="mb-5 rounded-full border-0 bg-accent/30 px-3 py-1.5 text-foreground">
              <PawPrint className="mr-1.5 h-3.5 w-3.5" /> All-in-one pet care
            </Badge>
            <h1 className="text-4xl leading-[1.05] font-bold md:text-6xl">
              Your Pet's <span className="text-primary">Best Friend</span> —{" "}
              <br className="hidden md:block" />
              All Services in One Place
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground md:text-xl">
              Transportation, grooming and sitting — booked in a minute, picked up by a vetted pro,
              tracked from request to done.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-14 rounded-full bg-primary px-8 text-base shadow-[var(--shadow-soft)] hover:bg-primary/90"
              >
                <Link to={ctaTo}>
                  {ctaLabel} <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-14 rounded-full border-2 px-8 text-base"
              >
                <a href="#services">Explore Services</a>
              </Button>
            </div>
            <div className="mt-8 flex items-center gap-5 text-sm text-muted-foreground">
              <div className="flex -space-x-2">
                {["🐶", "🐱", "🐰", "🐦"].map((e, i) => (
                  <div
                    key={i}
                    className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-background bg-card text-lg shadow-sm"
                  >
                    {e}
                  </div>
                ))}
              </div>
              <span>
                <strong className="text-foreground">12,000+</strong> happy pet parents
              </span>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 rotate-2 rounded-[2.5rem] bg-primary/10" />
            <div className="absolute -inset-4 -rotate-2 rounded-[2.5rem] bg-secondary/10" />
            <img
              src={heroImg}
              alt="Happy dog and cat together"
              width={1536}
              height={1024}
              className="relative h-auto w-full rounded-[2rem] shadow-[var(--shadow-pop)]"
            />
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="section-pad">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="text-3xl md:text-5xl">Everything your pet needs</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Real services, real people, one app. Tap and go.
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Card
                key={s.title}
                className="rounded-3xl border-border/60 p-7 transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-soft)]"
              >
                <div
                  className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl ${s.color}`}
                >
                  <s.icon className="h-7 w-7" />
                </div>
                <h3 className="mb-2 text-xl">{s.title}</h3>
                <p className="text-muted-foreground">{s.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="section-pad bg-cream/60">
        <div className="mx-auto max-w-5xl px-5">
          <div className="mb-12 text-center">
            <h2 className="text-3xl md:text-5xl">How it works</h2>
            <p className="mt-3 text-lg text-muted-foreground">
              Three steps. No phone tag, no waiting to hear back.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((s, i) => (
              <Card key={s.title} className="relative rounded-3xl border-border/60 p-7">
                <span className="absolute top-6 right-7 font-display text-5xl font-bold text-primary/15">
                  {i + 1}
                </span>
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <s.icon className="h-7 w-7" />
                </div>
                <h3 className="mb-2 text-xl">{s.title}</h3>
                <p className="text-muted-foreground">{s.desc}</p>
              </Card>
            ))}
          </div>

          <Card className="mt-10 rounded-3xl border-border/60 p-8 text-center shadow-[var(--shadow-soft)] md:p-10">
            <h3 className="text-2xl md:text-3xl">Ready when you are</h3>
            <p className="mx-auto mt-3 max-w-lg text-muted-foreground">
              {user
                ? "Your dashboard is a click away — book a service or check on today's bookings."
                : "Create a free account and book your first service in about a minute."}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button
                asChild
                size="lg"
                className="h-14 rounded-full bg-primary px-8 text-base hover:bg-primary/90"
              >
                <Link to={user ? "/app/book" : "/signup"}>
                  {user ? "Book a service" : "Create my account"}
                </Link>
              </Button>
              {!user && (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-14 rounded-full border-2 px-8 text-base"
                >
                  <Link to="/login">I already have an account</Link>
                </Button>
              )}
            </div>
          </Card>
        </div>
      </section>

      {/* WORK WITH US */}
      <section className="section-pad">
        <div className="mx-auto max-w-5xl px-5">
          <div className="mb-10 text-center">
            <h2 className="text-3xl md:text-5xl">Work with My Friend</h2>
            <p className="mt-3 text-lg text-muted-foreground">
              Drive, groom or sit — get jobs from pet parents near you.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { icon: Car, label: "Pet taxi driver", desc: "Take pets to vets, salons and home." },
              {
                icon: Scissors,
                label: "Pet groomer",
                desc: "Fill your calendar with local bookings.",
              },
              { icon: Home, label: "Pet sitter", desc: "Care for pets while their humans travel." },
            ].map((r) => (
              <Card
                key={r.label}
                className="rounded-3xl border-border/60 p-7 text-center transition hover:shadow-[var(--shadow-soft)]"
              >
                <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary/10 text-secondary">
                  <r.icon className="h-7 w-7" />
                </div>
                <h3 className="mb-2 text-xl">{r.label}</h3>
                <p className="text-muted-foreground">{r.desc}</p>
              </Card>
            ))}
          </div>
          <p className="mt-8 text-center text-muted-foreground">
            Pick your role when you sign up. Our team reviews every application before you can take
            jobs — that's how pet parents know they're in safe hands.
          </p>
          <div className="mt-6 text-center">
            <Button asChild size="lg" variant="outline" className="h-14 rounded-full border-2 px-8">
              <Link to="/signup">Apply to join</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* PARTNERS */}
      <section id="partners" className="section-pad bg-cream/60">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="text-3xl md:text-5xl">Trusted Partner Network</h2>
            <p className="mt-3 text-lg text-muted-foreground">
              Hand-picked vets, salons, trainers and stores near you.
            </p>
          </div>
          {isPending ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-3xl" />
              ))}
            </div>
          ) : partners.length === 0 ? (
            <p className="text-center text-muted-foreground">
              Our partner directory is being refreshed — check back shortly.
            </p>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {partners.map((p) => {
                const meta = PARTNERS[p.kind];
                return (
                  <Card
                    key={p.id}
                    className="rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]"
                  >
                    <div className="flex items-start gap-4">
                      <div
                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${meta.tile}`}
                      >
                        <meta.icon className="h-7 w-7" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-lg">{p.name}</h3>
                        <p className="text-sm text-muted-foreground">{meta.label}</p>
                        {p.rating != null && (
                          <div className="mt-1 flex items-center gap-1 text-sm">
                            <Star className="h-4 w-4 fill-primary text-primary" />
                            <span className="font-semibold">{p.rating}</span>
                            {p.city && <span className="text-muted-foreground">· {p.city}</span>}
                          </div>
                        )}
                        {p.description && (
                          <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                            {p.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="section-pad bg-gradient-to-br from-secondary/10 via-cream to-primary/10">
        <div className="mx-auto max-w-7xl px-5">
          <div className="mb-12 text-center">
            <h2 className="text-3xl md:text-5xl">Loved by pet parents</h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <Card key={t.name} className="rounded-3xl border-border/60 p-7">
                <div className="mb-3 flex gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-primary text-primary" />
                  ))}
                </div>
                <p className="mb-5 text-lg leading-relaxed">"{t.text}"</p>
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-cream text-2xl">
                    {t.emoji}
                  </div>
                  <span className="font-semibold">{t.name}</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="section-pad">
        <div className="mx-auto max-w-4xl px-5">
          <Card className="rounded-[2.5rem] border-0 bg-primary p-10 text-center text-primary-foreground shadow-[var(--shadow-pop)] md:p-16">
            <PawPrint className="mx-auto mb-5 h-12 w-12 opacity-90" />
            <h2 className="mb-4 text-3xl md:text-5xl">Ready to spoil your pet?</h2>
            <p className="mx-auto mb-8 max-w-xl text-lg opacity-90">
              Join thousands of happy families using My Friend every day.
            </p>
            <Button
              asChild
              size="lg"
              className="h-14 rounded-full bg-background px-10 text-base text-foreground hover:bg-background/90"
            >
              <Link to={ctaTo}>{ctaLabel}</Link>
            </Button>
          </Card>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border/60 bg-cream/40">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 md:grid-cols-3">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <img src={logoImg} alt="" width={36} height={36} className="h-9 w-9" />
              <span className="text-xl font-bold">My Friend</span>
            </div>
            <p className="text-sm text-muted-foreground">
              All the care your pet deserves, in one friendly place.
            </p>
          </div>
          <div>
            <h4 className="mb-3 font-bold">Contact</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <Phone className="h-4 w-4" /> 1-800-MY-FRIEND
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4" /> Available in your city
              </li>
            </ul>
          </div>
          <div>
            <h4 className="mb-3 font-bold">Quick links</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {nav.map((n) => (
                <li key={n.href}>
                  <a href={n.href} className="hover:text-primary">
                    {n.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to={user ? "/app" : "/login"} className="hover:text-primary">
                  {user ? "My dashboard" : "Log in"}
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="flex items-center justify-center gap-1.5 border-t border-border/60 py-5 text-center text-sm text-muted-foreground">
          Made with <Heart className="h-4 w-4 fill-primary text-primary" /> for pets everywhere
        </div>
      </footer>
    </div>
  );
}
