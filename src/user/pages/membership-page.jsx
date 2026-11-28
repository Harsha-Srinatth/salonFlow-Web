"use client";
import { motion, useReducedMotion } from "motion/react";
import { SealPercent as BadgePercent, CaretDown, Check, Clock, Crown, Gift, Headset, ShieldWarning as ShieldAlert, Star, XCircle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { BrandLoader, ButtonLoadingMorph, ErrorState, MorphDialog, ResponsiveModal, useAsyncAction } from "@/components/kit";
import { SkeletonCard } from "@/components/motion/skeleton-shimmer";
import { SuccessBurst } from "@/components/motion/success-burst";
import { fireConfetti } from "@/components/motion/confetti-burst";
import { haptic, interaction, spring } from "@/components/motion/presets";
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
  { icon: BadgePercent, title: "Member prices" },
  { icon: Gift, title: "Member combos" },
  { icon: Clock, title: "Priority booking" },
  { icon: Headset, title: "VIP support" },
];
const ACTION_LABEL = { BUY: "Get", RENEW: "Renew", UPGRADE: "Upgrade to" };
const formatDate = (value) => (value ? formatIsoDate(salonDateOf(value), { day: "numeric", month: "short", year: "numeric" }) : "");
/** "Basic Membership" -> "Basic" for narrow table headers. */
const shortName = (name = "") => name.replace(/\s*membership$/i, "") || name;
const periodLabel = (plan) => (plan.durationMonths === 1 ? "/month" : plan.durationMonths === 12 ? "/year" : `/${plan.durationMonths} months`);

/** "All free plan benefits" style lines are replaced by "Everything in Free, plus" and the ticks below. */
const isInheritLine = (b) => /^all\b.*\bbenefits?\.?$/i.test(`${b}`.trim());
const ownBenefits = (plan) => (plan?.benefits ?? []).filter((b) => !isInheritLine(b));
const perMonth = (plan) => (plan.durationMonths > 1 ? Math.round(Number(plan.priceAmount ?? 0) / plan.durationMonths) : null);

function PlanCard({ plan, previous, index, isCurrentPlan, isRecommended, expiresAt, disabled, onChoose }) {
  const reduce = useReducedMotion();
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
            <Star className="size-3.5 text-gold" weight="fill" aria-hidden /> Recommended
          </span>
        ) : isCurrentPlan ? (
          <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-caption font-semibold">Your plan</span>
        ) : null}
      </div>

      <div className="mt-6">
        <p className="flex items-baseline gap-1.5">
          <span className="font-num text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums">{formatMoney(paid ? plan.priceAmount : 0)}</span>
          <span className="text-sm text-ink-neutral">{paid ? periodLabel(plan) : "forever"}</span>
        </p>
        <p className="mt-1.5 h-5 text-caption text-ink-neutral">{monthly ? `About ${formatMoney(monthly)} a month, paid once` : paid ? "Paid once, no auto-renewal" : "No payment needed"}</p>
      </div>

      <div className="mt-6">
        {action && onChoose ? (
          <ButtonLoadingMorph variant={isRecommended ? "primary" : "secondary"} fullWidth disabled={disabled} onClick={() => onChoose(plan)}>
            {action === "RENEW" ? `Renew ${shortName(plan.name)}` : action === "UPGRADE" ? `Upgrade to ${shortName(plan.name)}` : `Get ${shortName(plan.name)}`}
          </ButtonLoadingMorph>
        ) : (
          <div className="grid h-11 place-items-center rounded-full bg-muted text-sm font-semibold text-ink-neutral">{isCurrentPlan ? (paid && expiresAt ? `Active until ${formatDate(expiresAt)}` : "Current plan") : "Included"}</div>
        )}
      </div>

      <div className="mt-6 flex-1 border-t border-border/70 pt-5">
        <p className="mb-3 text-sm font-semibold">{previous ? `Everything in ${shortName(previous.name)}, plus` : "What's included"}</p>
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
      <SectionHeading title="Compare plans" />
      <div className="surface-card overflow-x-auto rounded-card">
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr className="border-b border-border/60">
              <th scope="col" className="p-3 text-left font-semibold text-ink-neutral sm:p-4">
                Benefit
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
  { q: "How do I pay?", a: "Once, through Razorpay: UPI, cards or netbanking. The plan is active as soon as the payment is confirmed." },
  { q: "Does it renew automatically?", a: "No. A plan runs for its period and then ends. You can renew it from this page whenever you like." },
  { q: "How do member prices work?", a: "When you book while signed in, member prices and member-only combos are applied for you at checkout." },
  { q: "Can I move to a higher plan?", a: "Yes. Choose Upgrade on the plan you want; the new plan's benefits apply as soon as it's active." },
];

