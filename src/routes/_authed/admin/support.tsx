import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Inbox,
  MessageSquare,
  MessagesSquare,
  RotateCcw,
  Send,
  UserCheck,
} from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { conversationsQuery, messagesQuery } from "@/lib/queries";
import { ADMIN_NAV, OPERATOR_NAV } from "@/lib/nav";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { assignConversation, sendMessage, type ConversationRow } from "@/rpc/chat";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/support")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isOperator) throw redirect({ to: "/app" });
    return { user: context.user };
  },
  component: SupportConsolePage,
});

type StatusFilter = "open" | "closed" | "all";

/** Short, locale-aware "how long ago" for the conversation list. */
function timeAgo(iso: string, lang: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(lang, { month: "short", day: "numeric" });
}

function StatusBadge({ status }: { status: ConversationRow["status"] }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "shrink-0 rounded-full",
        status === "open"
          ? "border-accent/40 bg-accent/20 text-accent-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      {status === "open" ? "Open" : "Closed"}
    </Badge>
  );
}

function SupportConsolePage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [activeId, setActiveId] = useState<string | null>(null);

  const { data: conversations, isPending, error } = useQuery(conversationsQuery(statusFilter));

  // Whichever conversation the operator is reading. If the filter changes and the
  // active one drops out of the list, we fall back to the "pick one" empty state.
  const active = (conversations ?? []).find((c) => c.id === activeId) ?? null;

  // The list itself changes as customers write in and threads open/close. One
  // channel on the table refreshes every console query when anything moves.
  useEffect(() => {
    const sb = getBrowserSupabase();
    const channel = sb
      .channel("support-console:conversations")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_conversations" }, () =>
        queryClient.invalidateQueries({ queryKey: ["chat"] }),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [queryClient]);

  return (
    <DashboardShell user={user} nav={user.isAdmin ? ADMIN_NAV : OPERATOR_NAV}>
      <PageHeader
        title="Support"
        subtitle="Every customer conversation in one place. Claim a thread, reply, and close it out."
      />

      {error ? (
        <EmptyState
          icon={MessagesSquare}
          title="Couldn't load conversations"
          hint={error.message}
        />
      ) : (
        <div className="grid gap-6 lg:h-[calc(100vh-14rem)] lg:grid-cols-[20rem_1fr] xl:grid-cols-[24rem_1fr]">
          {/* LEFT — conversation list */}
          <Card className="flex flex-col overflow-hidden rounded-3xl border-border/60 p-0">
            <div className="border-b border-border/60 p-4">
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as StatusFilter)}
              >
                <SelectTrigger className="h-11 rounded-xl" aria-label="Filter conversations">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                  <SelectItem value="all">All conversations</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="max-h-[26rem] flex-1 overflow-y-auto lg:max-h-none">
              {isPending ? (
                <div className="divide-y divide-border/60">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="space-y-2 p-4">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  ))}
                </div>
              ) : (conversations?.length ?? 0) === 0 ? (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="text-center">
                    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
                      <Inbox className="h-7 w-7 text-primary" />
                    </div>
                    <p className="font-semibold">
                      {statusFilter === "open"
                        ? "No open conversations"
                        : statusFilter === "closed"
                          ? "No closed conversations"
                          : "No conversations yet"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      When a customer writes in, they'll show up here.
                    </p>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {(conversations ?? []).map((c) => (
                    <li key={c.id}>
                      <ConversationItem
                        conversation={c}
                        active={c.id === activeId}
                        onSelect={() => setActiveId(c.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          {/* RIGHT — the thread */}
          <Card className="flex min-h-[32rem] flex-col overflow-hidden rounded-3xl border-border/60 p-0 lg:min-h-0">
            {active ? (
              <Thread key={active.id} conversation={active} currentUserId={user.id} />
            ) : (
              <div className="flex flex-1 items-center justify-center p-8">
                <EmptyState
                  icon={MessageSquare}
                  title="Pick a conversation"
                  hint="Choose a thread on the left to read it and reply."
                />
              </div>
            )}
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}

function ConversationItem({
  conversation,
  active,
  onSelect,
}: {
  conversation: ConversationRow;
  active: boolean;
  onSelect: () => void;
}) {
  const { lang } = useT();
  const who = conversation.customer_name || conversation.customer_email || "Guest";
  const preview = conversation.subject || conversation.customer_email || "New conversation";
  const count = conversation.message_count ?? 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full flex-col gap-1.5 px-4 py-3 text-left transition hover:bg-cream/60",
        active && "bg-cream/60",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold">{who}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {timeAgo(conversation.last_message_at, lang)}
        </span>
      </div>
      <p className="truncate text-sm text-muted-foreground">{preview}</p>
      <div className="flex items-center gap-2">
        <StatusBadge status={conversation.status} />
        <span className="text-xs text-muted-foreground">
          {count} {count === 1 ? "message" : "messages"}
        </span>
      </div>
    </button>
  );
}

function Thread({
  conversation,
  currentUserId,
}: {
  conversation: ConversationRow;
  currentUserId: string;
}) {
  const { t, lang } = useT();
  const queryClient = useQueryClient();
  const convId = conversation.id;

  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages, isPending, error } = useQuery(messagesQuery(convId));

  const mine = conversation.assigned_operator_id === currentUserId;
  const isOpen = conversation.status === "open";

  // Live inserts for the open thread. Every new message — ours or theirs —
  // re-fetches so both sides of a live conversation stay in step.
  useEffect(() => {
    const sb = getBrowserSupabase();
    const channel = sb
      .channel(`support-console:messages:${convId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `conversation_id=eq.${convId}`,
        },
        () => queryClient.invalidateQueries({ queryKey: ["chat", "messages", convId] }),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [convId, queryClient]);

  // Pin the newest message to the bottom of the scroller.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const send = useMutation({
    mutationFn: (body: string) => sendMessage({ data: { conversationId: convId, body } }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setText("");
      queryClient.invalidateQueries({ queryKey: ["chat"] });
    },
    onError: () => toast.error("We couldn't send that message. Please try again."),
  });

  const assign = useMutation({
    mutationFn: (close: boolean) => assignConversation({ data: { conversationId: convId, close } }),
    onSuccess: (result, close) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["chat"] });
      toast.success(close ? "Conversation closed" : "This conversation is yours now");
    },
    onError: () => toast.error("Something went wrong. Please try again."),
  });

  const submit = () => {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter is a newline, like every chat app.
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const who = conversation.customer_name || conversation.customer_email || "Guest";

  return (
    <>
      {/* Thread header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-lg font-semibold">{who}</h2>
            <StatusBadge status={conversation.status} />
          </div>
          {(conversation.customer_email || conversation.subject) && (
            <p className="truncate text-sm text-muted-foreground">
              {[conversation.customer_email, conversation.subject].filter(Boolean).join(" · ")}
            </p>
          )}
          {mine ? (
            <p className="mt-0.5 text-xs font-medium text-accent-foreground">Assigned to you</p>
          ) : conversation.operator_name ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Handled by {conversation.operator_name}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOpen ? (
            <>
              {!mine && (
                <Button
                  size="sm"
                  className="rounded-full bg-primary hover:bg-primary/90"
                  disabled={assign.isPending}
                  onClick={() => assign.mutate(false)}
                >
                  <UserCheck className="h-4 w-4" /> Claim
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={assign.isPending}
                onClick={() => assign.mutate(true)}
              >
                <CheckCircle2 className="h-4 w-4" /> Close
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={assign.isPending}
              onClick={() => assign.mutate(false)}
            >
              <RotateCcw className="h-4 w-4" /> Reopen
            </Button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-cream/40 p-4">
        {isPending ? (
          <div className="space-y-3">
            <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
            <Skeleton className="h-10 w-2/3 rounded-2xl" />
            <Skeleton className="ml-auto h-10 w-2/5 rounded-2xl" />
          </div>
        ) : error ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            We couldn't load this conversation. {error.message}
          </p>
        ) : (messages?.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No messages yet.</p>
        ) : (
          (messages ?? []).map((m) => {
            // The customer sits on the left; anyone from the team (any operator)
            // is a right-aligned agent bubble.
            const fromCustomer = m.sender_id === conversation.customer_id;
            return (
              <div
                key={m.id}
                className={cn("flex flex-col", fromCustomer ? "items-start" : "items-end")}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words whitespace-pre-wrap",
                    fromCustomer
                      ? "rounded-bl-sm bg-card text-foreground shadow-sm"
                      : "rounded-br-sm bg-primary text-primary-foreground",
                  )}
                >
                  {m.body}
                </div>
                <span className="mt-1 px-1 text-[11px] text-muted-foreground">
                  {new Date(m.created_at).toLocaleTimeString(lang, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Reply box */}
      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-border/60 p-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder={t("chat.placeholder")}
          aria-label={t("chat.placeholder")}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl"
        />
        <Button
          type="submit"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-full bg-primary hover:bg-primary/90"
          disabled={send.isPending || !text.trim()}
          aria-label={t("chat.send")}
        >
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </>
  );
}
