"use client";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowsClockwise as RefreshCw,
  CalendarCheck,
  CalendarDots,
  CalendarPlus,
  Clock,
  Crown,
  Gift,
  HourglassMedium as Hourglass,
  MapPin,
  PiggyBank,
  Plus,
  Scissors,
  ShareNetwork as Share2,
  Sparkle,
  Star,
  UserCircle as UserRound,
  UsersThree as Users,
  Wallet,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { ErrorState, IconButton, PullToRefresh, QueuePosition, StatusChip } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { Stagger, StaggerItem } from "@/components/motion/stagger";
import { haptic, interaction, spring } from "@/components/motion/presets";
import { UserCountdown } from "@/components/kit-extra/user-countdown";
import { UserCarousel } from "@/components/kit-extra/user-carousel";
import { UserNumber } from "@/components/kit-extra/user-number";
import { UserHomeSteps } from "@/components/kit-extra/user-home-steps";
import { formatIsoDate, salonDateIso, salonDateOf, salonRelativeDayLabel, salonTimeLabel } from "@/lib/salon-date";
import { formatWaitLabel } from "@/lib/queue-utils";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { notify } from "@/lib/notify";
import { downloadBookingIcs, directionsHref } from "@/lib/calendar-file";
import { formatAddress, useBusinessInfo } from "@/lib/business-info";
import { fetchCustomerFeedback } from "../lib/user-api";
import { applyCustomerComboOffer, fetchCustomerBookings, fetchCustomerOffers } from "@/store/customer-bookings-slice";
import { fetchMyQueueStatus, fetchQueueBoard } from "@/store/queue-slice";
import { UserLayout } from "../portal/user-layout";
import { useCustomerText, useInvite } from "../portal/user-frame-context";
import { useLoyalty } from "../lib/use-loyalty";
import { nextUpcoming } from "../lib/bookings";
import { SectionHeading } from "../components/section-heading";
import { ComboCard, DealCard, GlobalDiscountCard } from "../components/offer-cards";

const BOOK = "/user-dashboard/appointments";
const HERO_PRIMARY =
  "shine-auto inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[hsl(var(--lacquer-base))] shadow-[0_8px_24px_-12px_black]";
const HERO_GHOST =
  "inline-flex h-12 items-center gap-2 rounded-full bg-white/12 px-5 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20";
const HERO_TITLE = "mt-2 line-clamp-2 font-display text-[1.75rem] leading-[1.12] sm:text-[2.125rem]";
const HERO_LABEL = "flex items-center gap-2 text-caption font-semibold text-white/75";

function greeting(text) {
  const hour = new Date().getHours();
  if (hour < 12) return text("Good morning", "శుభోదయం");
  if (hour < 17) return text("Good afternoon", "శుభ మధ్యాహ్నం");
  return text("Good evening", "శుభ సాయంత్రం");
}

/** "A stylist is free now" / "Next stylist free in 20 min" from the live board, or null when unknown. */
function freeLabel(summary, text) {
  const next = summary?.nextWalkInWaitMinutes;
  if (next == null) return null;
  if (next === 0) return text("A stylist is free now", "ఇప్పుడే స్టైలిస్ట్ ఖాళీగా ఉన్నారు");
  const wait = formatWaitLabel(next);
  return text(`Next stylist free in ${wait}`, `${wait}లో స్టైలిస్ట్ ఖాళీ అవుతారు`);
}

/** Live green dot + who's free, for the lacquer hero. */
function FreeNow({ summary }) {
  const text = useCustomerText();
  const free = freeLabel(summary, text);
  if (!free) return null;
  return (
    <span className="inline-flex items-center gap-2 text-caption font-semibold text-white/85">
      <span className="relative grid size-2">
        <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-emerald-300" />
        <span className="relative size-2 rounded-full bg-emerald-300" />
      </span>
      {free}
    </span>
  );
}

/** A pill link on the lacquer hero: white (primary) or glass (secondary). */
function HeroLink({ to, primary = false, icon: Icon, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.div whileTap={reduce ? undefined : interaction.press} transition={spring.snappy}>
      <Link to={to} onClick={() => haptic("tap")} className={primary ? HERO_PRIMARY : HERO_GHOST}>
        {Icon ? <Icon className="size-[18px]" aria-hidden /> : null}
        {children}
      </Link>
    </motion.div>
  );
}

