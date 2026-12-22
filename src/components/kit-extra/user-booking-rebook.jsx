import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { haptic, interaction } from "@/components/motion/presets";
import { imagesForVariant, photoAudience } from "@/lib/service-details";
import { serviceImageUrl } from "@/lib/service-image";
import { iconForService } from "@/lib/service-icons";
import { cn } from "@/lib/utils";

function RebookCard({ item, onPick, reduce }) {
  const Icon = iconForService(item.service ?? { name: item.title });
  const photo = item.service ? imagesForVariant(item.service, undefined, photoAudience(item.service))[0] : null;
  const [broken, setBroken] = useState(false);
  return (
    <li className="w-[16rem] max-w-[80vw] shrink-0 snap-start">
      <motion.button
        type="button"
        whileTap={reduce ? undefined : interaction.press}
        onClick={() => {
          haptic("tap");
          onPick(item.id);
        }}
        className="surface-card surface-card-hover flex h-full min-h-[4.75rem] w-full items-center gap-3 rounded-[20px] p-2.5 pr-3 text-left"
      >
        {photo && !broken ? (
          <img src={serviceImageUrl(photo, 112, 112)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="size-14 shrink-0 rounded-[14px] object-cover" />
        ) : (
          <span className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-portal/10 text-portal">
            <Icon className="size-6" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-semibold">{item.title}</span>
          {item.meta ? <span className="mt-0.5 block truncate text-caption text-ink-neutral">{item.meta}</span> : null}
        </span>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-portal text-portal-foreground">
          <ArrowCounterClockwise className="size-4" weight="bold" />
        </span>
      </motion.button>
    </li>
  );
}

/**
 * "Book again" row: a customer's recent visits as cards; one tap puts the same services (and stylist)
 * back in the booking. The caller picks the visits and handles the tap; this only draws them.
 * @param {{ items: { id: string, title: string, meta?: string, service?: object }[], onPick: (id: string) => void, title: string, subtitle?: string, className?: string }} props
 */
export function UserBookingRebook({ items, onPick, title, subtitle, className }) {
  const reduce = useReducedMotion();
  if (!items?.length) return null;
  return (
    <section aria-label={title} className={cn("space-y-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="section-title">{title}</h2>
        {subtitle ? <p className="truncate text-caption text-ink-neutral">{subtitle}</p> : null}
      </div>
      <ul className="no-scrollbar -mx-[var(--gutter)] flex snap-x gap-2.5 overflow-x-auto px-[var(--gutter)] py-1">
        {items.map((item) => (
          <RebookCard key={item.id} item={item} onPick={onPick} reduce={reduce} />
        ))}
      </ul>
    </section>
  );
}
