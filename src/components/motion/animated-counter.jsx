import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { ease } from "./presets";

const defaultFormat = (n) => Math.round(n).toLocaleString("en-IN");

/**
 * Counts up to `value` when first visible, then animates between later values. Writes textContent
 * directly (no re-render per frame). Pass `format` for currency: format={formatMoney}.
 *
 * It animates from the number currently on screen, and `format` is read through a ref. Before, an
 * inline `format` (a new function each render) restarted the effect mid count-up; the restart
 * "animated" from the final value to itself, so the number froze wherever it was (e.g. 120 of 144).
 * @param {{ value: number, from?: number, duration?: number, format?: (n:number)=>string, className?: string }} props
 */
export function AnimatedCounter({ value, from = 0, duration = 1.1, format = defaultFormat, className, ...rest }) {
  const ref = useRef(null);
  const shown = useRef(from);
  const formatRef = useRef(format);
  formatRef.current = format;
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduce = useReducedMotion();
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return undefined;
    const write = (n) => {
      shown.current = n;
      // Mid-animation values are fractional; whole targets shouldn't flash paise ("₹20,597.10").
      el.textContent = formatRef.current(Number.isInteger(target) && n !== target ? Math.round(n) : n);
    };
    if (reduce || shown.current === target) {
      write(target);
      return undefined;
    }
    const controls = animate(shown.current, target, { duration, ease: ease.outExpo, onUpdate: write, onComplete: () => write(target) });
    // If interrupted, the next run continues from whatever is on screen now.
    return () => controls.stop();
  }, [target, inView, reduce, duration]);

  // A format change alone (e.g. locale) re-renders the settled number.
  useEffect(() => {
    if (ref.current && inView) ref.current.textContent = formatRef.current(shown.current);
  }, [format, inView]);

  return (
    <span ref={ref} className={["tabular-nums", className].filter(Boolean).join(" ")} aria-label={formatRef.current(target)} {...rest}>
      {format(from)}
    </span>
  );
}
