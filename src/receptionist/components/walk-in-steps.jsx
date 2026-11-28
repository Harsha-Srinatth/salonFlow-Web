"use client";

import { Avatar, BrandDots, DateStrip, EmptyState, FloatingLabelInput, SlotDayHint, TimeSlotPicker, staleSlotReason } from "@/components/kit";
import { spring } from "@/components/motion/presets";
import { CustomerServicePicker } from "@/components/services/customer-service-picker";
import { formatPhone } from "@/lib/format";
import { membershipSegmentLabel } from "@/lib/offers/offer-pricing";
import { formatIsoDate, salonDateOf, salonTimeLabel } from "@/lib/salon-date";
import { iconForService } from "@/lib/service-icons";
import { cn } from "@/lib/utils";
import { ReceptionOffersPanel } from "@/receptionist/components/reception-offers-panel";
import { PaymentModePicker } from "@/receptionist/components/payment-sheet";
import { formatCurrency, maskEmail, maskPhone } from "@/receptionist/lib/booking-utils";
import { CalendarDots, Check, ClockCounterClockwise, Crown, Prohibit, EnvelopeSimple, GenderFemale, GenderMale, GenderNonbinary, PencilSimple, Phone, ShieldWarning, Sparkle, User, UserCheck } from "@phosphor-icons/react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useId } from "react";

const GENDERS = [
  { value: "FEMALE", label: "Female", icon: GenderFemale },
  { value: "MALE", label: "Male", icon: GenderMale },
  { value: "OTHER", label: "Other", icon: GenderNonbinary },
];
/** Walk-in gender -> the service menu's audience filter. */
export const AUDIENCE_FOR_GENDER = { FEMALE: "WOMEN", MALE: "MEN" };

function FieldLabel({ children, hint, id }) {
  return (
    <p id={id} className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
      {children}
      {hint ? <span className="text-caption font-normal text-ink-neutral">{hint}</span> : null}
    </p>
  );
}

/** "8 visits, last 13 Nov, usually Haircut with Asha" plus a no-show warning, from the lookup. */
function VisitHistory({ history }) {
  if (!history || (!history.visits && !history.noShows && !history.nextVisit)) return null;
  const last = history.lastVisit ? formatIsoDate(salonDateOf(history.lastVisit), { day: "numeric", month: "short" }) : "";
  const usual = [history.favouriteService, history.favouriteStylist ? `with ${history.favouriteStylist}` : ""].filter(Boolean).join(" ");
  return (
    <div className="w-full space-y-1.5 border-t border-border/50 pt-2.5 text-caption">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-neutral">
        <span className="inline-flex items-center gap-1 font-semibold text-foreground">
          <ClockCounterClockwise className="size-3.5" aria-hidden />
          {history.visits === 1 ? "1 visit" : `${history.visits} visits`}
        </span>
        {last ? <span>Last {last}</span> : null}
        {usual ? <span className="min-w-0 truncate">Usually {usual}</span> : null}
      </p>
      {history.noShows ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-1 font-semibold text-ink-destructive">
          <Prohibit className="size-3.5" aria-hidden />
          {history.noShows === 1 ? "Missed 1 booking before" : `Missed ${history.noShows} bookings before`}
        </p>
      ) : null}
      {history.nextVisit ? (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-portal/10 px-2.5 py-1 font-semibold text-ink-primary">
          <CalendarDots className="size-3.5" aria-hidden />
          Already booked: {history.nextVisit.service}, {formatIsoDate(salonDateOf(history.nextVisit.at), { day: "numeric", month: "short" })} {salonTimeLabel(history.nextVisit.at)}
        </p>
      ) : null}
    </div>
  );
}

function MemberBadge({ segment, planName }) {
  const value = `${segment ?? "FREE"}`.toUpperCase();
  const member = value !== "FREE";
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-semibold", member ? "bg-gold/16 text-ink-warning" : "bg-muted text-ink-neutral")}>
      <Crown className="size-3" weight={member ? "fill" : "duotone"} aria-hidden />
      {planName ?? membershipSegmentLabel(value)}
    </span>
  );
}

