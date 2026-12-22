"use client";
import { AnimatePresence, motion } from "motion/react";
import { Clock, Eye, EyeSlash as EyeOff, Images, Stack as Layers, PencilSimple as Pencil, Plus, Scissors, MagnifyingGlass as Search, X } from "@phosphor-icons/react";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { ButtonLoadingMorph, ErrorState, IconButton, StatCard } from "@/components/kit";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { ServiceEditorDrawer } from "@/admin/components/service-editor-drawer";
import { SkeletonList } from "@/components/motion/skeleton-shimmer";
import { Switch } from "@/admin/components/switch";
import { apiJson } from "@/lib/api-json";
import { formatDuration, formatMoney } from "@/lib/format";
import { notify } from "@/lib/notify";
import { serviceImages } from "@/lib/service-details";
import { iconForAudience, iconForCategory, iconForService } from "@/lib/service-icons";
import { serviceImageUrl } from "@/lib/service-image";
import { cn } from "@/lib/utils";
import { fetchAdminServices, updateAdminServiceAsync } from "@/store/admin-portal-slice";
import { AdminLayout } from "../portal/admin-layout";

export const AUDIENCE_LABEL = { MEN: "Men", WOMEN: "Women", UNISEX: "Unisex", BOY: "Boy", GIRL: "Girl" };
const AUDIENCE_FILTERS = [
  { value: "ALL", label: "Everyone" },
  { value: "WOMEN", label: "Women", icon: iconForAudience("WOMEN") },
  { value: "MEN", label: "Men", icon: iconForAudience("MEN") },
  { value: "KIDS", label: "Kids", icon: iconForAudience("KIDS") },
  { value: "UNISEX", label: "Unisex", icon: iconForAudience("UNISEX") },
];
/** What the stat strip filters to: every service, only live ones, hidden ones, or those without a photo. */
const SHOW_LABEL = { LIVE: "Live only", HIDDEN: "Hidden only", NOPHOTO: "Without a photo" };
const prettyCategory = (c) => c.charAt(0) + c.slice(1).toLowerCase();
const isKids = (g) => g === "BOY" || g === "GIRL";
const categoryOf = (service) => `${service.category ?? "GENERAL"}`.trim().toUpperCase() || "GENERAL";

/** Square thumbnail: the first photo (shimmer while loading) or the service's icon. */
function Thumb({ service }) {
  const [state, setState] = useState("loading");
  const src = serviceImageUrl(serviceImages(service)[0], 160, 160);
  const Icon = iconForService(service);
  if (!src || state === "error") {
    return (
      <span className="grid size-full place-items-center bg-portal/10 text-portal">
        <Icon className="size-6" aria-hidden />
      </span>
    );
  }
  return (
    <>
      {state === "loading" ? <span aria-hidden className="kit-shimmer absolute inset-0" /> : null}
      <img src={src} alt="" loading="lazy" decoding="async" onLoad={() => setState("ready")} onError={() => setState("error")} className={cn("size-full object-cover transition-opacity duration-500", state === "ready" ? "opacity-100" : "opacity-0")} />
    </>
  );
}

/**
 * One service as a management row: thumbnail, name with category and details, price, the live
 * switch and edit. The whole row opens the editor; the switch and button sit above that target.
 */
