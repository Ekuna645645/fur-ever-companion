import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Smartphone,
  type LucideIcon,
} from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { flushOutbox, type OutboxRow } from "@/rpc/messaging";
import { outboxQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";
import type { MessageChannel, MessageStatus } from "@/lib/domain";

export const Route = createFileRoute("/_authed/admin/messages")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    return { user: context.user };
  },
  component: AdminMessagesPage,
});

// Channel and status get their own little metadata tables so the row markup
// stays declarative — same pattern the partners table uses for kinds.
const CHANNEL_META: Record<MessageChannel, { label: string; icon: LucideIcon }> = {
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  sms: { label: "SMS", icon: Smartphone },
};

const STATUS_META: Record<MessageStatus, { label: string; className: string }> = {
  queued: { label: "Queued", className: "bg-muted text-muted-foreground" },
  sent: { label: "Sent", className: "border-accent/40 bg-accent/20 text-accent-foreground" },
  simulated: {
    label: "Simulated",
    className: "border-transparent bg-secondary text-secondary-foreground",
  },
  failed: {
    label: "Failed",
    className: "border-destructive/30 bg-destructive/15 text-destructive",
  },
  skipped: { label: "Skipped", className: "bg-muted text-muted-foreground" },
};

const STATUS_LIST: MessageStatus[] = ["queued", "sent", "simulated", "failed", "skipped"];

function formatStamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminMessagesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { t } = useT();

  const { data: rows, isPending, error } = useQuery(outboxQuery);
  const [filter, setFilter] = useState<MessageStatus | "all">("all");

  const flush = useMutation({
    mutationFn: () => flushOutbox(),
    onSuccess: (r) => {
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["outbox"] });
      toast.success(
        r.processed > 0
          ? `${r.processed} message${r.processed === 1 ? "" : "s"} sent`
          : "Nothing was waiting to send.",
      );
    },
    onError: () => toast.error("We couldn't send the queue just now. Please try again."),
  });

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    for (const s of STATUS_LIST) c[s] = 0;
    for (const m of rows ?? []) c[m.status] = (c[m.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    if (filter === "all") return rows ?? [];
    return (rows ?? []).filter((m) => m.status === filter);
  }, [rows, filter]);

  const hasRows = (rows?.length ?? 0) > 0;

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title={t("nav.messages")}
        subtitle="Every SMS and WhatsApp we send for booking updates lands here. Until a messaging provider is connected they run in simulated mode — logged in full, but not actually delivered."
        action={
          <Button
            className="rounded-full bg-primary hover:bg-primary/90"
            onClick={() => flush.mutate()}
            disabled={flush.isPending}
          >
            <Send className="mr-1.5 h-4 w-4" />
            {flush.isPending ? "Sending…" : "Send queued"}
          </Button>
        }
      />

      {error && (
        <EmptyState
          icon={MessageSquare}
          title="Couldn't load the message log"
          hint={error.message}
        />
      )}

      {!error && isPending && <Skeleton className="h-96 rounded-3xl" />}

      {!error && !isPending && !hasRows && (
        <EmptyState
          icon={MessageSquare}
          title="No messages yet"
          hint="Booking confirmations and reminders show up here the moment they're queued."
        />
      )}

      {!error && !isPending && hasRows && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <FilterPill
              label="All"
              count={counts.all}
              active={filter === "all"}
              onClick={() => setFilter("all")}
            />
            {STATUS_LIST.map((s) => (
              <FilterPill
                key={s}
                label={STATUS_META[s].label}
                count={counts[s] ?? 0}
                active={filter === s}
                onClick={() => setFilter(s)}
              />
            ))}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="Nothing with that status"
              hint="Try a different filter to see more of the log."
            />
          ) : (
            <Card className="overflow-hidden rounded-3xl border-border/60 p-0">
              <ul className="divide-y divide-border/60">
                {filtered.map((m) => (
                  <MessageRow key={m.id} message={m} />
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

function FilterPill({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border/60 bg-cream/60 text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      <span
        className={cn("text-xs", active ? "text-primary-foreground/80" : "text-muted-foreground")}
      >
        {count}
      </span>
    </button>
  );
}

function MessageRow({ message }: { message: OutboxRow }) {
  const channel = CHANNEL_META[message.channel];
  const status = STATUS_META[message.status];
  const ChannelIcon = channel?.icon ?? MessageSquare;

  return (
    <li className="flex flex-col gap-2 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="rounded-full">
          <ChannelIcon className="mr-1 h-3.5 w-3.5" />
          {channel?.label ?? message.channel}
        </Badge>
        <Badge variant="outline" className={cn("rounded-full", status?.className)}>
          {status?.label ?? message.status}
        </Badge>
        {message.to_phone ? (
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            {message.to_phone}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">No phone</span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">
          {formatStamp(message.created_at)}
        </span>
      </div>

      <p className="text-sm text-foreground">{message.body}</p>

      {message.provider_response && (
        <p
          className="truncate font-mono text-xs text-muted-foreground"
          title={message.provider_response}
        >
          {message.provider_response}
        </p>
      )}
    </li>
  );
}
