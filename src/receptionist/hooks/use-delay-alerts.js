"use client";

import { isCriticalDelay } from "@/receptionist/lib/booking-utils";
import { useEffect, useState } from "react";
import { toast } from "@/lib/notify";

/*
 * Bookings already announced as over time, shared by every reception page for the life of the tab.
 * It used to live in each page's hook, so moving between Today and Schedule replayed the toast and
 * the beep for the same booking every time.
 */
const alerted = new Set();
const alertedRef = { current: alerted };

export function useDelayAlerts(bookings = []) {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    // Labels and the 10-minute overtime check are minute-level; a 1s tick re-rendered the whole
    // reception board (and re-measured every card's layout animation) every second.
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const criticalStarted = bookings.filter((booking) => isCriticalDelay(booking, nowMs));
    const criticalIds = new Set(criticalStarted.map((booking) => booking.id));

    // Forget bookings that are no longer over time (finished), but only ones this page can see,
    // so a page that loads a smaller list can't make another page re-announce.
    const visibleIds = new Set(bookings.map((booking) => booking.id));
    for (const id of alertedRef.current) {
      if (visibleIds.has(id) && !criticalIds.has(id)) alertedRef.current.delete(id);
    }

    for (const booking of criticalStarted) {
      if (alertedRef.current.has(booking.id)) continue;
      alertedRef.current.add(booking.id);
      toast.error(`Over time: ${booking.customer}`, { description: `${booking.service}, 10+ min past the planned time` });
      try {
        const context = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(880, context.currentTime);
        gain.gain.setValueAtTime(0.0001, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.2, context.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.35);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(context.currentTime);
        oscillator.stop(context.currentTime + 0.35);
        // Closing immediately would tear down the context before the scheduled
        // tone actually renders, so the alert sound never plays. Wait for it to
        // finish, then close so contexts don't pile up over a long shift (Safari
        // in particular caps the number of concurrent AudioContexts).
        window.setTimeout(() => {
          context.close().catch(() => {});
        }, 400);
      } catch {
        // Browser may block autoplay
      }
    }
  }, [bookings, nowMs]);

  return { nowMs, isCriticalDelay: (booking) => isCriticalDelay(booking, nowMs) };
}