const ServiceCard = memo(function ServiceCard({ service, index, onEdit, onToggle }) {
  const photos = serviceImages(service).length;
  const price = Number(service.basePrice ?? 0);
  const member = service.memberPrice == null || service.memberPrice === "" ? null : Number(service.memberPrice);
  const variants = Array.isArray(service.variants) ? service.variants.length : 0;
  const AudienceIcon = iconForAudience(service.gender);
  const category = categoryOf(service);
  // Plain element + CSS motion: with ~150 services, per-row `layout` springs made the list stall.
  return (
    <article
      style={{ "--enter-delay": `${Math.min(index, 10) * 30}ms` }}
      className={cn("enter-rise cv-auto-row surface-card surface-card-hover group relative flex min-w-0 items-center gap-3.5 rounded-[20px] p-2.5 pr-3 sm:gap-4", !service.isActive && "opacity-70")}
    >
      <button type="button" onClick={() => onEdit(service.id)} aria-label={`Edit ${service.name}`} className="card-hit" />
      <span className="pointer-events-none relative size-16 shrink-0 overflow-hidden rounded-[14px]">
        <Thumb service={service} />
        {photos > 1 ? (
          <span className="absolute right-1 bottom-1 inline-flex items-center gap-0.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
            <Images className="size-2.5" aria-hidden /> {photos}
          </span>
        ) : null}
      </span>

      <div className="pointer-events-none relative min-w-0 flex-1">
        <h3 className="truncate font-sans text-[0.9375rem] font-semibold">{service.name}</h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-caption text-ink-neutral">
          <span className="font-semibold text-foreground tabular-nums sm:hidden">{formatMoney(price)}</span>
          <span className="truncate max-sm:hidden">{category.charAt(0) + category.slice(1).toLowerCase()}</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="size-3.5" aria-hidden /> {formatDuration(service.duration ?? 30)}
          </span>
          <span className="inline-flex items-center gap-1">
            <AudienceIcon className="size-3.5" aria-hidden /> {AUDIENCE_LABEL[service.gender] ?? "Unisex"}
          </span>
          {variants ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Layers className="size-3.5" aria-hidden /> {variants} options
            </span>
          ) : null}
        </p>
      </div>

      <div className="pointer-events-none relative hidden shrink-0 text-right sm:block">
        <p className="text-[1.0625rem] font-semibold tabular-nums">{formatMoney(price)}</p>
        {member != null && member < price ? <p className="text-micro font-semibold text-ink-warning tabular-nums">Members {formatMoney(member)}</p> : null}
      </div>

      <div className="relative z-[1] flex shrink-0 items-center gap-2">
        <span className="flex flex-col items-center gap-0.5">
          <Switch checked={Boolean(service.isActive)} onChange={() => void onToggle(service)} label={service.isActive ? `Hide ${service.name}` : `Show ${service.name}`} />
          <span className={cn("inline-flex items-center gap-1 text-[10.5px] font-semibold", service.isActive ? "text-ink-success" : "text-ink-neutral")}>
            {service.isActive ? <Eye className="size-3" aria-hidden /> : <EyeOff className="size-3" aria-hidden />}
            {service.isActive ? "Live" : "Hidden"}
          </span>
        </span>
        <IconButton icon={Pencil} label={`Edit ${service.name}`} variant="soft" className="max-sm:hidden" onClick={() => onEdit(service.id)} />
      </div>
    </article>
  );
});

