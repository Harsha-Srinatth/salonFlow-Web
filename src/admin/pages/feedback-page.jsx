"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowSquareOut,
  CaretLeft,
  CaretRight,
  ChatCircleText as MessageSquareHeart,
  ChatsCircle,
  CheckCircle,
  Clock,
  Flag,
  MagnifyingGlass as Search,
  NotePencil,
  PaperPlaneTilt as Send,
  Scissors,
  Star,
  ArrowBendUpLeft as Reply,
  X,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ButtonLoadingMorph, ErrorState, FloatingLabelInput, Rating, StatCard, StatusChip, useAsyncAction } from "@/components/kit";
import { SkeletonList, spring } from "@/components/motion";
import { AvatarBadge } from "@/admin/components/avatar-badge";
import { EmptyState } from "@/admin/components/empty-state";
import { FilterTabs } from "@/admin/components/filter-tabs";
import { SlideOver } from "@/admin/components/slide-over";
import { ToneChip } from "@/admin/components/tone-chip";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import { toApiUrl } from "@/lib/api-base";
import { isPositiveTag, templatesFor, timeAgo } from "@/lib/feedback-tags";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { AdminLayout } from "../portal/admin-layout";
import { FeedbackTriageHero, needsReply, urgencyOrder } from "@/components/kit-extra/admin-feedback-triage";

async function authFetch(path, init) {
  const token = await getFirebaseIdToken().catch(() => null);
  const res = await fetch(toApiUrl(path), {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

const STATUS_TABS = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "REVIEWED", label: "Reviewed" },
  { value: "RESOLVED", label: "Resolved" },
];
const TYPE_TABS = [
  { value: "ALL", label: "All types" },
  { value: "FEEDBACK", label: "Reviews" },
  { value: "COMPLAINT", label: "Complaints" },
];
const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "lowest", label: "Lowest first" },
  { value: "highest", label: "Highest first" },
  { value: "oldest", label: "Oldest" },
];
const EMPTY_SUMMARY = {
  total: 0,
  averageRating: 0,
  totalComplaints: 0,
  openCount: 0,
  resolvedCount: 0,
  unrepliedCount: 0,
  openComplaints: 0,
  last30Count: 0,
  last30Average: 0,
  prev30Average: 0,
  avgResponseHours: 0,
  distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  stylists: [],
  tags: [],
};
const DEFAULT_FILTERS = { status: "ALL", type: "ALL", rating: 0, replied: "", stylistId: "", stylistName: "", tag: "", sort: "newest" };

