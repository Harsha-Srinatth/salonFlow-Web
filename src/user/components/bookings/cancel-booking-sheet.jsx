import { motion, useReducedMotion } from "motion/react";
import { Prohibit as Ban, CalendarDots as CalendarClock, CalendarDots as CalendarSync, Clock, ShieldWarning as ShieldAlert, ArrowUUpLeft as Undo2 } from "@phosphor-icons/react";
import { ResponsiveModal, SlideToConfirm } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { spring } from "@/components/motion/presets";
import { formatMoney } from "@/lib/format";
import { formatSalonDateTime } from "@/lib/salon-date";
import { cn } from "@/lib/utils";
import { useCustomerText } from "../../portal/user-frame-context";
import { REFUND_TIERS } from "../../lib/bookings";

const money = (n) => formatMoney(n);

/** How much comes back, by how early the visit is cancelled. */
export function RefundTiers({ className }) {
  const text = useCustomerText();
  return (
    <ul className={cn("grid gap-2 sm:grid-cols-3", className)}>
      {REFUND_TIERS.map((tier) => (
        <li key={tier.id} className="surface-well flex items-center justify-between gap-3 rounded-2xl p-3">
          <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
            <Clock className="size-4 shrink-0 text-ink-neutral" aria-hidden /> {text(...tier.when)}
          </span>
          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-micro font-bold", tier.tone)}>{text(...tier.refund)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Cancel (or "reschedule" = cancel, then rebook the same services) with the server's refund
 * preview front and centre, and the refund rules under it. Confirming is a deliberate slide.
 */
export function CancelBookingSheet({ open, onOpenChange, mode = "cancel", loading, preview, booking, onConfirm }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const reschedule = mode === "reschedule";
  const canCancel = Boolean(preview?.canCancel);
  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={reschedule ? text("Change time", "టైమ్ మార్చండి") : text("Cancel visit", "విజిట్ రద్దు")}
      description={reschedule ? text("We cancel this visit, then you pick a new time.", "ఈ విజిట్‌ని రద్దు చేసి, మీరు కొత్త టైమ్ ఎంచుకుంటారు.") : undefined}
      icon={reschedule ? CalendarSync : Ban}
      tone={reschedule ? "primary" : "destructive"}
      size="sm"
      footer={
        <div className="w-full">
          <SlideToConfirm
            tone={reschedule ? "primary" : "danger"}
            disabled={loading || !canCancel}
            label={reschedule ? text("Slide to cancel and rebook", "స్లైడ్ చేసి రీబుక్ చేయండి") : text("Slide to cancel", "రద్దుకు స్లైడ్ చేయండి")}
            confirmedLabel={text("Cancelled", "రద్దయింది")}
            resetAfter={null}
            onConfirm={onConfirm}
          />
          <button type="button" onClick={() => onOpenChange(false)} className="mt-2 h-11 w-full rounded-full text-sm font-semibold text-ink-neutral hover:bg-muted">
            {text("Keep my visit", "విజిట్ ఉంచండి")}
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="space-y-3" aria-label="Loading refund">
          <SkeletonShimmer className="h-16 rounded-2xl" />
          <SkeletonShimmer className="h-28 rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-3">
          {booking ? (
            <div className="surface-well flex items-center gap-3 rounded-2xl p-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-portal shadow-soft">
                <CalendarClock className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{booking.service}</span>
                <span className="block text-caption text-ink-neutral">{formatSalonDateTime(booking.startsAt)}</span>
              </span>
            </div>
          ) : null}
          {canCancel ? (
            <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring.soft} className="rounded-2xl bg-success/10 p-4 shadow-[inset_0_0_0_1px_hsl(var(--success)/0.25)]">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-success">
                <Undo2 className="size-4" aria-hidden /> {preview.tierLabel}
              </p>
              <p className="mt-1 flex items-baseline gap-2">
                <AnimatedCounter value={Number(preview.refundAmount ?? 0)} format={money} className="font-display text-display-lg leading-none" />
                <span className="text-sm font-semibold text-ink-neutral">
                  {text("back", "తిరిగి వస్తుంది")}, <span className="tabular-nums">{preview.refundPercent}%</span>
                </span>
              </p>
              {Number(preview.retainedAmount ?? 0) > 0 ? (
                <p className="mt-1.5 text-caption text-ink-neutral">
                  {money(preview.retainedAmount)} {text("not refundable", "తిరిగి రాదు")}
                </p>
              ) : null}
            </motion.div>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl bg-destructive/12 p-4 text-sm font-semibold text-ink-destructive">
              <ShieldAlert className="size-5 shrink-0" aria-hidden />
              {preview?.reason ?? text("This visit can't be cancelled now.", "ఈ విజిట్‌ని ఇప్పుడు రద్దు చేయలేం.")}
            </p>
          )}
          <div>
            <p className="mb-2 text-caption font-semibold text-ink-neutral">{text("Refund rules", "రీఫండ్ నియమాలు")}</p>
            <RefundTiers className="sm:grid-cols-1" />
          </div>
        </div>
      )}
    </ResponsiveModal>
  );
}
