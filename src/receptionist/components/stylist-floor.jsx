"use client";

import { Avatar, EmptyState } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion";
import { spring, stagger } from "@/components/motion/presets";
import { cn } from "@/lib/utils";
import { computeStylistAvailability } from "@/receptionist/lib/booking-utils";
import { HourglassMedium as Hourglass, Scissors, Sparkle } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";

const STATE = {
  available: { avatar: "online", label: "Free", icon: Sparkle, tone: "bg-success/12 text-ink-success" },
  busy: { avatar: "busy", label: "In service", icon: Scissors, tone: "bg-info/12 text-ink-info" },
  upcoming: { avatar: "away", label: "Up next", icon: Hourglass, tone: "bg-warning/14 text-ink-warning" },
};

/** Who is free right now. Status comes from the live queue (in service → busy, waiting → up next). */
export function StylistFloor({ stylists = [], queue = [], loading, stacked = false }) {
  const reduce = useReducedMotion();
  const floor = useMemo(() => computeStylistAvailability(stylists, queue), [stylists, queue]);
  const free = floor.filter((s) => s.status === "available").length;

  return (
    <section aria-label="Stylist floor" className="space-y-3">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="section-title">Stylists</h2>
        {floor.length ? (
          <span className="text-caption font-semibold text-ink-neutral">
            <span className="text-ink-success tabular-nums">{free} free</span> of <span className="tabular-nums">{floor.length}</span>
          </span>
        ) : null}
      </header>
      {loading && !floor.length ? (
        <div className={cn("grid gap-2", stacked ? "grid-cols-2 lg:grid-cols-1" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6")}>
          {[0, 1, 2].map((i) => (
            <SkeletonShimmer key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : !floor.length ? (
        <EmptyState variant="row" illustration="queue" title="No stylists on the floor" description="Stylists appear here once they start their day." />
      ) : (
        <ul className={cn("grid gap-2", stacked ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-1" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6")}>
          {floor.map((s, i) => {
            const st = STATE[s.status] ?? STATE.available;
            const Icon = st.icon;
            return (
              <motion.li
                key={s.id}
                layout={reduce ? false : "position"}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...spring.soft, delay: Math.min(i, 10) * stagger.tight }}
                className="surface-card flex min-w-0 items-center gap-2.5 rounded-2xl p-2.5"
              >
                <Avatar name={s.name} size="md" status={st.avatar} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{s.name}</span>
                  <span className={cn("mt-0.5 inline-flex max-w-full items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold", st.tone)}>
                    <Icon className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{s.status === "busy" && s.currentCustomer ? s.currentCustomer : s.status === "upcoming" ? `${s.upcomingCount} next` : st.label}</span>
                  </span>
                </span>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
