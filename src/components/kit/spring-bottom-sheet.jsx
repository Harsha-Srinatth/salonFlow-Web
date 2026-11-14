import { Drawer } from "vaul";
import { cn } from "@/lib/utils";
import { ModalHeader, modalFooterClass } from "./modal-header";

/**
 * Mobile bottom sheet (vaul): drag-to-dismiss, optional snap points, dimmed scrim, safe-area footer.
 * On wide screens it stays a bottom sheet capped at max-w-lg — use <ResponsiveModal> when desktop
 * should get a centered dialog instead.
 * @param {{ open?: boolean, onOpenChange?: (o:boolean)=>void, trigger?: React.ReactNode, title: string, description?: string,
 *   icon?: any, tone?: string, hideHeader?: boolean, snapPoints?: (number|string)[], footer?: React.ReactNode, dismissible?: boolean,
 *   handleOnly?: boolean, className?: string }} props
 * `handleOnly`: only the handle drags (for forms, so scrolling the content never closes the sheet); adds a close button.
 */
export function SpringBottomSheet({ open, onOpenChange, trigger, title, description, icon: Icon, tone = "primary", hideHeader = false, snapPoints, footer, dismissible = true, handleOnly = false, className, children }) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} snapPoints={snapPoints} dismissible={dismissible} handleOnly={handleOnly} repositionInputs>
      {trigger ? <Drawer.Trigger asChild>{trigger}</Drawer.Trigger> : null}
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-sheet bg-[hsl(var(--scrim))]" />
        <Drawer.Content
          className={cn(
            "sheet-surface fixed inset-x-0 bottom-0 z-sheet mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border-b-0 outline-none",
            snapPoints && "h-full max-h-[97dvh]",
            className
          )}
        >
          <Drawer.Handle className="mt-2.5 mb-0.5 h-1.5! w-10! shrink-0 rounded-full! bg-muted-foreground/25!" />
          <div className={cn(hideHeader && "sr-only")}>
            <ModalHeader icon={Icon} tone={tone} title={title} description={description} Title={Drawer.Title} Description={Drawer.Description} Close={Drawer.Close} showClose={dismissible} compact={!Icon} />
          </div>
          {/* pt-1: focus rings and the stepper's glow at the top edge are not clipped by the scroller. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-4">{children}</div>
          {footer ? <div className={modalFooterClass(true)}>{footer}</div> : <div className="h-[var(--safe-bottom)] shrink-0" />}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
