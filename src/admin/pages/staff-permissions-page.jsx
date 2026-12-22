"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, CaretRight as ChevronRight, Key as KeyRound, Scissors, MagnifyingGlass as Search, Warning as TriangleAlert, UsersThree as Users } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector, useStore } from "react-redux";
import { AnimatedTabBar, ButtonLoadingMorph, ErrorState, ProgressRing, StatCard, StatusChip, useAsyncAction } from "@/components/kit";
import { spring } from "@/components/motion";
import { useAuth } from "@/components/auth/auth-provider";
import { AllowedServicesPicker } from "@/admin/components/allowed-services-picker";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SkeletonCards } from "@/admin/components/skeleton";
import { SlideOver } from "@/admin/components/slide-over";
import { Switch } from "@/admin/components/switch";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { iconForAudience } from "@/lib/service-icons";
import { clearEditStaff, fetchAdminDashboardData, setEditFormField, startEditStaff, updateStaffAsync } from "@/store/admin-dashboard-slice";
import { AdminLayout } from "../portal/admin-layout";

const SEGMENTS = [{ value: "ALL", label: "All" }, ...["MEN", "WOMEN", "UNISEX"].map((value) => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase(), icon: iconForAudience(value) }))];
const GENDER_TYPES = SEGMENTS.filter((s) => s.value !== "ALL");

