import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Shuffle } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { haptic, interaction, spring } from "@/components/motion/presets";
import { Avatar } from "@/components/kit";
import { SkeletonShimmer } from "@/components/motion/skeleton-shimmer";
import { useCustomerText } from "../../portal/user-frame-context";

/**
 * Stylist choice as one compact row of pills at the top of the "When" step. "Anyone" keeps the old
 * behaviour (the first stylist free at the chosen time). Free-time counts come from the day's slots
 * (`slot.stylists`) the API already returned; when slots carry no stylist data no count is shown.
 */
export function StylistPicker({ stylists, value, onChange, freeCounts, dayLabel, loading }) {
  const reduce = useReducedMotion();
  const text = useCustomerText();
  if (loading && !stylists.length) {
    return (
      <div className="flex gap-2" aria-label={text("Loading stylists", "లోడ్ అవుతోంది")}>
        {Array.from({ length: 3 }, (_, i) => (
          <SkeletonShimmer key={i} className="h-14 w-36 shrink-0 rounded-full" />
        ))}
      </div>
    );
  }
  const options = [{ id: "", name: text("Anyone", "ఎవరైనా సరే") }, ...stylists];
  const day = text(dayLabel, dayLabel === "today" ? "ఈ రోజు" : "రేపు");
  return (
    <LayoutGroup id="stylist-picker">
      <div role="radiogroup" aria-label={text("Stylist", "స్టైలిస్ట్")} className="no-scrollbar -mx-[var(--gutter)] flex gap-2 overflow-x-auto px-[var(--gutter)] py-1">
        {options.map((stylist) => {
          const active = (value ?? "") === stylist.id;
          const any = !stylist.id;
          const free = freeCounts ? (any ? freeCounts.any : freeCounts.byId[stylist.id] ?? 0) : null;
          const full = free === 0;
          const sub = any
            ? text("First free", "ముందు ఖాళీ అయినవాళ్లు")
            : free == null
              ? null
              : full
                ? text(`Full ${day}`, `${day} ఖాళీ లేదు`)
                : text(`${free} free times`, `${free} టైమ్స్ ఖాళీ`);
          return (
            <motion.button
              key={stylist.id || "any"}
              type="button"
              role="radio"
              aria-checked={active}
              whileTap={reduce ? undefined : interaction.press}
              onClick={() => {
                haptic("tap");
                onChange(stylist.id);
              }}
              className={cn(
                "relative flex h-14 shrink-0 items-center gap-2.5 rounded-full pr-4 pl-1.5 text-left transition-opacity",
                active ? "" : "surface-card",
                full && !active && "opacity-60"
              )}
            >
              {active ? <motion.span layoutId="stylist-pill" transition={reduce ? { duration: 0 } : spring.snappy} className="absolute inset-0 rounded-full bg-portal/10 ring-2 ring-inset ring-portal" /> : null}
              {any ? (
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-portal text-portal-foreground">
                  <Shuffle className="size-5" aria-hidden />
                </span>
              ) : (
                <Avatar name={stylist.name} src={stylist.photoUrl ?? stylist.avatar} size="md" status={free == null ? undefined : full ? "busy" : "online"} className="relative" />
              )}
              <span className="relative min-w-0">
                <span className="block max-w-[9rem] truncate text-sm font-semibold">{any ? stylist.name : stylist.name?.split(" ")[0]}</span>
                {sub ? <span className="block text-micro text-ink-neutral tabular-nums">{sub}</span> : null}
              </span>
            </motion.button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
