import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/components/motion/presets";
import { ModalHeader, modalFooterClass } from "./modal-header";

const SIZES = { sm: "max-w-sm", md: "max-w-md", lg: "max-w-2xl", xl: "max-w-4xl" };

/**
 * Centered dialog that springs in from a slightly smaller state (transform + opacity only) (desktop confirmations,
 * forms, details). Pass the same `layoutId` to a <motion.*> trigger for a shared-element expand.
 * @param {{ open: boolean, onOpenChange: (o:boolean)=>void, title: string, description?: string, icon?: any,
 *   tone?: "primary"|"success"|"warning"|"destructive"|"info"|"plum"|"gold"|"neutral", layoutId?: string, size?: keyof SIZES, footer?: React.ReactNode, hideClose?: boolean, className?: string }} props
 */
export function MorphDialog({ open, onOpenChange, title, description, icon: Icon, tone = "primary", layoutId, size = "md", footer, hideClose = false, className, children }) {
  const reduce = useReducedMotion();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-modal bg-[hsl(var(--scrim))] backdrop-blur-[3px] pointer-coarse:backdrop-blur-none"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease: ease.out }}
              />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-modal grid place-items-center p-4 pt-[calc(1rem+var(--safe-top))] pb-[calc(1rem+var(--safe-bottom))]">
              <Dialog.Content asChild forceMount>
                <motion.div
                  layoutId={reduce ? undefined : layoutId}
                  className={cn("sheet-surface pointer-events-auto flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-[28px] outline-none", SIZES[size] ?? SIZES.md, className)}
                  initial={layoutId ? undefined : { opacity: 0, scale: 0.94, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8, transition: { duration: duration.fast, ease: ease.out } }}
                  transition={spring.sheet}
                >
                  <ModalHeader icon={Icon} tone={tone} title={title} description={description} Title={Dialog.Title} Description={Dialog.Description} Close={Dialog.Close} showClose={!hideClose} />
                  {children ? <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5 sm:px-6">{children}</div> : null}
                  {footer ? <div className={cn(modalFooterClass(false), "flex flex-col-reverse gap-2")}>{footer}</div> : null}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