export default function AdminStaffPermissionsPage() {
  const reduce = useReducedMotion();
  const { appUser } = useAuth();
  const dispatch = useDispatch();
  const { staff, servicesCatalog, editId, editForm, loading, error } = useSelector((state) => state.adminDashboard);
  const [searchText, setSearchText] = useState("");
  const [segment, setSegment] = useState("ALL");
  const [activeOnly, setActiveOnly] = useState(true);
  const save = useAsyncAction({ successMs: 700 });

  const stylists = useMemo(() => staff.filter((s) => s.role === "STAFF"), [staff]);
  const filteredStylists = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return stylists.filter((s) => {
      if (activeOnly && !s.isActive) return false;
      if (segment !== "ALL" && `${s.genderType ?? "UNISEX"}`.toUpperCase() !== segment) return false;
      return !q || `${s.name ?? ""} ${s.email ?? ""} ${s.phone ?? ""}`.toLowerCase().includes(q);
    });
  }, [activeOnly, searchText, segment, stylists]);

  const totalServices = servicesCatalog.length;
  const [busyId, setBusyId] = useState(null);
  const busyRef = useRef(false);
  const store = useStore();
  // Service groups (category → ids): each one is a toggle per stylist.
  const categories = useMemo(() => {
    const map = new Map();
    for (const svc of servicesCatalog) {
      const c = `${svc.category ?? ""}`.trim() || "General";
      map.set(c, [...(map.get(c) ?? []), svc.id]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [servicesCatalog]);
  const unassigned = stylists.filter((s) => s.isActive && !(s.allowedServiceIds ?? []).length).length;

  useEffect(() => {
    if (appUser?.role !== "ADMIN") return;
    void dispatch(fetchAdminDashboardData());
  }, [appUser?.role, dispatch]);

  const selected = Array.isArray(editForm.allowedServiceIds) ? editForm.allowedServiceIds : [];
  const editing = stylists.find((s) => s.id === editId) ?? null;

  async function saveEdit() {
    if (!editId) return;
    const result = await dispatch(updateStaffAsync({ id: editId, payload: editForm }));
    if (updateStaffAsync.rejected.match(result)) {
      notify.error(result.payload ?? "Update failed");
      throw new Error("update failed");
    }
    notify.success("Permissions saved");
    setTimeout(() => dispatch(clearEditStaff()), 600);
    void dispatch(fetchAdminDashboardData());
  }

  // Same payload the editor sends (see startEditStaff), with one group added or removed.
  async function saveServices(s, ids) {
    const payload = {
      name: s.name ?? "",
      email: s.email ?? "",
      phone: s.phone ?? "",
      role: s.role === "RECEPTIONIST" ? "RECEPTIONIST" : "STAFF",
      genderType: s.genderType ?? "UNISEX",
      allowedServiceIds: ids,
      workingHours: s.workingHours ?? {},
      isActive: s.isActive ?? true,
    };
    const result = await dispatch(updateStaffAsync({ id: s.id, payload }));
    if (updateStaffAsync.rejected.match(result)) throw new Error(result.payload ?? "Update failed");
    await dispatch(fetchAdminDashboardData());
  }

  /**
   * Adds or removes `changed` on top of the stylist's latest saved services (read from the store at
   * call time, not from the render that made the toast), so an Undo puts back only its own group
   * and keeps any toggle made since. One save at a time: the ref also covers Undo from a toast.
   */
  async function applyGroup(stylistId, changed, add) {
    if (busyRef.current) {
      notify.warning("Wait for the last change to save");
      return false;
    }
    const latest = store.getState().adminDashboard.staff.find((x) => x.id === stylistId);
    if (!latest) return false;
    const current = Array.isArray(latest.allowedServiceIds) ? latest.allowedServiceIds : [];
    const next = add ? Array.from(new Set([...current, ...changed])) : current.filter((id) => !changed.includes(id));
    busyRef.current = true;
    setBusyId(stylistId);
    try {
      await saveServices(latest, next);
      return true;
    } catch (e) {
      notify.error(e);
      return false;
    } finally {
      busyRef.current = false;
      setBusyId(null);
    }
  }

  async function toggleCategory(s, category, ids, all) {
    const before = Array.isArray(s.allowedServiceIds) ? s.allowedServiceIds : [];
    // Only the ids this tap actually changes, so Undo reverses exactly those.
    const changed = all ? ids.filter((id) => before.includes(id)) : ids.filter((id) => !before.includes(id));
    if (!(await applyGroup(s.id, changed, !all))) return;
    notify.message(all ? `${category} removed for ${s.name}` : `${s.name} can do all ${category}`, {
      action: { label: "Undo", onClick: () => void applyGroup(s.id, changed, all) },
    });
  }

  if (!appUser || appUser.role !== "ADMIN") {
    return (
      <AdminLayout pageTitle="Permissions">
        <EmptyState illustration="search" title="Admins only" />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout pageTitle="Permissions" description="Tap a service group to allow or remove it">
      <div className="space-y-5">
        <div className="stat-strip grid-cols-3">
          <StatCard icon={Users} label="Stylists" value={stylists.length} tone="primary" loading={loading && !staff.length} />
          <StatCard icon={Scissors} label="Services" value={totalServices} tone="info" loading={loading && !staff.length} />
          <StatCard icon={TriangleAlert} label="Unbookable" value={unassigned} tone={unassigned ? "warning" : "neutral"} loading={loading && !staff.length} />
        </div>

        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 lg:w-80">
            <span className="sr-only">Search stylists</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Name, email or phone" className="h-11 w-full rounded-control bg-card pr-3 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
          </label>
          <FilterTabs label="Stylist type" options={SEGMENTS} value={segment} onChange={setSegment} />
          <label className="flex items-center gap-2.5 text-sm font-semibold lg:ml-auto">
            <Switch checked={activeOnly} onChange={setActiveOnly} label="Active stylists only" />
            Active only
          </label>
        </div>

        {error && !staff.length ? (
          <ErrorState title="Couldn't load stylists" description={error} onRetry={() => dispatch(fetchAdminDashboardData()).unwrap()} />
        ) : loading && !stylists.length ? (
          <SkeletonCards count={3} />
        ) : !filteredStylists.length ? (
          <EmptyState illustration="search" icon={KeyRound} title="No stylists here" description="Try another filter." />
        ) : (
          <ul className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filteredStylists.map((s, index) => {
                const allowed = new Set(s.allowedServiceIds ?? []);
                const count = allowed.size;
                const type = `${s.genderType ?? "UNISEX"}`;
                return (
                  <motion.li key={s.id} layout={!reduce} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ ...spring.soft, delay: Math.min(index, 10) * 0.04 }} className="surface-card rounded-card p-4">
                    <button
                      type="button"
                      onClick={() => dispatch(startEditStaff(s))}
                      className="group -m-2 flex w-[calc(100%+1rem)] min-h-11 items-center gap-3 rounded-2xl p-2 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-portal"
                    >
                      <ProgressRing value={count} max={Math.max(1, totalServices)} size={52} stroke={5} tone={s.isActive && !count ? "warning" : "portal"} label={`${s.name}: ${count} of ${totalServices} services`} showValue={false}>
                        <AvatarBadge name={s.name} size="sm" />
                      </ProgressRing>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-semibold">{s.name}</span>
                          <StatusChip status={s.isActive ? "ACTIVE" : "INACTIVE"} size="sm" iconOnly />
                        </span>
                        <span className="block text-caption text-ink-neutral">
                          <span className="tabular-nums">{count}</span> of <span className="tabular-nums">{totalServices}</span> services, {type.charAt(0) + type.slice(1).toLowerCase()}
                        </span>
                        {s.isActive && !count ? <span className="mt-0.5 block text-[11px] font-semibold text-ink-warning">Can't be booked yet</span> : null}
                      </span>
                      <span className="hidden text-caption font-semibold text-portal sm:inline">Edit</span>
                      <ChevronRight className="size-4 shrink-0 text-ink-neutral transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </button>
                    {categories.length ? (
                      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`${s.name}'s service groups`}>
                        {categories.map(([category, ids]) => {
                          const have = ids.filter((id) => allowed.has(id)).length;
                          const all = have === ids.length;
                          const some = have > 0 && !all;
                          return (
                            <button
                              key={category}
                              type="button"
                              aria-pressed={all ? "true" : some ? "mixed" : "false"}
                              disabled={busyId === s.id}
                              onClick={() => void toggleCategory(s, category, ids, all)}
                              title={all ? `Remove all ${category}` : `Allow all ${category}`}
                              className={cn(
                                "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-caption font-semibold ring-1 ring-inset transition-colors disabled:opacity-60 sm:min-h-9",
                                all ? "bg-portal text-portal-foreground ring-portal" : some ? "bg-portal/12 text-portal ring-portal/30" : "bg-card text-ink-neutral ring-border/70 hover:bg-muted"
                              )}
                            >
                              {all ? <Check className="size-3.5" weight="bold" aria-hidden /> : null}
                              {category}
                              <span className="tabular-nums opacity-80">{have}/{ids.length}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <SlideOver
        open={Boolean(editId)}
        onOpenChange={(open) => !open && dispatch(clearEditStaff())}
        title={editing ? editing.name : "Stylist"}
        description={`${selected.length} of ${totalServices} services`}
        icon={KeyRound}
        footer={
          <ButtonLoadingMorph icon={Check} state={save.state} loadingLabel="Saving…" successLabel="Saved" onClick={() => save.run(saveEdit)}>
            Save
          </ButtonLoadingMorph>
        }
      >
        <div className="space-y-4">
          <AnimatedTabBar fullWidth label="Stylist type" items={GENDER_TYPES} value={editForm.genderType ?? "UNISEX"} onChange={(value) => dispatch(setEditFormField({ field: "genderType", value }))} />
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/60 p-3">
            <span className="text-sm font-semibold">{editForm.isActive ? "Bookable" : "Hidden from booking"}</span>
            <Switch checked={Boolean(editForm.isActive)} onChange={(value) => dispatch(setEditFormField({ field: "isActive", value }))} label="Stylist active" />
          </div>
          <AllowedServicesPicker services={servicesCatalog} selected={selected} onChange={(ids) => dispatch(setEditFormField({ field: "allowedServiceIds", value: Array.from(new Set(ids)) }))} />
        </div>
      </SlideOver>
    </AdminLayout>
  );
}
