import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Car, Scissors, Home, Bell, Heart, Star, PawPrint, Menu, X,
  Stethoscope, Store, GraduationCap, CheckCircle2, Calendar as CalendarIcon, Plus, LogIn, MapPin, Phone,
} from "lucide-react";
import heroImg from "@/assets/hero-pets.jpg";
import logoImg from "@/assets/logo.png";

export const Route = createFileRoute("/")({
  component: Index,
});

type Pet = { id: string; name: string; type: string; breed: string; age: string; photo?: string };
type Booking = { ref: string; service: string; date: string; time: string; petName: string };

const services = [
  { icon: Car, title: "Pet Taxi", desc: "Safe, comfy rides with professional pet-friendly drivers.", color: "bg-primary/10 text-primary" },
  { icon: Scissors, title: "Salon Booking", desc: "Grooming, bathing & nail trims at trusted salons.", color: "bg-secondary/10 text-secondary" },
  { icon: Home, title: "Pet Sitter", desc: "Reliable, background-checked sitters in your home.", color: "bg-accent/20 text-foreground" },
  { icon: Bell, title: "Notifications", desc: "Smart reminders for vaccines, meals & walks.", color: "bg-primary/10 text-primary" },
  { icon: Heart, title: "Trusted Partners", desc: "Vetted vets, trainers and stores near you.", color: "bg-secondary/10 text-secondary" },
];

const partners = [
  { name: "Happy Tails Vet Clinic", type: "Veterinarian", rating: 4.9, icon: Stethoscope },
  { name: "Pawsome Grooming Co.", type: "Salon", rating: 4.8, icon: Scissors },
  { name: "Good Dog Academy", type: "Trainer", rating: 4.9, icon: GraduationCap },
  { name: "The Pet Pantry", type: "Store", rating: 4.7, icon: Store },
  { name: "Whisker Wellness", type: "Veterinarian", rating: 4.8, icon: Stethoscope },
  { name: "Bark & Bath", type: "Salon", rating: 4.6, icon: Scissors },
];

const testimonials = [
  { name: "Sarah & Luna", text: "Booking grooming used to be a nightmare. Now it takes 30 seconds!", emoji: "🐕" },
  { name: "Marco & Whiskers", text: "The pet taxi driver was so kind. Whiskers actually purred the whole ride.", emoji: "🐈" },
  { name: "Priya & Biscuit", text: "I never forget a vaccine anymore. The reminders are a lifesaver.", emoji: "🐾" },
];

const initialReminders = [
  { id: 1, title: "Luna's grooming appointment", when: "in 2 days", type: "Salon" },
  { id: 2, title: "Max's rabies vaccination", when: "due next week", type: "Vet" },
  { id: 3, title: "Evening walk with Buddy", when: "today at 6:00 PM", type: "Walk" },
  { id: 4, title: "Refill Mia's food", when: "in 4 days", type: "Food" },
];

