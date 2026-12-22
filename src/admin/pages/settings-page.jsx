"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Buildings as Building2, Check, Clock, FacebookLogo as Facebook, Globe, Hash, Question as HelpCircle, InstagramLogo as Instagram, EnvelopeSimple as Mail, MapPin, ChatCircle as MessageCircle, Phone, Plus, FloppyDisk as Save, Scroll as ScrollText, ShieldCheck, Storefront as Store, Trash as Trash2, ArrowUUpLeft as Undo2, LinkSimple as Link2, YoutubeLogo as Youtube, Warning, CheckCircle } from "@phosphor-icons/react";
import { useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { notify as toast } from "@/lib/notify";
import { useDispatch, useSelector } from "react-redux";
import { createSalonAsync, fetchAdminDashboardData, resetNewSalon, setNewSalonField } from "@/store/admin-dashboard-slice";
import { ButtonLoadingMorph, EmptyState, ErrorState, FloatingLabelInput, IconButton, ProgressRing, useAsyncAction } from "@/components/kit";
import { SkeletonCard, SkeletonText, spring } from "@/components/motion";
import { dateTimeOf } from "@/admin/lib/safe-format";
import { useUnsavedGuard } from "@/admin/lib/use-unsaved-guard";
import { AdminInsightsPanel } from "@/admin/components/admin-insights-panel";
import { LegalDocumentsEditor } from "@/admin/components/legal-documents-editor";
import { Switch } from "@/admin/components/switch";
import { apiJson } from "@/lib/api-json";
import { cn } from "@/lib/utils";
import { AdminLayout } from "../portal/admin-layout";

const EMPTY_PROFILE = {
  businessName: "",
  tagline: "",
  about: "",
  phone: "",
  whatsapp: "",
  supportEmail: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  mapsUrl: "",
  website: "",
  instagram: "",
  facebook: "",
  youtube: "",
  x: "",
  paymentPolicy: "",
  lateArrivalPolicy: "",
  generalPolicy: "",
  faq: [],
  hours: { opensAt: "08:00", closesAt: "23:00", lunchFrom: "13:00", lunchTo: "13:30" },
};

const FIELD_LABELS = {
  businessName: "Business name",
  supportEmail: "Support email",
  phone: "Phone",
  addressLine1: "Address",
  city: "City",
};

/** Fields that decide how "complete" each section is. */
const SECTIONS = [
  { id: "business", group: "Profile", label: "Business", icon: Store, keys: ["businessName", "tagline", "about"] },
  { id: "contact", group: "Profile", label: "Contact", icon: Mail, keys: ["phone", "supportEmail"] },
  { id: "location", group: "Profile", label: "Location", icon: MapPin, keys: ["addressLine1", "city", "postalCode", "mapsUrl"] },
  { id: "hours", group: "Opening", label: "Hours", icon: Clock, keys: [], custom: "hours" },
  { id: "salons", group: "Opening", label: "Salons", icon: Building2, keys: [], custom: "salons" },
  { id: "online", group: "What customers see", label: "Online", icon: Globe, keys: ["website", "instagram"] },
  { id: "policies", group: "What customers see", label: "Policies", icon: ScrollText, keys: ["paymentPolicy", "lateArrivalPolicy"] },
  { id: "faq", group: "What customers see", label: "FAQ", icon: HelpCircle, keys: [], custom: "faq" },
  { id: "legal", group: "Legal", label: "Legal pages", icon: ShieldCheck, keys: [], custom: "legal" },
];

/** Profile fields each section owns, for per-section "edited" and "needs fixing" dots. */
const SECTION_FIELDS = {
  business: ["businessName", "tagline", "about"],
  contact: ["phone", "whatsapp", "supportEmail"],
  location: ["addressLine1", "addressLine2", "city", "state", "postalCode", "country", "mapsUrl"],
  hours: ["hours"],
  online: ["website", "instagram", "facebook", "youtube", "x"],
  policies: ["paymentPolicy", "lateArrivalPolicy", "generalPolicy"],
  faq: ["faq"],
};
const ERROR_SECTION = { opensAt: "hours", closesAt: "hours", lunch: "hours" };
const sectionOfError = (key) => ERROR_SECTION[key] ?? Object.keys(SECTION_FIELDS).find((id) => SECTION_FIELDS[id].includes(key));

const filled = (value) => `${value ?? ""}`.trim().length > 0;
function buildSalonAddress(form) {
  return [form.buildingNumber, form.streetName, form.areaName, form.cityName, form.stateName, form.countryName]
    .map((value) => `${value ?? ""}`.trim())
    .filter(Boolean)
    .join(", ");
}
function minutesToHhmm(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

const isUrl = (v) => !filled(v) || /^https:\/\/\S+\.\S+/i.test(`${v}`.trim());
const isEmail = (v) => !filled(v) || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(`${v}`.trim());
const isPhone = (v) => !filled(v) || `${v}`.replace(/\D/g, "").length >= 10;

/** Inline validation: format errors per field (empty is allowed; the API decides what is required). */
function validateProfile(p) {
  const errors = {};
  for (const k of ["mapsUrl", "website", "instagram", "facebook", "youtube", "x"]) if (!isUrl(p[k])) errors[k] = "Start with https://";
  if (!isEmail(p.supportEmail)) errors.supportEmail = "Check the email";
  if (!isPhone(p.phone)) errors.phone = "At least 10 digits";
  if (!isPhone(p.whatsapp)) errors.whatsapp = "At least 10 digits";
  const h = p.hours ?? {};
  const open = toMinutes(h.opensAt);
  const close = toMinutes(h.closesAt);
  if (open === null) errors.opensAt = "Set a time";
  if (close === null) errors.closesAt = "Set a time";
  else if (open !== null && close - open < 60) errors.closesAt = "At least an hour after opening";
  if (h.lunchFrom || h.lunchTo) {
    const from = toMinutes(h.lunchFrom);
    const to = toMinutes(h.lunchTo);
    if (from === null || to === null) errors.lunch = "Set both lunch times";
    else if (to <= from) errors.lunch = "Lunch must end after it starts";
    else if (open !== null && close !== null && (from < open || to > close)) errors.lunch = "Lunch must be inside opening hours";
  }
  return errors;
}

function toMinutes(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(`${value ?? ""}`.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function timeLabel(value) {
  const minutes = toMinutes(value);
  if (minutes === null) return "—";
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/** Native time input (good wheel picker on phones) styled like the kit's fields. */
function TimeField({ id, label, value, onChange, error, disabled }) {
  return (
    <label htmlFor={id} className={cn("block min-w-0", disabled && "opacity-50")}>
      <span className="mb-1 block text-caption font-semibold text-ink-neutral">{label}</span>
      <input
        id={id}
        type="time"
        step={900}
        value={value ?? ""}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-12 w-full min-w-0 rounded-control border bg-background px-3 text-base tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-portal/40",
          error ? "border-destructive" : "border-input"
        )}
      />
      {error ? <span className="mt-1 block text-caption text-ink-destructive">{error}</span> : null}
    </label>
  );
}

function Section({ id, icon: Icon, title, description, complete, edited, children, index }) {
  const reduce = useReducedMotion();
  return (
    <motion.section
      id={`settings-${id}`}
      data-section={id}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ ...spring.soft, delay: Math.min(index, 2) * 0.05 }}
      className="surface-card scroll-mt-[calc(var(--topbar-h)+var(--safe-top)+4.5rem)] overflow-hidden rounded-card lg:scroll-mt-[calc(var(--topbar-h)+2rem)]"
    >
      <header className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-portal/12 text-portal">
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="section-title truncate">{title}</h2>
            {description ? <p className="text-caption text-ink-neutral">{description}</p> : null}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {edited ? (
            <motion.span key="edited" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={spring.snappy} className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-warning/14 px-2.5 text-caption font-semibold text-ink-warning">
              <span className="size-1.5 rounded-full bg-warning" aria-hidden /> Edited
            </motion.span>
          ) : complete ? (
            <motion.span key="complete" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring.bouncy} className="grid size-7 shrink-0 place-items-center rounded-full bg-success/12 text-ink-success" title="Complete">
              <Check className="size-4" weight="bold" aria-hidden />
              <span className="sr-only">Complete</span>
            </motion.span>
          ) : null}
        </AnimatePresence>
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </motion.section>
  );
}

