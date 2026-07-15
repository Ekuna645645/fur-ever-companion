import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff, CalendarCheck, CheckCheck, Plus, ShieldCheck, Trash2 } from "lucide-react";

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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  addReminder,
  markAllRead,
  markRead,
  removeReminder,
  setReminderDone,
} from "@/rpc/notifications";
import { notificationsQuery, remindersQuery, unreadCountQuery, myPetsQuery } from "@/lib/queries";
import { CUSTOMER_NAV } from "@/lib/nav";
import {
  REMINDERS,
  REMINDER_LIST,
  isOverdue,
  petEmoji,
  relativeWhen,
  type NotificationKind,
  type ReminderKind,
} from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { NotificationRow, ReminderRow } from "@/rpc/notifications";
import type { PetRow } from "@/rpc/pets";

export const Route = createFileRoute("/_authed/app/notifications")({
  component: NotificationsPage,
});

const KIND_ICON: Record<NotificationKind, { icon: typeof Bell; tile: string }> = {
  booking: { icon: CalendarCheck, tile: "bg-primary/10 text-primary" },
  account: { icon: ShieldCheck, tile: "bg-accent/20 text-accent-foreground" },
  reminder: { icon: Bell, tile: "bg-secondary/10 text-secondary" },
};

function NotificationsPage() {
  const { user } = Route.useRouteContext();
  const { data: unread } = useQuery(unreadCountQuery);

  const markAll = useMutation({
    mutationFn: () => markAllRead(),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      qcInvalidateNotifications();
      toast.success("All caught up! 🐾");
    },
  });

  const queryClient = useQueryClient();
  const qcInvalidateNotifications = () =>
    queryClient.invalidateQueries({ queryKey: ["notifications"] });

  return (
    <DashboardShell user={user} nav={CUSTOMER_NAV}>
      <PageHeader
        title="Notifications"
        subtitle="Booking updates and the reminders you set for your crew, all in one place."
        action={
          <Button
            variant="outline"
            className="rounded-full"
            disabled={!unread || markAll.isPending}
            onClick={() => markAll.mutate()}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" /> Mark all read
          </Button>
        }
      />

      <Tabs defaultValue="updates">
        <TabsList className="mb-6">
          <TabsTrigger value="updates">
            Updates
            {!!unread && (
              <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="reminders">Reminders</TabsTrigger>
        </TabsList>

        <TabsContent value="updates">
          <UpdatesTab onChange={qcInvalidateNotifications} />
        </TabsContent>

        <TabsContent value="reminders">
          <RemindersTab />
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}

function UpdatesTab({ onChange }: { onChange: () => void }) {
  const { data: items, isPending, error } = useQuery(notificationsQuery);

  const read = useMutation({
    mutationFn: (id: number) => markRead({ data: { id } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      onChange();
    },
  });

  if (isPending) {
    return (
      <Card className="rounded-3xl border-border/60 p-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-4">
            <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
        ))}
      </Card>
    );
  }

  if (error) {
    return (
      <EmptyState icon={BellOff} title="Couldn't load your notifications" hint={error.message} />
    );
  }

  if (!items || items.length === 0) {
    return (
      <EmptyState
        icon={BellOff}
        title="You're all caught up"
        hint="Booking updates and approvals will land here. Nothing needs you right now. 🐾"
      />
    );
  }

  return (
    <Card className="divide-y divide-border/60 rounded-3xl border-border/60 p-0">
      {items.map((n) => (
        <NotificationRowItem
          key={n.id}
          n={n}
          onRead={() => read.mutate(n.id)}
          busy={read.isPending}
        />
      ))}
    </Card>
  );
}

function NotificationRowItem({
  n,
  onRead,
  busy,
}: {
  n: NotificationRow;
  onRead: () => void;
  busy: boolean;
}) {
  const meta = KIND_ICON[n.kind];
  const Icon = meta.icon;
  const isUnread = n.read_at === null;

  return (
    <div
      role={isUnread ? "button" : undefined}
      tabIndex={isUnread ? 0 : undefined}
      aria-label={isUnread ? `Mark "${n.title}" as read` : undefined}
      onClick={isUnread && !busy ? onRead : undefined}
      onKeyDown={
        isUnread && !busy
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onRead();
              }
            }
          : undefined
      }
      className={cn(
        "flex items-start gap-4 p-4 first:rounded-t-3xl last:rounded-b-3xl md:p-5",
        isUnread && "cursor-pointer bg-cream/60 transition hover:bg-cream/80",
      )}
    >
      <div
        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", meta.tile)}
      >
        <Icon className="h-5 w-5" />
      </div>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "flex items-center gap-2",
            isUnread ? "font-bold" : "text-muted-foreground",
          )}
        >
          {isUnread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
          {n.title}
        </p>
        {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
      </div>

      <span className="shrink-0 text-xs text-muted-foreground">{relativeWhen(n.created_at)}</span>
    </div>
  );
}

