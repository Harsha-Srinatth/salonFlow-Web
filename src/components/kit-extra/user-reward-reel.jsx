import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { Crown, Ticket } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/format";
import { haptic } from "@/components/motion/presets";
import { iconForCategory } from "@/lib/service-icons";
import { serviceImageUrl } from "@/lib/service-image";
import { useMediaQuery } from "@/lib/use-media-query";

const LOOPS = 9;
/** Long, casino-style deceleration: fast for most of the run, then a slow crawl onto the prize. */
const SPIN_EASE = [0.06, 0.8, 0.14, 1];

function ReelCard({ card, index, x, width, step, cardW, winner }) {
  const center = index * step + cardW / 2;
  const d = useTransform(x, (v) => v + center - width / 2);
  const scale = useTransform(d, [-step * 2, 0, step * 2], [0.82, 1, 0.82], { clamp: true });
  const rotateY = useTransform(d, [-step * 2, 0, step * 2], [22, 0, -22], { clamp: true });
  const opacity = useTransform(d, [-step * 3, -step, 0, step, step * 3], [0.25, 0.75, 1, 0.75, 0.25], { clamp: true });
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const Icon = iconForCategory(card.serviceName ?? "");
  const image = card.serviceImageUrl && !broken ? serviceImageUrl(card.serviceImageUrl, 480, 640) : "";

  return (
    <motion.li
      style={{ width: cardW, scale, rotateY, opacity }}
      aria-hidden={!winner}
      className={cn(
        "relative aspect-[3/4] shrink-0 overflow-hidden rounded-[22px] bg-card shadow-[0_0_0_1px_hsl(var(--gold)/0.35),0_18px_36px_-18px_hsl(var(--shadow-color)/0.55)]",
        winner && "shadow-[0_0_0_2px_hsl(var(--gold)),0_0_44px_-6px_hsl(var(--gold)/0.75)]"
      )}
    >
      {/* Branded art is always underneath, so a slow or missing photo never leaves a blank card. */}
      <div className="surface-lacquer absolute inset-0 grid place-items-center pb-16">
        <span className="grid size-20 place-items-center rounded-full bg-white/10 ring-1 ring-inset ring-white/20">
          <Icon className="size-9 text-white/90" aria-hidden />
        </span>
      </div>
      {image ? (
        <img
          src={image}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-500", loaded ? "opacity-100" : "opacity-0")}
        />
      ) : null}
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_38%,hsl(0_0%_0%/0.78)_100%)]" />
      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-1 text-[10.5px] font-semibold text-white">
        <Ticket className="size-3 text-[hsl(var(--gold))]" weight="fill" aria-hidden /> Free service
      </span>
      <div className="absolute inset-x-0 bottom-0 p-3 text-white sm:p-4">
        <p className="line-clamp-2 font-display text-[1.0625rem] leading-tight sm:text-[1.25rem]">{card.serviceName}</p>
        <p className="mt-1.5 flex items-center gap-2">
          <s className="text-[0.8125rem] font-semibold text-white/65 tabular-nums decoration-[hsl(var(--gold))] decoration-2">{formatMoney(card.serviceBasePrice)}</s>
          <span className="rounded-full bg-[hsl(var(--gold))] px-2.5 py-0.5 text-[0.75rem] font-bold text-[hsl(var(--gold-foreground))]">Free</span>
        </p>
      </div>
      {winner ? (
        <motion.span
          initial={{ opacity: 0, y: -8, scale: 0.8 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 18 }}
          className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[hsl(var(--gold))] px-2.5 py-1 text-[11px] font-bold text-[hsl(var(--gold-foreground))] shadow-lg"
        >
          <Crown className="size-3.5" weight="fill" aria-hidden /> Yours
        </motion.span>
      ) : null}
    </motion.li>
  );
}

/**
 * Reward vault reel. Idle: a coverflow of the prize cards (photo, name, price struck through to Free).
 * `spinning` without a `winner` winds the reel up; once `winner` (the drawn card) arrives it decelerates
 * and lands it under the marker, ticking a haptic per card, then calls `onLanded`. A winner that isn't
 * among the shown cards is placed into the landing slot. Reduced motion jumps straight to the result.
 * @param {{ cards: object[], spinning?: boolean, winner?: object|null, onLanded?: ()=>void, className?: string }} props
 */
