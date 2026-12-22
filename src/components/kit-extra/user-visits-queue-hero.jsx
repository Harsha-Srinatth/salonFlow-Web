import { motion, useReducedMotion } from "motion/react";
import { BellRinging, Clock, Coffee, PersonSimpleWalk, Scissors, Sparkle, UserCircle, Warning } from "@phosphor-icons/react";
import { UserNumber } from "@/components/kit-extra/user-number";
import { spring } from "@/components/motion/presets";
import { formatClockTime, formatWaitLabel } from "@/lib/queue-utils";
import { cn } from "@/lib/utils";

const english = (en) => en;
/** "Head over now" once one person or fewer is ahead, or within this many minutes. */
const SOON_MINUTES = 10;
const MAX_DOTS = 8;

/**
 * The customer's live queue ticket as the screen's one lacquer hero: how many people are ahead,
 * about how long, a little line from the chair to "You", and one plain instruction for right now.
 * @param {{ entry: object, text?: (en: string, te: string) => string, className?: string }} props
 */
export function UserVisitsQueueHero({ entry, text = english, className }) {
  const reduce = useReducedMotion();
  const inService = entry.status === "STARTED";
  const ahead = Math.max(0, Number(entry.peopleAhead ?? 0));
  const wait = Number(inService ? entry.remainingMinutes : entry.waitMinutes);
  const at = formatClockTime(inService ? entry.expectedEndAt : entry.expectedStartAt);
  const hasAt = Boolean(at) && at !== "—";
  const stage = inService ? "chair" : ahead <= 1 || (Number.isFinite(wait) && wait <= SOON_MINUTES) ? "soon" : Number.isFinite(wait) && wait <= 30 ? "ready" : "relax";

  const now = {
    chair: { icon: Sparkle, title: text("Relax, you're being looked after", "రిలాక్స్ అవ్వండి, మీ సర్వీస్ జరుగుతోంది"), note: hasAt ? text(`Done around ${at}`, `సుమారు ${at}కి పూర్తవుతుంది`) : null },
    soon: { icon: BellRinging, title: text("Head to the salon now", "ఇప్పుడే సెలూన్‌కి రండి"), note: text("Your turn is close", "మీ వంతు దగ్గరలో ఉంది") },
    ready: { icon: PersonSimpleWalk, title: text("Start getting ready", "రెడీ అవ్వడం మొదలుపెట్టండి"), note: hasAt ? text(`Be at the salon by ${at}`, `${at} లోపు సెలూన్‌కి రండి`) : null },
    relax: { icon: Coffee, title: text("No rush, relax", "తొందర లేదు, రిలాక్స్ అవ్వండి"), note: text("We'll alert you when your turn is close", "మీ వంతు దగ్గరకు వచ్చాక తెలియజేస్తాం") },
  }[stage];
  const NowIcon = now.icon;

  const waitLine = !Number.isFinite(wait)
    ? null
    : wait <= 0
      ? text("Starting any minute", "ఏ నిమిషమైనా మొదలవుతుంది")
      : inService
        ? text(`About ${formatWaitLabel(wait)} left`, `ఇంకా సుమారు ${formatWaitLabel(wait)}`)
        : text(`About ${formatWaitLabel(wait)} wait${hasAt ? `, around ${at}` : ""}`, `సుమారు ${formatWaitLabel(wait)} వెయిటింగ్${hasAt ? `, ${at}కి` : ""}`);

  return (
    <motion.section
      aria-label={text("Your place in line", "లైన్‌లో మీ స్థానం")}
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
          {inService ? text("You're in the chair", "మీ సర్వీస్ జరుగుతోంది") : text("You're in line", "మీరు లైన్‌లో ఉన్నారు")}
        </p>
        {entry.ticket ? (
          <span className="rounded-full bg-white/12 px-2.5 py-1 text-caption font-semibold">
            {text("Ticket", "టికెట్")} <span className="tabular-nums">#{entry.ticket}</span>
          </span>
        ) : null}
      </div>

      <div className="mt-3" aria-live="polite" aria-atomic="true">
        {inService ? (
          <p className="font-display text-[2.25rem] leading-none sm:text-[2.75rem]">{text("It's your turn", "ఇది మీ వంతు")}</p>
        ) : ahead === 0 ? (
          <p className="font-display text-[2.25rem] leading-none sm:text-[2.75rem]">{text("You're next", "తర్వాత మీరే")}</p>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-3">
            <UserNumber value={ahead} className="text-[4rem] leading-none" />
            <span className="text-lg font-semibold text-white/85">{ahead === 1 ? text("person ahead of you", "వ్యక్తి మీ ముందున్నారు") : text("people ahead of you", "మంది మీ ముందున్నారు")}</span>
          </p>
        )}
        {waitLine ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-white/85">
            <Clock className="size-4 shrink-0 text-white/70" aria-hidden /> {waitLine}
          </p>
        ) : null}
      </div>

      {!inService ? (
        <div className="mt-5 flex items-center gap-1.5" aria-hidden>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/15">
            <Scissors className="size-4" />
          </span>
          <span className="h-px w-3 bg-white/30" />
          {Array.from({ length: Math.min(ahead, MAX_DOTS) }, (_, i) => (
            <motion.span key={i} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring.bouncy, delay: i * 0.04 }} className="size-2.5 shrink-0 rounded-full bg-white/40" />
          ))}
          {ahead > MAX_DOTS ? <span className="text-micro font-semibold text-white/70 tabular-nums">+{ahead - MAX_DOTS}</span> : null}
          <span className="ml-1 inline-flex h-7 shrink-0 items-center rounded-full bg-white px-2.5 text-micro font-bold text-[hsl(var(--lacquer-base))]">{text("You", "మీరు")}</span>
        </div>
      ) : null}

      <div
        role="status"
        className={cn("mt-5 flex items-center gap-3 rounded-2xl p-3.5", stage === "soon" ? "bg-white text-[hsl(var(--lacquer-base))]" : "bg-white/10 ring-1 ring-inset ring-white/20")}
      >
        <span className={cn("relative grid size-11 shrink-0 place-items-center rounded-full", stage === "soon" ? "bg-success text-success-foreground" : "bg-white/15")}>
          {stage === "soon" ? <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-success/50" /> : null}
          <NowIcon className="relative size-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-[1.125rem] leading-snug">{now.title}</span>
          {now.note ? <span className="block text-caption opacity-80">{now.note}</span> : null}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/85">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Scissors className="size-4 shrink-0 text-white/70" aria-hidden /> <span className="truncate">{entry.serviceName}</span>
        </span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <UserCircle className="size-4 shrink-0 text-white/70" aria-hidden /> <span className="truncate">{entry.stylistName ?? text("Stylist being assigned", "స్టైలిస్ట్‌ని కేటాయిస్తున్నాం")}</span>
        </span>
      </div>
      {entry.delayMinutes > 0 ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-caption font-semibold">
          <Warning className="size-3.5" aria-hidden /> {text(`Running ${formatWaitLabel(entry.delayMinutes)} late`, `${formatWaitLabel(entry.delayMinutes)} ఆలస్యం`)}
        </p>
      ) : null}
      <p className="mt-3 text-micro text-white/60">{text("Times are estimates and may change.", "సమయాలు అంచనా మాత్రమే, మారవచ్చు.")}</p>
    </motion.section>
  );
}
