"use client";

import { ArrowRight, CheckCircle, Hourglass } from "@phosphor-icons/react";
import { Avatar } from "@/components/kit";
import { timeAgo } from "@/lib/feedback-tags";
import { cn } from "@/lib/utils";

/** The customer wrote last and nobody has resolved it: the salon owes a reply. */
export const isWaiting = (c) => c?.lastSender === "CUSTOMER" && c?.status !== "RESOLVED";

/**
 * One inbox row. Unread rows get an accent edge, bold name and a count badge; rows waiting on the salon
 * get a "Waiting" chip with how long, so nothing that needs a reply looks finished.
 */
export function AdminInboxRow({ c, active, onOpen }) {
  const unread = c.unread > 0;
  const waiting = isWaiting(c);
  const resolved = c.status === "RESOLVED";
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(c.id)}
        aria-current={active ? "true" : undefined}
        aria-label={`${c.customer?.name ?? "Customer"}${unread ? `, ${c.unread} unread` : ""}${waiting ? ", waiting for a reply" : ""}${resolved ? ", resolved" : ""}`}
        className={cn(
          "relative flex min-h-16 w-full items-start gap-3 rounded-2xl px-3 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-portal focus-visible:outline-none",
          active ? "bg-portal/10" : "hover:bg-muted/70",
          resolved && !active && "opacity-75"
        )}
      >
        {unread ? <span aria-hidden className="absolute top-3 bottom-3 left-0.5 w-1 rounded-full bg-portal" /> : null}
        <Avatar name={c.customer?.name} size="md" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate", unread ? "font-bold" : "font-semibold")}>{c.customer?.name ?? "Customer"}</span>
            <span className={cn("shrink-0 text-micro tabular-nums", unread ? "font-semibold text-ink-primary" : "text-ink-neutral")}>{c.lastMessageAt ? timeAgo(c.lastMessageAt) : ""}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-sm", unread ? "text-foreground" : "text-ink-neutral")}>
              {c.lastSender === "SALON" ? "You: " : ""}
              {c.lastMessagePreview || "No messages yet"}
            </span>
            {unread ? (
              <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-portal px-1.5 text-[11px] leading-5 font-bold text-portal-foreground tabular-nums">{c.unread}</span>
            ) : resolved ? (
              <CheckCircle className="size-4 shrink-0 text-ink-success" weight="fill" aria-hidden />
            ) : null}
          </span>
          {waiting && !unread ? (
            <span className="mt-1.5 inline-flex h-6 items-center gap-1 rounded-full bg-warning/14 px-2 text-[11px] font-semibold text-ink-warning ring-1 ring-warning/30 ring-inset">
              <Hourglass className="size-3" weight="bold" aria-hidden /> Waiting{c.lastMessageAt ? <span className="tabular-nums"> {timeAgo(c.lastMessageAt)}</span> : null}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** A one-line nudge above the list: how many chats owe a reply, and a jump to the oldest. */
export function AdminInboxWaitingBar({ count, oldest, onOpen }) {
  if (!count) return null;
  return (
    <button
      type="button"
      onClick={() => oldest && onOpen(oldest.id)}
      className="surface-well mb-2 flex min-h-11 w-full items-center gap-2 rounded-full px-4 text-left text-sm transition-colors hover:bg-muted"
    >
      <Hourglass className="size-4 shrink-0 text-ink-warning" weight="duotone" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-semibold tabular-nums">{count}</span> waiting for a reply
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold text-ink-primary">
        Oldest <ArrowRight className="size-3.5" weight="bold" aria-hidden />
      </span>
    </button>
  );
}
