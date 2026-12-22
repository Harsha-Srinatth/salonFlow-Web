"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarDots, Check, Star, EnvelopeSimple as Mail, Phone, Plus, Scissors, MagnifyingGlass as Search, Trash as Trash2, UserCircle as UserRound, UserPlus, UsersThree as Users } from "@phosphor-icons/react";
import { ConciergeBell } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatedTabBar, ButtonLoadingMorph, ErrorState, FloatingLabelInput, StatusChip, useAsyncAction } from "@/components/kit";
import { interaction, spring } from "@/components/motion";
import { useAuth } from "@/components/auth/auth-provider";
import { AdminStaffDayChip, DAY_STATE, dayLine, summarizeStaffDay, useTodayBookings } from "@/components/kit-extra/admin-staff-day";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { useConfirm } from "@/admin/components/confirm-dialog";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SkeletonCards } from "@/admin/components/skeleton";
import { SlideOver } from "@/admin/components/slide-over";
import { Switch } from "@/admin/components/switch";
import { AllowedServicesPicker } from "@/admin/components/allowed-services-picker";
import { apiJson } from "@/lib/api-json";
import { formatPhone } from "@/lib/format";
import { notify } from "@/lib/notify";
import { iconForAudience } from "@/lib/service-icons";
import { clearEditStaff, deleteStaffAsync, fetchAdminDashboardData, setEditFormField, startEditStaff, updateStaffAsync } from "@/store/admin-dashboard-slice";
import { AssignTeamRole } from "./create-staff-page";
import { AdminLayout } from "../portal/admin-layout";

const ROLE_FILTERS = [
  { value: "ALL", label: "Everyone", icon: Users },
  { value: "TODAY", label: "Working today", icon: CalendarDots },
  { value: "STAFF", label: "Employees", icon: Scissors },
  { value: "RECEPTIONIST", label: "Reception", icon: ConciergeBell },
];
const ROLE_OPTIONS = ROLE_FILTERS.filter((r) => r.value === "STAFF" || r.value === "RECEPTIONIST");
const GENDER_TYPES = ["UNISEX", "WOMEN", "MEN"].map((value) => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase(), icon: iconForAudience(value) }));
const roleLabel = (role) => (role === "STAFF" ? "Employee" : role === "RECEPTIONIST" ? "Reception" : role);
const ORDER = { busy: 0, next: 1, done: 2, idle: 3, desk: 4, pending: 5, off: 6 };
// Receptionists ("desk") are left out: the API has no reception shifts to say they're in today.
const WORKING = new Set(["busy", "next", "done"]);

