"use client";

import { PortalShell } from "@/components/kit";
import { StaffLivePill, StaffRealtimeBanner } from "@/components/kit-extra/staff-realtime-status";
import { NavSignOut } from "@/components/kit/shell-nav";
import { NotificationBell } from "@/components/shared/notification-bell";
import { staffLogout } from "@/lib/staff-auth-client";
import { employeeNavItems } from "@/employee/portal/nav-config";
import { IconContext } from "@phosphor-icons/react";
import { clearEmployeeSession } from "@/employee/hooks/use-employee-session";
import { EmployeeQueueProvider } from "@/employee/hooks/use-employee-queue";
import { useNavigate } from "react-router-dom";
import { createShellFrame } from "@/components/kit/shell-frame";

const ICON_STYLE = { weight: "duotone" };

export function EmployeeSignOutButton() {
  const navigate = useNavigate();
  return (
    <NavSignOut
      onSignOut={async () => {
        clearEmployeeSession();
        await staffLogout();
        navigate("/auth/login", { replace: true });
      }}
    />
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
