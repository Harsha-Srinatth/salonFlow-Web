"use client";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { cn } from "@/lib/utils";
import { salonDateIso, salonDateOf, salonTimeLabel } from "@/lib/salon-date";
import { fetchTodayBookings, todayRosterUnwatched, todayRosterWatched } from "@/store/admin-portal-slice";

/**
 * Admin staff area: what each teammate is doing today, derived from today's bookings
 * (`useTodayBookings`, its own store list). Breaks and reception shifts are not tracked by the API,
 * so a stylist between clients shows as working, and a receptionist is never counted as working.
 */
export const DAY_STATE = {
  busy: { label: "In service", dot: "bg-ink-info", chip: "bg-info/12 text-ink-info", avatar: "busy" },
  next: { label: "Working today", dot: "bg-ink-success", chip: "bg-success/12 text-ink-success", avatar: "online" },
  desk: { label: "Front desk", dot: "bg-ink-neutral", chip: "bg-muted text-ink-neutral", avatar: "away" },
  done: { label: "Done for today", dot: "bg-ink-neutral", chip: "bg-muted text-ink-neutral", avatar: "away" },
  idle: { label: "No bookings today", dot: "bg-ink-neutral", chip: "bg-muted text-ink-neutral", avatar: "away" },
  off: { label: "Switched off", dot: "bg-ink-neutral/50", chip: "bg-muted text-ink-neutral", avatar: "offline" },
  pending: { label: "Invite pending", dot: "bg-ink-warning", chip: "bg-warning/12 text-ink-warning", avatar: "away" },
};

const OPEN = new Set(["PENDING", "CONFIRMED", "ARRIVED", "CHECKED_IN"]);
const DONE = new Set(["COMPLETED", "PAID"]);

const belongsTo = (booking, member) =>
  (booking.stylistId && booking.stylistId === member.id) || (!booking.stylistId && booking.stylistName && booking.stylistName === member.name);

/** Map of staff id → { state, current, next, today, done, startedAtMs, endsAtMs }. */
export function summarizeStaffDay(staff, bookings, nowMs = Date.now()) {
  const today = salonDateIso(0, new Date(nowMs));
  const todays = bookings.filter((b) => b.startsAt && salonDateOf(b.startsAt) === today);
  const out = new Map();
  for (const member of staff) {
    const mine = todays.filter((b) => belongsTo(b, member)).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
    const current = mine.find((b) => b.status === "STARTED") ?? null;
    const upcoming = mine.filter((b) => OPEN.has(`${b.status}`.toUpperCase()));
    const next = upcoming.find((b) => new Date(b.startsAt).getTime() >= nowMs - 15 * 60000) ?? upcoming[0] ?? null;
    const done = mine.filter((b) => DONE.has(`${b.status}`.toUpperCase())).length;
    const startedAtMs = current ? new Date(current.actualStartAt ?? current.startsAt).getTime() : null;
    const endsAtMs = current ? startedAtMs + Number(current.durationMinutes ?? 0) * 60000 : null;
    let state;
    if (member.accountStatus && member.accountStatus !== "ACTIVE") state = "pending";
    else if (!member.isActive) state = "off";
    else if (current) state = "busy";
    else if (next) state = "next";
    // No reception shifts in the API: with no booking of their own, nothing says they're in today.
    else if (member.role === "RECEPTIONIST") state = "desk";
    else if (done) state = "done";
    else state = "idle";
    out.set(member.id, { state, current, next, today: mine.length, done, startedAtMs, endsAtMs });
  }
  return out;
}

/**
 * Today's bookings for the Team page and Live floor. Loads on mount, refreshes on realtime booking
 * events while mounted (see scheduleTodayRealtimeRefresh) and, with `pollMs`, on a quiet timer.
 */
export function useTodayBookings({ enabled = true, pollMs = 0 } = {}) {
  const dispatch = useDispatch();
  const bookings = useSelector((state) => state.adminPortal.todayBookings);
  const loading = useSelector((state) => state.adminPortal.todayLoading);
  const error = useSelector((state) => state.adminPortal.todayError);
  useEffect(() => {
    if (!enabled) return undefined;
    dispatch(todayRosterWatched());
    void dispatch(fetchTodayBookings());
    const timer = pollMs ? window.setInterval(() => void dispatch(fetchTodayBookings({ silent: true })), pollMs) : null;
    return () => {
      if (timer) window.clearInterval(timer);
      dispatch(todayRosterUnwatched());
    };
  }, [dispatch, enabled, pollMs]);
  return { bookings, loading, error, reload: () => dispatch(fetchTodayBookings()).unwrap() };
}

/** One-line plain description of a teammate's day. */
export function dayLine(day) {
  if (!day) return "";
  if (day.state === "busy") return `With ${day.current.customer ?? "a client"}${day.endsAtMs ? `, until ${salonTimeLabel(new Date(day.endsAtMs).toISOString())}` : ""}`;
  if (day.state === "next") return `Next at ${salonTimeLabel(day.next.startsAt)}, ${day.today} today`;
  if (day.state === "done") return `${day.done} done today`;
  if (day.state === "pending") return "Hasn't finished setting up";
  if (day.state === "desk") return "Reception shifts aren't tracked yet";
  return DAY_STATE[day.state]?.label ?? "";
}

export function AdminStaffDayChip({ state, className }) {
  const meta = DAY_STATE[state] ?? DAY_STATE.idle;
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold", meta.chip, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot, state === "busy" && "animate-pulse")} aria-hidden />
      {meta.label}
    </span>
  );
}
