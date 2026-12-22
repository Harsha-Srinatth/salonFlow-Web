"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, SealPercent as BadgePercent, Prohibit as Ban, CalendarDots as CalendarClock, CalendarX, CreditCard, Gift, HandTap, Hourglass, Percent, PencilSimple as Pencil, Receipt as ReceiptText, ArrowsClockwise as RefreshCw, Scissors, ShieldCheck, Sparkle as Sparkles, Ticket, Warning as TriangleAlert, UserCircle as UserRound, Wallet, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { CustomerServicePicker, iconForCategory } from "@/components/services/customer-service-picker";
import { ServiceDetailsSheet } from "@/components/services/service-details-sheet";
import { AnimatedStepper, Avatar, BrandDots, BrandLoader, DateStrip, EmptyState, SlotDayHint, TimeSlotPicker, staleSlotReason } from "@/components/kit";
import { haptic, interaction, spring } from "@/components/motion/presets";
import { UserPriceBreakdown } from "@/components/kit-extra/user-price-breakdown";
import { UserNumber } from "@/components/kit-extra/user-number";
import { UserBookingRebook } from "@/components/kit-extra/user-booking-rebook";
import { normalizeBookingStatus } from "@/lib/booking-pending-status";
import { salonDateIso, salonDateOf, salonRelativeDayLabel, salonTimeLabel } from "@/lib/salon-date";
import { formatDuration, formatMoney } from "@/lib/format";
import { authedRequest } from "@/lib/payments-api";
import { clearPendingPayment, isTerminalState, pollPaymentStatus, readPendingPayment, runRazorpayPayment } from "@/lib/razorpay-checkout";
import {
  createCustomerBookingAsync,
  fetchCustomerBookings,
  fetchCustomerOffers,
  fetchCustomerSlots,
  fetchCustomerServices,
  fetchRecommendedStylists,
  fetchCustomerStylists,
  resetCustomerBookingForm,
  setCustomerBookingField,
  setCustomerMembershipSegment,
  setCustomerVariantSelection,
  setCustomerRecommendedStylists,
} from "@/store/customer-bookings-slice";
import { resolveServicePrice } from "@/lib/service-pricing";
import { cn } from "@/lib/utils";
import { describeCancellationWindows } from "@/lib/cancellation-policy";
import { notify } from "@/lib/notify";
import { UserLayout } from "../portal/user-layout";
import { useCustomerText, useInvite } from "../portal/user-frame-context";
import { loadLoyalty, useLoyalty } from "../lib/use-loyalty";
import { fetchRewardVault } from "../lib/user-api";
import { StylistPicker } from "../components/booking/stylist-picker";
import { ToggleRow } from "../components/booking/toggle-row";
import { BookingSuccess } from "../components/booking/booking-success";
import { BookingAside, CartBar } from "../components/booking/booking-summary";
import { SectionHeading } from "../components/section-heading";
import { rebookServiceIds } from "../lib/bookings";

async function fetchUnclaimedVouchers() {
  const data = await fetchRewardVault().catch(() => null);
  const map = new Map();
  for (const win of data?.wins ?? []) {
    if (win.status === "UNCLAIMED" && !map.has(win.serviceId)) map.set(win.serviceId, win.serviceName);
  }
  return map;
}

// Three taps: what, when, confirm and pay. The stylist is picked on the "when" step.
const STEPS = [
  { id: "services", label: "Services", te: "సర్వీసులు", icon: Scissors },
  { id: "when", label: "Time", te: "టైమ్", icon: CalendarClock },
  { id: "pay", label: "Pay", te: "పేమెంట్", icon: CreditCard },
];
const NEXT_LABEL = [
  ["Next: pick a time", "తర్వాత: టైమ్ ఎంచుకోండి"],
  ["Review and pay", "చూసి చెల్లించండి"],
];

const REFUND_META = {
  FULL: { icon: ShieldCheck, tone: "bg-success/12 text-ink-success" },
  PARTIAL: { icon: Percent, tone: "bg-warning/14 text-ink-warning" },
  NONE: { icon: Ban, tone: "bg-destructive/12 text-ink-destructive" },
};

const money = (value) => formatMoney(value);
const dayLabel = (iso) => salonRelativeDayLabel(iso);

function StepPanel({ stepKey, direction, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      key={stepKey}
      custom={direction}
      initial={reduce ? { opacity: 0 } : { opacity: 0, x: direction * 32 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: direction * -24, transition: { duration: 0.16 } }}
      transition={spring.sheet}
      className="min-w-0"
    >
      {children}
    </motion.section>
  );
}

function EditRow({ icon: Icon, children, onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left text-sm transition-colors hover:bg-muted">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-portal/10 text-portal">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate font-medium">{children}</span>
      <Pencil className="size-4 text-ink-neutral" aria-hidden />
    </button>
  );
}

const EMPTY_SLOT_TITLES = {
  TOO_LONG: ["Too long for one visit", "ఒక్క విజిట్‌కి ఇది చాలా ఎక్కువ టైమ్"],
  PAST_LAST_START: ["Too late to fit today", "ఈ రోజుకి టైమ్ సరిపోదు"],
  NO_STYLIST: ["No stylist for this mix", "ఈ సర్వీసులకు స్టైలిస్ట్ లేరు"],
  FULLY_BOOKED: ["Fully booked", "అన్నీ బుక్ అయిపోయాయి"],
};

/** Ring that flashes around a section when the sticky button points the customer to it. */
function NudgeRing() {
  return <span data-nudge aria-hidden className="pointer-events-none absolute -inset-2 z-[1] rounded-[1.75rem] opacity-0 ring-2 ring-portal" />;
}

const findStylist = (list, booking) =>
  list.find(
    (item) =>
      (booking.stylistId && item.id === booking.stylistId) ||
      (booking.stylistName && `${item.name ?? ""}`.trim().toLowerCase() === `${booking.stylistName}`.trim().toLowerCase())
  ) ?? null;

