"use client";
import {
  ArrowSquareOut,
  CalendarCheck,
  CalendarDots as CalendarClock,
  CaretRight,
  Crown,
  CurrencyInr,
  EnvelopeSimple,
  Heart,
  MagnifyingGlass as Search,
  Phone,
  Prohibit,
  Repeat,
  Scissors,
  Sparkle,
  Star,
  UserPlus,
  UsersThree as Users,
  Warning,
  X,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ErrorState, Rating, ResponsiveTable, StatCard, StatusChip } from "@/components/kit";
import { SkeletonList } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SlideOver } from "@/admin/components/slide-over";
import { ToneChip } from "@/admin/components/tone-chip";
import { apiJson } from "@/lib/api-json";
import { timeAgo } from "@/lib/feedback-tags";
import { formatMoney, formatPhone, maskPhone } from "@/lib/format";
import { formatIsoDate, salonDateOf, salonTimeLabel } from "@/lib/salon-date";
import { cn } from "@/lib/utils";
import { AdminLayout } from "../portal/admin-layout";

/** Who a client is to the salon, worked out on the server from their visits. */
const SEGMENTS = {
  new: { label: "New", tone: "info", icon: Sparkle },
  regular: { label: "Regular", tone: "neutral", icon: Repeat },
  loyal: { label: "Loyal", tone: "gold", icon: Crown },
  lapsed: { label: "Lapsed", tone: "warning", icon: Warning },
  prospect: { label: "No visit yet", tone: "neutral", icon: UserPlus },
};
const SEGMENT_TABS = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "loyal", label: "Loyal" },
  { value: "lapsed", label: "Lapsed" },
  { value: "upcoming", label: "Booked ahead" },
];
const SORTS = [
  { value: "recent", label: "Recent activity" },
  { value: "spent", label: "Top spenders" },
  { value: "visits", label: "Most visits" },
  { value: "name", label: "Name A to Z" },
];
const day = (iso) => (iso ? formatIsoDate(salonDateOf(iso), { day: "numeric", month: "short", year: "numeric" }) : "–");

