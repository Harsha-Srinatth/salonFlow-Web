"use client";

import { BrandLoader, ErrorState, IconButton, PullToRefresh } from "@/components/kit";
import { LiveQueueBoard } from "@/receptionist/components/live-queue-board";
import { NextArrivals } from "@/receptionist/components/next-arrivals";
import { PaymentSheet } from "@/receptionist/components/payment-sheet";
import { ReceptionCancelSheet } from "@/receptionist/components/reception-cancel-sheet";
import { StylistFloor } from "@/receptionist/components/stylist-floor";
import { DayHero, OpsStrip } from "@/receptionist/components/today-overview";
import { useDelayAlerts } from "@/receptionist/hooks/use-delay-alerts";
import { useReceptionBootstrap } from "@/receptionist/hooks/use-reception-bootstrap";
import { useReceptionSession } from "@/receptionist/hooks/use-reception-session";
import { computeOpsMetrics } from "@/receptionist/lib/booking-utils";
import { ReceptionLayout } from "@/receptionist/portal/reception-layout";
import { fetchReceptionBookings, fetchReceptionQueue } from "@/store/reception-bookings-slice";
import { ArrowsClockwise as RefreshCw } from "@phosphor-icons/react";
import { formatIsoDate, salonDateIso } from "@/lib/salon-date";
import { useCallback, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export default function ReceptionDashboardPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, user } = useReceptionSession();
  const { bookings, queue, queueLoading, loading: bookingsLoading, stylists, realtimeConnected, updatingBookingId, error } = useSelector(
    (state) => state.receptionBookings
  );
  useReceptionBootstrap({ enabled: Boolean(user) });
  const alertBookings = useMemo(() => {
    const seen = new Set();
    return [...bookings, ...queue].filter((booking) => {
      if (!booking?.id || seen.has(booking.id)) return false;
      seen.add(booking.id);
      return true;
    });
  }, [bookings, queue]);
  const { nowMs, isCriticalDelay } = useDelayAlerts(alertBookings);
  // Minute resolution is enough for the counters; avoids recomputing on every 1s tick.
  const nowMinute = Math.floor(nowMs / 60000);
  const metrics = useMemo(() => computeOpsMetrics(bookings, queue, nowMinute * 60000), [bookings, queue, nowMinute]);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [collectFor, setCollectFor] = useState(null);
  // "#collect-payment" (FAB, command palette, old quick-action links) opens the payment sheet.
  const paymentOpen = location.hash === "#collect-payment" || Boolean(collectFor);
  const closePayment = (open) => {
    if (open) return;
    setCollectFor(null);
    if (location.hash) navigate(location.pathname, { replace: true });
  };

  const refresh = useCallback(
    () => Promise.all([dispatch(fetchReceptionBookings()), dispatch(fetchReceptionQueue())]),
    [dispatch]
  );

  if (loading) return <BrandLoader className="py-24" label="Opening the desk…" />;
  if (!user) return null;

  const firstLoad = (bookingsLoading || queueLoading) && !bookings.length && !queue.length;
  const today = formatIsoDate(salonDateIso(0), { weekday: "long", day: "numeric", month: "long" });

  return (
    <ReceptionLayout
      pageTitle={`${greeting()}, ${user.name?.split(" ")[0] ?? "there"}`}
      pageSubtitle={today}
      realtimeConnected={realtimeConnected}
      user={user}
      hideFab
      actions={<IconButton icon={RefreshCw} label="Refresh" className="hidden sm:inline-grid" onClick={() => void refresh()} />}
    >
      <PullToRefresh onRefresh={refresh}>
        {error && !bookings.length && !queue.length ? (
          <ErrorState title="Couldn't load today" description={error} onRetry={refresh} />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 [&>*]:min-w-0">
            {/* Main column: the day, its numbers, and the live queue */}
            <div className="space-y-6 lg:col-span-8">
              <DayHero metrics={metrics} loading={firstLoad} />
              <OpsStrip metrics={metrics} loading={firstLoad} />
              <div className="lg:hidden">
                <NextArrivals queue={queue} nowMs={nowMinute * 60000} />
              </div>
              <section id="live-queue" aria-label="Live queue" className="scroll-mt-24">
                <SectionTitle title="Live queue" note={realtimeConnected ? "Updates as stylists start and finish" : "Pull down or refresh to update"} />
                <LiveQueueBoard
                  queue={queue}
                  loading={queueLoading}
                  nowMs={nowMinute * 60000}
                  isCriticalDelay={isCriticalDelay}
                  updatingBookingId={updatingBookingId}
                  onCancel={setCancelTarget}
                  onCollect={(booking) => setCollectFor(booking.id)}
                />
              </section>
            </div>

            {/* Side column (desktop): who's arriving and who's free */}
            <aside className="space-y-6 lg:col-span-4" aria-label="Arrivals and stylists">
              <div className="hidden lg:block">
                <NextArrivals queue={queue} nowMs={nowMinute * 60000} stacked />
              </div>
              <StylistFloor stylists={stylists} queue={queue} loading={firstLoad} stacked />
            </aside>
          </div>
        )}
      </PullToRefresh>

      <ReceptionCancelSheet booking={cancelTarget} open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)} />
      <PaymentSheet open={paymentOpen} onOpenChange={closePayment} initialBookingId={collectFor} />
    </ReceptionLayout>
  );
}

function SectionTitle({ title, note }) {
  return (
    <div className="mb-3">
      <h2 className="section-title">{title}</h2>
      {note ? <p className="mt-0.5 text-caption text-ink-neutral">{note}</p> : null}
    </div>
  );
}
