"use client";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CalendarCheck as CalendarCheck2,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Crown,
  Gift,
  HourglassMedium as Hourglass,
  ArrowsClockwise as RefreshCw,
  Scissors,
  ShareNetwork as Share2,
  PiggyBank as Sparkles,
  UserCircle as UserRound,
  UsersThree as Users,
  Wallet,
  ArrowUpRight,
  MapPin,
  Star,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { IconButton, PullToRefresh, QueuePosition, StatusChip } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { haptic, interaction, spring } from "@/components/motion/presets";
import { UserCountdown } from "@/components/kit-extra/user-countdown";
import { UserCarousel } from "@/components/kit-extra/user-carousel";
import { UserNumber } from "@/components/kit-extra/user-number";
import { formatIsoDate, salonDateIso, salonDateOf, salonRelativeDayLabel, salonTimeLabel } from "@/lib/salon-date";
import { formatWaitLabel } from "@/lib/queue-utils";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { copyText } from "@/lib/referral";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { downloadBookingIcs, directionsHref } from "@/lib/calendar-file";
import { formatAddress, useBusinessInfo } from "@/lib/business-info";
import { fetchCustomerFeedback } from "../lib/user-api";
import { applyCustomerComboOffer, fetchCustomerBookings, fetchCustomerOffers } from "@/store/customer-bookings-slice";
import { fetchMyQueueStatus, fetchQueueBoard } from "@/store/queue-slice";
import { UserLayout } from "../portal/user-layout";
import { useCustomerText, useInvite } from "../portal/user-frame-context";
import { USER_NAV } from "../portal/user-nav";
import { useLoyalty } from "../lib/use-loyalty";
import { nextUpcoming } from "../lib/bookings";
import { SectionHeading } from "../components/section-heading";
import { ComboCard, DealCard, GlobalDiscountCard } from "../components/offer-cards";

const QUICK = USER_NAV.filter(({ label }) => ["Book", "Bookings", "Queue"].includes(label));

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "A stylist is free" / "Next free in 20 min" from the live board, or null when unknown. */
function freeLabel(summary) {
  const next = summary?.nextWalkInWaitMinutes;
  if (next == null) return null;
  return next === 0 ? "A stylist is free now" : `Next stylist free in ${formatWaitLabel(next)}`;
}

