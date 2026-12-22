"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowSquareOut,
  ChatsCircle,
  CheckCircle,
  Crown,
  EnvelopeSimple,
  MagnifyingGlass as Search,
  NotePencil,
  Phone,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { Avatar, ButtonLoadingMorph, EmptyState, ErrorState } from "@/components/kit";
import { SkeletonList, spring } from "@/components/motion";
import { ChatLoadError, ChatThread } from "@/components/support/chat-thread";
import { useThread } from "@/components/support/use-thread";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SlideOver } from "@/admin/components/slide-over";
import { notify } from "@/lib/notify";
import { adminSupport, useSupportSocket } from "@/lib/support-chat";
import { useMediaQuery } from "@/lib/use-media-query";
import { AdminInboxRow, AdminInboxWaitingBar, isWaiting } from "@/components/kit-extra/admin-inbox-row";
import { AdminLayout } from "../portal/admin-layout";

const SALON_REPLIES = [
  "Thanks for reaching out! Let me check that for you.",
  "Could you share the date and time that suits you?",
  "Done, your booking is updated.",
  "You can book any time from the app's Book tab.",
  "Sorry about that. We'll make it right.",
  "Is there anything else I can help with?",
];
const SEGMENT_LABEL = { BASIC: "Basic member", PREMIUM: "Premium member" };
/** Same key the Customers page uses (base64url of "e:<email>", else "p:<last 10 digits>"). */
function customerKey(c) {
  const email = `${c?.email ?? ""}`.trim().toLowerCase();
  const digits = `${c?.phone ?? ""}`.replace(/\D/g, "").slice(-10);
  const raw = email ? `e:${email}` : digits.length === 10 ? `p:${digits}` : "";
  if (!raw) return "";
  return btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function ThreadPane({ id, onBack, onConversation, live }) {
  const fetchPage = useCallback((before) => adminSupport.thread(id, before), [id]);
  const sendFn = useCallback((body, cid) => adminSupport.send(id, body, cid), [id]);
  const markRead = useCallback((seq) => adminSupport.read(id, seq), [id]);
  const thread = useThread({ threadKey: id, fetchPage, sendFn, markRead, mySide: "SALON", enabled: Boolean(id) });
  const [statusBusy, setStatusBusy] = useState(false);
  const c = thread.conversation;

  // Live events for this thread arrive through the page's socket hook.
  useEffect(() => {
    live.current = {
      message: (p) => p.conversationId === id && thread.applyIncoming(p.message),
      read: (p) => p.conversationId === id && p.side === "CUSTOMER" && thread.applyOtherRead(p.readSeq),
      status: (p) => p.conversationId === id && p.conversation && thread.setConversation({ ...c, status: p.conversation.status }),
    };
  });
  useEffect(() => {
    if (c) onConversation?.(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, c?.status]);

  async function toggleStatus() {
    if (!c) return;
    setStatusBusy(true);
    try {
      const res = await adminSupport.setStatus(c.id, c.status === "RESOLVED" ? "OPEN" : "RESOLVED");
      thread.setConversation({ ...c, status: res.conversation.status });
      onConversation?.({ ...c, status: res.conversation.status });
      notify.success(res.conversation.status === "RESOLVED" ? "Marked as resolved" : "Reopened");
    } catch (error) {
      notify.error(error.message ?? "Couldn't update");
    } finally {
      setStatusBusy(false);
    }
  }

  const key = customerKey(c?.customer);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border/60 px-3 py-3 sm:px-5">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-muted lg:hidden">
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <Avatar name={c?.customer?.name} size="md" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-semibold">
            {c?.customer?.name ?? "Loading…"}
            {SEGMENT_LABEL[c?.customer?.membershipSegment] ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold/14 px-2 py-0.5 text-micro font-semibold text-ink-warning">
                <Crown className="size-3" aria-hidden /> {SEGMENT_LABEL[c.customer.membershipSegment]}
              </span>
            ) : null}
          </p>
          <p className="truncate text-caption text-ink-neutral">{[c?.customer?.phone, c?.customer?.email].filter(Boolean).join(", ")}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {c?.customer?.phone ? (
            <a href={`tel:${c.customer.phone}`} aria-label="Call" className="grid size-10 place-items-center rounded-full hover:bg-muted">
              <Phone className="size-5" aria-hidden />
            </a>
          ) : null}
          {c?.customer?.email ? (
            <a href={`mailto:${c.customer.email}`} aria-label="Email" className="hidden size-10 place-items-center rounded-full hover:bg-muted sm:grid">
              <EnvelopeSimple className="size-5" aria-hidden />
            </a>
          ) : null}
          {key ? (
            <Link to={`/admin-dashboard/customers?open=${key}`} aria-label="Customer profile" className="hidden size-10 place-items-center rounded-full hover:bg-muted sm:grid">
              <ArrowSquareOut className="size-5" aria-hidden />
            </Link>
          ) : null}
          {c ? (
            <ButtonLoadingMorph size="sm" variant={c.status === "RESOLVED" ? "secondary" : "primary"} icon={c.status === "RESOLVED" ? ArrowCounterClockwise : CheckCircle} disabled={statusBusy} onClick={toggleStatus}>
              <span className="max-sm:sr-only">{c.status === "RESOLVED" ? "Reopen" : "Resolve"}</span>
            </ButtonLoadingMorph>
          ) : null}
        </div>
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
          mySide="SALON"
          otherLabel={c?.customer?.name?.split(" ")[0] ?? "Customer"}
          otherReadSeq={c?.otherReadSeq ?? 0}
          hasMore={thread.hasMore}
          loadingOlder={thread.loadingOlder}
          onLoadOlder={thread.loadOlder}
          onSend={thread.send}
          onRetry={thread.retry}
          quickReplies={SALON_REPLIES}
          placeholder={`Reply to ${c?.customer?.name?.split(" ")[0] ?? "the customer"}`}
          empty={<p className="px-6 text-center text-sm text-ink-neutral">No messages yet. Say hello to start the conversation.</p>}
        />
      )}
    </div>
  );
}