export default function AdminServicesPage() {
  const dispatch = useDispatch();
  const [params, setParams] = useSearchParams();
  const { services, appointmentsError } = useSelector((state) => state.adminPortal);
  const [searchText, setSearchText] = useState("");
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [audience, setAudience] = useState("ALL");
  const [show, setShow] = useState("ALL");
  const [aiAvailable, setAiAvailable] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editor, setEditor] = useState({ open: false, serviceId: null });

  useEffect(() => {
    apiJson("/api/admin/agents", { auth: true })
      .then((data) => setAiAvailable(Boolean(data.llmConfigured)))
      .catch(() => setAiAvailable(false));
  }, []);

  const load = async () => {
    const result = await dispatch(fetchAdminServices());
    setLoaded(true);
    setLoadFailed(fetchAdminServices.rejected.match(result));
    if (fetchAdminServices.rejected.match(result)) throw new Error(result.payload);
  };

  // The socket is owned by AdminRealtimeBridge in the frame. Connecting/disconnecting here as well
  // tore the shared socket down every time you left this tab.
  useEffect(() => {
    load().catch(() => {});
  }, [dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep links: ?new=1 opens a blank editor, ?edit=<id> opens that service once it has loaded.
  useEffect(() => {
    const edit = params.get("edit");
    const create = params.get("new");
    if (!create && !(edit && services.some((s) => s.id === edit))) return;
    setEditor({ open: true, serviceId: create ? null : edit });
    setParams((p) => {
      p.delete("edit");
      p.delete("new");
      return p;
    }, { replace: true });
  }, [params, services, setParams]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const service of services) counts[categoryOf(service)] = (counts[categoryOf(service)] ?? 0) + 1;
    return counts;
  }, [services]);

  // Typing stays responsive: the grid re-filters at lower priority than the input.
  const deferredSearch = useDeferredValue(searchText);
  const filteredServices = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return services.filter((service) => {
      if (activeCategory !== "ALL" && categoryOf(service) !== activeCategory) return false;
      if (audience === "KIDS" ? !isKids(service.gender) : audience !== "ALL" && service.gender !== audience) return false;
      if (show === "LIVE" ? !service.isActive : show === "HIDDEN" ? service.isActive : show === "NOPHOTO" && serviceImages(service).length) return false;
      if (!query) return true;
      return `${service.name ?? ""} ${service.category ?? ""} ${service.gender ?? ""}`.toLowerCase().includes(query);
    });
  }, [activeCategory, audience, deferredSearch, services, show]);

  // With no category or search picked, the list reads as a menu: one titled section per category.
  const groups = useMemo(() => {
    if (activeCategory !== "ALL" || deferredSearch.trim()) return [{ key: "flat", services: filteredServices }];
    const map = new Map();
    for (const service of filteredServices) {
      const key = categoryOf(service);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(service);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, list]) => ({ key, title: prettyCategory(key), services: list }));
  }, [activeCategory, deferredSearch, filteredServices]);
  const filtersOn = Boolean(searchText || activeCategory !== "ALL" || audience !== "ALL" || show !== "ALL");

  const editing = editor.serviceId ? services.find((s) => s.id === editor.serviceId) ?? null : null;
  const activeCount = services.filter((s) => s.isActive).length;
  const photoless = services.filter((s) => !serviceImages(s).length).length;

  const toggleActive = useCallback(async (service) => {
    const next = !service.isActive;
    const [cover = "", ...gallery] = serviceImages(service);
    const result = await dispatch(
      updateAdminServiceAsync({
        id: service.id,
        payload: {
          name: service.name,
          category: service.category,
          gender: service.gender,
          basePrice: Number(service.basePrice ?? 0),
          memberPrice: service.memberPrice === "" || service.memberPrice == null ? null : Number(service.memberPrice),
          duration: Number(service.duration || 30),
          description: service.description ?? "",
          image: cover,
          gallery,
          details: service.details ?? {},
          variants: Array.isArray(service.variants) ? service.variants : [],
          isActive: next,
        },
      })
    );
    if (updateAdminServiceAsync.rejected.match(result)) notify.error(result.payload ?? "Could not update service");
    else notify.success(next ? `${service.name} is live` : `${service.name} is hidden`);
  }, [dispatch]);
  const openEditor = useCallback((serviceId) => setEditor({ open: true, serviceId }), []);

  const resetFilters = () => {
    setSearchText("");
    setActiveCategory("ALL");
    setAudience("ALL");
    setShow("ALL");
  };
  const toggleShow = (value) => setShow((current) => (current === value ? "ALL" : value));

  return (
    <AdminLayout
      pageTitle="Services"
      description="Menu, prices and photos"
      actions={
        <ButtonLoadingMorph icon={Plus} onClick={() => setEditor({ open: true, serviceId: null })}>
          Add service
        </ButtonLoadingMorph>
      }
    >
      <div className="space-y-5">
        <div className="stat-strip grid-cols-3">
          <StatCard icon={Scissors} label="Services" value={services.length} tone="primary" loading={!loaded && !services.length} onClick={() => setShow("ALL")} />
          <StatCard icon={Eye} label="Live" value={activeCount} tone="success" loading={!loaded && !services.length} onClick={() => toggleShow("LIVE")} />
          <StatCard icon={Images} label="No photo" value={photoless} tone={photoless ? "warning" : "neutral"} loading={!loaded && !services.length} onClick={photoless ? () => toggleShow("NOPHOTO") : undefined} />
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <label className="relative block min-w-0 lg:w-80">
              <span className="sr-only">Search services</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
              <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Search services" className="h-11 w-full rounded-full bg-card pr-10 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
              <AnimatePresence>
                {searchText ? (
                  <motion.button initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} type="button" aria-label="Clear search" onClick={() => setSearchText("")} className="tap absolute top-1/2 right-3 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-muted">
                    <X className="size-3.5" weight="bold" aria-hidden />
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </label>
            <div className="no-scrollbar -mx-4 min-w-0 overflow-x-auto px-4 lg:mx-0 lg:px-0">
              <FilterTabs label="Who it's for" options={AUDIENCE_FILTERS} value={audience} onChange={setAudience} className="w-max" />
            </div>
          </div>
          <FilterTabs
            label="Category"
            options={[{ value: "ALL", label: "All", count: services.length }, ...Object.entries(categoryCounts).map(([value, count]) => ({ value, label: prettyCategory(value), icon: iconForCategory(value), count }))]}
            value={activeCategory}
            onChange={setActiveCategory}
          />
        </div>

        {services.length ? (
          <div className="flex min-h-9 flex-wrap items-center gap-2 px-1">
            <p className="text-caption font-semibold text-ink-neutral tabular-nums">
              {filtersOn ? `${filteredServices.length} of ${services.length} services` : `${services.length} services`}
            </p>
            {show !== "ALL" ? (
              <button type="button" onClick={() => setShow("ALL")} className="tap inline-flex h-8 items-center gap-1 rounded-full bg-portal/10 px-3 text-caption font-semibold text-ink-primary">
                {SHOW_LABEL[show]} <X className="size-3" weight="bold" aria-hidden />
                <span className="sr-only">, show all</span>
              </button>
            ) : null}
            {show === "ALL" && services.length > activeCount ? (
              <button type="button" onClick={() => setShow("HIDDEN")} className="tap inline-flex h-8 items-center gap-1 rounded-full px-3 text-caption font-semibold text-ink-neutral ring-1 ring-inset ring-border/70 hover:bg-muted">
                <EyeOff className="size-3.5" aria-hidden /> {services.length - activeCount} hidden
              </button>
            ) : null}
            {filtersOn ? (
              <button type="button" onClick={resetFilters} className="tap ml-auto inline-flex h-9 items-center rounded-full px-3 text-caption font-semibold text-ink-primary hover:bg-portal/10">
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {loadFailed && !services.length ? (
          <ErrorState title="Couldn't load services" description={appointmentsError ?? undefined} onRetry={load} />
        ) : !loaded && !services.length ? (
          <SkeletonList rows={6} />
        ) : !filteredServices.length ? (
          <EmptyState
            illustration={services.length ? "search" : "bag"}
            title={services.length ? "No matches" : "No services yet"}
            description={services.length ? "Try another filter." : "Add one to start taking bookings."}
            actionLabel={services.length ? "Clear filters" : "Add service"}
            actionIcon={services.length ? X : Plus}
            onAction={services.length ? resetFilters : () => setEditor({ open: true, serviceId: null })}
          />
        ) : (
          <div className="space-y-6">
            {groups.map((group) => {
              const GroupIcon = group.title ? iconForCategory(group.key) : null;
              return (
                <section key={group.key} aria-label={group.title ?? "Services"}>
                  {group.title ? (
                    <h2 className="mb-2.5 flex items-center gap-2 px-1">
                      <span className="grid size-8 place-items-center rounded-full bg-portal/10 text-portal">
                        <GroupIcon className="size-4" aria-hidden />
                      </span>
                      <span className="section-title">{group.title}</span>
                      <span className="text-caption font-semibold text-ink-neutral tabular-nums">{group.services.length}</span>
                    </h2>
                  ) : null}
                  <div className="grid grid-cols-1 gap-2.5 2xl:grid-cols-2">
                    {group.services.map((service, index) => (
                      <ServiceCard key={service.id} service={service} index={index} onEdit={openEditor} onToggle={toggleActive} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      <ServiceEditorDrawer open={editor.open} onOpenChange={(open) => setEditor((e) => ({ ...e, open }))} service={editing} categories={Object.keys(categoryCounts).filter((c) => c !== "GENERAL")} aiAvailable={aiAvailable} />
    </AdminLayout>
  );
}