export default function AdminTeamPage() {
  const [scores, setScores] = useState({});
  useEffect(() => {
    apiJson("/api/admin/feedback?limit=1", { auth: true })
      .then((res) => setScores(Object.fromEntries((res.summary?.stylists ?? []).map((st) => [st.stylistId, st]))))
      .catch(() => {});
  }, []);
  const reduce = useReducedMotion();
  const { appUser } = useAuth();
  const dispatch = useDispatch();
  const [params, setParams] = useSearchParams();
  const { ask, confirmSheet } = useConfirm();
  const { staff, servicesCatalog, editId, editForm, loading, error } = useSelector((state) => state.adminDashboard);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
  const [adding, setAdding] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const save = useAsyncAction({ successMs: 700 });
  // Today's roster has its own store list, refreshed on realtime booking events (and every 2 min,
  // which also rolls it over at midnight), so the Bookings page's filters can't replace it.
  const { bookings } = useTodayBookings({ enabled: appUser?.role === "ADMIN", pollMs: 120000 });

  useEffect(() => {
    if (appUser?.role !== "ADMIN") return;
    void dispatch(fetchAdminDashboardData());
    const t = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, [appUser?.role, dispatch]);

  // Dashboard / ⌘K deep link: ?new=1 opens "Add a teammate".
  useEffect(() => {
    if (params.get("new") !== "1") return;
    setAdding(true);
    setParams((p) => {
      p.delete("new");
      return p;
    }, { replace: true });
  }, [params, setParams]);

  // ⌘K deep link: ?edit=<staff id>
  useEffect(() => {
    const id = params.get("edit");
    const member = id && staff.find((s) => s.id === id);
    if (!member) return;
    dispatch(startEditStaff(member));
    setParams((p) => {
      p.delete("edit");
      return p;
    }, { replace: true });
  }, [params, staff, dispatch, setParams]);

  const days = useMemo(() => summarizeStaffDay(staff, bookings, nowMs), [staff, bookings, nowMs]);
  const working = staff.filter((s) => WORKING.has(days.get(s.id)?.state)).length;
  const busy = staff.filter((s) => days.get(s.id)?.state === "busy").length;
  const pending = staff.filter((s) => s.accountStatus !== "ACTIVE").length;
  const activeCount = staff.filter((s) => s.role === "STAFF" && s.isActive && s.accountStatus === "ACTIVE").length;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff
      .filter((s) => {
        if (role === "TODAY") {
          if (!WORKING.has(days.get(s.id)?.state)) return false;
        } else if (role !== "ALL" && s.role !== role) return false;
        return !q || `${s.name ?? ""} ${s.email ?? ""} ${s.phone ?? ""}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (ORDER[days.get(a.id)?.state] ?? 9) - (ORDER[days.get(b.id)?.state] ?? 9) || `${a.name}`.localeCompare(`${b.name}`));
  }, [staff, search, role, days]);
  const selected = Array.isArray(editForm.allowedServiceIds) ? editForm.allowedServiceIds : [];
  const member = staff.find((s) => s.id === editId) ?? null;
  const memberDay = member ? days.get(member.id) : null;

  function removeStaff(target) {
    ask({
      title: `Remove team access for ${target.name}?`,
      description: "They lose team access and can still sign in as a customer.",
      confirmLabel: "Slide to remove",
      action: async () => {
        const result = await dispatch(deleteStaffAsync(target.id));
        if (deleteStaffAsync.rejected.match(result)) {
          notify.error(result.payload ?? "Could not remove team access");
          throw new Error("Could not remove team access");
        }
        notify.success(`${target.name} removed`);
        dispatch(clearEditStaff());
      },
    });
  }

  async function saveEdit() {
    if (!editId) return;
    const result = await dispatch(updateStaffAsync({ id: editId, payload: editForm }));
    if (updateStaffAsync.rejected.match(result)) {
      notify.error(result.payload ?? "Update failed");
      throw new Error("update failed");
    }
    notify.success("Saved");
    setTimeout(() => dispatch(clearEditStaff()), 600);
    void dispatch(fetchAdminDashboardData());
  }

  if (!appUser || appUser.role !== "ADMIN") {
    return (
      <AdminLayout pageTitle="Team">
        <EmptyState illustration="search" title="Admins only" />
      </AdminLayout>
    );
  }

  const field = (name) => ({ value: editForm[name] ?? "", onChange: (e) => dispatch(setEditFormField({ field: name, value: e.target.value })) });
  const firstLoad = loading && !staff.length;

  return (
    <AdminLayout pageTitle="Team" description="Who's working today, and everyone's profile">
      <div className="space-y-5">
        <section aria-labelledby="team-today" className="surface-lacquer flex flex-wrap items-end justify-between gap-4 rounded-card p-5 sm:p-6">
          <div className="min-w-0">
            <p className="text-caption text-white/75">Today</p>
            <h2 id="team-today" className="font-display text-2xl tracking-tight text-white sm:text-3xl">
              {firstLoad ? "Loading the team…" : (
                <>
                  <span className="tabular-nums">{working}</span> of <span className="tabular-nums">{activeCount}</span> working
                </>
              )}
            </h2>
            <p className="mt-1 text-sm text-white/80">
              <span className="tabular-nums">{busy}</span> in service now
              {pending ? <>, <span className="tabular-nums">{pending}</span> {pending === 1 ? "invite" : "invites"} pending</> : null}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-neutral-900 shadow-soft transition-transform hover:bg-white/90 active:scale-[0.97]"
          >
            <Plus className="size-4" weight="bold" aria-hidden /> Add teammate
          </button>
        </section>

        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="relative block min-w-0 lg:w-80">
            <span className="sr-only">Search team</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email or phone" className="h-11 w-full rounded-full bg-card pr-3 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal" />
          </label>
          <FilterTabs label="Show" options={ROLE_FILTERS} value={role} onChange={setRole} />
        </div>

        {error && !staff.length ? (
          <ErrorState title="Couldn't load the team" description={error} onRetry={() => dispatch(fetchAdminDashboardData()).unwrap()} />
        ) : firstLoad ? (
          <SkeletonCards count={3} />
        ) : !shown.length ? (
          <EmptyState
            illustration={staff.length ? "search" : "sparkle"}
            title={staff.length ? (role === "TODAY" ? "Nobody booked today" : "No one matches") : "No team yet"}
            description={staff.length ? (role === "TODAY" ? "Bookings for today will show who's in." : "Try another search.") : "Add your first stylist or receptionist."}
            action={staff.length ? undefined : <ButtonLoadingMorph icon={UserPlus} onClick={() => setAdding(true)}>Add teammate</ButtonLoadingMorph>}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {shown.map((m, index) => {
                const day = days.get(m.id);
                const score = scores[m.id];
                return (
                  <motion.li
                    key={m.id}
                    layout={!reduce}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    whileHover={reduce ? undefined : interaction.cardHover}
                    transition={{ ...spring.soft, delay: Math.min(index, 10) * 0.04 }}
                    className="surface-card surface-card-hover relative rounded-card p-4"
                  >
                    <button type="button" onClick={() => dispatch(startEditStaff(m))} aria-label={`Open ${m.name}'s profile`} className="card-hit" />
                    <div className="pointer-events-none flex items-start gap-3">
                      <AvatarBadge name={m.name} status={DAY_STATE[day?.state]?.avatar} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate font-semibold">{m.name}</p>
                          {score ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-caption font-semibold">
                              <Star className="size-3.5 text-ink-warning" weight="fill" aria-hidden />
                              <span className="tabular-nums">{score.average.toFixed(1)}</span>
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-[11px] font-semibold text-ink-neutral">
                            {m.role === "RECEPTIONIST" ? <ConciergeBell className="size-3" aria-hidden /> : <Scissors className="size-3" aria-hidden />} {roleLabel(m.role)}
                          </span>
                          <AdminStaffDayChip state={day?.state} />
                        </p>
                        <p className="mt-2 truncate text-caption text-ink-neutral">{dayLine(day)}</p>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <SlideOver open={adding} onOpenChange={setAdding} title="Add a teammate" description="Employees and receptionists" icon={UserPlus} size="md">
        <AssignTeamRole
          bare
          onAssigned={() => {
            // The role is already given; close first. A failed refresh shows on the page's own error state.
            setAdding(false);
            void dispatch(fetchAdminDashboardData());
          }}
        />
      </SlideOver>

      <SlideOver
        open={Boolean(editId)}
        onOpenChange={(open) => !open && dispatch(clearEditStaff())}
        title={member?.name ?? "Teammate"}
        description={member ? roleLabel(member.role) : undefined}
        icon={UserRound}
        footer={
          <div className="flex items-center gap-2">
            {member ? (
              <ButtonLoadingMorph variant="ghost" icon={Trash2} className="text-ink-destructive" onClick={() => removeStaff(member)}>
                Remove
              </ButtonLoadingMorph>
            ) : null}
            <ButtonLoadingMorph icon={Check} className="flex-1" state={save.state} loadingLabel="Saving…" successLabel="Saved" onClick={() => save.run(saveEdit)}>
              Save
            </ButtonLoadingMorph>
          </div>
        }
      >
        <div className="space-y-5">
          {member ? (
            <section className="surface-well space-y-3 rounded-2xl p-4" aria-label="Today">
              <div className="flex items-center gap-3">
                <AvatarBadge name={member.name} size="lg" status={DAY_STATE[memberDay?.state]?.avatar} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <AdminStaffDayChip state={memberDay?.state} />
                    <StatusChip status={member.accountStatus === "ACTIVE" ? (member.isActive ? "ACTIVE" : "INACTIVE") : "PENDING"} size="sm" />
                  </p>
                  <p className="mt-1 text-sm text-ink-neutral">{dayLine(memberDay)}</p>
                </div>
              </div>
              {member.role !== "RECEPTIONIST" ? (
                <div className="grid grid-cols-3 divide-x divide-border/60 rounded-xl bg-card text-center">
                  <div className="p-2">
                    <p className="text-lg font-semibold tabular-nums">{memberDay?.today ?? 0}</p>
                    <p className="text-[11px] text-ink-neutral">Today</p>
                  </div>
                  <div className="p-2">
                    <p className="text-lg font-semibold tabular-nums">{memberDay?.done ?? 0}</p>
                    <p className="text-[11px] text-ink-neutral">Done</p>
                  </div>
                  <div className="p-2">
                    <p className="text-lg font-semibold tabular-nums">{scores[member.id] ? scores[member.id].average.toFixed(1) : "–"}</p>
                    <p className="text-[11px] text-ink-neutral">{scores[member.id] ? `${scores[member.id].count} reviews` : "No reviews"}</p>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {member.phone ? (
                  <a href={`tel:${member.phone}`} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-caption font-semibold shadow-soft hover:bg-muted">
                    <Phone className="size-4" aria-hidden /> <span className="tabular-nums">{formatPhone(member.phone)}</span>
                  </a>
                ) : null}
                {member.role !== "RECEPTIONIST" ? (
                  <>
                    <Link to={`/admin-dashboard/appointments?q=${encodeURIComponent(member.name)}`} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-caption font-semibold shadow-soft hover:bg-muted">
                      <CalendarDots className="size-4" aria-hidden /> Bookings
                    </Link>
                    {scores[member.id] ? (
                      <Link to={`/admin-dashboard/feedback?stylist=${encodeURIComponent(member.id)}`} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-caption font-semibold shadow-soft hover:bg-muted">
                        <Star className="size-4 text-ink-warning" weight="fill" aria-hidden /> Reviews
                      </Link>
                    ) : null}
                  </>
                ) : null}
              </div>
            </section>
          ) : null}

          <div className="space-y-4">
            <h3 className="section-title">Details</h3>
            <FloatingLabelInput label="Full name" icon={UserRound} maxLength={120} autoComplete="name" {...field("name")} />
            <div className="grid gap-3 sm:grid-cols-2">
              <FloatingLabelInput label="Email" icon={Mail} type="email" autoComplete="email" {...field("email")} />
              <FloatingLabelInput label="Phone (+91…)" icon={Phone} type="tel" autoComplete="tel" {...field("phone")} />
            </div>
            <AnimatedTabBar fullWidth label="Role" items={ROLE_OPTIONS} value={editForm.role} onChange={(value) => dispatch(setEditFormField({ field: "role", value }))} />
            <div className="surface-well flex min-h-11 items-center justify-between gap-3 rounded-2xl p-3">
              <span className="text-sm font-semibold">{editForm.isActive ? "Active, can be booked" : "Switched off"}</span>
              <Switch checked={Boolean(editForm.isActive)} onChange={(value) => dispatch(setEditFormField({ field: "isActive", value }))} label="Active" />
            </div>
          </div>
          <AnimatePresence initial={false}>
            {editForm.role === "STAFF" ? (
              <motion.div key="stylist" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <h3 className="section-title">Services</h3>
                <AnimatedTabBar fullWidth label="Stylist type" items={GENDER_TYPES} value={editForm.genderType ?? "UNISEX"} onChange={(value) => dispatch(setEditFormField({ field: "genderType", value }))} />
                <AllowedServicesPicker services={servicesCatalog} selected={selected} onChange={(ids) => dispatch(setEditFormField({ field: "allowedServiceIds", value: Array.from(new Set(ids)) }))} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </SlideOver>
      {confirmSheet}
    </AdminLayout>
  );
}
