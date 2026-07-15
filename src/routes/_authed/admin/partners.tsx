import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Globe, Heart, Pencil, Phone, Plus, Search, Star, Trash2 } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { createPartner, deletePartner, updatePartner } from "@/rpc/partners";
import { allPartnersQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { PARTNERS, PARTNER_LIST, type PartnerKind } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { PartnerRow } from "@/rpc/partners";

export const Route = createFileRoute("/_authed/admin/partners")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    return { user: context.user };
  },
  component: AdminPartnersPage,
});

type Editing = PartnerRow | null;

function AdminPartnersPage() {
  const { user } = Route.useRouteContext();
  const { data: partners, isPending, error } = useQuery(allPartnersQuery);

  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<PartnerKind | "all">("all");

  // null = dialog closed; the sentinel object below = "create". An existing row = "edit".
  const [editing, setEditing] = useState<Editing | undefined>(undefined);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (partners ?? []).filter((p) => {
      if (kind !== "all" && p.kind !== kind) return false;
      if (!needle) return true;
      return [p.name, p.city, p.phone, p.description]
        .filter(Boolean)
        .some((f) => f!.toLowerCase().includes(needle));
    });
  }, [partners, search, kind]);

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title="Partners"
        subtitle="The referral directory. Anything marked Live shows on the public landing page and in the customer app."
        action={
          <Button
            className="rounded-full bg-primary hover:bg-primary/90"
            onClick={() => setEditing(null)}
          >
            <Plus className="mr-1.5 h-4 w-4" /> Add a partner
          </Button>
        }
      />

      {error && <EmptyState icon={Heart} title="Couldn't load partners" hint={error.message} />}

      {!error && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, city, phone…"
              aria-label="Search partners"
              className="h-12 rounded-xl pl-11"
            />
          </div>
          <Select value={kind} onValueChange={(v) => setKind(v as PartnerKind | "all")}>
            <SelectTrigger className="h-12 rounded-xl sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {PARTNER_LIST.map((k) => (
                <SelectItem key={k} value={k}>
                  {PARTNERS[k].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {isPending && !error ? (
        <Skeleton className="h-72 rounded-3xl" />
      ) : !error && (partners?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Heart}
          title="No partners yet"
          hint="Add the vets, salons, trainers and stores you'd recommend to a friend."
          action={
            <Button
              className="rounded-full bg-primary hover:bg-primary/90"
              onClick={() => setEditing(null)}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add a partner
            </Button>
          }
        />
      ) : !error && filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Nothing matches that"
          hint="Try a different search or type."
        />
      ) : (
        !error && (
          <Card className="overflow-hidden rounded-3xl border-border/60 p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partner</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Rating</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p) => (
                    <PartnerTableRow key={p.id} partner={p} onEdit={() => setEditing(p)} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        )
      )}

      {editing !== undefined && (
        <PartnerEditor partner={editing} onClose={() => setEditing(undefined)} />
      )}
    </DashboardShell>
  );
}

