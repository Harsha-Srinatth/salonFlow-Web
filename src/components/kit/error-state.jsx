import { motion, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/components/motion/presets";
import { Illustration } from "./illustrations";
import { DotField } from "./empty-state";
import { ButtonLoadingMorph, useAsyncAction } from "./button-loading-morph";

/**
 * Something failed: illustration, plain-language title, optional detail, one Retry action.
 * `onRetry` may be async; the button morphs while it runs.
 * @param {{ title?: string, description?: string, onRetry?: ()=>any, retryLabel?: string, compact?: boolean, offline?: boolean, className?: string }} props
 */
export function ErrorState({ title = "Something went wrong", description = "It didn't load this time. Try again in a moment.", onRetry, retryLabel = "Try again", compact = false, offline = false, className }) {
  const reduce = useReducedMotion();
  const { state, run } = useAsyncAction({ successMs: 600 });
  return (
    <motion.div
      role="alert"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring.soft}
      className={cn(
        "relative isolate flex flex-col items-center overflow-hidden rounded-card bg-card text-center shadow-[0_0_0_1px_hsl(var(--hairline)),0_10px_28px_-20px_hsl(var(--shadow-color)/0.25)]",
        compact ? "gap-2 px-5 py-8" : "gap-2.5 px-6 py-12 sm:py-14",
        className
      )}
    >
      <DotField />
      <Illustration name={offline ? "offline" : "error"} className={compact ? "mb-1 h-24" : "mb-2 h-32 sm:h-36"} />
      <h3 className={cn("font-display text-balance", compact ? "text-[1.1875rem]" : "text-[1.375rem] sm:text-[1.5rem]")}>{offline ? "You're offline" : title}</h3>
      {description ? <p className="max-w-xs text-[0.875rem] leading-relaxed text-ink-neutral text-pretty">{offline ? "Check your connection. We'll pick up where you left off." : description}</p> : null}
      {onRetry ? (
        <ButtonLoadingMorph className="mt-3" icon={RotateCcw} state={state} variant="outline" onClick={() => run(onRetry)} successLabel="Loaded">
          {retryLabel}
        </ButtonLoadingMorph>
      ) : null}
    </motion.div>
  );
}
