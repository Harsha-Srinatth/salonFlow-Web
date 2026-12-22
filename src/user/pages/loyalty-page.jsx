"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Check, Copy, Crown, Gift, HourglassMedium as Hourglass, Confetti as PartyPopper, ArrowsClockwise as RefreshCw, Scissors, ShareNetwork, Ticket, Trophy, UserCircle as UserRound, UsersThree as Users, Wallet } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { AnimatedTabBar, ButtonLoadingMorph, EmptyState, ErrorState, IconButton, PullToRefresh, StatusChip, useAsyncAction } from "@/components/kit";
import { UserNumber } from "@/components/kit-extra/user-number";
import { UserRewardReel } from "@/components/kit-extra/user-reward-reel";
import { UserPerksSteps, useBookService } from "@/components/kit-extra/user-perks-book";
import { SkeletonList, SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { haptic, spring } from "@/components/motion/presets";
import { saveCustomerGender } from "@/lib/customer-profile";
import { formatMoney } from "@/lib/format";
import { copyText } from "@/lib/referral";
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

function coolingLabel(coolingUntil, text) {
  if (!coolingUntil) return null;
  const ms = new Date(coolingUntil).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return text("reward any moment now", "గిఫ్ట్ త్వరలో వస్తుంది");
  const h = Math.floor(ms / 3600e3);
  const m = Math.round((ms % 3600e3) / 60e3);
  const left = h >= 1 ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
  return text(`reward in ${left}`, `${left}లో గిఫ్ట్`);
}

/** The one lacquer moment: what the customer already has, in two seconds. */
function RewardsHero({ overview, vouchersReady, spinsReady, segment, onInvite }) {
  const text = useCustomerText();
  const reduce = useReducedMotion();
  const wallet = Number(overview?.walletBalance ?? 0);
  const pending = Number(overview?.pendingCredit ?? 0);
  const member = segment !== "FREE";
  const cells = [
    { key: "vouchers", icon: Ticket, value: vouchersReady, label: text("Vouchers", "వోచర్లు"), href: vouchersReady ? "#vouchers" : "#spin" },
    { key: "spins", icon: Gift, value: spinsReady, label: text("Spins", "స్పిన్‌లు"), href: "#spin" },
    { key: "plan", icon: Crown, word: member ? segment.charAt(0) + segment.slice(1).toLowerCase() : text("Free", "ఫ్రీ"), label: text("Plan", "ప్లాన్"), to: "/user-dashboard/membership" },
  ];
  const cellCls = "min-w-0 px-2 py-3 text-center transition-colors first:rounded-l-2xl last:rounded-r-2xl hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";
  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.soft}
      className="surface-lacquer relative overflow-hidden rounded-card p-5 sm:p-7"
      aria-label={text("What you have", "మీ దగ్గర ఉన్నవి")}
    >
      <p className="flex items-center gap-2 text-caption font-semibold text-white/75">
        <Wallet className="size-4" aria-hidden /> {text("Wallet money", "వాలెట్‌లో డబ్బు")}
      </p>
      <UserNumber value={wallet} money className="mt-2 block font-display text-display-xl leading-none text-white" />
      {pending > 0 ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-caption font-semibold ring-1 ring-inset ring-white/15">
          <Hourglass className="size-3.5" aria-hidden /> {text(`${money(pending)} on the way`, `${money(pending)} త్వరలో వస్తుంది`)}
        </p>
      ) : (
        <p className="mt-2 text-sm text-white/75">{wallet > 0 ? text("Use it on any booking", "ఏ బుకింగ్‌కైనా వాడుకోవచ్చు") : text("Invite friends to fill it up", "స్నేహితులను పిలిచి వాలెట్ నింపుకోండి")}</p>
      )}

      <div className="mt-5 grid grid-cols-3 divide-x divide-white/15 rounded-2xl bg-white/10 ring-1 ring-inset ring-white/15">
        {cells.map(({ key, icon: Icon, value, word, label, href, to }) => {
          const inner = (
            <>
              {word ? <span className="block truncate font-display text-[1.25rem] leading-tight">{word}</span> : <UserNumber value={value} className="block font-display text-[1.375rem] leading-tight" />}
              <span className="mt-0.5 inline-flex items-center gap-1 text-micro font-semibold text-white/75">
                <Icon className={cn("size-3", key === "plan" && member && "text-gold")} aria-hidden /> {label}
              </span>
            </>
          );
          return to ? (
            <Link key={key} to={to} className={cellCls}>
              {inner}
            </Link>
          ) : (
            <a key={key} href={href} className={cellCls}>
              {inner}
            </a>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link to="/user-dashboard/appointments" className="shine inline-flex h-12 min-w-40 flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[hsl(var(--lacquer-base))]">
          <Scissors className="size-4" aria-hidden /> {wallet > 0 ? text("Use on a booking", "బుకింగ్‌లో వాడండి") : text("Book a visit", "బుక్ చేయండి")}
        </Link>
        <button type="button" onClick={onInvite} className="inline-flex h-12 min-w-32 flex-1 items-center justify-center gap-2 rounded-full bg-white/12 px-5 text-sm font-semibold ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/18">
          <ShareNetwork className="size-4" aria-hidden /> {text("Invite", "పిలవండి")}
        </button>
      </div>
    </motion.section>
  );
}

function VoucherCard({ win, index, onBook }) {
  const text = useCustomerText();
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
      <div className={cn("grid w-14 shrink-0 place-items-center border-r-2 border-dashed", used ? "border-border text-ink-neutral" : "border-gold/40 text-ink-warning")}>
        <Ticket className="size-6" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 py-4 pl-3.5 pr-2">
        <p className={cn("truncate font-semibold", used && "text-ink-neutral line-through decoration-1")}>{win.serviceName}</p>
        <p className="text-caption text-ink-neutral">{used ? text("Used", "వాడేశారు") : text(`Free, won ${shortDate(win.wonAt)}`, `ఫ్రీ, ${shortDate(win.wonAt)}న గెలిచారు`)}</p>
      </div>
      <div className="flex items-center pr-3">
        {used ? (
          <span className="rounded-full bg-muted px-2.5 py-1 text-micro font-bold text-ink-neutral">{text("Used", "వాడేశారు")}</span>
        ) : (
          <button type="button" onClick={() => onBook(win)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground shadow-soft transition-transform active:scale-[0.97]">
            {text("Book free", "ఫ్రీగా బుక్")} <ArrowRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </motion.li>
  );
}

/** How referrals work, plus the code and the one Invite button. */
function InviteEarnCard({ code, link, onInvite }) {
  const text = useCustomerText();
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (await copyText(link)) {
      setCopied(true);
      haptic("success");
      notify.success(text("Link copied", "లింక్ కాపీ అయింది"));
      setTimeout(() => setCopied(false), 1800);
    } else notify.error(text("Couldn't copy the link", "లింక్ కాపీ కాలేదు"));
  }
  return (
    <section id="invite" className="surface-card scroll-mt-24 space-y-4 rounded-card p-5 sm:p-6" aria-label={text("Invite and earn", "పిలిచి గిఫ్ట్ పొందండి")}>
      <SectionHeading title={text("Invite and earn", "పిలిచి గిఫ్ట్ పొందండి")} note={text("Three easy steps", "మూడు సులభమైన స్టెప్స్")} className="mb-0" />
      <UserPerksSteps
        steps={[
          { icon: ShareNetwork, title: text("Send your link", "మీ లింక్ పంపండి"), note: text("Share it any way you like", "ఎలాగైనా షేర్ చేయండి") },
          { icon: Scissors, title: text("Friend visits", "స్నేహితులు సెలూన్‌కి వస్తారు"), note: text("Their first visit counts", "వారి మొదటి విజిట్ లెక్క") },
          { icon: Gift, title: text("You get rewards", "మీకు గిఫ్ట్‌లు"), note: text("Wallet money and a gift spin", "వాలెట్ డబ్బు, ఒక గిఫ్ట్ స్పిన్") },
        ]}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="surface-well flex min-w-0 flex-1 items-center gap-2 rounded-full p-1 pl-5">
          <span className="min-w-0 flex-1">
            <span className="block text-micro font-semibold text-ink-neutral">{text("Your code", "మీ కోడ్")}</span>
            <span className="block truncate font-semibold tracking-[0.14em] tabular-nums">{code}</span>
          </span>
          <IconButton icon={copied ? Check : Copy} label={text("Copy invite link", "లింక్ కాపీ చేయండి")} variant="ghost" onClick={() => void copy()} className="rounded-full" />
        </div>
        <button type="button" onClick={onInvite} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-portal px-6 text-sm font-semibold text-portal-foreground shadow-soft sm:shrink-0">
          <ShareNetwork className="size-4" aria-hidden /> {text("Invite friends", "స్నేహితులను పిలవండి")}
        </button>
      </div>
    </section>
  );
}

export default function UserLoyaltyPage() {
  const text = useCustomerText();
  const { appUser, refresh } = useAuth();
  const isUser = appUser?.role === "USER";
  const openInvite = useInvite();
  const bookService = useBookService();
  const reduce = useReducedMotion();
  const { overview, loading, error, reload, referralCode, referralLink } = useLoyalty({ enabled: isUser });
  const [vault, setVault] = useState({ cards: [], pendingDraws: [], wins: [], needsGender: false, loaded: false });
  const [savingGender, setSavingGender] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [prize, setPrize] = useState(null);
  const [spinCards, setSpinCards] = useState(null);
  const [historyTab, setHistoryTab] = useState("friends");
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
      notify.success(text("Saved", "సేవ్ అయింది"));
    } catch (err) {
      notify.error(text("Couldn't save", "సేవ్ కాలేదు"), { description: err.message });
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
      notify.reward(text(`You won ${result.card.serviceName}`, `మీరు ${result.card.serviceName} గెలిచారు`), { description: text("Saved to your vouchers", "మీ వోచర్లలో సేవ్ అయింది") });
      await loadVault();
    } catch (err) {
      setSpinCards(null);
      notify.error(text("Couldn't draw a reward", "గిఫ్ట్ రాలేదు, మళ్లీ ప్రయత్నించండి"), { description: err.message });
      throw err;
    } finally {
      landedRef.current = null;
      setDrawing(false);
    }
  }

  function bookVoucher(win) {
    bookService(win.serviceId, {
      title: text(`${win.serviceName} added`, `${win.serviceName} యాడ్ అయింది`),
      description: text("Your free voucher is applied when you book", "బుక్ చేసేటప్పుడు మీ ఫ్రీ వోచర్ వాడబడుతుంది"),
    });
  }

  const drawsReady = vault.pendingDraws.length;
  const rewardCards = spinCards ?? vault.cards;
  const wins = [...vault.wins].sort((a, b) => Number(a.status === "USED") - Number(b.status === "USED"));
  const vouchersReady = wins.filter((w) => w.status !== "USED").length;
  const segment = `${appUser?.membershipSegment ?? "FREE"}`.toUpperCase();
  const canSpin = drawsReady > 0 && rewardCards.length > 0 && !vault.needsGender;

  const spinSection = (
    <section id="spin" className="surface-card scroll-mt-24 space-y-4 rounded-card p-5 sm:p-6" aria-label={text("Spin for a gift", "గిఫ్ట్ కోసం స్పిన్")}>
      <SectionHeading
        title={text("Spin for a gift", "గిఫ్ట్ కోసం స్పిన్ చేయండి")}
        note={text("One spin for each friend's first visit", "ప్రతి స్నేహితుని మొదటి విజిట్‌కు ఒక స్పిన్")}
        className="mb-0"
        trailing={
          drawsReady ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gold/16 px-3 py-1 text-caption font-bold text-ink-warning">
              <PartyPopper className="size-3.5" aria-hidden /> {text(`${drawsReady} ready`, `${drawsReady} రెడీ`)}
            </span>
          ) : null
        }
      />

      {vault.needsGender ? (
        <div className="space-y-3 rounded-2xl bg-portal/8 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <UserRound className="size-4 text-portal" aria-hidden /> {text("Pick one to unlock every card", "అన్ని కార్డ్‌లు చూడటానికి ఒకటి ఎంచుకోండి")}
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              ["FEMALE", text("Female", "మహిళ")],
              ["MALE", text("Male", "పురుషుడు")],
              ["OTHER", text("Other", "ఇతరులు")],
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
        <EmptyState illustration="gift" title={text("Cards coming soon", "కార్డ్‌లు త్వరలో")} description={text("The salon is choosing this season's prizes.", "ఈ సీజన్ గిఫ్ట్‌లను సెలూన్ ఎంచుకుంటోంది.")} compact className="bg-transparent" />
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
            <span className="block font-display text-[1.25rem] leading-tight">{text(`${prize.serviceName}, free`, `${prize.serviceName}, ఫ్రీ`)}</span>
            <span className="block text-caption text-ink-neutral">
              {text("Worth", "విలువ")} <span className="tabular-nums">{money(prize.serviceBasePrice)}</span>. {text("Saved to your vouchers.", "మీ వోచర్లలో ఉంది.")}
            </span>
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPrize(null);
                setWon(false);
                setSpinCards(null);
              }}
              className="h-11 rounded-full bg-card px-5 text-sm font-semibold shadow-soft"
            >
              {text("Done", "సరే")}
            </button>
            {prize.serviceId ? (
              <button type="button" onClick={() => bookVoucher(prize)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft">
                {text("Book free", "ఫ్రీగా బుక్")} <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        </motion.div>
      ) : null}

      {!won && !vault.needsGender && vault.loaded ? (
        <div className="flex justify-center">
          {canSpin || drawing ? (
            <ButtonLoadingMorph state={draw.state} icon={Gift} variant="gold" size="lg" disabled={drawing} loadingLabel={text("Spinning…", "తిరుగుతోంది…")} successLabel={text("You won!", "మీరు గెలిచారు!")} onClick={() => draw.run(handleDraw)}>
              {text(`Spin for a gift (${drawsReady})`, `గిఫ్ట్ కోసం స్పిన్ చేయండి (${drawsReady})`)}
            </ButtonLoadingMorph>
          ) : (
            <ButtonLoadingMorph icon={ShareNetwork} variant="secondary" size="lg" onClick={openInvite}>
              {text("Invite a friend to earn a spin", "స్పిన్ కోసం స్నేహితులను పిలవండి")}
            </ButtonLoadingMorph>
          )}
        </div>
      ) : null}
    </section>
  );

  const inviteSection = referralCode ? <InviteEarnCard code={referralCode} link={referralLink} onInvite={openInvite} /> : null;

  return (
    <UserLayout pageTitle="Rewards" subtitle="Wallet credit, referrals and free-service draws" width="lg" actions={<IconButton icon={RefreshCw} label={text("Refresh", "రిఫ్రెష్")} className="hidden sm:inline-grid" onClick={() => void reloadAll()} />}>
      <PullToRefresh onRefresh={reloadAll}>
        <div className="space-y-6">
          {loading ? (
            <SkeletonShimmer className="h-72 rounded-card" />
          ) : error && !overview ? (
            <ErrorState title={text("Couldn't load rewards", "గిఫ్ట్‌లు లోడ్ కాలేదు")} onRetry={reloadAll} />
          ) : (
            <RewardsHero overview={overview} vouchersReady={vouchersReady} spinsReady={drawsReady} segment={segment} onInvite={openInvite} />
          )}

          {/* Use it: vouchers book straight into the booking flow. */}
          {wins.length ? (
            <section id="vouchers" aria-label={text("My vouchers", "నా వోచర్లు")} className="scroll-mt-24">
              <SectionHeading
                title={text("My vouchers", "నా వోచర్లు")}
                note={vouchersReady ? text("Free services, ready to book", "ఫ్రీ సర్వీసులు, బుక్ చేసుకోండి") : text("All used. Spin again to win more.", "అన్నీ వాడేశారు. మళ్లీ స్పిన్ చేసి గెలవండి.")}
              />
              <ul className="grid gap-3 sm:grid-cols-2">
                {wins.map((win, i) => (
                  <VoucherCard key={win.id} win={win} index={i} onBook={bookVoucher} />
                ))}
              </ul>
            </section>
          ) : null}

          {/* Earn more: a ready spin comes first, otherwise the invite explainer. */}
          {drawsReady > 0 ? (
            <>
              {spinSection}
              {inviteSection}
            </>
          ) : (
            <>
              {inviteSection}
              {spinSection}
            </>
          )}

          {/* History: friends and wallet in one card. */}
          <section id="referrals" aria-label={text("History", "చరిత్ర")} className="surface-card scroll-mt-24 space-y-3 rounded-card p-4 sm:p-6">
            <AnimatedTabBar
              items={[
                { value: "friends", label: text("Friends", "స్నేహితులు"), icon: Users },
                { value: "wallet", label: text("Wallet history", "వాలెట్ లెక్కలు"), icon: Wallet },
              ]}
              value={historyTab}
              onChange={setHistoryTab}
              size="sm"
              fullWidth
              label={text("History", "చరిత్ర")}
            />
            {loading ? (
              <SkeletonList rows={3} />
            ) : historyTab === "friends" ? (
              !overview?.referrals?.length ? (
                <EmptyState
                  variant="row"
                  bare
                  illustration="queue"
                  title={text("No friends yet", "ఇంకా ఎవరూ లేరు")}
                  description={text("Friends you invite show up here.", "మీరు పిలిచిన స్నేహితులు ఇక్కడ కనిపిస్తారు.")}
                  action={
                    referralLink ? (
                      <button type="button" onClick={openInvite} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground">
                        <ShareNetwork className="size-4" aria-hidden /> {text("Invite", "పిలవండి")}
                      </button>
                    ) : null
                  }
                />
              ) : (
                <ul className="divide-y divide-border/60">
                  <AnimatePresence initial={false}>
                    {overview.referrals.map((referral, i) => {
                      const countdown = referral.status === "COOLING" ? coolingLabel(referral.coolingUntil, text) : null;
                      return (
                        <motion.li
                          key={referral.id}
                          initial={reduce ? false : { opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(i, 8) * 0.05 }}
                          className="flex items-center gap-3 py-3"
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/12 font-semibold text-portal">{`${referral.referredName ?? "?"}`.charAt(0).toUpperCase()}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{referral.referredName}</p>
                            <p className="text-caption text-ink-neutral">
                              {shortDate(referral.createdAt)}
                              {countdown ? `, ${countdown}` : ""}
                            </p>
                          </div>
                          <StatusChip status={referral.status} audience="customer" size="sm" />
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )
            ) : !overview?.transactions?.length ? (
              <EmptyState variant="row" bare icon={Wallet} title={text("No activity yet", "ఇంకా లెక్కలు లేవు")} description={text("Credits and spends appear here.", "వచ్చిన డబ్బు, వాడిన డబ్బు ఇక్కడ కనిపిస్తాయి.")} />
            ) : (
              <ul className="divide-y divide-border/60">
                {overview.transactions.map((tx, i) => {
                  const credit = tx.type === "CREDIT";
                  return (
                    <motion.li
                      key={tx.id}
                      initial={reduce ? false : { opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ ...spring.soft, delay: reduce ? 0 : Math.min(i, 8) * 0.05 }}
                      className="flex items-center gap-3 py-3"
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
      </PullToRefresh>
    </UserLayout>
  );
}
