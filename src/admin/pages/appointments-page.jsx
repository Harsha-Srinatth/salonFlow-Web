"use client";
import { DownloadSimple, CalendarX as CalendarX2, CaretLeft as ChevronLeft, CaretRight as ChevronRight, XCircle as CircleX, Clock, EnvelopeSimple as Mail, Phone, ArrowCounterClockwise as RotateCcw, Scissors, MagnifyingGlass as Search, UserCircle as UserRound, UserMinus as UserX, Warning, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { BookingTimeline, ButtonLoadingMorph, ConfirmSheet, ErrorState, IconButton, ResponsiveTable, StatusChip } from "@/components/kit";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { CancelBookingSheet } from "@/admin/components/cancel-booking-sheet";
import { DateRangePicker } from "@/admin/components/date-range-picker";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SlideOver } from "@/admin/components/slide-over";
import { selectAppointmentsList } from "@/admin/lib/selectors";
import { dayTimeOf, isValidInstant, timeOf } from "@/admin/lib/safe-format";
import { ToneChip } from "@/admin/components/tone-chip";
import { addDaysIso, salonDateIso, salonDateOf, salonRelativeDayLabel } from "@/lib/salon-date";
import { formatDuration, formatMoney, formatPhone } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { fetchAdminBookings, fetchAdminCancellationPreviewAsync, setAppointmentsQuery, setAppointmentsStatusFilter, updateAdminBookingStatus } from "@/store/admin-portal-slice";
import { AdminLayout } from "../portal/admin-layout";

const STATUS_TABS = [
  { value: "ALL", label: "All" },
  // The API's PENDING filter means "not started yet": pending and confirmed together.
  { value: "PENDING", label: "Upcoming" },
  { value: "STARTED", label: "In service" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "NO-SHOW", label: "No-show" },
];
/** Quick date scopes; each is a { from, to } salon-date range, "all" is open ended. */
const SCOPES = [
  { value: "today", label: "Today", range: (t) => ({ from: t, to: t }) },
  { value: "tomorrow", label: "Tomorrow", range: (t) => ({ from: addDaysIso(t, 1), to: addDaysIso(t, 1) }) },
  { value: "week", label: "Next 7 days", range: (t) => ({ from: t, to: addDaysIso(t, 6) }) },
  { value: "all", label: "All dates", range: () => ({ from: "", to: "" }) },
];
const scopeOf = (range, today) => SCOPES.find((s) => { const r = s.range(today); return r.from === range.from && r.to === range.to; })?.value ?? "custom";
const dayOf = (v) => (isValidInstant(v) ? salonRelativeDayLabel(salonDateOf(v)) : "—");
const OPEN = new Set(["PENDING", "CONFIRMED"]);

/** Time stub for a booking: "10:30" over "am", with the day under it. */
function TimeStub({ value, highlight }) {
  const [hm, ap = ""] = timeOf(value).split(/\s+/);
  return (
    <span className={cn("flex w-[4.25rem] shrink-0 flex-col items-center justify-center rounded-2xl px-1 py-2 text-center", highlight ? "bg-portal text-portal-foreground" : "surface-well")}>
      <span className="text-lg leading-none font-semibold tabular-nums">{hm}</span>
      <span className={cn("mt-0.5 text-micro font-semibold", highlight ? "opacity-85" : "text-ink-neutral")}>{ap}</span>
      <span className={cn("mt-1 max-w-full truncate text-[10.5px] font-semibold", highlight ? "opacity-85" : "text-ink-neutral")}>{dayOf(value)}</span>
    </span>
  );
}

const money = (n) => formatMoney(n, { decimals: !Number.isInteger(Math.round(Number(n || 0) * 100) / 100) });

