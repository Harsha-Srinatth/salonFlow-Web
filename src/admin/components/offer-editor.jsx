"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowsClockwise, Check, Crown, Gift, CurrencyInr as IndianRupee, Percent, MagnifyingGlass as Search, Star, Tag, User, UserCircle as UserRound, UsersThree as Users, Warning, X } from "@phosphor-icons/react";
import { Baby } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AnimatedTabBar, ButtonLoadingMorph, FloatingLabelInput, TONE_CLASSES, useAsyncAction } from "@/components/kit";
import { haptic, interaction, spring } from "@/components/motion";
import { formatMoney } from "@/lib/format";
import { formatIsoDate } from "@/lib/salon-date";
import { DateRangePicker, FUTURE_PRESETS, ymd } from "@/admin/components/date-range-picker";
import { SlideOver } from "@/admin/components/slide-over";
import { Switch } from "@/admin/components/switch";
import { ToggleChip } from "@/admin/components/toggle-chip";
import { cn } from "@/lib/utils";

export const TYPE_META = {
  GLOBAL: { label: "Sitewide", short: "All services", hint: "A percentage off every service", icon: Percent, tone: TONE_CLASSES.primary },
  SERVICE: { label: "Service", short: "One service", hint: "A percentage off one service", icon: Tag, tone: TONE_CLASSES.success },
  MEMBERSHIP: { label: "Member", short: "Plan members", hint: "A member-only price on one service", icon: Crown, tone: TONE_CLASSES.plum },
  COMBO: { label: "Combo", short: "Bundle price", hint: "Several services for one price", icon: Gift, tone: TONE_CLASSES.info },
};
export const SEGMENT_META = {
  FREE: { label: "Free", icon: Users },
  BASIC: { label: "Basic", icon: Star },
  PREMIUM: { label: "Premium", icon: Crown },
};
const SEGMENT_OPTIONS = Object.entries(SEGMENT_META).map(([value, m]) => ({ value, label: m.label, icon: m.icon }));
const CATEGORY_OPTIONS = [
  { value: "MEN", label: "Men", icon: User },
  { value: "WOMEN", label: "Women", icon: UserRound },
  { value: "CHILDREN", label: "Kids", icon: Baby },
];
const QUICK_PERCENT = [5, 10, 15, 20, 25, 30, 50];
const inr = (n) => formatMoney(n);

/* ---- form <-> API mapping ---- */
const localYmd = (iso) => (iso ? ymd(new Date(iso)) : "");

export function emptyForm(type) {
  return { type, id: null, serviceId: "", membershipSegment: "PREMIUM", discountPercent: "10", name: "", description: "", category: "MEN", offerPrice: "", serviceIds: [], visibleSegments: ["FREE", "BASIC", "PREMIUM"], range: { from: "", to: "" }, isEnabled: true };
}

export function formFromOffer(type, item) {
  return {
    ...emptyForm(type),
    id: item.id,
    serviceId: item.serviceId ?? "",
    membershipSegment: item.membershipSegment ?? "PREMIUM",
    discountPercent: `${item.discountPercent ?? 0}`,
    name: item.name ?? "",
    description: item.description ?? "",
    category: item.category ?? "MEN",
    offerPrice: `${item.offerPrice ?? ""}`,
    serviceIds: Array.isArray(item.serviceIds) ? item.serviceIds : [],
    visibleSegments: Array.isArray(item.visibleSegments) && item.visibleSegments.length ? item.visibleSegments : ["FREE", "BASIC", "PREMIUM"],
    range: { from: localYmd(item.startAt), to: localYmd(item.endAt) },
    isEnabled: Boolean(item.isEnabled),
  };
}

/** Full payload the API wants (update replaces every field, so toggles must resend them all). */
export function payloadFromForm(form) {
  const startAt = form.range.from ? new Date(`${form.range.from}T00:00:00`).toISOString() : "";
  const endAt = form.range.to ? new Date(`${form.range.to}T23:59:00`).toISOString() : "";
  const base = { startAt, endAt, isEnabled: form.isEnabled };
  if (form.type === "GLOBAL") return { ...base, discountPercent: Number(form.discountPercent || 0) };
  if (form.type === "SERVICE") return { ...base, serviceId: form.serviceId, discountPercent: Number(form.discountPercent || 0) };
  if (form.type === "MEMBERSHIP") return { ...base, serviceId: form.serviceId, membershipSegment: form.membershipSegment, discountPercent: Number(form.discountPercent || 0) };
  return { ...base, name: form.name.trim(), description: form.description.trim(), category: form.category, offerPrice: Number(form.offerPrice || 0), serviceIds: form.serviceIds, visibleSegments: form.visibleSegments };
}

