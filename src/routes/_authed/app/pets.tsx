import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PawPrint, Plus, StickyNote, Trash2 } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader, type NavItem } from "@/components/dashboard-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { myPetsQuery } from "@/lib/queries";
import { petEmoji } from "@/lib/domain";
import { addPet, removePet, type PetRow } from "@/rpc/pets";

export const Route = createFileRoute("/_authed/app/pets")({
  component: PetsPage,
});

const NAV: NavItem[] = [
  { to: "/app", label: "My bookings" },
  { to: "/app/book", label: "Book a service" },
  { to: "/app/pets", label: "My pets" },
];

const EMPTY_FORM = { name: "", species: "", breed: "", age: "", notes: "" };

function PetsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const { data: pets, isPending, error } = useQuery(myPetsQuery);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  // The pet the confirm dialog is currently asking about. One dialog for the
  // whole grid rather than one per card.
  const [petToRemove, setPetToRemove] = useState<PetRow | null>(null);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setAddOpen(true);
  };

  const addMutation = useMutation({
    mutationFn: (input: {
      name: string;
      species?: string;
      breed?: string;
      ageYears?: number | null;
      notes?: string;
    }) => addPet({ data: input }),
    onSuccess: (result, input) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["pets"] });
      setAddOpen(false);
      setForm(EMPTY_FORM);
      toast.success(`${input.name} added to your family!`);
    },
    onError: () => toast.error("We couldn't add your pet just now. Please try again."),
  });

  const removeMutation = useMutation({
    mutationFn: (petId: string) => removePet({ data: { petId } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["pets"] });
      toast.success("Pet removed from your family.");
    },
    onError: () => toast.error("We couldn't remove that pet just now. Please try again."),
    onSettled: () => setPetToRemove(null),
  });

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const name = form.name.trim();
    if (!name) {
      toast.error("Your pet needs a name. 🐾");
      return;
    }

    // The server takes a number or null — never NaN, never a string.
    const rawAge = form.age.trim();
    let ageYears: number | null = null;
    if (rawAge !== "") {
      const parsed = Number(rawAge);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 59) {
        toast.error("Age should be a whole number of years between 0 and 59.");
        return;
      }
      ageYears = parsed;
    }

    addMutation.mutate({
      name,
      species: form.species.trim() || undefined,
      breed: form.breed.trim() || undefined,
      ageYears,
      notes: form.notes.trim() || undefined,
    });
  };

  // The /_authed guard redirects anyone signed out, so this never renders in practice.
  if (!user) return null;

  return (
    <DashboardShell user={user} nav={NAV}>
      <PageHeader
        title="My pets"
        subtitle="Everyone you'd move mountains for, in one place."
        action={
          <Button
            onClick={openAdd}
            size="lg"
            className="rounded-full bg-primary hover:bg-primary/90"
          >
            <Plus className="h-5 w-5" /> Add a pet
          </Button>
        }
      />

      {isPending && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="rounded-3xl border-border/60 p-6">
              <div className="flex items-start gap-4">
                <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
                <div className="flex-1 space-y-2 pt-1">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertTitle>We couldn't fetch your pets</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      )}

      {pets && pets.length === 0 && (
        <EmptyState
          icon={PawPrint}
          title="No furry friends yet"
          hint="Add your first pet and we'll remember their breed, age and quirks every time you book."
          action={
            <Button onClick={openAdd} className="rounded-full bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4" /> Add a pet
            </Button>
          }
        />
      )}

      {pets && pets.length > 0 && (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {pets.map((pet) => (
            <li key={pet.id}>
              <PetCard pet={pet} onRemove={() => setPetToRemove(pet)} />
            </li>
          ))}
        </ul>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-2xl">Add a new pet</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleAdd} className="grid gap-4 pt-2">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="pet-name" className="mb-2 block">
                  Name
                </Label>
                <Input
                  id="pet-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Luna"
                  required
                  autoFocus
                  className="h-11 rounded-xl"
                />
              </div>
              <div>
                <Label htmlFor="pet-species" className="mb-2 block">
                  Species
                </Label>
                <Input
                  id="pet-species"
                  value={form.species}
                  onChange={(e) => setForm({ ...form, species: e.target.value })}
                  placeholder="Dog / Cat / Rabbit"
                  className="h-11 rounded-xl"
                />
              </div>
              <div>
                <Label htmlFor="pet-breed" className="mb-2 block">
                  Breed
                </Label>
                <Input
                  id="pet-breed"
                  value={form.breed}
                  onChange={(e) => setForm({ ...form, breed: e.target.value })}
                  placeholder="Golden Retriever"
                  className="h-11 rounded-xl"
                />
              </div>
              <div>
                <Label htmlFor="pet-age" className="mb-2 block">
                  Age (years)
                </Label>
                <Input
                  id="pet-age"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  step={1}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  placeholder="3"
                  className="h-11 rounded-xl"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="pet-notes" className="mb-2 block">
                Notes (optional)
              </Label>
              <Textarea
                id="pet-notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Loves belly rubs, terrified of the hairdryer…"
                className="min-h-24 rounded-xl"
              />
            </div>

            <Button
              type="submit"
              disabled={addMutation.isPending}
              className="mt-2 h-12 rounded-full bg-primary hover:bg-primary/90"
            >
              {addMutation.isPending ? "Adding…" : "Add to family"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={petToRemove !== null}
        onOpenChange={(open) => {
          if (!open) setPetToRemove(null);
        }}
      >
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-2xl">
              Remove {petToRemove?.name ?? "this pet"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They'll disappear from your family list and you won't be able to pick them for new
              bookings. You can always add them back later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full" disabled={removeMutation.isPending}>
              Keep them
            </AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={removeMutation.isPending}
              onClick={(event) => {
                // Keep the dialog up while the request is in flight; onSettled closes it.
                event.preventDefault();
                if (petToRemove) removeMutation.mutate(petToRemove.id);
              }}
            >
              {removeMutation.isPending ? "Removing…" : "Remove pet"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardShell>
  );
}

function PetCard({ pet, onRemove }: { pet: PetRow; onRemove: () => void }) {
  const details = [pet.breed ?? pet.species, pet.age_years != null ? `${pet.age_years} yrs` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="h-full rounded-3xl border-border/60 p-6 transition hover:shadow-[var(--shadow-soft)]">
      <div className="flex items-start gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/20 text-3xl">
          <span aria-hidden="true">{petEmoji(pet.species)}</span>
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl">{pet.name}</h3>
          <p className="truncate text-sm text-muted-foreground">
            {details || "A very good friend 🐾"}
          </p>
        </div>

        <Button
          onClick={onRemove}
          variant="ghost"
          size="icon"
          aria-label={`Remove ${pet.name}`}
          className="shrink-0 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>

      {pet.notes && (
        <div className="mt-4 flex items-start gap-2 border-t border-border/60 pt-3 text-sm text-muted-foreground">
          <StickyNote className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="italic">{pet.notes}</p>
        </div>
      )}
    </Card>
  );
}