/** The one lacquer surface on Home: the next visit, or the invitation to book one. */
function NextVisitHero({ booking, loading, summary }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  if (loading) return <SkeletonShimmer className="h-60 rounded-card sm:h-64" />;

  if (!booking) {
    const free = freeLabel(summary);
    return (
      <section aria-label={text("Book a visit", "బుక్ చేయండి")} className="surface-lacquer flex flex-col gap-5 rounded-card p-5 sm:p-7">
        <div>
          <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
            <CalendarPlus className="size-4" aria-hidden /> {text("No booking yet", "ఇంకా బుకింగ్ లేదు")}
          </p>
          <p className="mt-2 text-xl font-semibold leading-snug">{text("Pick a service and a time.", "సర్వీస్, టైమ్ ఎంచుకోండి.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <motion.div whileTap={reduce ? undefined : interaction.press}>
            <Link
              to="/user-dashboard/appointments"
              onClick={() => haptic("tap")}
              className="shine inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[hsl(var(--lacquer-base))] shadow-[0_8px_24px_-12px_black]"
            >
              {text("Book a visit", "బుక్ చేయండి")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </motion.div>
          {free ? (
            <span className="inline-flex items-center gap-2 text-caption font-semibold text-white/80">
              <span className="relative grid size-2">
                <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-emerald-300" />
                <span className="relative size-2 rounded-full bg-emerald-300" />
              </span>
              {free}
            </span>
          ) : null}
        </div>
      </section>
    );
  }

  const dayIso = salonDateOf(booking.startsAt);
  return (
    <section aria-label={text("Next visit", "మీ తర్వాతి బుకింగ్")} className="surface-lacquer relative flex flex-col gap-5 rounded-card p-5 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
            <CalendarCheck2 className="size-4" aria-hidden /> {text("Next visit", "మీ తర్వాతి బుకింగ్")}
          </p>
          <p className="mt-2 line-clamp-2 font-display text-[1.75rem] leading-[1.12] sm:text-[2.125rem]">{booking.service ?? "Appointment"}</p>
        </div>
        <StatusChip status={booking.status} booking={booking} audience="customer" className="shrink-0 bg-white/95! text-[hsl(var(--lacquer-base))]! ring-0!" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="space-y-1.5 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <Clock className="size-4 text-white/70" aria-hidden />
            {salonRelativeDayLabel(dayIso)}, {salonTimeLabel(booking.startsAt)}
          </p>
          <p className="flex items-center gap-2 text-white/85">
            <UserRound className="size-4 text-white/70" aria-hidden />
            {booking.stylistName ?? text("We'll assign a stylist", "స్టైలిస్ట్‌ని మేమే చూస్తాం")}
          </p>
        </div>
        <UserCountdown to={booking.startsAt} className="text-[1.75rem]" />
      </div>
      <VisitShortcuts booking={booking} />
      <Link to="/user-dashboard/booking-history" className="self-start rounded-full bg-white px-5 py-3 text-sm font-semibold text-[hsl(var(--lacquer-base))]">
        {text("See booking", "బుకింగ్ చూడండి")}
      </Link>
    </section>
  );
}

/** Add to calendar and directions, the two things people do right after booking. Sit above the card link. */
function VisitShortcuts({ booking }) {
  const { info } = useBusinessInfo();
  const profile = info?.profile;
  const address = formatAddress(profile);
  const pill = "relative z-[1] inline-flex h-10 items-center gap-1.5 rounded-full bg-white/12 px-4 text-sm font-semibold ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20";
  return (
    <div className="-mt-2 flex flex-wrap gap-2">
      <button
        type="button"
        className={pill}
        onClick={() => {
          if (downloadBookingIcs(booking, { location: address, salonName: profile?.businessName || "Sahasra" })) notify.success("Calendar file ready", { description: "Open it to add the visit to your calendar." });
        }}
      >
        <CalendarPlus className="size-4" aria-hidden /> Add to calendar
      </button>
      {address ? (
        <a href={directionsHref(address)} target="_blank" rel="noopener noreferrer" className={pill}>
          <MapPin className="size-4" aria-hidden /> Directions
        </a>
      ) : null}
    </div>
  );
}

/**
 * "How was your visit?" on Home for the latest completed, unrated visit in the last two weeks.
 * Tapping a star opens the full review sheet on Your bookings with that rating already picked.
 */
function RateLastVisit({ bookings }) {
  const text = useCustomerText();
  const navigate = useNavigate();
  const [reviewed, setReviewed] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem("rate_prompt_dismissed") ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    let alive = true;
    fetchCustomerFeedback()
      .then((data) => alive && setReviewed(new Set((data.feedback ?? []).map((f) => f.bookingId))))
      .catch(() => alive && setReviewed(null));
    return () => {
      alive = false;
    };
  }, []);
  if (!reviewed) return null;
  const cutoff = Date.now() - 14 * 86_400_000;
  const target = bookings
    .filter((b) => normalizeBookingStatus(b.status) === "COMPLETED" && !reviewed.has(b.id) && new Date(b.startsAt).getTime() > cutoff)
    .sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt))[0];
  if (!target || dismissed === target.id) return null;
  const go = (stars) => navigate(`/user-dashboard/booking-history?tab=past&rate=${encodeURIComponent(target.id)}&stars=${stars}`);
  return (
    <section aria-label="Rate your last visit" className="surface-card rounded-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[1.25rem] leading-snug">{text("How was your last visit?", "పోయినసారి సర్వీస్ ఎలా ఉంది?")}</p>
          <p className="mt-0.5 text-caption text-ink-neutral">
            {[target.stylistName ? `With ${target.stylistName}` : "", formatIsoDate(salonDateOf(target.startsAt), { day: "numeric", month: "short" })].filter(Boolean).join(", ")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDismissed(target.id);
            try {
              localStorage.setItem("rate_prompt_dismissed", target.id);
            } catch {
              /* private mode */
            }
          }}
          className="h-9 shrink-0 rounded-full px-3 text-caption font-semibold text-ink-neutral hover:bg-muted"
        >
          {text("Not now", "ఇప్పుడు వద్దు")}
        </button>
      </div>
      <div className="mt-3 flex gap-1" role="group" aria-label="Pick a rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => go(n)} aria-label={`${n} star${n > 1 ? "s" : ""}`} className="group grid size-12 place-items-center rounded-full transition-colors hover:bg-gold/12">
            <Star className="size-8 text-ink-warning/50 transition-colors group-hover:text-ink-warning" weight="duotone" aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}