function SearchBox({ value, onChange, placeholder = "Search" }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-11 w-full rounded-full bg-muted/60 pr-10 pl-10 text-sm outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
      {value ? (
        <button type="button" aria-label="Clear" onClick={() => onChange("")} className="tap absolute top-1/2 right-3 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-muted">
          <X className="size-3.5" weight="bold" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function ServiceRadioList({ services, value, onChange, invalid }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => services.filter((s) => `${s.name} ${s.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())), [services, q]);
  return (
    <div className="space-y-2">
      <SearchBox value={q} onChange={setQ} placeholder="Find a service" />
      <ul className={cn("admin-scrollbar surface-well max-h-56 space-y-1 overflow-y-auto rounded-2xl p-1.5", invalid && "ring-2 ring-destructive/50")} role="radiogroup" aria-label="Service" aria-invalid={invalid || undefined} data-vaul-no-drag>
        {list.map((s) => {
          const on = s.id === value;
          return (
            <li key={s.id}>
              <button type="button" role="radio" aria-checked={on} onClick={() => onChange(s.id)} className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors", on ? "bg-portal text-portal-foreground" : "hover:bg-muted")}>
                <span className="flex min-w-0 items-center gap-2">
                  {on ? <Check className="size-4 shrink-0" weight="bold" /> : null}
                  <span className="truncate font-medium">{s.name}</span>
                </span>
                <span className={cn("shrink-0 text-caption tabular-nums", on ? "opacity-90" : "text-ink-neutral")}>{inr(s.basePrice)}</span>
              </button>
            </li>
          );
        })}
        {!list.length ? <li className="py-4 text-center text-caption text-ink-neutral">No match</li> : null}
      </ul>
    </div>
  );
}

function ServiceMultiList({ services, value, onChange, invalid }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => services.filter((s) => `${s.name} ${s.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())), [services, q]);
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="space-y-2">
      <SearchBox value={q} onChange={setQ} placeholder="Find services" />
      <div className={cn("admin-scrollbar surface-well flex max-h-52 flex-wrap gap-1.5 overflow-y-auto rounded-2xl p-2", invalid && "ring-2 ring-destructive/50")} data-vaul-no-drag>
        {list.map((s) => (
          <ToggleChip key={s.id} size="sm" title={s.name} selected={value.includes(s.id)} onClick={() => toggle(s.id)}>
            <span className="min-w-0 truncate">{s.name}</span>
          </ToggleChip>
        ))}
        {!list.length ? <p className="w-full py-3 text-center text-caption text-ink-neutral">No match</p> : null}
      </div>
    </div>
  );
}

function PercentField({ value, onChange, invalid }) {
  return (
    <div className="space-y-2">
      <div className={cn("flex items-baseline gap-1 rounded-2xl px-4 py-3 ring-1 ring-inset focus-within:ring-2", invalid ? "bg-destructive/6 ring-destructive/40 focus-within:ring-destructive" : "bg-portal/8 ring-portal/20 focus-within:ring-portal")}>
        <input aria-label="Discount percent" aria-invalid={invalid || undefined} type="number" inputMode="decimal" min="0" max="100" step="0.5" value={value} onChange={(e) => onChange(e.target.value)} className="w-28 bg-transparent text-5xl font-semibold tracking-tight tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <span className="text-2xl font-semibold text-ink-neutral">% off</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PERCENT.map((p) => (
          <motion.button key={p} type="button" whileTap={interaction.press} onClick={() => { haptic("tap"); onChange(`${p}`); }} className={cn("tap h-11 min-w-11 rounded-full px-3.5 text-caption font-semibold tabular-nums ring-1 ring-inset transition-colors", Number(value) === p ? "bg-portal text-portal-foreground ring-portal" : "bg-card ring-border hover:bg-muted")}>
            {p}%
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/**
 * Field-by-field problems, in plain words. Keys match the editor sections so each message sits
 * under the control it is about. Empty object = ready to save.
 */
export function offerErrors(form, servicesById) {
  const out = {};
  if (!form) return out;
  if (form.type !== "COMBO") {
    const raw = `${form.discountPercent ?? ""}`.trim();
    const p = Number(raw);
    if (!raw) out.discount = "Enter a discount";
    else if (!(p > 0)) out.discount = "The discount must be more than 0%";
    else if (p > 100) out.discount = "The discount can't be more than 100%";
  }
  if ((form.type === "SERVICE" || form.type === "MEMBERSHIP") && !form.serviceId) out.service = "Choose the service this offer is for";
  if (form.type === "COMBO") {
    // Blocking rules are the server's own: at least one service and a price above ₹0.
    if (!form.serviceIds.length) out.services = "Pick the services in this combo";
    const price = Number(form.offerPrice);
    if (!`${form.offerPrice ?? ""}`.trim()) out.price = "Set the combo price";
    else if (!(price > 0)) out.price = "The combo price must be more than ₹0";
    if (!form.name.trim()) out.name = "Give the combo a name customers will see";
    if (!form.visibleSegments.length) out.segments = "Choose at least one group who can see it";
  }
  if (form.range.from && form.range.to && form.range.to < form.range.from) out.range = "The end date is before the start date";
  return out;
}

/**
 * Advice that does not block saving (the server accepts these, and older combos may already be
 * set up this way): a one-service combo, or a combo price that saves nothing.
 */
export function offerWarnings(form, servicesById) {
  const out = {};
  if (form?.type !== "COMBO") return out;
  if (form.serviceIds.length === 1) out.services = "A combo usually has two or more services. You can still save it.";
  const price = Number(form.offerPrice);
  if (price > 0) {
    const total = form.serviceIds.reduce((sum, id) => sum + Number(servicesById?.get(id)?.basePrice ?? 0), 0);
    if (total && price >= total) out.price = `This costs the same or more than the ${inr(total)} these services cost on their own, so customers save nothing.`;
  }
  return out;
}

/** Order the sections are shown in; the first one with a problem is scrolled to on save. */
const ERROR_ORDER = ["service", "services", "discount", "price", "range", "name", "segments"];

function FieldError({ id, message, warning = false }) {
  return (
    <AnimatePresence initial={false}>
      {message ? (
        <motion.p key={message} id={id} role={warning ? "status" : "alert"} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("flex items-start gap-1.5 text-caption font-semibold", warning ? "text-ink-warning" : "text-ink-destructive")}>
          <Warning className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {message}
        </motion.p>
      ) : null}
    </AnimatePresence>
  );
}

/** A numbered step of the form. The number turns into a tick once the step is filled in. */
function Step({ n, title, hint, done, id, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4 space-y-3">
      <header className="flex items-start gap-3">
        <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-caption font-semibold tabular-nums ring-1 ring-inset transition-colors", done ? "bg-portal text-portal-foreground ring-portal" : "bg-card text-ink-neutral ring-border")} aria-hidden>
          {done ? <Check className="size-3.5" weight="bold" /> : n}
        </span>
        <span className="min-w-0">
          <span id={`${id}-title`} className="block text-sm font-semibold">
            {title}
          </span>
          {hint ? <span className="block text-caption text-ink-neutral">{hint}</span> : null}
        </span>
      </header>
      <div className="space-y-2 pl-10">{children}</div>
    </section>
  );
}

function Label({ children }) {
  return <p className="text-caption font-semibold text-ink-neutral">{children}</p>;
}

/** Lowest, middle and highest priced services: what a sitewide discount does across the menu. */
function sampleServices(services) {
  const priced = services.filter((s) => Number(s.basePrice) > 0).sort((a, b) => Number(a.basePrice) - Number(b.basePrice));
  if (priced.length <= 3) return priced;
  return [priced[0], priced[Math.floor(priced.length / 2)], priced[priced.length - 1]];
}

/**
 * Live price preview: before, after and the saving per visit, for whatever the form describes.
 * Renders nothing until there is something to price.
 */
function PricePreview({ form, services, servicesById }) {
  const pct = Math.min(100, Math.max(0, Number(form.discountPercent) || 0));
  let rows = [];
  let lead = "";
  if (form.type === "COMBO") {
    const picked = form.serviceIds.map((id) => servicesById.get(id)).filter(Boolean);
    const before = picked.reduce((sum, s) => sum + Number(s.basePrice ?? 0), 0);
    const after = Number(form.offerPrice) || 0;
    if (!picked.length) return null;
    rows = [{ key: "combo", name: form.name.trim() || `${picked.length} ${picked.length === 1 ? "service" : "services"} together`, before, after: after > 0 ? after : null }];
    lead = "Per visit, for the whole combo";
  } else if (form.type === "GLOBAL") {
    rows = sampleServices(services).map((s) => ({ key: s.id, name: s.name, before: Number(s.basePrice), after: Number(s.basePrice) * (1 - pct / 100) }));
    if (!rows.length) return null;
    lead = "Examples from your menu, per visit";
  } else {
    const s = servicesById.get(form.serviceId);
    if (!s) return null;
    rows = [{ key: s.id, name: s.name, before: Number(s.basePrice), after: Number(s.basePrice) * (1 - pct / 100) }];
    lead = form.type === "MEMBERSHIP" ? `Per visit, for ${SEGMENT_META[form.membershipSegment]?.label ?? ""} members` : "Per visit";
  }

  return (
    <div className="surface-card rounded-card p-4" aria-live="polite">
      <p className="text-caption text-ink-neutral">{lead}</p>
      <ul className="mt-2 divide-y divide-border/60">
        {rows.map((r) => {
          const saving = r.after == null ? null : Math.max(0, r.before - r.after);
          return (
            <li key={r.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
              <span className="flex items-baseline gap-2 tabular-nums">
                <span className="text-caption text-ink-neutral line-through">{inr(r.before)}</span>
                <span className="text-base font-semibold">{r.after == null ? "Set a price" : inr(Math.round(r.after))}</span>
                {saving != null ? (
                  <span className={cn("rounded-full px-2.5 py-0.5 text-caption font-semibold ring-1 ring-inset", saving > 0 ? TONE_CLASSES.success : TONE_CLASSES.warning)}>{saving > 0 ? `Saves ${inr(Math.round(saving))}` : "No saving"}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * One slide-over to create or edit any offer. `type` null = pick a kind first (create only).
 * The form then reads top to bottom in the order an owner thinks about an offer: what kind,
 * which services, what discount, when (and for combos, the name and who sees it).
 * `onSubmit(form)` must return a promise that rejects with an Error whose message is shown inline.
 */
export function OfferEditor({ open, onOpenChange, services, initial, existingGlobal, onSubmit }) {
  const [form, setForm] = useState(null);
  const saveAction = useAsyncAction({ successMs: 700 });
  const saving = saveAction.state === "loading";
  const [serverError, setServerError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [touched, setTouched] = useState({});
  const reduce = useReducedMotion();
  const editing = Boolean(initial?.id);

  useEffect(() => {
    if (!open) return;
    setForm(initial ?? null);
    setServerError("");
    setAttempted(false);
    setTouched({});
  }, [open, initial]);

  const servicesById = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const errors = useMemo(() => offerErrors(form, servicesById), [form, servicesById]);
  const warnings = useMemo(() => offerWarnings(form, servicesById), [form, servicesById]);
  // A message shows once its field has been changed, or for every field after the first save attempt.
  const shown = (key) => (attempted || touched[key] ? errors[key] : undefined);
  const set = (patch, key) => {
    setForm((f) => ({ ...f, ...patch }));
    if (key) setTouched((t) => (t[key] ? t : { ...t, [key]: true }));
    setServerError("");
  };

  function pickType(type) {
    setForm(type === "GLOBAL" && existingGlobal ? formFromOffer("GLOBAL", existingGlobal) : emptyForm(type));
    setAttempted(false);
    setTouched({});
  }

  async function submit() {
    setAttempted(true);
    const first = ERROR_ORDER.find((key) => errors[key]);
    if (first) {
      document.getElementById(`offer-step-${first}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      throw new Error(errors[first]);
    }
    try {
      await onSubmit(form);
      setTimeout(() => onOpenChange(false), 650);
    } catch (e) {
      setServerError(e?.message ?? "Could not save");
      throw e;
    }
  }

  const meta = form ? TYPE_META[form.type] : null;
  const title = editing ? `Edit ${meta?.label.toLowerCase()} offer` : form ? `New ${meta.label.toLowerCase()} offer` : "New offer";
  const problemCount = ERROR_ORDER.filter((key) => errors[key]).length;

  const rangeText = form?.range.from
    ? form.range.to && form.range.to !== form.range.from
      ? `${formatIsoDate(form.range.from)} to ${formatIsoDate(form.range.to, { day: "numeric", month: "short", year: "numeric" })}`
      : `From ${formatIsoDate(form.range.from, { day: "numeric", month: "short", year: "numeric" })}`
    : "Runs until you switch it off";

  const isCombo = form?.type === "COMBO";
  const needsService = form?.type === "SERVICE" || form?.type === "MEMBERSHIP";

  return (
    <SlideOver
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={form ? meta.hint : "What kind of offer is it?"}
      icon={meta?.icon ?? Gift}
      size="md"
      footer={
        form ? (
          <div className="w-full space-y-2">
            <AnimatePresence initial={false}>
              {serverError || (attempted && problemCount) ? (
                <motion.p key={serverError || "fix"} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-sm font-semibold text-ink-destructive" role="alert">
                  {serverError || (problemCount === 1 ? "One thing to fix above" : `${problemCount} things to fix above`)}
                </motion.p>
              ) : null}
            </AnimatePresence>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-caption text-ink-neutral">{form.isEnabled ? "Goes live when saved" : "Saved as paused"}</span>
              <ButtonLoadingMorph icon={Check} state={saveAction.state} loadingLabel="Saving…" successLabel="Saved" errorLabel="Fix and retry" onClick={() => saveAction.run(submit)}>
                {editing ? "Save" : "Create offer"}
              </ButtonLoadingMorph>
            </div>
          </div>
        ) : null
      }
    >
      <div className="-mx-1 overflow-x-clip px-1 pt-1">
        <AnimatePresence mode="wait" initial={false}>
          {!form ? (
            <motion.div key="pick" initial={{ opacity: 0, x: reduce ? 0 : -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduce ? 0 : -16 }} transition={spring.soft} className="grid gap-3 sm:grid-cols-2" role="list">
              {Object.entries(TYPE_META).map(([type, m], i) => {
                const Icon = m.icon;
                return (
                  <motion.button
                    key={type}
                    type="button"
                    role="listitem"
                    initial={reduce ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...spring.soft, delay: i * 0.06 }}
                    whileHover={reduce ? undefined : interaction.cardHover}
                    whileTap={reduce ? undefined : interaction.press}
                    onClick={() => pickType(type)}
                    className="surface-card surface-card-hover flex min-h-11 items-center gap-3 rounded-card p-4 text-left sm:flex-col sm:items-start"
                  >
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl ring-1 ring-inset", m.tone)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-base">{m.label}</span>
                      <span className="block text-caption text-ink-neutral">{type === "GLOBAL" && existingGlobal ? "Edit your sitewide discount" : m.hint}</span>
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          ) : (
            <motion.div key="form" initial={{ opacity: 0, x: reduce ? 0 : 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduce ? 0 : 16 }} transition={spring.soft} className="space-y-6">
              {/* 1. Kind */}
              <Step n={1} id="offer-step-kind" title="Kind of offer" done>
                <div className="surface-well flex items-center gap-3 rounded-full py-1.5 pr-1.5 pl-1.5">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-full ring-1 ring-inset", meta.tone)}>
                    <meta.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{meta.label}</span>
                    <span className="block truncate text-caption text-ink-neutral">{meta.short}</span>
                  </span>
                  {!editing ? (
                    <ButtonLoadingMorph variant="ghost" size="sm" icon={ArrowsClockwise} disabled={saving} onClick={() => setForm(null)}>
                      Change
                    </ButtonLoadingMorph>
                  ) : null}
                </div>
              </Step>

              {/* 2. Services */}
              {form.type === "GLOBAL" ? (
                <Step n={2} id="offer-step-service" title="Services" hint="Applies to every service on the menu" done>
                  <p className="surface-well rounded-2xl px-4 py-3 text-sm">
                    All {services.length ? <span className="tabular-nums">{services.length}</span> : null} services
                  </p>
                </Step>
              ) : needsService ? (
                <Step n={2} id="offer-step-service" title={form.type === "MEMBERSHIP" ? "Service and member plan" : "Service"} hint={form.type === "MEMBERSHIP" ? "Only members on this plan get the price" : undefined} done={!errors.service}>
                  {form.type === "MEMBERSHIP" ? (
                    <>
                      <Label>Member plan</Label>
                      <AnimatedTabBar fullWidth label="Member plan" items={SEGMENT_OPTIONS} value={form.membershipSegment} onChange={(membershipSegment) => set({ membershipSegment })} />
                      <Label>Service</Label>
                    </>
                  ) : null}
                  <ServiceRadioList services={services} value={form.serviceId} invalid={Boolean(shown("service"))} onChange={(serviceId) => set({ serviceId }, "service")} />
                  <FieldError id="offer-err-service" message={shown("service")} />
                </Step>
              ) : (
                <Step n={2} id="offer-step-services" title="Services in the combo" hint={form.serviceIds.length ? `${form.serviceIds.length} picked` : "Usually two or more"} done={!errors.services}>
                  <ServiceMultiList services={services} value={form.serviceIds} invalid={Boolean(shown("services"))} onChange={(serviceIds) => set({ serviceIds }, "services")} />
                  <FieldError id="offer-err-services" message={shown("services")} />
                  {!shown("services") ? <FieldError id="offer-warn-services" warning message={warnings.services} /> : null}
                </Step>
              )}

              {/* 3. Discount */}
              <Step n={3} id={isCombo ? "offer-step-price" : "offer-step-discount"} title={isCombo ? "Combo price" : "Discount"} hint={isCombo ? "What the customer pays for everything together" : undefined} done={isCombo ? !errors.price : !errors.discount}>
                {isCombo ? (
                  <>
                    <FloatingLabelInput label="Combo price (₹)" icon={IndianRupee} type="number" inputMode="numeric" min="1" value={form.offerPrice} error={shown("price")} inputClassName="tabular-nums" onChange={(e) => set({ offerPrice: e.target.value }, "price")} />
                    {!shown("price") ? <FieldError id="offer-warn-price" warning message={warnings.price} /> : null}
                  </>
                ) : (
                  <>
                    <PercentField value={form.discountPercent} invalid={Boolean(shown("discount"))} onChange={(discountPercent) => set({ discountPercent }, "discount")} />
                    <FieldError id="offer-err-discount" message={shown("discount")} />
                  </>
                )}
                <PricePreview form={form} services={services} servicesById={servicesById} />
              </Step>

              {/* 4. When */}
              <Step n={4} id="offer-step-range" title="When" hint={rangeText} done={!errors.range}>
                <DateRangePicker value={form.range} onChange={(range) => set({ range }, "range")} presets={FUTURE_PRESETS} allowPast={false} allowFuture anyLabel="Always on" label="Offer dates" inline />
                <FieldError id="offer-err-range" message={shown("range")} />
                <div className="surface-well flex min-h-11 items-center justify-between gap-3 rounded-full py-1.5 pr-2 pl-4">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">Live</span>
                    <span className="block text-caption text-ink-neutral">{form.isEnabled ? "Customers see it in these dates" : "Paused, hidden from customers"}</span>
                  </span>
                  <Switch checked={form.isEnabled} onChange={(isEnabled) => set({ isEnabled })} label="Offer live" />
                </div>
              </Step>

              {/* 5. Combo details */}
              {isCombo ? (
                <Step n={5} id="offer-step-name" title="Name and who sees it" done={!errors.name && !errors.segments}>
                  <FloatingLabelInput label="Combo name" icon={Gift} value={form.name} maxLength={80} error={shown("name")} onChange={(e) => set({ name: e.target.value }, "name")} />
                  <Label>For</Label>
                  <AnimatedTabBar fullWidth label="Category" items={CATEGORY_OPTIONS} value={form.category} onChange={(category) => set({ category })} />
                  <Label>Visible to</Label>
                  <div id="offer-step-segments" className="flex flex-wrap gap-2">
                    {Object.entries(SEGMENT_META).map(([seg, m]) => (
                      <ToggleChip key={seg} selected={form.visibleSegments.includes(seg)} onClick={() => set({ visibleSegments: form.visibleSegments.includes(seg) ? form.visibleSegments.filter((x) => x !== seg) : [...form.visibleSegments, seg] }, "segments")}>
                        <m.icon className="size-3.5" aria-hidden /> {m.label}
                      </ToggleChip>
                    ))}
                  </div>
                  <FieldError id="offer-err-segments" message={shown("segments")} />
                </Step>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </SlideOver>
  );
}
