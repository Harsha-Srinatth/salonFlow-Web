"use client";

import { cn } from "@/lib/utils";

/** Segment colours by prize tier (1 = top prize). Tokens only, so light and noir themes both work. */
const TIER_TONES = ["bg-gold", "bg-portal", "bg-info", "bg-success", "bg-warning"];
export const tierTone = (rank) => TIER_TONES[(Math.max(1, Number(rank) || 1) - 1) % TIER_TONES.length];

/**
 * Every draw wins one live prize: the server picks a card by weight (its "chance" divided by the
 * total of all live cards' chances), so each slice here is that share, and the shares fill the bar.
 * When every live card has 0, the server draws them evenly. The draw also skips prizes a customer's
 * gender rules out, so their real share is a little higher.
 */
export function cardShares(cards = []) {
  const live = cards.filter((c) => c.isActive).sort((a, b) => Number(a.rank) - Number(b.rank));
  const total = live.reduce((sum, c) => sum + Math.max(0, Number(c.probabilityPercent) || 0), 0);
  return live.map((card) => ({ card, share: live.length ? (total > 0 ? (Math.max(0, Number(card.probabilityPercent) || 0) / total) * 100 : 100 / live.length) : 0 }));
}

const round = (n) => (Number.isInteger(n) ? n : Number(n.toFixed(1)));

export function AdminLoyaltyOddsBar({ cards = [], className }) {
  const shares = cardShares(cards);

  return (
    <div className={cn("surface-well space-y-3 rounded-2xl p-3.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Every draw wins one of these</p>
        <p className="text-caption text-ink-neutral">
          <b className="text-foreground tabular-nums">{shares.length}</b> {shares.length === 1 ? "prize" : "prizes"} in the draw
        </p>
      </div>
      {shares.length ? (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={shares.map(({ card, share }) => `${card.serviceName} ${round(share)}%`).join(", ")}>
            {shares.map(({ card, share }) => (
              <div key={card.id} title={`${card.serviceName}: ${round(share)}% of draws`} style={{ width: `${share}%` }} className={cn("h-full border-r-2 border-card last:border-r-0", tierTone(card.rank))} />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-caption text-ink-neutral">
            {shares.map(({ card, share }) => (
              <li key={card.id} className="flex min-w-0 max-w-full items-center gap-1.5">
                <span className={cn("size-2 shrink-0 rounded-full", tierTone(card.rank))} aria-hidden />
                <span className="truncate">{card.serviceName}</span>
                <span className="text-foreground tabular-nums">{round(share)}%</span>
              </li>
            ))}
          </ul>
          <p className="text-caption text-ink-neutral">Each prize's share is its weight divided by the total of all live weights.</p>
        </>
      ) : (
        <p className="text-caption text-ink-neutral">No prize is in the draw. Switch one on so referrers can win.</p>
      )}
    </div>
  );
}
