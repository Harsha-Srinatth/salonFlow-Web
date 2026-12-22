import { motion, useReducedMotion } from "motion/react";
import { CalendarDots, CalendarPlus, Clock, NavigationArrow, Phone, Prohibit, Receipt, UserCircle, Wallet } from "@phosphor-icons/react";
import { StatusChip } from "@/components/kit";
import { UserCountdown } from "@/components/kit-extra/user-countdown";
import { interaction, spring } from "@/components/motion/presets";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { formatAddress, telHref, useBusinessInfo } from "@/lib/business-info";
import { directionsHref, downloadBookingIcs } from "@/lib/calendar-file";
import { formatMoney } from "@/lib/format";
import { notify } from "@/lib/notify";
import { salonDateOf, salonRelativeDayLabel, salonTimeLabel } from "@/lib/salon-date";
import { cn } from "@/lib/utils";

const english = (en) => en;
const tile =
  "relative flex min-h-[4.5rem] w-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl bg-white/10 px-1 py-2.5 text-center text-caption font-semibold leading-tight text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/18";

/** Icon over a short label: the visit shortcuts people reach for (calendar, map, call, details). */
function Shortcut({ icon: Icon, label, href, onClick }) {
  const reduce = useReducedMotion();
  const body = (
    <>
      <Icon className="size-5" aria-hidden />
      <span className="line-clamp-2 w-full break-words">{label}</span>
    </>
  );
  return (
    <motion.div whileTap={reduce ? undefined : interaction.press} className="min-w-0">
      {href ? (
        <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className={tile}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={tile}>
          {body}
        </button>
      )}
    </motion.div>
  );
}

/**
 * The customer's next visit as the bookings screen's one lacquer hero: when, who, a live countdown,
 * one-tap shortcuts (calendar with the salon address, directions, call, details) and Change / Cancel.
 * @param {{ booking: object, text?: (en: string, te: string) => string, canChange?: boolean, onChange?: Function, onCancel?: Function, onDetails?: Function, className?: string }} props
 */
export function UserVisitsNextHero({ booking, text = english, canChange = false, onChange, onCancel, onDetails, className }) {
  const reduce = useReducedMotion();
  const { info } = useBusinessInfo();
  const profile = info?.profile;
  const address = formatAddress(profile);
  const phone = profile?.phone;
  const status = normalizeBookingStatus(booking.status);
  const inService = status === "STARTED";
  const dayIso = salonDateOf(booking.startsAt);

  const shortcuts = [
    !inService && {
      id: "calendar",
      icon: CalendarPlus,
      label: text("Calendar", "క్యాలెండర్"),
      onClick: () => {
        if (downloadBookingIcs(booking, { location: address, salonName: profile?.businessName || "Sahasra" })) {
          notify.success(text("Calendar file ready", "క్యాలెండర్ ఫైల్ సిద్ధం"), { description: text("Open it to add the visit to your calendar.", "దాన్ని తెరిచి మీ క్యాలెండర్‌లో చేర్చండి.") });
        }
      },
    },
    address && { id: "map", icon: NavigationArrow, label: text("Directions", "దారి చూపు"), href: directionsHref(address) },
    phone && { id: "call", icon: Phone, label: text("Call salon", "కాల్ చేయండి"), href: telHref(phone) },
    { id: "details", icon: Receipt, label: text("Details", "వివరాలు"), onClick: () => onDetails?.(booking) },
  ].filter(Boolean);

  return (
    <motion.section
      aria-label={text("Your next visit", "మీ తదుపరి విజిట్")}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.soft}
      className={cn("surface-lacquer relative overflow-hidden rounded-card p-5 text-white sm:p-7", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-caption font-semibold text-white/75">
          <span className="relative grid size-2">
            <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-emerald-300" />
            <span className="relative size-2 rounded-full bg-emerald-300" />
          </span>
          {inService ? text("Happening now", "ఇప్పుడు జరుగుతోంది") : text("Your next visit", "మీ తదుపరి విజిట్")}
        </p>
        <StatusChip status={booking.status} booking={booking} audience="customer" size="sm" className="bg-white/15 text-white ring-1 ring-inset ring-white/25" />
      </div>

      <h2 className="mt-3 line-clamp-2 font-display text-[1.625rem] leading-[1.15] sm:text-[2rem]">{booking.service}</h2>
      {status === "PENDING" ? <p className="mt-1 text-caption text-white/75">{text("The salon will confirm it soon.", "సెలూన్ త్వరలో కన్ఫర్మ్ చేస్తుంది.")}</p> : null}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 space-y-1.5 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <Clock className="size-4 shrink-0 text-white/70" aria-hidden />
            {salonRelativeDayLabel(dayIso)}, {salonTimeLabel(booking.startsAt)}
          </p>
          <p className="flex items-center gap-2 text-white/85">
            <UserCircle className="size-4 shrink-0 text-white/70" aria-hidden />
            <span className="truncate">{booking.stylistName ?? text("We'll assign a stylist", "స్టైలిస్ట్‌ని మేమే చూస్తాం")}</span>
          </p>
          <p className="flex items-center gap-2 text-white/85">
            <Wallet className="size-4 shrink-0 text-white/70" aria-hidden />
            <span className="tabular-nums">{formatMoney(booking.payableAmount ?? 0)}</span>
          </p>
        </div>
        {inService ? (
          <p className="font-display text-[1.375rem] leading-tight">{text("Enjoy your visit", "మీ సర్వీస్‌ని ఆస్వాదించండి")}</p>
        ) : (
          <UserCountdown to={booking.startsAt} doneLabel={text("Now", "ఇప్పుడే")} className="text-[1.75rem]" />
        )}
      </div>

      <div className={cn("mt-5 grid gap-2", shortcuts.length >= 4 ? "grid-cols-4" : shortcuts.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {shortcuts.map(({ id, ...item }) => (
          <Shortcut key={id} {...item} />
        ))}
      </div>

      {canChange ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={reduce ? undefined : interaction.press}
            onClick={() => onChange?.(booking)}
            className="shine inline-flex h-12 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[hsl(var(--lacquer-base))]"
          >
            <CalendarDots className="size-4" aria-hidden /> {text("Change time", "టైమ్ మార్చండి")}
          </motion.button>
          <button
            type="button"
            onClick={() => onCancel?.(booking)}
            className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Prohibit className="size-4" aria-hidden /> {text("Cancel visit", "విజిట్ రద్దు చేయండి")}
          </button>
        </div>
      ) : null}
    </motion.section>
  );
}
