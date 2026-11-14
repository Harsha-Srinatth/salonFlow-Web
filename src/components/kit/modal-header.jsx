import { motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/components/motion/presets";

/** Tone -> the HSL channel variable that tints the header glow and the icon medallion. */
export const TONE_VAR = {
  primary: "--portal-accent",
  portal: "--portal-accent",
  success: "--success",
  warning: "--warning",
  destructive: "--destructive",
  danger: "--destructive",
  info: "--info",
  plum: "--plum",
  gold: "--gold",
  neutral: "--muted-foreground",
};

/**
 * Shared header for every dialog and bottom sheet: a soft glow in the tone colour behind an icon
 * medallion (with a halo that settles once on open), the Besley title and one line of description,
 * and a round close button. `Title`, `Description` and `Close` are the Radix/vaul primitives.
 */
export function ModalHeader({ icon: Icon, tone = "primary", title, description, Title, Description, Close, showClose = true, compact = false }) {
  const reduce = useReducedMotion();
  const toneVar = TONE_VAR[tone] ?? TONE_VAR.primary;
  return (
    <div className="relative isolate shrink-0 overflow-hidden" style={{ "--modal-tone": `var(${toneVar})` }}>
      {Icon ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-[1] h-36"
          style={{ background: "radial-gradient(70% 100% at 18% 0%, hsl(var(--modal-tone) / 0.16) 0%, transparent 70%)" }}
        />
      ) : null}
      <div className={cn("flex items-start gap-4 px-5 sm:px-6", compact ? "pt-3 pb-3" : "pt-5 pb-4")}>
        {Icon ? (
          <motion.span
            className="relative grid size-12 shrink-0 place-items-center rounded-full text-[hsl(var(--modal-tone))]"
            style={{ background: "hsl(var(--modal-tone) / 0.14)", boxShadow: "inset 0 0 0 1px hsl(var(--modal-tone) / 0.22), 0 6px 18px -8px hsl(var(--modal-tone) / 0.6)" }}
            initial={reduce ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...spring.bouncy, delay: 0.06 }}
          >
            {reduce ? null : (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full"
                style={{ boxShadow: "0 0 0 1px hsl(var(--modal-tone) / 0.35)" }}
                initial={{ scale: 1, opacity: 0.9 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
              />
            )}
            <Icon className="relative size-[22px]" aria-hidden />
          </motion.span>
        ) : null}
        <div className={cn("min-w-0 flex-1", Icon ? "pt-1" : "pt-0.5")}>
          <Title className="font-display text-[1.375rem] leading-tight text-balance">{title}</Title>
          {description ? (
            <Description className="mt-1 text-[0.875rem] leading-snug text-ink-neutral text-pretty">{description}</Description>
          ) : (
            <Description className="sr-only">{title}</Description>
          )}
        </div>
        {showClose && Close ? (
          <Close
            className="tap -mt-0.5 -mr-1 grid size-9 shrink-0 place-items-center rounded-full bg-muted/70 text-ink-neutral transition-[background-color,color,transform] hover:bg-muted hover:text-foreground active:scale-95"
            aria-label="Close"
          >
            <X className="size-4" aria-hidden />
          </Close>
        ) : null}
      </div>
    </div>
  );
}

/** Footer bar shared by dialogs and sheets: content fades under it, buttons are full-width pills on phones. */
export function modalFooterClass(sheet = false) {
  return cn(
    "relative shrink-0 px-5 pt-3 sm:px-6",
    "before:pointer-events-none before:absolute before:inset-x-0 before:-top-6 before:h-6 before:bg-gradient-to-t before:from-[hsl(var(--card))] before:to-transparent",
    sheet ? "pb-[calc(0.875rem+var(--safe-bottom))]" : "pb-5 sm:flex sm:flex-row sm:justify-end sm:gap-2"
  );
}
