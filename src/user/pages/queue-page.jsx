"use client";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Warning as AlertTriangle, BellRinging as BellRing, CalendarPlus, Clock as Clock3, HourglassMedium as Hourglass, Info, ArrowsClockwise as RefreshCw, Scissors, Ticket, UserCircle as UserRound, UsersThree as Users, WifiHigh as Wifi, WifiSlash as WifiOff, Lightning as Zap } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { EmptyState, ErrorState, IconButton, PullToRefresh, QueuePosition, StatusChip } from "@/components/kit";
import { SkeletonList, SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { haptic, spring } from "@/components/motion/presets";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { QUEUE_CONFIDENCE_LABEL, formatClockTime, formatWaitLabel } from "@/lib/queue-utils";
import { connectQueueRealtime, disconnectQueueRealtime, fetchMyQueueStatus, fetchQueueBoard } from "@/store/queue-slice";
import { useCustomerText } from "../portal/user-frame-context";
import { UserLayout } from "../portal/user-layout";
import { SectionHeading } from "../components/section-heading";

/** Fallback poll cadence used only while the websocket is down. */
const OFFLINE_POLL_MS = 30000;
/** Top-up cadence for a ticket that sits beyond the capped public board. */
const STALE_TICKET_POLL_MS = 60000;
/** "Your turn soon" once this close (one person ahead or fewer, or within this many minutes). */
const SOON_MINUTES = 10;

const waitFmt = (n) => formatWaitLabel(n);
const avgFmt = (n) => (Math.round(n) > 0 ? formatWaitLabel(n) : "None");

function TurnSoonBanner({ entry }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      role="status"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8 }}
      transition={spring.bouncy}
      className="relative flex items-center gap-3 overflow-hidden rounded-card bg-success/12 p-4 shadow-[inset_0_0_0_1px_hsl(var(--success)/0.3)]"
    >
      <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-success text-success-foreground">
        <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-success/50" />
        <BellRing className="relative size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[1.25rem] text-ink-success">Your turn soon</span>
        <span className="block text-caption text-ink-neutral">
          Head to the salon, {entry.peopleAhead ? `${entry.peopleAhead} ahead of you` : "you're next"}
        </span>
      </span>
    </motion.div>
  );
}

/** Not in the queue: the salon's state now, as this page's one lacquer surface. */
function SalonNowHero({ next, summary }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  const headline = next === 0
    ? text("A stylist is free now", "స్టైలిస్ట్ ఇప్పుడు ఖాళీగా ఉన్నారు")
    : next != null
      ? text(`Next stylist free in ${formatWaitLabel(next)}`, `ఇంకో ${next} నిమిషాల్లో స్టైలిస్ట్ ఖాళీ అవుతారు`)
      : text("Come in or book a time", "నేరుగా రండి లేదా బుక్ చేయండి");
  return (
    <section aria-label="Salon right now" className="surface-lacquer flex min-h-56 flex-col justify-between gap-8 rounded-card p-6 sm:p-8">
      <div>
        <p className="flex items-center gap-2 text-caption font-semibold text-white/70">
          <span className="relative grid size-2">
            <span aria-hidden className="kit-live-ping absolute inset-0 rounded-full bg-emerald-300" />
            <span className="relative size-2 rounded-full bg-emerald-300" />
          </span>
          {text("You’re not in line", "మీరు వెయిటింగ్‌లో లేరు")}
        </p>
        <p className="mt-3 max-w-md font-display text-[1.75rem] leading-[1.12] sm:text-[2.125rem]">{headline}</p>
        {summary ? (
          <p className="mt-2 text-sm text-white/75">
            {summary.waitingCount ?? 0} {text("waiting", "మంది వెయిటింగ్")}, {summary.inServiceCount ?? 0} {text("getting a service", "మందికి సర్వీస్ జరుగుతోంది")}
          </p>
        ) : null}
      </div>
      <motion.div whileTap={reduce ? undefined : { scale: 0.97 }} className="w-fit">
        <Link to="/user-dashboard/appointments" className="shine inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[hsl(var(--lacquer-base))]">
          <CalendarPlus className="size-4" aria-hidden /> {text("Book a time", "బుక్ చేయండి")}
        </Link>
      </motion.div>
    </section>
  );
}

