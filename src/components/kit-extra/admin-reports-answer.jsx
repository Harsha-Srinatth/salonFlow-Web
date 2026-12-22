"use client";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUp, CalendarCheck, Scissors, Wallet } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import { toApiUrl } from "@/lib/api-base";
import { handleUnauthorizedStatus } from "@/lib/auth/session-manager";
import { decryptPayloadEnvelope, isPayloadEncryptionEnabled } from "@/lib/security/payload-envelope";
import { formatMoney } from "@/lib/format";
import { addDaysIso, formatIsoDate, salonDateOf, salonDayStartMs } from "@/lib/salon-date";
import { AnimatedCounter, SkeletonShimmer, spring } from "@/components/motion";
import { cn } from "@/lib/utils";

/* ---------- period maths ("YYYY-MM-DD" strings, calendar days) ---------- */
const pad = (n) => `${n}`.padStart(2, "0");
const toYmd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromYmd = (s) => new Date(`${s}T00:00:00Z`);
const dayCount = (from, to) => Math.round((fromYmd(to) - fromYmd(from)) / 86400000) + 1;
const shortDay = (s, year) => formatIsoDate(s, { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });

export function periodLabel({ from, to }) {
  if (!from) return "";
  if (from === to) return shortDay(from, true);
  return `${shortDay(from)} to ${shortDay(to, from.slice(0, 4) !== to.slice(0, 4))}`;
}

/**
 * The period the page is showing: the picked range, else the filter month (to today when it's the
 * current month). `today` is the salon's "YYYY-MM-DD".
 */
export function resolvePeriod({ from, to, month }, today) {
  if (from || to) return { from: from || to, to: to || from };
  const m = month || today.slice(0, 7);
  const start = `${m}-01`;
  const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0));
  const end = m === today.slice(0, 7) ? today : toYmd(last);
  return { from: start, to: end };
}

/**
 * The period to compare against: the same days of the previous month when the range starts on the
 * 1st (month to date, or a whole month), else the same number of days just before it.
 */
export function previousPeriod({ from, to }) {
  if (!from || !to) return null;
  const a = fromYmd(from);
  const b = fromYmd(to);
  if (a.getUTCDate() === 1 && a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()) {
    const prevStart = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() - 1, 1));
    const prevMonthEnd = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 0));
    const monthEnd = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0));
    const wholeMonth = b.getUTCDate() === monthEnd.getUTCDate();
    const endDay = wholeMonth ? prevMonthEnd.getUTCDate() : Math.min(b.getUTCDate(), prevMonthEnd.getUTCDate());
    return { from: toYmd(prevStart), to: toYmd(new Date(Date.UTC(prevStart.getUTCFullYear(), prevStart.getUTCMonth(), endDay))) };
  }
  const len = dayCount(from, to);
  const end = new Date(a.getTime() - 86400000);
  const start = new Date(end.getTime() - (len - 1) * 86400000);
  return { from: toYmd(start), to: toYmd(end) };
}

const sumNet = (payments) => payments.reduce((s, p) => s + Number(p.signedAmount ?? p.amount ?? 0), 0);

/** Most receipts the report endpoint returns in one page. */
export const PERIOD_FETCH_LIMIT = 500;

/** Salon-time bounds of a period of "YYYY-MM-DD" days, as epoch ms (end inclusive). */
export function periodBoundsMs({ from, to }) {
  return { start: salonDayStartMs(from), end: salonDayStartMs(addDaysIso(to, 1)) - 1 };
}

/**
 * Receipts for a period, read straight from the report endpoint (not through Redux, so the page's
 * own list stays untouched), up to PERIOD_FETCH_LIMIT. `complete` is false when the period has
 * more receipts than that. `endMs` cuts the period off early (the same time of day as now, when
 * comparing with a period that is still running). `refreshKey` refetches without blanking.
 */
