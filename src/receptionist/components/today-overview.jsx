"use client";

import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { UserNumber } from "@/components/kit-extra/user-number";
import { haptic, interaction } from "@/components/motion/presets";
import { cn } from "@/lib/utils";
import { RECEPTION_COLLECT, RECEPTION_SCHEDULE, RECEPTION_WALK_IN } from "@/receptionist/portal/nav-config";
import { ArrowUpRight, CalendarCheck, CreditCard, CurrencyInr, HourglassMedium, Scissors, UserPlus, Warning } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";

/**
 * The desk's one hero: how far the day has got (finished visits of those still planned; cancellations
 * and no-shows don't count) and the two things reception does most, right where the eye lands.
 */
export function DayHero({ metrics, loading }) {
  const reduce = useReducedMotion();
  const { plannedToday, completed, delayed } = metrics;
  const pct = plannedToday ? Math.min(1, completed / plannedToday) : 0;
  const left = Math.max(0, plannedToday - completed);
  const status = !plannedToday ? "Nothing booked for today yet" : left === 0 ? "Every visit is done" : `${left} still to go`;

  return (
    <section aria-label="Day progress" className="surface-lacquer rounded-card p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-caption font-semibold text-white/70">Day progress</p>
          {loading ? (
            <SkeletonShimmer className="mt-2 h-10 w-40 rounded-xl opacity-30" />
          ) : (
            <p className="mt-1 flex items-baseline gap-2">
              <UserNumber value={completed} className="text-[2.5rem] leading-none font-semibold sm:text-[3rem]" />
              <span className="text-lg font-semibold text-white/70 tabular-nums">of {plannedToday} done</span>
            </p>
          )}
          <p className="mt-2 text-sm text-white/80">{status}</p>
        </div>
        {delayed > 0 ? (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[hsl(356_80%_60%/0.22)] px-3.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20">
            <Warning className="size-4" weight="fill" aria-hidden /> {delayed} over time
          </span>
        ) : null}
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Visits done" aria-valuemin={0} aria-valuemax={plannedToday} aria-valuenow={completed}>
        <motion.div className="h-full origin-left rounded-full bg-white" initial={{ scaleX: 0 }} animate={{ scaleX: pct }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 20 }} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <motion.div whileTap={reduce ? undefined : interaction.press} className="flex-1 sm:flex-none">
          <Link to={RECEPTION_WALK_IN} onClick={() => haptic("tap")} className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white px-4 text-sm font-semibold text-[hsl(var(--lacquer-base))] shadow-[0_8px_24px_-12px_black] sm:px-6">
            <UserPlus className="size-5" weight="bold" aria-hidden /> New walk-in
          </Link>
        </motion.div>
        <motion.div whileTap={reduce ? undefined : interaction.press} className="flex-1 sm:flex-none">
          <Link to={RECEPTION_COLLECT} onClick={() => haptic("tap")} className="inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-white/12 px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20 sm:px-6">
            <CreditCard className="size-5" aria-hidden /> Collect<span className="hidden min-[400px]:inline"> payment</span>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

/** Waiting, in service, booked and revenue in one divided strip; each opens where it is handled. */
export function OpsStrip({ metrics, loading }) {
  const { waiting, inService, todayTotal, todayRevenue } = metrics;
  const cells = [
    { label: "Waiting", icon: HourglassMedium, value: waiting, href: "#live-queue", tone: "text-ink-warning" },
    { label: "In service", icon: Scissors, value: inService, href: "#live-queue", tone: "text-ink-info" },
    { label: "Booked today", icon: CalendarCheck, value: todayTotal, to: RECEPTION_SCHEDULE, tone: "text-portal" },
    { label: "Revenue", icon: CurrencyInr, value: todayRevenue, money: true, to: RECEPTION_SCHEDULE, tone: "text-ink-success" },
  ];
  return (
    <nav aria-label="Today's numbers" className="surface-card grid grid-cols-2 overflow-hidden rounded-card sm:grid-cols-4">
      {cells.map(({ label, icon: Icon, value, money, href, to, tone }, i) => {
        const cls = cn(
          "group flex min-w-0 flex-col gap-2 p-4 transition-colors hover:bg-portal/[0.05] sm:p-5",
          i % 2 === 1 && "border-l border-border/70",
          i > 1 && "border-t border-border/70 sm:border-t-0",
          i === 2 && "sm:border-l"
        );
        const inner = (
          <>
            <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-neutral">
              <Icon className={cn("size-4", tone)} aria-hidden /> <span className="truncate">{label}</span>
              <ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 pointer-coarse:opacity-50" aria-hidden />
            </span>
            {loading ? <SkeletonShimmer className="h-7 w-14 rounded-lg" /> : <UserNumber value={value} money={money} className="text-[1.625rem] leading-none font-semibold" />}
          </>
        );
        return to ? (
          <Link key={label} to={to} className={cls}>
            {inner}
          </Link>
        ) : (
          <a key={label} href={href} className={cls}>
            {inner}
          </a>
        );
      })}
    </nav>
  );
}
