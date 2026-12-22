import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Prohibit as Ban, CalendarPlus, CalendarDots as CalendarSync, CaretRight, Clock, ArrowCounterClockwise as RotateCcw, ShieldWarning as ShieldAlert, Star, UserCircle as UserRound, Wallet } from "@phosphor-icons/react";
import { Rating, StatusChip } from "@/components/kit";
import { BrandDots } from "@/components/kit/brand-loader";
import { interaction, spring } from "@/components/motion/presets";
import { formatMoney } from "@/lib/format";
import { formatIsoDate, salonDateOf, salonTimeLabel } from "@/lib/salon-date";
import { formatCountdownMs, getPendingAutoCompleteCountdownMs, isNoShowBooking, isStartedPendingAutoComplete, normalizeBookingStatus } from "@/lib/booking-pending-status";
import { cn } from "@/lib/utils";
import { downloadBookingIcs } from "@/lib/calendar-file";
import { formatAddress, useBusinessInfo } from "@/lib/business-info";
import { notify } from "@/lib/notify";
import { useCustomerText } from "../../portal/user-frame-context";
import { canCancelBooking, canReviewBooking } from "../../lib/bookings";

function Action({ icon: Icon, children, onClick, tone, label }) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      whileTap={reduce ? undefined : interaction.press}
      onClick={onClick}
      aria-label={label}
      className={cn(
        "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors",
        tone === "danger" ? "text-ink-destructive hover:bg-destructive/10" : tone === "primary" ? "bg-portal text-portal-foreground shadow-soft" : "surface-well hover:bg-muted"
      )}
    >
      <Icon className="size-4" aria-hidden />
      {children}
    </motion.button>
  );
}

/**
 * Ticks by itself, so only a card that is actually counting down re-renders each second
 * (the page used to re-render every card, every second).
 */
function AutoCompleteCountdown({ booking }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return formatCountdownMs(getPendingAutoCompleteCountdownMs(booking, now));
}

/**
 * One booking as a slim card: date tile, details, status and one clear action
 * (upcoming: Change, past: Book again + Rate). The whole card opens Details (bill, remove).
 */
