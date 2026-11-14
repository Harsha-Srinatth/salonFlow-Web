import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/components/motion/presets";
import { Illustration } from "./illustrations";

/** Faint dot grid that fades out from the centre: gives an empty area texture without noise. */
export function DotField({ className }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 -z-[1]", className)}
      style={{
        backgroundImage: "radial-gradient(hsl(var(--foreground) / 0.09) 1px, transparent 1.2px)",
        backgroundSize: "18px 18px",
        maskImage: "radial-gradient(ellipse 60% 70% at 50% 40%, black 10%, transparent 75%)",
        WebkitMaskImage: "radial-gradient(ellipse 60% 70% at 50% 40%, black 10%, transparent 75%)",
      }}
    />
  );
}

/**
 * Empty state for every portal: an orbiting duotone glyph over a fading dot grid, a short Besley
 * title, one line of help and ONE clear action.
 * Backward compatible with the old API ({ icon, title, description, action, compact, className }).
 * - `variant="row"`: a compact horizontal version for small spots inside cards and lists.
 * - `bare` (or a `bg-transparent` className): no card frame, for use inside an existing card.
 * @param {{ illustration?: "calendar"|"search"|"queue"|"gift"|"bag"|"sparkle", icon?: any, tone?: string, title: string,
 *   description?: string, action?: React.ReactNode, compact?: boolean, variant?: "block"|"row", bare?: boolean, className?: string }} props
 */
export function EmptyState({ illustration, icon, tone, title, description, action, compact = false, variant = "block", bare, className }) {
  const reduce = useReducedMotion();
  const frameless = bare ?? /\bbg-transparent\b/.test(className ?? "");
  const frame = frameless ? "" : "bg-card shadow-[0_0_0_1px_hsl(var(--hairline)),0_10px_28px_-20px_hsl(var(--shadow-color)/0.25)]";

  if (variant === "row") {
    return (
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring.soft}
        className={cn("relative isolate flex items-center gap-3.5 overflow-hidden rounded-card p-3.5 pr-4", frameless ? "" : "bg-card shadow-[0_0_0_1px_hsl(var(--hairline))]", className)}
      >
        <Illustration name={illustration} icon={icon} tone={tone} className="h-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.0625rem] leading-tight">{title}</p>
          {description ? <p className="mt-0.5 text-caption text-ink-neutral text-pretty">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.soft}
      className={cn("relative isolate flex flex-col items-center overflow-hidden rounded-card text-center", frame, compact ? "gap-2 px-5 py-8" : "gap-2.5 px-6 py-12 sm:py-14", className)}
    >
      <DotField />
      <Illustration name={illustration} icon={icon} tone={tone} className={compact ? "mb-1 h-24" : "mb-2 h-32 sm:h-36"} />
      <h3 className={cn("font-display text-balance", compact ? "text-[1.1875rem]" : "text-[1.375rem] sm:text-[1.5rem]")}>{title}</h3>
      {description ? <p className="max-w-xs text-[0.875rem] leading-relaxed text-ink-neutral text-pretty">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </motion.div>
  );
}