/** Queue numbers as one divided strip (2 x 2 on phones, 4 across wider). */
function QueueStats({ summary, next }) {
  const cells = [
    { icon: Users, label: "Waiting", value: String(summary.waitingCount ?? 0) },
    { icon: Scissors, label: "In a chair", value: String(summary.inServiceCount ?? 0) },
    { icon: Hourglass, label: "Average wait", value: avgFmt(Number(summary.averageWaitMinutes ?? 0)) },
    { icon: Zap, label: "Next free", value: waitFmt(Number(next ?? 0)) },
  ];
  return (
    <section aria-label="Queue numbers" className="surface-card grid grid-cols-2 overflow-hidden rounded-card sm:grid-cols-4">
      {cells.map(({ icon: Icon, label, value }, i) => (
        <div key={label} className={cn("flex min-w-0 flex-col gap-2 p-4 sm:p-5", i % 2 === 1 && "border-l border-border/70", i > 1 && "border-t border-border/70 sm:border-t-0", i === 2 && "sm:border-l")}>
          <span className="flex items-center gap-1.5 text-caption font-semibold text-ink-neutral">
            <Icon className="size-3.5" aria-hidden /> {label}
          </span>
          <span className="truncate font-display text-[1.5rem] leading-none tabular-nums">{value}</span>
        </div>
      ))}
    </section>
  );
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="surface-card min-w-0 rounded-2xl p-3">
      <p className="flex items-center gap-1.5 text-caption text-ink-neutral">
        <Icon className="size-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function BoardRow({ entry, isMine }) {
  const reduce = useReducedMotion();
  const inService = entry.status === "STARTED";
  return (
    <motion.li
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }}
      transition={spring.soft}
      className={cn("flex items-center gap-3 rounded-2xl p-3", isMine ? "bg-portal/[0.07] shadow-[0_0_0_2px_hsl(var(--portal-accent))]" : "surface-card")}
    >
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full font-display text-[1.0625rem] tabular-nums", inService ? "bg-info/12 text-ink-info" : "surface-well")}>
        {inService ? <Scissors className="size-4" aria-hidden /> : (entry.salonPosition ?? "–")}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate text-sm font-semibold">
          <span className="tabular-nums">#{entry.ticket}</span>
          {isMine ? <span className="rounded-full bg-portal px-2 py-0.5 text-micro font-bold text-portal-foreground">You</span> : null}
        </p>
        <p className="truncate text-caption text-ink-neutral">
          {entry.serviceName}
          {entry.stylistName ? `, ${entry.stylistName}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold tabular-nums">{formatWaitLabel(inService ? entry.remainingMinutes : entry.waitMinutes)}</p>
        <p className="text-micro text-ink-neutral">{inService ? "left" : formatClockTime(entry.expectedStartAt)}</p>
      </div>
      <StatusChip status={entry.status} audience="customer" size="sm" iconOnly />
    </motion.li>
  );
}

export default function UserQueuePage() {
  const text = useCustomerText();
  const dispatch = useDispatch();
  const { appUser } = useAuth();
  const { board, boardLoading, boardError, mine, mineLoading, mineError, mineStale, realtimeConnected } = useSelector((state) => state.queue);
  const userId = appUser?.id;

  useEffect(() => {
    if (!userId) return undefined;
    void dispatch(fetchQueueBoard());
    void dispatch(fetchMyQueueStatus());
    void dispatch(connectQueueRealtime({ userId }));
    return () => {
      void dispatch(disconnectQueueRealtime());
    };
  }, [dispatch, userId]);

  // Degradation path only: while the push channel is healthy the board refreshes itself.
  useEffect(() => {
    if (!userId || realtimeConnected) return undefined;
    const timer = window.setInterval(() => void dispatch(fetchQueueBoard()), OFFLINE_POLL_MS);
    return () => window.clearInterval(timer);
  }, [dispatch, realtimeConnected, userId]);

  useEffect(() => {
    if (!userId || !mineStale) return undefined;
    const timer = window.setInterval(() => void dispatch(fetchMyQueueStatus()), STALE_TICKET_POLL_MS);
    return () => window.clearInterval(timer);
  }, [dispatch, mineStale, userId]);

  const refresh = useCallback(() => Promise.allSettled([dispatch(fetchQueueBoard()), dispatch(fetchMyQueueStatus())]), [dispatch]);

  const summary = board?.summary ?? mine?.summary ?? null;
  const myTickets = new Set((mine?.entries ?? []).map((entry) => entry.ticket));
  const active = mine?.current ?? null;
  const isFirstLoad = (boardLoading || mineLoading) && !board && !mine;
  const refreshing = boardLoading || mineLoading;
  const next = summary?.nextWalkInWaitMinutes;
  const inService = active?.status === "STARTED";
  const soon = Boolean(active) && !inService && ((active.peopleAhead ?? 99) <= 1 || (active.waitMinutes ?? 99) <= SOON_MINUTES);

  // A gentle nudge the first time the customer's turn gets close.
  const nudged = useRef(false);
  useEffect(() => {
    if (soon && !nudged.current) {
      nudged.current = true;
      // Vibration needs a prior user gesture; skip it (and the console warning) on a cold load.
      if (navigator.userActivation?.hasBeenActive) haptic("warning");
      notify.info("Your turn is close", { description: "Head to the salon" });
    }
  }, [soon]);

  return (
    <UserLayout
      pageTitle="Live queue"
      subtitle={text("See how long you may have to wait.", "ఎంతసేపు వెయిట్ చేయాలో చూడండి.")}
      actions={
        <>
          <span
            className={cn("hidden h-8 items-center gap-1.5 rounded-full px-3 text-caption font-semibold sm:inline-flex", realtimeConnected ? "bg-success/12 text-ink-success" : "bg-muted text-ink-neutral")}
          >
            {realtimeConnected ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
            {realtimeConnected ? "Live" : "Offline"}
          </span>
          <IconButton icon={RefreshCw} label="Refresh" disabled={refreshing} onClick={() => void refresh()} className={cn("hidden sm:inline-grid", refreshing && "[&_svg]:animate-spin")} />
        </>
      }
    >
      <PullToRefresh onRefresh={refresh}>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 [&>*]:min-w-0">
          <div className="space-y-4 lg:col-span-7">
            {(boardError || mineError) && (board || mine) ? (
              <p role="alert" className="flex items-center gap-2 rounded-2xl bg-destructive/12 p-3 text-sm font-semibold text-ink-destructive">
                <AlertTriangle className="size-4 shrink-0" aria-hidden /> {boardError ?? mineError}
              </p>
            ) : null}

            <AnimatePresence>{soon ? <TurnSoonBanner key="soon" entry={active} /> : null}</AnimatePresence>

            {isFirstLoad ? (
              <SkeletonShimmer className="h-56 rounded-card" />
            ) : (boardError || mineError) && !board && !mine ? (
              <ErrorState title="Queue unavailable" onRetry={refresh} offline={typeof navigator !== "undefined" && navigator.onLine === false} />
            ) : active ? (
              <>
                <QueuePosition
                  position={active.positionInLane ?? active.salonPosition ?? 1}
                  peopleAhead={active.peopleAhead ?? 0}
                  waitMinutes={inService ? active.remainingMinutes : active.waitMinutes}
                  status={active.status}
                  ticket={active.ticket}
                />
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <Fact icon={Clock3} label={inService ? "Done by" : "Starts"} value={formatClockTime(inService ? active.expectedEndAt : active.expectedStartAt)} />
                  <Fact icon={Ticket} label="Salon spot" value={inService ? "In chair" : (active.salonPosition ?? "–")} />
                  <Fact icon={Scissors} label="Service" value={active.serviceName} />
                  <Fact icon={UserRound} label="Stylist" value={active.stylistName ?? "Pending"} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {active.delayMinutes > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/14 px-3 py-1.5 text-caption font-semibold text-ink-warning">
                      <Clock3 className="size-3.5" aria-hidden /> Running {formatWaitLabel(active.delayMinutes)} late
                    </span>
                  ) : null}
                  {active.needsAssignment ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/12 px-3 py-1.5 text-caption font-semibold text-ink-destructive">
                      <AlertTriangle className="size-3.5" aria-hidden /> Stylist pending
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-caption font-semibold text-ink-neutral">
                    <Info className="size-3.5" aria-hidden /> {QUEUE_CONFIDENCE_LABEL[summary?.confidence] ?? QUEUE_CONFIDENCE_LABEL.LOW}
                  </span>
                </div>
              </>
            ) : (
              <SalonNowHero next={next} summary={summary} />
            )}

            {summary ? <QueueStats summary={summary} next={next} /> : null}
          </div>

          <section className="lg:col-span-5" aria-label="Live board">
            <SectionHeading title={text("People waiting", "వెయిట్ చేస్తున్నవాళ్లు")} note={board?.entries?.length ? text(`${board.entries.length} in line`, `${board.entries.length} మంది`) : undefined} />
            {board?.entries?.length ? (
              <LayoutGroup>
                <ol className="space-y-2">
                  <AnimatePresence initial={false}>
                    {board.entries.map((entry) => (
                      <BoardRow key={entry.ticket} entry={entry} isMine={myTickets.has(entry.ticket)} />
                    ))}
                  </AnimatePresence>
                </ol>
              </LayoutGroup>
            ) : isFirstLoad ? (
              <SkeletonList rows={4} label="Loading queue" />
            ) : (
              <EmptyState variant="row" illustration="queue" title={text("No one waiting", "ఎవరూ వెయిట్ చేయడం లేదు")} />
            )}
            {board?.truncated ? (
              <p className="mt-3 text-caption text-ink-neutral">
                Showing {board.entries.length} of {board.totalEntries}
              </p>
            ) : null}
          </section>
        </div>
      </PullToRefresh>
    </UserLayout>
  );
}
