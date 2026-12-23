import { DotsThreeCircle, SignOut } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { haptic, spring } from "@/components/motion/presets";
import { notify } from "@/lib/notify";

/**
 * PortalShell's navigation: desktop sidebar list, phone tab bar and the "More" grid. One visual rule
 * everywhere: resting icons are thin outlines; the current page is a filled icon on a solid accent
 * tile that slides between items.
 *
 * The tile is one element moved with a transform, not a `layoutId` pill. These bars are fixed while
 * every navigation scrolls the page to the top, and layout animations count that scroll as movement,
 * which made the pill fly in from off screen.
 */

/** Tapping the page you're already on takes you back to its top. */
function onNavClick(active) {
  haptic("tap");
  if (active) window.scrollTo({ top: 0, behavior: "smooth" });
}

/** Outline at rest, filled when active: the two cross-fade and the filled one pops in. */
function NavIcon({ icon: Icon, active, className }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative grid place-items-center" aria-hidden>
      <Icon weight="regular" className={cn(className, "transition-opacity duration-150", active && "opacity-0")} />
      <motion.span
        className="absolute inset-0 grid place-items-center"
        initial={false}
        animate={active ? { opacity: 1, scale: 1 } : { opacity: 0, scale: reduce ? 1 : 0.6 }}
        transition={reduce ? { duration: 0 } : active ? spring.bouncy : { duration: 0.12 }}
      >
        <Icon weight="fill" className={className} />
      </motion.span>
    </span>
  );
}

function NavBadge({ value, className }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {value ? (
        <motion.span
          key={value}
          initial={reduce ? false : { scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0 } }}
          transition={reduce ? { duration: 0 } : spring.bouncy}
          className={cn("grid min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] leading-[18px] font-bold text-destructive-foreground tabular-nums", className)}
        >
          {value > 99 ? "99+" : value}
        </motion.span>
      ) : null}
    </AnimatePresence>
  );
}

/** Desktop list. Items with a `group` get a small heading where the group changes. */
export function SidebarNav({ items, activeHref }) {
  const reduce = useReducedMotion();
  const navRef = useRef(null);
  const listRef = useRef(null);
  const [tile, setTile] = useState(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });

  const measure = useCallback(() => {
    const row = listRef.current?.querySelector("[aria-current=page]");
    if (row) setTile((t) => (t?.y === row.offsetTop && t?.h === row.offsetHeight ? t : { y: row.offsetTop, h: row.offsetHeight }));
    const nav = navRef.current;
    if (!nav) return;
    const top = nav.scrollTop > 4;
    const bottom = nav.scrollTop + nav.clientHeight < nav.scrollHeight - 4;
    setEdges((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
  }, []);

  useLayoutEffect(measure, [measure, activeHref, items]);
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(navRef.current);
    observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [measure]);

  // Keep the current page in view on short screens (scrolls only the list, never the page).
  useEffect(() => {
    const nav = navRef.current;
    const row = listRef.current?.querySelector("[aria-current=page]");
    if (!nav || !row) return;
    const pad = 36;
    if (row.offsetTop - pad < nav.scrollTop) nav.scrollTo({ top: row.offsetTop - pad, behavior: reduce ? "auto" : "smooth" });
    else if (row.offsetTop + row.offsetHeight + pad > nav.scrollTop + nav.clientHeight) nav.scrollTo({ top: row.offsetTop + row.offsetHeight + pad - nav.clientHeight, behavior: reduce ? "auto" : "smooth" });
  }, [activeHref, reduce]);

  // Long menus (admin) use shorter rows for a mouse; touch screens always get 44px.
  const dense = items.length > 10;
  const mask = `linear-gradient(to bottom, ${edges.top ? "transparent" : "#000"}, #000 28px, #000 calc(100% - 28px), ${edges.bottom ? "transparent" : "#000"})`;
  return (
    <nav ref={navRef} aria-label="Main" onScroll={measure} style={{ maskImage: mask, WebkitMaskImage: mask }} className="admin-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-1">
      <div ref={listRef} className="relative space-y-0.5">
        {tile ? (
          <motion.span
            aria-hidden
            data-nav-pill
            initial={false}
            animate={{ y: tile.y, height: tile.h }}
            transition={reduce ? { duration: 0 } : spring.snappy}
            className="absolute inset-x-0 top-0 flex items-center rounded-xl bg-portal/10 pl-1.5"
          >
            <span className="size-8 rounded-[10px] bg-portal shadow-soft" />
          </motion.span>
        ) : null}
        {items.map((item, i) => {
          const active = item.href === activeHref;
          return (
            <Fragment key={item.href}>
              {item.group && item.group !== items[i - 1]?.group ? <p className={cn("px-3 pb-1 text-[11px] leading-4 font-semibold text-ink-neutral", i ? "pt-2" : "pt-0")}>{item.group}</p> : null}
              <Link
                to={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => onNavClick(active)}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-xl pr-3 pl-1.5 text-sm outline-none transition-[color,background-color,transform] duration-150 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-portal pointer-coarse:h-11 motion-reduce:transform-none",
                  dense ? "h-9" : "h-10",
                  active ? "font-semibold text-foreground" : "font-medium text-ink-neutral hover:bg-muted/70 hover:text-foreground"
                )}
              >
                <span className={cn("grid size-8 shrink-0 place-items-center transition-[color,transform] duration-200", active ? "text-portal-foreground" : "group-hover:scale-110 motion-reduce:transform-none")}>
                  <NavIcon icon={item.icon} active={active} className="size-[19px]" />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <NavBadge value={item.badge} />
              </Link>
            </Fragment>
          );
        })}
      </div>
    </nav>
  );
}

