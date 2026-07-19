import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle, X, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/context";
import { sessionQuery } from "@/lib/session";
import { myConversationsQuery, messagesQuery } from "@/lib/queries";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { sendMessage, startConversation } from "@/rpc/chat";

/**
 * Site-wide support chat. A floating button bottom-right for signed-in users
 * (operators use the console instead, so it's hidden for them). Messages arrive
 * live via a Supabase realtime subscription on the user's conversation.
 */
export function SupportWidget() {
  const { t } = useT();
  const qc = useQueryClient();
  const { data: user } = useQuery(sessionQuery);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: conversations } = useQuery({ ...myConversationsQuery, enabled: !!user && open });
  const conversationId = useMemo(
    () => conversations?.find((c) => c.status === "open")?.id ?? conversations?.[0]?.id ?? null,
    [conversations],
  );

  const { data: messages } = useQuery({
    ...messagesQuery(conversationId ?? ""),
    enabled: !!conversationId && open,
  });

  // Live updates while the panel is open.
  useEffect(() => {
    if (!open || !conversationId) return;
    const sb = getBrowserSupabase();
    const channel = sb
      .channel(`chat:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => qc.invalidateQueries({ queryKey: ["chat", "messages", conversationId] }),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [open, conversationId, qc]);

  // Keep the latest message in view.
  useEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  const send = useMutation({
    mutationFn: async (body: string) => {
      if (conversationId) return sendMessage({ data: { conversationId, body } });
      return startConversation({ data: { body } });
    },
    onSuccess: (result) => {
      // Server fns report failure in the payload; don't clear the box on failure
      // or the customer loses their message thinking it sent.
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setText("");
      qc.invalidateQueries({ queryKey: ["chat"] });
    },
    onError: () => toast.error("Couldn't send that just now — please try again."),
  });

  // Hidden for logged-out visitors and for staff who answer from the console.
  if (!user || user.isOperator) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (body) send.mutate(body);
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <div className="flex h-[28rem] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-border/60 bg-card shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              <span className="font-semibold">{t("chat.support")}</span>
            </div>
            <button onClick={() => setOpen(false)} aria-label={t("common.close")} className="p-1">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-cream/40 p-4">
            {!conversationId && (
              <div className="rounded-2xl bg-card p-4 text-center text-sm text-muted-foreground shadow-sm">
                <p className="font-semibold text-foreground">{t("chat.title")}</p>
                <p className="mt-1">{t("chat.startDesc")}</p>
              </div>
            )}
            {(messages ?? []).map((m) => {
              const mine = m.sender_id === user.id;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                      mine
                        ? "rounded-br-sm bg-primary text-primary-foreground"
                        : "rounded-bl-sm bg-card text-foreground shadow-sm",
                    )}
                  >
                    {m.body}
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-border/60 p-3">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("chat.placeholder")}
              className="h-11 rounded-full"
              aria-label={t("chat.placeholder")}
            />
            <Button
              type="submit"
              size="icon"
              className="h-11 w-11 shrink-0 rounded-full"
              disabled={send.isPending || !text.trim()}
              aria-label={t("chat.send")}
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t("chat.support")}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-pop)] transition hover:bg-primary/90"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}
