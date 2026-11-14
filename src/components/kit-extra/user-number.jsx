import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";

const MONEY = { style: "currency", currency: "INR", maximumFractionDigits: 0 };

/**
 * Rolling digits for the one number a block is about (wallet, savings, price, queue place).
 * Uses @number-flow/react, which honours prefers-reduced-motion and stays readable to screen readers.
 * @param {{ value: number, money?: boolean, format?: Intl.NumberFormatOptions, prefix?: string, suffix?: string, className?: string }} props
 */
export function UserNumber({ value, money = false, format, prefix, suffix, className }) {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  return (
    <NumberFlow
      value={n}
      locales="en-IN"
      format={format ?? (money ? MONEY : { maximumFractionDigits: 0 })}
      prefix={prefix}
      suffix={suffix}
      willChange
      className={cn("tabular-nums", className)}
    />
  );
}
