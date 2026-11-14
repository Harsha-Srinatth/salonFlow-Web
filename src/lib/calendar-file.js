/**
 * "Add to calendar" for a booking: builds an .ics file (works with Google, Apple and Outlook
 * calendars on phones and desktops) and hands it to the browser. Includes a reminder an hour before.
 */
const pad = (n) => String(n).padStart(2, "0");
const stamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const esc = (text) => `${text ?? ""}`.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function downloadBookingIcs(booking, { location = "", salonName = "Sahasra" } = {}) {
  const start = new Date(booking.startsAt);
  if (Number.isNaN(start.getTime())) return false;
  const minutes = Number(booking.durationMinutes ?? booking.duration ?? 60) || 60;
  const end = new Date(start.getTime() + minutes * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sahasra//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${booking.id}@sahasra`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`${booking.service ?? "Salon visit"} at ${salonName}`)}`,
    `DESCRIPTION:${esc(booking.stylistName ? `With ${booking.stylistName}.` : "Your salon visit.")}`,
    location ? `LOCATION:${esc(location)}` : "",
    "BEGIN:VALARM",
    "TRIGGER:-PT60M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(`${booking.service ?? "Salon visit"} in an hour`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sahasra-visit.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export const directionsHref = (address) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
