import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { salonDateOf } from "@/lib/salon-date";

export const UPCOMING_STATUSES = new Set(["PENDING", "CONFIRMED", "STARTED"]);
export const canCancelBooking = (b) => ["PENDING", "CONFIRMED"].includes(normalizeBookingStatus(b?.status));
export const canRemoveBooking = (b) => ["COMPLETED", "CANCELLED", "NO-SHOW"].includes(normalizeBookingStatus(b?.status));
export const canReviewBooking = (b) => normalizeBookingStatus(b?.status) === "COMPLETED";

/** Next upcoming PENDING/CONFIRMED booking that hasn't started yet, soonest first. */
export function nextUpcoming(bookings, now = Date.now()) {
  return (
    [...(bookings ?? [])]
      .filter((b) => ["PENDING", "CONFIRMED"].includes(normalizeBookingStatus(b.status)) && new Date(b.startsAt).getTime() >= now)
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0] ?? null
  );
}

/**
 * Catalog service ids to put back in the cart for "Book again". Uses `booking.serviceIds` when the
 * API sends it; otherwise matches the booking's service names ("Haircut, Beard trim", optional
 * "(Option)" suffix) against the live catalog. Returns [] when nothing matches.
 */
export function rebookServiceIds(booking, services) {
  const catalog = services ?? [];
  if (Array.isArray(booking?.serviceIds) && booking.serviceIds.length) {
    return booking.serviceIds.filter((id) => catalog.some((s) => s.id === id));
  }
  const names = `${booking?.service ?? ""}`
    .split(/,|\s\+\s/)
    .map((n) => n.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase())
    .filter(Boolean);
  return catalog.filter((s) => names.includes(`${s.name ?? ""}`.trim().toLowerCase())).map((s) => s.id);
}

/**
 * Visits grouped by salon-local month, newest month first (keeps the given order inside a month).
 * @returns {{ key: string, monthIso: string, items: object[] }[]}
 */
export function groupBookingsByMonth(bookings) {
  const groups = [];
  const byKey = new Map();
  for (const booking of bookings ?? []) {
    const dayIso = salonDateOf(booking.startsAt) ?? "";
    const key = dayIso.slice(0, 7) || "unknown";
    let group = byKey.get(key);
    if (!group) {
      group = { key, monthIso: key === "unknown" ? "" : `${key}-01`, items: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(booking);
  }
  return groups;
}

/** Refund tiers shown next to cancelling (the server's preview stays the source of truth). */
export const REFUND_TIERS = [
  { id: "full", when: ["24h+ before", "24 గంటల ముందు"], refund: ["100% back", "100% తిరిగి"], tone: "bg-success/12 text-ink-success" },
  { id: "half", when: ["30 min to 24h before", "30 నిమిషాల నుంచి 24 గంటల ముందు"], refund: ["50% back", "50% తిరిగి"], tone: "bg-warning/14 text-ink-warning" },
  { id: "none", when: ["Under 30 min", "30 నిమిషాల లోపు"], refund: ["No refund", "రీఫండ్ లేదు"], tone: "bg-destructive/12 text-ink-destructive" },
];
