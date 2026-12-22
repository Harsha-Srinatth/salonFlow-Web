"use client";
import { CalendarPlus, IconContext, ShareNetwork as Share2, SignOut as LogOut, Moon, Sun, Translate } from "@phosphor-icons/react";
import { Suspense, useCallback, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { useAppThemeToggle } from "@/components/theme-provider";
import { SupportAssistant } from "@/components/assistant/support-assistant";
import { ProfileCompletionPrompts } from "@/components/shared/profile-completion-prompts";
import { BrandLoader, InviteSheet, PortalShell } from "@/components/kit";
import { usePortalClass } from "@/lib/use-portal-class";
import { useLoyalty, resetLoyalty } from "../lib/use-loyalty";
import { NotificationCenter, useCustomerNotifications } from "./customer-notifications";
import { UserFrameContext, useCustomerText } from "./user-frame-context";
import { USER_BRAND, USER_NAV, USER_TABS } from "./user-nav";
import { english, readCustomerLanguage, saveCustomerLanguage, TELUGU_SHELL, telugu } from "./customer-language";
import { useSupportUnread } from "@/lib/support-chat";

const ICON_STYLE = { weight: "duotone", mirrored: false };

export function SignOutButton({ onSignOut }) {
  const text = useCustomerText();
  return (
    <button
      type="button"
      onClick={onSignOut}
      className="flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-ink-destructive transition-colors hover:bg-destructive/10"
    >
      <LogOut className="size-[18px]" aria-hidden /> {text("Sign out", "లాగ్ అవుట్")}
    </button>
  );
}

/** Shared top-bar actions: page actions slot, assistant, notifications. */
function TopActions({ setSlot, notifications, isCustomer, language, onLanguageChange }) {
  return (
    <>
      <span ref={setSlot} className="flex items-center gap-1 empty:hidden" />
      {/* One pill that offers the other language, written in that language. */}
      <button
        type="button"
        onClick={() => onLanguageChange(language === "te" ? "en" : "te")}
        aria-label={language === "te" ? "Switch to English" : "తెలుగులో చూడండి (Switch to Telugu)"}
        lang={language === "te" ? "en" : "te"}
        className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground ring-1 ring-inset ring-border transition-colors hover:bg-muted"
      >
        <Translate className="size-[18px] text-portal" aria-hidden />
        {language === "te" ? "EN" : "తెలుగు"}
      </button>
      <SupportAssistant variant="portal" isCustomer={isCustomer} />
      <NotificationCenter state={notifications} />
    </>
  );
}

/**
 * Route layout for every customer page: one PortalShell for the whole session (the sidebar pill and
 * bottom tabs animate between pages instead of remounting), plus the shared notification center,
 * support assistant and invite sheet. Pages report their title through `UserLayout`.
 */
export function UserFrame() {
  usePortalClass();
  const { appUser, logout } = useAuth();
  const { isDark, toggleTheme } = useAppThemeToggle();
  const navigate = useNavigate();
  const [meta, setMetaState] = useState({ title: "", subtitle: "" });
  const [slot, setSlot] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [language, setLanguage] = useState(readCustomerLanguage);
  const text = language === "te" ? telugu : english;
  const isCustomer = appUser?.role === "USER";
  const notifications = useCustomerNotifications(isCustomer ? appUser?.id : null);
  const { referralLink, referralCode } = useLoyalty({ enabled: isCustomer });
  const hasBooking = useSelector((state) => (state.customerBookings?.bookings?.length ?? 0) > 0);
  const { pathname } = useLocation();
  const onBookingPage = pathname.startsWith("/user-dashboard/appointments");

  const signOut = useCallback(() => {
    resetLoyalty();
    void logout();
  }, [logout]);
  const openInvite = useCallback(() => setInviteOpen(true), []);

  const value = useMemo(
    () => ({
      setMeta: (next) => setMetaState((cur) => (cur.title === next.title && cur.subtitle === next.subtitle ? cur : next)),
      actionsSlot: slot,
      openInvite,
      language,
      text,
    }),
    [slot, openInvite, language, text]
  );

  const supportUnread = useSupportUnread("customer", appUser?.role === "USER");
  const nav = useMemo(() => USER_NAV.map((item) => ({
    ...item,
    label: text(item.label, item.te),
    badge: item.href === "/user-dashboard/messages" ? supportUnread : undefined,
  })), [text, supportUnread]);
  const commands = useMemo(
    () => [
      { heading: text("Go to", "పేజీలు"), items: nav.map((item, index) => ({ id: item.href, label: item.label, keywords: [USER_NAV[index].label, item.te], icon: item.icon, onSelect: () => navigate(item.href) })) },
      {
        heading: text("Actions", "చేయాల్సినవి"),
        items: [
          { id: "book", label: text("Book a visit", "బుక్ చేయండి"), icon: CalendarPlus, keywords: ["book", "appointment", "rebook", "బుక్"], onSelect: () => navigate("/user-dashboard/appointments") },
          { id: "invite", label: text("Invite a friend", "స్నేహితులకు లింక్ పంపండి"), icon: Share2, keywords: ["refer", "share"], onSelect: openInvite },
          { id: "theme", label: isDark ? text("Light mode", "లైట్ మోడ్") : text("Dark mode", "డార్క్ మోడ్"), icon: isDark ? Sun : Moon, onSelect: toggleTheme },
        ],
      },
    ],
    [navigate, openInvite, isDark, toggleTheme, nav, text]
  );

  function changeLanguage(next) {
    setLanguage(next);
    saveCustomerLanguage(next);
  }

  return (
    <UserFrameContext.Provider value={value}>
     {/* Customer icons are Phosphor duotone; active nav items switch to fill. */}
     <IconContext.Provider value={ICON_STYLE}>
      <PortalShell
        brand={USER_BRAND}
        nav={nav}
        lang={language}
        labels={language === "te" ? TELUGU_SHELL : undefined}
        tabs={USER_TABS}
        title={meta.title}
        subtitle={meta.subtitle}
        user={appUser ? { name: appUser.name ?? "Guest", role: appUser.email } : undefined}
        userMenu={<SignOutButton onSignOut={signOut} />}
        commands={commands}
        pageHeader="content"
        actions={<TopActions setSlot={setSlot} notifications={notifications} isCustomer={isCustomer} language={language} onLanguageChange={changeLanguage} />}
      >
        <Suspense fallback={<BrandLoader className="py-24" label={text("Loading", "లోడ్ అవుతోంది")} />}>
          <Outlet />
        </Suspense>
      </PortalShell>
     </IconContext.Provider>
      {referralLink ? <InviteSheet open={inviteOpen} onOpenChange={setInviteOpen} link={referralLink} code={referralCode} /> : null}
      {/* Asks for gender, then date of birth, each only while that field is still empty. Waits until the
          customer has booked once (so it never covers a first-time Home) and stays off the booking page. */}
      {hasBooking && !onBookingPage ? <ProfileCompletionPrompts /> : null}
    </UserFrameContext.Provider>
  );
}