/** Brand-new customer: a warm welcome, how booking works in three steps, one button. */
function WelcomeHero({ summary }) {
  const text = useCustomerText();
  const steps = [
    { icon: Scissors, label: text("Pick a service", "సర్వీస్ ఎంచుకోండి") },
    { icon: CalendarDots, label: text("Pick a time", "టైమ్ ఎంచుకోండి") },
    { icon: Sparkle, label: text("Come in and relax", "వచ్చి రిలాక్స్ అవ్వండి") },
  ];
  return (
    <section aria-label={text("Book your first visit", "మీ మొదటి బుకింగ్")} className="surface-lacquer flex flex-col gap-5 rounded-card p-5 sm:p-7">
      <div>
        <p className={HERO_LABEL}>
          <Sparkle className="size-4" aria-hidden /> {text("Welcome to Sahasra", "సహస్రకు స్వాగతం")}
        </p>
        <p className={HERO_TITLE}>{text("Book your first visit in a minute", "మీ మొదటి బుకింగ్ ఒక్క నిమిషంలో")}</p>
      </div>
      <UserHomeSteps steps={steps} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <HeroLink to={BOOK} primary icon={CalendarPlus}>
          {text("Book a visit", "బుక్ చేయండి")}
        </HeroLink>
        <FreeNow summary={summary} />
      </div>
    </section>
  );
}