function PartnerTableRow({ partner, onEdit }: { partner: PartnerRow; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const meta = PARTNERS[partner.kind];
  const Icon = meta.icon;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["partners"] });

  // The Live/Hidden switch is just updatePartner with is_active flipped. Because
  // updatePartner replaces the whole row, we forward every current field.
  const toggle = useMutation({
    mutationFn: (isActive: boolean) =>
      updatePartner({
        data: {
          id: partner.id,
          name: partner.name,
          kind: partner.kind,
          rating: partner.rating,
          phone: partner.phone ?? undefined,
          address: partner.address ?? undefined,
          city: partner.city ?? undefined,
          website: partner.website ?? undefined,
          description: partner.description ?? undefined,
          isActive,
        },
      }),
    onSuccess: (r, isActive) => {
      if (!r.ok) return toast.error(r.message);
      invalidate();
      toast.success(isActive ? "Now live on the site" : "Hidden from the site");
    },
  });

  const remove = useMutation({
    mutationFn: () => deletePartner({ data: { id: partner.id } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      invalidate();
      toast.success(`${partner.name} removed`);
    },
  });

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
              meta.tile,
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{partner.name}</p>
            {partner.city && (
              <p className="truncate text-sm text-muted-foreground">{partner.city}</p>
            )}
          </div>
        </div>
      </TableCell>

      <TableCell>
        <Badge variant="outline" className="rounded-full">
          <Icon className="mr-1 h-3.5 w-3.5" />
          {meta.label}
        </Badge>
      </TableCell>

      <TableCell>
        {partner.rating != null ? (
          <span className="flex items-center gap-1">
            <Star className="h-4 w-4 fill-primary text-primary" />
            <span className="font-semibold">{partner.rating}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>

      <TableCell className="max-w-[12rem]">
        <div className="space-y-0.5 text-sm text-muted-foreground">
          {partner.phone && (
            <p className="flex items-center gap-1.5 truncate">
              <Phone className="h-3.5 w-3.5 shrink-0" /> {partner.phone}
            </p>
          )}
          {partner.website && (
            <p className="flex items-center gap-1.5 truncate">
              <Globe className="h-3.5 w-3.5 shrink-0" />{" "}
              {partner.website.replace(/^https?:\/\//i, "")}
            </p>
          )}
          {!partner.phone && !partner.website && <span>—</span>}
        </div>
      </TableCell>

      <TableCell>
        <div className="flex items-center gap-2">
          <Switch
            checked={partner.is_active}
            disabled={toggle.isPending}
            onCheckedChange={(v) => toggle.mutate(v)}
            aria-label={partner.is_active ? "Hide from site" : "Make live on site"}
          />
          <Badge
            variant="outline"
            className={cn(
              "rounded-full",
              partner.is_active
                ? "border-accent/40 bg-accent/20 text-accent-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {partner.is_active ? "Live" : "Hidden"}
          </Badge>
        </div>
      </TableCell>

      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onEdit}
            aria-label={`Edit ${partner.name}`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full text-muted-foreground hover:text-destructive"
                aria-label={`Delete ${partner.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-3xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {partner.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes them from the directory for good. To just take them off the public
                  site, switch them to Hidden instead.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => remove.mutate()}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </TableCell>
    </TableRow>
  );
}

function PartnerEditor({ partner, onClose }: { partner: Editing; onClose: () => void }) {
  const queryClient = useQueryClient();
  const isEdit = partner !== null;

  const [name, setName] = useState(partner?.name ?? "");
  const [kind, setKind] = useState<PartnerKind>(partner?.kind ?? "veterinarian");
  const [rating, setRating] = useState(partner?.rating != null ? String(partner.rating) : "");
  const [phone, setPhone] = useState(partner?.phone ?? "");
  const [address, setAddress] = useState(partner?.address ?? "");
  const [city, setCity] = useState(partner?.city ?? "");
  const [website, setWebsite] = useState(partner?.website ?? "");
  const [description, setDescription] = useState(partner?.description ?? "");
  const [isActive, setIsActive] = useState(partner?.is_active ?? true);

  const save = useMutation({
    mutationFn: () => {
      // Blank rating -> null; a typed value is parsed and clamped by the server's zod schema.
      const parsedRating = rating.trim() === "" ? null : Number(rating);
      const payload = {
        name,
        kind,
        rating: parsedRating != null && Number.isNaN(parsedRating) ? null : parsedRating,
        phone: phone || undefined,
        address: address || undefined,
        city: city || undefined,
        website: website || undefined,
        description: description || undefined,
        isActive,
      };
      return isEdit
        ? updatePartner({ data: { ...payload, id: partner.id } })
        : createPartner({ data: payload });
    },
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      queryClient.invalidateQueries({ queryKey: ["partners"] });
      toast.success(isEdit ? "Partner updated" : "Partner added");
      onClose();
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("A partner needs a name.");
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            {isEdit ? "Edit partner" : "Add a partner"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 pt-2">
          <div>
            <Label htmlFor="p-name" className="mb-2 block">
              Name
            </Label>
            <Input
              id="p-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-2 block">Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as PartnerKind)}>
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PARTNER_LIST.map((k) => (
                    <SelectItem key={k} value={k}>
                      {PARTNERS[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="p-rating" className="mb-2 block">
                Rating (0–5)
              </Label>
              <Input
                id="p-rating"
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="4.8"
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="p-phone" className="mb-2 block">
                Phone
              </Label>
              <Input
                id="p-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="p-city" className="mb-2 block">
                City
              </Label>
              <Input
                id="p-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="p-address" className="mb-2 block">
              Address
            </Label>
            <Input
              id="p-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-11 rounded-xl"
            />
          </div>

          <div>
            <Label htmlFor="p-website" className="mb-2 block">
              Website
            </Label>
            <Input
              id="p-website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="happytails.com"
              className="h-11 rounded-xl"
            />
          </div>

          <div>
            <Label htmlFor="p-desc" className="mb-2 block">
              Description
            </Label>
            <Textarea
              id="p-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What do they do, and why do you recommend them?"
              className="min-h-20 rounded-xl"
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-cream/60 p-4">
            <div>
              <p className="font-semibold">Live on the site</p>
              <p className="text-sm text-muted-foreground">
                When on, customers and visitors can see this partner.
              </p>
            </div>
            <Switch
              checked={isActive}
              onCheckedChange={setIsActive}
              aria-label="Live on the site"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-full bg-primary hover:bg-primary/90"
              disabled={save.isPending}
            >
              {isEdit ? "Save changes" : "Add partner"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
