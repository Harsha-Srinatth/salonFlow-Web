"use client";

import { toApiUrl } from "@/lib/api-base";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import { connectStaffBookingsSocket, disconnectStaffBookingsSocket } from "@/lib/realtime/admin-bookings-socket";
import { staffApiFetch } from "@/lib/staff-auth-client";
import { buildAppointmentCardModels } from "@/employee/lib/queue-utils";
import { formatMoney } from "@/lib/format";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/notify";

function useEmployeeQueueState({ user, enabled = true }) {
  const [queue, setQueue] = useState([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState(null);
  const [mutatingId, setMutatingId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const loadQueue = useCallback(async () => {
    try {
      const res = await staffApiFetch(toApiUrl("/api/staff/queue"));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not load your bookings");
      setQueue(data.queue ?? []);
      setQueueError(null);
    } catch (e) {
      setQueueError(e instanceof Error ? e.message : "Could not load your bookings");
    }
  }, []);

  // Per-second only while a service is running (its elapsed timer is on screen); otherwise the
  // labels are minute-level, so don't re-render the whole stylist dashboard every second.
  const hasRunning = queue.some((b) => b.status === "STARTED");
  useEffect(() => {
    if (!enabled) return undefined;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), hasRunning ? 1000 : 30_000);
    return () => window.clearInterval(timer);
  }, [enabled, hasRunning]);

  useEffect(() => {
    if (!enabled || !user) return;
    let mounted = true;
    setQueueLoading(true);
    void loadQueue().finally(() => {
      if (mounted) setQueueLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [enabled, loadQueue, user]);

  useEffect(() => {
    if (!enabled || !user) return;
    let mounted = true;
    void (async () => {
      const token = await getFirebaseIdToken().catch(() => null);
      await connectStaffBookingsSocket({
        token,
        // Real connection state (not just "connect() was called"), so the reconnect banner is honest.
        onConnect: () => mounted && setRealtimeConnected(true),
        onDisconnect: () => mounted && setRealtimeConnected(false),
        onBookingUpdated: (booking) => {
          if (!mounted || !booking?.id) return;
          void loadQueue();
          setQueue((current) => {
            const index = current.findIndex((item) => item.id === booking.id);
            if (index >= 0) {
              const next = [...current];
              if (["COMPLETED", "CANCELLED", "NO-SHOW"].includes(booking.status)) {
                next.splice(index, 1);
                return next;
              }
              next[index] = booking;
              return next;
            }
            if (booking.stylistId === user.id && !["COMPLETED", "CANCELLED", "NO-SHOW"].includes(booking.status ?? "")) {
              return [...current, booking];
            }
            return current;
          });
        },
        onServiceCatalogUpdated: () => {},
      });
    })();
    return () => {
      mounted = false;
      setRealtimeConnected(false);
      disconnectStaffBookingsSocket();
    };
  }, [enabled, loadQueue, user]);

  const cards = useMemo(() => buildAppointmentCardModels(queue, nowMs), [nowMs, queue]);

  /** Resolves on success; throws (after a toast) on failure so buttons can show their error state. */
  async function startBooking(bookingId) {
    setMutatingId(bookingId);
    try {
      const res = await staffApiFetch(toApiUrl(`/api/staff/bookings/${bookingId}/start`), { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not start booking");
      toast.success("Service started");
      await loadQueue();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start booking");
      throw e;
    } finally {
      setMutatingId(null);
    }
  }

  async function completeBooking(bookingId) {
    setMutatingId(bookingId);
    try {
      const res = await staffApiFetch(toApiUrl(`/api/staff/bookings/${bookingId}/complete`), { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not complete booking");
      const penalty = Number(data?.booking?.penaltyAmount ?? 0);
      if (penalty > 0) toast.warning("Completed with penalty", { description: formatMoney(penalty, { decimals: true }) });
      else toast.success("Service completed");
      await loadQueue();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete booking");
      throw e;
    } finally {
      setMutatingId(null);
    }
  }

  return {
    queue,
    cards,
    queueLoading,
    queueError,
    mutatingId,
    nowMs,
    realtimeConnected,
    loadQueue,
    startBooking,
    completeBooking,
  };
}

/*
 * One queue and one live socket for the whole stylist portal. Each page used to run its own copy, so
 * moving between My day and Bookings refetched everything and dropped/reconnected the socket, and the
 * Profile page had no live connection at all. The provider lives in the persistent shell.
 */
const EmployeeQueueContext = createContext(null);

export function EmployeeQueueProvider({ user, children }) {
  const value = useEmployeeQueueState({ user, enabled: Boolean(user) });
  return createElement(EmployeeQueueContext.Provider, { value }, children);
}

/** The shared queue when inside the shell; a page-local one otherwise (route fallback). */
export function useEmployeeQueue({ user, enabled = true } = {}) {
  const shared = useContext(EmployeeQueueContext);
  const local = useEmployeeQueueState({ user, enabled: !shared && enabled });
  return shared ?? local;
}
