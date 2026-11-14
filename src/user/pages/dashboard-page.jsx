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
  SealPercent as Tag,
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
import { useInvite } from "../portal/user-frame-context";
import { useLoyalty } from "../lib/use-loyalty";
import { nextUpcoming } from "../lib/bookings";
import { SectionHeading } from "../components/section-heading";
import { ComboCard, DealCard, GlobalDiscountCard } from "../components/offer-cards";

const QUICK = [
  { label: "Book", href: "/user-dashboard/appointments", icon: CalendarPlus, primary: true },
  { label: "Queue", href: "/user-dashboard/queue", icon: Hourglass },
  { label: "Bookings", href: "/user-dashboard/booking-history", icon: CalendarCheck2 },
  { label: "Offers", href: "/user-dashboard/offers", icon: Tag },
  { label: "Rewards", href: "/user-dashboard/loyalty", icon: Gift },
  { label: "Plans", href: "/user-dashboard/membership", icon: Crown },
];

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
  if (loading) return <SkeletonShimmer className="h-60 rounded-card sm:h-64" />;

  if (!booking) {
    const free = freeLabel(summary);
    return (
      <section aria-label="Book a visit" className="surface-lacquer flex min-h-60 flex-col justify-between gap-8 rounded-card p-6 sm:min-h-64 sm:p-8">
        <div>
          <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
            <CalendarPlus className="size-4" aria-hidden /> No visit booked
          </p>
          <p className="mt-3 max-w-md font-display text-[1.75rem] leading-[1.12] sm:text-[2.125rem]">Your chair is ready when you are.</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <motion.div whileTap={reduce ? undefined : interaction.press}>
            <Link
              to="/user-dashboard/appointments"
              onClick={() => haptic("tap")}
              className="shine inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[hsl(var(--lacquer-base))] shadow-[0_8px_24px_-12px_black]"
            >
              Book a visit <ArrowRight className="size-4" aria-hidden />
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
    <section aria-label="Next visit" className="surface-lacquer relative flex min-h-60 flex-col justify-between gap-6 rounded-card p-6 sm:min-h-64 sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
            <CalendarCheck2 className="size-4" aria-hidden /> Next visit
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
            {booking.stylistName ?? "Stylist to be assigned"}
          </p>
        </div>
        <UserCountdown to={booking.startsAt} className="text-[1.75rem]" />
      </div>
      <VisitShortcuts booking={booking} />
      <Link to="/user-dashboard/booking-history" className="absolute inset-0 rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" aria-label="Manage your next visit" />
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
          <p className="font-display text-[1.25rem] leading-snug">How was your {target.service}?</p>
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
          Not now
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

/** Six destinations as one calm row of round keys; the first (Book) is filled. */
function QuickActions() {
  const reduce = useReducedMotion();
  return (
    <nav aria-label="Quick actions" className="grid grid-cols-6 gap-1 sm:gap-3">
      {QUICK.map(({ label, href, icon: Icon, primary }) => (
        <motion.div key={href} whileTap={reduce ? undefined : interaction.press} transition={spring.snappy}>
          <Link to={href} onClick={() => haptic("tap")} className="group flex flex-col items-center gap-2 rounded-2xl py-1 text-center focus-visible:outline-offset-4">
            <span
              className={cn(
                "grid size-12 place-items-center rounded-full transition-[transform,box-shadow,background-color] duration-300 group-hover:-translate-y-0.5 sm:size-14",
                primary ? "bg-portal text-portal-foreground shadow-glow" : "surface-card text-portal group-hover:shadow-lift"
              )}
            >
              <Icon className="size-[21px] sm:size-6" aria-hidden />
            </span>
            <span className="text-[0.75rem] leading-none font-semibold text-foreground/85">{label}</span>
          </Link>
        </motion.div>
      ))}
    </nav>
  );
}

/** Wallet, savings and visits in one divided strip; each cell opens where that number comes from. */
function StatsStrip({ wallet, saved, visits, loading }) {
  const cells = [
    { label: "Wallet", icon: Wallet, value: wallet, money: true, to: "/user-dashboard/loyalty", hint: "Rewards" },
    { label: "Saved", icon: Sparkles, value: saved, money: true, to: "/user-dashboard/booking-history?tab=past", hint: "Past visits" },
    { label: "Visits", icon: Scissors, value: visits, to: "/user-dashboard/booking-history?tab=past", hint: "History" },
  ];
  return (
    <nav aria-label="Your numbers" className="surface-card grid grid-cols-3 divide-x divide-border/70 overflow-hidden rounded-card">
      {cells.map(({ label, icon: Icon, value, money, to, hint }) => (
        <Link key={label} to={to} onClick={() => haptic("tap")} aria-label={`${label}: open ${hint.toLowerCase()}`} className="group relative flex min-w-0 flex-col gap-2 px-4 py-4 text-left transition-colors hover:bg-portal/[0.05] active:bg-portal/[0.08] sm:px-5 sm:py-5">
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
          <p className="font-display text-[1.25rem] leading-tight">Invite friends</p>
          <p className="mt-0.5 text-caption text-ink-neutral">
            {invited > 0 ? `${rewarded} of ${invited} friends rewarded` : "Their first visit earns you wallet credit"}
          </p>
        </div>
      </div>
      <div className="surface-well relative z-[1] mt-4 flex items-center gap-2 rounded-full p-1.5 pl-4">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-[0.12em]">{code}</span>
        <IconButton icon={copied ? Check : Copy} label="Copy invite link" size="sm" variant="ghost" onClick={copy} className="rounded-full" />
        <button type="button" onClick={onInvite} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-portal px-4 text-sm font-semibold text-portal-foreground">
          <Share2 className="size-4" aria-hidden /> Share
        </button>
      </div>
    </section>
  );
}

function MemberRow() {
  return (
    <Link to="/user-dashboard/membership" className="surface-card surface-card-hover shine group flex items-center gap-3.5 rounded-card p-4 sm:p-5">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold/16 text-ink-warning">
        <Crown className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Member prices</span>
        <span className="block truncate text-caption text-ink-neutral">Combos and priority booking</span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-ink-neutral transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}

export default function UserDashboardPage() {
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
  const today = formatIsoDate(salonDateIso(), { weekday: "long", day: "numeric", month: "long" });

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
      pageTitle={`${greeting()}, ${firstName}`}
      subtitle={today}
      actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void loadAll()} />}
    >
      <PullToRefresh onRefresh={loadAll}>
        <Stagger className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6 [&>*]:min-w-0" gap={0.06}>
          {/* Left column: what to do next */}
          <StaggerItem className="space-y-6 lg:col-span-8">
            <NextVisitHero booking={next} loading={statsLoading} summary={summary} />
            <QuickActions />
            {isUser && bookings.length ? <RateLastVisit bookings={bookings} /> : null}
            <StatsStrip wallet={Number(overview?.walletBalance ?? 0)} saved={saved} visits={visits} loading={statsLoading || loyaltyLoading} />
          </StaggerItem>

          {/* Right column: the salon right now, and ways to save */}
          <StaggerItem className="space-y-4 lg:col-span-4">
            <div>
              <SectionHeading title="Salon right now" to="/user-dashboard/queue" linkLabel="Queue" />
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
              <SectionHeading title="Offers for you" to="/user-dashboard/offers" />
              <UserCarousel label="Offers">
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
