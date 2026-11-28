import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { Menu as MenuIcon, Moon, Search, Sun, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useAppThemeToggle } from "@/components/theme-provider";
import { haptic, spring } from "@/components/motion/presets";
import { PageTransition } from "@/components/motion/page-transition";
import { IconButton } from "./icon-button";
import { SpringBottomSheet } from "./spring-bottom-sheet";
import { CommandPalette } from "./command-palette";
import { OfflineBanner } from "./offline-banner";
import { BrandLogo } from "./brand-logo";
import { Avatar } from "./avatar";

function useActiveHref(items, pathname) {
  return useMemo(() => {
    const sorted = [...items].sort((a, b) => b.href.length - a.href.length);
    return sorted.find((it) => pathname === it.href || pathname.startsWith(`${it.href}/`))?.href ?? items[0]?.href;
  }, [items, pathname]);
}

/**
 * The shell every portal uses: desktop glass sidebar + sticky top bar, mobile top bar + bottom tab
 * bar with a morphing active pill and a "More" sheet. Page content gets the shared PageTransition.
 * A subtle per-portal accent comes from `accent` (sets --portal-accent); everything else is shared.
 *
 * @param {{
 *   brand: { name: string, tagline?: string, href?: string, logo?: React.ReactNode, framelessDark?: boolean },
 *   nav: { label: string, href: string, icon: any, badge?: number|string }[],
 *   tabs?: string[],                 // hrefs shown in the mobile tab bar (max 4; default: first 4 of nav). Others go to "More".
 *   title?: string, subtitle?: string,
 *   actions?: React.ReactNode,       // top-bar actions (e.g. <NotificationBell/>)
 *   user?: { name: string, src?: string, role?: string },
 *   userMenu?: React.ReactNode,      // shown in the sidebar footer and the More sheet (e.g. logout button)
 *   accent?: "sage"|"teal"|"indigo"|"rose"|"amber",
 *   commands?: object[],             // CommandPalette groups; adds a search button + ⌘K
 *   fab?: React.ReactNode,           // e.g. <FloatingActionButton/>
 *   transitionKey?: string, children: React.ReactNode,
 *   pageHeader?: "topbar"|"content"  // "content": big Besley title + lede at the top of the page; the top bar keeps brand, search and actions
 *   lang?: string, labels?: { more?: string, search?: string, light?: string, dark?: string }
 * }} props
 */
