"use client";
import { motion, useReducedMotion } from "motion/react";
import { SealPercent as BadgePercent, CalendarCheck, CaretDown, Check, Clock, ClockCountdown, Crown, Gift, Headset, Prohibit, ShieldCheck, ShieldWarning as ShieldAlert, Star, XCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { BrandLoader, ButtonLoadingMorph, ErrorState, MorphDialog, ResponsiveModal, useAsyncAction } from "@/components/kit";
import { SkeletonCard } from "@/components/motion/skeleton-shimmer";
import { SuccessBurst } from "@/components/motion/success-burst";
import { fireConfetti } from "@/components/motion/confetti-burst";
import { haptic, spring } from "@/components/motion/presets";
import { authedRequest } from "@/lib/payments-api";
import { pollMembershipStatus, runMembershipCheckout } from "@/lib/membership-checkout";
import { formatMoney } from "@/lib/format";
import { formatIsoDate, salonDateOf } from "@/lib/salon-date";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { useCustomerText } from "../portal/user-frame-context";
import { UserLayout } from "../portal/user-layout";
import { fetchMembership } from "../lib/user-api";
import { SectionHeading } from "../components/section-heading";

const PERKS = [
  { icon: BadgePercent, title: "Member prices", te: "మెంబర్ ధరలు" },
  { icon: Gift, title: "Member combos", te: "మెంబర్ కాంబోలు" },
  { icon: Clock, title: "Priority booking", te: "ముందు బుకింగ్" },
  { icon: Headset, title: "VIP support", te: "VIP సహాయం" },
];
/** Whole days until an instant (0 once it has passed). */
const daysUntil = (iso) => {
  const ms = new Date(iso).getTime() - Date.now();
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 86400e3)) : null;
};
const ACTION_LABEL = { BUY: "Get", RENEW: "Renew", UPGRADE: "Upgrade to" };
const formatDate = (value) => (value ? formatIsoDate(salonDateOf(value), { day: "numeric", month: "short", year: "numeric" }) : "");
/** "Basic Membership" -> "Basic" for narrow table headers. */
const shortName = (name = "") => name.replace(/\s*membership$/i, "") || name;
const periodLabel = (plan) => (plan.durationMonths === 1 ? "/month" : plan.durationMonths === 12 ? "/year" : `/${plan.durationMonths} months`);

/** "All free plan benefits" style lines are replaced by "Everything in Free, plus" and the ticks below. */
const isInheritLine = (b) => /^all\b.*\bbenefits?\.?$/i.test(`${b}`.trim());
const ownBenefits = (plan) => (plan?.benefits ?? []).filter((b) => !isInheritLine(b));
const perMonth = (plan) => (plan.durationMonths > 1 ? Math.round(Number(plan.priceAmount ?? 0) / plan.durationMonths) : null);

