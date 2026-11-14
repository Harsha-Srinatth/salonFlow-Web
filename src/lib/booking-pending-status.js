import { addDaysIso, salonDateOf, salonDayStartMs } from "@/lib/salon-date";

export function normalizeBookingStatus(status) {
  return `${status ?? ""}`.trim().toUpperCase();
}

/**
 * When the server closes a STARTED booking on its own: the salon's next midnight after it started
 * (bn findOverdueStartedBookingsForAutoComplete). This used the device's midnight, which differs
 * whenever the device isn't on salon time.
 */
export function getAutoCompleteAtMs(booking) {
  const ref = booking?.actualStartAt ?? booking?.startsAt;
  if (!ref) return 0;
  return salonDayStartMs(addDaysIso(salonDateOf(ref), 1));
}

/** Planned end of the service: when it started (or was booked) plus its duration. */
export function getPlannedEndMs(booking) {
  const ref = booking?.actualStartAt ?? booking?.startsAt;
  if (!ref) return 0;
  return new Date(ref).getTime() + Number(booking?.durationMinutes ?? 0) * 60000;
}

/**
 * A STARTED booking past its planned end that the stylist hasn't finished: it is waiting for the
 * server to close it at midnight. This used to be true for every in-service booking all day, which
 * showed a many-hours "wraps up in" countdown during normal services and hid the stylist's
 * over-time warning.
 */
export function isStartedPendingAutoComplete(booking, nowMs = Date.now()) {
  if (normalizeBookingStatus(booking?.status) !== "STARTED") return false;
  return nowMs > getPlannedEndMs(booking) && nowMs < getAutoCompleteAtMs(booking);
}

export function getBookingDisplayStatus(booking) {
  if (isStartedPendingAutoComplete(booking)) return "Pending";
  if (normalizeBookingStatus(booking?.status) === "NO-SHOW") return "Client did not visit";
  return `${booking?.status ?? ""}`.trim() || "PENDING";
}

export function isNoShowBooking(booking) {
  return normalizeBookingStatus(booking?.status) === "NO-SHOW";
}

export function getPendingAutoCompleteCountdownMs(booking, nowMs = Date.now()) {
  return getAutoCompleteAtMs(booking) - nowMs;
}

export function formatCountdownMs(remainMs) {
  const abs = Math.max(0, Math.abs(remainMs));
  const hours = Math.floor(abs / 3600000);
  const mins = Math.floor((abs % 3600000) / 60000);
  const secs = Math.floor((abs % 60000) / 1000);
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
