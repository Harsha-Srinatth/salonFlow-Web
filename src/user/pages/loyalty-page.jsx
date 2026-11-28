"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, Gift, HourglassMedium as Hourglass, Confetti as PartyPopper, ArrowsClockwise as RefreshCw, Sparkle as Sparkles, Ticket, Trophy, UserCircle as UserRound, UsersThree as Users, Wallet } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ButtonLoadingMorph, EmptyState, ErrorState, IconButton, PullToRefresh, ReferralShareCard, StatusChip, useAsyncAction } from "@/components/kit";
import { UserNumber } from "@/components/kit-extra/user-number";
import { UserRewardReel } from "@/components/kit-extra/user-reward-reel";
import { SkeletonCard, SkeletonList, SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { haptic, spring } from "@/components/motion/presets";
import { saveCustomerGender } from "@/lib/customer-profile";
import { formatMoney } from "@/lib/format";
import { formatIsoDate, salonDateOf } from "@/lib/salon-date";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { UserLayout } from "../portal/user-layout";
import { useCustomerText, useInvite } from "../portal/user-frame-context";
import { useLoyalty } from "../lib/use-loyalty";
import { drawRewardCard, fetchRewardVault } from "../lib/user-api";
import { SectionHeading } from "../components/section-heading";

const money = (n) => formatMoney(n);
const shortDate = (iso) => (iso ? formatIsoDate(salonDateOf(iso), { day: "numeric", month: "short" }) : "");

function rewardCardForDisplay(card) {
  if (card.serviceTargetGender !== "UNISEX" || card.serviceImageAudienceChecked) return card;
  return { ...card, serviceImageUrl: null };
}

function coolingLabel(coolingUntil) {
  if (!coolingUntil) return null;
  const ms = new Date(coolingUntil).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "any moment now";
  const h = Math.floor(ms / 3600e3);
  const m = Math.round((ms % 3600e3) / 60e3);
  return h >= 1 ? `in ${h}h ${m}m` : `in ${Math.max(1, m)} min`;
}

function VoucherCard({ win, index }) {
  const reduce = useReducedMotion();
  const used = win.status === "USED";
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(index, 8) * 0.06 }}
      className={cn(
        "relative isolate flex items-stretch overflow-hidden rounded-card",
        used ? "surface-well" : "shine shine-auto bg-[radial-gradient(120%_140%_at_0%_50%,hsl(var(--gold)/0.18),hsl(var(--card))_60%)] shadow-[0_0_0_1px_hsl(var(--gold)/0.4),var(--shadow-soft)]"
      )}
    >
      <div className={cn("grid w-16 shrink-0 place-items-center border-r-2 border-dashed", used ? "border-border text-ink-neutral" : "border-gold/40 text-ink-warning")}>
        <Ticket className="size-6" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 p-4">
        <p className={cn("truncate font-semibold", used && "text-ink-neutral line-through decoration-1")}>{win.serviceName}</p>
        <p className="text-caption text-ink-neutral">Won {shortDate(win.wonAt)}</p>
      </div>
      <div className="flex items-center pr-4">
        <span className={cn("rounded-full px-2.5 py-1 text-micro font-bold", used ? "bg-muted text-ink-neutral" : "bg-gold/20 text-ink-warning")}>{used ? "Used" : "Ready to use"}</span>
      </div>
    </motion.li>
  );
}

