"use client";

import { AnimatedStepper, ButtonLoadingMorph, SlideToConfirm } from "@/components/kit";
import { SuccessBurst } from "@/components/motion";
import { spring } from "@/components/motion/presets";
import { salonDateIso } from "@/lib/salon-date";
import { notify } from "@/lib/notify";
import { formatCurrency } from "@/receptionist/lib/booking-utils";
import { ConfirmStep, CustomerStep, ServicesStep, TimeStep } from "@/receptionist/components/walk-in-steps";
import { RECEPTION_HOME } from "@/receptionist/portal/nav-config";
import {
  applyReceptionComboOffer,
  clearReceptionCustomerLookup,
  clearReceptionComboOffer,
  createReceptionBookingAsync,
  fetchReceptionOffers,
  fetchReceptionQueue,
  fetchReceptionSlots,
  lookupReceptionCustomerAsync,
  resetReceptionBookingForm,
  setReceptionBookingFormField,
} from "@/store/reception-bookings-slice";
import { ArrowLeft, ArrowRight, CalendarDots as CalendarClock, ClipboardText as ClipboardCheck, ListChecks, Plus, Scissors, Sparkle as Sparkles, UserCircle as UserRound } from "@phosphor-icons/react";
import { iconForService } from "@/lib/service-icons";
import { salonTimeLabel } from "@/lib/salon-date";
import { UserNumber } from "@/components/kit-extra/user-number";
import { cn } from "@/lib/utils";
import { isValidE164Phone, toE164Phone } from "@/auth/lib/phone";

/** Same email rule the server applies to a walk-in. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

const STEPS = [
  { id: "customer", label: "Customer", icon: UserRound, title: "Who's visiting?", note: "Start with their phone number" },
  { id: "services", label: "Services", icon: Sparkles, title: "What are they having?", note: "Tap a service to add it" },
  { id: "time", label: "Time", icon: CalendarClock, title: "When?", note: "Today or tomorrow, then a stylist" },
  { id: "confirm", label: "Confirm", icon: ClipboardCheck, title: "Check and book", note: "Collect payment, then slide to book" },
];
/** Why Next is disabled, said plainly in the action bar. */
const BLOCKERS = [null, "Add at least one service", "Pick a time and a stylist", null];

/**
 * Walk-in booking as a 4-step flow: customer (instant lookup by phone/email) → services and offers →
 * date strip + time slots + stylist → summary with slide-to-book. The Redux form, lookups, slot
 * fetches and create call are unchanged from the old single-page form.
 */
