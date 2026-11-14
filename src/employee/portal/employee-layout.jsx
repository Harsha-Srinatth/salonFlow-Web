"use client";

import { PortalShell } from "@/components/kit";
import { StaffLivePill, StaffRealtimeBanner } from "@/components/kit-extra/staff-realtime-status";
import { NotificationBell } from "@/components/shared/notification-bell";
import { staffLogout } from "@/lib/staff-auth-client";
import { employeeNavItems } from "@/employee/portal/nav-config";
import { IconContext, SignOut as LogOut } from "@phosphor-icons/react";
import { clearEmployeeSession } from "@/employee/hooks/use-employee-session";
import { EmployeeQueueProvider } from "@/employee/hooks/use-employee-queue";
import { useNavigate } from "react-router-dom";
import { createShellFrame } from "@/components/kit/shell-frame";

const ICON_STYLE = { weight: "duotone" };

export function EmployeeSignOutButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="flex h-14 w-full items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-ink-destructive hover:bg-destructive/10"
      onClick={async () => {
        clearEmployeeSession();
        await staffLogout();
        navigate("/auth/login", { replace: true });
      }}
    >
      <span className="grid size-9 place-items-center rounded-full bg-destructive/12"><LogOut className="size-[18px]" aria-hidden /></span> Sign out
    </button>
  );
}

/**
 * Stylist shell: the shared PortalShell with the indigo accent, live socket state and notifications.
 * `pageTitle`/`pageSubtitle` names are kept because App.jsx renders `<EmployeeLayout pageTitle="">`
 * as the route fallback.
 */
function EmployeeShell({ pageTitle, pageSubtitle, actions, realtimeConnected, user, children }) {
  return (
   <IconContext.Provider value={ICON_STYLE}>
    <PortalShell
      pageHeader="content"
      brand={{ name: "Sahasra", tagline: "Stylist floor", href: employeeNavItems[0].href }}
      nav={employeeNavItems}
      title={pageTitle}
      subtitle={pageSubtitle}
      accent="indigo"
      user={user ? { name: user.name, role: "Stylist" } : undefined}
      userMenu={<EmployeeSignOutButton />}
      actions={
        <>
          <StaffLivePill connected={realtimeConnected} />
          {actions}
          <NotificationBell portal="staff" />
        </>
      }
    >
      <StaffRealtimeBanner connected={realtimeConnected} />
      <EmployeeQueueProvider user={user}>{children}</EmployeeQueueProvider>
    </PortalShell>
   </IconContext.Provider>
  );
}

/**
 * `EmployeeFrame` is the persistent route layout (App.jsx); pages keep rendering `<EmployeeLayout>`,
 * which inside the frame only reports its title/state instead of remounting the whole shell.
 */
export const { Frame: EmployeeFrame, Layout: EmployeeLayout } = createShellFrame(EmployeeShell);