/** Phone tab bar: up to four pages plus "More". While the sheet is open, More holds the tile. */
export function TabBarNav({ items, activeHref, hasMore, moreLabel, moreActive, moreOpen, moreBadge, onMore, className }) {
  const reduce = useReducedMotion();
  const tabs = hasMore ? [...items, { href: "#more", label: moreLabel, icon: DotsThreeCircle, badge: moreBadge }] : items;
  const index = hasMore && (moreOpen || moreActive) ? tabs.length - 1 : tabs.findIndex((t) => t.href === activeHref);
  return (
    <nav aria-label="Main" className={cn("fixed inset-x-0 bottom-0 z-nav pb-safe lg:hidden", className)}>
      <div className="mx-auto h-[var(--tabbar-h)] max-w-lg px-1.5">
        <ul className="relative flex h-full items-stretch">
          {index >= 0 ? (
            <motion.li
              aria-hidden
              role="presentation"
              data-nav-pill
              initial={false}
              animate={{ x: `${index * 100}%` }}
              transition={reduce ? { duration: 0 } : spring.snappy}
              style={{ width: `${100 / tabs.length}%` }}
              className="pointer-events-none absolute inset-y-0 left-0 flex flex-col items-center justify-center gap-1"
            >
              <motion.span
                key={index}
                initial={reduce ? false : { scaleX: 1.25, scaleY: 0.86 }}
                animate={{ scaleX: 1, scaleY: 1 }}
                transition={spring.bouncy}
                className="h-8 w-14 rounded-full bg-portal shadow-soft"
              />
              {/* Stands in for the label so the tile lines up with the icons. */}
              <span className="h-[14px]" />
            </motion.li>
          ) : null}
          {tabs.map((item, i) => {
            const on = i === index;
            const isMore = item.href === "#more";
            const cls = cn(
              "group flex h-full w-full flex-col items-center justify-center gap-1 rounded-2xl outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-portal focus-visible:ring-inset",
              on ? "text-portal" : "text-ink-neutral hover:text-foreground"
            );
            const inner = (
              <>
                <span className={cn("relative grid h-8 w-14 place-items-center transition-[color,transform] duration-150 group-active:scale-90 motion-reduce:transform-none", on && "text-portal-foreground")}>
                  <NavIcon icon={item.icon} active={on} className="size-6" />
                  <NavBadge value={item.badge} className="absolute -top-1 left-[calc(50%+4px)] ring-2 ring-card" />
                </span>
                <span className={cn("max-w-full truncate px-0.5 text-[11px] leading-[14px]", on ? "font-bold" : "font-medium")}>{item.label}</span>
              </>
            );
            return (
              <li key={item.href} className="relative min-w-0 flex-1">
                {isMore ? (
                  <button type="button" className={cls} aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => { haptic("tap"); onMore(); }}>
                    {inner}
                  </button>
                ) : (
                  <Link to={item.href} className={cls} aria-current={item.href === activeHref ? "page" : undefined} onClick={() => onNavClick(item.href === activeHref)}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/** The pages inside the phone "More" sheet. */
export function MoreGrid({ items, activeHref, onSelect }) {
  return (
    <ul className="grid grid-cols-3 gap-2 pb-2">
      {items.map((item) => {
        const active = item.href === activeHref;
        return (
          <li key={item.href} className="min-w-0">
            <Link
              to={item.href}
              onClick={() => { haptic("tap"); onSelect(); }}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-full flex-col items-center gap-2 rounded-2xl p-3 text-center text-caption outline-none transition-[background-color,transform] duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-portal motion-reduce:transform-none",
                active ? "bg-portal/10 font-bold text-foreground" : "font-medium hover:bg-muted active:bg-muted"
              )}
            >
              <span className={cn("relative grid size-12 place-items-center rounded-2xl", active ? "bg-portal text-portal-foreground shadow-soft" : "bg-muted text-foreground")}>
                <item.icon className="size-6" weight={active ? "fill" : "regular"} aria-hidden />
                <NavBadge value={item.badge} className="absolute -top-1 -right-1 ring-2 ring-card" />
              </span>
              <span className="line-clamp-2">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** The one sign-out row (sidebar footer, "More" sheet, staff profile). Lines up with the nav items. */
export function NavSignOut({ onSignOut, label = "Sign out", busyLabel = "Signing out…", errorLabel = "Couldn't sign out. Please try again." }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      onClick={async () => {
        haptic("tap");
        setBusy(true);
        try {
          await onSignOut();
        } catch {
          notify.error(errorLabel);
        } finally {
          setBusy(false);
        }
      }}
      className="group flex h-11 w-full items-center gap-2.5 rounded-xl pr-3 pl-1.5 text-sm font-semibold text-ink-destructive outline-none transition-[background-color,transform,opacity] duration-150 hover:bg-destructive/10 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-destructive disabled:opacity-60 motion-reduce:transform-none"
    >
      <span className={cn("grid size-8 shrink-0 place-items-center transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none", busy && "animate-pulse")}>
        <SignOut weight="regular" className="size-[19px]" aria-hidden />
      </span>
      {busy ? busyLabel : label}
    </button>
  );
}
