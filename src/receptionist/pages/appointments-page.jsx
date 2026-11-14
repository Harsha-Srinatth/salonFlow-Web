"use client";

import { AnimatedTabBar, BrandLoader, DateStrip, FloatingLabelInput, IconButton, PullToRefresh } from "@/components/kit";
import { ReceptionCancelSheet } from "@/receptionist/components/reception-cancel-sheet";
import { ScheduleDay, ScheduleEmpty, ScheduleList, ScheduleLoading } from "@/receptionist/components/schedule-board";
import { useDelayAlerts } from "@/receptionist/hooks/use-delay-alerts";
import { useReceptionBootstrap } from "@/receptionist/hooks/use-reception-bootstrap";
import { useReceptionSession } from "@/receptionist/hooks/use-reception-session";
import { bookingDayIso, bookingMatches } from "@/receptionist/lib/booking-utils";
import { ReceptionLayout } from "@/receptionist/portal/reception-layout";
import { addDaysIso, salonDateIso, salonDayStartMs } from "@/lib/salon-date";
import { fetchReceptionBookings, fetchReceptionBookingsRange, fetchReceptionQueue, resetReceptionBookingForm, setReceptionBookingFormField } from "@/store/reception-bookings-slice";
import { RECEPTION_WALK_IN } from "@/receptionist/portal/nav-config";
import { CalendarDots as CalendarRange, ListBullets as List, ArrowsClockwise as RefreshCw, MagnifyingGlass as Search, X } from "@phosphor-icons/react";
import { formatIsoDate } from "@/lib/salon-date";
import { normalizeStatus } from "@/components/kit/status-meta";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "@/lib/notify";

const VIEWS = [
  { value: "day", label: "Day", icon: CalendarRange },
  { value: "all", label: "All", icon: List },
];