function QuickActions({ showBook }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  return (
    <nav aria-label={text("Quick links", "ముఖ్యమైన లింకులు")} className={cn("grid gap-2 sm:gap-3", showBook ? "grid-cols-3" : "grid-cols-2")}>
      {QUICK.filter(({ label }) => showBook || label !== "Book").map(({ label, te, href, icon: Icon }) => (
        <motion.div key={href} whileTap={reduce ? undefined : interaction.press} transition={spring.snappy}>
          <Link to={href} onClick={() => haptic("tap")} className="surface-card surface-card-hover flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center text-sm font-semibold">
            <Icon className="size-6 text-portal" aria-hidden />
            {label === "Queue" ? text("Wait time", "వెయిటింగ్ టైమ్") : text(label, te)}
          </Link>
        </motion.div>
      ))}
    </nav>
  );
}

/** Wallet, savings and visits in one divided strip; each cell opens where that number comes from. */
function StatsStrip({ wallet, saved, visits, loading }) {
  const text = useCustomerText();
  const cells = [
    { label: text("Wallet", "వాలెట్"), icon: Wallet, value: wallet, money: true, to: "/user-dashboard/loyalty" },
    { label: text("Saved", "ఆదా"), icon: Sparkles, value: saved, money: true, to: "/user-dashboard/booking-history?tab=past" },
    { label: text("Visits", "విజిట్లు"), icon: Scissors, value: visits, to: "/user-dashboard/booking-history?tab=past" },
  ];
  return (
    <nav aria-label="Your numbers" className="surface-card grid grid-cols-3 divide-x divide-border/70 overflow-hidden rounded-card">
      {cells.map(({ label, icon: Icon, value, money, to }) => (
        <Link key={label} to={to} onClick={() => haptic("tap")} className="group relative flex min-w-0 flex-col gap-2 p-3 text-left transition-colors hover:bg-portal/[0.05] active:bg-portal/[0.08] sm:p-5">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-neutral">
            <Icon className="size-4 text-portal" aria-hidden /> {label}
            <ArrowUpRight className="ml-auto size-3.5 opacity-0 transition-[opacity,transform] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-60" aria-hidden />
          </span>
          {loading ? (
            <SkeletonShimmer className="h-7 w-16 rounded-lg" />
          ) : (
            <UserNumber value={value} money={money} className="text-[1.5rem] leading-none font-semibold sm:text-[1.75rem]" />
          )}
        </Link>
      ))}
    </nav>
  );
}