/** Paid / refund / kept for cancelled bookings; total / discount / payable otherwise. */
function BookingMoney({ booking }) {
  const finances = booking.cancellationFinancials;
  if (booking.status === "CANCELLED" && finances) {
    const collected = Number(finances.collectedAmount ?? booking.payableAmount ?? 0);
    const refund = Number(finances.refundAmount ?? 0);
    const retained = Number(finances.retainedAmount ?? collected - refund);
    return (
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Paid", collected, "text-foreground"],
          ["Refunded", refund, "text-ink-info"],
          ["Kept", retained, "text-ink-success"],
        ].map(([label, value, tone]) => (
          <div key={label} className="surface-well rounded-2xl p-3">
            <dt className="text-micro font-semibold text-ink-neutral">{label}</dt>
            <dd className={cn("text-base font-semibold tabular-nums", tone)}>{money(value)}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {[
        ["Total", booking.totalAmount, "text-foreground"],
        ["Discount", booking.discountAmount, "text-ink-success"],
        ["Payable", booking.payableAmount, "text-foreground"],
      ].map(([label, value, tone]) => (
        <div key={label} className="surface-well rounded-2xl p-3">
          <dt className="text-micro font-semibold text-ink-neutral">{label}</dt>
          <dd className={cn("text-base font-semibold tabular-nums", tone)}>{money(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The bookings currently loaded (same filters as the list) as a CSV, for accounts or a spreadsheet. */
function exportBookingsCsv(rows) {
  const cell = (v) => {
    // A leading = + - @ would run as a formula in Excel; a quote mark keeps it plain text.
    const raw = `${v ?? ""}`;
    const text = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const head = ["Date and time", "Customer", "Phone", "Email", "Service", "Stylist", "Status", "Payable"];
  const lines = rows.map((b) => [dayTimeOf(b.startsAt), b.customer, b.customerPhone, b.customerEmail, b.service, b.stylistName, b.status, b.payableAmount].map(cell).join(","));
  const blob = new Blob([[head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `sahasra-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify.success(rows.length === 1 ? "Exported 1 booking" : `Exported ${rows.length} bookings`);
}

export default function AdminAppointmentsPage() {
  const dispatch = useDispatch();
  const [params, setParams] = useSearchParams();
  const appointments = useSelector(selectAppointmentsList);
  const { appointmentsFilter, appointmentsLoading, appointmentsError, appointmentsPagination } = useSelector((state) => state.adminPortal);
  const [searchText, setSearchText] = useState(() => params.get("q") ?? "");
  const [search, setSearch] = useState(() => params.get("q") ?? "");
  // Worked out each render so a tab left open past midnight moves on to the new day.
  const today = salonDateIso();
  // Opening the page plainly shows today in time order; a deep link (?q= / ?booking=) searches every date.
  const deepLinked = useRef(Boolean(params.get("q") || params.get("booking"))).current;
  const [range, setRange] = useState(() => (deepLinked ? { from: "", to: "" } : { from: today, to: today }));
  // The server orders by when the booking was made ("latest") or by appointment time.
  const [sortChoice, setSort] = useState("latest");
  const scope = scopeOf(range, today);
  // A single day or the next week reads best in time order; the sort control only shows for wider ranges.
  const dayScoped = scope === "today" || scope === "tomorrow" || scope === "week";
  const sort = dayScoped ? "time" : sortChoice;
  const [selectedId, setSelectedId] = useState(null);
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState(null);
  const pendingOpen = useRef(params.get("booking"));
  const selected = appointments.find((b) => b.id === selectedId) ?? null;

  // Typing is debounced so the list isn't refetched per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const query = useCallback(
    (offset) => ({
      status: appointmentsFilter.status === "ALL" ? undefined : appointmentsFilter.status,
      search: search || undefined,
      from: range.from || undefined,
      to: range.to || undefined,
      limit: appointmentsPagination.limit,
      offset,
      sort: sort === "time" ? "starts" : "latest",
    }),
    [appointmentsFilter.status, search, range, appointmentsPagination.limit, sort]
  );

  useEffect(() => {
    dispatch(setAppointmentsQuery({ search, from: range.from, to: range.to, sort: sort === "time" ? "starts" : "latest" }));
    void dispatch(fetchAdminBookings(query(0)));
  }, [dispatch, query, search, range]);

  // Deep link from the dashboard or ⌘K: ?booking=<id> opens it once it is in the loaded page.
  useEffect(() => {
    const id = pendingOpen.current;
    if (id && appointments.some((b) => b.id === id)) {
      pendingOpen.current = null;
      setSelectedId(id);
      setParams((p) => {
        p.delete("booking");
        return p;
      }, { replace: true });
    }
  }, [appointments, setParams]);

  const refetch = useCallback(() => dispatch(fetchAdminBookings(query(appointmentsPagination.offset))), [dispatch, query, appointmentsPagination.offset]);

  const loadCancelPreview = useCallback(
    async (bookingId) => {
      const result = await dispatch(fetchAdminCancellationPreviewAsync(bookingId));
      return fetchAdminCancellationPreviewAsync.rejected.match(result) ? { ok: false, error: result.payload } : { ok: true, data: result.payload };
    },
    [dispatch]
  );
  const submitCancel = useCallback(
    async (bookingId, refundPercent) => {
      const result = await dispatch(updateAdminBookingStatus({ bookingId, status: "CANCELLED", refundPercent }));
      return updateAdminBookingStatus.rejected.match(result) ? { ok: false, error: result.payload } : { ok: true };
    },
    [dispatch]
  );

  async function markNoShow() {
    if (!selected) return;
    const result = await dispatch(updateAdminBookingStatus({ bookingId: selected.id, status: "NO-SHOW" }));
    if (updateAdminBookingStatus.rejected.match(result)) {
      notify.error(result.payload ?? "Could not mark as no-show");
      throw new Error("no-show failed");
    }
    notify.success("Marked as no-show", { description: selected.customer });
    setTimeout(() => setSelectedId(null), 700);
    void refetch();
  }

  function resetFilters() {
    setSearchText("");
    setSearch("");
    setRange({ from: today, to: today });
    dispatch(setAppointmentsStatusFilter("ALL"));
  }

  const filtered = Boolean(search || scope !== "today" || appointmentsFilter.status !== "ALL");
  const onlyDayFilter = !search && appointmentsFilter.status === "ALL" && scope !== "all";
  const { offset, limit, total } = appointmentsPagination;
  const canAct = selected && OPEN.has(selected.status);
  // The next client due: the earliest open booking that hasn't started yet, among those loaded.
  const [minuteTick, setMinuteTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMinuteTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  const nextId = useMemo(() => {
    void minuteTick;
    const now = Date.now();
    let best = null;
    for (const b of appointments) {
      const t = new Date(b.startsAt).getTime();
      if (OPEN.has(b.status) && t >= now - 10 * 60000 && (!best || t < best.t)) best = { id: b.id, t };
    }
    return best?.id ?? null;
  }, [appointments, minuteTick]);
  const unassigned = appointments.filter((b) => !b.stylistName && OPEN.has(b.status)).length;
  const inService = appointments.filter((b) => b.status === "STARTED").length;

  const columns = useMemo(
    () => [
      {
        key: "when",
        header: "When",
        cell: (b) => (
          <span className="flex flex-col whitespace-nowrap">
            <span className="flex items-center gap-1.5 font-semibold tabular-nums">
              {timeOf(b.startsAt)}
              {b.id === nextId ? <ToneChip tone="primary" size="sm">Next</ToneChip> : null}
            </span>
            <span className="text-caption text-ink-neutral">{dayOf(b.startsAt)}</span>
          </span>
        ),
      },
      {
        key: "customer",
        header: "Customer",
        primary: true,
        cell: (b) => (
          <span className="flex min-w-0 items-center gap-3">
            <AvatarBadge name={b.customer} size="sm" />
            <span className="min-w-0 truncate font-semibold">{b.customer}</span>
          </span>
        ),
      },
      { key: "service", header: "Service", hideOnMobile: true, cell: (b) => <span className="line-clamp-1">{b.service}</span> },
      { key: "stylist", header: "Stylist", cell: (b) => <span className={cn("truncate", !b.stylistName && "font-semibold text-ink-warning")}>{b.stylistName ?? "No stylist yet"}</span> },
      { key: "amount", header: "Payable", align: "right", cell: (b) => <span className="font-semibold tabular-nums">{money(b.payableAmount)}</span> },
      { key: "status", header: "Status", trailing: true, cell: (b) => <StatusChip status={b.status} booking={b} size="sm" /> },
    ],
    [nextId]
  );

  // Phones: a time stub on the left, who and what in the middle, status top right.
  const mobileCard = useCallback(
    (b) => (
      <span className="flex min-w-0 items-stretch gap-3">
        <TimeStub value={b.startsAt} highlight={b.id === nextId} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0 truncate font-semibold">{b.customer}</span>
            <StatusChip status={b.status} booking={b} size="sm" />
          </span>
          <span className="mt-0.5 block truncate text-caption text-ink-neutral">{b.service}</span>
          <span className="mt-2 flex items-center justify-between gap-2 text-caption">
            <span className={cn("inline-flex min-w-0 items-center gap-1 truncate", b.stylistName ? "text-ink-neutral" : "font-semibold text-ink-warning")}>
              {b.stylistName ? <UserRound className="size-3.5 shrink-0" aria-hidden /> : <Warning className="size-3.5 shrink-0" aria-hidden />}
              <span className="truncate">{b.stylistName ?? "No stylist yet"}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{money(b.payableAmount)}</span>
          </span>
        </span>
      </span>
    ),
    [nextId]
  );

  return (
    <AdminLayout
      pageTitle="Bookings"
      description="Every booking, live"
      actions={
        <ButtonLoadingMorph variant="outline" icon={DownloadSimple} disabled={!appointments.length} onClick={() => exportBookingsCsv(appointments)}>
          Export
        </ButtonLoadingMorph>
      }
    >
      <div className="space-y-4">
        {/* Filters */}
        <div className="surface-card space-y-3 rounded-card p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search customer or service</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
              <input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Customer or service"
                className="surface-well h-11 w-full rounded-full pr-10 pl-10 text-sm ring-1 ring-inset ring-transparent outline-none transition-shadow placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal"
              />
              <AnimatePresence>
                {searchText ? (
                  <motion.button initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} type="button" aria-label="Clear search" onClick={() => setSearchText("")} className="tap absolute top-1/2 right-3 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-muted">
                    <X className="size-3.5" weight="bold" aria-hidden />
                  </motion.button>
                ) : null}
              </AnimatePresence>
            </label>
            <AnimatePresence initial={false}>
              {filtered ? (
                <motion.span key="reset" className="hidden sm:block" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
                  <IconButton icon={RotateCcw} label="Back to today" variant="soft" onClick={resetFilters} />
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="no-scrollbar -mx-3 min-w-0 overflow-x-auto px-3 sm:mx-0 sm:px-0">
              <FilterTabs label="When" options={SCOPES} value={scope} onChange={(v) => setRange(SCOPES.find((s) => s.value === v).range(today))} className="w-max" />
            </div>
            <DateRangePicker value={range} onChange={setRange} allowFuture anyLabel="Pick dates" label="Booking dates" className="min-w-0 sm:flex-none" />
          </div>
          <div className="flex flex-col gap-2 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="no-scrollbar -mx-3 min-w-0 overflow-x-auto px-3 sm:mx-0 sm:px-0"><FilterTabs label="Booking status" options={STATUS_TABS} value={appointmentsFilter.status} onChange={(s) => dispatch(setAppointmentsStatusFilter(s))} className="w-max" /></div>
            {dayScoped ? null : (
              <FilterTabs
                label="Sort bookings"
                options={[
                  { value: "latest", label: "Recently booked" },
                  { value: "time", label: "By time" },
                ]}
                value={sortChoice}
                onChange={setSort}
                className="shrink-0"
              />
            )}
          </div>
        </div>

        {/* At a glance: what the list holds and what needs a hand */}
        {appointments.length ? (
          <div className="flex flex-wrap items-center gap-2 px-1">
            <p className="mr-1 text-caption font-semibold text-ink-neutral tabular-nums">
              {total === 1 ? "1 booking" : `${total} bookings`}
              {scope !== "custom" && scope !== "all" ? `, ${SCOPES.find((s) => s.value === scope).label.toLowerCase()}` : ""}
            </p>
            {inService ? <ToneChip tone="info" icon={Scissors} size="sm">{inService} in service</ToneChip> : null}
            {unassigned ? <ToneChip tone="warning" icon={Warning} size="sm">{unassigned === 1 ? "1 needs a stylist" : `${unassigned} need a stylist`}</ToneChip> : null}
            {filtered ? (
              <button type="button" onClick={resetFilters} className="tap ml-auto inline-flex h-9 items-center gap-1 rounded-full px-3 text-caption font-semibold text-ink-primary hover:bg-portal/10 sm:hidden">
                <RotateCcw className="size-3.5" aria-hidden /> Back to today
              </button>
            ) : null}
          </div>
        ) : null}

        {appointmentsError && !appointments.length ? (
          <ErrorState title="Couldn't load bookings" description={appointmentsError} onRetry={() => refetch().unwrap()} />
        ) : (
          <ResponsiveTable
            caption="Bookings"
            columns={columns}
            rows={appointments}
            loading={appointmentsLoading}
            onRowClick={(b) => setSelectedId(b.id)}
            mobileCard={mobileCard}
            empty={
              onlyDayFilter ? (
                <EmptyState
                  illustration="calendar"
                  title={scope === "today" ? "No bookings today" : scope === "tomorrow" ? "Nothing tomorrow yet" : "No bookings then"}
                  description="New bookings land here live."
                  actionLabel="See all bookings"
                  actionIcon={CalendarX2}
                  onAction={() => setRange({ from: "", to: "" })}
                />
              ) : (
                <EmptyState
                  illustration={filtered ? "search" : "calendar"}
                  title={filtered ? "No matches" : "No bookings yet"}
                  description={filtered ? "Try another search or filter." : "New bookings land here live."}
                  actionLabel={filtered ? "Back to today" : undefined}
                  actionIcon={RotateCcw}
                  onAction={resetFilters}
                />
              )
            }
          />
        )}

        {total > limit ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption text-ink-neutral tabular-nums">
              {offset + 1}–{Math.min(offset + appointments.length, total)} of {total}
            </p>
            <div className="flex gap-2">
              <IconButton icon={ChevronLeft} label="Previous page" variant="outline" disabled={offset <= 0} onClick={() => dispatch(fetchAdminBookings(query(Math.max(offset - limit, 0))))} />
              <IconButton icon={ChevronRight} label="Next page" variant="outline" disabled={offset + limit >= total} onClick={() => dispatch(fetchAdminBookings(query(offset + limit)))} />
            </div>
          </div>
        ) : null}
      </div>

      {/* Details */}
      <SlideOver
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={selected?.customer ?? "Booking"}
        description={selected ? dayTimeOf(selected.startsAt) : undefined}
        icon={Scissors}
        size="lg"
        footer={
          canAct ? (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:justify-end">
              <ButtonLoadingMorph variant="outline" icon={UserX} onClick={() => setNoShowOpen(true)}>
                No-show
              </ButtonLoadingMorph>
              <ButtonLoadingMorph
                variant="danger"
                icon={CircleX}
                onClick={() => {
                  const id = selected.id;
                  setSelectedId(null);
                  setCancelTargetId(id);
                }}
              >
                Cancel &amp; refund
              </ButtonLoadingMorph>
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip status={selected.status} booking={selected} />
              {selected.id === nextId ? <ToneChip tone="primary">Next up</ToneChip> : null}
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-semibold text-ink-neutral">
                <Clock className="size-3.5" aria-hidden /> {formatDuration(selected.durationMinutes)}
              </span>
            </div>
            {selected.customerPhone ? (
              <a href={`tel:${selected.customerPhone}`} className="tap inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft sm:w-auto">
                <Phone className="size-4" aria-hidden /> Call {selected.customer?.split(" ")[0] ?? "customer"}
              </a>
            ) : null}
            <BookingTimeline status={selected.status} times={selected.actualStartAt ? { STARTED: selected.actualStartAt } : {}} audience="staff" />

            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                [UserRound, "Stylist", selected.stylistName ?? "Unassigned"],
                [Phone, "Phone", selected.customerPhone ? formatPhone(selected.customerPhone) : "—", selected.customerPhone ? `tel:${selected.customerPhone}` : null],
                [Mail, "Email", selected.customerEmail || "—", selected.customerEmail ? `mailto:${selected.customerEmail}` : null],
                [Scissors, "Service", selected.service ?? "—"],
              ].map(([Icon, label, value, href]) => (
                <li key={label} className="flex min-w-0 items-center gap-3 rounded-2xl bg-muted/50 p-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-portal">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-micro font-semibold text-ink-neutral">{label}</span>
                    {href ? (
                      <a href={href} className="block truncate text-sm font-semibold text-portal hover:underline">
                        {value}
                      </a>
                    ) : (
                      <span className="block truncate text-sm font-semibold">{value}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>

            <BookingMoney booking={selected} />

            {Array.isArray(selected.services) && selected.services.length ? (
              <ul className="divide-y divide-border/60 rounded-2xl ring-1 ring-inset ring-border/60">
                {selected.services.map((service) => (
                  <li key={service.id ?? service.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0 truncate font-medium">{service.name}</span>
                    <span className="flex shrink-0 items-center gap-2 tabular-nums">
                      {Number(service.discountPercent ?? 0) ? <span className="rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-bold text-ink-success">−{Number(service.discountPercent)}%</span> : null}
                      {money(service.basePrice)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            {canAct ? (
              <p className="flex items-start gap-2 text-caption text-ink-neutral">
                <CalendarX2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Start and complete happen on the stylist's screen.
              </p>
            ) : null}
            {/* Reschedule: there is no admin reschedule endpoint yet. When one exists, open a sheet here
                with the kit's <DateStrip> + <TimeSlotPicker> (DESIGN.md §6b) fed by the slots API. */}
          </div>
        ) : null}
      </SlideOver>

      <ConfirmSheet
        open={noShowOpen}
        onOpenChange={setNoShowOpen}
        kind="destructive"
        icon={UserX}
        title="Mark as no-show?"
        description={selected ? `${selected.customer} · ${dayTimeOf(selected.startsAt)}. No refund is issued.` : undefined}
        confirmLabel="Slide to mark no-show"
        cancelLabel="Keep booking"
        onConfirm={markNoShow}
      />

      <CancelBookingSheet bookingId={cancelTargetId} open={Boolean(cancelTargetId)} onOpenChange={(open) => !open && setCancelTargetId(null)} loadPreview={loadCancelPreview} submitCancel={submitCancel} onCancelled={() => void refetch()} />
    </AdminLayout>
  );
}