function SegmentChip({ segment }) {
  const m = SEGMENTS[segment] ?? SEGMENTS.regular;
  return (
    <ToneChip tone={m.tone} icon={m.icon} size="sm">
      {m.label}
    </ToneChip>
  );
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl surface-well p-3.5">
      <p className="flex items-center gap-1.5 text-caption text-ink-neutral">
        <Icon className="size-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-1 font-num text-title font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Client profile: contact, lifetime numbers, favourites, what's next, history and reviews. */
function CustomerProfile({ id, summary, onClose }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setData(null);
    setError("");
    apiJson(`/api/admin/customers/${encodeURIComponent(id)}`, { auth: true })
      .then((res) => !cancelled && setData(res))
      .catch((e) => !cancelled && setError(e.message ?? "Could not load this customer"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const c = data?.customer ?? summary;
  return (
    <SlideOver open={Boolean(id)} onOpenChange={(open) => !open && onClose()} title={c?.name ?? "Customer"} description={c ? `Client since ${day(c.firstVisit)}` : undefined} icon={Users} size="lg">
      {c ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <AvatarBadge name={c.name} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SegmentChip segment={c.segment} />
                {c.noShows ? (
                  <ToneChip tone="destructive" icon={Prohibit} size="sm">
                    {c.noShows === 1 ? "1 no-show" : `${c.noShows} no-shows`}
                  </ToneChip>
                ) : null}
              </div>
              <p className="mt-1 text-caption text-ink-neutral">{c.lastVisit ? `Last visit ${timeAgo(c.lastVisit)}` : "Hasn't visited yet"}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {c.phone ? (
              <a href={`tel:${c.phone}`} className="tap inline-flex h-11 items-center gap-1.5 rounded-full bg-portal px-5 text-sm font-semibold text-portal-foreground shadow-soft">
                <Phone className="size-4" aria-hidden /> Call {formatPhone(c.phone)}
              </a>
            ) : null}
            {c.email ? (
              <a href={`mailto:${c.email}`} className="tap inline-flex h-11 min-w-0 max-w-full items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset ring-border hover:bg-muted">
                <EnvelopeSimple className="size-4 shrink-0" aria-hidden /> <span className="truncate">{c.email}</span>
              </a>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Fact icon={CalendarCheck} label="Visits" value={c.visits} />
            <Fact icon={CurrencyInr} label="Total spent" value={formatMoney(c.totalSpent)} />
            <Fact icon={Star} label="Average visit" value={c.averageSpend ? formatMoney(c.averageSpend) : "–"} />
            <Fact icon={Prohibit} label="Cancelled" value={c.cancellations} />
          </div>

          {c.segment === "lapsed" && !c.nextVisit ? (
            <div className="flex items-start gap-3 rounded-2xl bg-warning/10 px-4 py-3">
              <Warning className="mt-0.5 size-5 shrink-0 text-ink-warning" aria-hidden />
              <p className="min-w-0 text-sm">
                <span className="font-semibold">Hasn't been back in a while. </span>
                A call or an offer could bring them back.
              </p>
            </div>
          ) : null}

          {c.nextVisit ? (
            <div className="flex items-center gap-3 rounded-2xl bg-portal/10 px-4 py-3">
              <CalendarClock className="size-5 shrink-0 text-ink-primary" aria-hidden />
              <p className="min-w-0 text-sm">
                <span className="font-semibold">Next visit </span>
                {day(c.nextVisit.at)}, {salonTimeLabel(c.nextVisit.at)}: {c.nextVisit.service}
              </p>
            </div>
          ) : null}

          {c.favouriteService || c.favouriteStylist ? (
            <section>
              <h3 className="section-title">Favourites</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {c.favouriteService ? (
                  <ToneChip icon={Scissors} size="sm">
                    {c.favouriteService}
                  </ToneChip>
                ) : null}
                {c.favouriteStylist ? (
                  <ToneChip icon={Heart} size="sm">
                    Usually with {c.favouriteStylist}
                  </ToneChip>
                ) : null}
              </div>
            </section>
          ) : null}

          {error ? (
            <ErrorState compact title="Couldn't load the history" description={error} />
          ) : !data ? (
            <SkeletonList rows={3} />
          ) : (
            <>
              {data.reviews.length ? (
                <section>
                  <h3 className="section-title">Reviews ({data.reviews.length})</h3>
                  <ul className="mt-2 space-y-2">
                    {data.reviews.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin-dashboard/feedback?open=${encodeURIComponent(r.id)}`)}
                          className="w-full rounded-2xl surface-well px-4 py-3 text-left transition-colors hover:bg-muted"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <Rating value={r.rating} size="sm" />
                            <span className="text-caption text-ink-neutral">{timeAgo(r.createdAt)}</span>
                          </span>
                          <span className="mt-1 line-clamp-2 block text-sm">{r.comment || "Rated without a comment"}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="section-title">Visit history</h3>
                  <button
                    type="button"
                    onClick={() => navigate(`/admin-dashboard/appointments?q=${encodeURIComponent(c.name)}`)}
                    className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-caption font-semibold text-ink-primary hover:bg-portal/10"
                  >
                    Open in Bookings <ArrowSquareOut className="size-3.5" aria-hidden />
                  </button>
                </div>
                <ol className="mt-2 divide-y divide-border/60">
                  {data.history.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 py-2.5">
                      <span className="w-14 shrink-0 text-center">
                        <span className="block text-micro text-ink-neutral">{formatIsoDate(salonDateOf(b.startsAt), { month: "short" })}</span>
                        <span className="block font-num text-lg leading-none font-semibold tabular-nums">{formatIsoDate(salonDateOf(b.startsAt), { day: "numeric" })}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{b.service}</span>
                        <span className="block truncate text-caption text-ink-neutral">{[b.stylistName, salonTimeLabel(b.startsAt)].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className="text-sm font-semibold tabular-nums">{formatMoney(b.amount)}</span>
                        <StatusChip status={b.status} size="sm" />
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
      ) : null}
    </SlideOver>
  );
}

export default function AdminCustomersPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [segment, setSegment] = useState("all");
  const [sort, setSort] = useState("recent");
  const [params] = useSearchParams();
  // ?open=<customer key> (from Messages) opens that profile straight away.
  const [openId, setOpenId] = useState(() => params.get("open"));

  const load = useCallback(async () => {
    try {
      setData(await apiJson("/api/admin/customers", { auth: true }));
      setError("");
    } catch (e) {
      setError(e.message ?? "Could not load customers");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const customers = data?.customers ?? [];
  const totals = data?.totals ?? {};
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const digits = needle.replace(/\D/g, "");
    const list = customers.filter((c) => {
      if (segment === "upcoming" ? !c.nextVisit : segment !== "all" && c.segment !== segment) return false;
      if (!needle) return true;
      return c.name.toLowerCase().includes(needle) || c.email.toLowerCase().includes(needle) || (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits));
    });
    const by = {
      spent: (a, b) => b.totalSpent - a.totalSpent,
      visits: (a, b) => b.visits - a.visits,
      name: (a, b) => a.name.localeCompare(b.name),
      recent: () => 0,
    }[sort];
    return sort === "recent" ? list : [...list].sort(by);
  }, [customers, q, segment, sort]);

  const loading = !data && !error;
  const segmentTabs = useMemo(() => {
    if (!customers.length) return SEGMENT_TABS;
    const count = (t) => (t.value === "all" ? customers.length : t.value === "upcoming" ? customers.filter((c) => c.nextVisit).length : customers.filter((c) => c.segment === t.value).length);
    return SEGMENT_TABS.map((t) => ({ ...t, count: count(t) }));
  }, [customers]);
  const columns = [
    {
      key: "name",
      header: "Customer",
      primary: true,
      cell: (c) => (
        <span className="flex min-w-0 items-center gap-3">
          <AvatarBadge name={c.name} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{c.name}</span>
            <span className="block truncate text-caption text-ink-neutral">
              {c.nextVisit ? <span className="font-semibold text-ink-primary">Booked {day(c.nextVisit.at)}, </span> : null}
              {c.phone ? maskPhone(c.phone) : c.email || "No contact"}
            </span>
          </span>
        </span>
      ),
    },
    { key: "segment", header: "Type", secondary: true, cell: (c) => <SegmentChip segment={c.segment} /> },
    { key: "visits", header: "Visits", align: "right", cell: (c) => <span className="tabular-nums">{c.visits}</span> },
    { key: "spent", header: "Spent", align: "right", cell: (c) => <span className="font-semibold tabular-nums">{formatMoney(c.totalSpent)}</span> },
    {
      key: "last",
      header: "Last visit",
      trailing: true,
      cell: (c) => (
        <span className="inline-flex items-center gap-1 text-caption text-ink-neutral tabular-nums">
          {c.nextVisit ? <CalendarClock className="size-3.5 text-ink-primary" aria-label="Has an upcoming booking" /> : null}
          {c.lastVisit ? timeAgo(c.lastVisit) : "–"}
          <CaretRight className="size-3.5 opacity-60" aria-hidden />
        </span>
      ),
    },
  ];

  return (
    <AdminLayout pageTitle="Customers" description="Everyone who has booked with you">
      <div className="space-y-5">
        <div className="stat-strip grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Users} label="Customers" value={totals.customers ?? 0} tone="primary" loading={loading} onClick={() => setSegment("all")} />
          <StatCard icon={Repeat} label="Come back again" value={totals.returningRate ?? 0} format={(n) => `${Math.round(n)}%`} tone="success" loading={loading} />
          <StatCard icon={Crown} label="Loyal" value={totals.loyal ?? 0} tone="gold" loading={loading} onClick={() => setSegment("loyal")} />
          <StatCard icon={Warning} label="Lapsed, 60+ days" value={totals.lapsed ?? 0} tone="warning" loading={loading} onClick={() => setSegment("lapsed")} />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="relative block flex-1">
            <span className="sr-only">Search customers</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
            <input
              type="text"
              inputMode="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, phone or email"
              className="h-11 w-full rounded-full bg-card pr-11 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal"
            />
            {q ? (
              <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="tap absolute top-1/2 right-2.5 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-muted">
                <X className="size-3.5" weight="bold" aria-hidden />
              </button>
            ) : null}
          </label>
          <label className="relative shrink-0">
            <span className="sr-only">Sort</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-11 w-full appearance-none rounded-full bg-card pr-10 pl-4 text-sm font-semibold shadow-soft ring-1 ring-inset ring-border/60 outline-none focus-visible:ring-2 focus-visible:ring-portal sm:w-48"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <CaretRight className="pointer-events-none absolute top-1/2 right-4 size-3.5 -translate-y-1/2 rotate-90 text-ink-neutral" aria-hidden />
          </label>
        </div>
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <FilterTabs label="Customer type" options={segmentTabs} value={segment} onChange={setSegment} className="w-max" />
        </div>

        {error && !data ? (
          <ErrorState title="Couldn't load customers" description={error} onRetry={load} />
        ) : (
          <>
            {data ? <p className={cn("px-1 text-caption font-semibold text-ink-neutral tabular-nums")}>{rows.length === 1 ? "1 customer" : `${rows.length} customers`}</p> : null}
            <ResponsiveTable
              caption="Customers"
              columns={columns}
              rows={rows}
              loading={loading}
              onRowClick={(c) => setOpenId(c.id)}
              empty={
                <EmptyState
                  illustration={q || segment !== "all" ? "search" : "sparkle"}
                  icon={Users}
                  title={q || segment !== "all" ? "No customers match" : "No customers yet"}
                  description={q || segment !== "all" ? "Try another search or type." : "They appear here after their first booking."}
                  actionLabel={q || segment !== "all" ? "Clear filters" : undefined}
                  onAction={
                    q || segment !== "all"
                      ? () => {
                          setQ("");
                          setSegment("all");
                        }
                      : undefined
                  }
                />
              }
            />
          </>
        )}
      </div>
      <CustomerProfile id={openId} summary={customers.find((c) => c.id === openId)} onClose={() => setOpenId(null)} />
    </AdminLayout>
  );
}