function QueueRow({ summary, entry, loading }) {
  if (loading) return <SkeletonShimmer className="h-[5.5rem] rounded-card" />;
  if (entry) {
    return (
      <Link to="/user-dashboard/queue" className="block rounded-card" aria-label="Open live queue">
        <QueuePosition
          position={entry.positionInLane ?? entry.salonPosition ?? 1}
          peopleAhead={entry.peopleAhead}
          waitMinutes={entry.status === "STARTED" ? entry.remainingMinutes : entry.waitMinutes}
          status={entry.status}
          ticket={entry.ticket}
        />
      </Link>
    );
  }
  const free = freeLabel(summary);
  return (
    <Link to="/user-dashboard/queue" className="surface-card surface-card-hover group flex items-center gap-4 rounded-card p-4 sm:p-5">
      <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-info/12 text-ink-info">
        <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-info/20" />
        <Hourglass className="relative size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{free ?? "Live queue"}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-caption text-ink-neutral">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden /> {summary?.waitingCount ?? 0} waiting
          </span>
          <span className="inline-flex items-center gap-1">
            <Scissors className="size-3.5" aria-hidden /> {summary?.inServiceCount ?? 0} in a chair
          </span>
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-ink-neutral transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

/** Paper invite row (Home has one lacquer surface already): code, copy, share. */
function InviteRow({ code, link, rewarded, invited, onInvite }) {
  const text = useCustomerText();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (await copyText(link)) {
      setCopied(true);
      haptic("success");
      notify.success("Invite link copied");
      setTimeout(() => setCopied(false), 1800);
    } else notify.error("Couldn't copy the link");
  };
  return (
    <section aria-label="Invite friends" className="surface-card surface-card-hover relative rounded-card p-5">
      <button type="button" className="card-hit" aria-label="Invite friends" onClick={onInvite} />
      <div className="pointer-events-none relative z-[1] flex items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold/16 text-ink-warning">
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.25rem] leading-tight">{text("Invite friends", "స్నేహితులకు లింక్ పంపండి")}</p>
          <p className="mt-0.5 text-caption text-ink-neutral">
            {invited > 0 ? text(`${rewarded} of ${invited} friends earned a gift`, `${invited} మందిలో ${rewarded} మందికి గిఫ్ట్ వచ్చింది`) : text("Get wallet money when a friend visits for the first time.", "స్నేహితులు మొదటిసారి వస్తే మీ వాలెట్‌లో డబ్బు వస్తుంది.")}
          </p>
        </div>
      </div>
      <div className="surface-well relative z-[1] mt-4 flex items-center gap-2 rounded-full p-1.5 pl-4">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-[0.12em]">{code}</span>
        <IconButton icon={copied ? Check : Copy} label="Copy invite link" size="sm" variant="ghost" onClick={copy} className="rounded-full" />
        <button type="button" onClick={onInvite} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground">
          <Share2 className="size-4" aria-hidden /> {text("Share", "పంపండి")}
        </button>
      </div>
    </section>
  );
}

