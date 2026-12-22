import { cn } from "@/lib/utils";

/**
 * First-visit explainer for the customer Home hero: up to three numbered icon steps, drawn for a
 * lacquer surface (white text). Labels arrive already translated.
 * @param {{ steps: { icon: import("react").ElementType, label: string }[], className?: string }} props
 */
export function UserHomeSteps({ steps, className }) {
  return (
    <ol className={cn("grid grid-cols-3 gap-2", className)}>
      {steps.map(({ icon: Icon, label }, index) => (
        <li key={label} className="flex min-w-0 flex-col items-center gap-2 rounded-2xl bg-white/10 px-1.5 py-3 text-center ring-1 ring-inset ring-white/15">
          <span className="relative grid size-10 place-items-center rounded-full bg-white/14">
            <Icon className="size-5" aria-hidden />
            <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold tabular-nums text-[hsl(var(--lacquer-base))]" aria-hidden>
              {index + 1}
            </span>
          </span>
          <span className="text-caption font-semibold leading-tight">{label}</span>
        </li>
      ))}
    </ol>
  );
}
