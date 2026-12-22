"use client";

import { Warning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** Segment colours by prize tier (1 = top prize). Tokens only, so light and noir themes both work. */
const TIER_TONES = ["bg-gold", "bg-portal", "bg-info", "bg-success", "bg-warning"];
export const tierTone = (rank) => TIER_TONES[(Math.max(1, Number(rank) || 1) - 1) % TIER_TONES.length];

/**
 * One bar that reads as "out of every 100 draws": a slice per live prize (by tier) and the
 * remainder as "No prize". Says the same thing in one plain sentence underneath.
 */
export function AdminLoyaltyOddsBar({ cards = [], className }) {
  const live = cards.filter((c) => c.isActive).sort((a, b) => Number(a.rank) - Number(b.rank));
  const total = live.reduce((sum, c) => sum + (Number(c.probabilityPercent) || 0), 0);
  const over = total > 100;
  const scale = over ? 100 / total : 1;
  const none = Math.max(0, 100 - total);
  const round = (n) => (Number.isInteger(n) ? n : n.toFixed(1));

  return (
    <div className={cn("surface-well space-y-3 rounded-2xl p-3.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Out of every 100 draws</p>
        <p className="text-caption text-ink-neutral">
          <b className="text-foreground tabular-nums">{round(Math.min(total, 100))}</b> win a prize
        </p>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${round(total)} in 100 draws win a prize, ${round(none)} win nothing`}>
        {live.map((card) => (
          <div key={card.id} title={`${card.serviceName}: ${card.probabilityPercent}%`} style={{ width: `${(Number(card.probabilityPercent) || 0) * scale}%` }} className={cn("h-full border-r-2 border-card last:border-r-0", tierTone(card.rank))} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-caption text-ink-neutral">
        {live.map((card) => (
          <li key={card.id} className="flex min-w-0 max-w-full items-center gap-1.5">
            <span className={cn("size-2 shrink-0 rounded-full", tierTone(card.rank))} aria-hidden />
            <span className="truncate">{card.serviceName}</span>
            <span className="text-foreground tabular-nums">{card.probabilityPercent}%</span>
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-2 shrink-0 rounded-full bg-muted-foreground/30" aria-hidden />
          No prize <span className="text-foreground tabular-nums">{round(none)}%</span>
        </li>
      </ul>
      {over ? (
        <p className="flex items-start gap-1.5 text-caption text-ink-warning">
          <Warning className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Chances add up to {round(total)}%. Lower some so they total 100 or less.
        </p>
      ) : null}
    </div>
  );
}