function RemindersTab() {
  const { data: reminders, isPending, error } = useQuery(remindersQuery);
  const { data: pets } = useQuery(myPetsQuery);
  const [addOpen, setAddOpen] = useState(false);

  const petsById = useMemo(() => {
    const map = new Map<string, PetRow>();
    (pets ?? []).forEach((p) => map.set(p.id, p));
    return map;
  }, [pets]);

  const { due, done } = useMemo(() => {
    const list = reminders ?? [];
    return {
      due: list
        .filter((r) => r.done_at === null)
        .sort((a, b) => new Date(a.due_at).getTime() - new Date(b.due_at).getTime()),
      done: list.filter((r) => r.done_at !== null),
    };
  }, [reminders]);

  if (error) {
    return <EmptyState icon={Bell} title="Couldn't load your reminders" hint={error.message} />;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Vaccines, meals, walks — set a reminder and we'll keep track.
        </p>
        <AddReminderDialog pets={pets ?? []} open={addOpen} onOpenChange={setAddOpen} />
      </div>

      {isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-2xl" />
          ))}
        </div>
      ) : (reminders?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Bell}
          title="No reminders yet"
          hint="Never miss a vaccine, a meal or a walk again."
          action={
            <Button
              className="rounded-full bg-primary hover:bg-primary/90"
              onClick={() => setAddOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add a reminder
            </Button>
          }
        />
      ) : (
        <>
          {due.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg">Due</h2>
              <Card className="divide-y divide-border/60 rounded-3xl border-border/60 p-0">
                {due.map((r) => (
                  <ReminderRowItem
                    key={r.id}
                    r={r}
                    pet={r.pet_id ? petsById.get(r.pet_id) : undefined}
                  />
                ))}
              </Card>
            </section>
          )}

          {done.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg text-muted-foreground">Done</h2>
              <Card className="divide-y divide-border/60 rounded-3xl border-border/60 p-0">
                {done.map((r) => (
                  <ReminderRowItem
                    key={r.id}
                    r={r}
                    pet={r.pet_id ? petsById.get(r.pet_id) : undefined}
                  />
                ))}
              </Card>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ReminderRowItem({ r, pet }: { r: ReminderRow; pet?: PetRow }) {
  const queryClient = useQueryClient();
  const meta = REMINDERS[r.kind];
  const Icon = meta.icon;
  const done = r.done_at !== null;
  const overdue = isOverdue(r.due_at, r.done_at);

  const toggle = useMutation({
    mutationFn: (next: boolean) => setReminderDone({ data: { id: r.id, done: next } }),
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.message);
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
    },
  });

  const remove = useMutation({
    mutationFn: () => removeReminder({ data: { id: r.id } }),
    onSuccess: (res) => {
      if (!res.ok) return toast.error(res.message);
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      toast.success("Reminder removed");
    },
  });

  return (
    <div className="flex items-center gap-4 p-4 first:rounded-t-3xl last:rounded-b-3xl md:p-5">
      <Checkbox
        checked={done}
        disabled={toggle.isPending}
        onCheckedChange={(v) => toggle.mutate(v === true)}
        aria-label={done ? `Mark "${r.title}" not done` : `Mark "${r.title}" done`}
      />

      <div
        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", meta.tile)}
      >
        <Icon className="h-5 w-5" />
      </div>

      <div className="min-w-0 flex-1">
        <p className={cn("truncate font-semibold", done && "text-muted-foreground line-through")}>
          {r.title}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          {pet && (
            <span className="text-muted-foreground">
              {petEmoji(pet.species)} {pet.name}
            </span>
          )}
          <span
            className={cn("text-muted-foreground", overdue && "font-semibold text-destructive")}
          >
            {overdue ? "overdue · " : ""}
            {relativeWhen(r.due_at)}
          </span>
        </p>
      </div>

      <Badge variant="outline" className="hidden shrink-0 rounded-full sm:inline-flex">
        {meta.label}
      </Badge>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 rounded-full text-muted-foreground hover:text-destructive"
            aria-label={`Remove reminder "${r.title}"`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this reminder?</AlertDialogTitle>
            <AlertDialogDescription>
              "{r.title}" will be deleted. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => remove.mutate()}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AddReminderDialog({
  pets,
  open,
  onOpenChange,
}: {
  pets: PetRow[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ReminderKind>("vaccine");
  const [petId, setPetId] = useState<string>("none");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  const reset = () => {
    setTitle("");
    setKind("vaccine");
    setPetId("none");
    setDate("");
    setTime("");
  };

  const add = useMutation({
    mutationFn: (dueAt: string) =>
      addReminder({
        data: { title, kind, petId: petId === "none" ? null : petId, dueAt },
      }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      queryClient.invalidateQueries({ queryKey: ["reminders"] });
      toast.success("Reminder set! 🐾");
      reset();
      onOpenChange(false);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.error("Give your reminder a title.");
    if (!date || !time) return toast.error("Pick a date and time.");
    add.mutate(new Date(`${date}T${time}`).toISOString());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="rounded-full bg-primary hover:bg-primary/90">
          <Plus className="mr-1.5 h-4 w-4" /> Add a reminder
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">New reminder</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 pt-2">
          <div>
            <Label htmlFor="r-title" className="mb-2 block">
              What's it for?
            </Label>
            <Input
              id="r-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Luna's rabies booster"
              className="h-11 rounded-xl"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-2 block">Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as ReminderKind)}>
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REMINDER_LIST.map((k) => (
                    <SelectItem key={k} value={k}>
                      {REMINDERS[k].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="mb-2 block">Pet</Label>
              <Select value={petId} onValueChange={setPetId}>
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No specific pet</SelectItem>
                  {pets.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {petEmoji(p.species)} {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="r-date" className="mb-2 block">
                Date
              </Label>
              <Input
                id="r-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="r-time" className="mb-2 block">
                Time
              </Label>
              <Input
                id="r-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="submit"
              className="h-11 rounded-full bg-primary hover:bg-primary/90"
              disabled={add.isPending}
            >
              Set reminder
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
