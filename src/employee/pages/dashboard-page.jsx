"use client";

import { EmptyState, ErrorState, IconButton, PullToRefresh, StatusChip } from "@/components/kit";
import { formatIsoDate, salonDateIso } from "@/lib/salon-date";
import { StaffDayTimeline } from "@/components/kit-extra/staff-day-timeline";
import { SkeletonList } from "@/components/motion";
import { formatDuration } from "@/lib/format";
import { iconForCategory } from "@/lib/service-icons";
import { EmployeeLoadingScreen } from "@/employee/components/employee-loading-screen";
import { NowNextHero } from "@/employee/components/now-next-hero";
import { CompletionCelebration } from "@/employee/components/service-actions";
import { ShiftStats } from "@/employee/components/shift-stats";
import { useEmployeeQueue } from "@/employee/hooks/use-employee-queue";
import { useEmployeeSession } from "@/employee/hooks/use-employee-session";
import { computeShiftMetrics, groupEmployeeQueue } from "@/employee/lib/queue-utils";
import { EmployeeLayout } from "@/employee/portal/employee-layout";
import { ArrowRight, ArrowsClockwise as RefreshCw } from "@phosphor-icons/react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function TimelineCard({ booking }) {
  const ServiceIcon = iconForCategory(booking.service);
  return (
    <Link to="/employee-dashboard/appointments" className="surface-card surface-card-hover flex items-center gap-3 rounded-[18px] p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/10 text-portal">
        <ServiceIcon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.9375rem] font-semibold">{booking.customer ?? "Customer"}</p>
        <p className="truncate text-caption text-ink-neutral">
          {booking.service}
          {booking.durationMinutes ? `, ${formatDuration(booking.durationMinutes)}` : ""}
        </p>
      </div>
      <StatusChip status={booking.status} booking={booking} size="sm" iconOnly className="sm:hidden" />
      <StatusChip status={booking.status} booking={booking} size="sm" className="max-sm:hidden" />
    </Link>
  );
}

export default function EmployeeDashboardPage() {
  const { loading, user } = useEmployeeSession();
  const { queue, cards, queueLoading, queueError, nowMs, realtimeConnected, loadQueue, startBooking, completeBooking } = useEmployeeQueue({
    user,
    enabled: Boolean(user),
  });
  const [burst, setBurst] = useState(0);

  const metrics = useMemo(() => computeShiftMetrics(queue, nowMs), [queue, nowMs]);
  const { active, waiting } = useMemo(() => groupEmployeeQueue(cards), [cards]);
  const nowMinute = Math.floor(nowMs / 60000) * 60000;
  const onCompleted = useCallback(() => {
    setBurst((n) => n + 1);
    window.setTimeout(() => setBurst(0), 1500);
  }, []);

  if (loading) return <EmployeeLoadingScreen />;
  if (!user) return null;

  const firstLoad = queueLoading && !queue.length;
  // In the hero: the client in the chair, else the next one; "then" is whoever comes after that.
  const then = active[0] ? waiting[0] : waiting[1];

  return (
    <EmployeeLayout
      pageTitle={`${greeting()}, ${user.name?.split(" ")[0] ?? "there"}`}
      pageSubtitle={formatIsoDate(salonDateIso(0), { weekday: "long", day: "numeric", month: "long" })}
      realtimeConnected={realtimeConnected}
      user={user}
      actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void loadQueue()} />}
    >
      <PullToRefresh onRefresh={loadQueue}>
        <div className="max-w-5xl space-y-6">
          {queueError && !queue.length ? (
            <ErrorState title="Couldn't load your day" description={queueError} onRetry={loadQueue} />
          ) : (
            <>
              <NowNextHero
                active={active[0]}
                next={waiting[0]}
                then={then}
                nowMs={nowMinute}
                loading={firstLoad}
                onStart={startBooking}
                onComplete={completeBooking}
                onCompleted={onCompleted}
              />

              <ShiftStats metrics={metrics} loading={firstLoad} />

              <section aria-label="Your queue">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <h2 className="section-title">Your queue</h2>
                    <p className="mt-0.5 text-caption text-ink-neutral">Clients assigned to you, in order</p>
                  </div>
                  <Link to="/employee-dashboard/appointments" className="tap -mr-2 inline-flex h-9 items-center gap-1 rounded-full px-3 text-caption font-semibold text-portal hover:bg-portal/10">
                    All bookings <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
                {firstLoad ? (
                  <SkeletonList rows={3} />
                ) : queue.length ? (
                  <StaffDayTimeline items={queue} nowMs={nowMinute} renderItem={(b) => <TimelineCard booking={b} />} layoutGroupId="stylist-day" />
                ) : (
                  <EmptyState variant="row" illustration="calendar" title="Nothing assigned yet" description="Reception's assignments show up here live." />
                )}
              </section>
            </>
          )}
        </div>
      </PullToRefresh>
      <CompletionCelebration burstKey={burst} />
    </EmployeeLayout>
  );
}
