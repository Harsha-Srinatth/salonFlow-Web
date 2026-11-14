import { motion, useReducedMotion } from "motion/react";
import {
  CalendarBlank,
  Gift,
  MagnifyingGlass,
  ShoppingBagOpen,
  Sparkle,
  UsersThree,
  WarningCircle,
  WifiSlash,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { TONE_VAR } from "./modal-header";

/* Empty / error / offline glyphs: a duotone icon in a tinted medallion, a quiet ring around it, and
   an outer dashed orbit that turns slowly with one satellite dot. Built from HTML (not a fixed SVG)
   so any icon fits; size it by height (h-20, h-28, h-40…), width follows the 4:3 box. */

export const ILLUSTRATIONS = {
  calendar: { icon: CalendarBlank, tone: "primary" },
  search: { icon: MagnifyingGlass, tone: "primary" },
  queue: { icon: UsersThree, tone: "info" },
  gift: { icon: Gift, tone: "gold" },
  bag: { icon: ShoppingBagOpen, tone: "primary" },
  sparkle: { icon: Sparkle, tone: "primary" },
  error: { icon: WarningCircle, tone: "destructive" },
  offline: { icon: WifiSlash, tone: "neutral" },
};

/**
 * @param {{ name?: keyof ILLUSTRATIONS, icon?: any, tone?: string, className?: string }} props
 * `icon` (any lucide or Phosphor component) overrides the named glyph; `tone` overrides its colour.
 */
export function Illustration({ name = "sparkle", icon, tone, className }) {
  const reduce = useReducedMotion();
  const meta = ILLUSTRATIONS[name] ?? ILLUSTRATIONS.sparkle;
  const Icon = icon ?? meta.icon;
  const toneVar = TONE_VAR[tone ?? meta.tone] ?? TONE_VAR.primary;
  return (
    <div aria-hidden className={cn("relative grid aspect-[4/3] h-28 place-items-center", className)} style={{ "--g": `var(${toneVar})` }}>
      {/* soft light */}
      <div className="absolute aspect-square h-[120%] rounded-full" style={{ background: "radial-gradient(closest-side, hsl(var(--g) / 0.16), transparent)" }} />
      {/* slow orbit with a satellite */}
      <div className="kit-orbit kit-motion-loop absolute aspect-square h-full rounded-full border border-dashed" style={{ borderColor: "hsl(var(--g) / 0.3)" }}>
        <span className="absolute top-[14.6%] left-[14.6%] size-[6%] min-h-1.5 min-w-1.5 -translate-1/2 rounded-full" style={{ background: "hsl(var(--g))", boxShadow: "0 0 10px hsl(var(--g) / 0.7)" }} />
      </div>
      {/* quiet ring */}
      <motion.div
        className="absolute aspect-square h-[74%] rounded-full bg-card/70"
        style={{ boxShadow: "inset 0 0 0 1px hsl(var(--g) / 0.16), 0 10px 30px -14px hsl(var(--g) / 0.45)" }}
        initial={reduce ? false : { scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 20, delay: 0.05 }}
      />
      {/* medallion */}
      <motion.div
        className="relative grid aspect-square h-[50%] place-items-center rounded-full"
        style={{
          color: "hsl(var(--g))",
          background: "radial-gradient(circle at 32% 26%, hsl(var(--g) / 0.26), hsl(var(--g) / 0.1) 70%)",
          boxShadow: "inset 0 0 0 1px hsl(var(--g) / 0.28), inset 0 1px 0 hsl(0 0% 100% / 0.35)",
        }}
        initial={reduce ? false : { scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 18, delay: 0.12 }}
      >
        <Icon className="size-[46%]" weight="duotone" strokeWidth={1.75} />
      </motion.div>
      {/* a small sparkle that catches the light */}
      <svg className="absolute top-[8%] right-[18%] h-[12%]" viewBox="-7 -7 14 14">
        <path className="kit-twinkle" d="M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6 Z" fill="hsl(var(--gold))" />
      </svg>
    </div>
  );
}
