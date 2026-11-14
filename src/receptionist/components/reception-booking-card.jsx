"use client";

import { Avatar, StatusChip } from "@/components/kit";
import { interaction, spring } from "@/components/motion/presets";
import { iconForCategory } from "@/lib/service-icons";
import { cn } from "@/lib/utils";
import { amountDue, formatBookingTime, formatCurrency, relativeStartLabel } from "@/receptionist/lib/booking-utils";
import { Warning as AlertTriangle, Clock as Clock3, CreditCard, Phone, UserCircle as UserRound, XCircle } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { maskPhone } from "@/lib/format";

/**
 * One booking as reception sees it. `layoutId` lets the same card glide between queue lanes
 * (Up next → In service) when a Socket.IO update changes its status.
 */
export function ReceptionBookingCard({ booking, nowMs, delayed = false, busy = false, onCancel, onCollect, layoutId, showRelative = true, className }) {
  const reduce = useReducedMotion();
  const ServiceIcon = iconForCategory(booking.service);
  const due = amountDue(booking);
  const canCancel = ["PENDING", "CONFIRMED"].includes(booking.status) && onCancel;
  const canCollect = due > 0 && ["PENDING", "CONFIRMED", "STARTED"].includes(booking.status) && onCollect;
  const timeLabel = showRelative && ["PENDING", "CONFIRMED"].includes(booking.status) ? relativeStartLabel(booking.startsAt, nowMs) : formatBookingTime(booking.startsAt);

  return (
    <motion.article
      layout={reduce ? false : true}
      layoutId={reduce ? undefined : layoutId}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      transition={spring.soft}
      className={cn(
        "surface-card relative overflow-hidden rounded-[20px] p-3.5 sm:p-4",
        delayed && "shadow-[0_0_0_1px_hsl(var(--destructive)/0.45),var(--shadow-soft)]",
        className
      )}
    >
      {delayed ? <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-destructive" /> : null}
      <div className="flex items-start gap-3">
        <Avatar name={booking.customer} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="truncate font-sans text-[0.9375rem] font-semibold leading-tight">{booking.customer ?? "Customer"}</h4>
            <StatusChip status={booking.status} booking={booking} size="sm" />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-neutral">
            <ServiceIcon className="size-3.5 shrink-0 text-portal" aria-hidden />
            <span className="truncate">{booking.service}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-neutral">
            <span className="inline-flex items-center gap-1 rounded-full bg-portal/10 px-2 py-0.5 font-semibold text-portal tabular-nums">
              <Clock3 className="size-3.5" aria-hidden />
              {timeLabel}
            </span>
            <span className="inline-flex min-w-0 items-center gap-1">
              <UserRound className="size-3.5 shrink-0" aria-hidden />
              <span className={cn("truncate", !booking.stylistName && "font-semibold text-ink-warning")}>{booking.stylistName ?? "No stylist yet"}</span>
            </span>
            {booking.customerPhone ? (
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" aria-hidden />
                <span className="tabular-nums">{maskPhone(booking.customerPhone)}</span>
              </span>
            ) : null}
            {delayed ? (
              <span className="inline-flex items-center gap-1 font-semibold text-ink-destructive">
                <AlertTriangle className="size-3.5" aria-hidden /> Over time
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
        <span className="flex items-baseline gap-2">
          <span className="text-lg font-semibold tabular-nums">{formatCurrency(booking.payableAmount)}</span>
          {due > 0 ? (
            <span className="whitespace-nowrap rounded-full bg-warning/14 px-2 py-0.5 text-caption font-semibold text-ink-warning tabular-nums">
              {due >= Number(booking.payableAmount ?? 0) ? "Unpaid" : `${formatCurrency(due)} due`}
            </span>
          ) : (
            <span className="text-caption font-semibold text-ink-success">Paid</span>
          )}
        </span>
        <div className="flex items-center gap-2">
          {canCancel ? (
            <motion.button
              type="button"
              whileTap={reduce ? undefined : interaction.press}
              disabled={busy}
              onClick={() => onCancel(booking)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-destructive hover:bg-destructive/10 disabled:opacity-50"
              aria-label={`Cancel booking for ${booking.customer ?? "customer"}`}
            >
              <XCircle className="size-4" aria-hidden />
              <span>Cancel</span>
            </motion.button>
          ) : null}
          {canCollect ? (
            <motion.button
              type="button"
              whileTap={reduce ? undefined : interaction.press}
              onClick={() => onCollect(booking)}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground shadow-soft hover:shadow-glow"
            >
              <CreditCard className="size-4" aria-hidden />
              Collect
            </motion.button>
          ) : null}
        </div>
      </div>
    </motion.article>
  );
}
