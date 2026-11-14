import { Avatar } from "@/components/kit/avatar";
import { FadeIn } from "@/components/motion/fade-in";
import { useAppThemeToggle } from "@/components/theme-provider";
import { EnvelopeSimple, Moon, Phone, Sun } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/format";
import { motion, useReducedMotion } from "motion/react";
import { spring } from "@/components/motion/presets";

/**
 * Staff account card for the reception and stylist profile pages: the portal's lacquer header with
 * avatar, name and role, then contact rows, a theme switch and sign-out. Shows only fields the staff
 * session (`/api/auth/staff/me`) actually returns.
 * @param {{ user: { name?: string, email?: string, phone?: string }, roleLabel: string, roleIcon: any, signOut?: React.ReactNode, children?: React.ReactNode }} props
 */
export function StaffProfileCard({ user, roleLabel, roleIcon: RoleIcon, signOut, children }) {
  const { isDark, toggleTheme } = useAppThemeToggle();
  const reduce = useReducedMotion();
  const rows = [
    user.email ? { icon: EnvelopeSimple, label: "Email", value: user.email } : null,
    user.phone ? { icon: Phone, label: "Phone", value: formatPhone(user.phone), num: true } : null,
  ].filter(Boolean);

  return (
    <FadeIn className="mx-auto max-w-xl space-y-4">
      <section className="surface-lacquer flex flex-wrap items-center gap-4 rounded-card p-5 sm:p-6">
        <Avatar name={user.name} size="xl" className="ring-2 ring-white/25" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-title">{user.name}</h2>
          <span className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-full bg-white/12 px-3 text-caption font-semibold ring-1 ring-inset ring-white/20">
            {RoleIcon ? <RoleIcon className="size-3.5" aria-hidden /> : null}
            {roleLabel}
          </span>
        </div>
      </section>

      {rows.length ? (
        <section className="surface-card rounded-card p-2" aria-label="Contact">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center gap-3 rounded-2xl px-3 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-portal/10 text-portal">
                <row.icon className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-caption text-ink-neutral">{row.label}</span>
                <span className={cn("block truncate font-semibold", row.num && "tabular-nums")}>{row.value}</span>
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {children}

      <section className="surface-card space-y-1 rounded-card p-2" aria-label="Settings">
        <button type="button" onClick={toggleTheme} className="flex h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-sm font-semibold transition-colors hover:bg-muted/60">
          <span className="surface-well grid size-9 shrink-0 place-items-center rounded-full">{isDark ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}</span>
          <span className="flex-1">Dark mode</span>
          <span className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", isDark ? "bg-portal" : "bg-muted-foreground/30")} aria-hidden>
            <motion.span layout={!reduce} transition={spring.snappy} className={cn("size-6 rounded-full bg-white shadow-soft", isDark && "ml-auto")} />
          </span>
        </button>
        {signOut}
      </section>
    </FadeIn>
  );
}
