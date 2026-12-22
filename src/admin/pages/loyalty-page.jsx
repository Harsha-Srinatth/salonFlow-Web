"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Prohibit as Ban, Coins, Gift, Plus, FloppyDisk as Save, MagnifyingGlass as Search, ShieldWarning as ShieldAlert, ShieldCheck, SlidersHorizontal, Trash as Trash2, Trophy, ArrowUUpLeft as Undo2, UsersThree as Users, Wallet, Check } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatedTabBar, ButtonLoadingMorph, ConfirmSheet, ErrorState, FloatingLabelInput, IconButton, StatCard, StatusChip, useAsyncAction } from "@/components/kit";
import { AdminLoyaltyClaimCard } from "@/components/kit-extra/admin-loyalty-claim-card";
import { AdminLoyaltyOddsBar, cardShares, tierTone } from "@/components/kit-extra/admin-loyalty-odds-bar";
import { SkeletonList, spring } from "@/components/motion";
import { notify } from "@/lib/notify";
import { AdminLayout } from "../portal/admin-layout";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { useConfirm } from "@/admin/components/confirm-dialog";
import { EmptyState } from "@/admin/components/empty-state";
import { ErrorBanner } from "@/admin/components/error-banner";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SkeletonCards } from "@/admin/components/skeleton";
import { SlideOver } from "@/admin/components/slide-over";
import { Stepper } from "@/admin/components/stepper";
import { Switch } from "@/admin/components/switch";
import { dateOf } from "@/admin/lib/safe-format";
import { useUnsavedGuard } from "@/admin/lib/use-unsaved-guard";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import { toApiUrl } from "@/lib/api-base";
import { formatMoney } from "@/lib/format";
import { iconForAudience } from "@/lib/service-icons";
import { cn } from "@/lib/utils";

const EMPTY_CARD_FORM = { serviceId: "", rank: "1", probabilityPercent: "10", isActive: true };
const DEFAULT_SETTINGS = {
  referrerRewardPoints: "150",
  referredWelcomePoints: "75",
  firstBookingDiscountPercent: "10",
  coolingHours: "24",
  autoApproveMaxRisk: "29",
  autoRejectMinRisk: "70",
};
const REFERRAL_FILTERS = [
  { value: "ALL", label: "All" },
  { value: "REWARDED", label: "Rewarded" },
  { value: "PENDING", label: "Pending" },
  { value: "REJECTED", label: "Rejected" },
];
const REJECT_REASONS = ["Failed manual verification", "Duplicate account", "Self-referral", "Suspicious activity"];