/** Step 1. Phone first: a match shows right under it; using it fills and locks the details. */
export function CustomerStep({ form, setField, lookup, lookupLoading, locked, onToggleLock, planName, emailError }) {
  const genderId = useId();
  const hasContact = Boolean(form.customerEmail || form.customerPhone);
  const existing = lookup.status === "EXISTING_CUSTOMER" && lookup.customer;
  const conflict = lookup.status === "CONFLICT_NON_CUSTOMER_ACCOUNT";

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <FloatingLabelInput
          label="Phone number"
          icon={Phone}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={form.customerPhone}
          disabled={locked}
          onChange={(e) => setField("customerPhone", e.target.value)}
          error={conflict ? "This number belongs to a staff account" : undefined}
          success={Boolean(existing) && `${form.customerPhone ?? ""}`.replace(/\D/g, "").length >= 10}
          hint={!hasContact ? "10 digits. We'll check if they've visited before" : undefined}
        />

        <div aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {lookupLoading ? (
              <motion.p key="look" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 px-1 text-caption font-semibold text-ink-neutral">
                <BrandDots size={5} /> Looking up this customer…
              </motion.p>
            ) : conflict ? (
              <motion.p key="conflict" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 rounded-2xl bg-destructive/10 p-3 text-sm font-semibold text-ink-destructive">
                <ShieldWarning className="size-5 shrink-0" aria-hidden /> Belongs to a staff or admin account. Use the customer's own details.
              </motion.p>
            ) : existing ? (
              <motion.div
                key="match"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={spring.soft}
                className={cn("flex flex-wrap items-center gap-3 rounded-[20px] p-3", locked ? "bg-success/10 shadow-[inset_0_0_0_1px_hsl(var(--success)/0.35)]" : "surface-card")}
              >
                <Avatar name={lookup.customer.name} size="md" status="online" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{lookup.customer.name ?? "Customer"}</p>
                    <MemberBadge segment={lookup.customer.membershipSegment} planName={planName} />
                  </div>
                  <p className="truncate text-caption text-ink-neutral tabular-nums">
                    {[maskPhone(lookup.customer.phone), maskEmail(lookup.customer.email)].filter((v) => v && v !== "—").join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleLock}
                  aria-pressed={locked}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors max-sm:w-full",
                    locked ? "text-ink-neutral hover:bg-muted" : "bg-portal text-portal-foreground shadow-soft"
                  )}
                >
                  {locked ? <PencilSimple className="size-4" aria-hidden /> : <UserCheck className="size-4" aria-hidden />}
                  {locked ? "Edit details" : "Use saved details"}
                </button>
                <VisitHistory history={lookup.history} />
              </motion.div>
            ) : hasContact && lookup.status === "NEW_CUSTOMER" && !lookup.history ? (
              <motion.p key="new" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-2 px-1 text-caption font-semibold text-ink-neutral">
                <Sparkle className="size-4 text-portal" aria-hidden /> New customer, no earlier visits found
              </motion.p>
            ) : null}
            {hasContact && lookup.status === "NEW_CUSTOMER" && lookup.history ? (
              <motion.div key="walkin-history" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-[20px] surface-card p-3">
                <p className="text-sm font-semibold">Visited before without an account</p>
                <VisitHistory history={lookup.history} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <FloatingLabelInput label="Name" icon={User} maxLength={120} autoComplete="off" value={form.customerName} disabled={locked} onChange={(e) => setField("customerName", e.target.value)} />
        <FloatingLabelInput label="Email" icon={EnvelopeSimple} type="email" autoComplete="off" value={form.customerEmail} disabled={locked} error={emailError} hint="For their booking confirmation" onChange={(e) => setField("customerEmail", e.target.value)} />
      </div>

      <div>
        <FieldLabel id={genderId} hint="Shows the right services and stylists">
          Gender
        </FieldLabel>
        <LayoutGroup id={genderId}>
          <div role="radiogroup" aria-labelledby={genderId} className="surface-well grid grid-cols-3 gap-1 rounded-full p-1">
            {GENDERS.map((g) => {
              const active = form.customerGender === g.value;
              const Icon = g.icon;
              return (
                <button
                  key={g.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setField("customerGender", g.value)}
                  className={cn("relative inline-flex h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold", active ? "text-foreground" : "text-ink-neutral")}
                >
                  {active ? <motion.span layoutId={`${genderId}-pill`} transition={spring.snappy} className="absolute inset-0 rounded-full bg-card shadow-[0_0_0_1px_hsl(var(--portal-accent)/0.35),var(--shadow-soft)]" /> : null}
                  <Icon className={cn("relative size-4", active && "text-portal")} weight={active ? "bold" : "regular"} aria-hidden />
                  <span className="relative">{g.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>
    </div>
  );
}

/** Step 2. Offers (only when there are any) above the same service menu customers see. */
export function ServicesStep({ services, servicesLoading, servicesError, offers, offersLoading, form, membershipSegment, planName, onToggleService, onSelectVariant, onApplyCombo, onClearCombo }) {
  return (
    <div className="space-y-6">
      <ReceptionOffersPanel
        offers={offers}
        membershipSegment={membershipSegment}
        membershipPlanName={planName}
        selectedComboId={form.comboId}
        loading={offersLoading}
        onApplyCombo={onApplyCombo}
        onClearCombo={onClearCombo}
      />
      {servicesError ? <p className="rounded-2xl bg-destructive/10 p-3 text-sm font-semibold text-ink-destructive">{servicesError}</p> : null}
      <CustomerServicePicker
        key={form.customerGender ?? "any"}
        services={services}
        loading={servicesLoading}
        selectedIds={form.serviceIds ?? []}
        pricedServices={offers?.pricedServices}
        variantSelections={form.variantSelections}
        membershipSegment={membershipSegment}
        includeShared
        defaultAudience={AUDIENCE_FOR_GENDER[form.customerGender] ?? "ALL"}
        onToggle={onToggleService}
        onSelectVariant={onSelectVariant}
      />
    </div>
  );
}

/** Step 3. Day, time, then who is free at that time. */
export function TimeStep({ form, todayIso, tomorrowIso, slots, slotsInfo, slotsLoading, stylistOptions, onDate, onSlot, onStylist }) {
  const stylistId = useId();
  return (
    <div className="space-y-6">
      <DateStrip value={form.bookingDate || todayIso} onChange={onDate} days={2} minDate={todayIso} maxDate={tomorrowIso} expandable={false} label="Day" />
      <div>
        <FieldLabel>Time</FieldLabel>
        {slots.length ? <SlotDayHint info={slotsInfo} className="mb-4" /> : null}
        <TimeSlotPicker
          slots={slots}
          value={form.startsAt}
          onChange={(startsAt) => onSlot(startsAt)}
          loading={slotsLoading}
          empty={<EmptyState compact illustration="calendar" title="No free times" description={slotsInfo?.message ?? "Try the other day, or fewer services."} />}
        />
      </div>
      {form.startsAt && !slotsLoading && !slots.some((slot) => slot.startsAt === form.startsAt) ? (
        <p role="alert" className="rounded-2xl bg-warning/10 px-4 py-3 text-caption font-semibold text-ink-warning">
          {staleSlotReason(form.startsAt, slotsInfo)}
        </p>
      ) : form.startsAt ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring.soft}>
          <FieldLabel id={stylistId} hint={`${stylistOptions.length} free at ${salonTimeLabel(form.startsAt)}`}>
            Stylist
          </FieldLabel>
          <div role="radiogroup" aria-labelledby={stylistId} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {stylistOptions.map((s) => {
              const active = form.stylistId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onStylist(s.id)}
                  className={cn(
                    "relative flex min-h-14 items-center gap-2.5 rounded-2xl p-2.5 text-left transition-shadow",
                    active ? "bg-portal/[0.08] shadow-[0_0_0_2px_hsl(var(--portal-accent))]" : "surface-card surface-card-hover"
                  )}
                >
                  <Avatar name={s.name} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
                  {active ? (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.bouncy} className="grid size-6 place-items-center rounded-full bg-portal text-portal-foreground">
                      <Check className="size-3.5" weight="bold" aria-hidden />
                    </motion.span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </motion.div>
      ) : null}
    </div>
  );
}

/** Step 4. Everything on one card, then how they pay. */
export function ConfirmStep({ form, services, stylistName, priceSummary, onPaymentMode }) {
  const chosen = services.filter((s) => (form.serviceIds ?? []).includes(s.id));
  const rows = [
    { icon: User, label: form.customerName || "Walk-in customer", sub: [formatPhone(form.customerPhone), form.customerEmail].filter(Boolean).join(", ") },
    {
      icon: CalendarDots,
      label: form.startsAt ? `${formatIsoDate(form.bookingDate, { weekday: "short", day: "numeric", month: "short" })}, ${salonTimeLabel(form.startsAt)}` : "No time picked",
      sub: stylistName ? `with ${stylistName}` : null,
    },
  ];
  return (
    <div className="space-y-5">
      <div className="surface-well divide-y divide-border/70 rounded-[22px]">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-3 p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-card text-portal shadow-soft">
              <row.icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{row.label}</span>
              {row.sub ? <span className="block truncate text-caption text-ink-neutral tabular-nums">{row.sub}</span> : null}
            </span>
          </div>
        ))}
        <ul className="space-y-2 p-3.5" aria-label="Services">
          {chosen.map((s) => {
            const Icon = iconForService(s);
            const variant = form.variantSelections?.[s.id];
            return (
              <li key={s.id} className="flex items-center gap-2.5 text-sm">
                <Icon className="size-4 shrink-0 text-portal" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {s.name}
                  {variant ? <span className="font-normal text-ink-neutral">, {variant}</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <FieldLabel>Payment</FieldLabel>
        <PaymentModePicker value={form.paymentMode || "OFFLINE_CASH"} onChange={onPaymentMode} />
      </div>

      <dl className="space-y-1.5 rounded-[22px] p-1">
        <div className="flex justify-between text-sm">
          <dt className="text-ink-neutral">Services</dt>
          <dd className="tabular-nums">{formatCurrency(priceSummary.totalAmount ?? 0)}</dd>
        </div>
        {Number(priceSummary.discountAmount ?? 0) > 0 ? (
          <div className="flex justify-between text-sm">
            <dt className="text-ink-neutral">Discount</dt>
            <dd className="font-semibold text-ink-success tabular-nums">−{formatCurrency(priceSummary.discountAmount)}</dd>
          </div>
        ) : null}
        <div className="flex items-end justify-between border-t border-dashed border-border pt-2.5">
          <dt className="font-semibold">To collect</dt>
          <dd className="text-title font-semibold tabular-nums">{formatCurrency(priceSummary.payableAmount ?? 0)}</dd>
        </div>
        {priceSummary.offerLabel ? <p className="text-caption font-semibold text-ink-primary">{priceSummary.offerLabel}</p> : null}
      </dl>
    </div>
  );
}
