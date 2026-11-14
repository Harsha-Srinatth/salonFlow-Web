"use client";

import { UserNumber } from "@/components/kit-extra/user-number";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ArrowUpRight, Clock, CurrencyInr, HourglassMedium, Scissors } from "@phosphor-icons/react";
import { Link } from "react-router-dom";

const BOOKINGS = "/employee-dashboard/appointments";

/**
 * Shift numbers in one divided strip, each opening the matching list. All derived from the bookings
 * assigned to this stylist (`/api/staff/queue`). There is no earnings endpoint for staff, so "Booked
 * value" is the sum of the assigned bookings' prices, not take-home pay.
 */
export function ShiftStats({ metrics, loading }) {
  const cells = [
    { icon: HourglassMedium, label: "Up next", value: metrics.waiting, to: `${BOOKINGS}?filter=waiting`, tone: "text-ink-warning" },
    { icon: Scissors, label: "In the chair", value: metrics.inService, to: `${BOOKINGS}?filter=active`, tone: "text-ink-info" },
    { icon: Clock, label: "Booked time", text: formatDuration(metrics.bookedMinutes) || "0m", to: BOOKINGS, tone: "text-portal" },
    { icon: CurrencyInr, label: "Booked value", value: metrics.queueValue, money: true, to: BOOKINGS, tone: "text-ink-success" },
  ];
  return (
    <nav aria-label="Your shift" className="surface-card grid grid-cols-2 overflow-hidden rounded-card sm:grid-cols-4">
      {cells.map(({ icon: Icon, label, value, text, money, to, tone }, i) => (
        <Link
          key={label}
          to={to}
          className={cn(
            "group flex min-w-0 flex-col gap-2 p-4 transition-colors hover:bg-portal/[0.05] sm:p-5",
            i % 2 === 1 && "border-l border-border/70",
            i > 1 && "border-t border-border/70 sm:border-t-0",
            i === 2 && "sm:border-l"
          )}
        >
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-neutral">
            <Icon className={cn("size-4", tone)} aria-hidden /> <span className="truncate">{label}</span>
            <ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 pointer-coarse:opacity-50" aria-hidden />
          </span>
          {loading ? (
            <SkeletonShimmer className="h-7 w-14 rounded-lg" />
          ) : text != null ? (
            <span className="text-[1.625rem] leading-none font-semibold tabular-nums">{text}</span>
          ) : (
            <UserNumber value={value} money={money} className="text-[1.625rem] leading-none font-semibold" />
          )}
        </Link>
      ))}
    </nav>
  );
}