export function usePeriodPayments(period, paymentMode, { endMs = null, refreshKey = 0 } = {}) {
  const empty = { loading: Boolean(period), payments: [], total: 0, net: null, complete: false };
  const [state, setState] = useState(empty);
  const key = period ? `${period.from}|${period.to}|${paymentMode}` : "";
  const [shownKey, setShownKey] = useState(key);
  // A new period or mode never shows the old one's figures, not even while loading.
  if (shownKey !== key) {
    setShownKey(key);
    setState(empty);
  }
  // Minute precision, so a cut-off that moves with the clock doesn't refetch on every render.
  const endMinute = endMs == null ? null : Math.floor(endMs / 60000);
  useEffect(() => {
    if (!period) return undefined;
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    (async () => {
      const bounds = periodBoundsMs(period);
      const end = endMinute == null ? bounds.end : Math.min(bounds.end, endMinute * 60000 + 59999);
      const query = new URLSearchParams({ from: new Date(bounds.start).toISOString(), to: new Date(end).toISOString(), month: period.from.slice(0, 7), limit: `${PERIOD_FETCH_LIMIT}` });
      if (paymentMode && paymentMode !== "ALL") query.set("paymentMode", paymentMode);
      const token = await getFirebaseIdToken().catch(() => null);
      const res = await fetch(toApiUrl(`/api/admin/reports/payments?${query.toString()}`), {
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(isPayloadEncryptionEnabled() ? { "x-payload-encrypted": "1" } : {}),
        },
      });
      handleUnauthorizedStatus(res.status);
      let data = await res.json().catch(() => ({}));
      if (data?.encrypted && isPayloadEncryptionEnabled()) data = (await decryptPayloadEnvelope(data.encrypted).catch(() => null)) ?? {};
      if (!res.ok) throw new Error("failed");
      const payments = data.latestPayments ?? [];
      const total = Number(data.pagination?.total ?? payments.length);
      if (!cancelled) setState({ loading: false, payments, total, net: sumNet(payments), complete: total <= payments.length });
    })().catch(() => {
      if (!cancelled) setState({ loading: false, payments: [], total: 0, net: null, complete: false });
    });
    return () => {
      cancelled = true;
    };
    // `key` captures period + mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, endMinute, refreshKey]);
  return state;
}

const MODE_LABEL = { ONLINE: "Online", OFFLINE_UPI: "UPI", OFFLINE_CASH: "Cash" };
const hasPaise = (n) => Math.round(Math.abs(Number(n) || 0) * 100) % 100 !== 0;
const money = (n) => formatMoney(n, { decimals: hasPaise(n) });

/** Best day, top service and how people paid, from the receipts on screen. */
export function computeHighlights(payments) {
  const days = new Map();
  const services = new Map();
  const modes = new Map();
  let collected = 0;
  let refunds = 0;
  for (const p of payments) {
    const signed = Number(p.signedAmount ?? p.amount ?? 0);
    if (signed < 0) {
      refunds += -signed;
      continue;
    }
    collected += signed;
    if (p.collectedAt && !Number.isNaN(new Date(p.collectedAt).getTime())) {
      const day = formatIsoDate(salonDateOf(p.collectedAt), { weekday: "short", day: "numeric", month: "short" });
      days.set(day, (days.get(day) ?? 0) + signed);
    }
    const svc = `${p.services ?? ""}`.trim();
    if (svc && svc !== "—" && svc !== "Walk-in" && p.sourceType !== "MEMBERSHIP") {
      // A multi-service receipt counts towards its first service.
      const first = svc.split(",")[0].trim();
      services.set(first, (services.get(first) ?? 0) + signed);
    }
    if (p.paymentMode) modes.set(p.paymentMode, (modes.get(p.paymentMode) ?? 0) + signed);
  }
  const top = (map) => [...map.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const bestDay = top(days);
  const topService = top(services);
  const topMode = top(modes);
  return {
    collected,
    refunds,
    net: collected - refunds,
    bestDay: bestDay ? { label: bestDay[0], amount: bestDay[1] } : null,
    topService: topService ? { label: topService[0], amount: topService[1] } : null,
    topMode: topMode && collected > 0 ? { label: MODE_LABEL[topMode[0]] ?? topMode[0], share: Math.round((topMode[1] / collected) * 100) } : null,
  };
}

function Highlight({ icon: Icon, label, value, detail }) {
  return (
    <li className="min-w-0 rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/15">
      <p className="flex items-center gap-1.5 text-caption font-semibold text-white/70">
        <Icon className="size-3.5 shrink-0" aria-hidden /> {label}
      </p>
      <p className="mt-1 truncate text-sm font-semibold" title={value}>
        {value}
      </p>
      {detail ? <p className="truncate text-caption text-white/70 tabular-nums">{detail}</p> : null}
    </li>
  );
}

/**
 * The answer first: net income for the period, the change on the previous period and the
 * period's best day, service and payment mode. The page's one lacquer surface.
 */
export function ReportsAnswerHero({ period, previous, prevTotal, highlights, receiptCount, totalReceipts, loading, running = false }) {
  const reduce = useReducedMotion();
  // More receipts than one read holds: the figures cover only the latest ones, and no % change is shown.
  const partial = !loading && totalReceipts > receiptCount;
  const canCompare = !loading && !partial && prevTotal.complete && prevTotal.net != null;
  const change = canCompare ? (prevTotal.net > 0 ? Math.round(((highlights.net - prevTotal.net) / prevTotal.net) * 100) : null) : null;
  const up = (change ?? 0) >= 0;

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.gentle}
      className="surface-lacquer rounded-card p-5 sm:p-7"
      aria-label="Revenue for the period"
    >
      <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-end">
        <div className="min-w-0">
          <p className="text-caption font-semibold text-white/70">{partial ? `Net income from the latest ${receiptCount} receipts, ${periodLabel(period)}` : `Net income, ${periodLabel(period)}`}</p>
          {loading ? (
            <SkeletonShimmer className="mt-2 h-12 w-48 rounded-2xl bg-white/15" />
          ) : (
            <AnimatedCounter value={highlights.net} format={money} className="mt-1 block text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums sm:text-[3rem]" />
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-caption font-semibold">
            {change != null ? (
              <span className={cn("inline-flex h-8 items-center gap-1 rounded-full px-3", up ? "bg-success/25 text-white" : "bg-destructive/30 text-white")}>
                {up ? <ArrowUp className="size-3.5" weight="bold" aria-hidden /> : <ArrowDown className="size-3.5" weight="bold" aria-hidden />}
                <span className="tabular-nums">{Math.abs(change)}%</span>
                <span className="font-medium text-white/80">vs {periodLabel(previous)}{running ? ", same time" : ""}</span>
              </span>
            ) : canCompare && prevTotal.net <= 0 ? (
              <span className="inline-flex h-8 items-center rounded-full bg-white/12 px-3">Nothing collected {periodLabel(previous)}</span>
            ) : prevTotal.loading ? (
              <span className="inline-flex h-8 items-center rounded-full bg-white/12 px-3 text-white/70">Comparing with {periodLabel(previous)}…</span>
            ) : null}
            {canCompare && prevTotal.net > 0 ? <span className="text-white/70 tabular-nums">{money(prevTotal.net)} last time</span> : null}
          </div>
          <p className="mt-3 text-caption text-white/70 tabular-nums">
            {money(highlights.collected)} collected
            {highlights.refunds > 0 ? `, ${money(highlights.refunds)} refunded` : ""}, {receiptCount === 1 ? "1 receipt" : `${receiptCount} receipts`}
            {partial ? ` (latest ${receiptCount} of ${totalReceipts}; the full total is too large to load here, so no comparison is shown)` : ""}
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3 lg:grid-cols-3">
          <Highlight icon={CalendarCheck} label="Best day" value={highlights.bestDay?.label ?? "–"} detail={highlights.bestDay ? money(highlights.bestDay.amount) : null} />
          <Highlight icon={Scissors} label="Top service" value={highlights.topService?.label ?? "–"} detail={highlights.topService ? money(highlights.topService.amount) : null} />
          <Highlight icon={Wallet} label="Paid mostly by" value={highlights.topMode?.label ?? "–"} detail={highlights.topMode ? `${highlights.topMode.share}% of takings` : null} />
        </ul>
      </div>
    </motion.section>
  );
}

/** Quick period pills next to the custom range picker. */
export function PeriodPills({ presets, today, value, onPick }) {
  const items = useMemo(() => presets.map((p) => ({ ...p, r: p.range(today) })), [presets, today]);
  return (
    <div role="group" aria-label="Quick periods" className="flex flex-wrap gap-1.5">
      {items.map((p) => {
        const active = p.r.from === (value.from ?? "") && p.r.to === (value.to ?? "");
        return (
          <button
            key={p.key}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(p.r)}
            className={cn(
              "inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors",
              active ? "bg-foreground text-background ring-foreground" : "bg-card text-foreground ring-border/60 hover:bg-muted"
            )}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}