export function WalkInWizard() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [lockMatchedCustomer, setLockMatchedCustomer] = useState(false);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [created, setCreated] = useState(null);
  const topRef = useRef(null);
  const {
    stylists,
    services,
    servicesLoading,
    servicesError,
    slots,
    slotsInfo,
    bookingForm,
    priceSummary,
    customerLookup,
    customerLookupLoading,
    offers,
    offersLoading,
  } = useSelector((state) => state.receptionBookings);

  const membershipSegment = bookingForm.membershipSegment ?? "FREE";
  const membershipPlanName = offers?.membershipPlanName;
  // Salon-local dates: the UTC date is still "yesterday" in India until 05:30.
  const todayIso = salonDateIso(0);
  const tomorrowIso = salonDateIso(1);
  const effectiveBookingDate = bookingForm.bookingDate || todayIso;
  const setField = (field, value) => dispatch(setReceptionBookingFormField({ field, value }));

  useEffect(() => {
    void dispatch(fetchReceptionOffers(membershipSegment));
  }, [dispatch, membershipSegment]);

  useEffect(() => {
    if (!bookingForm.bookingDate) dispatch(setReceptionBookingFormField({ field: "bookingDate", value: todayIso }));
  }, [bookingForm.bookingDate, dispatch, todayIso]);

  useEffect(() => {
    if (!bookingForm.serviceIds?.length || !bookingForm.customerGender) return undefined;
    let alive = true;
    setSlotsLoading(true);
    void dispatch(
      fetchReceptionSlots({
        serviceIds: bookingForm.serviceIds,
        date: effectiveBookingDate,
        customerGender: bookingForm.customerGender,
        variantSelections: bookingForm.variantSelections,
      })
    ).finally(() => alive && setSlotsLoading(false));
    return () => {
      alive = false;
    };
  }, [bookingForm.customerGender, bookingForm.serviceIds, bookingForm.variantSelections, dispatch, effectiveBookingDate]);

  const selectedSlot = useMemo(() => slots.find((slot) => slot.startsAt === bookingForm.startsAt) ?? null, [slots, bookingForm.startsAt]);

  useEffect(() => {
    if (!selectedSlot?.stylists?.length) return;
    if (!selectedSlot.stylists.some((item) => item.id === bookingForm.stylistId)) {
      dispatch(setReceptionBookingFormField({ field: "stylistId", value: selectedSlot.stylists[0].id }));
    }
  }, [bookingForm.stylistId, dispatch, selectedSlot]);

  // Instant customer lookup (debounced) as phone/email are typed.
  // Accounts store phones as +91XXXXXXXXXX, and the lookup is an exact match, so a 10-digit number
  // typed at the desk is normalised first (it used to find nobody and create a duplicate account).
  // Only complete values are looked up.
  const phoneE164 = toE164Phone(bookingForm.customerPhone);
  const phoneOk = isValidE164Phone(phoneE164);
  const emailValue = bookingForm.customerEmail?.trim() ?? "";
  const emailOk = EMAIL_RE.test(emailValue);
  useEffect(() => {
    const email = emailOk ? emailValue : "";
    const phone = phoneOk ? phoneE164 : "";
    if (!email && !phone) {
      dispatch(clearReceptionCustomerLookup());
      return undefined;
    }
    const timer = window.setTimeout(() => {
      void dispatch(lookupReceptionCustomerAsync({ email, phone }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [emailOk, emailValue, phoneOk, phoneE164, dispatch]);

  useEffect(() => {
    if (customerLookup.status !== "EXISTING_CUSTOMER" || !customerLookup.customer) setLockMatchedCustomer(false);
  }, [customerLookup.customer, customerLookup.status]);

  useEffect(() => {
    if (!lockMatchedCustomer || customerLookup.status !== "EXISTING_CUSTOMER" || !customerLookup.customer) return;
    dispatch(setReceptionBookingFormField({ field: "customerName", value: customerLookup.customer.name ?? "" }));
    dispatch(setReceptionBookingFormField({ field: "customerEmail", value: customerLookup.customer.email ?? "" }));
    dispatch(setReceptionBookingFormField({ field: "customerPhone", value: customerLookup.customer.phone ?? "" }));
    // UNSPECIFIED means the account has never been asked — leave the field blank
    // so reception has to answer it rather than confirming a placeholder.
    const storedGender = customerLookup.customer.gender;
    if (storedGender && storedGender !== "UNSPECIFIED") {
      dispatch(setReceptionBookingFormField({ field: "customerGender", value: storedGender }));
    }
  }, [customerLookup.customer, customerLookup.status, dispatch, lockMatchedCustomer]);

  function toggleService(serviceId, checked) {
    const current = bookingForm.serviceIds ?? [];
    const next = checked ? Array.from(new Set([...current, serviceId])) : current.filter((id) => id !== serviceId);
    setField("serviceIds", next);
  }

  const conflict = customerLookup.status === "CONFLICT_NON_CUSTOMER_ACCOUNT";
  const nameOk = (bookingForm.customerName?.trim().length ?? 0) >= 2;
  // The server needs all of these for a walk-in (it creates or reuses the customer's account).
  const customerBlocker = conflict
    ? "Use the customer's own phone or email"
    : !phoneOk
      ? "Enter their 10-digit phone number"
      : !nameOk
        ? "Add their name"
        : !emailOk
          ? "Add a valid email"
          : !bookingForm.customerGender
            ? "Pick their gender"
            : customerLookupLoading
              ? "Checking the customer…"
              : null;
  const stepValid = [
    !customerBlocker,
    services.length > 0 && Boolean(bookingForm.serviceIds?.length),
    Boolean(selectedSlot) && Boolean(bookingForm.stylistId),
    true,
  ];
  const stylistOptions = selectedSlot?.stylists?.length ? selectedSlot.stylists : stylists;
  const stylistName = stylistOptions.find((s) => s.id === bookingForm.stylistId)?.name;

  const goTo = (i) => {
    setDirection(i > step ? 1 : -1);
    setStep(i);
    topRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  async function createBooking() {
    if (conflict) {
      notify.error("Phone/email belongs to a staff/admin account. Use customer details.");
      throw new Error("conflict");
    }
    if (!bookingForm.customerGender) {
      notify.error("Select the customer's gender");
      throw new Error("gender");
    }
    const payload = {
      customerName: bookingForm.customerName,
      customerEmail: bookingForm.customerEmail,
      customerPhone: phoneE164,
      customerGender: bookingForm.customerGender,
      serviceIds: bookingForm.serviceIds,
      variantSelections: bookingForm.variantSelections,
      stylistId: bookingForm.stylistId,
      startsAt: bookingForm.startsAt,
      paymentMode: bookingForm.paymentMode,
      comboId: bookingForm.comboId || undefined,
      membershipSegment: bookingForm.membershipSegment ?? "FREE",
    };
    const result = await dispatch(createReceptionBookingAsync(payload));
    if (createReceptionBookingAsync.rejected.match(result)) {
      notify.error(result.payload ?? "Could not create booking");
      throw new Error("create failed");
    }
    const summary = { name: bookingForm.customerName || "Walk-in", amount: priceSummary.payableAmount ?? 0, stylistName };
    notify.success("Walk-in booked", { description: `${summary.name}, ${formatCurrency(summary.amount)}` });
    dispatch(resetReceptionBookingForm());
    dispatch(setReceptionBookingFormField({ field: "bookingDate", value: todayIso }));
    void dispatch(fetchReceptionOffers("FREE"));
    void dispatch(fetchReceptionQueue());
    setTimeout(() => setCreated(summary), 450);
  }

  function startOver() {
    setCreated(null);
    setLockMatchedCustomer(false);
    setDirection(-1);
    setStep(0);
  }

  if (created) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={spring.soft} className="surface-lacquer mx-auto flex max-w-md flex-col items-center gap-3 rounded-card px-6 py-10 text-center">
        <SuccessBurst size={96} tone="hsl(0 0% 100%)" label="Booking created" />
        <h2 className="font-display text-title">Walk-in booked</h2>
        <p className="text-white/80">
          {created.name}
          {created.stylistName ? `, with ${created.stylistName}` : ""}
        </p>
        <p className="text-display-lg font-semibold tabular-nums">{formatCurrency(created.amount)}</p>
        <div className="mt-3 grid w-full grid-cols-2 gap-2">
          <button type="button" onClick={() => navigate(RECEPTION_HOME)} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white/12 text-sm font-semibold ring-1 ring-inset ring-white/25 hover:bg-white/20">
            <ListChecks className="size-5" aria-hidden /> See queue
          </button>
          <button type="button" onClick={startOver} className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[hsl(var(--lacquer-base))]">
            <Plus className="size-5" weight="bold" aria-hidden /> Next walk-in
          </button>
        </div>
      </motion.div>
    );
  }

  const stepProps = [
    <CustomerStep
      key="customer"
      form={bookingForm}
      setField={setField}
      lookup={customerLookup}
      lookupLoading={customerLookupLoading}
      locked={lockMatchedCustomer}
      onToggleLock={() => setLockMatchedCustomer((v) => !v)}
      planName={membershipPlanName}
      emailError={emailValue && !emailOk ? "Check the email" : undefined}
    />,
    <ServicesStep
      key="services"
      services={services}
      servicesLoading={servicesLoading}
      servicesError={servicesError}
      offers={offers}
      offersLoading={offersLoading}
      form={bookingForm}
      membershipSegment={membershipSegment}
      planName={membershipPlanName}
      onToggleService={toggleService}
      onSelectVariant={(serviceId, variant) => setField("variantSelections", { ...(bookingForm.variantSelections ?? {}), [serviceId]: variant })}
      onApplyCombo={(combo) => dispatch(applyReceptionComboOffer(combo))}
      onClearCombo={() => dispatch(clearReceptionComboOffer())}
    />,
    <TimeStep
      key="time"
      form={bookingForm}
      todayIso={todayIso}
      tomorrowIso={tomorrowIso}
      slots={slots}
      slotsInfo={slotsInfo}
      slotsLoading={slotsLoading}
      stylistOptions={stylistOptions}
      onDate={(iso) => setField("bookingDate", iso)}
      onSlot={(startsAt) => setField("startsAt", startsAt)}
      onStylist={(id) => setField("stylistId", id)}
    />,
    <ConfirmStep key="confirm" form={bookingForm} services={services} stylistName={stylistName} priceSummary={priceSummary} onPaymentMode={(v) => setField("paymentMode", v)} />,
  ];

  const offset = reduce ? 0 : 28;
  const isLast = step === STEPS.length - 1;
  const allValid = stepValid.slice(0, 3).every(Boolean);
  const blocker = stepValid[step] ? null : step === 0 ? customerBlocker : BLOCKERS[step];
  const chosenServices = services.filter((svc) => (bookingForm.serviceIds ?? []).includes(svc.id));
  const payable = priceSummary.payableAmount ?? 0;
  const caption = [
    chosenServices.length ? `${chosenServices.length} service${chosenServices.length === 1 ? "" : "s"}` : null,
    bookingForm.startsAt ? salonTimeLabel(bookingForm.startsAt) : null,
  ]
    .filter(Boolean)
    .join(", ");

  const backButton =
    step > 0 ? (
      <button type="button" onClick={() => goTo(step - 1)} aria-label="Back" className="surface-card grid size-12 shrink-0 place-items-center rounded-full">
        <ArrowLeft className="size-5" aria-hidden />
      </button>
    ) : null;
  const primary = isLast ? (
    <SlideToConfirm tone="gold" label={`Slide to book, ${formatCurrency(payable)}`} confirmedLabel="Booked" disabled={!allValid} onConfirm={createBooking} resetAfter={null} />
  ) : (
    <ButtonLoadingMorph fullWidth size="lg" disabled={!stepValid[step]} onClick={() => goTo(step + 1)}>
      {`Next: ${STEPS[step + 1].label}`} <ArrowRight className="size-5" aria-hidden />
    </ButtonLoadingMorph>
  );

  return (
    <div ref={topRef} className="scroll-mt-[calc(var(--topbar-h)+1rem)]">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <AnimatedStepper steps={STEPS} current={step} onStepClick={(i) => (i < step || stepValid.slice(0, i).every(Boolean)) && goTo(i)} />

          <div className="surface-card relative min-h-[18rem] overflow-hidden rounded-card p-4 sm:p-6">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div key={STEPS[step].id} custom={direction} initial={{ opacity: 0, x: direction * offset }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -direction * offset }} transition={spring.soft}>
                <header className="mb-5">
                  <h2 className="section-title text-[1.5rem]!">{STEPS[step].title}</h2>
                  <p className="mt-0.5 text-caption text-ink-neutral">{STEPS[step].note}</p>
                </header>
                {stepProps[step]}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Desktop: the visit so far, with the step action, always in view */}
        <aside className="hidden lg:block" aria-label="Walk-in summary">
          <div className="surface-card sticky top-[calc(var(--topbar-h)+1.5rem)] space-y-4 rounded-card p-5">
            <h2 className="section-title">This visit</h2>
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2.5">
                <UserRound className="size-4 shrink-0 text-portal" aria-hidden />
                <span className={cn("min-w-0 truncate", !bookingForm.customerName && "text-ink-neutral")}>{bookingForm.customerName || "Customer not added yet"}</span>
              </p>
              {chosenServices.length ? (
                <ul className="space-y-1.5">
                  {chosenServices.map((svc) => {
                    const Icon = iconForService(svc);
                    return (
                      <li key={svc.id} className="flex items-center gap-2.5">
                        <Icon className="size-4 shrink-0 text-portal" aria-hidden />
                        <span className="min-w-0 truncate font-medium">{svc.name}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="flex items-center gap-2.5 text-ink-neutral">
                  <Scissors className="size-4 shrink-0 text-portal" aria-hidden /> No services yet
                </p>
              )}
              <p className="flex items-center gap-2.5">
                <CalendarClock className="size-4 shrink-0 text-portal" aria-hidden />
                <span className={cn("tabular-nums", !bookingForm.startsAt && "text-ink-neutral")}>
                  {bookingForm.startsAt ? `${salonTimeLabel(bookingForm.startsAt)}${stylistName ? `, ${stylistName}` : ""}` : "No time yet"}
                </span>
              </p>
            </div>
            <div className="flex items-end justify-between border-t border-dashed border-border pt-3">
              <span className="text-sm font-semibold">To collect</span>
              <UserNumber value={payable} money className="text-title font-semibold text-portal" />
            </div>
            {blocker ? <p className="rounded-full bg-warning/12 px-3.5 py-2 text-caption font-semibold text-ink-warning">{blocker}</p> : null}
            <div className="flex items-center gap-2">
              {backButton}
              <div className="min-w-0 flex-1">{primary}</div>
            </div>
          </div>
        </aside>
      </div>

      {/* Phones and tablets: total and the step action pinned above the tab bar */}
      <div className="sticky bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+0.5rem)] z-sticky mt-5 lg:hidden">
        <div className="space-y-2 rounded-sheet bg-card/95 p-3 shadow-[0_0_0_1px_hsl(var(--hairline)),var(--shadow-float)] backdrop-blur-xl pointer-coarse:bg-card pointer-coarse:backdrop-blur-none">
          <div className="flex items-center justify-between gap-3 px-1">
            <p className={cn("min-w-0 truncate text-caption", blocker ? "font-semibold text-ink-warning" : "text-ink-neutral")}>{blocker ?? (caption || "Walk-in")}</p>
            <UserNumber value={payable} money className="shrink-0 text-lg font-semibold" />
          </div>
          <div className="flex items-center gap-2">
            {backButton}
            <div className="min-w-0 flex-1">{primary}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
