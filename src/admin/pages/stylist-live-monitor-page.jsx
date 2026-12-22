"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pulse as Activity, Warning as AlertTriangle, CheckCircle as CircleCheck, Coffee, Timer } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ErrorState, ProgressRing, StatCard } from "@/components/kit";
import { SkeletonList, spring } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { AdminStaffDayChip, dayLine, summarizeStaffDay } from "@/components/kit-extra/admin-staff-day";
import { EmptyState } from "@/admin/components/empty-state";
import { ToneChip } from "@/admin/components/tone-chip";
import { selectAppointmentsList } from "@/admin/lib/selectors";
import { cn } from "@/lib/utils";
import { fetchAdminBookings } from "@/store/admin-portal-slice";
import { fetchAdminDashboardData } from "@/store/admin-dashboard-slice";
import { AdminLayout } from "../portal/admin-layout";

const CRITICAL_MS = 10 * 60 * 1000;

function formatMs(ms) {
  const abs = Math.max(0, Math.abs(ms));
  const mins = Math.floor(abs / 60000);
  const secs = Math.floor((abs % 60000) / 1000);
  // Past an hour, "+4h 20m" reads better than "+260:21".
  if (mins >= 60) return `${ms < 0 ? "+" : ""}${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
  return `${ms < 0 ? "+" : ""}${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const STATE = {
  ok: { label: "On track", tone: "success", ring: "success", icon: CircleCheck, ink: "text-ink-success" },
  over: { label: "Running over", tone: "warning", ring: "warning", icon: Timer, ink: "text-ink-warning" },
  critical: { label: "10+ min over", tone: "destructive", ring: "destructive", icon: AlertTriangle, ink: "text-ink-destructive" },
};

/** Live countdown for every service in progress. Overtime after the planned duration, critical after +10 min. */
export default function AdminStylistLiveMonitorPage() {
  const reduce = useReducedMotion();
  const dispatch = useDispatch();
  const [nowMs, setNowMs] = useState(Date.now());
  const appointments = useSelector(selectAppointmentsList);
  const { appointmentsError, appointmentsLoading } = useSelector((state) => state.adminPortal);

  const staff = useSelector((state) => state.adminDashboard.staff);
  const load = () => dispatch(fetchAdminBookings({ limit: 200, offset: 0, sort: "proximity" }));
  useEffect(() => {
    void load();
    if (!staff.length) void dispatch(fetchAdminDashboardData());
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    // Bookings change as the desk starts and finishes services; refresh quietly every minute.
    const r = window.setInterval(() => void load(), 60000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(r);
    };
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  const cards = useMemo(
    () =>
      appointments
        .filter((b) => b.status === "STARTED")
        .map((booking) => {
          const startedAt = new Date(booking.actualStartAt ?? booking.startsAt).getTime();
          const durationMs = Number(booking.durationMinutes ?? 0) * 60 * 1000;
          const remainingMs = durationMs - Math.max(0, nowMs - startedAt);
          const state = remainingMs < -CRITICAL_MS ? "critical" : remainingMs <= 0 ? "over" : "ok";
          const progress = durationMs > 0 ? Math.min(1, Math.max(0, 1 - remainingMs / durationMs)) : 1;
          return { booking, remainingMs, state, progress };
        })
        .sort((a, b) => a.remainingMs - b.remainingMs),
    [appointments, nowMs]
  );
  // Everyone else on the floor: free (with their next booking) or not working. Minute precision is enough here.
  const minuteMs = Math.floor(nowMs / 60000) * 60000;
  const days = useMemo(() => summarizeStaffDay(staff.filter((s) => s.role === "STAFF"), appointments, minuteMs), [staff, appointments, minuteMs]);
  const roster = useMemo(() => {
    const free = [];
    const away = [];
    for (const s of staff) {
      if (s.role !== "STAFF") continue;
      const day = days.get(s.id);
      if (!day || day.state === "busy") continue;
      (day.state === "next" || day.state === "idle" || day.state === "done" ? free : away).push({ s, day });
    }
    free.sort((a, b) => (a.day.next ? new Date(a.day.next.startsAt).getTime() : Infinity) - (b.day.next ? new Date(b.day.next.startsAt).getTime() : Infinity));
    return { free, away };
  }, [staff, days]);
  const critical = cards.filter((c) => c.state === "critical").length;
  const over = cards.filter((c) => c.state === "over").length;
  const firstLoad = appointmentsLoading && !appointments.length;

  return (
    <AdminLayout pageTitle="Live floor" description="Who's busy and who's free, right now">
      <div className="space-y-5">
        <div className="stat-strip grid-cols-2 sm:grid-cols-4">
          <StatCard icon={Activity} label="In service" value={cards.length} tone="info" loading={firstLoad} />
          <StatCard icon={Coffee} label="Free now" value={roster.free.length} tone="success" loading={firstLoad || !staff.length} />
          {/* "Over time" counts everyone past the planned end; it used to leave out the 10+ min ones, so a
              client 25 min over showed "Overtime 0". */}
          <StatCard icon={Timer} label="Over time" value={over + critical} tone="warning" loading={firstLoad} />
          <StatCard icon={AlertTriangle} label="10+ min over" value={critical} tone="destructive" loading={firstLoad} />
        </div>

        {appointmentsError && !appointments.length ? (
          <ErrorState title="Couldn't load the floor" description={appointmentsError} onRetry={() => load().unwrap()} />
        ) : firstLoad ? (
          <SkeletonList rows={3} />
        ) : !cards.length ? (
          <EmptyState illustration="queue" title="Nobody in the chair" description="Started services appear here with a live countdown." />
        ) : (
          <section aria-labelledby="floor-busy" className="space-y-3">
          <h2 id="floor-busy" className="section-title">In the chair</h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {cards.map(({ booking, remainingMs, state, progress }) => {
                const s = STATE[state];
                return (
                  <motion.li
                    key={booking.id}
                    layout={!reduce}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={spring.soft}
                    className={cn("surface-card flex items-center gap-4 rounded-card p-4", state === "critical" && "shadow-[0_0_0_1px_hsl(var(--destructive)/0.45),var(--shadow-soft)]")}
                  >
                    <ProgressRing value={Math.round(progress * 100)} size={72} stroke={7} tone={s.ring} label={`${booking.service} progress`} showValue={false}>
                      <AvatarBadge name={booking.stylistName ?? booking.customer} size="md" status="busy" />
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{booking.stylistName ?? "No stylist yet"}</p>
                      <p className="truncate text-caption text-ink-neutral">{booking.service}</p>
                      <p className="truncate text-caption text-ink-neutral">for {booking.customer}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className={cn("text-xl font-semibold tabular-nums", s.ink)} aria-label={remainingMs < 0 ? `${formatMs(remainingMs)} over` : `${formatMs(remainingMs)} left`}>
                        {formatMs(remainingMs)}
                      </span>
                      <ToneChip tone={s.tone} icon={s.icon} size="sm">
                        {s.label}
                      </ToneChip>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          </section>
        )}

        {!firstLoad && (roster.free.length || roster.away.length) ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <RosterList id="floor-free" title="Free now" people={roster.free} empty="Every stylist is busy." />
            <RosterList id="floor-away" title="Not working" people={roster.away} empty="Everyone's in." />
          </div>
        ) : null}
        <p className="text-caption text-ink-neutral">Breaks aren't tracked yet, so a stylist between clients shows as free.</p>
      </div>
    </AdminLayout>
  );
}

function RosterList({ id, title, people, empty }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="section-title">
        {title} <span className="text-ink-neutral tabular-nums">{people.length}</span>
      </h2>
      {people.length ? (
        <ul className="surface-card divide-y divide-border/60 rounded-card">
          {people.map(({ s, day }) => (
            <li key={s.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
              <AvatarBadge name={s.name} size="sm" status={day.state === "next" || day.state === "idle" || day.state === "done" ? "online" : "offline"} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate text-caption text-ink-neutral">{dayLine(day)}</p>
              </div>
              {day.state === "next" ? null : <AdminStaffDayChip state={day.state} className="shrink-0" />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="surface-well rounded-2xl p-4 text-caption text-ink-neutral">{empty}</p>
      )}
    </section>
  );
}