/** Returning customer with nothing booked: their last visit, one tap to book it again. */
function RebookHero({ booking, summary }) {
  const text = useCustomerText();
  const date = formatIsoDate(salonDateOf(booking.startsAt), { day: "numeric", month: "short" }, text("en-IN", "te-IN"));
  const stylist = booking.stylistName;
  return (
    <section aria-label={text("Book again", "మళ్లీ బుక్ చేయండి")} className="surface-lacquer flex flex-col gap-5 rounded-card p-5 sm:p-7">
      <div className="min-w-0">
        <p className={HERO_LABEL}>
          <RefreshCw className="size-4" aria-hidden /> {text("Ready for your next visit?", "మళ్లీ రావడానికి సిద్ధమా?")}
        </p>
        <p className={HERO_TITLE}>{booking.service ?? text("Your last visit", "మీ చివరి విజిట్")}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/85">
          {stylist ? (
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-4 text-white/70" aria-hidden /> {text(`With ${stylist}`, `${stylist} తో`)}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-4 text-white/70" aria-hidden /> {text(`Last visit ${date}`, `చివరిసారి ${date}`)}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <HeroLink to={`${BOOK}?rebook=${encodeURIComponent(booking.id)}`} primary icon={RefreshCw}>
          {text("Book again", "మళ్లీ బుక్ చేయండి")}
        </HeroLink>
        <HeroLink to={BOOK} icon={Plus}>
          {text("Something new", "కొత్త సర్వీస్")}
        </HeroLink>
      </div>
      <FreeNow summary={summary} />
    </section>
  );
}

/** Upcoming visit: a ticket. The whole card opens Your bookings; calendar and directions sit above it. */
function VisitHero({ booking }) {
  const text = useCustomerText();
  const dayIso = salonDateOf(booking.startsAt);
  return (
    <section aria-label={text("Your next visit", "మీ తర్వాతి విజిట్")} className="surface-lacquer relative flex flex-col gap-5 rounded-card p-5 sm:p-7">
      <Link to="/user-dashboard/booking-history" className="card-hit" aria-label={text("Open your booking", "బుకింగ్ చూడండి")} onClick={() => haptic("tap")} />
      <div className="pointer-events-none relative z-[1] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={HERO_LABEL}>
            <CalendarCheck className="size-4" aria-hidden /> {text("Your next visit", "మీ తర్వాతి విజిట్")}
          </p>
          <p className={HERO_TITLE}>{booking.service ?? text("Appointment", "అపాయింట్‌మెంట్")}</p>
        </div>
        <StatusChip status={booking.status} booking={booking} audience="customer" className="shrink-0 bg-white/95! text-[hsl(var(--lacquer-base))]! ring-0!" />
      </div>
      <div className="pointer-events-none relative z-[1] flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <Clock className="size-4 text-white/70" aria-hidden />
            {salonRelativeDayLabel(dayIso)}, {salonTimeLabel(booking.startsAt)}
          </p>
          <p className="flex items-center gap-2 text-white/85">
            <UserRound className="size-4 text-white/70" aria-hidden />
            {booking.stylistName ?? text("We'll pick a stylist for you", "స్టైలిస్ట్‌ని మేమే చూస్తాం")}
          </p>
        </div>
        <UserCountdown to={booking.startsAt} doneLabel={text("Now", "ఇప్పుడే")} className="text-[1.5rem]" />
      </div>
      <VisitShortcuts booking={booking} />
    </section>
  );
}

/** Add to calendar and directions, the two things people do right after booking. Sit above the card link. */
function VisitShortcuts({ booking }) {
  const text = useCustomerText();
  const { info } = useBusinessInfo();
  const profile = info?.profile;
  const address = formatAddress(profile);
  const pill = "relative z-[1] inline-flex h-11 items-center gap-1.5 rounded-full bg-white/12 px-4 text-sm font-semibold ring-1 ring-inset ring-white/25 transition-colors hover:bg-white/20";
  return (
    <div className="relative z-[1] -mt-1 flex flex-wrap gap-2">
      <button
        type="button"
        className={pill}
        onClick={() => {
          if (downloadBookingIcs(booking, { location: address, salonName: profile?.businessName || "Sahasra" })) {
            notify.success(text("Calendar file ready", "క్యాలెండర్ ఫైల్ సిద్ధం"), { description: text("Open it to add the visit to your calendar.", "దాన్ని ఓపెన్ చేసి మీ క్యాలెండర్‌లో చేర్చండి.") });
          }
        }}
      >
        <CalendarPlus className="size-4" aria-hidden /> {text("Add to calendar", "క్యాలెండర్‌లో చేర్చండి")}
      </button>
      {address ? (
        <a href={directionsHref(address)} target="_blank" rel="noopener noreferrer" className={pill}>
          <MapPin className="size-4" aria-hidden /> {text("Directions", "దారి చూడండి")}
        </a>
      ) : null}
    </div>
  );
}

/** The one lacquer surface on Home, picked by where the customer is: visit booked, been before, or new. */
function HomeHero({ next, last, loading, failed, onRetry, summary }) {
  const text = useCustomerText();
  if (loading) return <SkeletonShimmer className="h-64 rounded-card sm:h-72" />;
  if (failed) {
    return (
      <ErrorState
        compact
        title={text("Couldn't load your visits", "మీ బుకింగ్‌లు లోడ్ కాలేదు")}
        description={text("Check your internet and try again.", "ఇంటర్నెట్ చూసుకుని మళ్లీ ప్రయత్నించండి.")}
        retryLabel={text("Try again", "మళ్లీ ప్రయత్నించండి")}
        onRetry={onRetry}
        className="rounded-card"
      />
    );
  }
  if (next) return <VisitHero booking={next} />;
  if (last) return <RebookHero booking={last} summary={summary} />;
  return <WelcomeHero summary={summary} />;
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
  const day = formatIsoDate(salonDateOf(target.startsAt), { day: "numeric", month: "short" }, text("en-IN", "te-IN"));
  return (
    <section aria-label={text("Rate your last visit", "మీ చివరి విజిట్‌కు రేటింగ్ ఇవ్వండి")} className="surface-card rounded-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[1.25rem] leading-snug">{text("How was your last visit?", "పోయినసారి సర్వీస్ ఎలా ఉంది?")}</p>
          <p className="mt-0.5 text-caption text-ink-neutral">
            {target.stylistName ? text(`With ${target.stylistName}, ${day}`, `${target.stylistName} తో, ${day}`) : day}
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
          className="h-11 shrink-0 rounded-full px-3 text-caption font-semibold text-ink-neutral hover:bg-muted"
        >
          {text("Not now", "ఇప్పుడు వద్దు")}
        </button>
      </div>
      <div className="mt-3 flex gap-1" role="group" aria-label={text("Pick a rating", "రేటింగ్ ఎంచుకోండి")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => go(n)} aria-label={text(`${n} star${n > 1 ? "s" : ""}`, `${n} స్టార్`)} className="group grid size-12 place-items-center rounded-full transition-colors hover:bg-gold/12">
            <Star className="size-8 text-ink-warning/50 transition-colors group-hover:text-ink-warning" weight="duotone" aria-hidden />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Wallet, savings and visits in one divided strip; each cell opens where that number comes from. */
function StatsStrip({ wallet, saved, visits }) {
  const text = useCustomerText();
  const cells = [
    { label: text("Wallet", "వాలెట్"), icon: Wallet, value: wallet, money: true, to: "/user-dashboard/loyalty" },
    { label: text("Saved", "ఆదా"), icon: PiggyBank, value: saved, money: true, to: "/user-dashboard/booking-history?tab=past" },
    { label: text("Visits", "విజిట్లు"), icon: Scissors, value: visits, to: "/user-dashboard/booking-history?tab=past" },
  ];
  return (
    <nav aria-label={text("Your numbers", "మీ వివరాలు")} className="surface-card grid grid-cols-3 divide-x divide-border/70 overflow-hidden rounded-card">
      {cells.map(({ label, icon: Icon, value, money, to }) => (
        <Link key={label} to={to} onClick={() => haptic("tap")} className="group relative flex min-w-0 flex-col gap-2 p-3 text-left transition-colors hover:bg-portal/[0.05] active:bg-portal/[0.08] sm:p-4">
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-neutral">
            <Icon className="size-4 shrink-0 text-portal" aria-hidden /> <span className="truncate">{label}</span>
            <ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-0 transition-[opacity,transform] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-60" aria-hidden />
          </span>
          <UserNumber value={value} money={money} className="text-[1.375rem] leading-none font-semibold sm:text-[1.5rem]" />
        </Link>
      ))}
    </nav>
  );
}

function QueueRow({ summary, entry, loading }) {
  const text = useCustomerText();
  if (loading) return <SkeletonShimmer className="h-[5.5rem] rounded-card" />;
  if (entry) {
    return (
      <Link to="/user-dashboard/queue" className="block rounded-card" aria-label={text("Open live queue", "వెయిటింగ్ లైన్ చూడండి")}>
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
  const free = freeLabel(summary, text);
  const waiting = summary?.waitingCount ?? 0;
  const inChair = summary?.inServiceCount ?? 0;
  return (
    <Link to="/user-dashboard/queue" className="surface-card surface-card-hover group flex items-center gap-4 rounded-card p-4 sm:p-5">
      <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-info/12 text-ink-info">
        <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-info/20" />
        <Hourglass className="relative size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{free ?? text("Live wait time", "లైవ్ వెయిటింగ్ టైమ్")}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-caption text-ink-neutral">
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden /> {text(`${waiting} waiting`, `${waiting} మంది వెయిటింగ్`)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Scissors className="size-3.5" aria-hidden /> {text(`${inChair} in a chair`, `${inChair} మంది సర్వీస్‌లో`)}
          </span>
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-ink-neutral transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

/** One whole-card target: invite friends (the shared sheet has copy, WhatsApp and QR). */
function InviteRow({ rewarded, invited, onInvite }) {
  const text = useCustomerText();
  return (
    <section aria-label={text("Invite friends", "స్నేహితులకు లింక్ పంపండి")} className="surface-card surface-card-hover relative flex items-center gap-3.5 rounded-card p-4 sm:p-5">
      <button type="button" className="card-hit" aria-label={text("Invite friends", "స్నేహితులకు లింక్ పంపండి")} onClick={onInvite} />
      <span className="pointer-events-none relative z-[1] grid size-11 shrink-0 place-items-center rounded-full bg-gold/16 text-ink-warning">
        <Gift className="size-5" aria-hidden />
      </span>
      <span className="pointer-events-none relative z-[1] min-w-0 flex-1">
        <span className="block font-semibold">{text("Invite friends", "స్నేహితులకు లింక్ పంపండి")}</span>
        <span className="block text-caption text-ink-neutral">
          {invited > 0
            ? text(`${rewarded} of ${invited} friends earned a gift`, `${invited} మందిలో ${rewarded} మందికి గిఫ్ట్ వచ్చింది`)
            : text("Get wallet money when a friend visits.", "స్నేహితులు వస్తే మీ వాలెట్‌లో డబ్బు వస్తుంది.")}
        </span>
      </span>
      <span className="pointer-events-none relative z-[1] inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground" aria-hidden>
        <Share2 className="size-4" /> {text("Share", "పంపండి")}
      </span>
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
  const { overview, loading: loyaltyLoading, reload: reloadLoyalty, referralCode } = useLoyalty({ enabled: isUser });
  const segment = `${appUser?.membershipSegment ?? "FREE"}`.toUpperCase();
  const isMember = segment !== "FREE";
  const [bookingsFailed, setBookingsFailed] = useState(false);

  const loadBookings = useCallback(async () => {
    const result = await dispatch(fetchCustomerBookings());
    setBookingsFailed(fetchCustomerBookings.rejected.match(result));
    return result;
  }, [dispatch]);

  const loadAll = useCallback(
    () =>
      Promise.allSettled([
        loadBookings(),
        dispatch(fetchCustomerOffers()),
        dispatch(fetchMyQueueStatus()),
        dispatch(fetchQueueBoard()),
        reloadLoyalty(),
      ]),
    [dispatch, loadBookings, reloadLoyalty]
  );

  useEffect(() => {
    if (!isUser) return;
    void loadBookings();
    void dispatch(fetchCustomerOffers());
    void dispatch(fetchMyQueueStatus());
    void dispatch(fetchQueueBoard());
  }, [dispatch, isUser, loadBookings]);

  const { next, last, visits, saved } = useMemo(() => {
    const done = bookings
      .filter((b) => normalizeBookingStatus(b.status) === "COMPLETED")
      .sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
    return {
      next: nextUpcoming(bookings),
      last: done[0] ?? null,
      visits: done.length,
      saved: done.reduce((sum, b) => sum + Number(b.discountAmount ?? 0), 0),
    };
  }, [bookings]);

  const heroLoading = loading || (bookingsLoading && bookings.length === 0);
  const queueLoading = (boardLoading || mineLoading) && !board && !mine;
  const summary = board?.summary ?? mine?.summary ?? null;
  const firstName = `${appUser?.name ?? ""}`.trim().split(/\s+/)[0];
  const wallet = Number(overview?.walletBalance ?? 0);
  const invited = Number(overview?.totalReferred ?? 0);
  const rewarded = Number(overview?.totalRewarded ?? 0);
  const today = formatIsoDate(salonDateIso(), { weekday: "long", day: "numeric", month: "long" }, text("en-IN", "te-IN"));
  // Three zeros are no welcome: the strip appears once there is something to show.
  const showStats = !heroLoading && !loyaltyLoading && (visits > 0 || wallet > 0 || saved > 0);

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
    notify.success(text("Combo added", "కాంబో యాడ్ అయింది"), { description: text("Pick a time to finish booking.", "బుకింగ్ పూర్తి చేయడానికి టైమ్ ఎంచుకోండి.") });
    navigate(BOOK);
  };

  const bookNow = (
    <Link to={BOOK} onClick={() => haptic("tap")} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft">
      {text("Book", "బుక్ చేయండి")} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );

  return (
    <UserLayout
      pageTitle={firstName ? `${greeting(text)}, ${firstName}` : greeting(text)}
      subtitle={today}
      actions={<IconButton icon={RefreshCw} label={text("Refresh", "రిఫ్రెష్")} className="hidden sm:inline-grid" onClick={() => void loadAll()} />}
    >
      <PullToRefresh onRefresh={loadAll}>
        <Stagger className="grid grid-cols-1 gap-6 lg:grid-cols-12 [&>*]:min-w-0" gap={0.06}>
          {/* Main column: the next step, the salon right now, offers */}
          <StaggerItem className="space-y-6 lg:col-span-8">
            <HomeHero
              next={next}
              last={last}
              loading={heroLoading}
              failed={bookingsFailed && bookings.length === 0}
              onRetry={() => loadBookings()}
              summary={summary}
            />

            <section aria-label={text("At the salon now", "సెలూన్‌లో ఇప్పుడు")}>
              <SectionHeading title={text("At the salon now", "సెలూన్‌లో ఇప్పుడు")} />
              <QueueRow summary={summary} entry={mine?.current ?? null} loading={queueLoading} />
            </section>

            {isUser && bookings.length ? <RateLastVisit bookings={bookings} /> : null}

            {offersLoading && !offers ? (
              <SkeletonShimmer className="h-40 rounded-card" />
            ) : offerSlides.length ? (
              <section aria-label={text("Offers for you", "మీ కోసం ఆఫర్లు")}>
                <SectionHeading title={text("Offers for you", "మీ కోసం ఆఫర్లు")} to="/user-dashboard/offers" linkLabel={text("See all", "అన్నీ చూడండి")} />
                <UserCarousel label={text("Offers", "ఆఫర్లు")}>
                  {offerSlides.map((slide) =>
                    slide.kind === "global" ? (
                      <GlobalDiscountCard key={slide.key} discount={slide.data} action={bookNow} />
                    ) : slide.kind === "combo" ? (
                      <ComboCard key={slide.key} combo={slide.data} applied={bookingForm.comboId === slide.data.id} onApply={applyCombo} />
                    ) : (
                      <DealCard key={slide.key} offer={slide.data} member={slide.kind === "member"} onClick={() => navigate(BOOK)} />
                    )
                  )}
                </UserCarousel>
              </section>
            ) : null}
          </StaggerItem>

          {/* Side column: your numbers and ways to save */}
          <StaggerItem className="space-y-4 lg:col-span-4">
            {showStats ? <StatsStrip wallet={wallet} saved={saved} visits={visits} /> : null}
            {loyaltyLoading ? (
              <SkeletonShimmer className="h-20 rounded-card" />
            ) : referralCode ? (
              <InviteRow rewarded={rewarded} invited={invited} onInvite={openInvite} />
            ) : null}
            {!isMember ? <MemberRow /> : null}
          </StaggerItem>
        </Stagger>
      </PullToRefresh>
    </UserLayout>
  );
}
