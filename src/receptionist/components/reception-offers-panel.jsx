"use client";

import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { formatMoney } from "@/lib/format";
import { membershipSegmentLabel } from "@/lib/offers/offer-pricing";
import { cn } from "@/lib/utils";
import { ComboCard } from "@/user/components/offer-cards";
import { Crown, SealPercent, Sparkle } from "@phosphor-icons/react";

/**
 * Offers this walk-in qualifies for, shown only when there are some: the salon-wide discount, combos
 * (apply in one tap) and per-service deals. Prices in the menu below already include them.
 */
export function ReceptionOffersPanel({ offers, membershipSegment, membershipPlanName, selectedComboId, onApplyCombo, onClearCombo, loading }) {
  const segment = `${membershipSegment ?? "FREE"}`.trim().toUpperCase();
  const member = segment !== "FREE";
  const planLabel = membershipPlanName ?? membershipSegmentLabel(segment);

  if (loading && !offers) return <SkeletonShimmer className="h-24 rounded-card" />;
  if (!offers) return null;
  const { globalDiscount, serviceOffers = [], membershipOffers = [], combos = [] } = offers;
  const deals = [...membershipOffers.map((o) => ({ ...o, member: true })), ...serviceOffers];
  if (!globalDiscount && !deals.length && !combos.length) return null;

  return (
    <section aria-label="Offers for this customer" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="section-title">Offers for this customer</h3>
        <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-caption font-semibold", member ? "bg-gold/16 text-ink-warning" : "bg-muted text-ink-neutral")}>
          <Crown className="size-3.5" weight={member ? "fill" : "duotone"} aria-hidden /> {planLabel} prices
        </span>
      </div>

      {globalDiscount ? (
        <p className="flex items-center gap-2.5 rounded-2xl bg-portal/[0.08] px-4 py-3 text-sm font-semibold text-portal">
          <Sparkle className="size-4 shrink-0" weight="fill" aria-hidden /> {globalDiscount.label}
        </p>
      ) : null}

      {combos.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {combos.map((combo) => (
            <ComboCard key={combo.id} combo={combo} applied={selectedComboId === combo.id} applyLabel="Apply" onApply={onApplyCombo} onClear={onClearCombo} />
          ))}
        </div>
      ) : null}

      {deals.length ? (
        <ul className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] py-0.5" aria-label="Service deals">
          {deals.map((deal) => (
            <li key={`${deal.member ? "m" : "s"}-${deal.id}`} className="surface-card flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-sm">
              <span className={cn("grid size-7 place-items-center rounded-full", deal.member ? "bg-gold/16 text-ink-warning" : "bg-success/12 text-ink-success")}>
                {deal.member ? <Crown className="size-3.5" weight="fill" aria-hidden /> : <SealPercent className="size-3.5" aria-hidden />}
              </span>
              <span className="font-semibold">{deal.serviceName}</span>
              <span className="text-caption font-semibold text-ink-success tabular-nums">−{Math.round(Number(deal.discountPercent ?? 0))}%</span>
              <span className="tabular-nums">{formatMoney(deal.finalPrice)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