function NewMessageSheet({ open, onOpenChange, onPicked }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState(null);
  const [opening, setOpening] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      adminSupport
        .customers(q.trim())
        .then((res) => setList(res.customers ?? []))
        .catch(() => setList([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, open]);
  async function pick(customer) {
    setOpening(customer.id);
    try {
      const res = await adminSupport.open(customer.id);
      onPicked(res.conversation);
      onOpenChange(false);
    } catch (error) {
      notify.error(error.message ?? "Couldn't open the conversation");
    } finally {
      setOpening(null);
    }
  }
  return (
    <SlideOver open={open} onOpenChange={onOpenChange} title="New message" description="Message any registered customer" icon={NotePencil} size="md">
      <label className="relative block">
        <span className="sr-only">Search customers</span>
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or email" className="h-11 w-full rounded-full bg-muted pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-portal" />
      </label>
      <ul className="mt-3 space-y-1">
        {list == null ? (
          <SkeletonList rows={3} />
        ) : !list.length ? (
          <p className="px-2 py-6 text-center text-sm text-ink-neutral">No customers match.</p>
        ) : (
          list.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => pick(c)} disabled={Boolean(opening)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-muted disabled:opacity-60">
                <Avatar name={c.name} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{c.name}</span>
                  <span className="block truncate text-caption text-ink-neutral">{[c.phone, c.email].filter(Boolean).join(", ")}</span>
                </span>
                <span className="shrink-0 text-caption font-semibold text-ink-primary">{opening === c.id ? "Opening…" : c.conversationId ? "Open chat" : "Start chat"}</span>
              </button>
            </li>
          ))
        )}
      </ul>
    </SlideOver>
  );
}

