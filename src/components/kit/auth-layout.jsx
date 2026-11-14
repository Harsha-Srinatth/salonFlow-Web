import { motion, useReducedMotion } from "motion/react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { spring, variants } from "@/components/motion/presets";
import { BrandLogo } from "./brand-logo";
import { AuroraBackground } from "./aurora-background";

/** A calm salon photo behind the desktop brand panel (degrades to the plain lacquer if it can't load). */
const PANEL_PHOTO = "https://images.pexels.com/photos/3065171/pexels-photo-3065171.jpeg?auto=compress&cs=tinysrgb&w=1200";

/**
 * Sign-in / sign-up / OTP layout. Desktop: the portal's lacquer brand panel (salon photo, logo,
 * headline, highlights) beside the form card. Phone: a compact light header with the card rising
 * over it. Keep copy short; `highlights` are icon + 2–4 words.
 * @param {{ title: string, subtitle?: string, highlights?: {icon:any,label:string}[], brand?: string, footer?: React.ReactNode,
 *   children: React.ReactNode, className?: string }} props
 */
export function AuthLayout({ title, subtitle, highlights = [], brand = "Sahasra", footer, children, className }) {
  const reduce = useReducedMotion();
  return (
    <div className={cn("relative isolate grid min-h-dvh lg:grid-cols-[1.05fr_1fr]", className)}>
      <section className="relative isolate overflow-hidden px-6 pt-[calc(1.75rem+var(--safe-top))] pb-20 lg:m-3 lg:flex lg:flex-col lg:justify-between lg:rounded-[2rem] lg:p-12 lg:surface-lacquer">
        <div className="lg:hidden">
          <AuroraBackground />
        </div>
        <img
          src={PANEL_PHOTO}
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          onError={(e) => (e.currentTarget.style.display = "none")}
          className="pointer-events-none absolute inset-0 -z-[1] hidden size-full object-cover opacity-[0.22] mix-blend-luminosity lg:block"
        />
        <Link to="/" aria-label={`${brand} home`} className="inline-flex w-fit items-center lg:rounded-2xl lg:bg-white lg:px-3 lg:py-2 lg:shadow-[0_8px_24px_-12px_black]">
          <BrandLogo markClassName="h-12" wideClassName="h-16 lg:h-12" />
        </Link>
        <motion.div className="mt-8 lg:mt-0" variants={variants.stagger(0.08, 0.1)} initial={reduce ? false : "hidden"} animate="show">
          <motion.h1 variants={variants.fadeUp} className="font-display text-display-lg lg:text-display-xl">
            {title}
          </motion.h1>
          {subtitle ? (
            <motion.p variants={variants.fadeUp} className="mt-3 max-w-md text-body text-ink-neutral lg:text-[1.0625rem] lg:text-white/80">
              {subtitle}
            </motion.p>
          ) : null}
          {highlights.length ? (
            <motion.ul variants={variants.fadeUp} className="mt-7 hidden flex-wrap gap-2 lg:flex">
              {highlights.map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex h-10 items-center gap-2 rounded-full bg-white/12 px-4 text-sm font-semibold ring-1 ring-inset ring-white/20">
                  <Icon className="size-4" aria-hidden />
                  {label}
                </li>
              ))}
            </motion.ul>
          ) : null}
        </motion.div>
        <p className="hidden text-caption text-white/60 lg:block">© {new Date().getFullYear()} {brand}</p>
      </section>
      <section className="relative -mt-12 flex items-start justify-center px-4 pb-[calc(2rem+var(--safe-bottom))] lg:mt-0 lg:items-center lg:px-12">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ ...spring.sheet, delay: 0.1 }}
          className="w-full max-w-md rounded-sheet bg-card p-6 shadow-[0_0_0_1px_hsl(var(--hairline)),var(--shadow-float)] sm:p-8 lg:shadow-[0_0_0_1px_hsl(var(--hairline)),0_24px_60px_-30px_hsl(var(--shadow-color)/0.4)]"
        >
          {children}
          {footer ? <div className="mt-6 border-t border-border/60 pt-4 text-center text-sm text-ink-neutral">{footer}</div> : null}
        </motion.div>
      </section>
    </div>
  );
}
