"use client";

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Baby, Clock, Images, Layers, Search, Sparkles, User, UserRound, Users, X } from "lucide-react";
import { memo, useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { ServicePhotoViewer } from "@/components/services/service-photo-viewer";
import { imagesForVariant, photoAudience } from "@/lib/service-details";
import { serviceImageUrl } from "@/lib/service-image";
import { defaultVariantName, formatRupees, resolveServicePrice, serviceVariants } from "@/lib/service-pricing";
import { iconForCategory } from "@/lib/service-icons";
import { cn } from "@/lib/utils";
import { haptic, spring } from "@/components/motion/presets";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { EmptyState } from "@/components/kit/empty-state";
import { UserCartToggle } from "@/components/kit-extra/user-cart-toggle";

// Category icons live in one shared map (src/lib/service-icons.js); re-exported for existing imports.
export { iconForCategory };

/**
 * Audience filters. These are driven by each service's `gender` field from the catalog API
 * (WOMEN | MEN | UNISEX | BOY | GIRL); a filter only shows when at least one service matches it,
 * so a catalog without that data simply shows no audience row. To add an audience, add it here and
 * to `matchesAudience` (and to AUDIENCE_LABEL in lib/service-pricing.js for the details sheet).
 */
const AUDIENCES = [
  { value: "ALL", label: "All", icon: Users },
  { value: "WOMEN", label: "Women", icon: UserRound },
  { value: "MEN", label: "Men", icon: User },
  { value: "UNISEX", label: "Unisex", icon: Users },
  { value: "CHILDREN", label: "Kids", icon: Baby },
];
const CHILD_FILTERS = [
  { value: "ALL", label: "All kids" },
  { value: "BOY", label: "Boy" },
  { value: "GIRL", label: "Girl" },
];
const KIDS_CATEGORY = "KIDS GROOMING";

const normalize = (value, fallback) => `${value ?? fallback}`.trim().toUpperCase() || fallback;
const titleCase = (value) =>
  value
    .toLowerCase()
    .replace(/(^|[\s&(/-])([a-z])/g, (_, lead, char) => `${lead}${char.toUpperCase()}`)
    .replace(/'S\b/g, "'s");

/** Kids combine child-specific and shared kids services. Reception can include shared adult services. */
function matchesAudience(service, audience, child, includeShared = false) {
  const value = normalize(service.gender, "UNISEX");
  if (audience === "ALL") return true;
  if (audience === "UNISEX") return value === "UNISEX" && normalize(service.category, "GENERAL") !== KIDS_CATEGORY;
  if (audience !== "CHILDREN") return value === audience || (includeShared && matchesAudience(service, "UNISEX", child));
  const forBothKids = normalize(service.category, "GENERAL") === KIDS_CATEGORY && value === "UNISEX";
  if (child === "BOY") return value === "BOY" || forBothKids;
  if (child === "GIRL") return value === "GIRL" || forBothKids;
  return value === "BOY" || value === "GIRL" || forBothKids;
}

/** Price after the live offer for one service, in the customer's chosen option and plan. */
export function servicePriceView(service, priced, variantName, membershipSegment) {
  const resolved = resolveServicePrice(service, variantName, membershipSegment);
  const original = resolved.price;
  const percent = Number(priced?.appliedPercent) > 0 ? Number(priced.appliedPercent) : 0;
  const final = Math.max(0, Math.round(original * (1 - percent / 100) * 100) / 100);
  const duration = Number(resolved.variant?.duration) > 0 ? resolved.variant.duration : service.duration;
  return { ...resolved, original, final, percent, duration };
}

function FilterChip({ active, onClick, icon: Icon, children, layoutGroup }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      onClick={() => {
        haptic("tap");
        onClick();
      }}
      aria-pressed={active}
      className={cn(
        "relative flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors",
        active ? "text-portal-foreground" : "surface-card text-foreground/85 hover:text-foreground"
      )}
    >
      {active ? <motion.span layoutId={`${layoutGroup}-pill`} className="absolute inset-0 rounded-full bg-portal" transition={reduce ? { duration: 0 } : spring.snappy} /> : null}
      {Icon ? <Icon className="relative hidden size-4 sm:block" aria-hidden /> : null}
      <span className="relative">{children}</span>
    </button>
  );
}

/** Audience as one segmented control (a sunken well with a sliding pill), so it reads apart from the category chips. */
function Segmented({ items, value, onChange, label, layoutGroup }) {
  const reduce = useReducedMotion();
  return (
    <div role="radiogroup" aria-label={label} className="surface-well inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full p-1 no-scrollbar">
      {items.map((item) => {
        const active = item.value === value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              haptic("tap");
              onChange(item.value);
            }}
            className={cn("relative flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold transition-colors sm:px-4", active ? "text-foreground" : "text-ink-neutral hover:text-foreground")}
          >
            {active ? <motion.span layoutId={`${layoutGroup}-seg`} className="absolute inset-0 rounded-full bg-card shadow-[0_0_0_1px_hsl(var(--hairline)),0_2px_8px_-2px_hsl(var(--shadow-color)/0.18)]" transition={reduce ? { duration: 0 } : spring.snappy} /> : null}
            {Icon ? <Icon className="relative hidden size-4 sm:block" aria-hidden /> : null}
            <span className="relative">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * One line of the salon menu: a small photo (opens the viewer) or the category icon, the name with
 * duration and offer, the price, and the add control. Shares a layoutId with the details dialog.
 */
const ServiceRow = memo(function ServiceRow({ service, selected, priced, variant, membershipSegment, audience, hidden, onToggle, onSelectVariant, onOpenDetails, onOpenPhotos, index, text }) {
  const reduce = useReducedMotion();
  const Icon = iconForCategory(service.category ?? "");
  const variants = serviceVariants(service);
  const view = servicePriceView(service, priced, variant, membershipSegment);
  const hasOffer = view.final < view.original;
  const showMemberHint = view.memberPrice != null && view.memberPrice < view.listPrice && view.price === view.listPrice;
  // The chosen option's photo leads, so switching option switches the thumbnail.
  const images = imagesForVariant(service, view.variant?.name, audience);
  const photoCount = images.length;
  const [brokenUrl, setBrokenUrl] = useState("");
  const image = images[0];
  const showPhoto = Boolean(image) && brokenUrl !== image;

  return (
    <li style={{ "--enter-delay": `${Math.min(index, 10) * 30}ms` }} className="enter-rise -m-1 min-w-0 p-1 [contain-intrinsic-size:auto_96px] [content-visibility:auto]">
      <motion.div
        layoutId={reduce ? undefined : `service-card-${service.id}`}
        style={{ visibility: hidden ? "hidden" : "visible", borderRadius: 20 }}
        className={cn(
          "group relative flex h-full items-center gap-3 p-2.5 pr-3 transition-[box-shadow,background-color] duration-300",
          selected ? "cursor-pointer bg-portal/[0.06] shadow-[inset_0_0_0_2px_hsl(var(--portal-accent))]" : "surface-card surface-card-hover"
        )}
      >
        {showPhoto ? (
          <button
            type="button"
            onClick={() => onOpenPhotos(service.id)}
            aria-label={`${service.name}: view ${photoCount === 1 ? "photo" : `${photoCount} photos`} full screen`}
            className="relative z-[1] size-16 shrink-0 cursor-zoom-in overflow-hidden rounded-[14px] bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <img
              src={serviceImageUrl(image, 160, 160)}
              alt=""
              loading={index < 8 ? "eager" : "lazy"}
              decoding="async"
              onError={() => setBrokenUrl(image)}
              className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
            {photoCount > 1 ? (
              <span className="absolute right-1 bottom-1 flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                <Images className="size-2.5" aria-hidden /> {photoCount}
              </span>
            ) : null}
          </button>
        ) : (
          <span aria-hidden className={cn("grid size-16 shrink-0 place-items-center rounded-[14px] transition-colors", selected ? "bg-portal text-portal-foreground" : "bg-portal/10 text-portal")}>
            <Icon className="size-6" />
          </span>
        )}

        {/* Opens the details (or, where there is no details view, adds/removes the service). */}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <button
            type="button"
            onClick={() => (onOpenDetails ? onOpenDetails(service.id, audience) : onToggle(service.id, !selected))}
            aria-label={onOpenDetails ? `${service.name}: view details` : `${selected ? "Remove" : "Add"} ${service.name}`} className="min-w-0 text-left outline-none after:absolute after:inset-0 after:rounded-[20px] after:content-[''] focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50">
            <span className="line-clamp-2 text-[0.9375rem] leading-snug font-semibold">{service.name}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-display text-[1.0625rem] leading-none tabular-nums">{formatRupees(view.final)}</span>
              {hasOffer ? <span className="text-caption text-ink-neutral line-through">{formatRupees(view.original)}</span> : null}
              {hasOffer && view.percent ? <span className="rounded-full bg-success/12 px-1.5 py-0.5 text-[10.5px] leading-none font-bold text-ink-success">−{view.percent.toFixed(0)}%</span> : null}
              <span className="inline-flex items-center gap-1 text-caption text-ink-neutral">
                <Clock className="size-3" aria-hidden /> {view.duration} min
              </span>
            </span>
            {showMemberHint ? <span className="mt-0.5 block text-micro font-semibold text-ink-success">Members {formatRupees(view.memberPrice)}</span> : null}
          </button>
          {variants.length ? (
            <label className="relative z-[1] flex max-w-60 items-center">
              <span className="sr-only">{service.name}: choose an option</span>
              <select
                value={view.variant?.name ?? ""}
                onChange={(e) => onSelectVariant(service.id, e.target.value)}
                className="surface-well h-11 w-full min-w-0 rounded-full px-4 text-sm font-semibold text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {variants.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} ({formatRupees(resolveServicePrice({ ...service, variants: [item] }, item.name, membershipSegment).price)})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <UserCartToggle
          added={selected}
          onChange={(next) => onToggle(service.id, next)}
          label={service.name}
          showText={Boolean(text)}
          addLabel={text?.("Add", "యాడ్")}
          addedLabel={text?.("Added", "యాడ్ అయింది")}
          className={cn("z-[1]", text && "h-12 min-w-14 flex-col gap-0.5 px-1.5 text-[11px]")}
        />
      </motion.div>
    </li>
  );
});

/**
 * Customer service catalog: search, category and audience chips, a photo grid with an animated
 * add/remove control per card. Cards share a layoutId with the details dialog (desktop) so opening
 * details expands the card in place; `expandedId` hides the source card while it is expanded.
 */
export function CustomerServicePicker({ services, loading, selectedIds, pricedServices, variantSelections, membershipSegment, expandedId, onToggle, onSelectVariant, onOpenDetails, defaultAudience = "ALL", includeShared = false, stickyFilters = false, text: customerText }) {
  const text = customerText ?? ((en) => en);
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  // `defaultAudience` (WOMEN | MEN | ALL): reception presets it from the walk-in's gender.
  const [audience, setAudience] = useState(defaultAudience);
  const [child, setChild] = useState("ALL");
  // Options picked on cards that are not in the booking yet; the booking's own choice wins once added.
  const [localChoice, setLocalChoice] = useState({});
  // One viewer for the whole grid. The id outlives `open` so the photos stay up during the fade-out.
  const [photoViewer, setPhotoViewer] = useState({ serviceId: null, open: false });
  const openPhotos = useCallback((serviceId) => setPhotoViewer({ serviceId, open: true }), []);
  const closePhotos = useCallback(() => setPhotoViewer((current) => ({ ...current, open: false })), []);
  const viewerService = photoViewer.serviceId ? services.find((item) => item.id === photoViewer.serviceId) : null;
  const deferredQuery = useDeferredValue(query);
  const chipsRef = useRef(null);
  const listRef = useRef(null);
  // With sticky chips, picking a category deep in the menu jumps back to the top of that list.
  const pickCategory = (key) => {
    setCategory(key);
    if (!stickyFilters || !chipsRef.current || !listRef.current) return;
    const stuck = chipsRef.current.getBoundingClientRect().top < listRef.current.getBoundingClientRect().top - chipsRef.current.offsetHeight - 24;
    if (stuck || listRef.current.getBoundingClientRect().top < 0) listRef.current.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const pricedById = useMemo(() => new Map((pricedServices ?? []).map((item) => [item.serviceId, item])), [pricedServices]);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);

  const matchingAudience = useMemo(() => services.filter((service) => matchesAudience(service, audience, child, includeShared)), [services, audience, child, includeShared]);
  const categories = useMemo(() => {
    const counts = new Map();
    for (const service of matchingAudience) {
      const key = normalize(service.category, "GENERAL");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [matchingAudience]);

  // Only offer audience filters the data can answer.
  const audiences = useMemo(() => {
    const available = AUDIENCES.filter((a) => a.value === "ALL" || services.some((s) => matchesAudience(s, a.value, "ALL", includeShared)));
    return available.length > 1 && services.some((s) => s.gender) ? available : [];
  }, [services, includeShared]);

  const visible = useMemo(() => {
    const text = deferredQuery.trim().toLowerCase();
    return matchingAudience.filter((service) => {
      if (category !== "ALL" && normalize(service.category, "GENERAL") !== category) return false;
      return !text || `${service.name} ${service.category} ${service.description ?? ""}`.toLowerCase().includes(text);
    });
  }, [category, deferredQuery, matchingAudience]);

  // "All" with no search reads as a salon menu: one titled section per category, in catalog order.
  const groups = useMemo(() => {
    if (category !== "ALL" || deferredQuery.trim()) return [{ key: "flat", title: null, items: visible }];
    const byKey = new Map();
    for (const service of visible) {
      const key = normalize(service.category, "GENERAL");
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(service);
    }
    return [...byKey.entries()].map(([key, items]) => ({ key, title: titleCase(key), items }));
  }, [category, deferredQuery, visible]);

  const variantFor = (service) => variantSelections?.[service.id] ?? localChoice[service.id] ?? "";
  const handleSelectVariant = (serviceId, name) => {
    setLocalChoice((current) => ({ ...current, [serviceId]: name }));
    if (selected.has(serviceId)) onSelectVariant?.(serviceId, name);
  };
  const handleToggle = (serviceId, checked) => {
    onToggle(serviceId, checked);
    const service = services.find((item) => item.id === serviceId);
    const chosen = localChoice[serviceId];
    if (checked && chosen && service && chosen !== defaultVariantName(service)) onSelectVariant?.(serviceId, chosen);
  };
  const clearFilters = () => {
    setQuery("");
    setCategory("ALL");
    setAudience("ALL");
    setChild("ALL");
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-neutral" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={customerText ? text("Find a service", "సర్వీస్ వెతకండి") : `Search ${services.length || ""} services`.replace("  ", " ")}
          aria-label={text("Find a service", "సర్వీస్ వెతకండి")}
          className="surface-card h-12 w-full rounded-full pr-12 pl-12 text-base outline-none transition-shadow placeholder:text-ink-neutral focus-visible:shadow-[0_0_0_2px_hsl(var(--portal-accent)/0.5)]"
        />
        <AnimatePresence>
          {query ? (
            <motion.button
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={spring.bouncy}
              type="button"
              aria-label={text("Clear search", "వెతికిన మాట తీసేయండి")}
              onClick={() => setQuery("")}
              className="tap absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-muted"
            >
              <X className="size-4" aria-hidden />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      {audiences.length ? (
        <LayoutGroup id="svc-audience">
          <Segmented
            items={audiences.map((item) => ({ ...item, label: text(item.label, { ALL: "అన్నీ", WOMEN: "మహిళలు", MEN: "పురుషులు", UNISEX: "అందరికీ", CHILDREN: "పిల్లలు" }[item.value]) }))}
            value={audience}
            label={text("Who is it for?", "ఎవరి కోసం?")}
            layoutGroup="svc-audience"
            onChange={(value) => {
              setAudience(value);
              setChild("ALL");
              setCategory("ALL");
            }}
          />
        </LayoutGroup>
      ) : null}

      <AnimatePresence initial={false}>
        {audience === "CHILDREN" ? (
          <motion.div key="kids" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={spring.snappy}>
            <LayoutGroup id="svc-child">
              <div className="flex gap-2" role="group" aria-label="Children's services">
                {CHILD_FILTERS.map((item) => (
                  <FilterChip key={item.value} layoutGroup="svc-child" active={child === item.value} onClick={() => { setChild(item.value); setCategory("ALL"); }}>
                    {text(item.label, { ALL: "పిల్లలందరికీ", BOY: "అబ్బాయిలు", GIRL: "అమ్మాయిలు" }[item.value])}
                  </FilterChip>
                ))}
              </div>
            </LayoutGroup>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {categories.length > 1 ? (
        <LayoutGroup id="svc-category">
          <div
            ref={chipsRef}
            className={cn(
              "no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] py-0.5",
              stickyFilters && "sticky top-[calc(var(--topbar-h)+env(safe-area-inset-top,0px))] z-10 bg-background py-2 shadow-[0_1px_0_hsl(var(--hairline))]"
            )}
            role="group"
            aria-label={text("Categories", "విభాగాలు")}
          >
            <FilterChip layoutGroup="svc-category" active={category === "ALL"} onClick={() => pickCategory("ALL")} icon={Layers}>
              {text("All", "అన్నీ")}
            </FilterChip>
            {categories.map(([key, count]) => (
              <FilterChip key={key} layoutGroup="svc-category" active={category === key} onClick={() => pickCategory(key)} icon={iconForCategory(key)}>
                {titleCase(key)} <span className="opacity-70">{count}</span>
              </FilterChip>
            ))}
          </div>
        </LayoutGroup>
      ) : null}

      {!loading && (!customerText || audience !== "ALL" || category !== "ALL" || Boolean(deferredQuery.trim())) && (
        <div role="status" aria-live="polite" className="text-sm font-medium text-ink-neutral">
          <motion.span key={JSON.stringify([audience, child, category, deferredQuery, visible.length])} className="inline-block" initial={reduce ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
            {text(`${visible.length} ${visible.length === 1 ? "service" : "services"}`, `${visible.length} సర్వీసులు`)}
            {!customerText && (audience === "ALL" ? "" : audience === "UNISEX" ? " for all adults" : ` for ${child === "BOY" ? "boys" : child === "GIRL" ? "girls" : audience === "CHILDREN" ? "kids" : audience.toLowerCase()}`)}
          </motion.span>
        </div>
      )}

      {loading && !services.length ? (
        <ul className="grid gap-2.5 xl:grid-cols-2" aria-label="Loading services">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="surface-card flex items-center gap-3 rounded-[20px] p-2.5 pr-3">
              <SkeletonShimmer className="size-16 shrink-0 rounded-[14px]" />
              <div className="flex-1 space-y-2">
                <SkeletonShimmer className="h-4 w-3/4" />
                <SkeletonShimmer className="h-4 w-1/3" />
              </div>
              <SkeletonShimmer className="size-11 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      ) : visible.length ? (
        <div ref={listRef} className="scroll-mt-[calc(var(--topbar-h)+4.5rem)] space-y-7">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.title ?? "Services"}>
              {group.title ? (
                <h3 className="section-title mb-3 flex items-baseline gap-2">
                  {group.title}
                  <span className="font-sans text-caption font-semibold text-ink-neutral">{group.items.length}</span>
                </h3>
              ) : null}
              <ul className="grid gap-2.5 xl:grid-cols-2">
                {group.items.map((service, index) => (
                  <ServiceRow
                    text={customerText}
                    key={service.id}
                    index={index}
                    service={service}
                    selected={selected.has(service.id)}
                    hidden={expandedId === service.id}
                    priced={pricedById.get(service.id)}
                    variant={variantFor(service)}
                    membershipSegment={membershipSegment}
                    audience={photoAudience(service, audience, child)}
                    onSelectVariant={handleSelectVariant}
                    onToggle={handleToggle}
                    onOpenDetails={onOpenDetails}
                    onOpenPhotos={openPhotos}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          illustration="search"
          title={text("No matching services", "సర్వీసులు కనిపించలేదు")}
          compact
          action={
            <button type="button" onClick={clearFilters} className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold text-portal hover:bg-portal/10">
              <Sparkles className="size-4" aria-hidden /> {customerText ? text("Show all services", "అన్ని సర్వీసులు చూడండి") : "Clear filters"}
            </button>
          }
        />
      )}

      <ServicePhotoViewer
        open={photoViewer.open && Boolean(viewerService)}
        images={viewerService ? imagesForVariant(viewerService, variantFor(viewerService) || defaultVariantName(viewerService), photoAudience(viewerService, audience, child)) : []}
        alt={viewerService?.name ?? ""}
        startIndex={0}
        onClose={closePhotos}
      />
    </div>
  );
}
