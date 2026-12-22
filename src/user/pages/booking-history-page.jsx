"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarCheck as CalendarCheck2, CalendarPlus, CaretDown, ClockCounterClockwise as History, Info, ArrowsClockwise as RefreshCw, ArrowCounterClockwise as RotateCcw, Trash as Trash2, WifiHigh as Wifi, WifiSlash as WifiOff } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { AnimatedTabBar, ConfirmSheet, EmptyState, ErrorState, IconButton, PullToRefresh } from "@/components/kit";
import { UserVisitsNextHero } from "@/components/kit-extra/user-visits-next-hero";
import { SkeletonCard, SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { spring } from "@/components/motion/presets";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { formatIsoDate, salonDateIso } from "@/lib/salon-date";
import {
  cancelCustomerBookingAsync,
  clearCustomerCancellationPreview,
  connectCustomerRealtime,
  disconnectCustomerRealtime,
  fetchCustomerBookings,
  fetchCustomerCancellationPreviewAsync,
  fetchCustomerServices,
  removeCustomerBookingFromHistoryAsync,
} from "@/store/customer-bookings-slice";
import { useCustomerText } from "../portal/user-frame-context";
import { UserLayout } from "../portal/user-layout";
import { fetchCustomerFeedback, sendBookingFeedback } from "../lib/user-api";
import { UPCOMING_STATUSES, canCancelBooking, canRemoveBooking, groupBookingsByMonth } from "../lib/bookings";
import { BookingCard } from "../components/bookings/booking-card";
import { CancelBookingSheet, RefundTiers } from "../components/bookings/cancel-booking-sheet";
import { ReviewDetailSheet, ReviewSheet } from "../components/bookings/review-sheet";
import { InvoiceSheet } from "../components/bookings/invoice-sheet";

const pill = "inline-flex h-11 items-center gap-2 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft";

export default function UserBookingHistoryPage() {
  const text = useCustomerText();
  const { appUser } = useAuth();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const { bookings, loading: bookingsLoading, realtimeConnected, cancellationPreview, cancellationPreviewLoading, error } = useSelector((state) => state.customerBookings);
  const isUser = appUser?.role === "USER";

  // ?tab=past opens history directly (Home's Saved / Visits numbers link here).
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (searchParams.get("tab") === "past" ? "past" : "upcoming"));
  const [showPolicy, setShowPolicy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null); // { booking, mode: "cancel" | "reschedule" }
  const [removeTarget, setRemoveTarget] = useState(null);
  const [invoiceTarget, setInvoiceTarget] = useState(null);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const [feedbackByBooking, setFeedbackByBooking] = useState({});
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewIsComplaint, setReviewIsComplaint] = useState(false);
  const [reviewTags, setReviewTags] = useState([]);
  const [viewReview, setViewReview] = useState(null); // booking whose posted review is open
  const [justReviewed, setJustReviewed] = useState(null);
  const reviewedRefs = useRef({});

  const loadFeedback = useCallback(async () => {
    try {
      const data = await fetchCustomerFeedback();
      const map = {};
      for (const item of data.feedback ?? []) map[item.bookingId] = item;
      setFeedbackByBooking(map);
    } catch {
      // Non-critical: review badges just won't be pre-populated.
    }
  }, []);

  const reload = useCallback(async () => {
    await Promise.allSettled([dispatch(fetchCustomerBookings()), loadFeedback()]);
    setLoadedOnce(true);
  }, [dispatch, loadFeedback]);

  useEffect(() => {
    if (!isUser) return undefined;
    void reload();
    // Warms the menu so "Book again" opens the booking page with services ready.
    void dispatch(fetchCustomerServices());
    void dispatch(connectCustomerRealtime());
    return () => {
      void dispatch(disconnectCustomerRealtime());
    };
  }, [isUser, dispatch, reload]);

  useEffect(() => {
    if (error && loadedOnce) notify.error(error);
  }, [error, loadedOnce]);

  function openReview(booking) {
    setReviewTarget(booking);
    setReviewRating(0);
    setReviewComment("");
    setReviewIsComplaint(false);
    setReviewTags([]);
  }

  // From the Home prompt: open the review for that visit with the tapped rating.
  useEffect(() => {
    const id = searchParams.get("rate");
    if (!id || !loadedOnce) return;
    const booking = bookings.find((b) => b.id === id);
    if (booking && !feedbackByBooking[id]) {
      openReview(booking);
      const stars = Number(searchParams.get("stars"));
      if (stars >= 1 && stars <= 5) setReviewRating(stars);
    }
    setSearchParams(
      (p) => {
        p.delete("rate");
        p.delete("stars");
        return p;
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, loadedOnce, bookings]);

  async function submitReview() {
    if (!reviewTarget) return;
    try {
      const data = await sendBookingFeedback(reviewTarget.id, { rating: reviewRating, comment: reviewComment, tags: reviewTags, type: reviewIsComplaint ? "COMPLAINT" : "FEEDBACK" });
      const id = reviewTarget.id;
      setFeedbackByBooking((prev) => ({ ...prev, [id]: data.feedback ?? { rating: reviewRating } }));
      setJustReviewed(id);
      notify.success(text("Thanks for your review", "మీ రివ్యూకి ధన్యవాదాలు"));
      setTimeout(() => setReviewTarget(null), 650);
    } catch (err) {
      notify.error(text("Couldn't send your review", "రివ్యూ పంపలేకపోయాం"), { description: err.message });
      throw err;
    }
  }

  async function openCancel(booking, mode) {
    setCancelTarget({ booking, mode });
    await dispatch(fetchCustomerCancellationPreviewAsync(booking.id));
  }

  function closeCancel() {
    setCancelTarget(null);
    dispatch(clearCustomerCancellationPreview());
  }

  /** "Book again" and "Change time": the booking page loads that visit's services and stylist. */
  function rebook(booking) {
    navigate(`/user-dashboard/appointments?rebook=${encodeURIComponent(booking.id)}`);
  }

  async function confirmCancel() {
    if (!cancelTarget) return;
    const { booking, mode } = cancelTarget;
    const result = await dispatch(cancelCustomerBookingAsync(booking.id));
    if (cancelCustomerBookingAsync.rejected.match(result)) {
      notify.error(result.payload ?? text("Couldn't cancel the visit", "విజిట్ రద్దు చేయలేకపోయాం"));
      throw new Error("cancel failed");
    }
    notify.success(mode === "reschedule" ? text("Cancelled. Now pick a new time", "రద్దయింది. ఇప్పుడు కొత్త టైమ్ ఎంచుకోండి") : text("Visit cancelled", "విజిట్ రద్దయింది"), {
      description: result.payload?.refund?.message,
    });
    setTimeout(() => {
      closeCancel();
      if (mode === "reschedule") rebook(booking);
    }, 700);
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    const result = await dispatch(removeCustomerBookingFromHistoryAsync(removeTarget.id));
    if (removeCustomerBookingFromHistoryAsync.rejected.match(result)) {
      notify.error(result.payload ?? text("Couldn't remove it", "తీసేయలేకపోయాం"));
      throw new Error("remove failed");
    }
    notify.success(text("Removed from history", "హిస్టరీ నుంచి తీసేశాం"));
  }

  // The rating badge pops once after a review lands.
  useEffect(() => {
    if (!justReviewed || reduce) return;
    const el = reviewedRefs.current[justReviewed];
    el?.animate?.([{ transform: "scale(0.5) rotate(-10deg)" }, { transform: "scale(1.15) rotate(4deg)" }, { transform: "scale(1)" }], { duration: 520, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }, [justReviewed, feedbackByBooking, reduce]);

  const preview = cancellationPreview?.preview;
  const sorted = useMemo(() => [...bookings].sort((x, y) => new Date(y.startsAt) - new Date(x.startsAt)), [bookings]);
  const upcoming = sorted.filter((b) => UPCOMING_STATUSES.has(normalizeBookingStatus(b.status))).reverse();
  const past = sorted.filter((b) => !UPCOMING_STATUSES.has(normalizeBookingStatus(b.status)));
  const [nextVisit, ...laterVisits] = upcoming;
  const pastGroups = groupBookingsByMonth(past);
  const lastVisit = past.find((b) => normalizeBookingStatus(b.status) === "COMPLETED");
  const thisMonth = salonDateIso(0).slice(0, 7);
  const thisYear = thisMonth.slice(0, 4);
  const firstLoad = !loadedOnce && bookingsLoading && !bookings.length;

  const monthLabel = (group) =>
    group.key === thisMonth
      ? text("This month", "ఈ నెల")
      : group.monthIso
        ? formatIsoDate(group.monthIso, group.key.startsWith(thisYear) ? { month: "long" } : { month: "long", year: "numeric" })
        : text("Earlier", "ఇంతకు ముందు");

  const bookNow = (
    <Link to="/user-dashboard/appointments" className={pill}>
      <CalendarPlus className="size-4" aria-hidden /> {text("Book now", "బుక్ చేయండి")}
    </Link>
  );

  const card = (booking, index) => (
    <BookingCard
      key={booking.id}
      booking={booking}
      index={index}
      feedback={feedbackByBooking[booking.id]}
      reviewedRef={(el) => (reviewedRefs.current[booking.id] = el)}
      onInvoice={setInvoiceTarget}
      onReview={openReview}
      onViewReview={setViewReview}
      onCancel={(b) => void openCancel(b, "cancel")}
      onReschedule={(b) => void openCancel(b, "reschedule")}
      onRebook={rebook}
    />
  );

  return (
    <UserLayout
      pageTitle="Your bookings"
      subtitle={upcoming.length ? text(`${upcoming.length} coming up`, `రాబోయే బుకింగ్‌లు: ${upcoming.length}`) : undefined}
      width="lg"
      actions={
        <>
          <span
            className={cn("hidden h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold sm:inline-flex", realtimeConnected ? "bg-success/12 text-ink-success" : "bg-muted text-ink-neutral")}
            title={realtimeConnected ? "Live updates on" : "Live updates paused"}
          >
            {realtimeConnected ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
            {realtimeConnected ? text("Live", "లైవ్") : text("Offline", "ఆఫ్‌లైన్")}
          </span>
          <IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void reload()} />
        </>
      }
    >
      <PullToRefresh onRefresh={reload}>
        <div className="space-y-5">
          {firstLoad ? (
            <div className="space-y-3" aria-label="Loading bookings">
              <SkeletonShimmer className="h-72 rounded-card" />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : error && !bookings.length ? (
            <ErrorState title={text("Couldn't load bookings", "బుకింగ్‌లు లోడ్ కాలేదు")} onRetry={reload} offline={typeof navigator !== "undefined" && navigator.onLine === false} />
          ) : !bookings.length ? (
            <EmptyState
              illustration="calendar"
              title={text("Book your first visit", "మీ మొదటి విజిట్ బుక్ చేయండి")}
              description={text("Pick a service and a time. It takes a minute.", "సర్వీస్, టైమ్ ఎంచుకోండి. ఒక్క నిమిషం చాలు.")}
              action={bookNow}
            />
          ) : (
            <>
              <AnimatedTabBar
                label={text("Bookings", "బుకింగ్‌లు")}
                value={tab}
                onChange={setTab}
                items={[
                  { value: "upcoming", label: text("Upcoming", "రాబోయేవి"), icon: CalendarCheck2, badge: upcoming.length || undefined },
                  { value: "past", label: text("Past", "పాతవి"), icon: History },
                ]}
              />

              {tab === "upcoming" ? (
                nextVisit ? (
                  <>
                    <UserVisitsNextHero
                      key={nextVisit.id}
                      booking={nextVisit}
                      text={text}
                      canChange={canCancelBooking(nextVisit)}
                      onChange={(b) => void openCancel(b, "reschedule")}
                      onCancel={(b) => void openCancel(b, "cancel")}
                      onDetails={setInvoiceTarget}
                    />
                    {laterVisits.length ? (
                      <section aria-label={text("Later visits", "తర్వాతి విజిట్‌లు")}>
                        <h2 className="section-title mb-3">{text("Later", "తర్వాత")}</h2>
                        <ul className="space-y-3">
                          <AnimatePresence initial={false} mode="popLayout">
                            {laterVisits.map(card)}
                          </AnimatePresence>
                        </ul>
                      </section>
                    ) : null}
                  </>
                ) : (
                  <EmptyState
                    illustration="calendar"
                    title={text("No visits coming up", "రాబోయే విజిట్‌లు లేవు")}
                    description={lastVisit ? text(`Last time: ${lastVisit.service}`, `పోయినసారి: ${lastVisit.service}`) : text("Your next booking will show here.", "మీ తదుపరి బుకింగ్ ఇక్కడ కనిపిస్తుంది.")}
                    action={
                      lastVisit ? (
                        <button type="button" onClick={() => rebook(lastVisit)} className={pill}>
                          <RotateCcw className="size-4" aria-hidden /> {text("Book it again", "మళ్లీ బుక్ చేయండి")}
                        </button>
                      ) : (
                        bookNow
                      )
                    }
                  />
                )
              ) : past.length ? (
                <div className="space-y-7">
                  {pastGroups.map((group) => (
                    <section key={group.key} aria-label={monthLabel(group)}>
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        <h2 className="section-title">{monthLabel(group)}</h2>
                        <span className="text-caption text-ink-neutral">
                          <span className="tabular-nums">{group.items.length}</span> {group.items.length === 1 ? text("visit", "విజిట్") : text("visits", "విజిట్‌లు")}
                        </span>
                      </div>
                      <ul className="space-y-3">
                        <AnimatePresence initial={false} mode="popLayout">
                          {group.items.map(card)}
                        </AnimatePresence>
                      </ul>
                    </section>
                  ))}
                </div>
              ) : (
                <EmptyState
                  illustration="calendar"
                  title={text("No past visits yet", "ఇంకా పాత విజిట్‌లు లేవు")}
                  description={text("After a visit, rate it and book again from here.", "విజిట్ తర్వాత ఇక్కడే రేటింగ్ ఇవ్వొచ్చు, మళ్లీ బుక్ చేయొచ్చు.")}
                  action={bookNow}
                />
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowPolicy((open) => !open)}
                  aria-expanded={showPolicy}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-neutral hover:bg-muted"
                >
                  <Info className="size-4 text-portal" aria-hidden /> {text("How refunds work", "రీఫండ్ ఎలా వస్తుంది")}
                  <CaretDown className={cn("size-4 transition-transform", showPolicy && "rotate-180")} aria-hidden />
                </button>
                <AnimatePresence initial={false}>
                  {showPolicy ? (
                    <motion.div initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft} className="mt-2">
                      <RefundTiers />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>
      </PullToRefresh>

      <CancelBookingSheet
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && closeCancel()}
        mode={cancelTarget?.mode}
        loading={cancellationPreviewLoading}
        preview={preview}
        booking={cancellationPreview?.booking ?? cancelTarget?.booking}
        onConfirm={confirmCancel}
      />
      <ConfirmSheet
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        kind="destructive"
        icon={Trash2}
        title={text("Remove from history?", "హిస్టరీ నుంచి తీసేయాలా?")}
        description={removeTarget?.service}
        confirmLabel={text("Slide to remove", "తీసేయడానికి స్లైడ్ చేయండి")}
        cancelLabel={text("Keep", "ఉంచండి")}
        onConfirm={confirmRemove}
      />
      <ReviewSheet
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => !open && setReviewTarget(null)}
        booking={reviewTarget}
        rating={reviewRating}
        onRating={setReviewRating}
        comment={reviewComment}
        onComment={setReviewComment}
        complaint={reviewIsComplaint}
        onComplaint={setReviewIsComplaint}
        tags={reviewTags}
        onTags={setReviewTags}
        onSubmit={submitReview}
      />
      <ReviewDetailSheet
        open={Boolean(viewReview)}
        onOpenChange={(open) => !open && setViewReview(null)}
        booking={viewReview}
        feedback={viewReview ? feedbackByBooking[viewReview.id] : null}
      />
      <InvoiceSheet
        open={Boolean(invoiceTarget)}
        onOpenChange={(open) => !open && setInvoiceTarget(null)}
        booking={invoiceTarget}
        onRemove={
          invoiceTarget && canRemoveBooking(invoiceTarget)
            ? (b) => {
                setInvoiceTarget(null);
                setRemoveTarget(b);
              }
            : undefined
        }
      />
    </UserLayout>
  );
}