function PlanCard({ plan, previous, index, isCurrentPlan, isRecommended, expiresAt, disabled, onChoose, className }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const paid = Number(plan.priceAmount ?? 0) > 0;
  const action = plan.purchaseAction;
  const monthly = paid ? perMonth(plan) : null;
  const benefits = ownBenefits(plan);
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.soft, delay: reduce ? 0 : index * 0.07 }}
      className={cn(
        "relative flex flex-col rounded-[24px] p-6 sm:p-7",
        className,
        isRecommended ? "bg-card shadow-[0_0_0_1.5px_hsl(var(--gold)),0_24px_48px_-28px_hsl(var(--shadow-color)/0.45)]" : "surface-card",
        isCurrentPlan && !isRecommended && "shadow-[0_0_0_1.5px_hsl(var(--foreground)/0.7)]"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-title">{shortName(plan.name)}</h3>
          <p className="mt-1 min-h-10 text-sm text-ink-neutral">{plan.tagline}</p>
        </div>
        {isRecommended ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[hsl(var(--lacquer-base))] px-3 py-1 text-caption font-semibold text-white">
            <Star className="size-3.5 text-gold" weight="fill" aria-hidden /> {text("Recommended", "మా సలహా")}
          </span>
        ) : isCurrentPlan ? (
          <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-caption font-semibold">{text("Your plan", "మీ ప్లాన్")}</span>
        ) : null}
      </div>

      <div className="mt-6">
        <p className="flex items-baseline gap-1.5">
          <span className="font-num text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums">{formatMoney(paid ? plan.priceAmount : 0)}</span>
          <span className="text-sm text-ink-neutral">{paid ? periodLabel(plan) : text("forever", "ఎప్పటికీ")}</span>
        </p>
        <p className="mt-1.5 h-5 text-caption text-ink-neutral">{monthly ? text(`About ${formatMoney(monthly)} a month, paid once`, `నెలకు సుమారు ${formatMoney(monthly)}, ఒక్కసారే చెల్లింపు`) : paid ? text("Paid once, no auto-renewal", "ఒక్కసారే చెల్లింపు, ఆటో-రిన్యూ లేదు") : text("No payment needed", "చెల్లించాల్సిన అవసరం లేదు")}</p>
      </div>

      <div className="mt-6">
        {action && onChoose ? (
          <ButtonLoadingMorph variant={isRecommended ? "primary" : "secondary"} fullWidth disabled={disabled} onClick={() => onChoose(plan)}>
            {action === "RENEW" ? text(`Renew ${shortName(plan.name)}`, `${shortName(plan.name)} రిన్యూ చేయండి`) : action === "UPGRADE" ? text(`Upgrade to ${shortName(plan.name)}`, `${shortName(plan.name)}కి మారండి`) : text(`Get ${shortName(plan.name)}`, `${shortName(plan.name)} తీసుకోండి`)}
          </ButtonLoadingMorph>
        ) : (
          <div className="grid h-11 place-items-center rounded-full bg-muted text-sm font-semibold text-ink-neutral">{isCurrentPlan ? (paid && expiresAt ? text(`Active until ${formatDate(expiresAt)}`, `${formatDate(expiresAt)} వరకు ఉంది`) : text("Current plan", "ప్రస్తుత ప్లాన్")) : text("Included", "ఉంది")}</div>
        )}
      </div>

      <div className="mt-6 flex-1 border-t border-border/70 pt-5">
        <p className="mb-3 text-sm font-semibold">{previous ? text(`Everything in ${shortName(previous.name)}, plus`, `${shortName(previous.name)}లో ఉన్నవన్నీ, ఇంకా`) : text("What's included", "ఇందులో ఉన్నవి")}</p>
        <ul className="space-y-2.5">
          {benefits.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2.5 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-ink-success" weight="bold" aria-hidden />
              {benefit}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

/**
 * Benefit x plan matrix. Plans are tiers: a higher plan includes every benefit of the plans below it,
 * so each row is ticked from the first plan that offers it onwards (no dashes under plans that do
 * include it). "All ... benefits" lines are dropped as rows; the inheritance already shows them.
 */
function ComparePlans({ plans }) {
  const text = useCustomerText();
  const rows = useMemo(() => {
    const out = [];
    plans.forEach((plan, tier) => {
      for (const b of ownBenefits(plan)) if (!out.some((r) => r.label === b)) out.push({ label: b, from: tier });
    });
    return out;
  }, [plans]);
  if (plans.length < 2 || !rows.length) return null;
  return (
    <section aria-label="Compare plans">
      <SectionHeading title={text("Compare plans", "ప్లాన్లు పోల్చండి")} />
      <div className="surface-card overflow-x-auto rounded-card">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-border/60">
              <th scope="col" className="p-3 text-left font-semibold text-ink-neutral sm:p-4">
                {text("Benefit", "లాభం")}
              </th>
              {plans.map((p) => (
                <th key={p.segment} scope="col" className="w-[3.75rem] px-1 py-4 text-center font-display text-[0.875rem] sm:w-28 sm:px-2 sm:text-base">
                  {shortName(p.name)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-border/40 last:border-0">
                <th scope="row" className="p-3 text-left text-[0.8125rem] font-medium sm:p-4 sm:text-sm">
                  {row.label}
                </th>
                {plans.map((p, tier) => (
                  <td key={p.segment} className="px-1 py-3 text-center sm:px-2 sm:py-4">
                    {tier >= row.from ? (
                      <Check className="mx-auto size-5 text-ink-success" weight="bold" aria-label="Included" />
                    ) : (
                      <span className="sr-only">Not included</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const FAQ = [
  { q: ["How do I pay?", "ఎలా చెల్లించాలి?"], a: ["Once, through Razorpay: UPI, cards or netbanking. The plan is active as soon as the payment is confirmed.", "Razorpay ద్వారా ఒక్కసారే: UPI, కార్డ్ లేదా నెట్‌బ్యాంకింగ్. పేమెంట్ కన్ఫర్మ్ అవగానే ప్లాన్ మొదలవుతుంది."] },
  { q: ["Does it renew automatically?", "ఆటోమేటిక్‌గా రిన్యూ అవుతుందా?"], a: ["No. A plan runs for its period and then ends. You can renew it from this page whenever you like.", "లేదు. ప్లాన్ దాని సమయం వరకు ఉండి ముగుస్తుంది. కావాలంటే ఈ పేజీ నుంచి రిన్యూ చేయొచ్చు."] },
  { q: ["How do member prices work?", "మెంబర్ ధరలు ఎలా పనిచేస్తాయి?"], a: ["When you book while signed in, member prices and member-only combos are applied for you at checkout.", "లాగిన్ అయి బుక్ చేస్తే, మెంబర్ ధరలు, మెంబర్ కాంబోలు ఆటోమేటిక్‌గా వర్తిస్తాయి."] },
  { q: ["Can I move to a higher plan?", "పెద్ద ప్లాన్‌కి మారొచ్చా?"], a: ["Yes. Choose Upgrade on the plan you want; the new plan's benefits apply as soon as it's active.", "అవును. కావాల్సిన ప్లాన్‌పై Upgrade నొక్కండి; కొత్త ప్లాన్ మొదలవగానే దాని లాభాలు వర్తిస్తాయి."] },
];

function PlanFaq() {
  const text = useCustomerText();
  return (
    <section aria-label="Questions">
      <SectionHeading title={text("Questions", "ప్రశ్నలు")} />
      <div className="surface-card divide-y divide-border/60 rounded-card">
        {FAQ.map((item) => (
          <details key={item.q[0]} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {text(...item.q)}
              <CaretDown className="size-4 shrink-0 text-ink-neutral transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-4 text-sm leading-relaxed text-ink-neutral">{text(...item.a)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

const RESULT_COPY = {
  ACTIVE: { title: ["You're a member!", "మీరు ఇప్పుడు మెంబర్!"] },
  PENDING: { title: ["Confirming payment…", "పేమెంట్ కన్ఫర్మ్ అవుతోంది…"] },
  FAILED: { icon: XCircle, tone: "text-ink-destructive bg-destructive/12", title: ["Payment didn't go through", "పేమెంట్ జరగలేదు"] },
  EXPIRED: { icon: XCircle, tone: "text-ink-neutral bg-muted", title: ["Checkout expired", "పేమెంట్ సమయం ముగిసింది"] },
  REVIEW: { icon: ShieldAlert, tone: "text-ink-warning bg-warning/14", title: ["We need to check your payment", "మీ పేమెంట్‌ను మేము చెక్ చేయాలి"] },
};

function ResultDialog({ result, onClose }) {
  const text = useCustomerText();
  const state = result?.state ?? "PENDING";
  const copy = RESULT_COPY[state] ?? RESULT_COPY.PENDING;
  const Icon = copy.icon;
  useEffect(() => {
    if (state === "ACTIVE") {
      haptic("reward");
      void fireConfetti({ particleCount: 140, spread: 90 });
    }
  }, [state]);
  return (
    <MorphDialog open={Boolean(result)} onOpenChange={(o) => !o && state !== "PENDING" && onClose()} title={text(...copy.title)} size="sm" hideClose={state === "PENDING"}>
      {result ? (
        <div className="flex flex-col items-center gap-3 pb-1 text-center">
          {state === "ACTIVE" ? (
            <SuccessBurst size={84} tone="hsl(var(--gold))" label="Membership active" />
          ) : state === "PENDING" ? (
            <BrandLoader size="lg" label={text("Confirming with the bank", "బ్యాంక్‌తో కన్ఫర్మ్ చేస్తున్నాం")} />
          ) : (
            <span className={cn("grid size-16 place-items-center rounded-full", copy.tone)}>
              <Icon className="size-8" aria-hidden />
            </span>
          )}
          {result.message ? <p className="text-sm text-ink-neutral">{result.message}</p> : null}
          {state === "ACTIVE" && result.expiresAt ? <p className="text-sm font-semibold">{text(`Valid until ${formatDate(result.expiresAt)}`, `${formatDate(result.expiresAt)} వరకు చెల్లుతుంది`)}</p> : null}
          <button type="button" onClick={onClose} className={cn("mt-2 h-12 w-full rounded-full text-sm font-semibold", state === "ACTIVE" ? "bg-portal text-portal-foreground shadow-soft" : "bg-secondary")}>
            {state === "ACTIVE" ? text("Start saving", "ఆదా మొదలుపెట్టండి") : state === "PENDING" ? text("Keep browsing", "చూస్తూ ఉండండి") : text("Close", "మూసివేయండి")}
          </button>
        </div>
      ) : null}
    </MorphDialog>
  );
}

export default function UserMembershipPage() {
  const text = useCustomerText();
  const { appUser, refresh } = useAuth();
  const isUser = appUser?.role === "USER";
  const [membership, setMembership] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const reload = useCallback(
    () =>
      fetchMembership()
        .then((data) => {
          setMembership(data);
          setLoadError(null);
        })
        .catch((err) => {
          setLoadError(err);
          throw err;
        }),
    []
  );

  useEffect(() => {
    if (isUser) reload().catch(() => undefined);
  }, [isUser, reload]);

  async function checkout() {
    if (!chosen || busy) return;
    setBusy(true);
    try {
      const { outcome, status } = await runMembershipCheckout({ request: authedRequest, segment: chosen.segment });
      if (outcome === "DISMISSED") return;
      setChosen(null);
      setResult({ ...status, state: status?.state ?? "PENDING" });
      if (status?.state === "PENDING") {
        // Payment may still be landing (UPI app, slow webhook): keep checking, never guess.
        const settled = await pollMembershipStatus(authedRequest, status.orderId, { onUpdate: (s) => s.state !== "PENDING" && setResult(s) });
        if (settled) setResult(settled);
      }
      await reload().catch(() => undefined);
      await refresh().catch(() => undefined);
    } catch (err) {
      notify.error(err?.message ?? text("Could not start the payment", "పేమెంట్ మొదలవలేదు"));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const loading = !membership && !loadError;
  const currentPlan = membership?.currentPlan;
  const isFree = !currentPlan?.isPaid;
  const online = membership?.onlinePaymentsEnabled !== false;
  const paidPlans = (membership?.allPlans ?? []).filter((plan) => plan.segment !== "FREE");
  const daysLeft = !isFree && currentPlan?.expiresAt && !currentPlan?.lapsed ? daysUntil(currentPlan.expiresAt) : null;
  const soonEnding = daysLeft !== null && daysLeft <= 14;
  const renewPlan = paidPlans.find((plan) => plan.segment === currentPlan?.segment && plan.purchaseAction === "RENEW") ?? null;
  const comparePlans = [membership?.freePlan, ...[...paidPlans].sort((a, b) => Number(a.priceAmount ?? 0) - Number(b.priceAmount ?? 0))].filter(Boolean);

  return (
    <UserLayout pageTitle="Membership" subtitle="Member prices, combos and priority booking">
      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <SkeletonCard key={i} className="min-h-96" />
          ))}
        </div>
      ) : loadError && !membership ? (
        <ErrorState title={text("Couldn't load plans", "ప్లాన్లు లోడ్ కాలేదు")} onRetry={reload} />
      ) : (
        <div className="space-y-8">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={spring.soft}
            className="surface-lacquer rounded-card p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-start gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-white/12 ring-1 ring-inset ring-white/20">
                <Crown className={cn("size-7", !isFree && "text-gold")} aria-hidden />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-caption font-semibold text-white/70">{isFree ? text("Your plan: Free", "మీ ప్లాన్: ఫ్రీ") : text("Your plan", "మీ ప్లాన్")}</p>
                <p className="font-display text-display-lg leading-tight">{isFree ? text("Save on every visit", "ప్రతి విజిట్‌లో ఆదా చేయండి") : currentPlan?.name}</p>
                {isFree ? <p className="mt-1 text-sm text-white/80">{text("Become a member: pay once, no auto-renew.", "మెంబర్ అవ్వండి: ఒక్కసారే చెల్లింపు, ఆటో-రిన్యూ లేదు.")}</p> : null}
                {currentPlan?.isPaid && currentPlan.expiresAt ? <p className="mt-1 text-sm text-white/80">{text(`Valid until ${formatDate(currentPlan.expiresAt)}`, `${formatDate(currentPlan.expiresAt)} వరకు చెల్లుతుంది`)}</p> : null}
                {currentPlan?.lapsed ? <p className="mt-1 text-sm font-semibold">{text("Ended. Renew for member prices.", "ముగిసింది. మెంబర్ ధరల కోసం రిన్యూ చేయండి.")}</p> : null}
              </div>
              {!isFree ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[hsl(var(--lacquer-base))]">
                  <Check className="size-4" weight="bold" aria-hidden /> {text("Active", "యాక్టివ్")}
                </span>
              ) : null}
            </div>
            {!isFree && daysLeft !== null ? (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className={cn("inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 ring-inset", soonEnding ? "bg-white/18 ring-white/40" : "bg-white/10 ring-white/15")}>
                  <ClockCountdown className="size-4" aria-hidden />
                  <span className="tabular-nums">{daysLeft === 1 ? text("1 day left", "1 రోజు మిగిలి ఉంది") : text(`${daysLeft} days left`, `${daysLeft} రోజులు మిగిలి ఉన్నాయి`)}</span>
                </span>
                {soonEnding && renewPlan && online ? (
                  <button type="button" disabled={busy} onClick={() => setChosen(renewPlan)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-[hsl(var(--lacquer-base))] disabled:opacity-60">
                    <Crown className="size-4" aria-hidden /> {text("Renew now", "ఇప్పుడే రిన్యూ")}
                  </button>
                ) : null}
              </div>
            ) : null}
            {isFree ? (
              <ul aria-label={text("Member perks", "మెంబర్ లాభాలు")} className="mt-6 flex flex-wrap gap-2">
                {PERKS.map(({ icon: Icon, title, te }, i) => (
                  <motion.li
                    key={title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.soft, delay: 0.15 + i * 0.05 }}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-white/10 px-3.5 text-caption font-semibold ring-1 ring-inset ring-white/15"
                  >
                    <Icon className="size-4 text-white/80" aria-hidden /> {text(title, te)}
                  </motion.li>
                ))}
              </ul>
            ) : null}
          </motion.section>

          {!online ? <p className="surface-well rounded-full px-5 py-3 text-sm text-ink-neutral">{text("Online payment is off right now. Ask at the desk to activate a plan.", "ఆన్‌లైన్ పేమెంట్ ఇప్పుడు ఆగి ఉంది. ప్లాన్ కోసం సెలూన్ డెస్క్‌లో అడగండి.")}</p> : null}

          <SectionHeading title={isFree ? text("Choose a plan", "ప్లాన్ ఎంచుకోండి") : text("Plans", "ప్లాన్లు")} note={text("Pay once. It won't renew on its own.", "ఒక్కసారే చెల్లించాలి. ప్లాన్ దానంతట అదే మళ్లీ మొదలవదు.")} />

          <div id="plans" className="grid scroll-mt-24 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
            {comparePlans.map((plan, i) => (
              <PlanCard
                key={plan.segment}
                index={i}
                plan={plan}
                previous={i > 0 ? comparePlans[i - 1] : null}
                isCurrentPlan={plan.segment === "FREE" ? isFree : currentPlan?.segment === plan.segment}
                isRecommended={isFree && plan.segment === "BASIC"}
                expiresAt={currentPlan?.expiresAt}
                disabled={!online || busy}
                onChoose={plan.segment !== "FREE" && online ? setChosen : undefined}
                className={plan.segment === "FREE" ? "order-last md:order-none" : undefined}
              />
            ))}
          </div>

          <ComparePlans plans={comparePlans} />
          <PlanFaq />
        </div>
      )}

      <ResponsiveModal
        open={Boolean(chosen)}
        onOpenChange={(o) => !o && !busy && setChosen(null)}
        title={chosen ? text(`${ACTION_LABEL[chosen.purchaseAction] ?? "Get"} ${chosen.name}`, chosen.name) : ""}
        icon={Crown}
        tone="gold"
        size="sm"
        footer={<CheckoutButton chosen={chosen} onCheckout={checkout} />}
      >
        {chosen ? (
          <div className="space-y-4">
            <p className="font-display">
              <span className="text-display-lg tabular-nums">{formatMoney(chosen.priceAmount)}</span>
              <span className="ml-1 font-sans text-sm text-ink-neutral">{periodLabel(chosen)}</span>
            </p>
            <ul className="space-y-2">
              {ownBenefits(chosen).map((benefit, i) => (
                <motion.li key={benefit} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring.soft, delay: i * 0.05 }} className="flex items-center gap-2.5 text-sm font-medium">
                  <Check className="size-4 text-ink-success" strokeWidth={3} aria-hidden /> {benefit}
                </motion.li>
              ))}
            </ul>
            <ul className="surface-well divide-y divide-border/60 rounded-2xl text-sm" aria-label={text("Payment details", "పేమెంట్ వివరాలు")}>
              {[
                { icon: ShieldCheck, label: text("Secure payment by Razorpay: UPI, cards, netbanking", "Razorpay ద్వారా సురక్షిత పేమెంట్: UPI, కార్డ్, నెట్‌బ్యాంకింగ్") },
                { icon: Prohibit, label: text("Pay once. No auto-renewal.", "ఒక్కసారే చెల్లింపు. ఆటో-రిన్యూ లేదు.") },
                {
                  icon: CalendarCheck,
                  label: chosen.durationMonths === 1 ? text("Valid for 1 month once confirmed", "కన్ఫర్మ్ అయ్యాక 1 నెల చెల్లుతుంది") : text(`Valid for ${chosen.durationMonths} months once confirmed`, `కన్ఫర్మ్ అయ్యాక ${chosen.durationMonths} నెలలు చెల్లుతుంది`),
                },
              ].map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-3 px-4 py-3">
                  <Icon className="size-5 shrink-0 text-ink-success" aria-hidden />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </ResponsiveModal>
      <ResultDialog result={result} onClose={() => setResult(null)} />
    </UserLayout>
  );
}

function CheckoutButton({ chosen, onCheckout }) {
  const text = useCustomerText();
  const { state, run } = useAsyncAction({ successMs: 600 });
  if (!chosen) return null;
  return (
    <ButtonLoadingMorph state={state} icon={Crown} fullWidth size="lg" loadingLabel={text("Opening payment…", "పేమెంట్ తెరుస్తోంది…")} successLabel={text("Done", "అయింది")} onClick={() => run(onCheckout)}>
      {text(`Pay ${formatMoney(chosen.priceAmount)} securely`, `${formatMoney(chosen.priceAmount)} చెల్లించండి`)}
    </ButtonLoadingMorph>
  );
}
