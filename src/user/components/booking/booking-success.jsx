import { motion, useReducedMotion } from "motion/react";
import { CalendarCheck as CalendarCheck2, CalendarPlus, Clock, Gift, ShareNetwork as Share2, ShieldCheck, Storefront } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "@/components/kit";
import { fireConfetti } from "@/components/motion/confetti-burst";
import { SuccessBurst } from "@/components/motion/success-burst";
import { haptic, interaction, spring } from "@/components/motion/presets";
import { describeCancellationWindows } from "@/lib/cancellation-policy";
import { formatMoney } from "@/lib/format";
import { salonDateOf, salonRelativeDayLabel, salonTimeLabel } from "@/lib/salon-date";
import { iconForService } from "@/lib/service-icons";
import { notify } from "@/lib/notify";
import { useCustomerText } from "../../portal/user-frame-context";

const icsStamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsEscape = (value) => `${value ?? ""}`.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

/** Builds a calendar file in the browser (no server) so the visit lands in the phone's calendar. */
function downloadCalendarFile({ startsAt, endsAt, services, stylist }) {
  const end = endsAt || new Date(Date.parse(startsAt) + 60 * 60_000).toISOString();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sahasra//Booking//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${icsStamp(startsAt)}-${Math.random().toString(36).slice(2)}@sahasra`,
    `DTSTAMP:${icsStamp(new Date().toISOString())}`,
    `DTSTART:${icsStamp(startsAt)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(`Sahasra salon: ${(services ?? []).join(", ") || "Visit"}`)}`,
    stylist ? `DESCRIPTION:${icsEscape(`With ${stylist}`)}` : null,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Salon visit in 1 hour",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sahasra-booking.ics";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Ticket perforation: a dashed rule with two notches cut out of the card edges. */
function Perforation() {
  return (
    <div aria-hidden className="relative -mx-5 my-5 sm:-mx-6">
      <span className="absolute top-1/2 -left-3 size-6 -translate-y-1/2 rounded-full bg-background" />
      <span className="absolute top-1/2 -right-3 size-6 -translate-y-1/2 rounded-full bg-background" />
      <div className="mx-6 border-t-2 border-dashed border-white/25" />
    </div>
  );
}

/**
 * Shown once the backend confirms the booking: a lacquer "ticket" (day, time, done-by, stylist),
 * what was booked, what happens next, and add-to-calendar.
 */
export function BookingSuccess({ booked, onBookAnother, onInvite, canInvite }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const ref = useRef(null);

  useEffect(() => {
    haptic("success");
    if (!reduce) void fireConfetti({ element: ref.current, particleCount: 110, spread: 85 });
    // Once per success screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const item = (i) => ({ initial: reduce ? false : { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { ...spring.soft, delay: reduce ? 0 : 0.25 + i * 0.07 } });
  const day = booked.startsAt ? salonRelativeDayLabel(salonDateOf(booked.startsAt)) : "";
  const time = booked.startsAt ? salonTimeLabel(booked.startsAt) : "";
  const doneBy = booked.endsAt ? salonTimeLabel(booked.endsAt) : "";
  const cancellation = booked.startsAt ? describeCancellationWindows(booked.startsAt) : null;
  const refundNote = cancellation && cancellation.current !== "NONE" ? cancellation.tiers.find((tier) => tier.key === cancellation.current)?.when : null;
  const services = booked.serviceItems?.length ? booked.serviceItems : (booked.services ?? []).map((name) => ({ name }));

  const addToCalendar = () => {
    try {
      downloadCalendarFile({ startsAt: booked.startsAt, endsAt: booked.endsAt, services: booked.services, stylist: booked.stylist });
      notify.success(text("Calendar file ready", "క్యాలెండర్ ఫైల్ సిద్ధం"), { description: text("Open it to save your visit.", "దాన్ని తెరిచి మీ విజిట్ సేవ్ చేయండి.") });
    } catch (err) {
      notify.error(err);
    }
  };

  const nextSteps = [
    { id: "arrive", icon: Storefront, label: text("Arrive 5 to 10 minutes early", "5-10 నిమిషాలు ముందే రండి") },
    refundNote ? { id: "refund", icon: ShieldCheck, label: refundNote } : null,
    { id: "manage", icon: CalendarCheck2, label: text("Change or cancel in My bookings", "మార్చాలన్నా, క్యాన్సిల్ చేయాలన్నా నా బుకింగ్‌లలో చేయండి") },
  ].filter(Boolean);

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 py-2">
      <div ref={ref} className="surface-lacquer relative isolate overflow-hidden rounded-card px-5 pt-8 pb-6 text-center text-white sm:px-6">
        <SuccessBurst size={84} label={text("Booking confirmed", "బుకింగ్ అయింది")} className="relative z-[2] mx-auto" />
        <motion.h2 {...item(0)} className="relative z-[2] mt-3 font-display text-display-lg leading-tight">
          {text("You're booked!", "మీ బుకింగ్ అయింది!")}
        </motion.h2>
        <motion.p {...item(1)} className="relative z-[2] mt-1 text-sm text-white/75">
          {text("See you soon at Sahasra", "త్వరలో సహస్రలో కలుద్దాం")}
        </motion.p>
        {booked.startsAt ? (
          <>
            <Perforation />
            <motion.div {...item(2)} className="relative z-[2] grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/12">
                <p className="text-micro font-semibold text-white/65">{text("Day", "రోజు")}</p>
                <p className="mt-0.5 font-display text-xl leading-tight">{day}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/12">
                <p className="text-micro font-semibold text-white/65">{text("Time", "టైమ్")}</p>
                <p className="mt-0.5 text-xl leading-tight font-semibold tabular-nums">{time}</p>
                {doneBy ? <p className="text-micro text-white/70 tabular-nums">{text(`Done by ${doneBy}`, `${doneBy}కి పూర్తి`)}</p> : null}
              </div>
              {booked.stylist ? (
                <div className="col-span-2 flex items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/12">
                  <Avatar name={booked.stylist} size="sm" />
                  <span className="min-w-0">
                    <span className="block text-micro font-semibold text-white/65">{text("Your stylist", "మీ స్టైలిస్ట్")}</span>
                    <span className="block truncate font-semibold">{booked.stylist}</span>
                  </span>
                </div>
              ) : null}
            </motion.div>
          </>
        ) : null}
      </div>

      {services.length ? (
        <motion.ul {...item(3)} className="surface-card w-full space-y-2 rounded-card p-4 text-left">
          {services.map((service) => {
            const Icon = iconForService(service);
            return (
              <li key={service.name} className="flex items-center gap-3 text-sm font-medium">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-portal/12 text-portal">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">{service.name}</span>
              </li>
            );
          })}
          {booked.amount > 0 ? (
            <li className="flex justify-between border-t border-dashed border-border pt-2 text-sm font-semibold">
              <span>{text("Paid", "చెల్లించారు")}</span>
              <span className="tabular-nums">{formatMoney(booked.amount)}</span>
            </li>
          ) : null}
        </motion.ul>
      ) : null}

      <motion.div {...item(4)} className="surface-card w-full rounded-card p-4">
        <h3 className="section-title mb-2 flex items-center gap-2">
          <Clock className="size-5 text-portal" aria-hidden /> {text("What's next", "తర్వాత ఏంటి")}
        </h3>
        <ul className="space-y-2">
          {nextSteps.map((step) => {
            const Icon = step.icon;
            return (
              <li key={step.id} className="flex items-center gap-3 text-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-portal">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">{step.label}</span>
              </li>
            );
          })}
        </ul>
      </motion.div>

      {canInvite ? (
        <motion.button
          {...item(5)}
          type="button"
          onClick={onInvite}
          whileTap={reduce ? undefined : interaction.press}
          className="shine flex w-full items-center gap-3 rounded-card bg-gold/14 p-4 text-left ring-1 ring-inset ring-gold/35"
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold/25 text-ink-warning">
            <Gift className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{text("Invite a friend", "స్నేహితులకు లింక్ పంపండి")}</span>
            <span className="block text-caption text-ink-neutral">{text("You both get rewards", "మీ ఇద్దరికీ గిఫ్టులు వస్తాయి")}</span>
          </span>
          <Share2 className="size-5 text-ink-warning" aria-hidden />
        </motion.button>
      ) : null}

      <motion.div {...item(6)} className="grid w-full gap-3 sm:grid-cols-2">
        <Link to="/user-dashboard/booking-history" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-portal font-semibold text-portal-foreground shadow-glow">
          <CalendarCheck2 className="size-5" aria-hidden /> {text("My bookings", "నా బుకింగ్‌లు")}
        </Link>
        {booked.startsAt ? (
          <button type="button" onClick={addToCalendar} className="surface-card inline-flex h-12 items-center justify-center gap-2 rounded-full font-semibold">
            <CalendarPlus className="size-5 text-portal" aria-hidden /> {text("Add to calendar", "క్యాలెండర్‌లో పెట్టండి")}
          </button>
        ) : null}
      </motion.div>
      <button type="button" onClick={onBookAnother} className="mx-auto inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-portal hover:bg-portal/10">
        {text("Book another visit", "ఇంకో విజిట్ బుక్ చేయండి")}
      </button>
    </div>
  );
}
