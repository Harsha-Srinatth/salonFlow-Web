"use client";
import { motion, useReducedMotion } from "motion/react";
import { CaretRight, ChatTeardropText, CheckCircle, Flag, Gift, StarHalf, UserCirclePlus } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiJson } from "@/lib/api-json";
import { adminSupport } from "@/lib/support-chat";
import { cn } from "@/lib/utils";
import { spring, stagger } from "@/components/motion";

const REFRESH_MS = 60_000;
const LOW_RATING = 2;

const TONES = {
  warning: "bg-warning/12 text-ink-warning ring-warning/25",
  destructive: "bg-destructive/10 text-ink-destructive ring-destructive/20",
  primary: "bg-portal/12 text-portal ring-portal/20",
  info: "bg-info/12 text-ink-info ring-info/20",
};

const plural = (n, one, many) => (n === 1 ? one : many);
const openLink = (base, items) => (items.length === 1 ? `${base}?open=${encodeURIComponent(items[0].id)}` : base);

/**
 * Reads what is waiting on the owner from GETs the admin pages already use: unreplied feedback
 * (complaints and low ratings), the referral review queue and unread support threads. One request
 * failing hides only its own count. Refreshes every minute while the tab is visible.
 */
function useWaitingCounts() {
  const [state, setState] = useState({ feedback: undefined, loyalty: undefined, unread: undefined });

  const load = useCallback(() => {
    const settle = (key, promise) =>
      promise.then(
        (value) => setState((s) => ({ ...s, [key]: value })),
        () => setState((s) => ({ ...s, [key]: s[key] ?? null }))
      );
    settle(
      "feedback",
      apiJson("/api/admin/feedback?replied=no&sort=lowest&limit=50", { auth: true }).then((res) => {
        const items = res.feedback ?? [];
        const complaints = items.filter((f) => f.type === "COMPLAINT" && f.status === "OPEN");
        const lowRated = items.filter((f) => f.type !== "COMPLAINT" && f.status !== "RESOLVED" && Number(f.rating) > 0 && Number(f.rating) <= LOW_RATING);
        return { openComplaints: Number(res.summary?.openComplaints ?? complaints.length), complaints, lowRated };
      })
    );
    settle(
      "loyalty",
      apiJson("/api/admin/loyalty", { auth: true }).then((res) => Number(res.summary?.needsReviewCount ?? res.reviewQueue?.length ?? 0))
    );
    settle(
      "unread",
      adminSupport.inbox({ filter: "unread" }).then((res) => Number(res.counts?.unreadThreads ?? 0))
    );
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(() => !document.hidden && load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  return state;
}

/**
 * "Needs you": one tile per kind of thing waiting on the owner, each a link to the page that
 * clears it. Tiles with work are tinted and sorted first; clear ones stay, quietly, so the row
 * doesn't jump around from day to day.
 */
export function AdminDashboardNeedsYou({ unassigned = 0, unassignedLoading = false, className }) {
  const reduce = useReducedMotion();
  const { feedback, loyalty, unread } = useWaitingCounts();

  const tiles = [
    {
      key: "unassigned",
      label: plural(unassigned, "Booking without a stylist", "Bookings without a stylist"),
      clear: "Every booking has a stylist",
      count: unassignedLoading ? undefined : unassigned,
      href: "/admin-dashboard/appointments",
      icon: UserCirclePlus,
      tone: "warning",
    },
    {
      key: "complaints",
      label: plural(feedback?.openComplaints, "Open complaint", "Open complaints"),
      clear: "No open complaints",
      count: feedback === null ? null : feedback?.openComplaints,
      href: feedback ? openLink("/admin-dashboard/feedback", feedback.openComplaints === 1 ? feedback.complaints : []) : "/admin-dashboard/feedback",
      icon: Flag,
      tone: "destructive",
    },
    {
      key: "low",
      label: plural(feedback?.lowRated?.length, "Low rating to answer", "Low ratings to answer"),
      clear: "No low ratings waiting",
      count: feedback === null ? null : feedback?.lowRated?.length,
      href: feedback ? openLink("/admin-dashboard/feedback", feedback.lowRated) : "/admin-dashboard/feedback",
      icon: StarHalf,
      tone: "warning",
    },
    {
      key: "referrals",
      label: plural(loyalty, "Referral claim to check", "Referral claims to check"),
      clear: "No referral claims waiting",
      count: loyalty,
      href: "/admin-dashboard/loyalty",
      icon: Gift,
      tone: "primary",
    },
    {
      key: "messages",
      label: plural(unread, "Unread chat", "Unread chats"),
      clear: "Inbox is clear",
      count: unread,
      href: "/admin-dashboard/messages",
      icon: ChatTeardropText,
      tone: "info",
    },
  ].filter((t) => t.count !== null);

  const ordered = [...tiles].sort((a, b) => Number((b.count ?? 0) > 0) - Number((a.count ?? 0) > 0));
  const loaded = tiles.filter((t) => t.count !== undefined);
  const waiting = loaded.reduce((sum, t) => sum + (t.count ?? 0), 0);
  const allLoaded = loaded.length === tiles.length;

  return (
    <section aria-labelledby="needs-you-title" className={cn("space-y-3", className)}>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="needs-you-title" className="section-title">
          Needs you
        </h2>
        <p className="text-caption font-semibold text-ink-neutral tabular-nums" aria-live="polite">
          {!allLoaded ? "Checking…" : waiting ? `${waiting} ${plural(waiting, "thing", "things")} waiting` : "All clear"}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {ordered.map((tile, index) => {
          const busy = (tile.count ?? 0) > 0;
          const loading = tile.count === undefined;
          return (
            <motion.li
              key={tile.key}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring.soft, delay: index * stagger.base }}
              className={cn(index === ordered.length - 1 && ordered.length % 2 === 1 && "col-span-2 sm:col-span-1")}
            >
              <Link
                to={tile.href}
                aria-label={loading ? tile.label : busy ? `${tile.count} ${tile.label.toLowerCase()}` : tile.clear}
                className={cn(
                  "surface-card surface-card-hover group flex h-full min-h-[5.5rem] flex-col justify-between gap-3 rounded-card p-3.5",
                  !busy && !loading && "opacity-80"
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("grid size-9 place-items-center rounded-xl ring-1 ring-inset", busy ? TONES[tile.tone] : "bg-muted text-ink-neutral ring-border/50")}>
                    {busy || loading ? <tile.icon className="size-[18px]" aria-hidden /> : <CheckCircle className="size-[18px] text-ink-success" aria-hidden />}
                  </span>
                  <CaretRight weight="bold" className="size-4 text-ink-neutral transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
                <span className="min-w-0">
                  {loading ? (
                    <span className="block h-6 w-10 animate-pulse rounded-full bg-muted" />
                  ) : busy ? (
                    <span className="block font-num text-[1.5rem] leading-none font-semibold tabular-nums">{tile.count}</span>
                  ) : null}
                  <span className={cn("mt-1 block text-caption leading-snug font-semibold", busy ? "text-foreground" : "text-ink-neutral")}>{busy || loading ? tile.label : tile.clear}</span>
                </span>
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
