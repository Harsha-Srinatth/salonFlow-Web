"use client";

// Admin membership pieces: plan tier cards (read view that opens the editor) and the
// "expiring soon" list built from recent paid purchases.
import { motion, useReducedMotion } from "motion/react";
import { Check, Phone, PencilSimple as Pencil, UsersThree as Users } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { ButtonLoadingMorph, EmptyState } from "@/components/kit";
import { ToneChip } from "@/admin/components/tone-chip";
import { spring } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { SkeletonRows } from "@/admin/components/skeleton";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import { toApiUrl } from "@/lib/api-base";
import { formatMoney, formatPhone } from "@/lib/format";
import { diffDaysIso, salonDateIso, salonDateOf } from "@/lib/salon-date";
import { cn } from "@/lib/utils";

const periodLabel = (months) => (Number(months) === 12 ? "1 year" : Number(months) === 1 ? "1 month" : `${months} months`);

/** One paid tier: price, per-month equivalent, members, benefits. The whole card opens the editor. */
export function AdminPlanTierCard({ name, icon: Icon, plan, members, lowerName, draft, featured, index = 0, onEdit }) {
  const reduce = useReducedMotion();
  const price = Number(plan?.priceAmount ?? 0);
  const months = Number(plan?.durationMonths ?? 1) || 1;
  const benefits = (plan?.benefits ?? []).filter((b) => `${b}`.trim());
  const live = plan ? plan.isActive !== false : false;
  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.soft, delay: index * 0.05 }}
      className={cn("surface-card surface-card-hover relative flex min-w-0 flex-col gap-4 rounded-card p-5", featured && "ring-1 ring-gold/45", !live && "opacity-80")}
    >
      <button type="button" onClick={onEdit} aria-label={`Edit ${name} plan`} className="card-hit" />
      <div className="pointer-events-none flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold/16 text-ink-warning ring-1 ring-inset ring-gold/35">
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-headline">{plan?.name || name}</h3>
            {plan?.tagline ? <p className="truncate text-caption text-ink-neutral">{plan.tagline}</p> : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <ToneChip tone={live ? "success" : "neutral"} size="sm">
            {plan ? (live ? "On sale" : "Hidden") : "Not set up"}
          </ToneChip>
          {draft ? (
            <ToneChip tone="warning" size="sm">
              Unsaved draft
            </ToneChip>
          ) : null}
        </div>
      </div>

      <div className="pointer-events-none flex items-end justify-between gap-3">
        <div>
          <p className="font-num text-[2.25rem] leading-none font-semibold tracking-tight tabular-nums">{formatMoney(price)}</p>
          <p className="mt-1.5 text-caption text-ink-neutral">
            for {periodLabel(months)}
            {months > 1 && price ? (
              <>
                , <span className="tabular-nums">{formatMoney(Math.round(price / months))}</span> a month
              </>
            ) : null}
          </p>
        </div>
        <div className="text-right">
          <p className="font-num text-2xl leading-none font-semibold tabular-nums">{members}</p>
          <p className="mt-1 text-caption text-ink-neutral">{members === 1 ? "member" : "members"}</p>
        </div>
      </div>

      <div className="pointer-events-none surface-well rounded-2xl p-4">
        {lowerName ? <p className="mb-2 text-caption font-semibold text-ink-neutral">Everything in {lowerName}, plus</p> : null}
        {benefits.length ? (
          <ul className="space-y-1.5 text-sm">
            {benefits.slice(0, 5).map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-ink-success" weight="bold" aria-hidden />
                <span className="min-w-0">{b}</span>
              </li>
            ))}
            {benefits.length > 5 ? <li className="text-caption text-ink-neutral">And {benefits.length - 5} more</li> : null}
          </ul>
        ) : (
          <p className="text-sm text-ink-neutral">No benefits listed yet.</p>
        )}
      </div>

      <div className="card-above mt-auto flex justify-end">
        <ButtonLoadingMorph variant="outline" icon={Pencil} onClick={onEdit}>
          Edit plan
        </ButtonLoadingMorph>
      </div>
    </motion.article>
  );
}

