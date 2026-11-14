"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowClockwise, Checks, PaperPlaneRight, WarningCircle } from "@phosphor-icons/react";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BrandDots } from "@/components/kit";
import { spring } from "@/components/motion/presets";
import { formatIsoDate, salonDateIso, salonDateOf, salonTimeLabel } from "@/lib/salon-date";
import { cn } from "@/lib/utils";

const MAX_CHARS = 2000;
const GROUP_MS = 5 * 60_000;

function dayLabel(iso) {
  const day = salonDateOf(iso);
  if (day === salonDateIso(0)) return "Today";
  if (day === salonDateIso(-1)) return "Yesterday";
  return formatIsoDate(day, { weekday: "short", day: "numeric", month: "short" });
}

/**
 * A support conversation: date separators, bubbles grouped by sender (5 minutes), "Seen" under your
 * latest message once the other side has read it, pending/failed states with retry, older history
 * on demand, and a composer (Enter sends on a keyboard, Shift+Enter for a new line).
 *
 * @param {{ messages: any[], mySide: "CUSTOMER"|"SALON", otherReadSeq?: number, hasMore?: boolean, loadingOlder?: boolean,
 *   onLoadOlder?: ()=>void, onSend: (text:string)=>void, onRetry?: (m:any)=>void, quickReplies?: string[], empty?: React.ReactNode,
 *   placeholder?: string, otherLabel?: string, disabled?: boolean, className?: string }} props
 */
