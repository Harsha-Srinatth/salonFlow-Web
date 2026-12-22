"use client";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Armchair, ListChecks } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { StatusChip } from "@/components/kit";
import { SkeletonList, spring, stagger } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { EmptyState } from "@/admin/components/empty-state";
import { Panel } from "@/admin/components/panel";
import { timeOf } from "@/admin/lib/safe-format";
import { cn } from "@/lib/utils";

const bookingHref = (b) => `/admin-dashboard/appointments?q=${encodeURIComponent(b.customer ?? "")}&booking=${encodeURIComponent(b.id)}`;

function Row({ booking, index, reduce, time, timeTone, aside }) {
  return (
    <motion.li initial={reduce ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring.soft, delay: index * stagger.base }}>
      <Link to={bookingHref(booking)} className="flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-muted/60">
        <span className={cn("w-16 shrink-0 text-center text-sm font-semibold tabular-nums", timeTone)}>{time}</span>
        <AvatarBadge name={booking.customer} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{booking.customer}</span>
          <span className={cn("block truncate text-caption", booking.stylistName ? "text-ink-neutral" : "font-semibold text-ink-warning")}>
            {booking.service}
            {booking.stylistName ? `, ${booking.stylistName}` : ", no stylist yet"}
          </span>
        </span>
        {aside}
      </Link>
    </motion.li>
  );
}

/**
 * Who's in the chair and who's next, from today's bookings (salon time). Every row opens that
 * booking on the Bookings page; the chair section links to the live floor.
 */
export function AdminDashboardFloor({ inChair = [], upNext = [], hasBookings = false, loading = false, now = new Date() }) {
  const reduce = useReducedMotion();
  const nowMs = now.getTime();

  return (
    <Panel
      title="On the floor"
      icon={ListChecks}
      subtitle={inChair.length ? `${inChair.length} in the chair now` : "Today's queue"}
      bodyClassName="p-2 sm:p-3"
      action={
        <Link to="/admin-dashboard/appointments" className="tap inline-flex min-h-11 items-center gap-1 text-caption font-semibold text-portal hover:underline">
          All <ArrowRight weight="bold" className="size-3.5" aria-hidden />
        </Link>
      }
    >
      {loading ? (
        <SkeletonList rows={3} className="p-2" />
      ) : !inChair.length && !upNext.length ? (
        <EmptyState compact illustration="queue" title={hasBookings ? "All caught up" : "No bookings today"} className="bg-transparent" />
      ) : (
        <div className="space-y-3">
          {inChair.length ? (
            <div>
              <Link to="/admin-dashboard/staff/live-monitor" className="flex min-h-11 items-center justify-between gap-2 px-2 text-caption font-semibold text-ink-neutral hover:text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Armchair className="size-4 text-ink-info" aria-hidden /> In the chair
                </span>
                <span className="inline-flex items-center gap-1 text-portal">
                  Live floor <ArrowRight weight="bold" className="size-3.5" aria-hidden />
                </span>
              </Link>
              <ul className="space-y-1">
                {inChair.map((b, i) => {
                  const mins = Math.max(0, Math.round((nowMs - new Date(b.actualStartAt ?? b.startsAt).getTime()) / 60_000));
                  return (
                    <Row
                      key={b.id}
                      booking={b}
                      index={i}
                      reduce={reduce}
                      time={`${mins} min`}
                      timeTone="text-ink-info"
                      aside={<StatusChip status={b.status} booking={b} size="sm" iconOnly />}
                    />
                  );
                })}
              </ul>
            </div>
          ) : null}
          {upNext.length ? (
            <div>
              <p className="flex min-h-11 items-center px-2 text-caption font-semibold text-ink-neutral">Up next</p>
              <ul className="space-y-1">
                {upNext.map((b, i) => {
                  const late = new Date(b.startsAt).getTime() < nowMs - 5 * 60_000;
                  return (
                    <Row
                      key={b.id}
                      booking={b}
                      index={i + inChair.length}
                      reduce={reduce}
                      time={
                        <>
                          {timeOf(b.startsAt)}
                          {late ? <span className="block text-[10px] font-semibold">Late</span> : null}
                        </>
                      }
                      timeTone={late ? "text-ink-warning" : "text-foreground"}
                      aside={
                        <>
                          <StatusChip status={b.status} booking={b} size="sm" iconOnly className="sm:hidden" />
                          <StatusChip status={b.status} booking={b} size="sm" className="hidden sm:inline-flex" />
                        </>
                      }
                    />
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