export default function ReceptionAppointmentsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  // Rebook at the desk: start a walk-in with this customer's details already filled in.
  const rebook = useCallback(
    (booking) => {
      dispatch(resetReceptionBookingForm());
      const set = (field, value) => dispatch(setReceptionBookingFormField({ field, value }));
      set("customerName", booking.customer ?? "");
      set("customerPhone", `${booking.customerPhone ?? ""}`.replace(/\D/g, "").slice(-10));
      set("customerEmail", booking.customerEmail ?? "");
      set("bookingDate", salonDateIso(0));
      navigate(RECEPTION_WALK_IN);
    },
    [dispatch, navigate]
  );
  const { loading, user } = useReceptionSession();
  const { bookings: todayBookings, range, stylists, loading: todayLoading, error, realtimeConnected } = useSelector((state) => state.receptionBookings);
  useReceptionBootstrap({ enabled: Boolean(user) });
  const { nowMs, isCriticalDelay } = useDelayAlerts(todayBookings);
  const nowMinute = Math.floor(nowMs / 60000) * 60000;

  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [view, setView] = useState(() => (params.get("q") ? "all" : "day"));
  const [day, setDay] = useState(() => salonDateIso(0));
  const [stylistFilter, setStylistFilter] = useState("all");
  const [cancelTarget, setCancelTarget] = useState(null);
  const searchRef = useRef(null);

  // Command palette / FAB deep links: ?q=Name fills the search, ?focus=search focuses it.
  const q = params.get("q");
  const focus = params.get("focus");
  useEffect(() => {
    if (q != null) {
      setQuery(q);
      setView("all");
    }
    if (focus === "search") window.setTimeout(() => searchRef.current?.focus(), 250);
    if (q != null || focus) setParams({}, { replace: true });
  }, [q, focus, setParams]);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  // Day view: that salon day. List view: last week to two weeks ahead.
  const window_ = useMemo(() => {
    const today = salonDateIso(0);
    const fromIso = view === "day" ? day : addDaysIso(today, -7);
    const toIso = view === "day" ? day : addDaysIso(today, 14);
    return { key: `${fromIso}..${toIso}`, from: new Date(salonDayStartMs(fromIso)).toISOString(), to: new Date(salonDayStartMs(addDaysIso(toIso, 1)) - 1).toISOString() };
  }, [view, day]);
  useEffect(() => {
    if (user) void dispatch(fetchReceptionBookingsRange(window_));
  }, [dispatch, user, window_]);

  // The window's rows, with live (socket-patched) copies winning, plus live rows that fall inside it.
  const bookings = useMemo(() => {
    const live = new Map(todayBookings.map((b) => [b.id, b]));
    const fromMs = new Date(window_.from).getTime();
    const toMs = new Date(window_.to).getTime();
    const out = range.key === window_.key ? range.items.map((b) => live.get(b.id) ?? b) : [];
    const seen = new Set(out.map((b) => b.id));
    for (const b of todayBookings) {
      const t = new Date(b.startsAt).getTime();
      if (!seen.has(b.id) && t >= fromMs && t <= toMs) out.push(b);
    }
    return out.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  }, [todayBookings, range, window_]);
  const bookingsLoading = todayLoading || (range.loading && range.key === window_.key);

  const refresh = useCallback(
    () => Promise.all([dispatch(fetchReceptionBookings()), dispatch(fetchReceptionQueue()), dispatch(fetchReceptionBookingsRange(window_))]),
    [dispatch, window_]
  );

  const searched = useMemo(() => bookings.filter((b) => bookingMatches(b, query)), [bookings, query]);
  const stylistTabs = useMemo(
    () => [{ value: "all", label: "All" }, ...stylists.map((s) => ({ value: s.id, label: s.name?.split(" ")[0] ?? "Stylist" }))],
    [stylists]
  );
  const dayBookings = useMemo(
    () => searched.filter((b) => bookingDayIso(b) === day && (stylistFilter === "all" || b.stylistId === stylistFilter)),
    [searched, day, stylistFilter]
  );
  const shown = view === "day" ? dayBookings : searched;
  const daySummary = useMemo(() => {
    const cancelled = dayBookings.filter((b) => normalizeStatus(b.status) === "CANCELLED").length;
    return { active: dayBookings.length - cancelled, cancelled };
  }, [dayBookings]);

  if (loading) return <BrandLoader className="py-24" label="Loading schedule…" />;
  if (!user) return null;

  return (
    <ReceptionLayout
      pageTitle="Schedule"
      pageSubtitle={realtimeConnected ? "Every booking, updating live" : "Every booking"}
      realtimeConnected={realtimeConnected}
      user={user}
      actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void refresh()} />}
    >
      <PullToRefresh onRefresh={refresh}>
        <div className="space-y-4">
          <FloatingLabelInput
            ref={searchRef}
            label="Search by name, phone or service"
            icon={Search}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              // A search looks across every day, so it switches to the All view.
              if (e.target.value.trim() && view === "day") setView("all");
            }}
            trailing={query ? <IconButton icon={X} label="Clear search" size="sm" onClick={() => setQuery("")} /> : null}
          />

          <div className="flex flex-wrap items-center gap-3">
            <AnimatedTabBar items={VIEWS} value={view} onChange={setView} label="Schedule view" />
            {view === "day" && stylistTabs.length > 2 ? (
              <div className="no-scrollbar -mx-[var(--gutter)] w-[calc(100%+2*var(--gutter))] overflow-x-auto px-[var(--gutter)] sm:mx-0 sm:ml-auto sm:w-auto sm:px-0">
                <AnimatedTabBar items={stylistTabs} value={stylistFilter} onChange={setStylistFilter} size="sm" label="Stylist" className="w-max" />
              </div>
            ) : null}
          </div>

          {view === "day" ? (
            <>
              <DateStrip value={day} onChange={setDay} days={14} label="Pick a day" />
              <p className="flex flex-wrap items-baseline gap-x-2 px-1 text-caption text-ink-neutral" aria-live="polite">
                <span className="font-semibold text-foreground">{formatIsoDate(day, { weekday: "long", day: "numeric", month: "long" })}</span>
                <span className="tabular-nums">
                  {daySummary.active} booked{daySummary.cancelled ? `, ${daySummary.cancelled} cancelled` : ""}
                </span>
              </p>
            </>
          ) : null}

          {bookingsLoading && !bookings.length ? (
            <ScheduleLoading />
          ) : !shown.length ? (
            <ScheduleEmpty searching={Boolean(query.trim())} onClear={() => setQuery("")} />
          ) : view === "day" ? (
            <ScheduleDay
              bookings={dayBookings}
              stylists={stylists}
              byStylist={stylistFilter === "all"}
              nowMs={nowMinute}
              isToday={day === salonDateIso(0)}
              isCriticalDelay={isCriticalDelay}
              onCancel={setCancelTarget}
              onRebook={rebook}
            />
          ) : (
            <ScheduleList bookings={searched} isCriticalDelay={isCriticalDelay} onCancel={setCancelTarget} onRebook={rebook} />
          )}
        </div>
      </PullToRefresh>
      <ReceptionCancelSheet booking={cancelTarget} open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)} />
    </ReceptionLayout>
  );
}
