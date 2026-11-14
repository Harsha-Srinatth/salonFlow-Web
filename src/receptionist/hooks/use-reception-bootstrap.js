"use client";

import {
  connectReceptionRealtime,
  disconnectReceptionRealtime,
  fetchReceptionBookings,
  fetchReceptionQueue,
  fetchReceptionServices,
  fetchReceptionStylists,
} from "@/store/reception-bookings-slice";
import { useEffect } from "react";
import { useDispatch } from "react-redux";

/*
 * Loads reception data and opens the live socket once, shared by every page that asks.
 * Moving between pages unmounts one page before the next mounts, so the count briefly hits zero;
 * the disconnect waits a moment and is cancelled when the next page arrives. Before, every tab
 * switch dropped the socket, reconnected it and refetched all bookings.
 */
let refCount = 0;
let active = false;
let disconnectTimer = null;
const LINGER_MS = 1500;

export function useReceptionBootstrap({ enabled = true } = {}) {
  const dispatch = useDispatch();

  useEffect(() => {
    if (!enabled) return undefined;

    refCount += 1;
    if (disconnectTimer) {
      window.clearTimeout(disconnectTimer);
      disconnectTimer = null;
    }
    if (!active) {
      active = true;
      void dispatch(fetchReceptionBookings());
      void dispatch(fetchReceptionQueue());
      void dispatch(fetchReceptionStylists());
      void dispatch(fetchReceptionServices());
      void dispatch(connectReceptionRealtime());
    }

    return () => {
      refCount = Math.max(0, refCount - 1);
      if (refCount === 0) {
        disconnectTimer = window.setTimeout(() => {
          disconnectTimer = null;
          if (refCount === 0 && active) {
            active = false;
            void dispatch(disconnectReceptionRealtime());
          }
        }, LINGER_MS);
      }
    };
  }, [dispatch, enabled]);
}