const firstName = (name) => `${name ?? ""}`.trim().split(/\s+/)[0] || "there";
const fmtHours = (h) => (!h ? "–" : h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`);

function TypeChip({ type }) {
  return type === "COMPLAINT" ? (
    <ToneChip tone="destructive" icon={Flag} size="sm">
      Complaint
    </ToneChip>
  ) : null;
}

function TagChip({ tag, active, onClick, count }) {
  const positive = isPositiveTag(tag);
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? Boolean(active) : undefined}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold ring-1 ring-inset transition-colors",
        positive ? "bg-success/8 text-ink-success ring-success/25" : "bg-destructive/8 text-ink-destructive ring-destructive/25",
        onClick && "hover:brightness-95",
        active && (positive ? "bg-success/20 ring-success/60" : "bg-destructive/20 ring-destructive/60")
      )}
    >
      {tag}
      {count != null ? <span className="tabular-nums opacity-70">{count}</span> : null}
    </Comp>
  );
}

/** Big average, stars, trend, and the 5→1 bars. Each bar filters the list (people expect to click them). */
function RatingOverview({ summary, rating, onRating, loading }) {
  const reduce = useReducedMotion();
  const total = summary.total || 0;
  const max = Math.max(1, ...Object.values(summary.distribution ?? {}));
  const trend = summary.last30Average && summary.prev30Average ? Math.round((summary.last30Average - summary.prev30Average) * 10) / 10 : null;
  return (
    <section className="surface-card grid gap-5 rounded-card p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-10 lg:grid-cols-1 lg:gap-5" aria-label="Rating overview">
      <div className="flex items-center gap-4 sm:flex-col sm:items-start sm:gap-2">
        <p className="font-num text-[3.25rem] leading-none font-semibold tabular-nums">{summary.averageRating > 0 ? summary.averageRating.toFixed(1) : "–"}</p>
        <div className="space-y-1">
          <Rating value={summary.averageRating || 0} />
          <p className="text-caption text-ink-neutral">
            {loading ? "Loading…" : total === 1 ? "From 1 review" : `From ${total} reviews`}
          </p>
          {trend != null && trend !== 0 ? (
            <p className={cn("text-caption font-semibold", trend > 0 ? "text-ink-success" : "text-ink-destructive")}>
              {summary.last30Average.toFixed(1)} in the last 30 days ({trend > 0 ? "up" : "down"} {Math.abs(trend).toFixed(1)})
            </p>
          ) : summary.last30Count ? (
            <p className="text-caption text-ink-neutral">{summary.last30Count} in the last 30 days</p>
          ) : null}
        </div>
      </div>
      <ul className="space-y-1">
        {[5, 4, 3, 2, 1].map((stars) => {
          const count = summary.distribution?.[stars] ?? 0;
          const active = rating === stars;
          const pct = total ? Math.round((count / total) * 100) : 0;
          return (
            <li key={stars}>
              <button
                type="button"
                onClick={() => onRating(active ? 0 : stars)}
                aria-pressed={active}
                disabled={!count && !active}
                className={cn(
                  "group grid h-9 w-full grid-cols-[2.5rem_1fr_3.5rem] items-center gap-3 rounded-full px-2 text-sm transition-colors disabled:cursor-default",
                  active ? "bg-portal/10" : "enabled:hover:bg-muted"
                )}
                aria-label={`${stars} star: ${count} reviews${active ? ", filtered" : ""}`}
              >
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                  {stars}
                  <Star className="size-3.5 text-ink-warning" weight="fill" aria-hidden />
                </span>
                <span className="h-2 overflow-hidden rounded-full bg-muted">
                  <motion.span
                    className={cn("block h-full rounded-full", stars >= 4 ? "bg-gold" : stars === 3 ? "bg-ink-warning/60" : "bg-destructive/70")}
                    initial={reduce ? false : { width: 0 }}
                    animate={{ width: `${(count / max) * 100}%` }}
                    transition={spring.soft}
                  />
                </span>
                <span className="text-right text-caption text-ink-neutral tabular-nums">
                  {count} <span className="opacity-70">({pct}%)</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StylistScores({ stylists, activeId, onPick }) {
  if (!stylists.length) return null;
  return (
    <section className="surface-card rounded-card p-5" aria-label="Stylist scores">
      <h3 className="section-title">Stylist scores</h3>
      <p className="mt-0.5 text-caption text-ink-neutral">Tap a stylist to see their reviews</p>
      <ul className="mt-3 divide-y divide-border/60">
        {stylists.map((s) => {
          const active = activeId === s.stylistId;
          return (
            <li key={s.stylistId}>
              <button
                type="button"
                onClick={() => onPick(active ? null : s)}
                aria-pressed={active}
                className={cn("-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors", active ? "bg-portal/10" : "hover:bg-muted")}
              >
                <AvatarBadge name={s.stylistName} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{s.stylistName || "Stylist"}</span>
                  <span className="block text-caption text-ink-neutral">{s.count === 1 ? "1 review" : `${s.count} reviews`}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums">
                  <Star className="size-4 text-ink-warning" weight="fill" aria-hidden />
                  {s.average.toFixed(1)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TagCloud({ tags, active, onPick }) {
  if (!tags.length) return null;
  return (
    <section className="surface-card rounded-card p-5" aria-label="What clients mention">
      <h3 className="section-title">What clients mention</h3>
      <p className="mt-0.5 text-caption text-ink-neutral">Picked by clients when they rate a visit</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {tags.map((t) => (
          <TagChip key={t.tag} tag={t.tag} count={t.count} active={active === t.tag} onClick={() => onPick(active === t.tag ? "" : t.tag)} />
        ))}
      </div>
    </section>
  );
}

function ReviewCard({ item, onOpen, index }) {
  const reduce = useReducedMotion();
  const replied = Boolean(item.adminResponse);
  const urgent = !replied && item.status !== "RESOLVED" && (item.type === "COMPLAINT" || (Number(item.rating) || 0) <= 2);
  return (
    <motion.li
      layout={!reduce}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ ...spring.soft, delay: Math.min(index, 10) * 0.035 }}
      className={cn("surface-card surface-card-hover relative flex min-w-0 flex-col gap-3 rounded-card p-4", urgent && "ring-2 ring-destructive/45")}
    >
      <button type="button" onClick={() => onOpen(item.id)} aria-label={`Open review from ${item.customerName}`} className="card-hit" />
      <div className="pointer-events-none flex items-start gap-3">
        <AvatarBadge name={item.customerName} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate font-semibold">{item.customerName}</p>
            <span className="shrink-0 text-caption text-ink-neutral">{timeAgo(item.createdAt)}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <Rating value={Number(item.rating) || 0} size="sm" />
            <span className="truncate text-caption text-ink-neutral">{[item.serviceName, item.stylistName].filter(Boolean).join(", ")}</span>
          </div>
        </div>
      </div>
      {item.comment ? <p className="pointer-events-none line-clamp-3 text-sm leading-relaxed">{item.comment}</p> : <p className="pointer-events-none text-sm text-ink-neutral">Rated without a comment</p>}
      {item.tags?.length ? (
        <div className="pointer-events-none flex flex-wrap gap-1.5">
          {item.tags.slice(0, 3).map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
          {item.tags.length > 3 ? <span className="self-center text-caption text-ink-neutral">+{item.tags.length - 3}</span> : null}
        </div>
      ) : null}
      <div className="pointer-events-none mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3">
        <div className="flex flex-wrap gap-1.5">
          <TypeChip type={item.type} />
          <StatusChip status={item.status} size="sm" />
        </div>
        {replied ? (
          <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink-success">
            <CheckCircle className="size-4" weight="fill" aria-hidden /> Replied
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-caption font-semibold text-ink-primary">
            <Reply className="size-4" aria-hidden /> Needs reply
          </span>
        )}
      </div>
    </motion.li>
  );
}

function DetailRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 size-4.5 shrink-0 text-ink-neutral" aria-hidden />
      <span className="w-20 shrink-0 text-sm text-ink-neutral">{label}</span>
      <span className="min-w-0 flex-1 text-sm font-semibold">{children}</span>
    </div>
  );
}

export default function AdminFeedbackPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [feedback, setFeedback] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [responseText, setResponseText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [nextStatus, setNextStatus] = useState("REVIEWED");
  const save = useAsyncAction({ successMs: 700 });
  const setSaveState = save.setState;

  const setFilter = (patch) => setFilters((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.status !== "ALL") params.set("status", filters.status);
      if (filters.type !== "ALL") params.set("type", filters.type);
      if (filters.rating) params.set("rating", String(filters.rating));
      if (filters.replied) params.set("replied", filters.replied);
      if (filters.stylistId) params.set("stylistId", filters.stylistId);
      if (filters.tag) params.set("tag", filters.tag);
      if (filters.sort !== "newest") params.set("sort", filters.sort);
      if (search) params.set("q", search);
      params.set("limit", "200");
      const data = await authFetch(`/api/admin/feedback?${params.toString()}`);
      setFeedback(data.feedback ?? []);
      setSummary({ ...EMPTY_SUMMARY, ...(data.summary ?? {}) });
      setLoadError("");
    } catch (error) {
      setLoadError(error.message ?? "Could not load feedback");
      throw error;
    } finally {
      setLoading(false);
    }
  }, [filters, search]);

  useEffect(() => {
    loadFeedback().catch(() => {});
  }, [loadFeedback]);

  const selectedIndex = feedback.findIndex((f) => f.id === selectedId);
  const selected = selectedIndex >= 0 ? feedback[selectedIndex] : null;

  const openReview = useCallback(
    (id) => {
      const item = feedback.find((f) => f.id === id);
      if (!item) return;
      setSelectedId(id);
      setResponseText(item.adminResponse ?? "");
      setNoteText(item.internalNote ?? "");
      setNextStatus(item.status === "OPEN" ? (item.type === "COMPLAINT" ? "REVIEWED" : "RESOLVED") : item.status);
      setSaveState("idle");
    },
    [feedback, setSaveState]
  );

  // ?stylist=<id> (Team page) starts filtered to that stylist.
  useEffect(() => {
    const stylistId = params.get("stylist");
    if (!stylistId) return;
    setFilters((f) => ({ ...f, stylistId, stylistName: summary.stylists?.find((st) => st.stylistId === stylistId)?.stylistName ?? f.stylistName }));
    if (summary.stylists?.length) {
      setParams(
        (p) => {
          p.delete("stylist");
          return p;
        },
        { replace: true }
      );
    }
  }, [params, setParams, summary.stylists]);

  useEffect(() => {
    const id = params.get("open");
    if (!id || !feedback.length) return;
    if (feedback.some((f) => f.id === id)) openReview(id);
    setParams(
      (p) => {
        p.delete("open");
        return p;
      },
      { replace: true }
    );
  }, [params, feedback, openReview, setParams]);

  // Arrow keys step through reviews while the panel is open (inbox-style triage).
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === "ArrowRight" && feedback[selectedIndex + 1]) openReview(feedback[selectedIndex + 1].id);
      if (e.key === "ArrowLeft" && feedback[selectedIndex - 1]) openReview(feedback[selectedIndex - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, selectedIndex, feedback, openReview]);

  async function submitResponse() {
    if (!selected) return;
    try {
      const data = await authFetch(`/api/admin/feedback/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, adminResponse: responseText, internalNote: noteText }),
      });
      const sent = Boolean(responseText.trim() && responseText.trim() !== (selected.adminResponse ?? ""));
      setFeedback((prev) => prev.map((item) => (item.id === data.feedback.id ? data.feedback : item)));
      notify.success(sent ? "Reply sent to the customer" : "Saved");
      // Inbox flow: after a reply, move straight on to the next review still waiting. Open it now,
      // before the refetch: with "Needs reply" on, the refetch drops the replied review, which would
      // otherwise close the panel and reopen it a moment later.
      const next = sent ? feedback.slice(selectedIndex + 1).concat(feedback.slice(0, selectedIndex)).find(needsReply) : null;
      if (next) openReview(next.id);
      loadFeedback().catch(() => {});
    } catch (error) {
      notify.error(error.message ?? "Could not save");
      throw error;
    }
  }

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.rating) chips.push({ key: "rating", label: `${filters.rating} star`, clear: { rating: 0 } });
    if (filters.replied) chips.push({ key: "replied", label: filters.replied === "no" ? "Needs reply" : "Replied", clear: { replied: "" } });
    if (filters.stylistId) chips.push({ key: "stylist", label: filters.stylistName || "Stylist", clear: { stylistId: "", stylistName: "" } });
    if (filters.tag) chips.push({ key: "tag", label: filters.tag, clear: { tag: "" } });
    return chips;
  }, [filters]);
  const filtered = activeChips.length > 0 || filters.status !== "ALL" || filters.type !== "ALL" || Boolean(search);
  const firstLoad = loading && !feedback.length && !loadError;
  const templates = selected ? templatesFor(Number(selected.rating) || 0) : [];
  const nextUp = useMemo(() => feedback.filter(needsReply).sort(urgencyOrder)[0] ?? null, [feedback]);
  const VIEW_TABS = [
    { value: "", label: "All" },
    { value: "no", label: "Needs reply", count: summary.unrepliedCount || undefined },
    { value: "yes", label: "Replied" },
  ];

  return (
    <AdminLayout pageTitle="Feedback" description="Ratings, replies and complaints">
      <div className="space-y-5">
        <FeedbackTriageHero
          summary={summary}
          nextUp={nextUp}
          onReply={openReview}
          onShowWaiting={() => setFilter({ replied: "no", status: "ALL", sort: "lowest" })}
          loading={firstLoad}
          fmtHours={fmtHours}
        />

        <div className="stat-strip grid-cols-2 lg:grid-cols-4">
          <StatCard icon={Star} label="Last 30 days" value={summary.last30Count} tone="primary" loading={firstLoad} />
          <StatCard
            icon={Flag}
            label="Open complaints"
            value={summary.openComplaints}
            tone="destructive"
            loading={firstLoad}
            onClick={() => setFilter({ type: "COMPLAINT", status: "OPEN" })}
          />
          <StatCard icon={CheckCircle} label="Resolved" value={summary.resolvedCount} tone="success" loading={firstLoad} onClick={() => setFilter({ status: "RESOLVED" })} />
          <StatCard icon={Clock} label="Avg reply time" value={summary.avgResponseHours} format={fmtHours} tone="gold" loading={firstLoad} />
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-col gap-3">
              <FilterTabs label="Show" options={VIEW_TABS} value={filters.replied} onChange={(replied) => setFilter({ replied })} size="md" />
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative block flex-1">
                  <span className="sr-only">Search reviews</span>
                  <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-neutral" aria-hidden />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search name, comment, service or stylist"
                    className="h-11 w-full rounded-full bg-card pr-4 pl-10 text-sm shadow-soft ring-1 ring-inset ring-border/60 outline-none placeholder:text-ink-neutral focus-visible:ring-2 focus-visible:ring-portal"
                  />
                </label>
                <label className="relative shrink-0">
                  <span className="sr-only">Sort</span>
                  <select
                    value={filters.sort}
                    onChange={(e) => setFilter({ sort: e.target.value })}
                    className="h-11 w-full appearance-none rounded-full bg-card pr-10 pl-4 text-sm font-semibold shadow-soft ring-1 ring-inset ring-border/60 outline-none focus-visible:ring-2 focus-visible:ring-portal sm:w-44"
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
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <FilterTabs label="Status" options={STATUS_TABS} value={filters.status} onChange={(status) => setFilter({ status })} />
                <FilterTabs label="Type" options={TYPE_TABS} value={filters.type} onChange={(type) => setFilter({ type })} />
              </div>
              {activeChips.length ? (
                <div className="flex flex-wrap items-center gap-2">
                  {activeChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setFilter(chip.clear)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-portal/10 pr-2 pl-3 text-caption font-semibold text-ink-primary hover:bg-portal/15"
                    >
                      {chip.label}
                      <X className="size-3.5" aria-label="Remove filter" />
                    </button>
                  ))}
                  <button type="button" onClick={() => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort }))} className="h-8 rounded-full px-2 text-caption font-semibold text-ink-neutral hover:text-foreground">
                    Clear all
                  </button>
                </div>
              ) : null}
              {!firstLoad && !loadError ? (
                <p className="text-caption text-ink-neutral" aria-live="polite">
                  {feedback.length === 1 ? "1 review" : `${feedback.length} reviews`}
                  {filtered ? " match" : ""}
                </p>
              ) : null}
            </div>

            {loadError && !feedback.length ? (
              <ErrorState title="Couldn't load feedback" description={loadError} onRetry={loadFeedback} />
            ) : firstLoad ? (
              <SkeletonList rows={4} />
            ) : !feedback.length ? (
              <EmptyState
                illustration="sparkle"
                title={filtered ? "No reviews match" : "No reviews yet"}
                description={filtered ? "Try a different filter or search." : "Clients can rate a visit once it's completed. Their reviews land here."}
                actionLabel={filtered ? "Clear filters" : undefined}
                onAction={
                  filtered
                    ? () => {
                        setFilters(DEFAULT_FILTERS);
                        setSearchText("");
                      }
                    : undefined
                }
              />
            ) : (
              <ul className="grid gap-3 xl:grid-cols-2">
                <AnimatePresence initial={false}>
                  {feedback.map((item, index) => (
                    <ReviewCard key={item.id} item={item} index={index} onOpen={openReview} />
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>

          <aside className="space-y-5">
            <RatingOverview summary={summary} rating={filters.rating} onRating={(rating) => setFilter({ rating })} loading={firstLoad} />
            <StylistScores stylists={summary.stylists ?? []} activeId={filters.stylistId} onPick={(s) => setFilter(s ? { stylistId: s.stylistId, stylistName: s.stylistName } : { stylistId: "", stylistName: "" })} />
            <TagCloud tags={summary.tags ?? []} active={filters.tag} onPick={(tag) => setFilter({ tag })} />
          </aside>
        </div>
      </div>

      <SlideOver
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={selected?.customerName ?? "Review"}
        description={selected ? `${selected.type === "COMPLAINT" ? "Complaint" : "Review"}, ${timeAgo(selected.createdAt)}` : undefined}
        icon={selected?.type === "COMPLAINT" ? Flag : MessageSquareHeart}
        tone={selected?.type === "COMPLAINT" ? "destructive" : undefined}
        size="lg"
        footer={
          <div className="flex w-full items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => feedback[selectedIndex - 1] && openReview(feedback[selectedIndex - 1].id)}
                disabled={selectedIndex <= 0}
                aria-label="Previous review"
                className="grid size-11 place-items-center rounded-full ring-1 ring-inset ring-border hover:bg-muted disabled:opacity-40"
              >
                <CaretLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => feedback[selectedIndex + 1] && openReview(feedback[selectedIndex + 1].id)}
                disabled={selectedIndex < 0 || selectedIndex >= feedback.length - 1}
                aria-label="Next review"
                className="grid size-11 place-items-center rounded-full ring-1 ring-inset ring-border hover:bg-muted disabled:opacity-40"
              >
                <CaretRight className="size-4" aria-hidden />
              </button>
              <span className="ml-1 hidden text-caption text-ink-neutral tabular-nums sm:inline">
                {selectedIndex + 1} of {feedback.length}
              </span>
            </div>
            <ButtonLoadingMorph className="ml-auto" icon={Send} state={save.state} loadingLabel="Saving…" successLabel="Saved" onClick={() => save.run(submitResponse)}>
              {responseText.trim() && responseText.trim() !== (selected?.adminResponse ?? "") ? (feedback.some((f) => f.id !== selected?.id && needsReply(f)) ? "Send and next" : "Send reply") : "Save"}
            </ButtonLoadingMorph>
          </div>
        }
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Rating value={Number(selected.rating) || 0} size="lg" />
              <span className="font-num text-title font-semibold tabular-nums">{Number(selected.rating) || 0}.0</span>
              <TypeChip type={selected.type} />
              <StatusChip status={selected.status} size="sm" />
            </div>

            <div className="divide-y divide-border/60 rounded-2xl surface-well px-4">
              <DetailRow icon={Scissors} label="Service">
                {selected.serviceName || "–"}
              </DetailRow>
              <DetailRow icon={Star} label="Stylist">
                {selected.stylistName || "–"}
              </DetailRow>
              <DetailRow icon={Clock} label="Received">
                {new Date(selected.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
              </DetailRow>
            </div>

            <section aria-label="Conversation" className="space-y-3">
              <div className="flex items-start gap-3">
                <AvatarBadge name={selected.customerName} size="sm" />
                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-muted/70 px-4 py-3">
                  <p className="text-caption font-semibold text-ink-neutral">{selected.customerName}</p>
                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{selected.comment || "Rated the visit without a comment."}</p>
                  {selected.tags?.length ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {selected.tags.map((tag) => (
                        <TagChip key={tag} tag={tag} />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              {selected.adminResponse ? (
                <div className="flex items-start justify-end gap-3">
                  <div className="min-w-0 max-w-[85%] rounded-2xl rounded-tr-md bg-portal/12 px-4 py-3">
                    <p className="text-caption font-semibold text-ink-primary">
                      Your reply{selected.respondedAt ? `, ${timeAgo(selected.respondedAt)}` : ""}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{selected.adminResponse}</p>
                  </div>
                </div>
              ) : null}
            </section>

            <section className="space-y-2.5" aria-label="Reply">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{selected.adminResponse ? "Edit your reply" : "Reply"}</span>
                <span className="text-caption text-ink-neutral">Quick start:</span>
                {templates.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => setResponseText(t.text.replaceAll("{name}", firstName(selected.customerName)))}
                    className="inline-flex h-8 items-center rounded-full bg-muted px-3 text-caption font-semibold hover:bg-muted/70"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <FloatingLabelInput
                as="textarea"
                label="Message to the customer"
                maxLength={2000}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                hint={`The customer is notified when you send it. ${responseText.length}/2000`}
              />
            </section>

            <section className="space-y-2" aria-label="Status">
              <p className="text-sm font-semibold">Status</p>
              <FilterTabs label="Status" options={STATUS_TABS.filter((t) => t.value !== "ALL")} value={nextStatus} onChange={setNextStatus} size="md" />
            </section>

            <section className="space-y-2" aria-label="Internal note">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <NotePencil className="size-4" aria-hidden /> Internal note
              </p>
              <FloatingLabelInput as="textarea" label="Only your team sees this" maxLength={2000} rows={2} value={noteText} onChange={(e) => setNoteText(e.target.value)} />
            </section>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate(`/admin-dashboard/appointments?q=${encodeURIComponent(selected.customerName)}`)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset ring-border hover:bg-muted"
              >
                <ArrowSquareOut className="size-4" aria-hidden /> Their bookings
              </button>
              {selected.stylistId ? (
                <button
                  type="button"
                  onClick={() => {
                    setFilter({ stylistId: selected.stylistId, stylistName: selected.stylistName });
                    setSelectedId(null);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset ring-border hover:bg-muted"
                >
                  <ChatsCircle className="size-4" aria-hidden /> All reviews for {firstName(selected.stylistName)}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </SlideOver>
    </AdminLayout>
  );
}