export function PortalShell({ brand, nav, tabs, title, subtitle, actions, user, userMenu, accent, commands, fab, transitionKey, pageHeader = "topbar", lang, labels, children }) {
  const inContent = pageHeader === "content";
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const { isDark, toggleTheme } = useAppThemeToggle();
  const activeHref = useActiveHref(nav, pathname);
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const tabItems = (tabs ? tabs.map((h) => nav.find((n) => n.href === h)).filter(Boolean) : nav.slice(0, 4)).slice(0, 4);
  const moreItems = nav.filter((n) => !tabItems.includes(n));
  const moreActive = moreItems.some((n) => n.href === activeHref);
  const pillTransition = reduce ? { duration: 0 } : spring.snappy;

  const moreLabel = labels?.more ?? "More";
  const themeButton = <IconButton icon={isDark ? Sun : Moon} label={isDark ? labels?.light ?? "Switch to light mode" : labels?.dark ?? "Switch to dark mode"} onClick={toggleTheme} variant="ghost" />;

  return (
    <div lang={lang} data-accent={accent} className="min-h-dvh bg-background text-foreground">
      <OfflineBanner />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-nav hidden w-[var(--sidebar-w)] flex-col border-r border-sidebar-border bg-sidebar pl-safe lg:flex">
        <Link to={brand.href ?? nav[0]?.href ?? "/"} className="flex items-center gap-3 px-5 pt-6 pb-5">
          {brand.logo ?? (
            <span className="flex min-w-0 flex-col gap-1">
              <BrandLogo variant="horizontal" wideClassName="h-11 self-start" framelessDark={brand.framelessDark} />
              {brand.tagline ? <span className="block truncate text-caption text-ink-neutral">{brand.tagline}</span> : null}
            </span>
          )}
        </Link>
        <LayoutGroup id="shell-sidebar">
          <nav aria-label="Main" className="admin-scrollbar flex-1 space-y-1 overflow-y-auto px-3">
            {nav.map((item) => {
              const active = item.href === activeHref;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("group relative flex h-11 items-center gap-3 rounded-full px-3 text-sm transition-colors", active ? "font-semibold text-portal" : "font-medium text-sidebar-muted hover:bg-muted/60 hover:text-sidebar-foreground")}
                >
                  {active ? <motion.span layoutId="shell-side-pill" className="absolute inset-0 rounded-full bg-portal/10" transition={pillTransition} /> : null}
                  <span className="relative grid size-8 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-110">
                    <Icon className="size-[19px]" weight={active ? "fill" : undefined} aria-hidden />
                  </span>
                  <span className="relative flex-1 truncate">{item.label}</span>
                  {item.badge ? <span className="relative grid min-w-5 place-items-center rounded-full bg-portal px-1.5 text-[10px] font-bold leading-5 text-portal-foreground">{item.badge}</span> : null}
                </Link>
              );
            })}
          </nav>
        </LayoutGroup>
        <div className="space-y-1 p-3">
          {user ? (
            <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-2 pl-2.5">
              <Avatar name={user.name} src={user.src} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                {user.role ? <span className="block truncate text-caption text-ink-neutral">{user.role}</span> : null}
              </span>
              {themeButton}
            </div>
          ) : (
            <div className="flex justify-end">{themeButton}</div>
          )}
          {userMenu}
        </div>
      </aside>

      <div className="lg:pl-[var(--sidebar-w)]">
        {/* Top bar */}
        <header className={cn("sticky top-0 z-sticky pt-safe", inContent ? "bg-background/80 shadow-[0_1px_0_hsl(var(--hairline))] backdrop-blur-xl pointer-coarse:bg-background pointer-coarse:backdrop-blur-none" : "glass-surface border-x-0 border-t-0")}>
          <div className="mx-auto flex h-[var(--topbar-h)] max-w-[var(--content-max)] items-center gap-3 px-[var(--gutter)]">
            <Link to={brand.href ?? nav[0]?.href ?? "/"} className={cn("grid shrink-0 place-items-center lg:hidden", inContent && "mr-auto")} aria-label={`${brand.name} home`}>
              <BrandLogo variant="horizontal" wideClassName="h-8" framelessDark={brand.framelessDark} />
            </Link>
            {inContent ? (
              commands?.length ? (
                <button type="button" onClick={() => setPaletteOpen(true)} className="mr-auto hidden h-11 w-full max-w-sm items-center gap-2.5 rounded-full bg-card px-4 text-sm text-ink-neutral shadow-[0_0_0_1px_hsl(var(--hairline))] transition-colors hover:text-foreground lg:inline-flex" aria-label="Search (Ctrl+K)">
                  <Search className="size-4" aria-hidden /> <span className="flex-1 text-left">{labels?.search ?? "Search pages and actions"}</span>
                  <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-sans text-micro font-semibold">Ctrl K</kbd>
                </button>
              ) : null
            ) : (
              <div className="min-w-0 flex-1">
                <motion.h1 key={title} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring.soft} className="truncate font-display text-headline font-semibold sm:text-title">
                  {title}
                </motion.h1>
                {subtitle ? <p className="hidden truncate text-caption text-ink-neutral sm:block">{subtitle}</p> : null}
              </div>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              {commands?.length && !inContent ? (
                <button type="button" onClick={() => setPaletteOpen(true)} className="hidden h-10 items-center gap-2 rounded-full bg-muted px-3.5 text-caption font-medium text-ink-neutral hover:text-foreground md:inline-flex" aria-label="Search (Ctrl+K)">
                  <Search className="size-4" aria-hidden /> Search <kbd className="rounded bg-card px-1.5 text-micro">⌘K</kbd>
                </button>
              ) : null}
              {commands?.length && !inContent ? <IconButton icon={Search} label="Search" className="md:hidden" onClick={() => setPaletteOpen(true)} /> : null}
              {actions}
              {/* Phones: with a content header the theme switch lives in the More sheet. */}
              <span className={cn("lg:hidden", inContent && moreItems.length && "hidden")}>{themeButton}</span>
            </div>
          </div>
        </header>

        <main className={cn("mx-auto w-full max-w-[var(--content-max)] px-[var(--gutter)] pb-[calc(var(--tabbar-h)+var(--safe-bottom)+1.5rem)] lg:pb-12", inContent ? "pt-5 sm:pt-8" : "pt-4 sm:pt-6")}>
          <PageTransition transitionKey={transitionKey}>
            {inContent && title ? (
              <header className="mb-6 sm:mb-8">
                <h1 className="page-title">{title}</h1>
                {subtitle ? <p className="page-lede">{subtitle}</p> : null}
              </header>
            ) : null}
            {children}
          </PageTransition>
        </main>
      </div>

      {fab}

      {/* Mobile bottom tab bar */}
      <LayoutGroup id="shell-tabs">
        <nav aria-label="Main" className={cn("fixed inset-x-0 bottom-0 z-nav pb-safe lg:hidden", inContent ? "bg-card/90 shadow-[0_-1px_0_hsl(var(--hairline)),0_-12px_32px_-20px_hsl(var(--shadow-color)/0.25)] backdrop-blur-xl pointer-coarse:bg-card pointer-coarse:backdrop-blur-none" : "glass-strong rounded-t-[1.5rem] border-b-0")}>
          <ul className="mx-auto flex h-[var(--tabbar-h)] max-w-lg items-stretch px-2">
            {[...tabItems, ...(moreItems.length ? [{ href: "#more", label: moreLabel, icon: MenuIcon }] : [])].map((item) => {
              const isMore = item.href === "#more";
              const active = isMore ? moreActive || moreOpen : item.href === activeHref;
              const Icon = item.icon;
              const inner = (
                <>
                  <span className="relative grid h-8 w-14 place-items-center">
                    {active ? <motion.span layoutId="shell-tab-pill" className="absolute inset-0 rounded-full bg-portal/12" transition={pillTransition} /> : null}
                    <motion.span animate={{ y: active && !reduce ? -1 : 0, scale: active && !reduce ? 1.08 : 1 }} transition={spring.bouncy} className="relative grid">
                      <Icon className="size-[22px]" aria-hidden strokeWidth={active ? 2.4 : 2} weight={active ? "fill" : undefined} />
                    </motion.span>
                    {item.badge ? <span className="absolute top-0 right-2 size-2 rounded-full bg-destructive ring-2 ring-card" aria-hidden /> : null}
                  </span>
                  <span className="text-[11px] leading-none font-semibold">{item.label}</span>
                </>
              );
              const cls = cn("flex h-full w-full flex-col items-center justify-center gap-1 transition-colors", active ? "text-portal" : "text-ink-neutral");
              return (
                <li key={item.href} className="flex-1">
                  {isMore ? (
                    <button type="button" className={cls} onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen}>
                      {inner}
                    </button>
                  ) : (
                    <Link to={item.href} className={cls} aria-current={active ? "page" : undefined} onClick={() => haptic("tap")}>
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </LayoutGroup>

      {moreItems.length ? (
        <SpringBottomSheet open={moreOpen} onOpenChange={setMoreOpen} title={moreLabel} hideHeader={false} footer={userMenu}>
          <div className="grid grid-cols-3 gap-2 pb-2">
            {moreItems.map((item) => {
              const active = item.href === activeHref;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex flex-col items-center gap-2 rounded-2xl p-3 text-center text-caption font-semibold ring-1 ring-inset transition-colors", active ? "bg-portal/12 text-portal ring-portal/30" : "bg-card ring-border/60 hover:bg-muted")}
                >
                  <span className={cn("grid size-11 place-items-center rounded-2xl", active ? "bg-portal text-portal-foreground" : "bg-muted text-foreground")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="line-clamp-2">{item.label}</span>
                </Link>
              );
            })}
          </div>
          {user ? (
            <div className="mt-2 flex items-center gap-3 rounded-2xl bg-muted/60 p-3">
              <Avatar name={user.name} src={user.src} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                {user.role ? <span className="block truncate text-caption text-ink-neutral">{user.role}</span> : null}
              </span>
              {inContent ? themeButton : <IconButton icon={X} label="Close" size="sm" onClick={() => setMoreOpen(false)} />}
            </div>
          ) : inContent ? (
            <div className="mt-2 flex justify-end">{themeButton}</div>
          ) : null}
        </SpringBottomSheet>
      ) : null}

      {commands?.length ? <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} groups={commands} /> : null}
    </div>
  );
}
