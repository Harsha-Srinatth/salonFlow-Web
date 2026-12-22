"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Prohibit as Ban, ShieldWarning } from "@phosphor-icons/react";
import { ButtonLoadingMorph, TONE_CLASSES } from "@/components/kit";
import { spring } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { dateOf } from "@/admin/lib/safe-format";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A referral claim held for review: who, how much, why it was flagged, and the two decisions. */
export function AdminLoyaltyClaimCard({ referral, busy, onApprove, onReject }) {
  const reduce = useReducedMotion();
  const atStake = (Number(referral.rewardPoints) || 0) + (Number(referral.welcomePoints) || 0);
  const high = Number(referral.riskScore) >= 50;
  const signals = referral.riskSignals ?? [];

  return (
    <motion.li
      layout={!reduce}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
      transition={spring.soft}
      className="surface-card flex min-w-0 flex-col gap-3 rounded-card p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <AvatarBadge name={referral.referrerName} />
          <div className="min-w-0">
            <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
              <span className="truncate">{referral.referrerName}</span>
              <ArrowRight className="size-3.5 shrink-0 text-ink-neutral" weight="bold" aria-label="referred" />
              <span className="truncate">{referral.referredName}</span>
            </p>
            <p className="text-caption text-ink-neutral">
              <span className="font-semibold text-foreground tabular-nums">{formatMoney(atStake)}</span> at stake
              {referral.createdAt ? `, ${dateOf(referral.createdAt)}` : ""}
            </p>
          </div>
        </div>
        <span className={cn("inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-caption font-semibold ring-1 ring-inset", high ? TONE_CLASSES.destructive : TONE_CLASSES.warning)}>
          <ShieldWarning className="size-3.5" aria-hidden />
          <span className="tabular-nums">Risk {referral.riskScore ?? "?"}</span>
        </span>
      </div>

      {signals.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Why it was held">
          {signals.map((signal) => (
            <li key={signal.key ?? signal.label} className="surface-well rounded-full px-2.5 py-1 text-caption text-ink-neutral">
              {signal.label}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-auto grid grid-cols-2 gap-2">
        <ButtonLoadingMorph variant="outline" icon={Ban} disabled={busy} onClick={onReject}>
          Reject
        </ButtonLoadingMorph>
        <ButtonLoadingMorph icon={Check} state={busy ? "loading" : "idle"} loadingLabel="Paying…" onClick={onApprove}>
          Approve
        </ButtonLoadingMorph>
      </div>
    </motion.li>
  );
}