export function BookingCard({ booking, index, feedback, onInvoice, onReview, onViewReview, onCancel, onReschedule, onRebook, reviewedRef }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const { info } = useBusinessInfo();
  const status = normalizeBookingStatus(booking.status);
  const dayIso = salonDateOf(booking.startsAt);
  const pendingAuto = isStartedPendingAutoComplete(booking);
  const upcoming = ["PENDING", "CONFIRMED", "STARTED"].includes(status);

  return (
    <motion.li
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: -40, transition: { duration: 0.2 } }}
      transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(index, 10) * 0.05 }}
      className="list-none"
    >
      <div className="surface-card surface-card-hover relative space-y-3.5 rounded-card p-4 sm:p-5">
        {/* The whole card opens the visit's details; its own buttons sit above this. */}
        <button type="button" className="card-hit" aria-label={text(`${booking.service}: see details`, `${booking.service}: వివరాలు చూడండి`)} onClick={() => onInvoice(booking)} />
        <div className="pointer-events-none relative z-[1] flex items-start gap-3.5">
          <div className="surface-well grid w-14 shrink-0 place-items-center gap-0.5 rounded-[18px] py-2 text-foreground">
            <span className="text-micro font-semibold text-ink-neutral">{formatIsoDate(dayIso, { month: "short" })}</span>
            <span className="font-display text-[1.5rem] leading-none tabular-nums">{formatIsoDate(dayIso, { day: "numeric" })}</span>
            <span className="text-micro text-ink-neutral">{formatIsoDate(dayIso, { weekday: "short" })}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="line-clamp-2 font-display text-[1.125rem] leading-snug">{booking.service}</p>
              <StatusChip status={booking.status} booking={booking} audience="customer" size="sm" className="mt-0.5 shrink-0" />
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-neutral">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden /> {salonTimeLabel(booking.startsAt)}
              </span>
              <span className="inline-flex min-w-0 items-center gap-1">
                <UserRound className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{booking.stylistName ?? text("Stylist to be assigned", "స్టైలిస్ట్‌ని త్వరలో చెబుతాం")}</span>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-foreground tabular-nums">
                <Wallet className="size-3.5 text-ink-neutral" aria-hidden /> {formatMoney(booking.payableAmount ?? 0)}
              </span>
            </p>
          </div>
        </div>

        {pendingAuto ? (
          <p className="pointer-events-none relative z-[1] flex items-center gap-2 rounded-2xl bg-info/12 px-3 py-2 text-sm font-semibold text-ink-info">
            <BrandDots size={4} /> {text("Wraps up in", "ముగియడానికి ఇంకా")} <AutoCompleteCountdown booking={booking} />
          </p>
        ) : null}
        {isNoShowBooking(booking) ? (
          <p className="pointer-events-none relative z-[1] flex items-center gap-2 rounded-2xl bg-plum/12 px-3 py-2 text-sm font-semibold text-ink-plum">
            <ShieldAlert className="size-4 shrink-0" aria-hidden /> {text("Missed visit, no refund", "విజిట్ మిస్ అయింది, రీఫండ్ లేదు")}
          </p>
        ) : null}

        <div className="pointer-events-none relative z-[1] flex flex-wrap items-center gap-2 [&>button]:pointer-events-auto [&>div]:pointer-events-auto">
          {!upcoming && onRebook ? (
            <Action icon={RotateCcw} tone="primary" onClick={() => onRebook(booking)}>
              {text("Book again", "మళ్లీ బుక్ చేయండి")}
            </Action>
          ) : null}
          {canReviewBooking(booking) ? (
            feedback ? (
              <button
                type="button"
                ref={reviewedRef}
                onClick={() => onViewReview?.(booking)}
                aria-label={feedback.adminResponse ? text("Your review, the salon replied", "మీ రివ్యూ, సెలూన్ జవాబు ఇచ్చింది") : text("Your review", "మీ రివ్యూ")}
                className="relative inline-flex h-11 items-center gap-2 rounded-full bg-gold/12 px-3 transition-colors hover:bg-gold/20"
              >
                <Rating value={feedback.rating} size="sm" label={text("Your rating", "మీ రేటింగ్")} />
                {feedback.adminResponse ? (
                  <span className="inline-flex h-6 items-center rounded-full bg-portal px-2 text-micro font-semibold text-portal-foreground">{text("Reply", "జవాబు")}</span>
                ) : null}
              </button>
            ) : (
              <Action icon={Star} onClick={() => onReview(booking)}>
                {text("Rate visit", "రేటింగ్ ఇవ్వండి")}
              </Action>
            )
          ) : null}
          {canCancelBooking(booking) ? (
            <>
              <Action
                icon={CalendarPlus}
                label={text("Add to calendar", "క్యాలెండర్‌లో చేర్చండి")}
                onClick={() => {
                  if (downloadBookingIcs(booking, { location: formatAddress(info?.profile), salonName: info?.profile?.businessName || "Sahasra" })) {
                    notify.success(text("Calendar file ready", "క్యాలెండర్ ఫైల్ సిద్ధం"), { description: text("Open it to add the visit to your calendar.", "దాన్ని తెరిచి మీ క్యాలెండర్‌లో చేర్చండి.") });
                  }
                }}
              />
              <Action icon={CalendarSync} onClick={() => onReschedule(booking)}>
                {text("Change", "మార్చండి")}
              </Action>
              <Action icon={Ban} tone="danger" onClick={() => onCancel(booking)}>
                {text("Cancel", "రద్దు")}
              </Action>
            </>
          ) : null}
          <CaretRight className="ml-auto size-4 text-ink-neutral" aria-hidden />
        </div>
      </div>
    </motion.li>
  );
}
