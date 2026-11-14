"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CaretDown, ClockCounterClockwise, Prohibit, Sparkle } from "@phosphor-icons/react";
import { useState } from "react";
import { BrandDots } from "@/components/kit";
import { spring } from "@/components/motion/presets";
import { toApiUrl } from "@/lib/api-base";
import { formatIsoDate, salonDateOf } from "@/lib/salon-date";
import { staffApiFetch } from "@/lib/staff-auth-client";
import { cn } from "@/lib/utils";

const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
const shortDay = (iso) => formatIsoDate(salonDateOf(iso), { day: "numeric", month: "short" });

/**
 * "Client history" on a stylist's appointment: which visit this is, what they usually have, the
 * last few services, and a heads-up on missed bookings. Loads on first open, only for the
 * stylist's own bookings (the API checks).
 */
export function ClientHistory({ bookingId, onDark = false }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState({ status: "idle", history: null });

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || state.status === "ready" || state.status === "loading") return;
    setState({ status: "loading", history: null });
    try {
      const res = await staffApiFetch(toApiUrl(`/api/staff/bookings/${bookingId}/client`));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      setState({ status: "ready", history: data.history ?? null });
    } catch {
      setState({ status: "error", history: null });
    }
  }

  const h = state.history;
  return (
    <div className={cn("mt-3 rounded-2xl", onDark ? "bg-white/10" : "surface-well")}>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex h-11 w-full items-center gap-2 px-3.5 text-left text-sm font-semibold">
        <ClockCounterClockwise className={cn("size-4 shrink-0", onDark ? "text-white/80" : "text-portal")} aria-hidden />
        <span className="flex-1">Client history</span>
        <CaretDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="body"
            initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={spring.soft}
            className="overflow-hidden"
          >
            <div className={cn("space-y-2 px-3.5 pb-3.5 text-sm", onDark ? "text-white/90" : "")}>
              {state.status === "loading" ? (
                <p className="flex items-center gap-2 text-caption opacity-80">
                  <BrandDots size={5} /> Loading their visits…
                </p>
              ) : state.status === "error" ? (
                <p className="text-caption opacity-80">Couldn't load their history. Close and open to try again.</p>
              ) : !h || !h.visits ? (
                <p className="flex items-center gap-2">
                  <Sparkle className="size-4 shrink-0" aria-hidden /> First visit. Ask what they'd like and note any preferences.
                </p>
              ) : (
                <>
                  <p>
                    <span className="font-semibold">{ordinal(h.visits + 1)} visit</span>
                    {h.lastVisit ? <span className="opacity-80">, last on {shortDay(h.lastVisit)}</span> : null}
                    {h.favouriteService ? <span className="opacity-80">. Usually {h.favouriteService}{h.favouriteStylist ? ` with ${h.favouriteStylist}` : ""}.</span> : null}
                  </p>
                  {h.recent?.length ? (
                    <ul className="space-y-1">
                      {h.recent.map((v, i) => (
                        <li key={`${v.at}-${i}`} className="flex items-center justify-between gap-3 text-caption">
                          <span className="min-w-0 truncate">{v.service}</span>
                          <span className="shrink-0 opacity-70">
                            {shortDay(v.at)}
                            {v.stylistName ? `, ${v.stylistName.split(" ")[0]}` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {h.noShows ? (
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-destructive/12 px-2.5 py-1 text-caption font-semibold text-ink-destructive">
                      <Prohibit className="size-3.5" aria-hidden /> Missed {h.noShows === 1 ? "1 booking" : `${h.noShows} bookings`} before
                    </p>
                  ) : null}
                </>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
