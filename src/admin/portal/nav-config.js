import { AddressBook, CalendarDots, ChatTeardropText, Gauge, Heartbeat, IdentificationBadge, IdentificationCard, ListBullets, Medal, Money, PaperPlaneTilt, ShieldCheck, SlidersHorizontal, Star, Ticket, TrendUp, UsersFour } from "@phosphor-icons/react";

/**
 * Admin navigation. Only flows that are implemented end-to-end are listed.
 * `label` is the short name used in the sidebar, tab bar and "More" sheet; `description` is the
 * hint shown in the command palette. Groups only drive the palette headings (PortalShell's nav is flat).
 */
export const adminNavGroups = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/admin-dashboard", icon: Gauge, description: "Today at a glance" },
      { label: "Bookings", href: "/admin-dashboard/appointments", icon: CalendarDots, description: "All appointments" },
      { label: "Live floor", href: "/admin-dashboard/staff/live-monitor", icon: Heartbeat, description: "Services in progress" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { label: "Services", href: "/admin-dashboard/services", icon: ListBullets, description: "Menu, prices, photos" },
      { label: "Offers", href: "/admin-dashboard/offers", icon: Ticket, description: "Discounts and combos" },
      { label: "Memberships", href: "/admin-dashboard/membership", icon: IdentificationBadge, description: "Razorpay plans" },
      { label: "Loyalty", href: "/admin-dashboard/loyalty", icon: Medal, description: "Rewards and referrals" },
      { label: "Email", href: "/admin-dashboard/email", icon: PaperPlaneTilt, description: "Campaigns and delivery health" },
    ],
  },
  {
    label: "Team",
    items: [
      { label: "Team", href: "/admin-dashboard/staff", icon: UsersFour, description: "Staff and receptionists" },
      { label: "Add staff", href: "/admin-dashboard/staff", icon: IdentificationCard, description: "Find a registered account" },
      { label: "Permissions", href: "/admin-dashboard/staff/permissions", icon: ShieldCheck, description: "Who can do which service" },
      { label: "Payroll", href: "/admin-dashboard/staff/payroll", icon: Money, description: "Deductions" },
    ],
  },
  {
    label: "Insights",
    items: [
      { label: "Revenue", href: "/admin-dashboard/reports", icon: TrendUp, description: "Income, refunds, invoices" },
      { label: "Messages", href: "/admin-dashboard/messages", icon: ChatTeardropText, description: "Customer chats" },
      { label: "Feedback", href: "/admin-dashboard/feedback", icon: Star, description: "Ratings and complaints" },
      { label: "Customers", href: "/admin-dashboard/customers", icon: AddressBook, description: "Client roster" },
      { label: "Settings", href: "/admin-dashboard/settings", icon: SlidersHorizontal, description: "Business profile, salons, AI" },
    ],
  },
];

export const adminNavItems = adminNavGroups.flatMap((group) => group.items);

/** The four destinations in the phone tab bar; everything else lives in "More". */
export const adminTabHrefs = ["/admin-dashboard", "/admin-dashboard/appointments", "/admin-dashboard/services", "/admin-dashboard/reports"];