function MemberRow() {
  const text = useCustomerText();
  return (
    <Link to="/user-dashboard/membership" className="surface-card surface-card-hover shine group flex items-center gap-3.5 rounded-card p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold/16 text-ink-warning">
        <Crown className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{text("Member prices", "మెంబర్లకు తక్కువ ధరలు")}</span>
        <span className="block text-caption text-ink-neutral">{text("Combos and priority booking", "కాంబో ఆఫర్లు, ముందు బుకింగ్")}</span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-ink-neutral transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export default function UserDashboardPage() {
  const text = useCustomerText();
  const { appUser, loading } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const openInvite = useInvite();
  const { bookings, loading: bookingsLoading, offers, offersLoading, bookingForm } = useSelector((state) => state.customerBookings);
  const { board, mine, boardLoading, mineLoading } = useSelector((state) => state.queue);
  const isUser = appUser?.role === "USER";
  const { overview, loading: loyaltyLoading, reload: reloadLoyalty, referralCode, referralLink } = useLoyalty({ enabled: isUser });
  const segment = `${appUser?.membershipSegment ?? "FREE"}`.toUpperCase();
  const isMember = segment !== "FREE";

  const loadAll = useCallback(
    () =>
      Promise.allSettled([
        dispatch(fetchCustomerBookings()),
        dispatch(fetchCustomerOffers()),
        dispatch(fetchMyQueueStatus()),
        dispatch(fetchQueueBoard()),
        reloadLoyalty(),
      ]),
    [dispatch, reloadLoyalty]
  );

  useEffect(() => {
    if (!isUser) return;
    void dispatch(fetchCustomerBookings());
    void dispatch(fetchCustomerOffers());
    void dispatch(fetchMyQueueStatus());
    void dispatch(fetchQueueBoard());
  }, [dispatch, isUser]);

  const { next, visits, saved } = useMemo(() => {
    const done = bookings.filter((b) => normalizeBookingStatus(b.status) === "COMPLETED");
    return {
      next: nextUpcoming(bookings),
      visits: done.length,
      saved: done.reduce((sum, b) => sum + Number(b.discountAmount ?? 0), 0),
    };
  }, [bookings]);

  const statsLoading = loading || (bookingsLoading && bookings.length === 0);
  const queueLoading = (boardLoading || mineLoading) && !board && !mine;
  const summary = board?.summary ?? mine?.summary ?? null;
  const firstName = appUser?.name?.split(" ")[0] ?? "there";
  const invited = Number(overview?.totalReferred ?? 0);
  const rewarded = Number(overview?.totalRewarded ?? 0);
  const today = formatIsoDate(salonDateIso(), { weekday: "long", day: "numeric", month: "long" }, text("en-IN", "te-IN"));

  const offerSlides = useMemo(() => {
    const slides = [];
    if (offers?.globalDiscount) slides.push({ key: "global", kind: "global", data: offers.globalDiscount });
    for (const combo of offers?.combos ?? []) slides.push({ key: `c-${combo.id}`, kind: "combo", data: combo });
    for (const offer of offers?.membershipOffers ?? []) slides.push({ key: `m-${offer.id}`, kind: "member", data: offer });
    for (const offer of offers?.serviceOffers ?? []) slides.push({ key: `s-${offer.id}`, kind: "deal", data: offer });
    return slides.slice(0, 8);
  }, [offers]);

  const applyCombo = (combo) => {
    dispatch(applyCustomerComboOffer(combo));
    notify.success("Combo added", { description: "Pick a time to finish booking." });
    navigate("/user-dashboard/appointments");
  };

  return (
    <UserLayout
      pageTitle={text(`${greeting()}, ${firstName}`, appUser?.name ? `హాయ్, ${firstName}` : "సహస్రకు స్వాగతం")}
      subtitle={today}
      actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void loadAll()} />}
    >
      <PullToRefresh onRefresh={loadAll}>
        <Stagger className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6 [&>*]:min-w-0" gap={0.06}>
          {/* Left column: what to do next */}
          <StaggerItem className="space-y-6 lg:col-span-8">
            <NextVisitHero booking={next} loading={statsLoading} summary={summary} />
            <QuickActions showBook={Boolean(next)} />
            <StatsStrip wallet={Number(overview?.walletBalance ?? 0)} saved={saved} visits={visits} loading={statsLoading || loyaltyLoading} />
            {isUser && bookings.length ? <RateLastVisit bookings={bookings} /> : null}
          </StaggerItem>

          {/* Right column: the salon right now, and ways to save */}
          <StaggerItem className="space-y-4 lg:col-span-4">
            <div>
              <SectionHeading title={text("At the salon now", "సెలూన్‌లో ఇప్పుడు")} />
              <QueueRow summary={summary} entry={mine?.current ?? null} loading={queueLoading} />
            </div>
            {loyaltyLoading ? (
              <SkeletonShimmer className="h-40 rounded-card" />
            ) : referralCode ? (
              <InviteRow code={referralCode} link={referralLink} rewarded={rewarded} invited={invited} onInvite={openInvite} />
            ) : null}
            {!isMember ? <MemberRow /> : null}
          </StaggerItem>

          {/* Offers */}
          {offersLoading && !offers ? (
            <StaggerItem className="lg:col-span-12">
              <SkeletonShimmer className="h-40 rounded-card" />
            </StaggerItem>
          ) : offerSlides.length ? (
            <StaggerItem className="lg:col-span-12">
              <SectionHeading title={text("Offers", "ఆఫర్లు")} to="/user-dashboard/offers" linkLabel={text("See all", "అన్నీ చూడండి")} />
              <UserCarousel label={text("Offers", "ఆఫర్లు")}>
                {offerSlides.map((slide) =>
                  slide.kind === "global" ? (
                    <GlobalDiscountCard key={slide.key} discount={slide.data} />
                  ) : slide.kind === "combo" ? (
                    <ComboCard key={slide.key} combo={slide.data} applied={bookingForm.comboId === slide.data.id} onApply={applyCombo} />
                  ) : (
                    <DealCard key={slide.key} offer={slide.data} member={slide.kind === "member"} onClick={() => navigate("/user-dashboard/appointments")} />
                  )
                )}
              </UserCarousel>
            </StaggerItem>
          ) : null}
        </Stagger>
      </PullToRefresh>
    </UserLayout>
  );
}