export function ChatThread({
  messages,
  mySide,
  otherReadSeq = 0,
  hasMore = false,
  loadingOlder = false,
  onLoadOlder,
  onSend,
  onRetry,
  quickReplies = [],
  empty,
  placeholder = "Write a message",
  otherLabel = "Them",
  disabled = false,
  className,
}) {
  const reduce = useReducedMotion();
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const [text, setText] = useState("");
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const lastCount = useRef(0);
  const prevHeight = useRef(0);
  const firstSeq = messages[0]?.seq ?? null;
  const prevFirstSeq = useRef(firstSeq);

  // The last of my messages the other side has read gets "Seen".
  const seenId = useMemo(() => {
    let id = null;
    for (const m of messages) if (m.sender === mySide && !m.status && m.seq <= otherReadSeq) id = m.id;
    return id;
  }, [messages, mySide, otherReadSeq]);

  // Keep the reading position when older messages are prepended; stick to the bottom otherwise.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const prepended = prevFirstSeq.current != null && firstSeq != null && firstSeq < prevFirstSeq.current;
    if (prepended) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (messages.length > lastCount.current) {
      const mine = messages[messages.length - 1]?.sender === mySide;
      if (atBottom || mine || lastCount.current === 0) el.scrollTo({ top: el.scrollHeight, behavior: lastCount.current === 0 || reduce ? "auto" : "smooth" });
      else setUnseen((n) => n + (messages.length - lastCount.current));
    }
    lastCount.current = messages.length;
    prevFirstSeq.current = firstSeq;
    prevHeight.current = el.scrollHeight;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAtBottom(near);
    if (near) setUnseen(0);
    prevHeight.current = el.scrollHeight;
    if (el.scrollTop < 60 && hasMore && !loadingOlder) onLoadOlder?.();
  }

  // Grow the composer with its text, up to about five lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  function send(value = text) {
    const body = value.trim();
    if (!body || disabled) return;
    onSend(body);
    setText("");
    inputRef.current?.focus();
  }

  const over = text.length > MAX_CHARS;

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div ref={scrollRef} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" role="log" aria-live="polite" aria-label="Messages">
        {hasMore ? (
          <div className="mb-3 flex justify-center">
            <button type="button" onClick={onLoadOlder} disabled={loadingOlder} className="inline-flex h-8 items-center gap-2 rounded-full bg-muted px-3 text-caption font-semibold text-ink-neutral hover:text-foreground">
              {loadingOlder ? <BrandDots size={4} /> : null} Earlier messages
            </button>
          </div>
        ) : null}
        {!messages.length ? (
          <div className="grid h-full place-items-center">{empty}</div>
        ) : (
          <ol className="space-y-0.5">
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const mine = m.sender === mySide;
              const t = new Date(m.createdAt).getTime();
              const newDay = !prev || salonDateOf(prev.createdAt) !== salonDateOf(m.createdAt);
              const joinPrev = prev && !newDay && prev.sender === m.sender && t - new Date(prev.createdAt).getTime() < GROUP_MS;
              const joinNext = next && next.sender === m.sender && salonDateOf(next.createdAt) === salonDateOf(m.createdAt) && new Date(next.createdAt).getTime() - t < GROUP_MS;
              return (
                <Fragment key={m.clientMessageId ?? m.id}>
                  {newDay ? (
                    <li className="flex justify-center py-3">
                      <span className="rounded-full bg-muted px-3 py-1 text-micro font-semibold text-ink-neutral">{dayLabel(m.createdAt)}</span>
                    </li>
                  ) : null}
                  <motion.li
                    initial={reduce ? false : { opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={spring.snappy}
                    className={cn("flex flex-col", mine ? "items-end" : "items-start", !joinPrev && "mt-2.5")}
                  >
                    {!mine && !joinPrev ? <span className="mb-1 px-3 text-micro font-semibold text-ink-neutral">{otherLabel}</span> : null}
                    <Bubble
                      failed={m.status === "failed"}
                      onRetry={() => onRetry?.(m)}
                      className={cn(
                        "max-w-[min(82%,34rem)] px-3.5 py-2 text-left text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap ",
                        mine ? "bg-portal text-portal-foreground" : "bg-muted text-foreground",
                        "rounded-[20px]",
                        mine ? cn(joinPrev && "rounded-tr-md", joinNext && "rounded-br-md") : cn(joinPrev && "rounded-tl-md", joinNext && "rounded-bl-md"),
                        m.status === "sending" && "opacity-70",
                        m.status === "failed" && "ring-2 ring-destructive/60"
                      )}
                    >
                      {m.body}
                    </Bubble>
                    {m.status === "failed" ? (
                      <span className="mt-1 inline-flex items-center gap-1 px-1 text-micro font-semibold text-ink-destructive">
                        <WarningCircle className="size-3.5" aria-hidden /> Not sent. Tap the message to try again.
                      </span>
                    ) : m.status === "sending" ? (
                      <span className="mt-1 px-1 text-micro text-ink-neutral">Sending…</span>
                    ) : !joinNext ? (
                      <span className="mt-1 inline-flex items-center gap-1 px-1 text-micro text-ink-neutral tabular-nums">
                        {salonTimeLabel(m.createdAt)}
                        {seenId === m.id ? (
                          <>
                            <Checks className="size-3.5 text-ink-primary" weight="bold" aria-hidden /> Seen
                          </>
                        ) : null}
                      </span>
                    ) : null}
                  </motion.li>
                </Fragment>
              );
            })}
          </ol>
        )}
      </div>

      <div className="relative">
        <AnimatePresence>
          {unseen > 0 && !atBottom ? (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })}
              className="absolute -top-12 left-1/2 z-[2] inline-flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-portal px-3.5 text-caption font-semibold text-portal-foreground shadow-lift"
            >
              <ArrowDown className="size-3.5" aria-hidden /> {unseen === 1 ? "1 new message" : `${unseen} new messages`}
            </motion.button>
          ) : null}
        </AnimatePresence>

        {quickReplies.length ? (
          <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-border/60 px-3 pt-2.5 sm:px-5">
            {quickReplies.map((q) => (
              <button key={q} type="button" disabled={disabled} onClick={() => (mySide === "CUSTOMER" ? send(q) : setText(q))} className="h-8 shrink-0 rounded-full bg-muted px-3 text-caption font-semibold hover:bg-muted/70 disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!over) send();
          }}
          className={cn("flex items-end gap-2 px-3 py-3 sm:px-5", !quickReplies.length && "border-t border-border/60")}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Message</span>
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              disabled={disabled}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends with a keyboard; on touch screens Enter is a new line and the button sends.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  if (!over) send();
                }
              }}
              placeholder={placeholder}
              className="block max-h-[8.25rem] min-h-11 w-full resize-none rounded-[22px] bg-muted px-4 py-2.5 text-[0.9375rem] leading-relaxed outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal disabled:opacity-60"
            />
            {text.length > MAX_CHARS - 200 ? <span className={cn("mt-1 block px-3 text-micro tabular-nums", over ? "text-ink-destructive" : "text-ink-neutral")}>{text.length}/{MAX_CHARS}</span> : null}
          </label>
          <motion.button
            type="submit"
            whileTap={reduce ? undefined : { scale: 0.92 }}
            disabled={disabled || !text.trim() || over}
            aria-label="Send"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-portal text-portal-foreground shadow-soft transition-opacity disabled:opacity-40"
          >
            <PaperPlaneRight className="size-5" weight="fill" aria-hidden />
          </motion.button>
        </form>
      </div>
    </div>
  );
}

/** A message bubble: plain text, or a retry button when it failed to send. */
function Bubble({ failed, onRetry, className, children }) {
  if (failed) {
    return (
      <button type="button" onClick={onRetry} aria-label="Not sent. Try again" className={className}>
        {children}
      </button>
    );
  }
  return <div className={className}>{children}</div>;
}

/** Small "retry" affordance some pages show when the whole thread failed to load. */
export function ChatLoadError({ onRetry }) {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div>
        <p className="font-semibold">Couldn't load messages</p>
        <button type="button" onClick={onRetry} className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-4 text-sm font-semibold">
          <ArrowClockwise className="size-4" aria-hidden /> Try again
        </button>
      </div>
    </div>
  );
}