async function authFetch(path, init) {
  const token = await getFirebaseIdToken().catch(() => null);
  const res = await fetch(toApiUrl(path), {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

// Wallet points are rupees one-for-one in this product.
const inr = (n) => formatMoney(n);

/** Risk score 0–100 split into the three zones the thresholds create. */
function RiskZones({ approveMax, rejectMin }) {
  const a = Math.min(100, Math.max(0, Number(approveMax) || 0));
  const r = Math.min(100, Math.max(a, Number(rejectMin) || 100));
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Auto-approve up to ${a}, review ${a + 1} to ${r - 1}, auto-reject from ${r}`}>
        <div style={{ flexGrow: a }} className="bg-success" />
        <div style={{ flexGrow: Math.max(0, r - a) }} className="bg-warning" />
        <div style={{ flexGrow: Math.max(0, 100 - r) }} className="bg-destructive" />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] font-semibold text-ink-neutral">
        <span className="flex items-center gap-1"><ShieldCheck className="size-3.5 text-ink-success" aria-hidden />0–{a}</span>
        <span className="flex items-center justify-center gap-1"><ShieldAlert className="size-3.5 text-ink-warning" aria-hidden />{a + 1}–{Math.max(a + 1, r - 1)}</span>
        <span className="flex items-center justify-end gap-1"><Ban className="size-3.5 text-ink-destructive" aria-hidden />{r}+</span>
      </div>
    </div>
  );
}

export default function AdminLoyaltyPage() {
  const reduce = useReducedMotion();
  const { ask, confirmSheet } = useConfirm();
  const [tab, setTab] = useState("history");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [referrals, setReferrals] = useState([]);
  const [reviewQueue, setReviewQueue] = useState([]);
  const [decidingId, setDecidingId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0]);
  const [referralFilter, setReferralFilter] = useState("ALL");
  const [summary, setSummary] = useState({ totalReferrals: 0, rewardedReferrals: 0, pendingReferrals: 0, coolingReferrals: 0, rejectedReferrals: 0, needsReviewCount: 0, totalPointsIssued: 0, walletLiability: 0, pendingLiability: 0 });
  const [settingsForm, setSettingsForm] = useState(DEFAULT_SETTINGS);
  const [savedSettings, setSavedSettings] = useState(DEFAULT_SETTINGS);
  const [services, setServices] = useState([]);
  const [cards, setCards] = useState([]);
  const [cardForm, setCardForm] = useState(EMPTY_CARD_FORM);
  const [cardOpen, setCardOpen] = useState(false);
  const [editingCardId, setEditingCardId] = useState(null);
  const [serviceQuery, setServiceQuery] = useState("");
  const saveSettingsAction = useAsyncAction({ successMs: 900 });
  const saveCardAction = useAsyncAction({ successMs: 700 });

  const settingsDirty = JSON.stringify(settingsForm) !== JSON.stringify(savedSettings);
  const guardSheet = useUnsavedGuard(settingsDirty, { title: "Leave loyalty?", description: "Unsaved rule changes will be lost." });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authFetch("/api/admin/loyalty");
      setReferrals(data.referrals ?? []);
      setReviewQueue(data.reviewQueue ?? []);
      if (data.summary) setSummary(data.summary);
      const next = {
        referrerRewardPoints: String(data.settings?.referrerRewardPoints ?? 150),
        referredWelcomePoints: String(data.settings?.referredWelcomePoints ?? 75),
        firstBookingDiscountPercent: String(data.settings?.firstBookingDiscountPercent ?? 10),
        coolingHours: String(data.settings?.coolingHours ?? 24),
        autoApproveMaxRisk: String(data.settings?.autoApproveMaxRisk ?? 29),
        autoRejectMinRisk: String(data.settings?.autoRejectMinRisk ?? 70),
      };
      setSettingsForm(next);
      setSavedSettings(next);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message ?? "Could not load loyalty overview");
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCards = useCallback(async () => {
    try {
      const data = await authFetch("/api/admin/loyalty/cards");
      setCards(data.cards ?? []);
    } catch (error) {
      notify.error(error.message ?? "Could not load reward cards");
    }
  }, []);

  const loadServices = useCallback(async () => {
    try {
      const data = await authFetch("/api/admin/services");
      setServices((data.services ?? []).filter((service) => service.isActive !== false));
    } catch {
      // Non-critical: the card form just has no options yet.
    }
  }, []);

  useEffect(() => {
    loadOverview().catch(() => {});
    void loadCards();
    void loadServices();
  }, [loadOverview, loadCards, loadServices]);

  function openNewCard() {
    setEditingCardId(null);
    setCardForm(EMPTY_CARD_FORM);
    setServiceQuery("");
    setCardOpen(true);
  }

  function editCard(card) {
    setEditingCardId(card.id);
    setCardForm({ serviceId: card.serviceId, rank: String(card.rank), probabilityPercent: String(card.probabilityPercent), isActive: card.isActive });
    setServiceQuery("");
    setCardOpen(true);
  }

  async function saveCard() {
    if (!cardForm.serviceId) {
      notify.warning("Pick a service for this prize");
      throw new Error("no service");
    }
    try {
      const path = editingCardId ? `/api/admin/loyalty/cards/${editingCardId}` : "/api/admin/loyalty/cards";
      await authFetch(path, {
        method: editingCardId ? "PATCH" : "POST",
        body: JSON.stringify({ serviceId: cardForm.serviceId, rank: Number(cardForm.rank), probabilityPercent: Number(cardForm.probabilityPercent), isActive: cardForm.isActive }),
      });
      notify.success(editingCardId ? "Prize updated" : "Prize added");
      setTimeout(() => setCardOpen(false), 600);
      await loadCards();
    } catch (error) {
      notify.error(error.message ?? "Could not save reward card");
      throw error;
    }
  }

  function deleteCard(card) {
    ask({
      title: "Remove this prize?",
      description: `${card.serviceName} can no longer be won.`,
      confirmLabel: "Slide to remove",
      action: async () => {
        try {
          await authFetch(`/api/admin/loyalty/cards/${card.id}`, { method: "DELETE" });
          notify.success("Prize removed");
          await loadCards();
        } catch (error) {
          notify.error(error.message ?? "Could not remove reward card");
          throw error;
        }
      },
    });
  }

  async function saveSettings() {
    try {
      await authFetch("/api/admin/loyalty/settings", {
        method: "PATCH",
        body: JSON.stringify({
          referrerRewardPoints: Number(settingsForm.referrerRewardPoints),
          referredWelcomePoints: Number(settingsForm.referredWelcomePoints),
          firstBookingDiscountPercent: Number(settingsForm.firstBookingDiscountPercent),
          coolingHours: Number(settingsForm.coolingHours),
          autoApproveMaxRisk: Number(settingsForm.autoApproveMaxRisk),
          autoRejectMinRisk: Number(settingsForm.autoRejectMinRisk),
        }),
      });
      notify.success("Reward rules saved");
      await loadOverview().catch(() => {});
    } catch (error) {
      notify.error(error.message ?? "Could not save settings");
      throw error;
    }
  }

  async function approveReferral(referralId) {
    setDecidingId(referralId);
    try {
      await authFetch(`/api/admin/loyalty/referrals/${referralId}/approve`, { method: "POST" });
      notify.reward("Referral approved", { description: "Credited to both wallets" });
      await loadOverview().catch(() => {});
    } catch (error) {
      notify.error(error.message ?? "Could not update referral");
    } finally {
      setDecidingId(null);
    }
  }

  async function confirmReject() {
    if (!rejecting) return;
    if (!rejectReason.trim()) {
      notify.warning("Add a reason first");
      throw new Error("no reason");
    }
    try {
      await authFetch(`/api/admin/loyalty/referrals/${rejecting.id}/reject`, { method: "POST", body: JSON.stringify({ reason: rejectReason }) });
      notify.success("Referral rejected", { description: "Any credit was reversed" });
      await loadOverview().catch(() => {});
    } catch (error) {
      notify.error(error.message ?? "Could not update referral");
      throw error;
    }
  }

  const setting = (key) => (value) => setSettingsForm((current) => ({ ...current, [key]: value }));
  const isOpen = (r) => r.status !== "REWARDED" && r.status !== "REJECTED";
  const shownReferrals = useMemo(() => referrals.filter((r) => referralFilter === "ALL" || (referralFilter === "PENDING" ? isOpen(r) : r.status === referralFilter)), [referrals, referralFilter]);
  // Chip counts come from the server's full-table summary; the list itself is the latest 200.
  const referralFilters = useMemo(() => {
    const all = Number(summary.totalReferrals) || 0;
    const rewarded = Number(summary.rewardedReferrals) || 0;
    const rejected = Number(summary.rejectedReferrals) || 0;
    // "Pending" is everything not yet rewarded or rejected (pending, cooling, approved), as the filter is.
    const counts = { ALL: all, REWARDED: rewarded, PENDING: Math.max(0, all - rewarded - rejected), REJECTED: rejected };
    return REFERRAL_FILTERS.map((f) => ({ ...f, count: counts[f.value] || undefined }));
  }, [summary]);
  const listCapped = referrals.length < (Number(summary.totalReferrals) || 0);
  const shareById = useMemo(() => new Map(cardShares(cards).map(({ card, share }) => [card.id, share])), [cards]);
  const sortedCards = useMemo(() => [...cards].sort((a, b) => Number(a.rank) - Number(b.rank) || Number(b.probabilityPercent) - Number(a.probabilityPercent)), [cards]);
  const shownServices = services.filter((s) => !serviceQuery.trim() || `${s.name} ${s.category ?? ""}`.toLowerCase().includes(serviceQuery.trim().toLowerCase()));
  const firstLoad = loading && !referrals.length && !loadError;
  const atStake = reviewQueue.reduce((sum, r) => sum + (Number(r.rewardPoints) || 0) + (Number(r.welcomePoints) || 0), 0);
  const conversion = summary.totalReferrals ? Math.round((summary.rewardedReferrals / summary.totalReferrals) * 100) : 0;

  const tabs = [
    { value: "history", label: "Referrals", icon: Users },
    { value: "vault", label: "Prizes", icon: Gift, badge: cards.filter((c) => c.isActive).length || undefined },
    { value: "rules", label: "Rules", icon: SlidersHorizontal, badge: settingsDirty ? "•" : undefined },
  ];

  return (
    <AdminLayout pageTitle="Loyalty" description="Referral claims, prizes and wallet">
      <div className={cn("space-y-5", settingsDirty && "pb-28")}>
        <ErrorBanner message={referrals.length ? loadError : ""} onRetry={loadOverview} />

        {/* 1. What needs a decision now */}
        {loadError && !referrals.length ? (
          <ErrorState title="Couldn't load referrals" description={loadError} onRetry={loadOverview} />
        ) : firstLoad ? (
          <SkeletonList rows={2} />
        ) : reviewQueue.length ? (
          <section aria-labelledby="loyalty-decide" className="space-y-3">
            <div className="surface-lacquer flex flex-wrap items-end justify-between gap-3 rounded-card p-5 sm:p-6">
              <div className="min-w-0">
                <p className="text-caption text-white/75">Needs your decision</p>
                <h2 id="loyalty-decide" className="font-display text-2xl tracking-tight text-white sm:text-3xl">
                  <span className="tabular-nums">{reviewQueue.length}</span> {reviewQueue.length === 1 ? "claim" : "claims"} waiting
                </h2>
                <p className="mt-1 text-sm text-white/80">Nothing is paid until you approve.</p>
              </div>
              <div className="text-right">
                <p className="text-caption text-white/75">At stake</p>
                <p className="text-2xl font-semibold text-white tabular-nums">{inr(atStake)}</p>
              </div>
            </div>
            <ul className="grid gap-3 md:grid-cols-2">
              <AnimatePresence initial={false}>
                {reviewQueue.map((referral) => (
                  <AdminLoyaltyClaimCard
                    key={referral.id}
                    referral={referral}
                    busy={decidingId === referral.id}
                    onApprove={() => void approveReferral(referral.id)}
                    onReject={() => {
                      setRejectReason(REJECT_REASONS[0]);
                      setRejecting(referral);
                    }}
                  />
                ))}
              </AnimatePresence>
            </ul>
          </section>
        ) : (
          <div className="surface-card rounded-card p-2">
            <EmptyState variant="row" bare illustration="sparkle" tone="success" title="All claims decided" description="Risky referrals wait here for you." />
          </div>
        )}

        {/* 2. Programme health in one strip */}
        <div className="stat-strip grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Users} label="Referrals" value={summary.totalReferrals} tone="primary" loading={firstLoad} />
          <StatCard icon={Trophy} label={`Rewarded, ${conversion}%`} value={summary.rewardedReferrals} tone="gold" loading={firstLoad} />
          <StatCard icon={Coins} label="Credited" value={Number(summary.totalPointsIssued) || 0} format={inr} tone="success" loading={firstLoad} />
          <StatCard icon={Wallet} label="Wallet owed" value={Number(summary.walletLiability) || 0} format={inr} tone="info" loading={firstLoad} />
        </div>

        {/* 3. Everything else */}
        <AnimatedTabBar label="Loyalty sections" items={tabs} value={tab} onChange={setTab} />

        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft} className="space-y-5">
            {tab === "history" ? (
              <section className="space-y-4">
                <FilterTabs label="Referral status" options={referralFilters} value={referralFilter} onChange={setReferralFilter} />
                {listCapped ? <p className="text-caption text-ink-neutral tabular-nums">Counts cover all {summary.totalReferrals} referrals; the list shows the latest {referrals.length}.</p> : null}
                {firstLoad ? <SkeletonList rows={4} /> : null}
                {!loading && !shownReferrals.length ? <EmptyState illustration="gift" title="No referrals here" description={referrals.length ? "Try another filter." : "They appear when customers share links."} /> : null}
                {shownReferrals.length ? (
                  <ul className="surface-card divide-y divide-border/60 overflow-hidden rounded-card">
                    {shownReferrals.map((referral) => {
                      const details = [
                        dateOf(referral.createdAt),
                        referral.status === "REWARDED" ? `${inr(referral.rewardPoints)} + ${inr(referral.welcomePoints)} paid` : null,
                        referral.status === "REJECTED" && referral.rejectedReason ? referral.rejectedReason : null,
                        referral.riskScore ? `risk ${referral.riskScore}` : null,
                      ].filter(Boolean);
                      return (
                        <li key={referral.id} className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <AvatarBadge name={referral.referrerName} />
                            <div className="min-w-0">
                              <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                                <span className="truncate">{referral.referrerName}</span>
                                <ArrowRight className="size-3.5 shrink-0 text-ink-neutral" weight="bold" aria-label="referred" />
                                <span className="truncate">{referral.referredName}</span>
                              </p>
                              <p className="truncate text-caption text-ink-neutral tabular-nums">{details.join(", ")}</p>
                            </div>
                          </div>
                          <StatusChip status={referral.needsReview ? "NEEDS REVIEW" : referral.status} size="sm" className="shrink-0" />
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            ) : null}

            {tab === "vault" ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="section-title">Prize vault</h2>
                    <p className="text-caption text-ink-neutral">When a referral is paid, the referrer draws once for a free service.</p>
                  </div>
                  <ButtonLoadingMorph icon={Plus} onClick={openNewCard}>
                    Add prize
                  </ButtonLoadingMorph>
                </div>
                {!cards.length ? (
                  loading ? (
                    <SkeletonCards count={3} />
                  ) : (
                    <EmptyState illustration="gift" title="No prizes yet" description="Add services a referrer can win." actionLabel="Add prize" actionIcon={Plus} onAction={openNewCard} />
                  )
                ) : (
                  <>
                    <AdminLoyaltyOddsBar cards={cards} />
                    <ul className="grid gap-2.5 md:grid-cols-2">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {sortedCards.map((card) => {
                          const AudienceIcon = iconForAudience(card.serviceTargetGender);
                          return (
                            <motion.li
                              key={card.id}
                              layout={!reduce}
                              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.97 }}
                              transition={spring.soft}
                              className={cn("surface-card surface-card-hover relative flex min-w-0 items-center gap-3 rounded-[20px] p-3", !card.isActive && "opacity-70")}
                            >
                              <button type="button" className="card-hit" aria-label={`Edit ${card.serviceName}`} onClick={() => editCard(card)} />
                              <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl surface-well">
                                <span className={cn("absolute top-1.5 right-1.5 size-2 rounded-full", tierTone(card.rank))} aria-hidden />
                                <span className="text-sm font-semibold tabular-nums">#{card.rank}</span>
                              </span>
                              <div className="pointer-events-none min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">{card.serviceName}</p>
                                <p className="flex items-center gap-1.5 text-caption text-ink-neutral">
                                  <AudienceIcon className="size-3.5 shrink-0" aria-hidden />
                                  <span className="truncate tabular-nums">{inr(card.serviceBasePrice)} value</span>
                                  {!card.isActive ? <StatusChip status="INACTIVE" size="sm" /> : null}
                                </p>
                              </div>
                              <div className="pointer-events-none shrink-0 text-right">
                                <p className="text-base font-semibold tabular-nums">{card.isActive ? `${Number((shareById.get(card.id) ?? 0).toFixed(1))}%` : "Off"}</p>
                                <p className="text-[11px] text-ink-neutral tabular-nums">weight {card.probabilityPercent}</p>
                              </div>
                              <IconButton icon={Trash2} label={`Remove ${card.serviceName}`} className="card-above shrink-0 text-ink-destructive" onClick={() => deleteCard(card)} />
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </ul>
                  </>
                )}
              </section>
            ) : null}

            {tab === "rules" ? (
              <div className="space-y-4">
                <section className="surface-card space-y-5 rounded-card p-4 sm:p-5">
                  <div>
                    <h2 className="section-title">What people earn</h2>
                    <p className="text-caption text-ink-neutral">Paid after the friend's first visit. Wallet money is rupees.</p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    <Stepper id="referrer" label="Referrer reward" hint="For the person who shared" value={settingsForm.referrerRewardPoints} onChange={setting("referrerRewardPoints")} min={0} step={10} prefix="₹" />
                    <Stepper id="welcome" label="Welcome bonus" hint="For the new customer" value={settingsForm.referredWelcomePoints} onChange={setting("referredWelcomePoints")} min={0} step={10} prefix="₹" />
                    <Stepper id="firstBooking" label="First visit discount" hint="Stacks with running offers" value={settingsForm.firstBookingDiscountPercent} onChange={setting("firstBookingDiscountPercent")} min={0} max={100} step={0.5} suffix="%" />
                  </div>
                </section>
                <section className="surface-card space-y-5 rounded-card p-4 sm:p-5">
                  <div>
                    <h2 className="section-title">Safety checks</h2>
                    <p className="text-caption text-ink-neutral">Each referral gets a risk score from 0 to 100.</p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    <Stepper id="cooling" label="Wait before paying" hint="0 pays at once" value={settingsForm.coolingHours} onChange={setting("coolingHours")} min={0} max={720} step={6} suffix="h" />
                    <Stepper id="approve" label="Auto-approve up to" hint="Lower scores pay themselves" value={settingsForm.autoApproveMaxRisk} onChange={setting("autoApproveMaxRisk")} min={0} max={100} step={1} />
                    <Stepper id="reject" label="Auto-reject from" hint="In between waits for you" value={settingsForm.autoRejectMinRisk} onChange={setting("autoRejectMinRisk")} min={1} max={100} step={1} />
                  </div>
                  <RiskZones approveMax={settingsForm.autoApproveMaxRisk} rejectMin={settingsForm.autoRejectMinRisk} />
                </section>
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Unsaved rules bar: sits above the phone tab bar */}
      <AnimatePresence>
        {settingsDirty ? (
          <motion.div role="status" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={spring.sheet} className="glass-strong fixed inset-x-3 bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+0.75rem)] z-sticky mx-auto flex max-w-xl items-center justify-between gap-2 rounded-sheet p-2.5 pl-4 shadow-float pointer-coarse:backdrop-blur-none lg:bottom-6 lg:left-[calc(var(--sidebar-w)+1rem)]">
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
              <span className="size-2 shrink-0 rounded-full bg-warning" aria-hidden /> <span className="truncate">Rules changed</span>
            </span>
            <div className="flex shrink-0 gap-2">
              <ButtonLoadingMorph variant="ghost" icon={Undo2} onClick={() => setSettingsForm(savedSettings)}>
                Discard
              </ButtonLoadingMorph>
              <ButtonLoadingMorph icon={Save} state={saveSettingsAction.state} loadingLabel="Saving…" successLabel="Saved" onClick={() => saveSettingsAction.run(saveSettings)}>
                Save
              </ButtonLoadingMorph>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {guardSheet}


      {/* Reward card editor */}
      <SlideOver
        open={cardOpen}
        onOpenChange={setCardOpen}
        title={editingCardId ? "Edit prize" : "Add prize"}
        description="A service a referrer can win free"
        icon={Gift}
        size="md"
        footer={
          <ButtonLoadingMorph icon={Save} state={saveCardAction.state} loadingLabel="Saving…" successLabel="Saved" onClick={() => saveCardAction.run(saveCard)}>
            {editingCardId ? "Save" : "Add"}
          </ButtonLoadingMorph>
        }
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <label className="relative block">
              <span className="sr-only">Find a service</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
              <input value={serviceQuery} onChange={(e) => setServiceQuery(e.target.value)} placeholder="Find a service" className="h-11 w-full rounded-control bg-muted/60 pr-3 pl-10 text-sm outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
            </label>
            <ul role="radiogroup" aria-label="Service" className="admin-scrollbar max-h-56 space-y-1 overflow-y-auto rounded-2xl bg-muted/40 p-1.5 ring-1 ring-inset ring-border/60" data-vaul-no-drag>
              {shownServices.map((service) => {
                const on = cardForm.serviceId === service.id;
                const Icon = iconForAudience(service.gender);
                return (
                  <li key={service.id}>
                    <button type="button" role="radio" aria-checked={on} onClick={() => setCardForm({ ...cardForm, serviceId: service.id })} className={cn("flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors", on ? "bg-portal text-portal-foreground" : "hover:bg-muted")}>
                      {on ? <Check className="size-4 shrink-0" weight="bold" aria-hidden /> : <Icon className="size-4 shrink-0 text-ink-neutral" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate font-semibold">{service.name}</span>
                      <span className={cn("shrink-0 text-caption tabular-nums", on ? "opacity-90" : "text-ink-neutral")}>{inr(service.basePrice)}</span>
                    </button>
                  </li>
                );
              })}
              {!shownServices.length ? <li className="py-4 text-center text-caption text-ink-neutral">No match</li> : null}
            </ul>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Stepper id="card-rank" label="Prize tier" hint="1 is the top prize" value={cardForm.rank} onChange={(value) => setCardForm({ ...cardForm, rank: value })} min={1} max={5} />
            <Stepper id="card-odds" label="Draw weight" hint="Its share is this divided by all live weights" value={cardForm.probabilityPercent} onChange={(value) => setCardForm({ ...cardForm, probabilityPercent: value })} min={0} max={100} step={0.5} suffix="%" />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-3">
            <span className="text-sm font-semibold">In the draw</span>
            <Switch checked={cardForm.isActive} onChange={(isActive) => setCardForm({ ...cardForm, isActive })} label="Card active" />
          </div>
        </div>
      </SlideOver>

      {/* Reject (destructive: reverses credit) */}
      <ConfirmSheet
        open={Boolean(rejecting)}
        onOpenChange={(open) => !open && setRejecting(null)}
        kind="destructive"
        icon={Ban}
        title="Reject referral?"
        description={rejecting ? `${rejecting.referrerName} → ${rejecting.referredName}. Credit is reversed.` : undefined}
        confirmLabel="Slide to reject"
        onConfirm={confirmReject}
      >
        <div className="space-y-3">
          <FloatingLabelInput as="textarea" label="Reason" maxLength={300} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            {REJECT_REASONS.map((reason) => (
              <button key={reason} type="button" onClick={() => setRejectReason(reason)} className={cn("tap h-9 rounded-full px-3 text-caption font-semibold ring-1 ring-inset transition-colors", rejectReason === reason ? "bg-portal/12 text-portal ring-portal/30" : "bg-card ring-border hover:bg-muted")}>
                {reason}
              </button>
            ))}
          </div>
        </div>
      </ConfirmSheet>
      {confirmSheet}
    </AdminLayout>
  );
}