async function authFetch(path) {
  const token = await getFirebaseIdToken().catch(() => null);
  const res = await fetch(toApiUrl(path), {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

/**
 * Members whose plan ends in the next `days` salon days, from the latest paid purchase per customer
 * (a renewal pushes the date out, so it drops off the list). No admin endpoint lists users' own
 * expiry dates, so this reads the last 100 paid purchases and says so: a plan bought longer ago,
 * or changed outside a purchase, can be missing.
 */
export function AdminExpiringMembers({ days = 7, refreshKey = 0 }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let alive = true;
    authFetch("/api/admin/membership/purchases?status=PAID&limit=100&offset=0")
      .then((data) => {
        if (!alive) return;
        setRows(data.purchases ?? []);
        setError("");
      })
      .catch((e) => alive && setError(e.message ?? "Could not load members"));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const expiring = useMemo(() => {
    if (!rows) return [];
    const latest = new Map();
    for (const p of rows) {
      const key = p.customer?.id ?? p.customer?.email ?? p.id;
      const prev = latest.get(key);
      if (!prev || new Date(p.expiresAt).getTime() > new Date(prev.expiresAt).getTime()) latest.set(key, p);
    }
    const now = Date.now();
    const today = salonDateIso();
    return [...latest.values()]
      .filter((p) => p.expiresAt && new Date(p.expiresAt).getTime() > now)
      // Calendar days on the salon's clock: ends today = 0, tomorrow = 1.
      .map((p) => ({ ...p, left: diffDaysIso(today, salonDateOf(p.expiresAt)) }))
      .filter((p) => Number.isFinite(p.left) && p.left >= 0 && p.left <= days)
      .sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt));
  }, [rows, days]);

  const shown = showAll ? expiring : expiring.slice(0, 6);

  return (
    <section className="surface-card rounded-card p-4 sm:p-5" aria-labelledby="expiring-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="expiring-title" className="section-title">
          Ending in {days} days
        </h2>
        {expiring.length ? <span className="text-caption text-ink-neutral tabular-nums">{expiring.length}</span> : null}
      </div>
      <p className="mt-0.5 text-caption text-ink-neutral">From the latest 100 paid purchases, so a plan bought long ago may not show. A call or a nudge at the desk keeps them renewing.</p>

      <div className="mt-3">
        {error ? (
          <p className="text-sm text-ink-destructive">{error}</p>
        ) : !rows ? (
          <SkeletonRows count={3} />
        ) : !expiring.length ? (
          <EmptyState variant="row" bare icon={Users} title="No one is ending soon" description={`Members whose plan ends in the next ${days} days show here.`} />
        ) : (
          <ul className="divide-y divide-border/60">
            {shown.map((p) => (
              <li key={p.id} className="flex min-h-14 items-center gap-3 py-2">
                <AvatarBadge name={p.customer?.name || p.customer?.email || "?"} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.customer?.name || p.customer?.email || "Customer"}</span>
                  <span className="block truncate text-caption text-ink-neutral">{p.planName}</span>
                </span>
                <ToneChip tone={p.left <= 3 ? "warning" : "neutral"} size="sm">
                  {p.left === 0 ? "Today" : p.left === 1 ? "Tomorrow" : `${p.left} days`}
                </ToneChip>
                {p.customer?.phone ? (
                  <a
                    href={`tel:${p.customer.phone}`}
                    aria-label={`Call ${p.customer?.name || "customer"} on ${formatPhone(p.customer.phone)}`}
                    className="tap grid size-11 shrink-0 place-items-center rounded-full text-portal hover:bg-portal/10 focus-visible:ring-2 focus-visible:ring-portal focus-visible:outline-none"
                  >
                    <Phone className="size-5" aria-hidden />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {expiring.length > 6 ? (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="tap mt-2 h-11 w-full rounded-full text-sm font-semibold text-portal hover:bg-portal/10">
            {showAll ? "Show fewer" : `Show all ${expiring.length}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
