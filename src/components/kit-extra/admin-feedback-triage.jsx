"use client";
import { motion, useReducedMotion } from "motion/react";
import { ArrowBendUpLeft, CheckCircle, Clock, Flag, Star } from "@phosphor-icons/react";
import { SkeletonShimmer, spring } from "@/components/motion";

/** Most urgent first: complaints, then lowest rating, then oldest. */
export function urgencyOrder(a, b) {
  const c = (b.type === "COMPLAINT") - (a.type === "COMPLAINT");
  if (c) return c;
  const r = (Number(a.rating) || 0) - (Number(b.rating) || 0);
  if (r) return r;
  return new Date(a.createdAt) - new Date(b.createdAt);
}

export const needsReply = (item) => !item.adminResponse && item.status !== "RESOLVED";

/**
 * The feedback screen's one lacquer surface: how many reviews are waiting for a reply and a button
 * that opens the most urgent one. When nothing is waiting it says so.
 */
export function FeedbackTriageHero({ summary, nextUp, onReply, onShowWaiting, loading, fmtHours }) {
  const reduce = useReducedMotion();
  const waiting = summary.unrepliedCount || 0;
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.gentle}
      className="surface-lacquer rounded-card p-5 sm:p-7"
      aria-label="Replies waiting"
    >
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <p className="text-caption font-semibold text-white/70">Waiting for a reply</p>
          {loading ? (
            <SkeletonShimmer className="mt-2 h-10 w-56 rounded-2xl bg-white/15" />
          ) : (
            <h2 className="mt-1 font-display text-[1.75rem] leading-tight sm:text-[2.125rem]">
              {waiting ? (
                <>
                  <span className="tabular-nums">{waiting}</span> {waiting === 1 ? "review needs" : "reviews need"} you
                </>
              ) : (
                "All caught up"
              )}
            </h2>
          )}
          <ul className="mt-3 flex flex-wrap gap-2 text-caption font-semibold">
            {summary.openComplaints ? (
              <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-destructive/35 px-3">
                <Flag className="size-3.5" aria-hidden /> <span className="tabular-nums">{summary.openComplaints}</span> open {summary.openComplaints === 1 ? "complaint" : "complaints"}
              </li>
            ) : null}
            <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3">
              <Star className="size-3.5" weight="fill" aria-hidden /> <span className="tabular-nums">{summary.averageRating > 0 ? summary.averageRating.toFixed(1) : "–"}</span> average
            </li>
            <li className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3">
              <Clock className="size-3.5" aria-hidden /> Replies in <span className="tabular-nums">{fmtHours(summary.avgResponseHours)}</span>
            </li>
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          {nextUp ? (
            <button
              type="button"
              onClick={() => onReply(nextUp.id)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[hsl(var(--lacquer-base))] transition-transform active:scale-[0.97]"
            >
              <ArrowBendUpLeft className="size-4" weight="bold" aria-hidden /> Reply to {`${nextUp.customerName ?? ""}`.trim().split(/\s+/)[0] || "next"}
            </button>
          ) : !loading && !waiting ? (
            <span className="inline-flex h-11 items-center gap-2 rounded-full bg-white/12 px-5 text-sm font-semibold ring-1 ring-inset ring-white/25">
              <CheckCircle className="size-4" weight="fill" aria-hidden /> Nothing waiting
            </span>
          ) : null}
          {waiting ? (
            <button
              type="button"
              onClick={onShowWaiting}
              className="inline-flex h-11 items-center rounded-full bg-white/12 px-5 text-sm font-semibold ring-1 ring-inset ring-white/25 transition-transform hover:bg-white/20 active:scale-[0.97]"
            >
              Show all waiting
            </button>
          ) : null}
        </div>
      </div>
    </motion.section>
  );
}