export default function UserLoyaltyPage() {
  const text = useCustomerText();
  const { appUser, refresh } = useAuth();
  const isUser = appUser?.role === "USER";
  const openInvite = useInvite();
  const reduce = useReducedMotion();
  const { overview, loading, error, reload, referralCode, referralLink } = useLoyalty({ enabled: isUser });
  const [vault, setVault] = useState({ cards: [], pendingDraws: [], wins: [], needsGender: false, loaded: false });
  const [savingGender, setSavingGender] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [prize, setPrize] = useState(null);
  const [spinCards, setSpinCards] = useState(null);
  const draw = useAsyncAction({ successMs: 600 });

  const loadVault = useCallback(async () => {
    try {
      const data = await fetchRewardVault();
      setVault({ cards: (data.cards ?? []).map(rewardCardForDisplay), pendingDraws: data.pendingDraws ?? [], wins: data.wins ?? [], needsGender: Boolean(data.needsGender), loaded: true });
    } catch {
      // The vault is a bonus layer on top of wallet/referrals: a failed load shouldn't block the page.
      setVault((v) => ({ ...v, loaded: true }));
    }
  }, []);

  useEffect(() => {
    if (isUser) void loadVault();
  }, [isUser, loadVault]);

  const reloadAll = useCallback(() => Promise.allSettled([reload(), loadVault()]), [reload, loadVault]);

  async function handleSetGender(value) {
    setSavingGender(true);
    try {
      await saveCustomerGender(value);
      await refresh();
      await loadVault();
      notify.success("Saved");
    } catch (err) {
      notify.error("Couldn't save", { description: err.message });
    } finally {
      setSavingGender(false);
    }
  }

  // Resolved by the reel once it has landed on the prize.
  const landedRef = useRef(null);
  const [won, setWon] = useState(false);

  async function handleDraw() {
    const nextDraw = vault.pendingDraws[0];
    if (!nextDraw || drawing || !vault.cards.length) return;
    setSpinCards(vault.cards);
    setDrawing(true);
    setPrize(null);
    setWon(false);
    haptic("tap");
    try {
      const landed = new Promise((resolve) => (landedRef.current = resolve));
      const [result] = await Promise.all([drawRewardCard(nextDraw.referralId), new Promise((r) => setTimeout(r, reduce ? 0 : 700))]);
      setPrize(rewardCardForDisplay(result.card));
      await landed;
      setWon(true);
      notify.reward(`You won ${result.card.serviceName}`, { description: "Saved to your vouchers" });
      await loadVault();
    } catch (err) {
      setSpinCards(null);
      notify.error("Couldn't draw a reward", { description: err.message });
      throw err;
    } finally {
      landedRef.current = null;
      setDrawing(false);
    }
  }

  const invited = Number(overview?.totalReferred ?? 0);
  const rewarded = Number(overview?.totalRewarded ?? 0);
  const drawsReady = vault.pendingDraws.length;
  const rewardCards = spinCards ?? vault.cards;

  return (
    <UserLayout pageTitle="Rewards" subtitle="Wallet credit, referrals and free-service draws" width="lg" actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void reloadAll()} />}>
      <PullToRefresh onRefresh={reloadAll}>
        <div className="space-y-6">
          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              <SkeletonCard className="min-h-56" />
              <SkeletonCard className="min-h-56" />
            </div>
          ) : error && !overview ? (
            <ErrorState title="Couldn't load rewards" onRetry={reloadAll} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Wallet */}
              <section className="aurora surface-card flex flex-col justify-between gap-6 overflow-hidden rounded-card p-6" aria-label="Wallet">
                <div className="relative z-[2]">
                  <p className="flex items-center gap-2 text-caption font-semibold text-ink-neutral">
                    <Wallet className="size-4" aria-hidden /> {text("Wallet balance", "????????? ?????")}
                  </p>
                  <UserNumber value={Number(overview?.walletBalance ?? 0)} money className="mt-2 block font-display text-display-xl leading-none text-portal" />
                  {Number(overview?.pendingCredit ?? 0) > 0 ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-info/10 px-3 py-1 text-caption font-semibold text-ink-info">
                      <Hourglass className="size-3.5" aria-hidden /> {money(overview.pendingCredit)} verifying
                    </p>
                  ) : (
                    <p className="mt-2 text-caption text-ink-neutral">Spend it on any booking</p>
                  )}
                </div>
                <div className="surface-well relative z-[2] grid grid-cols-3 divide-x divide-border/70 rounded-2xl">
                  {[
                    { icon: Users, value: invited, label: "Invited" },
                    { icon: Hourglass, value: Number(overview?.totalPending ?? 0), label: "Pending" },
                    { icon: Trophy, value: rewarded, label: "Rewarded" },
                  ].map(({ icon: Icon, value, label }) => (
                    <a key={label} href="#referrals" className="px-3 py-3 text-center transition-colors first:rounded-l-2xl last:rounded-r-2xl hover:bg-portal/[0.06]">
                      <UserNumber value={value} className="block font-display text-[1.375rem] leading-tight" />
                      <p className="mt-0.5 inline-flex items-center gap-1 text-micro font-semibold text-ink-neutral">
                        <Icon className="size-3" aria-hidden /> {label}
                      </p>
                    </a>
                  ))}
                </div>
              </section>

              {referralCode ? (
                <ReferralShareCard
                  code={referralCode}
                  link={referralLink}
                  pendingCredit={Number(overview?.pendingCredit ?? 0)}
                  progress={invited > 0 ? { current: rewarded, target: invited, label: "Friends rewarded" } : undefined}
                  onInvite={openInvite}
                />
              ) : null}
            </div>
          )}

          {/* Reward vault */}
          <section className="surface-card space-y-4 rounded-card p-5 sm:p-6" aria-label="Reward vault">
            <SectionHeading
              title={text("Spin for a gift", "?????? ???? ?????? ??????")}
              note={text("Get one spin when a friend visits for the first time.", "?? ?????????? ????????? ????? ???? ?? ?????? ????????.")}
              className="mb-0"
              trailing={
                drawsReady ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/16 px-3 py-1 text-caption font-bold text-ink-warning">
                    <PartyPopper className="size-3.5" aria-hidden /> {drawsReady} ready
                  </span>
                ) : null
              }
            />

            {vault.needsGender ? (
              <div className="space-y-3 rounded-2xl bg-portal/8 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <UserRound className="size-4 text-portal" aria-hidden /> Pick your gender to unlock every card
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    ["MALE", "Male"],
                    ["FEMALE", "Female"],
                    ["OTHER", "Other"],
                  ].map(([value, label]) => (
                    <button key={value} type="button" disabled={savingGender} onClick={() => void handleSetGender(value)} className="surface-card surface-card-hover h-11 rounded-full px-5 text-sm font-semibold disabled:opacity-50">
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {!vault.loaded ? (
              <div className="flex justify-center gap-3 overflow-hidden py-5">
                {[0, 1, 2].map((i) => (
                  <SkeletonShimmer key={i} className={cn("aspect-[3/4] w-[196px] shrink-0 rounded-[22px] sm:w-[236px]", i !== 1 && "scale-90 opacity-60")} />
                ))}
              </div>
            ) : rewardCards.length ? (
              <div className="-mx-5 sm:-mx-6">
                <UserRewardReel cards={rewardCards} spinning={drawing} winner={prize} onLanded={() => landedRef.current?.()} />
              </div>
            ) : (
              <EmptyState illustration="gift" title="Cards coming soon" description="The salon is choosing this season's prizes." compact className="bg-transparent" />
            )}

            {won && prize ? (
              <motion.div
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={spring.soft}
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-2xl bg-gold/12 p-4 shadow-[inset_0_0_0_1px_hsl(var(--gold)/0.35)]"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-gold-foreground">
                  <Trophy className="size-5" weight="fill" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.25rem] leading-tight">{prize.serviceName}, free</span>
                  <span className="block text-caption text-ink-neutral">
                    Worth <span className="tabular-nums">{money(prize.serviceBasePrice)}</span>. Saved to your vouchers.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPrize(null);
                    setWon(false);
                    setSpinCards(null);
                  }}
                  className="h-11 rounded-full bg-card px-5 text-sm font-semibold shadow-soft"
                >
                  Done
                </button>
              </motion.div>
            ) : null}

            {!won ? (
              <div className="flex justify-center">
                <ButtonLoadingMorph
                  state={draw.state}
                  icon={Gift}
                  variant={drawsReady && !vault.needsGender ? "gold" : "secondary"}
                  size="lg"
                  disabled={!drawsReady || !vault.cards.length || vault.needsGender || drawing}
                  loadingLabel="Spinning…"
                  successLabel="You won!"
                  onClick={() => draw.run(handleDraw)}
                >
                  {vault.needsGender ? text("Add gender to spin", "?????? ???? ?? ??????? ???????") : drawsReady ? text(`Spin for a gift (${drawsReady})`, `?????? ???? ?????? ?????? (${drawsReady})`) : text("Invite a friend to earn a spin", "?????? ???? ??????????? ????? ??????")}
                </ButtonLoadingMorph>
              </div>
            ) : null}
          </section>

          {/* Vouchers */}
          {vault.wins.length ? (
            <section aria-label="My vouchers">
              <SectionHeading title={text("My vouchers", "?? ???????")} note={text("Use a voucher when you book that service.", "? ??????? ???? ??????????? ????? ??????.")} />
              <ul className="grid gap-3 sm:grid-cols-2">
                {vault.wins.map((win, i) => (
                  <VoucherCard key={win.id} win={win} index={i} />
                ))}
              </ul>
            </section>
          ) : null}

          {/* Referrals + activity */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section id="referrals" aria-label="Referrals" className="scroll-mt-24">
              <SectionHeading title={text("Friends you invited", "???? ????? ????? ??????????")} />
              {loading ? (
                <SkeletonList rows={3} />
              ) : !overview?.referrals?.length ? (
                <EmptyState
                  variant="row"
                  illustration="queue"
                  title="No referrals yet"
                  description="Friends you invite show up here."
                  action={
                    referralLink ? (
                      <button type="button" onClick={openInvite} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground">
                        <Gift className="size-4" aria-hidden /> Invite
                      </button>
                    ) : null
                  }
                />
              ) : (
                <ul className="space-y-2">
                  <AnimatePresence initial={false}>
                    {overview.referrals.map((referral, i) => {
                      const countdown = referral.status === "COOLING" ? coolingLabel(referral.coolingUntil) : null;
                      return (
                        <motion.li
                          key={referral.id}
                          initial={reduce ? false : { opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(i, 8) * 0.05 }}
                          className="surface-card flex items-center gap-3 rounded-2xl p-3"
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/12 font-semibold text-portal">{`${referral.referredName ?? "?"}`.charAt(0).toUpperCase()}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{referral.referredName}</p>
                            <p className="text-caption text-ink-neutral">
                              {shortDate(referral.createdAt)}
                              {countdown ? `, reward ${countdown}` : ""}
                            </p>
                          </div>
                          <StatusChip status={referral.status} audience="customer" size="sm" />
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </section>

            <section aria-label="Wallet activity">
              <SectionHeading title={text("Wallet history", "?????? ???????")} />
              {loading ? (
                <SkeletonList rows={3} />
              ) : !overview?.transactions?.length ? (
                <EmptyState variant="row" icon={Wallet} title="No activity yet" description="Credits and spends appear here." />
              ) : (
                <ul className="space-y-2">
                  {overview.transactions.map((tx, i) => {
                    const credit = tx.type === "CREDIT";
                    return (
                      <motion.li
                        key={tx.id}
                        initial={reduce ? false : { opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(i, 8) * 0.05 }}
                        className="surface-card flex items-center gap-3 rounded-2xl p-3"
                      >
                        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", credit ? "bg-success/12 text-ink-success" : "bg-muted text-ink-neutral")}>
                          {credit ? <ArrowDownLeft className="size-5" aria-hidden /> : <ArrowUpRight className="size-5" aria-hidden />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{tx.description || tx.source}</p>
                          <p className="text-caption text-ink-neutral">{shortDate(tx.createdAt)}</p>
                        </div>
                        <p className={cn("shrink-0 font-display text-[1.0625rem] tabular-nums", credit && "text-ink-success")}>
                          {credit ? "+" : "−"}
                          {money(tx.amount)}
                        </p>
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      </PullToRefresh>
    </UserLayout>
  );
}
