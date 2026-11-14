"use client";

import { Avatar } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { spring } from "@/components/motion/presets";
import { formatDuration } from "@/lib/format";
import { salonTimeLabel } from "@/lib/salon-date";
import { iconForCategory } from "@/lib/service-icons";
import { relativeStartLabel } from "@/receptionist/lib/booking-utils";
import { ServiceTimer } from "@/employee/components/appointment-card";
import { CompleteServiceControl, StartServiceButton } from "@/employee/components/service-actions";
import { Armchair, ArrowRight, Clock } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

function LiveDot() {
  return (
    <span className="relative grid size-2" aria-hidden>
      <span className="kit-live-ping absolute inset-0 rounded-full bg-emerald-300" />
      <span className="relative size-2 rounded-full bg-emerald-300" />
    </span>
  );
}

/**
 * The stylist's one hero: the client in the chair (live timer + hold to complete) or, when the chair
 * is free, the next client with a big Start. The one after is always named at the bottom. Morphs as
 * the status changes over the socket.
 */
export function NowNextHero({ active, next, then, nowMs, loading, onStart, onComplete, onCompleted }) {
  const reduce = useReducedMotion();
  if (loading) return <SkeletonShimmer className="h-64 rounded-card" />;
  const card = active ?? next;
  const key = card ? `${active ? "now" : "next"}-${card.booking.id}` : "empty";

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.section
        key={key}
        aria-label={active ? "In the chair now" : card ? "Next client" : "Chair free"}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
        transition={spring.sheet}
        className="surface-lacquer rounded-card p-5 sm:p-7"
      >
        {!card ? (
          <div className="flex min-h-44 flex-col justify-between gap-6">
            <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
              <Armchair className="size-4" aria-hidden /> Chair free
            </p>
            <div>
              <p className="font-display text-[1.75rem] leading-tight sm:text-[2.125rem]">Your chair is free.</p>
              <p className="mt-2 max-w-md text-sm text-white/75">New clients appear here the moment reception assigns them.</p>
            </div>
          </div>
        ) : (
          <HeroBody card={card} active={Boolean(active)} nowMs={nowMs} onStart={onStart} onComplete={onComplete} onCompleted={onCompleted} />
        )}
        {then ? (
          <p className="mt-6 flex items-center gap-2 border-t border-white/15 pt-4 text-sm text-white/80">
            <ArrowRight className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">
              Then <span className="font-semibold text-white">{then.booking.customer ?? "Customer"}</span>, {then.booking.service}
            </span>
            <span className="ml-auto shrink-0 font-semibold text-white tabular-nums">{salonTimeLabel(then.booking.startsAt)}</span>
          </p>
        ) : null}
      </motion.section>
    </AnimatePresence>
  );
}

function HeroBody({ card, active, nowMs, onStart, onComplete, onCompleted }) {
  const { booking } = card;
  const ServiceIcon = iconForCategory(booking.service);
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:items-end">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-caption font-semibold text-white/75">
          {active ? <LiveDot /> : <Clock className="size-4" aria-hidden />}
          {active ? "In the chair now" : `Next client, ${relativeStartLabel(booking.startsAt, nowMs)}`}
        </p>
        <div className="mt-3 flex items-center gap-3">
          <Avatar name={booking.customer} size="lg" className="ring-2 ring-white/25" />
          <div className="min-w-0">
            <h2 className="truncate font-display text-[1.625rem] leading-tight sm:text-title">{booking.customer ?? "Customer"}</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-white/80">
              <ServiceIcon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">
                {booking.service}
                {booking.durationMinutes ? `, ${formatDuration(booking.durationMinutes)}` : ""}
              </span>
            </p>
          </div>
        </div>
        {active ? (
          <div className="mt-5">
            <ServiceTimer card={card} size={88} large onDark />
          </div>
        ) : (
          <p className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-full bg-white/12 px-3 text-sm font-semibold ring-1 ring-inset ring-white/20 tabular-nums">
            <Clock className="size-4" aria-hidden /> Booked for {salonTimeLabel(booking.startsAt)}
          </p>
        )}
      </div>
      <div>
        {active ? (
          <CompleteServiceControl card={card} onComplete={onComplete} onCompleted={onCompleted} tone="light" />
        ) : (
          <StartServiceButton card={card} onStart={onStart} size="lg" onDark className="h-14 text-base" />
        )}
      </div>
    </div>
  );
}
