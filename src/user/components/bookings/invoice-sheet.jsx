import { CalendarDots as CalendarClock, DownloadSimple as Download, Receipt as ReceiptText, Trash, UserCircle as UserRound } from "@phosphor-icons/react";
import { ResponsiveModal, StatusChip } from "@/components/kit";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { formatMoney } from "@/lib/format";
import { formatSalonDateTime } from "@/lib/salon-date";
import { toApiUrl } from "@/lib/api-base";
import { useCustomerText } from "../../portal/user-frame-context";
import { UPCOMING_STATUSES } from "../../lib/bookings";

/**
 * Visit details / bill: the booking's billed figures at a glance plus the server-generated PDF
 * (GET /api/customer/bookings/:id/invoice.pdf). Past visits can be removed from history here.
 */
export function InvoiceSheet({ open, onOpenChange, booking, onRemove }) {
  const text = useCustomerText();
  if (!booking) return null;
  const upcoming = UPCOMING_STATUSES.has(normalizeBookingStatus(booking.status));
  const paid = Number(booking.payableAmount ?? 0);
  const discount = Number(booking.discountAmount ?? 0);
  const services = `${booking.service ?? ""}`.split(/,\s*/).filter(Boolean);
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={upcoming ? text("Visit details", "విజిట్ వివరాలు") : text("Bill", "బిల్లు")}
      icon={upcoming ? CalendarClock : ReceiptText}
      size="sm"
      footer={
        <div className="w-full space-y-2">
          <a
            href={toApiUrl(`/api/customer/bookings/${booking.id}/invoice.pdf`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-portal text-sm font-semibold text-portal-foreground shadow-soft hover:shadow-glow"
          >
            <Download className="size-4" aria-hidden /> {text("Download PDF", "PDF డౌన్‌లోడ్")}
          </a>
          {onRemove ? (
            <button type="button" onClick={() => onRemove(booking)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-ink-neutral hover:bg-muted">
              <Trash className="size-4" aria-hidden /> {text("Remove from history", "హిస్టరీ నుంచి తీసేయండి")}
            </button>
          ) : null}
        </div>
      }
    >
      <div className="surface-well relative overflow-hidden rounded-[22px] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <CalendarClock className="size-4 text-portal" aria-hidden /> {formatSalonDateTime(booking.startsAt)}
            </p>
            {booking.stylistName ? (
              <p className="flex items-center gap-2 text-ink-neutral">
                <UserRound className="size-4" aria-hidden /> {booking.stylistName}
              </p>
            ) : null}
          </div>
          <StatusChip status={booking.status} booking={booking} audience="customer" size="sm" />
        </div>
        <ul className="mt-4 space-y-1.5 border-t border-dashed border-border pt-3 text-sm">
          {services.map((name) => (
            <li key={name} className="truncate font-medium">
              {name}
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1.5 border-t border-dashed border-border pt-3 text-sm">
          {discount > 0 ? (
            <div className="flex justify-between text-ink-success">
              <dt>{text("Discount", "డిస్కౌంట్")}</dt>
              <dd className="font-semibold tabular-nums">−{formatMoney(discount)}</dd>
            </div>
          ) : null}
          <div className="flex items-end justify-between">
            <dt className="font-semibold">{text("Amount", "మొత్తం")}</dt>
            <dd className="text-title font-semibold tabular-nums">{formatMoney(paid)}</dd>
          </div>
        </dl>
      </div>
    </ResponsiveModal>
  );
}