function Index() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [pets, setPets] = useState<Pet[]>([
    { id: "1", name: "Luna", type: "Dog", breed: "Golden Retriever", age: "3" },
    { id: "2", name: "Whiskers", type: "Cat", breed: "Tabby", age: "5" },
  ]);
  const [pushOn, setPushOn] = useState(true);

  // Booking state
  const [service, setService] = useState("Taxi");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [petName, setPetName] = useState("");
  const [petType, setPetType] = useState("");
  const [breed, setBreed] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmation, setConfirmation] = useState<Booking | null>(null);

  // Add pet state
  const [addOpen, setAddOpen] = useState(false);
  const [newPet, setNewPet] = useState<Pet>({ id: "", name: "", type: "", breed: "", age: "" });

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time || !petName) {
      toast.error("Please fill in date, time and your pet's name.");
      return;
    }
    const ref = "MF-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    setConfirmation({ ref, service, date, time, petName });
    toast.success("Booking confirmed! 🎉");
  };

  const handleAddPet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPet.name) return;
    setPets([...pets, { ...newPet, id: Date.now().toString() }]);
    toast.success(`${newPet.name} added to your family!`);
    setNewPet({ id: "", name: "", type: "", breed: "", age: "" });
    setAddOpen(false);
  };

  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  const nav = [
    { href: "#services", label: "Services" },
    { href: "#book", label: "Quick Book" },
    { href: "#pets", label: "My Pets" },
    { href: "#reminders", label: "Reminders" },
    { href: "#partners", label: "Partners" },
  ];

  return (
    <div className="min-h-screen">
      <Toaster position="top-center" richColors />

      {/* NAV */}
      <header className="sticky top-0 z-40 bg-background/85 backdrop-blur-md border-b border-border/60">
        <div className="mx-auto max-w-7xl px-5 py-3 flex items-center justify-between gap-4">
          <a href="#home" className="flex items-center gap-2 shrink-0">
            <img src={logoImg} alt="My Friend logo" width={44} height={44} className="h-11 w-11" />
            <span className="text-2xl font-bold tracking-tight">My Friend</span>
          </a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-muted-foreground">
            {nav.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-primary transition">{n.label}</a>
            ))}
          </nav>
          <div className="hidden md:flex items-center gap-3">
            {loggedIn ? (
              <Badge className="bg-accent text-accent-foreground rounded-full px-3 py-1.5 text-sm">
                <PawPrint className="w-3.5 h-3.5 mr-1" /> Hi, friend!
              </Badge>
            ) : (
              <Button onClick={() => { setLoggedIn(true); toast.success("Welcome back! 🐾"); }} variant="outline" className="rounded-full">
                <LogIn className="w-4 h-4 mr-1" /> Log in
              </Button>
            )}
            <Button asChild className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground">
              <a href="#book">Get Started</a>
            </Button>
          </div>
          <button className="md:hidden p-2" onClick={() => setMenuOpen(!menuOpen)} aria-label="Menu">
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
        {menuOpen && (
          <div className="md:hidden border-t border-border/60 px-5 py-4 flex flex-col gap-3 bg-background">
            {nav.map((n) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} className="text-base font-semibold py-1">{n.label}</a>
            ))}
            <Button asChild className="rounded-full mt-2"><a href="#book" onClick={() => setMenuOpen(false)}>Get Started</a></Button>
          </div>
        )}
      </header>

      {/* HERO */}
      <section id="home" className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-cream via-background to-secondary/15" />
        <div className="mx-auto max-w-7xl px-5 py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <Badge className="bg-accent/30 text-foreground border-0 rounded-full px-3 py-1.5 mb-5">
              <PawPrint className="w-3.5 h-3.5 mr-1.5" /> All-in-one pet care
            </Badge>
            <h1 className="text-4xl md:text-6xl leading-[1.05] font-bold">
              Your Pet's <span className="text-primary">Best Friend</span> — <br className="hidden md:block" />
              All Services in One Place
            </h1>
            <p className="mt-5 text-lg md:text-xl text-muted-foreground max-w-xl">
              Transportation, grooming, sitting, smart reminders & trusted partners — everything your furry friend needs, beautifully simple.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full h-14 px-8 text-base bg-primary hover:bg-primary/90 shadow-[var(--shadow-soft)]">
                <a href="#book">Get Started — it's free</a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full h-14 px-8 text-base border-2">
                <a href="#services">Explore Services</a>
              </Button>
            </div>
            <div className="mt-8 flex items-center gap-5 text-sm text-muted-foreground">
              <div className="flex -space-x-2">
                {["🐶","🐱","🐰","🐦"].map((e,i) => (
                  <div key={i} className="w-10 h-10 rounded-full bg-card border-2 border-background flex items-center justify-center text-lg shadow-sm">{e}</div>
                ))}
              </div>
              <span><strong className="text-foreground">12,000+</strong> happy pet parents</span>
            </div>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 bg-primary/10 rounded-[2.5rem] rotate-2" />
            <div className="absolute -inset-4 bg-secondary/10 rounded-[2.5rem] -rotate-2" />
            <img src={heroImg} alt="Happy dog and cat together" width={1536} height={1024}
                 className="relative rounded-[2rem] w-full h-auto shadow-[var(--shadow-pop)]" />
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section id="services" className="section-pad">
        <div className="mx-auto max-w-7xl px-5">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl md:text-5xl">Everything your pet needs</h2>
            <p className="mt-4 text-lg text-muted-foreground">Five friendly services, one app. Tap and go.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((s) => (
              <Card key={s.title} className="p-7 rounded-3xl border-border/60 hover:shadow-[var(--shadow-soft)] hover:-translate-y-1 transition-all">
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-5 ${s.color}`}>
                  <s.icon className="w-7 h-7" />
                </div>
                <h3 className="text-xl mb-2">{s.title}</h3>
                <p className="text-muted-foreground">{s.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* QUICK BOOK */}
      <section id="book" className="section-pad bg-cream/60">
        <div className="mx-auto max-w-5xl px-5">
          <div className="text-center mb-10">
            <h2 className="text-3xl md:text-5xl">Quick Book</h2>
            <p className="mt-3 text-lg text-muted-foreground">A booking in under a minute.</p>
          </div>
          <Card className="p-6 md:p-10 rounded-3xl shadow-[var(--shadow-soft)] border-border/60">
            {!confirmation ? (
              <form onSubmit={handleBook} className="grid gap-6">
                <div>
                  <Label className="text-base mb-3 block">1. Choose a service</Label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { v: "Taxi", icon: Car },
                      { v: "Salon", icon: Scissors },
                      { v: "Sitter", icon: Home },
                    ].map((s) => (
                      <button type="button" key={s.v} onClick={() => setService(s.v)}
                        className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition ${
                          service === s.v ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                        }`}>
                        <s.icon className={`w-7 h-7 ${service === s.v ? "text-primary" : "text-muted-foreground"}`} />
                        <span className="font-semibold">{s.v}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="date" className="text-base mb-2 block">2. Date</Label>
                    <Input id="date" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className="h-12 rounded-xl" />
                  </div>
                  <div>
                    <Label htmlFor="time" className="text-base mb-2 block">Time</Label>
                    <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="h-12 rounded-xl" />
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="petname" className="text-base mb-2 block">3. Pet name</Label>
                    <Input id="petname" value={petName} onChange={(e) => setPetName(e.target.value)} placeholder="Luna" className="h-12 rounded-xl" />
                  </div>
                  <div>
                    <Label htmlFor="pettype" className="text-base mb-2 block">Type</Label>
                    <Input id="pettype" value={petType} onChange={(e) => setPetType(e.target.value)} placeholder="Dog" className="h-12 rounded-xl" />
                  </div>
                  <div>
                    <Label htmlFor="breed" className="text-base mb-2 block">Breed</Label>
                    <Input id="breed" value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="Golden Retriever" className="h-12 rounded-xl" />
                  </div>
                </div>
                <div>
                  <Label htmlFor="notes" className="text-base mb-2 block">Notes (optional)</Label>
                  <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything we should know?" className="rounded-xl min-h-24" />
                </div>
                <Button type="submit" size="lg" className="rounded-full h-14 text-base bg-primary hover:bg-primary/90">
                  Confirm Booking
                </Button>
              </form>
            ) : (
              <div className="text-center py-8">
                <div className="w-20 h-20 rounded-full bg-accent/30 flex items-center justify-center mx-auto mb-5">
                  <CheckCircle2 className="w-12 h-12 text-accent-foreground" />
                </div>
                <h3 className="text-3xl mb-2">You're all set! 🎉</h3>
                <p className="text-muted-foreground mb-6">We've booked {confirmation.service} for {confirmation.petName}.</p>
                <div className="inline-grid grid-cols-2 gap-x-8 gap-y-2 text-left bg-cream/70 rounded-2xl p-6">
                  <span className="text-muted-foreground">Reference</span><span className="font-mono font-bold">{confirmation.ref}</span>
                  <span className="text-muted-foreground">Service</span><span className="font-semibold">{confirmation.service}</span>
                  <span className="text-muted-foreground">Date</span><span className="font-semibold">{confirmation.date}</span>
                  <span className="text-muted-foreground">Time</span><span className="font-semibold">{confirmation.time}</span>
                  <span className="text-muted-foreground">Pet</span><span className="font-semibold">{confirmation.petName}</span>
                </div>
                <Button onClick={() => setConfirmation(null)} variant="outline" className="rounded-full mt-6">Book another</Button>
              </div>
            )}
          </Card>
        </div>
      </section>

      {/* MY PETS */}
      <section id="pets" className="section-pad">
        <div className="mx-auto max-w-7xl px-5">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-3xl md:text-5xl">My Pets</h2>
              <p className="mt-3 text-lg text-muted-foreground">Keep your whole crew in one place.</p>
            </div>
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="rounded-full bg-primary hover:bg-primary/90"><Plus className="w-5 h-5 mr-1" /> Add a pet</Button>
              </DialogTrigger>
              <DialogContent className="rounded-3xl">
                <DialogHeader><DialogTitle className="text-2xl">Add a new pet</DialogTitle></DialogHeader>
                <form onSubmit={handleAddPet} className="grid gap-4 pt-2">
                  <div>
                    <Label className="mb-2 block">Photo</Label>
                    <div className="border-2 border-dashed border-border rounded-2xl p-6 text-center text-muted-foreground cursor-pointer hover:border-primary/50">
                      <PawPrint className="w-10 h-10 mx-auto mb-2 text-primary/60" />
                      <p className="text-sm">Tap to upload a cute photo</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label className="mb-2 block">Name</Label><Input value={newPet.name} onChange={(e) => setNewPet({ ...newPet, name: e.target.value })} required className="rounded-xl h-11" /></div>
                    <div><Label className="mb-2 block">Type</Label><Input value={newPet.type} onChange={(e) => setNewPet({ ...newPet, type: e.target.value })} placeholder="Dog / Cat" className="rounded-xl h-11" /></div>
                    <div><Label className="mb-2 block">Breed</Label><Input value={newPet.breed} onChange={(e) => setNewPet({ ...newPet, breed: e.target.value })} className="rounded-xl h-11" /></div>
                    <div><Label className="mb-2 block">Age</Label><Input value={newPet.age} onChange={(e) => setNewPet({ ...newPet, age: e.target.value })} className="rounded-xl h-11" /></div>
                  </div>
                  <Button type="submit" className="rounded-full h-12 mt-2 bg-primary hover:bg-primary/90">Add to family</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {pets.map((p) => (
              <Card key={p.id} className="p-6 rounded-3xl border-border/60 hover:shadow-[var(--shadow-soft)] transition">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center text-3xl">
                    {p.type.toLowerCase().includes("cat") ? "🐱" : "🐶"}
                  </div>
                  <div>
                    <h3 className="text-xl">{p.name}</h3>
                    <p className="text-muted-foreground text-sm">{p.breed} · {p.age} yrs</p>
                  </div>
                </div>
                <div className="border-t border-border/60 pt-3 text-sm">
                  <p className="text-muted-foreground mb-1">Upcoming</p>
                  <p className="font-semibold flex items-center gap-2"><CalendarIcon className="w-4 h-4 text-primary" /> Grooming · Sat 10am</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* REMINDERS */}
      <section id="reminders" className="section-pad bg-cream/60">
        <div className="mx-auto max-w-4xl px-5">
          <div className="text-center mb-10">
            <h2 className="text-3xl md:text-5xl">Notifications Center</h2>
            <p className="mt-3 text-lg text-muted-foreground">Never miss a wag, a meal, or a vet visit.</p>
          </div>
          <Card className="p-6 rounded-3xl border-border/60">
            <div className="flex items-center justify-between p-4 rounded-2xl bg-cream/80 mb-5">
              <div className="flex items-center gap-3">
                <Bell className="w-5 h-5 text-primary" />
                <div>
                  <p className="font-semibold">Push notifications</p>
                  <p className="text-sm text-muted-foreground">Get gentle reminders on your phone</p>
                </div>
              </div>
              <Switch checked={pushOn} onCheckedChange={(v) => { setPushOn(v); toast.success(v ? "Notifications on" : "Notifications off"); }} />
            </div>
            <ul className="divide-y divide-border/60">
              {initialReminders.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-11 h-11 shrink-0 rounded-xl bg-primary/10 flex items-center justify-center">
                      <Bell className="w-5 h-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{r.title}</p>
                      <p className="text-sm text-muted-foreground">{r.when}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="rounded-full shrink-0">{r.type}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </section>

      {/* PARTNERS */}
      <section id="partners" className="section-pad">
        <div className="mx-auto max-w-7xl px-5">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl md:text-5xl">Trusted Partner Network</h2>
            <p className="mt-3 text-lg text-muted-foreground">Hand-picked vets, salons, trainers and stores near you.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {partners.map((p) => (
              <Card key={p.name} className="p-6 rounded-3xl border-border/60 hover:shadow-[var(--shadow-soft)] transition">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 shrink-0 rounded-2xl bg-secondary/10 text-secondary flex items-center justify-center">
                    <p.icon className="w-7 h-7" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg truncate">{p.name}</h3>
                    <p className="text-sm text-muted-foreground">{p.type}</p>
                    <div className="flex items-center gap-1 mt-1 text-sm">
                      <Star className="w-4 h-4 fill-primary text-primary" />
                      <span className="font-semibold">{p.rating}</span>
                      <span className="text-muted-foreground">· Nearby</span>
                    </div>
                  </div>
                </div>
                <Button onClick={() => toast.success(`Request sent to ${p.name}!`)} variant="outline" className="w-full mt-5 rounded-full">
                  <Phone className="w-4 h-4 mr-2" /> Contact
                </Button>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="section-pad bg-gradient-to-br from-secondary/10 via-cream to-primary/10">
        <div className="mx-auto max-w-7xl px-5">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-5xl">Loved by pet parents</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((t) => (
              <Card key={t.name} className="p-7 rounded-3xl border-border/60">
                <div className="flex gap-1 mb-3">
                  {[...Array(5)].map((_, i) => <Star key={i} className="w-4 h-4 fill-primary text-primary" />)}
                </div>
                <p className="text-lg leading-relaxed mb-5">"{t.text}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-cream flex items-center justify-center text-2xl">{t.emoji}</div>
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
          <Card className="rounded-[2.5rem] p-10 md:p-16 text-center bg-primary text-primary-foreground border-0 shadow-[var(--shadow-pop)]">
            <PawPrint className="w-12 h-12 mx-auto mb-5 opacity-90" />
            <h2 className="text-3xl md:text-5xl mb-4">Ready to spoil your pet?</h2>
            <p className="text-lg opacity-90 mb-8 max-w-xl mx-auto">Join thousands of happy families using My Friend every day.</p>
            <Button asChild size="lg" className="rounded-full h-14 px-10 text-base bg-background text-foreground hover:bg-background/90">
              <a href="#book">Get Started — Free</a>
            </Button>
          </Card>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border/60 bg-cream/40">
        <div className="mx-auto max-w-7xl px-5 py-12 grid md:grid-cols-3 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <img src={logoImg} alt="" width={36} height={36} className="h-9 w-9" />
              <span className="text-xl font-bold">My Friend</span>
            </div>
            <p className="text-muted-foreground text-sm">All the care your pet deserves, in one friendly place.</p>
          </div>
          <div>
            <h4 className="font-bold mb-3">Contact</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2"><Phone className="w-4 h-4" /> 1-800-MY-FRIEND</li>
              <li className="flex items-center gap-2"><MapPin className="w-4 h-4" /> Available in your city</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold mb-3">Quick links</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {nav.map((n) => <li key={n.href}><a href={n.href} className="hover:text-primary">{n.label}</a></li>)}
            </ul>
          </div>
        </div>
        <div className="border-t border-border/60 py-5 text-center text-sm text-muted-foreground flex items-center justify-center gap-1.5">
          Made with <Heart className="w-4 h-4 fill-primary text-primary" /> for pets everywhere
        </div>
      </footer>
    </div>
  );
}
