import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Crown, Gift, Percent, Scissors, Sparkle as Sparkles, X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { formatIsoDate, salonDateOf } from "@/lib/salon-date";
import { formatMoney } from "@/lib/format";
import { interaction, spring } from "@/components/motion/presets";
import { IconButton, PriceTag } from "@/components/kit";

export const endsLabel = (endAt) => (endAt ? `Ends ${formatIsoDate(salonDateOf(endAt), { day: "numeric", month: "short" })}` : null);

/** Store-wide discount banner. */
export function GlobalDiscountCard({ discount, action, hero = false, className }) {
  return (
    <div className={cn(hero ? "surface-lacquer min-h-48 p-6 sm:p-8" : "aurora surface-card min-h-36 p-5", "relative isolate flex h-full flex-col justify-between gap-4 overflow-hidden rounded-card shine", className)}>
      <span className={cn("relative z-[2] grid size-11 place-items-center rounded-full", hero ? "bg-white/14 text-white ring-1 ring-inset ring-white/20" : "bg-portal text-portal-foreground shadow-glow")}>
        <Sparkles className="size-5" aria-hidden />
      </span>
      <div className="relative z-[2] flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("font-display leading-tight", hero ? "text-[1.75rem] sm:text-[2.125rem]" : "text-[1.25rem]")}>{discount.label}</p>
          {endsLabel(discount.endAt) ? <p className={cn("mt-1 text-caption", hero ? "text-white/75" : "text-ink-neutral")}>{endsLabel(discount.endAt)}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

/** A bundle of services at one price. */
export function ComboCard({ combo, applied, onApply, onClear, applyLabel = "Book", className }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      whileHover={reduce ? undefined : interaction.cardHover}
      transition={spring.soft}
      className={cn(
        "surface-card surface-card-hover relative flex h-full flex-col gap-4 overflow-hidden rounded-card p-5",
        applied && "ring-2 ring-portal shadow-glow",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-portal/12 text-portal">
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-headline font-semibold">{combo.name}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-caption text-ink-neutral">
            <Scissors className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-2">{(combo.serviceNames ?? []).join(", ")}</span>
          </p>
        </div>
      </div>
      <div className="mt-auto flex items-end justify-between gap-3">
        <PriceTag amount={combo.offerPrice} listPrice={combo.actualPrice} size="lg" />
        <div className="flex shrink-0 gap-1.5">
          {applied && onClear ? <IconButton icon={X} label="Remove combo" variant="soft" onClick={onClear} /> : null}
          <motion.button
            type="button"
            whileTap={reduce ? undefined : interaction.press}
            onClick={() => onApply(combo)}
            className={cn("inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-sm font-semibold", applied ? "bg-portal/12 text-portal" : "bg-portal text-portal-foreground shadow-soft")}
          >
            {applied ? <Check className="size-4" aria-hidden /> : null}
            {applied ? "Applied" : applyLabel}
            {applied ? null : <ArrowRight className="size-4" aria-hidden />}
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

/** A per-service price offer (member deals get the gold member badge). */
export function DealCard({ offer, member = false, onClick, className }) {
  const reduce = useReducedMotion();
  const Comp = onClick ? motion.button : motion.div;
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      whileHover={reduce ? undefined : interaction.cardHover}
      whileTap={onClick && !reduce ? interaction.press : undefined}
      transition={spring.soft}
      className={cn("surface-card surface-card-hover flex h-full w-full items-center gap-4 rounded-card p-4 text-left", className)}
    >
      <span className={cn("grid size-14 shrink-0 place-items-center rounded-full font-display text-lg tabular-nums", member ? "bg-gold/16 text-ink-warning" : "bg-portal/12 text-portal")}>
        {Math.round(offer.discountPercent)}
        <Percent className="-mt-1 size-3" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{offer.serviceName}</span>
          {member ? <Crown className="size-4 shrink-0 text-gold" aria-label="Members" /> : null}
        </span>
        <span className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-lg tabular-nums">{formatMoney(offer.finalPrice)}</span>
          <span className="text-caption text-ink-neutral line-through">{formatMoney(offer.originalPrice)}</span>
        </span>
      </span>
    </Comp>
  );
}