export default function UserAppointmentsPage() {
  const text = useCustomerText();
  const { appUser, loading } = useAuth();
  const dispatch = useDispatch();
  const reduce = useReducedMotion();
  const openInvite = useInvite();
  const { bookings, stylists, services, servicesLoading, slots, slotsInfo, slotsLoading, recommendedStylists, bookingForm, priceSummary, offers, mutating, error } = useSelector(
    (state) => state.customerBookings
  );
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [direction, setDirection] = useState(1);
  // "" = any stylist. Kept locally because choosing a time resets the store's stylistId.
  const [preferredStylistId, setPreferredStylistId] = useState("");
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWalletCredit, setUseWalletCredit] = useState(false);
  const [isFirstTimeCustomer, setIsFirstTimeCustomer] = useState(false);
  const [firstBookingDiscountPercent, setFirstBookingDiscountPercent] = useState(0);
  const [unclaimedVouchers, setUnclaimedVouchers] = useState(new Map());
  const [useVoucher, setUseVoucher] = useState(true);
  // Payment lifecycle is tracked separately from the booking: nothing says "confirmed" until
  // the backend reports CONFIRMED for the payment.
  const [payPhase, setPayPhase] = useState("idle"); // idle | starting | loading_checkout | checkout | verifying
  const [payStatus, setPayStatus] = useState(null); // last payment DTO from the backend
  const [watching, setWatching] = useState(false); // actively polling the backend for a result
  const [confirmed, setConfirmed] = useState(null); // snapshot shown on the success screen
  const payingRef = useRef(false); // synchronous guard: state updates are too late for double clicks
  const pollingRef = useRef(false);
  const snapshotRef = useRef(null);
  const servicesRef = useRef(null);
  const timeRef = useRef(null);
  // Rebook: a visit whose stylist list had not loaded yet; applied when it arrives.
  const pendingStylistRef = useRef(null);
  const rebookDoneRef = useRef("");
  const applyRebookRef = useRef(null);
  const [bookingsLoaded, setBookingsLoaded] = useState(false);

  const isUser = appUser?.role === "USER";
  const { referralLink } = useLoyalty({ enabled: isUser });
  // Salon-local dates (not UTC), re-checked when the tab comes back so a page left open past
  // midnight does not keep offering yesterday.
  const [todayIso, setTodayIso] = useState(() => salonDateIso(0));
  useEffect(() => {
    const refresh = () => setTodayIso((current) => (salonDateIso(0) === current ? current : salonDateIso(0)));
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const tomorrowIso = useMemo(() => salonDateIso(1, new Date(`${todayIso}T12:00:00Z`)), [todayIso]);

  // Service details open from the URL (?service=<id>) so the phone Back button closes them and a
  // details link can be shared/reloaded. Opening details never touches the booking.
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const detailsServiceId = searchParams.get("service");
  // Whose photos the details show: the audience filter that was active on the card that opened them.
  const [detailsAudience, setDetailsAudience] = useState(undefined);
  const openServiceDetails = useCallback(
    (serviceId, audience) => {
      setDetailsAudience(audience);
      setSearchParams(
        (params) => {
          const next = new URLSearchParams(params);
          next.set("service", serviceId);
          return next;
        },
        { state: { serviceDetailsFromCatalog: true } }
      );
    },
    [setSearchParams]
  );
  const closeServiceDetails = useCallback(() => {
    if (location.state?.serviceDetailsFromCatalog) {
      navigate(-1);
      return;
    }
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        next.delete("service");
        return next;
      },
      { replace: true }
    );
  }, [location.state, navigate, setSearchParams]);

  const effectiveBookingDate = bookingForm.bookingDate || todayIso;
  const selectedSlot = useMemo(() => slots.find((slot) => slot.startsAt === bookingForm.startsAt) ?? null, [slots, bookingForm.startsAt]);
  const stylistOptions = useMemo(() => {
    if (selectedSlot?.stylists?.length) return selectedSlot.stylists;
    if (recommendedStylists.length) return recommendedStylists;
    return stylists;
  }, [selectedSlot, recommendedStylists, stylists]);
  const selectedStylist = stylistOptions.find((item) => item.id === bookingForm.stylistId) ?? null;
  const preferredStylist = stylists.find((item) => item.id === preferredStylistId) ?? null;
  // Each pick as the customer will be charged for it: chosen size/length in the name, member rate for
  // member plans, and that option's own duration.
  const selectedServices = useMemo(
    () =>
      services
        .filter((service) => bookingForm.serviceIds.includes(service.id))
        .map((service) => {
          const { variant, price } = resolveServicePrice(service, bookingForm.variantSelections?.[service.id], appUser?.membershipSegment);
          if (!variant) return { ...service, basePrice: price };
          return { ...service, name: `${service.name} (${variant.name})`, basePrice: price, duration: Number(variant.duration) > 0 ? variant.duration : service.duration };
        }),
    [services, bookingForm.serviceIds, bookingForm.variantSelections, appUser?.membershipSegment]
  );
  const totalMinutes = useMemo(() => selectedServices.reduce((sum, service) => sum + (Number(service.duration) || 0), 0), [selectedServices]);
  // "Book again": the latest completed visits, one card per distinct set of services still on the menu.
  const rebookItems = useMemo(() => {
    const seen = new Set();
    const out = [];
    const past = (bookings ?? []).filter((b) => normalizeBookingStatus(b.status) === "COMPLETED").sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt));
    for (const booking of past) {
      const ids = rebookServiceIds(booking, services);
      const key = [...ids].sort().join(",");
      if (!ids.length || seen.has(key)) continue;
      seen.add(key);
      const first = booking.stylistName ? `${booking.stylistName}`.split(" ")[0] : "";
      out.push({
        id: booking.id,
        title: booking.service || services.filter((s) => ids.includes(s.id)).map((s) => s.name).join(", "),
        meta: [booking.startsAt ? salonRelativeDayLabel(salonDateOf(booking.startsAt)) : "", first ? text(`with ${first}`, `${first}తో`) : ""].filter(Boolean).join(", "),
        service: services.find((s) => s.id === ids[0]),
      });
      if (out.length === 4) break;
    }
    return out;
  }, [bookings, services, text]);
  const detailService = useMemo(() => (detailsServiceId ? services.find((service) => service.id === detailsServiceId) ?? null : null), [services, detailsServiceId]);

  // Slots seen through the chosen stylist: times they are not free are shown as unavailable with the
  // reason, and a time with a single free stylist left is "filling fast". Both come from slot.stylists.
  const slotsForPicker = useMemo(
    () =>
      slots.map((slot) => {
        if (!Array.isArray(slot.stylists)) return slot;
        if (preferredStylistId && !slot.stylists.some((s) => s.id === preferredStylistId)) {
          const first = preferredStylist?.name?.split(" ")[0];
          return { ...slot, availability: "unavailable", reason: first ? text(`${first} is busy`, `${first} ఖాళీగా లేరు`) : text("Your stylist is busy", "మీ స్టైలిస్ట్ ఖాళీగా లేరు") };
        }
        if (!slot.stylists.length) return { ...slot, availability: "busy" };
        return !preferredStylistId && slot.stylists.length === 1 ? { ...slot, availability: "limited", seatsLeft: 1 } : slot;
      }),
    [slots, preferredStylistId, preferredStylist, text]
  );
  const freeCounts = useMemo(() => {
    if (!slots.length || !slots.some((slot) => Array.isArray(slot.stylists))) return null;
    const byId = {};
    let any = 0;
    for (const slot of slots) {
      if (slot.stylists?.length) any += 1;
      for (const s of slot.stylists ?? []) byId[s.id] = (byId[s.id] ?? 0) + 1;
    }
    return { any, byId };
  }, [slots]);

  // Keep the chosen day valid: an old date (restored cart, page left open overnight) resets to today.
  useEffect(() => {
    if (!isUser) return;
    if (bookingForm.bookingDate !== todayIso && bookingForm.bookingDate !== tomorrowIso) {
      dispatch(setCustomerBookingField({ field: "bookingDate", value: todayIso }));
    }
  }, [bookingForm.bookingDate, dispatch, isUser, todayIso, tomorrowIso]);

  const refreshLoyaltySnapshot = useCallback(() => {
    void loadLoyalty({ force: true })
      .then((data) => {
        setWalletBalance(Number(data?.walletBalance ?? 0));
        setIsFirstTimeCustomer(Boolean(data?.isFirstTimeCustomer));
        setFirstBookingDiscountPercent(Number(data?.firstBookingDiscountPercent ?? 0));
      })
      .catch(() => undefined);
  }, []);

  // Load everything once.
  useEffect(() => {
    if (!isUser) return;
    void dispatch(fetchCustomerStylists());
    void dispatch(fetchCustomerServices());
    void dispatch(fetchCustomerOffers());
    refreshLoyaltySnapshot();
    void fetchUnclaimedVouchers().then(setUnclaimedVouchers);
    // Past visits feed the "Book again" row and the ?rebook=<id> link.
    void Promise.resolve(dispatch(fetchCustomerBookings())).finally(() => setBookingsLoaded(true));
  }, [dispatch, isUser, refreshLoyaltySnapshot]);

  useEffect(() => {
    if (error) notify.error(error);
  }, [error]);

  useEffect(() => {
    if (!bookingForm.serviceIds.length || !bookingForm.startsAt) {
      dispatch(setCustomerRecommendedStylists([]));
      return;
    }
    void dispatch(fetchRecommendedStylists({ serviceIds: bookingForm.serviceIds, startsAt: bookingForm.startsAt, variantSelections: bookingForm.variantSelections }));
  }, [bookingForm.startsAt, bookingForm.serviceIds, bookingForm.variantSelections, dispatch]);

  const loadSlots = useCallback(() => {
    if (!bookingForm.serviceIds.length || !effectiveBookingDate) return undefined;
    return dispatch(fetchCustomerSlots({ serviceIds: bookingForm.serviceIds, date: effectiveBookingDate, variantSelections: bookingForm.variantSelections }));
  }, [effectiveBookingDate, bookingForm.serviceIds, bookingForm.variantSelections, dispatch]);
  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  // The member rate depends on the customer's plan; keep the store's price estimate in step with it.
  useEffect(() => {
    dispatch(setCustomerMembershipSegment(appUser?.membershipSegment ?? "FREE"));
  }, [appUser?.membershipSegment, dispatch]);

  // Always keep a valid stylist once a time is chosen (the preferred one when they are free), so the
  // form can never look complete yet stay blocked.
  useEffect(() => {
    if (!selectedSlot || !stylistOptions.length) return;
    if (stylistOptions.some((item) => item.id === bookingForm.stylistId)) return;
    const preferred = stylistOptions.find((item) => item.id === preferredStylistId);
    dispatch(setCustomerBookingField({ field: "stylistId", value: (preferred ?? stylistOptions[0]).id }));
  }, [bookingForm.stylistId, dispatch, selectedSlot, stylistOptions, preferredStylistId]);

  // Stable identity (reads the latest ids from a ref) so memoised service cards don't all re-render on each tap.
  const serviceIdsRef = useRef(bookingForm.serviceIds);
  serviceIdsRef.current = bookingForm.serviceIds;
  const toggleService = useCallback(
    (serviceId, checked) => {
      const current = serviceIdsRef.current ?? [];
      const next = checked ? Array.from(new Set([...current, serviceId])) : current.filter((id) => id !== serviceId);
      dispatch(setCustomerBookingField({ field: "serviceIds", value: next }));
    },
    [dispatch]
  );
  const selectVariant = useCallback((serviceId, variant) => dispatch(setCustomerVariantSelection({ serviceId, variant })), [dispatch]);

  const firstBookingDiscountAmount = isFirstTimeCustomer ? Math.round(priceSummary.payableAmount * (firstBookingDiscountPercent / 100) * 100) / 100 : 0;
  const afterFirstBookingDiscount = Math.max(0, priceSummary.payableAmount - firstBookingDiscountAmount);

  // Not offered alongside a combo — see the matching guard in createCustomerBooking on the backend.
  const voucherServiceId = !bookingForm.comboId ? bookingForm.serviceIds.find((id) => unclaimedVouchers.has(id)) ?? null : null;
  const voucherServiceName = voucherServiceId ? unclaimedVouchers.get(voucherServiceId) : null;
  const voucherPriced = voucherServiceId ? (offers?.pricedServices ?? []).find((item) => item.serviceId === voucherServiceId) : null;
  const voucherService = voucherServiceId ? services.find((item) => item.id === voucherServiceId) : null;
  const voucherDiscountAmount = voucherServiceId && useVoucher ? Math.min(afterFirstBookingDiscount, Number(voucherPriced?.finalPrice ?? voucherService?.basePrice ?? 0)) : 0;
  const afterVoucherDiscount = Math.max(0, afterFirstBookingDiscount - voucherDiscountAmount);
  const walletRedeemAmount = useWalletCredit ? Math.min(walletBalance, afterVoucherDiscount) : 0;
  const finalPayableAmount = Math.max(0, afterVoucherDiscount - walletRedeemAmount);

  function refreshAfterBooking() {
    setConfirmed(snapshotRef.current ?? {});
    dispatch(resetCustomerBookingForm());
    dispatch(setCustomerBookingField({ field: "bookingDate", value: todayIso }));
    setUseWalletCredit(false);
    setPreferredStylistId("");
    setStep(0);
    setMaxStep(0);
    void dispatch(fetchCustomerBookings());
    void fetchUnclaimedVouchers().then(setUnclaimedVouchers);
    refreshLoyaltySnapshot();
  }

  function applyPaymentResult(status) {
    setPayStatus(status);
    if (!status) return;
    if (status.state === "CONFIRMED") {
      clearPendingPayment();
      refreshAfterBooking();
    } else if (isTerminalState(status.state)) {
      clearPendingPayment();
      if (status.state === "FAILED") notify.error(text("Payment failed", "పేమెంట్ ఫెయిల్ అయింది"), { description: status.message });
      else notify.message(text("Payment not completed", "పేమెంట్ పూర్తి కాలేదు"), { description: status.message });
    }
  }

  async function watchPayment(orderId) {
    if (pollingRef.current) return;
    pollingRef.current = true;
    setWatching(true);
    try {
      const result = await pollPaymentStatus(authedRequest, orderId, {
        onUpdate: (status) => setPayStatus(status),
        shouldStop: () => !pollingRef.current,
      });
      applyPaymentResult(result);
    } catch {
      clearPendingPayment();
      setPayStatus(null);
    } finally {
      pollingRef.current = false;
      setWatching(false);
    }
  }

  async function createBooking() {
    if (payingRef.current) return;
    payingRef.current = true;
    setPayStatus(null);
    snapshotRef.current = {
      services: selectedServices.map((service) => service.name),
      startsAt: bookingForm.startsAt,
      stylist: selectedStylist?.name,
      amount: finalPayableAmount,
      serviceItems: selectedServices.map((service) => ({ name: service.name, category: service.category })),
      endsAt: bookingForm.startsAt && totalMinutes ? new Date(Date.parse(bookingForm.startsAt) + totalMinutes * 60_000).toISOString() : "",
    };
    const payload = {
      serviceIds: bookingForm.serviceIds,
      variantSelections: bookingForm.variantSelections,
      bookingDate: effectiveBookingDate,
      startsAt: bookingForm.startsAt,
      stylistId: bookingForm.stylistId,
      comboId: bookingForm.comboId || undefined,
      useWalletCredit: useWalletCredit && walletRedeemAmount > 0,
      redeemRewardServiceId: voucherDiscountAmount > 0 ? voucherServiceId : undefined,
    };
    try {
      const result = await runRazorpayPayment({ request: authedRequest, payload, onPhase: setPayPhase });
      if (result.outcome === "NO_PAYMENT_REQUIRED") {
        // Nothing owed (fully covered by credit / voucher): book directly.
        const booked = await dispatch(createCustomerBookingAsync(payload));
        if (createCustomerBookingAsync.rejected.match(booked)) {
          notify.error(booked.payload?.message ?? text("Could not create booking", "బుకింగ్ కాలేదు"));
          return;
        }
        refreshAfterBooking();
        return;
      }
      applyPaymentResult(result.status);
      if (result.status && !isTerminalState(result.status.state) && result.status.orderId) {
        void watchPayment(result.status.orderId);
      }
    } catch (err) {
      notify.error(err?.message ?? text("Could not start the payment", "పేమెంట్ మొదలు కాలేదు"));
    } finally {
      payingRef.current = false;
      setPayPhase("idle");
    }
  }

  // Page refresh / returning from a UPI app: resume a payment that had not finished instead of
  // leaving the customer guessing (and instead of letting them pay a second time).
  useEffect(() => {
    if (!isUser) return;
    const pending = readPendingPayment();
    if (pending?.orderId) void watchPayment(pending.orderId);
    return () => {
      pollingRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUser]);

  function goTo(next) {
    if (payingRef.current || watching) return;
    setDirection(next >= step ? 1 : -1);
    setStep(next);
    setMaxStep((current) => Math.max(current, next));
    haptic("tap");
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  // The sticky button never dead-ends: while something is missing it scrolls to that section and flashes it.
  function pulse(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    el.querySelector("[data-nudge]")?.animate?.([{ opacity: 0 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0 }], { duration: 1400, delay: reduce ? 0 : 250, easing: "ease-in-out" });
  }
  function nudge(target) {
    haptic("warning");
    if (target === "time" && step !== 1) {
      goTo(1);
      setTimeout(() => pulse(timeRef.current), 450);
      return;
    }
    pulse(target === "time" ? timeRef.current : servicesRef.current);
  }

  // Same services (and stylist) as a past visit, then straight to picking a time.
  function applyRebook(booking) {
    const ids = rebookServiceIds(booking, services);
    if (!ids.length) {
      notify.info(text("Pick your services", "మీ సర్వీసులు ఎంచుకోండి"), { description: text("That service isn't on the menu any more.", "ఆ సర్వీస్ ఇప్పుడు మెనూలో లేదు.") });
      return;
    }
    dispatch(setCustomerBookingField({ field: "serviceIds", value: ids }));
    const match = stylists.length ? findStylist(stylists, booking) : null;
    pendingStylistRef.current = !stylists.length && (booking.stylistId || booking.stylistName) ? booking : null;
    setPreferredStylistId(match?.id ?? "");
    goTo(1);
    notify.info(text("Pick a time", "టైమ్ ఎంచుకోండి"), { description: booking.service });
  }
  applyRebookRef.current = applyRebook;

  // /user-dashboard/appointments?rebook=<bookingId>: replace the cart with that visit, once per id.
  const rebookId = searchParams.get("rebook");
  useEffect(() => {
    if (!isUser || !rebookId || rebookDoneRef.current === rebookId || !services.length) return;
    const booking = (bookings ?? []).find((b) => String(b.id) === rebookId);
    if (!booking && !bookingsLoaded) return; // the mount fetch is still on its way
    rebookDoneRef.current = rebookId;
    if (booking) applyRebookRef.current?.(booking);
    else notify.info(text("Pick your services", "మీ సర్వీసులు ఎంచుకోండి"), { description: text("We couldn't find that visit.", "ఆ విజిట్ కనిపించలేదు.") });
    setSearchParams(
      (params) => {
        const next = new URLSearchParams(params);
        next.delete("rebook");
        return next;
      },
      { replace: true }
    );
  }, [isUser, rebookId, services.length, bookings, bookingsLoaded, setSearchParams, text]);

  useEffect(() => {
    const pending = pendingStylistRef.current;
    if (!pending || !stylists.length) return;
    pendingStylistRef.current = null;
    const match = findStylist(stylists, pending);
    if (match) setPreferredStylistId(match.id);
  }, [stylists]);

  if (loading) {
    return (
      <UserLayout pageTitle="Book">
        <BrandLoader className="py-24" label="Loading" />
      </UserLayout>
    );
  }

  if (confirmed) {
    return (
      <UserLayout pageTitle="Booked">
        <BookingSuccess booked={confirmed} canInvite={Boolean(referralLink)} onInvite={openInvite} onBookAnother={() => setConfirmed(null)} />
      </UserLayout>
    );
  }

  const totalSavings = Number(priceSummary.discountAmount ?? 0) + firstBookingDiscountAmount + voucherDiscountAmount;
  const cancellation = describeCancellationWindows(bookingForm.startsAt);
  const busy = mutating || payPhase !== "idle" || watching;
  const slotGone = Boolean(bookingForm.startsAt) && !selectedSlot && !slotsLoading;
  const timeReady = Boolean(selectedSlot) && Boolean(selectedStylist);
  const whenLabel = bookingForm.startsAt ? `${dayLabel(effectiveBookingDate)}, ${salonTimeLabel(bookingForm.startsAt)}` : "";
  const durationLabel = totalMinutes ? formatDuration(totalMinutes) : "";
  const doneByLabel = bookingForm.startsAt && totalMinutes ? salonTimeLabel(new Date(Date.parse(bookingForm.startsAt) + totalMinutes * 60_000).toISOString()) : "";
  const durationNote = durationLabel ? (doneByLabel ? text(`${durationLabel}, done by ${doneByLabel}`, `${durationLabel}, ${doneByLabel}కి పూర్తి`) : durationLabel) : "";
  const cartTime = step > 0 && bookingForm.startsAt ? `, ${salonTimeLabel(bookingForm.startsAt)}` : "";
  const firstName = (name) => `${name ?? ""}`.split(" ")[0];

  // One place decides what is missing. The button says it, and tapping it takes the customer there.
  let blocker = null;
  let blockerTarget = null;
  let notice = null;
  if (step === 0 && !bookingForm.serviceIds.length) {
    blocker = text("Add a service to start", "ముందు ఒక సర్వీస్ యాడ్ చేయండి");
    blockerTarget = "services";
  } else if (step >= 1 && !timeReady) {
    blocker = slotGone ? text("Pick another time", "ఇంకో టైమ్ ఎంచుకోండి") : text("Pick a time", "టైమ్ ఎంచుకోండి");
    blockerTarget = "time";
    if (slotGone) notice = text(staleSlotReason(bookingForm.startsAt, slotsInfo), "ఈ టైమ్ ఖాళీ లేదు. ఇంకో టైమ్ ఎంచుకోండి.");
  }

  const payLabel = payPhase === "checkout"
    ? text("Finish payment in the open window", "తెరిచిన విండోలో పేమెంట్ చేయండి")
    : text("Please wait…", "కాసేపు ఆగండి…");

  const unitPrice = (service) => {
    const priced = (offers?.pricedServices ?? []).find((item) => item.serviceId === service.id);
    const percent = Number(priced?.appliedPercent ?? 0);
    return Math.max(0, Math.round(Number(service.basePrice ?? 0) * (1 - percent / 100) * 100) / 100);
  };

  const breakdownLines = [
    { id: "subtotal", label: text("Service price", "సర్వీసుల ధర"), amount: priceSummary.totalAmount, icon: ReceiptText },
    priceSummary.discountAmount > 0 && { id: "offer", label: priceSummary.offerLabel ?? text("Offer", "ఆఫర్"), amount: priceSummary.discountAmount, icon: BadgePercent, tone: "saving" },
    firstBookingDiscountAmount > 0 && { id: "first", label: text("First booking", "మొదటి బుకింగ్"), amount: firstBookingDiscountAmount, icon: Sparkles, tone: "saving" },
    voucherDiscountAmount > 0 && { id: "voucher", label: text("Voucher", "వోచర్"), amount: voucherDiscountAmount, icon: Ticket, tone: "saving" },
    walletRedeemAmount > 0 && { id: "wallet", label: text("Wallet", "వాలెట్"), amount: walletRedeemAmount, icon: Wallet, tone: "saving" },
  ].filter(Boolean);

  const backButton =
    step > 0 && !busy ? (
      <motion.button type="button" whileTap={reduce ? undefined : interaction.press} onClick={() => goTo(step - 1)} aria-label={text("Back", "వెనక్కి")} className="surface-card inline-flex min-h-12 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold">
        <ArrowLeft className="size-4" aria-hidden /> <span className="hidden min-[400px]:inline">{text("Back", "వెనక్కి")}</span>
      </motion.button>
    ) : null;

  const nudgeButton = blocker ? (
    <motion.button
      type="button"
      whileTap={reduce ? undefined : interaction.press}
      onClick={() => nudge(blockerTarget)}
      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-portal/12 px-3 py-2 text-center text-[0.9375rem] font-semibold text-portal ring-1 ring-inset ring-portal/30"
    >
      <HandTap className="size-5 shrink-0" aria-hidden /> {blocker}
    </motion.button>
  ) : null;

  const actions =
    step < 2 ? (
      <div className="flex items-center gap-2">
        {backButton}
        {nudgeButton ?? (
          <motion.button
            type="button"
            whileTap={reduce ? undefined : interaction.press}
            onClick={() => goTo(step + 1)}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-portal px-3 py-2 text-center text-[0.9375rem] font-semibold text-portal-foreground shadow-soft transition-shadow hover:shadow-glow"
          >
            {text(...NEXT_LABEL[step])} <ArrowRight className="size-4 shrink-0" aria-hidden />
          </motion.button>
        )}
      </div>
    ) : (
      <div className="flex items-center gap-2">
        {backButton}
        {busy ? (
          <div role="status" className="flex h-[3.75rem] flex-1 items-center justify-center gap-3 rounded-full bg-portal/10 text-sm font-semibold text-portal">
            <BrandDots /> {payLabel}
          </div>
        ) : nudgeButton ? (
          nudgeButton
        ) : (
          <motion.button
            type="button"
            whileTap={reduce ? undefined : interaction.press}
            onClick={() => void createBooking()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-portal px-3 py-2 text-center text-[0.9375rem] font-semibold text-portal-foreground shadow-glow"
          >
            {finalPayableAmount > 0 ? (
              <><CreditCard className="size-5 shrink-0" aria-hidden /> {text(`Pay ${money(finalPayableAmount)}`, `${money(finalPayableAmount)} చెల్లించండి`)}</>
            ) : text("Confirm booking", "బుకింగ్ ఖాయం చేయండి")}
          </motion.button>
        )}
      </div>
    );

  const cartChips =
    step === 0 && selectedServices.length ? (
      <ul aria-label={text("Selected services", "ఎంచుకున్న సర్వీసులు")} className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
        <AnimatePresence initial={false} mode="popLayout">
          {selectedServices.map((service) => (
            <motion.li
              key={service.id}
              layout={!reduce}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              transition={spring.bouncy}
              className="flex shrink-0 items-center gap-1 rounded-full bg-portal/12 py-1 pr-1 pl-3 text-caption font-semibold text-portal"
            >
              <span className="max-w-[9rem] truncate">{service.name}</span>
              <button type="button" aria-label={`${text("Remove", "తీసేయండి")} ${service.name}`} onClick={() => toggleService(service.id, false)} className="tap grid size-6 place-items-center rounded-full bg-card">
                <X className="size-3.5" aria-hidden />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    ) : null;

  const emptySlotTitle = EMPTY_SLOT_TITLES[slotsInfo?.emptyReason] ?? ["No free times", "ఖాళీ టైమ్స్ లేవు"];
  const payState = payStatus?.state;
  const payStateTitle =
    payState === "PENDING" || payState === "PROCESSING"
      ? watching
        ? text("Checking your payment…", "మీ పేమెంట్ చెక్ చేస్తున్నాం…")
        : text("Payment not confirmed yet", "పేమెంట్ ఇంకా కన్ఫర్మ్ కాలేదు")
      : payState === "CANCELLED"
        ? text("Payment cancelled", "పేమెంట్ క్యాన్సిల్ అయింది")
        : payState === "FAILED"
          ? text("Payment failed", "పేమెంట్ ఫెయిల్ అయింది")
          : payState === "EXPIRED"
            ? text("Payment timed out", "పేమెంట్ టైమ్ అయిపోయింది")
            : text("Payment received, booking not made", "పేమెంట్ అందింది, కానీ బుకింగ్ కాలేదు");

  return (
    <UserLayout pageTitle={text("Book a visit", "విజిట్ బుక్ చేయండి")} subtitle={text(`Step ${step + 1} of ${STEPS.length}`, `${STEPS.length}లో ${step + 1}వ స్టెప్`)}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className={cn("min-w-0 space-y-6 lg:pb-0", step === 0 && selectedServices.length ? "pb-56" : selectedServices.length || step > 0 ? "pb-44" : "pb-4")}>
          <AnimatedStepper steps={STEPS.map((item) => ({ ...item, label: text(item.label, item.te) }))} current={step} onStepClick={(i) => i <= maxStep && goTo(i)} />

          <AnimatePresence>
            {bookingForm.comboId ? (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft} className="flex items-center gap-3 rounded-full bg-success/12 px-4 py-3 text-sm font-semibold text-ink-success">
                <Gift className="size-5 shrink-0" aria-hidden />
                {priceSummary.offerLabel ?? text("Combo offer applied", "కాంబో ఆఫర్ వర్తించింది")}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            {step === 0 ? (
              <StepPanel stepKey="services" direction={direction}>
                <div className="space-y-6">
                  <UserBookingRebook
                    items={rebookItems}
                    title={text("Book again", "మళ్లీ బుక్ చేయండి")}
                    subtitle={text("Your recent visits", "మీ గత విజిట్‌లు")}
                    onPick={(id) => {
                      const booking = (bookings ?? []).find((b) => b.id === id);
                      if (booking) applyRebook(booking);
                    }}
                  />
                  <div ref={servicesRef} className="relative scroll-mt-[calc(var(--topbar-h)+1rem)]">
                    <NudgeRing />
                    <CustomerServicePicker
                      text={text}
                      services={services}
                      loading={servicesLoading}
                      selectedIds={bookingForm.serviceIds}
                      pricedServices={offers?.pricedServices}
                      variantSelections={bookingForm.variantSelections}
                      membershipSegment={appUser?.membershipSegment}
                      expandedId={detailsServiceId}
                      stickyFilters
                      onSelectVariant={selectVariant}
                      onToggle={toggleService}
                      onOpenDetails={openServiceDetails}
                    />
                  </div>
                </div>
              </StepPanel>
            ) : null}

            {step === 1 ? (
              <StepPanel stepKey="when" direction={direction}>
                <div className="space-y-6">
                  <section aria-label={text("Stylist", "స్టైలిస్ట్")}>
                    <SectionHeading title={text("Who would you like?", "ఎవరితో చేయించుకుంటారు?")} />
                    <StylistPicker
                      stylists={stylists}
                      value={preferredStylistId}
                      loading={!stylists.length}
                      freeCounts={freeCounts}
                      dayLabel={effectiveBookingDate === todayIso ? "today" : "tomorrow"}
                      onChange={(id) => {
                        setPreferredStylistId(id);
                        // A different stylist may not be free at the time already picked: say so instead of silently clearing it.
                        if (bookingForm.startsAt && id && !selectedSlot?.stylists?.some((s) => s.id === id)) {
                          dispatch(setCustomerBookingField({ field: "startsAt", value: "" }));
                          const name = firstName(stylists.find((s) => s.id === id)?.name);
                          notify.info(text(`${name} isn't free at ${salonTimeLabel(bookingForm.startsAt)}`, `${salonTimeLabel(bookingForm.startsAt)}కి ${name} ఖాళీగా లేరు`), { description: text("Pick another time below.", "కింద ఇంకో టైమ్ ఎంచుకోండి.") });
                        } else if (bookingForm.startsAt && id) {
                          dispatch(setCustomerBookingField({ field: "stylistId", value: id }));
                        }
                      }}
                    />
                  </section>

                  <DateStrip
                    value={effectiveBookingDate}
                    onChange={(iso) => dispatch(setCustomerBookingField({ field: "bookingDate", value: iso }))}
                    days={2}
                    minDate={todayIso}
                    maxDate={tomorrowIso}
                    expandable={false}
                    label={text("Day", "రోజు")}
                  />

                  <div ref={timeRef} className="relative scroll-mt-[calc(var(--topbar-h)+1rem)]">
                    <NudgeRing />
                    <SectionHeading
                      title={text("Choose a time", "టైమ్ ఎంచుకోండి")}
                      trailing={
                        durationLabel ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-caption font-semibold tabular-nums">
                            <Hourglass className="size-3.5 text-portal" aria-hidden /> {durationLabel}
                          </span>
                        ) : null
                      }
                    />
                    {notice ? (
                      <p role="status" className="mb-3 flex items-center gap-2 rounded-2xl bg-warning/12 px-3.5 py-2.5 text-caption font-semibold text-ink-warning">
                        <TriangleAlert className="size-4 shrink-0" aria-hidden /> {notice}
                      </p>
                    ) : null}
                    {slots.length ? <SlotDayHint info={slotsInfo} className="mb-4" /> : null}
                    <TimeSlotPicker
                      slots={slotsForPicker}
                      value={bookingForm.startsAt}
                      onChange={(value) => dispatch(setCustomerBookingField({ field: "startsAt", value }))}
                      loading={slotsLoading}
                      empty={
                        <EmptyState
                          illustration="calendar"
                          title={text(...emptySlotTitle)}
                          description={slotsInfo?.message ?? undefined}
                          compact
                          action={
                            effectiveBookingDate === todayIso && !["TOO_LONG", "NO_STYLIST"].includes(slotsInfo?.emptyReason) ? (
                              <button type="button" onClick={() => dispatch(setCustomerBookingField({ field: "bookingDate", value: tomorrowIso }))} className="inline-flex h-11 items-center gap-2 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground">
                                <CalendarX className="size-4" aria-hidden /> {text("Try tomorrow", "రేపు చూడండి")}
                              </button>
                            ) : null
                          }
                        />
                      }
                    />
                  </div>

                  <AnimatePresence>
                    {selectedSlot && !preferredStylistId && stylistOptions.length > 1 ? (
                      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft}>
                        <SectionHeading title={text("Free at this time", "ఈ టైమ్‌కి ఖాళీగా ఉన్నవాళ్లు")} />
                        <div role="radiogroup" aria-label={text("Stylist at this time", "ఈ టైమ్‌కి స్టైలిస్ట్")} className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] py-1">
                          {stylistOptions.map((stylist) => {
                            const active = stylist.id === bookingForm.stylistId;
                            return (
                              <button
                                key={stylist.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => {
                                  haptic("tap");
                                  dispatch(setCustomerBookingField({ field: "stylistId", value: stylist.id }));
                                }}
                                className={cn("flex h-12 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-sm font-semibold ring-1 ring-inset transition-colors", active ? "bg-portal/10 text-portal ring-2 ring-portal" : "surface-card ring-0")}
                              >
                                <Avatar name={stylist.name} size="sm" />
                                {stylist.name}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </StepPanel>
            ) : null}

            {step === 2 ? (
              <StepPanel stepKey="pay" direction={direction}>
                <div className="space-y-4">
                  {/* The ticket: what is paid now, when, until when, and with whom. */}
                  <div className="surface-lacquer relative isolate overflow-hidden rounded-card px-5 pt-6 pb-5 text-white sm:px-6">
                    <p className="text-caption font-semibold text-white/70">{finalPayableAmount > 0 ? text("Pay now", "ఇప్పుడు చెల్లించాల్సింది") : text("Nothing to pay", "పేమెంట్ అవసరం లేదు")}</p>
                    <div className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
                      <UserNumber value={finalPayableAmount} money className="block font-display text-display-xl leading-none" />
                      {totalSavings > 0 ? (
                        <span className="mb-1 rounded-full bg-white/14 px-2.5 py-1 text-caption font-semibold text-white ring-1 ring-inset ring-white/15 tabular-nums">
                          {text(`You save ${money(totalSavings)}`, `${money(totalSavings)} ఆదా`)}
                        </span>
                      ) : null}
                    </div>
                    <div aria-hidden className="relative -mx-5 my-5 sm:-mx-6">
                      <span className="absolute top-1/2 -left-3 size-6 -translate-y-1/2 rounded-full bg-background" />
                      <span className="absolute top-1/2 -right-3 size-6 -translate-y-1/2 rounded-full bg-background" />
                      <div className="mx-6 border-t-2 border-dashed border-white/25" />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button type="button" onClick={() => goTo(1)} aria-label={text("Change date and time", "రోజు, టైమ్ మార్చండి")} className="rounded-2xl bg-white/10 p-3 text-left ring-1 ring-inset ring-white/12 transition-colors hover:bg-white/15">
                        <span className="flex items-center justify-between text-micro font-semibold text-white/65">
                          {text("When", "ఎప్పుడు")} <Pencil className="size-3.5" aria-hidden />
                        </span>
                        <span className="mt-0.5 block font-display text-lg leading-tight">{dayLabel(effectiveBookingDate)}</span>
                        <span className="block text-sm font-semibold tabular-nums">{bookingForm.startsAt ? salonTimeLabel(bookingForm.startsAt) : text("Pick a time", "టైమ్ ఎంచుకోండి")}</span>
                      </button>
                      <div className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/12">
                        <span className="block text-micro font-semibold text-white/65">{text("Takes about", "పట్టే టైమ్")}</span>
                        <span className="mt-0.5 block font-display text-lg leading-tight tabular-nums">{durationLabel || "—"}</span>
                        {doneByLabel ? <span className="block text-sm font-semibold tabular-nums">{text(`Done by ${doneByLabel}`, `${doneByLabel}కి పూర్తి`)}</span> : null}
                      </div>
                      <button type="button" onClick={() => goTo(1)} aria-label={text("Change stylist", "స్టైలిస్ట్ మార్చండి")} className="col-span-2 flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-left ring-1 ring-inset ring-white/12 transition-colors hover:bg-white/15">
                        {selectedStylist ? <Avatar name={selectedStylist.name} size="sm" /> : <UserRound className="size-8" aria-hidden />}
                        <span className="min-w-0 flex-1">
                          <span className="block text-micro font-semibold text-white/65">{text("Stylist", "స్టైలిస్ట్")}</span>
                          <span className="block truncate font-semibold">{selectedStylist?.name ?? text("Anyone free", "ఖాళీగా ఉన్నవాళ్లు")}</span>
                        </span>
                        <Pencil className="size-4 text-white/70" aria-hidden />
                      </button>
                    </div>
                    {finalPayableAmount > 0 ? (
                      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-1.5 text-caption font-semibold text-white/85 ring-1 ring-inset ring-white/15">
                        <ShieldCheck className="size-3.5" aria-hidden /> {text("UPI, cards and netbanking via Razorpay", "UPI, కార్డులు, నెట్‌బ్యాంకింగ్ (Razorpay ద్వారా)")}
                      </p>
                    ) : null}
                  </div>

                  <div className="surface-card space-y-1 rounded-card p-3 sm:p-4">
                    {selectedServices.map((service) => {
                      const original = Number(service.basePrice ?? 0);
                      const final = unitPrice(service);
                      const Icon = iconForCategory(service.category ?? "");
                      return (
                        <div key={service.id} className="flex items-center gap-3 p-2">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/10 text-portal">
                            <Icon className="size-4" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{service.name}</span>
                            <span className="block text-caption text-ink-neutral tabular-nums">{formatDuration(service.duration)}</span>
                          </span>
                          <span className="flex shrink-0 items-baseline gap-1.5 text-[1.0625rem] font-semibold tabular-nums">
                            {final < original ? <span className="text-caption font-normal text-ink-neutral line-through">{money(original)}</span> : null}
                            {money(final)}
                          </span>
                        </div>
                      );
                    })}
                    <div className="my-1 border-t border-dashed border-border" />
                    <EditRow icon={Scissors} onClick={() => goTo(0)} label={text("Change services", "సర్వీసులు మార్చండి")}>
                      {text("Add or change services", "సర్వీసులు యాడ్ చేయండి లేదా మార్చండి")}
                    </EditRow>
                  </div>

                  {isFirstTimeCustomer && firstBookingDiscountPercent > 0 ? (
                    <div className="flex items-center gap-3 rounded-full bg-success/12 px-4 py-3 text-sm font-semibold text-ink-success">
                      <Sparkles className="size-5 shrink-0" aria-hidden />
                      {text(`${firstBookingDiscountPercent}% off your first booking`, `మొదటి బుకింగ్‌పై ${firstBookingDiscountPercent}% తగ్గింపు`)}
                    </div>
                  ) : null}
                  {voucherServiceId ? (
                    <ToggleRow icon={Ticket} tone="gold" title={text("Free service voucher", "ఫ్రీ సర్వీస్ వోచర్")} hint={voucherServiceName} checked={useVoucher} onChange={setUseVoucher} amount={voucherDiscountAmount} />
                  ) : null}
                  {walletBalance > 0 && afterVoucherDiscount > 0 ? (
                    <ToggleRow icon={Wallet} title={text("Use wallet money", "వాలెట్ డబ్బు వాడండి")} hint={text(`${money(walletBalance)} available`, `${money(walletBalance)} ఉంది`)} checked={useWalletCredit} onChange={setUseWalletCredit} amount={walletRedeemAmount} />
                  ) : null}

                  <UserPriceBreakdown lines={breakdownLines} total={finalPayableAmount} totalLabel={totalSavings > 0 ? text(`Total (save ${money(totalSavings)})`, `మొత్తం (${money(totalSavings)} ఆదా)`) : text("Total", "మొత్తం")} />

                  {cancellation.tiers.length ? (
                    <div className="surface-card space-y-2 rounded-card p-4">
                      <h3 className="flex items-center gap-2 px-1 font-sans text-sm font-semibold">
                        <ShieldCheck className="size-4 text-portal" aria-hidden /> {text("If plans change", "ప్లాన్ మారితే")}
                      </h3>
                      <ul className="space-y-1.5">
                        {cancellation.tiers.map((tier) => {
                          const meta = REFUND_META[tier.key];
                          const Icon = meta.icon;
                          const isCurrent = tier.key === cancellation.current;
                          return (
                            <li key={tier.key} className={cn("flex items-start gap-3 rounded-2xl p-3", isCurrent ? meta.tone : "bg-muted/50", !tier.available && "opacity-50")}>
                              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2 text-sm font-semibold">
                                  {tier.title}
                                  {isCurrent ? <span className="rounded-full bg-card px-2 py-0.5 text-micro font-bold">{text("Now", "ఇప్పుడు")}</span> : null}
                                </span>
                                <span className="block text-caption opacity-90">{tier.when}</span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}

                  <AnimatePresence>
                    {payStatus && payState !== "CONFIRMED" && payState !== "AWAITING_PAYMENT" ? (
                      <motion.div
                        role="status"
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={spring.soft}
                        className={cn("flex items-start gap-3 rounded-card p-4 text-sm", ["FAILED", "EXPIRED", "REFUNDING", "REFUNDED"].includes(payState) ? "bg-destructive/12" : "bg-muted")}
                      >
                        {watching ? <BrandDots className="mt-1" /> : <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />}
                        <div className="flex-1">
                          <p className="font-semibold">{payStateTitle}</p>
                          {payStatus.message ? <p className="mt-0.5 text-ink-neutral">{payStatus.message}</p> : null}
                          {(payState === "PENDING" || payState === "PROCESSING") && !watching ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button type="button" onClick={() => payStatus.orderId && void watchPayment(payStatus.orderId)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold">
                                <RefreshCw className="size-4" aria-hidden /> {text("Check again", "మళ్లీ చెక్ చేయండి")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  clearPendingPayment();
                                  setPayStatus(null);
                                }}
                                className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold hover:bg-card"
                              >
                                {text("Dismiss", "మూసేయండి")}
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </StepPanel>
            ) : null}
          </AnimatePresence>
        </div>

        <BookingAside
          services={selectedServices}
          priceOf={unitPrice}
          canRemove={step === 0}
          onRemove={(id) => toggleService(id, false)}
          when={whenLabel}
          stylist={selectedStylist?.name ?? (preferredStylist?.name || null)}
          durationNote={durationNote}
          savings={totalSavings}
          wallet={walletRedeemAmount}
          total={finalPayableAmount}
          blocker={notice}
          refundNote={bookingForm.startsAt && cancellation.current !== "NONE" ? cancellation.tiers.find((t) => t.key === cancellation.current)?.when : null}
          actions={actions}
        />
      </div>

      <CartBar
        visible={selectedServices.length > 0 || step > 0}
        count={selectedServices.length}
        total={finalPayableAmount}
        caption={
          text(`${selectedServices.length} service${selectedServices.length === 1 ? "" : "s"}`, `${selectedServices.length} సర్వీసులు`) +
          (durationLabel ? `, ${durationLabel}` : "") +
          cartTime
        }
        blocker={notice}
        chips={cartChips}
        actions={actions}
      />

      <ServiceDetailsSheet
        open={Boolean(detailsServiceId)}
        state={detailService ? "ready" : servicesLoading || (!services.length && !error) ? "loading" : "missing"}
        service={detailService}
        selected={detailService ? bookingForm.serviceIds.includes(detailService.id) : false}
        priced={detailService ? (offers?.pricedServices ?? []).find((item) => item.serviceId === detailService.id) : null}
        fallbackIcon={detailService ? iconForCategory(detailService.category ?? "") : undefined}
        variant={detailService ? bookingForm.variantSelections?.[detailService.id] : undefined}
        membershipSegment={appUser?.membershipSegment}
        audience={detailsAudience}
        layoutId={detailService && step === 0 ? `service-card-${detailService.id}` : undefined}
        onToggle={toggleService}
        onSelectVariant={selectVariant}
        onClose={closeServiceDetails}
      />
    </UserLayout>
  );
}