export default function AdminSettingsPage() {
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [saved, setSaved] = useState(EMPTY_PROFILE);
  const [faqIds, setFaqIds] = useState([]);
  const [meta, setMeta] = useState({ missingFields: [], updatedAt: null, hours: null });
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState(null);
  const saveAction = useAsyncAction({ successMs: 900 });
  const salonAction = useAsyncAction({ successMs: 900 });
  const saving = saveAction.state === "loading";
  const [activeSection, setActiveSection] = useState("business");
  const [params, setParams] = useSearchParams();
  const reduce = useReducedMotion();
  const contentRef = useRef(null);
  const dispatch = useDispatch();
  const { salons, newSalon } = useSelector((state) => state.adminDashboard);

  useEffect(() => {
    void dispatch(fetchAdminDashboardData());
  }, [dispatch]);

  async function createSalon() {
    const address = buildSalonAddress(newSalon);
    if (!newSalon.name.trim() || !address) {
      toast.warning("Add a name and the address");
      throw new Error("invalid");
    }
    const result = await dispatch(
      createSalonAsync({ name: newSalon.name.trim(), pincode: `${newSalon.pincode ?? ""}`.trim(), address, latitude: 0, longitude: 0 })
    );
    if (createSalonAsync.rejected.match(result)) {
      toast.error(result.payload ?? "Could not create salon");
      throw new Error("create failed");
    }
    dispatch(resetNewSalon());
    toast.success("Salon created");
  }

  const applyProfile = useCallback((data) => {
    const next = { ...EMPTY_PROFILE, ...(data.profile ?? {}), hours: { ...EMPTY_PROFILE.hours, ...(data.profile?.hours ?? {}) } };
    setProfile(next);
    setSaved(next);
    setFaqIds(next.faq.map(newId));
    setMeta({ missingFields: data.missingFields ?? [], updatedAt: data.updatedAt, hours: data.hours });
  }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    setLoadError(null);
    try {
      applyProfile(await apiJson("/api/admin/business-profile", { auth: true }));
      setStatus("ready");
    } catch (error) {
      setLoadError(error.message);
      setStatus("error");
    }
  }, [applyProfile]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = useMemo(() => JSON.stringify(profile) !== JSON.stringify(saved), [profile, saved]);

  // One unsaved-changes guard for the whole page (tab close and in-app links): the profile and the
  // legal pages save separately, so the warning names whichever has edits.
  const [legalDirty, setLegalDirty] = useState([]);
  const unsaved = [dirty ? "the business profile" : null, ...legalDirty].filter(Boolean);
  const guardSheet = useUnsavedGuard(unsaved.length > 0, {
    title: "Leave settings?",
    description: `Unsaved changes to ${unsaved.join(" and ") || "this page"} will be lost.`,
  });
  const errors = useMemo(() => validateProfile(profile), [profile]);
  const invalid = Object.keys(errors).length > 0;
  const editedSections = useMemo(() => {
    const out = new Set();
    for (const [id, keys] of Object.entries(SECTION_FIELDS)) if (keys.some((k) => JSON.stringify(profile[k]) !== JSON.stringify(saved[k]))) out.add(id);
    return out;
  }, [profile, saved]);
  const errorSections = useMemo(() => new Set(Object.keys(errors).map(sectionOfError).filter(Boolean)), [errors]);
  const goTo = useCallback((id) => document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), [reduce]);

  // Ctrl/Cmd+S saves from anywhere on the page: the profile and/or the legal pages, whichever has edits.
  const saveRef = useRef(null);
  const legalSaveRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current?.();
        legalSaveRef.current?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ?section=salons (⌘K, dashboard checklist) scrolls to that section once loaded.
  useEffect(() => {
    const section = params.get("section");
    if (status !== "ready" || !section) return;
    const timer = setTimeout(() => document.getElementById(`settings-${section}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 200);
    setParams((p) => {
      p.delete("section");
      return p;
    }, { replace: true });
    return () => clearTimeout(timer);
  }, [params, status, reduce, setParams]);

  // Scroll-spy: highlight the section nearest the top.
  useEffect(() => {
    if (status !== "ready") return;
    const nodes = [...document.querySelectorAll("[data-section]")];
    const observer = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveSection(top.target.getAttribute("data-section"));
      },
      { rootMargin: "-90px 0px -60% 0px" }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [status]);

  const set = (field) => (value) => setProfile((current) => ({ ...current, [field]: value }));
  const setHours = (field) => (value) => setProfile((current) => ({ ...current, hours: { ...current.hours, [field]: value } }));
  const hasLunch = Boolean(profile.hours.lunchFrom || profile.hours.lunchTo);
  /** FloatingLabelInput bound to a profile field, with inline format validation. */
  const input = (field, label, props = {}) => <FloatingLabelInput id={`bp-${field}`} label={label} value={profile[field] ?? ""} error={errors[field]} success={!errors[field] && filled(profile[field]) && props.type && props.type !== "text"} onChange={(e) => set(field)(e.target.value)} {...props} />;
  const area = (field, label, maxLength, props = {}) => <FloatingLabelInput as="textarea" id={`bp-${field}`} label={label} maxLength={maxLength} value={profile[field] ?? ""} hint={`${`${profile[field] ?? ""}`.length}/${maxLength}`} onChange={(e) => set(field)(e.target.value)} {...props} />;

  const sectionComplete = (section) => {
    if (section.custom === "salons") return salons.length > 0;
    if (section.custom === "hours") return !errors.opensAt && !errors.closesAt && !errors.lunch;
    if (section.custom === "faq") return profile.faq.some((f) => filled(f.question) && filled(f.answer));
    // Always has content: the built-in text applies until an edited version is saved.
    if (section.custom === "legal") return true;
    return section.keys.every((k) => filled(profile[k]));
  };
  const completeness = useMemo(() => {
    const keys = SECTIONS.flatMap((s) => s.keys);
    const done = keys.filter((k) => filled(profile[k])).length + (profile.faq.some((f) => filled(f.question) && filled(f.answer)) ? 1 : 0);
    return Math.round((done / (keys.length + 1)) * 100);
  }, [profile]);

  async function save() {
    if (!dirty) return;
    if (invalid) {
      toast.warning("Fix the highlighted fields");
      const first = SECTIONS.find((sec) => errorSections.has(sec.id));
      if (first) goTo(first.id);
      throw new Error("invalid");
    }
    try {
      applyProfile(await apiJson("/api/admin/business-profile", { method: "PUT", auth: true, body: profile }));
      toast.success("Profile saved", { description: "Booking hours, website footer and assistant updated" });
    } catch (error) {
      toast.error(error.message);
      throw error;
    }
  }

  saveRef.current = () => {
    if (dirty && !saving) void saveAction.run(save);
  };

  function discard() {
    setProfile(saved);
    setFaqIds(saved.faq.map(newId));
  }

  function setFaq(index, field, value) {
    setProfile((current) => ({ ...current, faq: current.faq.map((item, i) => (i === index ? { ...item, [field]: value } : item)) }));
  }

  const address = [profile.addressLine1, profile.addressLine2, profile.city, profile.state, profile.postalCode].filter(filled).join(", ");
  const links = [profile.website && "Website", profile.instagram && "Instagram", profile.facebook && "Facebook", profile.youtube && "YouTube", profile.x && "X"].filter(Boolean);

  return (
    <AdminLayout pageTitle="Settings" description="Business profile, salons, AI">
      {status === "error" ? <ErrorState title="Couldn't load your profile" description={loadError} onRetry={load} /> : null}
      {status === "loading" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <SkeletonCard />
            <SkeletonText lines={4} />
          </div>
          <SkeletonCard />
        </div>
      ) : null}

      {status === "ready" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveAction.run(save);
          }}
          className="grid gap-5 lg:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[180px_minmax(0,1fr)_340px]"
        >
          {/* Section navigation: chips on phones, sticky list on desktop */}
          <nav aria-label="Settings sections" className="min-w-0 sticky top-[calc(var(--topbar-h)+var(--safe-top))] z-raised -mx-[var(--gutter)] bg-background/90 px-[var(--gutter)] py-2 backdrop-blur pointer-coarse:backdrop-blur-none lg:top-[calc(var(--topbar-h)+1rem)] lg:mx-0 lg:self-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <ul className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
              {SECTIONS.map((section, i) => {
                const active = activeSection === section.id;
                const Icon = section.icon;
                const newGroup = section.group !== SECTIONS[i - 1]?.group;
                const flag = errorSections.has(section.id) ? "error" : editedSections.has(section.id) ? "edited" : null;
                return (
                  <li key={section.id} className="shrink-0">
                    {newGroup ? <p className={cn("hidden px-3 pb-1 text-[11px] font-semibold text-ink-neutral lg:block", i > 0 && "pt-3")}>{section.group}</p> : null}
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => goTo(section.id)}
                      className={cn("relative flex h-10 w-full items-center gap-2.5 rounded-full px-3 text-sm font-semibold transition-colors lg:h-11 lg:rounded-2xl", active ? "text-portal" : "text-ink-neutral hover:bg-muted hover:text-foreground")}
                    >
                      {active ? <motion.span layoutId="settings-nav" className="absolute inset-0 rounded-full bg-portal/12 ring-1 ring-inset ring-portal/20 lg:rounded-2xl" transition={reduce ? { duration: 0 } : spring.snappy} /> : null}
                      <Icon className="relative size-4" aria-hidden />
                      <span className="relative flex-1 text-left">{section.label}</span>
                      {flag ? (
                        <span className={cn("relative size-2 rounded-full", flag === "error" ? "bg-destructive" : "bg-warning")} aria-label={flag === "error" ? "needs fixing" : "edited"} />
                      ) : sectionComplete(section) ? (
                        <Check className="relative size-3.5 text-ink-success" weight="bold" aria-label="complete" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Forms */}
          <div ref={contentRef} className="min-w-0 space-y-5 pb-28">
            <p role="status" className={cn("flex items-center gap-2 text-caption", dirty ? (invalid ? "text-ink-destructive" : "text-ink-warning") : "text-ink-neutral")}>
              {dirty ? <Warning className="size-4 shrink-0" aria-hidden /> : <CheckCircle className="size-4 shrink-0 text-ink-success" aria-hidden />}
              {dirty
                ? `${invalid ? "Fix before saving" : "Unsaved changes"} in ${SECTIONS.filter((sec) => editedSections.has(sec.id) || errorSections.has(sec.id)).map((sec) => sec.label).join(", ") || "this page"}`
                : meta.updatedAt
                  ? `All changes saved, ${dateTimeOf(meta.updatedAt)}`
                  : "All changes saved"}
            </p>
            <AnimatePresence initial={false}>
              {meta.missingFields.length ? (
                <motion.p role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-start gap-2 rounded-2xl bg-warning/14 p-3 text-sm text-ink-warning ring-1 ring-inset ring-warning/30">
                  <HelpCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    <b>Missing:</b> {meta.missingFields.map((f) => FIELD_LABELS[f] ?? f).join(", ")}
                  </span>
                </motion.p>
              ) : null}
            </AnimatePresence>

            <Section index={0} id="business" icon={Store} title="Business" description="Shown on your website and used by the assistant" edited={editedSections.has("business")} complete={sectionComplete(SECTIONS[0])}>
              <div className="grid gap-3 md:grid-cols-2">
                {input("businessName", "Business name", { icon: Store, maxLength: 120 })}
                {input("tagline", "Tagline", { maxLength: 200 })}
                <div className="md:col-span-2">{area("about", "About", 1500)}</div>
              </div>
            </Section>

            <Section index={1} id="contact" icon={Mail} title="Contact" description="How customers reach you" edited={editedSections.has("contact")} complete={sectionComplete(SECTIONS[1])}>
              <div className="grid gap-3 md:grid-cols-3">
                {input("phone", "Phone", { hint: "With +91", type: "tel", icon: Phone, maxLength: 24 })}
                {input("whatsapp", "WhatsApp", { type: "tel", icon: MessageCircle, maxLength: 24 })}
                {input("supportEmail", "Support email", { type: "email", icon: Mail, maxLength: 254 })}
              </div>
            </Section>

            <Section index={2} id="location" icon={MapPin} title="Location" description="Your address and map link" edited={editedSections.has("location")} complete={sectionComplete(SECTIONS[2])}>
              <div className="grid gap-3 md:grid-cols-2">
                {input("addressLine1", "Address line 1", { icon: MapPin, maxLength: 200 })}
                {input("addressLine2", "Address line 2", { maxLength: 200 })}
                {input("city", "City", { maxLength: 80 })}
                {input("state", "State", { maxLength: 80 })}
                {input("postalCode", "PIN code", { icon: Hash, inputMode: "numeric", maxLength: 16 })}
                {input("country", "Country", { maxLength: 80 })}
                <div className="md:col-span-2">{input("mapsUrl", "Google Maps link", { type: "url", icon: Link2 })}</div>
              </div>
            </Section>

            <Section index={3} id="hours" icon={Clock} title="Opening hours" description="Booking slots, footer and assistant use these" edited={editedSections.has("hours")} complete={sectionComplete(SECTIONS[3])}>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <TimeField id="bp-opens" label="Opens" value={profile.hours.opensAt} error={errors.opensAt} onChange={setHours("opensAt")} />
                  <TimeField id="bp-closes" label="Closes" value={profile.hours.closesAt} error={errors.closesAt} onChange={setHours("closesAt")} />
                </div>
                <div className="space-y-3 rounded-2xl bg-muted/40 p-3 ring-1 ring-inset ring-border/60">
                  <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                    Lunch break
                    <Switch
                      label="Lunch break"
                      checked={hasLunch}
                      onChange={(on) =>
                        setProfile((current) => ({
                          ...current,
                          hours: { ...current.hours, ...(on ? { lunchFrom: saved.hours.lunchFrom || "13:00", lunchTo: saved.hours.lunchTo || "13:30" } : { lunchFrom: "", lunchTo: "" }) },
                        }))
                      }
                    />
                  </div>
                  {hasLunch ? (
                    <div className="grid grid-cols-2 gap-3">
                      <TimeField id="bp-lunch-from" label="From" value={profile.hours.lunchFrom} onChange={setHours("lunchFrom")} />
                      <TimeField id="bp-lunch-to" label="To" value={profile.hours.lunchTo} onChange={setHours("lunchTo")} />
                    </div>
                  ) : null}
                  {errors.lunch ? <p className="text-caption text-ink-destructive">{errors.lunch}</p> : null}
                </div>
                <p className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-caption text-ink-neutral">
                  <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>
                    A booking must finish by {timeLabel(profile.hours.closesAt)}, so the last start time is earlier for longer bookings (a 30 min service can start until{" "}
                    {timeLabel(toMinutes(profile.hours.closesAt) === null ? "" : minutesToHhmm(toMinutes(profile.hours.closesAt) - 30))}). Existing bookings are not moved.
                  </span>
                </p>
              </div>
            </Section>

            <Section index={4} id="salons" icon={Building2} title={`Salons (${salons.length})`} description="Saved on its own, with Create salon" complete={salons.length > 0}>
              <div className="space-y-5" onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); }}>
                {salons.length ? (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    <AnimatePresence initial={false}>
                      {salons.map((salon) => (
                        <motion.li key={salon.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring.soft} className="rounded-2xl bg-muted/50 p-3.5 text-sm ring-1 ring-inset ring-border/60">
                          <div className="flex items-center gap-2">
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-portal/12 text-portal">
                              <Building2 className="size-4" aria-hidden />
                            </span>
                            <p className="truncate font-semibold">{salon.name}</p>
                          </div>
                          <p className="mt-2 flex items-start gap-1.5 text-caption text-ink-neutral">
                            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                            <span>{salon.address}</span>
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-caption text-ink-neutral">
                            <Hash className="size-3.5 shrink-0" aria-hidden /> {salon.pincode}
                          </p>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                ) : (
                  <EmptyState variant="row" illustration="sparkle" title="No salon yet" description="Add your first salon below." />
                )}

                <div className="space-y-3 rounded-2xl border border-dashed border-portal/30 bg-portal/5 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Plus className="size-4 text-portal" weight="bold" aria-hidden /> Add a salon
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {[
                      ["name", "Salon name"],
                      ["pincode", "Pincode"],
                      ["buildingNumber", "Building no."],
                      ["streetName", "Street"],
                      ["areaName", "Area"],
                      ["cityName", "City"],
                      ["stateName", "State"],
                      ["countryName", "Country"],
                    ].map(([field, label]) => (
                      <FloatingLabelInput key={field} id={`salon-${field}`} label={label} value={newSalon[field] ?? ""} onChange={(e) => dispatch(setNewSalonField({ field, value: e.target.value }))} />
                    ))}
                  </div>
                  <p className="flex items-start gap-2 rounded-xl bg-card/70 p-3 text-caption text-ink-neutral">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    <span>{buildSalonAddress(newSalon) || "Address preview"}</span>
                  </p>
                  <ButtonLoadingMorph icon={Plus} state={salonAction.state} loadingLabel="Creating…" successLabel="Created" onClick={() => salonAction.run(createSalon)}>
                    Create salon
                  </ButtonLoadingMorph>
                </div>
              </div>
            </Section>

            <Section index={5} id="online" icon={Globe} title="Online" description="Only filled links show, each starting https://" edited={editedSections.has("online")} complete={sectionComplete(SECTIONS[5])}>
              <div className="grid gap-3 md:grid-cols-2">
                {input("website", "Website", { type: "url", icon: Globe })}
                {input("instagram", "Instagram", { type: "url", icon: Instagram })}
                {input("facebook", "Facebook", { type: "url", icon: Facebook })}
                {input("youtube", "YouTube", { type: "url", icon: Youtube })}
                {input("x", "X (Twitter)", { type: "url", icon: Link2 })}
              </div>
            </Section>

            <Section index={6} id="policies" icon={ScrollText} title="Policies" description="The assistant quotes these. Refunds follow booking rules." edited={editedSections.has("policies")} complete={sectionComplete(SECTIONS[6])}>
              <div className="grid gap-3">
                {area("paymentPolicy", "Payments", 1500)}
                {area("lateArrivalPolicy", "Late arrival", 1500)}
                {area("generalPolicy", "Other policies", 3000)}
              </div>
            </Section>

            <Section index={7} id="faq" icon={HelpCircle} title={`FAQ (${profile.faq.length})`} description="The assistant answers these word for word" edited={editedSections.has("faq")} complete={sectionComplete(SECTIONS[7])}>
              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {profile.faq.map((item, index) => (
                    <motion.div key={faqIds[index] ?? index} layout={!reduce} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={spring.soft} className="space-y-2 rounded-2xl bg-muted/40 p-3 ring-1 ring-inset ring-border/60">
                      <div className="flex items-start gap-2">
                        <span className="mt-4 grid size-6 shrink-0 place-items-center rounded-full bg-portal/12 text-[11px] font-bold text-portal">{index + 1}</span>
                        <FloatingLabelInput label="Question" maxLength={300} value={item.question} onChange={(e) => setFaq(index, "question", e.target.value)} />
                        <IconButton
                          icon={Trash2}
                          label={`Remove question ${index + 1}`}
                          className="mt-1.5 text-ink-destructive"
                          onClick={() => {
                            setProfile((current) => ({ ...current, faq: current.faq.filter((_, i) => i !== index) }));
                            setFaqIds((ids) => ids.filter((_, i) => i !== index));
                          }}
                        />
                      </div>
                      <FloatingLabelInput as="textarea" label="Answer" maxLength={1500} value={item.answer} onChange={(e) => setFaq(index, "answer", e.target.value)} inputClassName="min-h-20" />
                    </motion.div>
                  ))}
                </AnimatePresence>
                {!profile.faq.length ? <EmptyState variant="row" illustration="search" title="No questions yet" description="Answers you add here help customers and the assistant." /> : null}
                <ButtonLoadingMorph
                  variant="outline"
                  icon={Plus}
                  disabled={profile.faq.length >= 25}
                  onClick={() => {
                    setProfile((current) => ({ ...current, faq: [...current.faq, { question: "", answer: "" }] }));
                    setFaqIds((ids) => [...ids, newId()]);
                  }}
                >
                  Add question
                </ButtonLoadingMorph>
              </div>
            </Section>

            <Section index={8} id="legal" icon={ShieldCheck} title="Legal pages" description="Privacy and Terms at /privacy and /terms, saved on their own" complete={sectionComplete(SECTIONS[8])}>
              <LegalDocumentsEditor onDirtyChange={setLegalDirty} saveRef={legalSaveRef} />
            </Section>
          </div>

          {/* Right rail: completeness, live preview, AI assistants */}
          <aside className="space-y-4 lg:col-span-2 xl:sticky xl:top-[calc(var(--topbar-h)+1rem)] xl:col-span-1 xl:self-start">
            <div className="surface-card flex items-center gap-4 rounded-card p-4">
              <ProgressRing value={completeness} size={80} label="Profile completeness" />
              <div className="min-w-0">
                <p className="section-title">Profile</p>
                <p className="text-caption text-ink-neutral">{completeness === 100 ? "All filled in" : "Fuller = better answers"}</p>
                {!dirty && meta.updatedAt ? <p className="mt-1 text-[11px] text-ink-neutral">Saved {dateTimeOf(meta.updatedAt)}</p> : null}
              </div>
            </div>

            <div className="surface-card rounded-card p-4">
              <p className="mb-3 text-micro font-semibold text-ink-neutral">Footer preview</p>
              <div className="space-y-2 rounded-2xl bg-foreground p-4 text-sm text-background">
                <p className="font-display text-base font-semibold">{profile.businessName || "Your salon"}</p>
                {profile.tagline ? <p className="text-xs opacity-80">{profile.tagline}</p> : null}
                <div className="space-y-1 pt-1 text-xs opacity-90">
                  {address ? (
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden /> {address}
                    </p>
                  ) : null}
                  {profile.phone ? (
                    <p className="flex items-center gap-1.5">
                      <Phone className="size-3" aria-hidden /> {profile.phone}
                    </p>
                  ) : null}
                  {profile.supportEmail ? (
                    <p className="flex items-center gap-1.5">
                      <Mail className="size-3" aria-hidden /> {profile.supportEmail}
                    </p>
                  ) : null}
                </div>
                {links.length ? (
                  <p className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    {links.map((l) => (
                      <span key={l} className="rounded-full bg-background/15 px-2 py-0.5">
                        {l}
                      </span>
                    ))}
                  </p>
                ) : null}
                {!address && !profile.phone && !profile.supportEmail && !links.length ? <p className="text-xs opacity-70">Add contact details</p> : null}
              </div>
            </div>

            <AdminInsightsPanel />
          </aside>

          {/* Save bar: only when there is something to save; above the phone tab bar */}
          <AnimatePresence>
            {dirty || saving ? (
              <motion.div
                initial={{ y: 80, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 80, opacity: 0 }}
                transition={spring.sheet}
                className="glass-strong fixed inset-x-3 bottom-[calc(var(--tabbar-h)+var(--safe-bottom)+0.75rem)] z-sticky mx-auto flex max-w-xl items-center justify-between gap-2 rounded-sheet p-2.5 pl-4 shadow-float pointer-coarse:backdrop-blur-none lg:bottom-6 lg:left-[calc(var(--sidebar-w)+1rem)]"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                  <span className={cn("size-2 shrink-0 rounded-full", invalid ? "bg-destructive" : "bg-warning")} aria-hidden /> {invalid ? (
                    <button type="button" className="underline-offset-2 hover:underline" onClick={() => { const first = SECTIONS.find((sec) => errorSections.has(sec.id)); if (first) goTo(first.id); }}>
                      Fix {Object.keys(errors).length} {Object.keys(errors).length === 1 ? "field" : "fields"}
                    </button>
                  ) : (
                    <span className="tabular-nums">{editedSections.size || 1} {editedSections.size === 1 || !editedSections.size ? "section" : "sections"} changed</span>
                  )}
                </span>
                <div className="flex gap-2">
                  <ButtonLoadingMorph variant="ghost" icon={Undo2} disabled={saving} onClick={discard}>
                    Discard
                  </ButtonLoadingMorph>
                  <ButtonLoadingMorph type="submit" icon={Save} state={saveAction.state} loadingLabel="Saving…" successLabel="Saved" errorLabel="Check fields">
                    Save
                  </ButtonLoadingMorph>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </form>
      ) : null}
      {guardSheet}
    </AdminLayout>
  );
}
