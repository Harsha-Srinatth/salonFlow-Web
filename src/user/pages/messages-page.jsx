"use client";
import { ChatsCircle, Clock, Phone } from "@phosphor-icons/react";
import { useCallback } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ChatLoadError, ChatThread } from "@/components/support/chat-thread";
import { useThread } from "@/components/support/use-thread";
import { SkeletonList } from "@/components/motion";
import { BrandLogo } from "@/components/kit/brand-logo";
import { telHref, useBusinessInfo } from "@/lib/business-info";
import { customerSupport, useSupportSocket } from "@/lib/support-chat";
import { useCustomerText } from "../portal/user-frame-context";
import { UserLayout } from "../portal/user-layout";

const TOPICS = [
  ["I'd like to change my booking", "నా బుకింగ్ మార్చాలి"],
  ["Question about a service", "సర్వీస్ గురించి ప్రశ్న"],
  ["Help with my membership", "మెంబర్‌షిప్‌లో సహాయం కావాలి"],
  ["Payment or refund", "పేమెంట్ లేదా రీఫండ్"],
];

/** One conversation with the salon. The customer never sees a list: the other side is always Sahasra. */
export default function UserMessagesPage() {
  const text = useCustomerText();
  const { appUser } = useAuth();
  const isUser = appUser?.role === "USER";
  const { info } = useBusinessInfo();
  const phone = info?.profile?.phone;

  const fetchPage = useCallback((before) => customerSupport.thread(before), []);
  const sendFn = useCallback((body, id) => customerSupport.send(body, id), []);
  const markRead = useCallback((seq) => customerSupport.read(seq), []);
  const thread = useThread({ threadKey: "me", fetchPage, sendFn, markRead, mySide: "CUSTOMER", enabled: isUser });

  useSupportSocket("customer", {
    enabled: isUser,
    onMessage: (p) => {
      if (p?.message) thread.applyIncoming(p.message, p.conversation ? { id: p.conversation.id, status: p.conversation.status, lastMessageSeq: p.conversation.lastMessageSeq } : null);
    },
    onRead: (p) => {
      if (p?.side === "SALON") thread.applyOtherRead(p.readSeq);
    },
  });

  return (
    <UserLayout pageTitle="Messages" subtitle="Chat with the Sahasra team">
      <section className="surface-card flex h-[calc(100dvh-15.5rem)] min-h-[26rem] flex-col overflow-hidden rounded-card lg:h-[calc(100dvh-13.5rem)]" aria-label="Conversation with Sahasra">
        <header className="flex items-center gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
          <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white shadow-[0_0_0_1px_hsl(var(--hairline))]">
            <BrandLogo variant="mark" markClassName="h-8" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Sahasra Family Salon</p>
            <p className="flex items-center gap-1.5 text-caption text-ink-neutral">
              <Clock className="size-3.5 shrink-0" aria-hidden /> {text("We reply during salon hours", "సెలూన్ తెరిచి ఉన్నప్పుడు జవాబు ఇస్తాం")}
            </p>
          </div>
          {phone ? (
            <a href={telHref(phone)} aria-label={text("Call the salon", "సెలూన్‌కి కాల్ చేయండి")} className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-ink-primary hover:bg-muted/70">
              <Phone className="size-5" aria-hidden />
            </a>
          ) : null}
        </header>

        {thread.loading && !thread.messages.length ? (
          <div className="flex-1 p-5">
            <SkeletonList rows={3} />
          </div>
        ) : thread.error && !thread.messages.length ? (
          <ChatLoadError onRetry={thread.reload} />
        ) : (
          <ChatThread
            className="flex-1"
            messages={thread.messages}
            mySide="CUSTOMER"
            otherLabel="Sahasra"
            otherReadSeq={thread.conversation?.otherReadSeq ?? 0}
            hasMore={thread.hasMore}
            loadingOlder={thread.loadingOlder}
            onLoadOlder={thread.loadOlder}
            onSend={thread.send}
            onRetry={thread.retry}
            quickReplies={thread.messages.length ? [] : TOPICS.map((topic) => text(...topic))}
            placeholder={text("Type your message", "మీ మెసేజ్ రాయండి")}
            empty={
              <div className="max-w-xs px-4 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-portal/12 text-ink-primary">
                  <ChatsCircle className="size-8" weight="duotone" aria-hidden />
                </span>
                <p className="mt-4 font-display text-[1.375rem]">{text("How can we help?", "మీకు ఏం సహాయం కావాలి?")}</p>
                <p className="mt-1 text-sm text-ink-neutral">{text("Tap a topic below to send it, or type your own message.", "కింద ఒక టాపిక్ నొక్కితే పంపబడుతుంది, లేదా మీ మెసేజ్ రాయండి.")}</p>
              </div>
            }
          />
        )}
      </section>
    </UserLayout>
  );
}