export function UserRewardReel({ cards, spinning = false, winner = null, onLanded, className }) {
  const reduce = useReducedMotion();
  const wide = useMediaQuery("(min-width: 640px)");
  const cardW = wide ? 236 : 196;
  const step = cardW + (wide ? 20 : 14);
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [landedIdx, setLandedIdx] = useState(null);
  const x = useMotionValue(0);
  const lastTick = useRef(null);
  const [tick, setTick] = useState(0);

  const n = Math.max(1, cards.length);
  const restIndex = n + Math.floor(n / 2);
  const winnerPos = cards.findIndex((c) => c.id === winner?.id);
  const targetIndex = (LOOPS - 2) * n + (winnerPos >= 0 ? winnerPos : 0);
  const offsetFor = (index) => width / 2 - (index * step + cardW / 2);

  const strip = useMemo(() => {
    const out = [];
    for (let l = 0; l < LOOPS; l += 1) cards.forEach((c, i) => out.push({ card: c, key: `${l}-${c.id}-${i}` }));
    if (winner && winnerPos < 0 && out[targetIndex]) out[targetIndex] = { card: winner, key: `win-${winner.id}` };
    return out;
  }, [cards, winner, winnerPos, targetIndex]);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  // Rest position (and back to it after a prize is cleared).
  useEffect(() => {
    if (!width || spinning || winner) return;
    setLandedIdx(null);
    x.set(offsetFor(restIndex));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, spinning, winner, restIndex, step]);

  // Wind-up while the draw request is in flight.
  useEffect(() => {
    if (!width || !spinning || winner || reduce) return undefined;
    const controls = animate(x, offsetFor(restIndex + n * 2), { duration: 1.4, ease: [0.5, 0, 0.9, 0.6] });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, spinning, winner]);

  // The landing.
  useEffect(() => {
    if (!width || !winner || landedIdx === targetIndex) return undefined;
    if (reduce) {
      x.set(offsetFor(targetIndex));
      setLandedIdx(targetIndex);
      onLanded?.();
      return undefined;
    }
    const controls = animate(x, offsetFor(targetIndex), { duration: 4.4, ease: SPIN_EASE });
    controls.then(() => {
      setLandedIdx(targetIndex);
      onLanded?.();
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, winner?.id]);

  // A tick (haptic + marker bounce) each time a new card crosses the marker while moving.
  useMotionValueEvent(x, "change", (v) => {
    if (!spinning && !winner) return;
    const centered = Math.round((width / 2 - v - cardW / 2) / step);
    if (centered !== lastTick.current) {
      lastTick.current = centered;
      haptic("tap");
      setTick((t) => t + 1);
    }
  });

  return (
    <div className={cn("relative select-none", className)}>
      {/* Marker */}
      <motion.div
        key={tick}
        aria-hidden
        initial={reduce ? false : { y: -3 }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 700, damping: 14 }}
        className="absolute top-0 left-1/2 z-[2] -translate-x-1/2"
      >
        <svg width="26" height="16" viewBox="0 0 26 16" className="drop-shadow-[0_3px_6px_hsl(var(--gold)/0.6)]">
          <path d="M2 1h22L13 15z" fill="hsl(var(--gold))" stroke="hsl(var(--card))" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      </motion.div>
      <div
        ref={wrapRef}
        className="overflow-hidden pt-5 pb-3 [mask-image:linear-gradient(90deg,transparent,black_14%,black_86%,transparent)]"
        style={{ perspective: 1100 }}
      >
        <motion.ul style={{ x, gap: step - cardW }} className="flex w-max items-center will-change-transform" aria-label={`${cards.length} possible rewards`}>
          {strip.map((item, i) => (
            <ReelCard key={item.key} card={item.card} index={i} x={x} width={width} step={step} cardW={cardW} winner={landedIdx === i} />
          ))}
        </motion.ul>
      </div>
    </div>
  );
}
