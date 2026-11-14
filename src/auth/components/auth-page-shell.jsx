import { Link } from "react-router-dom"
import { motion, useReducedMotion } from "motion/react"
import { House as Home } from "@phosphor-icons/react"
import { AuthLayout } from "@/components/kit/auth-layout"
import { OfflineBanner } from "@/components/kit/offline-banner"
import { BrandDots } from "@/components/kit/brand-loader"
import { LandingThemeToggle } from "@/components/kit-extra/landing-theme-toggle"
import { interaction } from "@/components/motion/presets"
import { cn } from "@/lib/utils"

/**
 * Auth screens on the shared kit AuthLayout (lacquer brand panel + form card). Keeps the props
 * every auth page already passes: the side panel title/description/cards become the AuthLayout
 * heading and icon highlights; the form card gets its own title and one line under it.
 * `subtitleLink` still renders inline after `subtitle` (older pages); `bottomPrompt` + `bottomLink`
 * + `bottomLabel` put the "switch to sign up / sign in" line at the foot of the card instead.
 */
export function AuthPageShell({ title, subtitle, subtitleLink, subtitleLinkLabel, sideTitle, sideDescription, sideCards = [], bottomPrompt, bottomLink, bottomLabel, top, children, footer }) {
  return (
    <div className="relative">
      <OfflineBanner />
      <div className="absolute top-[calc(0.75rem+var(--safe-top))] right-3 z-raised flex items-center gap-1 sm:right-4">
        <Link to="/" aria-label="Home" className="grid size-11 place-items-center rounded-full transition-colors hover:bg-muted">
          <Home className="size-5" aria-hidden />
        </Link>
        <LandingThemeToggle />
      </div>
      <AuthLayout
        title={sideTitle || title}
        subtitle={sideDescription}
        highlights={sideCards.map(({ icon, text }) => ({ icon, label: text }))}
        footer={footer}
      >
        {top}
        <div className="mb-7">
          <h2 className="font-display text-[1.875rem] leading-tight">{title}</h2>
          {subtitle ? (
            <p className="mt-1.5 text-[0.9375rem] text-ink-neutral">
              {subtitle}
              {subtitleLink && subtitleLinkLabel ? (
                <>
                  {" "}
                  <Link to={subtitleLink} className="tap font-semibold text-ink-primary underline-offset-4 hover:underline">
                    {subtitleLinkLabel}
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        {children}
        {bottomPrompt && bottomLink ? (
          <p className="mt-7 text-center text-[0.9375rem] text-ink-neutral">
            {bottomPrompt}{" "}
            <Link to={bottomLink} className="tap font-semibold text-ink-primary underline-offset-4 hover:underline">
              {bottomLabel}
            </Link>
          </p>
        ) : null}
      </AuthLayout>
    </div>
  )
}

/** The divider between Google and the email form. */
export function AuthDivider({ label = "or" }) {
  return (
    <div className="my-6 flex items-center gap-3 text-caption font-semibold text-ink-neutral" role="separator">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

/**
 * The first, largest choice on sign-in and sign-up: one tap with Google. A white pill with the
 * official four-colour mark, a hairline edge and a lift on hover; shows dots while it works.
 */
export function GoogleButton({ onClick, disabled, busy = false, label = "Continue with Google", className }) {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      whileTap={reduce || disabled ? undefined : interaction.press}
      className={cn(
        "group relative flex h-14 w-full items-center justify-center gap-3 rounded-full bg-white px-6 text-[0.9375rem] font-semibold text-[#1f1f1f]",
        "shadow-[0_0_0_1px_hsl(var(--border)),0_1px_2px_hsl(var(--shadow-color)/0.06),0_8px_22px_-14px_hsl(var(--shadow-color)/0.35)] transition-[box-shadow,transform] duration-300",
        "hover:-translate-y-px hover:shadow-[0_0_0_1px_hsl(var(--portal-accent)/0.35),0_2px_4px_hsl(var(--shadow-color)/0.06),0_14px_30px_-16px_hsl(var(--shadow-color)/0.45)]",
        "disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[hsl(0_0%_98%)]",
        className
      )}
    >
      {busy ? <BrandDots className="text-[#1f1f1f]" /> : <GoogleLogo className="size-5 shrink-0" />}
      <span>{busy ? "Opening Google…" : label}</span>
    </motion.button>
  )
}

export function GoogleLogo({ className = "size-5" }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