function PlanFaq() {
  return (
    <section aria-label="Questions">
      <SectionHeading title="Questions" />
      <div className="surface-card divide-y divide-border/60 rounded-card">
        {FAQ.map((item) => (
          <details key={item.q} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {item.q}
              <CaretDown className="size-4 shrink-0 text-ink-neutral transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-4 text-sm leading-relaxed text-ink-neutral">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

const RESULT_COPY = {
  ACTIVE: { title: "You're a member!" },
  PENDING: { title: "Confirming payment…" },
  FAILED: { icon: XCircle, tone: "text-ink-destructive bg-destructive/12", title: "Payment didn't go through" },
  EXPIRED: { icon: XCircle, tone: "text-ink-neutral bg-muted", title: "Checkout expired" },
  REVIEW: { icon: ShieldAlert, tone: "text-ink-warning bg-warning/14", title: "We need to check your payment" },
};

function ResultDialog({ result, onClose }) {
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
    <MorphDialog open={Boolean(result)} onOpenChange={(o) => !o && state !== "PENDING" && onClose()} title={copy.title} size="sm" hideClose={state === "PENDING"}>
      {result ? (
        <div className="flex flex-col items-center gap-3 pb-1 text-center">
          {state === "ACTIVE" ? (
            <SuccessBurst size={84} tone="hsl(var(--gold))" label="Membership active" />
          ) : state === "PENDING" ? (
            <BrandLoader size="lg" label="Confirming with the bank" />
          ) : (
            <span className={cn("grid size-16 place-items-center rounded-full", copy.tone)}>
              <Icon className="size-8" aria-hidden />
            </span>
          )}
          {result.message ? <p className="text-sm text-ink-neutral">{result.message}</p> : null}
          {state === "ACTIVE" && result.expiresAt ? <p className="text-sm font-semibold">Valid until {formatDate(result.expiresAt)}</p> : null}
          <button type="button" onClick={onClose} className={cn("mt-2 h-12 w-full rounded-full text-sm font-semibold", state === "ACTIVE" ? "bg-portal text-portal-foreground shadow-soft" : "bg-secondary")}>
            {state === "ACTIVE" ? "Start saving" : state === "PENDING" ? "Keep browsing" : "Close"}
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
      notify.error(err?.message ?? "Could not start the payment");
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
        <ErrorState title="Couldn't load plans" onRetry={reload} />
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
              <div className="min-w-0 flex-1">
                <p className="text-caption font-semibold text-white/70">Your plan</p>
                <p className="font-display text-display-lg leading-tight">{currentPlan?.name ?? "Free"}</p>
                {currentPlan?.isPaid && currentPlan.expiresAt ? <p className="mt-1 text-sm text-white/80">Valid until {formatDate(currentPlan.expiresAt)}</p> : null}
                {currentPlan?.lapsed ? <p className="mt-1 text-sm font-semibold">Ended. Renew for member prices.</p> : null}
              </div>
              {!isFree ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[hsl(var(--lacquer-base))]">
                  <Check className="size-4" strokeWidth={3} aria-hidden /> Active
                </span>
              ) : null}
            </div>
            {isFree ? (
              <ul aria-label="Member perks" className="mt-6 flex flex-wrap gap-2">
                {PERKS.map(({ icon: Icon, title }, i) => (
                  <motion.li
                    key={title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.soft, delay: 0.15 + i * 0.05 }}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-white/10 px-3.5 text-caption font-semibold ring-1 ring-inset ring-white/15"
                  >
                    <Icon className="size-4 text-white/80" aria-hidden /> {title}
                  </motion.li>
                ))}
              </ul>
            ) : null}
          </motion.section>

          {!online ? <p className="surface-well rounded-full px-5 py-3 text-sm text-ink-neutral">Online payment is off right now. Ask at the desk to activate a plan.</p> : null}

          <SectionHeading title={isFree ? text("Choose a plan", "ప్లాన్ ఎంచుకోండి") : text("Plans", "ప్లాన్లు")} note={text("Pay once. It won't renew on its own.", "ఒక్కసారే చెల్లించాలి. ప్లాన్ దానంతట అదే మళ్లీ మొదలవదు.")} />

          <div className="grid items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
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
        title={chosen ? `${ACTION_LABEL[chosen.purchaseAction] ?? "Get"} ${chosen.name}` : ""}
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
            <p className="text-caption text-ink-neutral">UPI, cards and netbanking via Razorpay. Active once the payment is confirmed.</p>
          </div>
        ) : null}
      </ResponsiveModal>
      <ResultDialog result={result} onClose={() => setResult(null)} />
    </UserLayout>
  );
}

function CheckoutButton({ chosen, onCheckout }) {
  const { state, run } = useAsyncAction({ successMs: 600 });
  if (!chosen) return null;
  return (
    <ButtonLoadingMorph state={state} icon={Crown} fullWidth size="lg" loadingLabel="Opening payment…" successLabel="Done" onClick={() => run(onCheckout)}>
      Pay {formatMoney(chosen.priceAmount)}
    </ButtonLoadingMorph>
  );
}
