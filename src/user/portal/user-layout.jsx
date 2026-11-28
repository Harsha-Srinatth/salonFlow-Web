"use client";
import { useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/auth/auth-provider";
import { IconContext } from "@phosphor-icons/react";
import { PortalShell } from "@/components/kit";
import { cn } from "@/lib/utils";
import { usePortalClass } from "@/lib/use-portal-class";
import { SignOutButton } from "./user-frame";
import { useUserFrame } from "./user-frame-context";
import { USER_BRAND, USER_NAV, USER_TABS } from "./user-nav";
import { customerPageText, readCustomerLanguage, TELUGU_SHELL } from "./customer-language";

const WIDTHS = { md: "max-w-2xl", lg: "max-w-4xl" };

/**
 * Page wrapper. Inside the persistent `UserFrame` it reports the page title and portals `actions`
 * into the shell's top bar; outside it (the auth / chunk-loading fallback in App.jsx) it renders a
 * complete shell so the chrome is on screen while the session resolves.
 * `width` centres the content in a narrower column (profile, bookings, rewards).
 */
export function UserLayout({ pageTitle, subtitle, actions, children, width }) {
  const frame = useUserFrame();
  const title = customerPageText(pageTitle ?? "", frame?.language);
  const summary = customerPageText(subtitle ?? "", frame?.language);

  useLayoutEffect(() => {
    frame?.setMeta({ title, subtitle: summary });
  }, [frame, title, summary]);

  const body = <div className={cn("mx-auto w-full", WIDTHS[width])}>{children}</div>;
  if (frame) {
    return (
      <>
        {actions && frame.actionsSlot ? createPortal(actions, frame.actionsSlot) : null}
        {body}
      </>
    );
  }
  return <StandaloneShell title={pageTitle} actions={actions}>{body}</StandaloneShell>;
}

function StandaloneShell({ title, actions, children }) {
  usePortalClass();
  const { appUser, logout } = useAuth();
  const language = readCustomerLanguage();
  const isTelugu = language === "te";
  return (
    <IconContext.Provider value={{ weight: "duotone" }}>
    <PortalShell
      brand={USER_BRAND}
      nav={isTelugu ? USER_NAV.map((item) => ({ ...item, label: item.te })) : USER_NAV}
      tabs={USER_TABS}
      title={customerPageText(title, language)}
      lang={language}
      labels={isTelugu ? TELUGU_SHELL : undefined}
      pageHeader="content"
      actions={actions}
      user={appUser ? { name: appUser.name ?? "Guest", role: appUser.email } : undefined}
      userMenu={<SignOutButton onSignOut={() => void logout()} />}
    >
      {children}
    </PortalShell>
    </IconContext.Provider>
  );
}