export default function AdminMessagesPage() {
  const reduce = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => params.get("c"));
  const [composeOpen, setComposeOpen] = useState(false);
  const live = useRef({});
  const desktop = useMediaQuery("(min-width: 1024px)");

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    try {
      setData(await adminSupport.inbox({ filter, q: search }));
      setError("");
    } catch (e) {
      setError(e.message ?? "Couldn't load messages");
    }
  }, [filter, search]);
  useEffect(() => {
    void load();
  }, [load]);

  // Deep link (?c=<id>, from a notification) selects that thread.
  useEffect(() => {
    const c = params.get("c");
    if (c && c !== selected) setSelected(c);
    // Browser / hardware back removes ?c, which closes the thread on phones.
    else if (!c && selected) setSelected(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const open = (id) => {
    setSelected(id);
    setParams((p) => {
      p.set("c", id);
      return p;
    });
    setData((d) => (d ? { ...d, conversations: d.conversations.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) } : d));
  };
  const back = () => {
    setSelected(null);
    setParams((p) => {
      p.delete("c");
      return p;
    });
  };

  useSupportSocket("admin", {
    onMessage: (p) => {
      live.current.message?.(p);
      setData((d) => {
        if (!d || !p.conversation) return d;
        const viewing = p.conversationId === selected && document.visibilityState === "visible";
        const existing = d.conversations.find((c) => c.id === p.conversationId);
        const merged = { ...(existing ?? {}), ...p.conversation, unread: viewing ? 0 : p.conversation.unread };
        return { ...d, conversations: [merged, ...d.conversations.filter((c) => c.id !== p.conversationId)] };
      });
    },
    onRead: (p) => live.current.read?.(p),
    onStatus: (p) => {
      live.current.status?.(p);
      setData((d) => (d ? { ...d, conversations: d.conversations.map((c) => (c.id === p.conversationId ? { ...c, status: p.status } : c)) } : d));
    },
  });

  const list = data?.conversations ?? [];
  const waiting = list.filter(isWaiting);
  // The inbox is sorted unread-first, and live messages jump to the top, so list order isn't age order.
  const oldestWaiting = waiting.reduce((oldest, c) => (!oldest || new Date(c.lastMessageAt ?? 0) < new Date(oldest.lastMessageAt ?? 0) ? c : oldest), null);
  const counts = data?.counts ?? {};
  const tabs = useMemo(
    () => [
      { value: "all", label: "All" },
      { value: "unread", label: "Unread", count: counts.unreadThreads || undefined },
      { value: "open", label: "Open" },
      { value: "resolved", label: "Resolved" },
    ],
    [counts.unreadThreads]
  );

  return (
    <AdminLayout
      pageTitle="Messages"
      description="Customer chats with the salon"
      actions={
        <ButtonLoadingMorph icon={NotePencil} onClick={() => setComposeOpen(true)}>
          New message
        </ButtonLoadingMorph>
      }
    >
      <div className="surface-card grid h-[calc(100dvh-13rem)] min-h-[30rem] grid-cols-1 overflow-hidden rounded-card lg:h-[calc(100dvh-13.5rem)] lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="flex min-h-0 min-w-0 flex-col border-border/60 lg:border-r" aria-label="Conversations">
          <div className="space-y-3 border-b border-border/60 p-3">
            <div className="flex items-center gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search conversations</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or message" className="h-10 w-full rounded-full bg-muted pr-4 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-portal" />
            </label>
            <button type="button" onClick={() => setComposeOpen(true)} aria-label="New message" className="grid size-10 shrink-0 place-items-center rounded-full bg-portal text-portal-foreground shadow-soft sm:hidden">
              <NotePencil className="size-5" aria-hidden />
            </button>
            </div>
            <FilterTabs label="Filter" options={tabs} value={filter} onChange={setFilter} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {error && !data ? (
              <ErrorState compact title="Couldn't load messages" description={error} onRetry={load} />
            ) : !data ? (
              <SkeletonList rows={5} />
            ) : !list.length ? (
              <EmptyState
                compact
                illustration={search || filter !== "all" ? "search" : "sparkle"}
                icon={ChatsCircle}
                title={search || filter !== "all" ? "No conversations match" : "No messages yet"}
                description={search || filter !== "all" ? "Try another filter." : "When a customer writes from their app, the chat shows up here."}
              />
            ) : (
              <>
                <AdminInboxWaitingBar count={waiting.length} oldest={oldestWaiting} onOpen={open} />
                <ul className="space-y-0.5">
                  {list.map((c) => (
                    <AdminInboxRow key={c.id} c={c} active={c.id === selected} onOpen={open} />
                  ))}
                </ul>
              </>
            )}
          </div>
        </aside>

        <section className="hidden min-h-0 min-w-0 lg:block" aria-label="Conversation">
          <AnimatePresence mode="wait" initial={false}>
            {selected && desktop ? (
              <motion.div key={selected} className="h-full" initial={reduce ? { opacity: 0 } : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={spring.soft}>
                <ThreadPane
                  id={selected}
                  onBack={back}
                  live={live}
                  onConversation={(c) => setData((d) => (d ? { ...d, conversations: d.conversations.map((x) => (x.id === c.id ? { ...x, status: c.status, unread: 0 } : x)) } : d))}
                />
              </motion.div>
            ) : (
              <motion.div key="none" className="grid h-full place-items-center p-8 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div>
                  <span className="mx-auto grid size-16 place-items-center rounded-full bg-portal/10 text-ink-primary">
                    <ChatsCircle className="size-8" weight="duotone" aria-hidden />
                  </span>
                  <p className="mt-4 font-display text-[1.375rem]">Pick a conversation</p>
                  <p className="mt-1 text-sm text-ink-neutral">Or start one with any customer.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
      {!desktop && typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {selected ? (
                <motion.section
                  key="phone-thread"
                  aria-label="Conversation"
                  className="fixed inset-0 z-modal flex flex-col bg-background pt-safe pb-safe"
                  initial={reduce ? { opacity: 0 } : { x: "100%" }}
                  animate={reduce ? { opacity: 1 } : { x: 0 }}
                  exit={reduce ? { opacity: 0 } : { x: "100%" }}
                  transition={spring.soft}
                >
                  <ThreadPane
                    key={selected}
                    id={selected}
                    onBack={back}
                    live={live}
                    onConversation={(c) => setData((d) => (d ? { ...d, conversations: d.conversations.map((x) => (x.id === c.id ? { ...x, status: c.status, unread: 0 } : x)) } : d))}
                  />
                </motion.section>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
      <NewMessageSheet
        open={composeOpen}
        onOpenChange={setComposeOpen}
        onPicked={(c) => {
          setData((d) => (d ? { ...d, conversations: [c, ...d.conversations.filter((x) => x.id !== c.id)] } : d));
          open(c.id);
        }}
      />
    </AdminLayout>
  );
}
