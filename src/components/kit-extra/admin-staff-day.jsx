"use client";
import { cn } from "@/lib/utils";
import { salonDateIso, salonDateOf, salonTimeLabel } from "@/lib/salon-date";

/**
 * Admin staff area: what each teammate is doing today, derived from bookings the page already has
 * (`GET /api/admin/bookings`). Nothing here fetches. Breaks are not tracked by the API, so "free" means
 * "active, not in a service right now".
 */
export const DAY_STATE = {
  busy: { label: "In service", dot: "bg-ink-info", chip: "bg-info/12 text-ink-info", avatar: "busy" },
  next: { label: "Working today", dot: "bg-ink-success", chip: "bg-success/12 text-ink-success", avatar: "online" },
  free: { label: "Free", dot: "bg-ink-success", chip: "bg-success/12 text-ink-success", avatar: "online" },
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
    else if (member.role === "RECEPTIONIST") state = "free";
    else if (done) state = "done";
    else state = "idle";
    out.set(member.id, { state, current, next, today: mine.length, done, startedAtMs, endsAtMs });
  }
  return out;
}

/** One-line plain description of a teammate's day. */
export function dayLine(day) {
  if (!day) return "";
  if (day.state === "busy") return `With ${day.current.customer ?? "a client"}${day.endsAtMs ? `, until ${salonTimeLabel(new Date(day.endsAtMs).toISOString())}` : ""}`;
  if (day.state === "next") return `Next at ${salonTimeLabel(day.next.startsAt)}, ${day.today} today`;
  if (day.state === "done") return `${day.done} done today`;
  if (day.state === "pending") return "Hasn't finished setting up";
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
