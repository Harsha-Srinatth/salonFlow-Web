import { AddressBook, CalendarDots, ChatTeardropText, Gauge, Heartbeat, IdentificationBadge, ListBullets, Medal, Money, PaperPlaneTilt, ShieldCheck, SlidersHorizontal, Star, Ticket, TrendUp, UsersFour } from "@phosphor-icons/react";

/**
 * Admin navigation, ordered the way a salon owner works: the day first, then what the salon sells,
 * then people, money and setup. Only flows that are implemented end-to-end are listed, and every
 * admin route appears exactly once (PortalShell's sidebar is flat, so the order here is the order
 * on screen; groups become the ⌘K headings).
 * `label` is the short name used in the sidebar, tab bar and "More" sheet; `description` is the
 * hint shown in the command palette.
 */
export const adminNavGroups = [
  {
    label: "Today",
    items: [
      { label: "Dashboard", href: "/admin-dashboard", icon: Gauge, description: "Today at a glance" },
      { label: "Bookings", href: "/admin-dashboard/appointments", icon: CalendarDots, description: "All appointments" },
      { label: "Messages", href: "/admin-dashboard/messages", icon: ChatTeardropText, description: "Customer chats" },
      { label: "Live floor", href: "/admin-dashboard/staff/live-monitor", icon: Heartbeat, description: "Services in progress" },
    ],
  },
  {
    label: "Business",
    items: [
      { label: "Services", href: "/admin-dashboard/services", icon: ListBullets, description: "Menu, prices, photos" },
      { label: "Offers", href: "/admin-dashboard/offers", icon: Ticket, description: "Discounts and combos" },
      { label: "Memberships", href: "/admin-dashboard/membership", icon: IdentificationBadge, description: "Plans customers buy" },
      { label: "Loyalty", href: "/admin-dashboard/loyalty", icon: Medal, description: "Rewards and referrals" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Customers", href: "/admin-dashboard/customers", icon: AddressBook, description: "Client roster" },
      { label: "Team", href: "/admin-dashboard/staff", icon: UsersFour, description: "Stylists and receptionists" },
      { label: "Permissions", href: "/admin-dashboard/staff/permissions", icon: ShieldCheck, description: "Who can do which service" },
      { label: "Feedback", href: "/admin-dashboard/feedback", icon: Star, description: "Ratings and complaints" },
    ],
  },
  {
    label: "Money",
    items: [
      { label: "Revenue", href: "/admin-dashboard/reports", icon: TrendUp, description: "Income, refunds, invoices" },
      { label: "Payroll", href: "/admin-dashboard/staff/payroll", icon: Money, description: "Staff deductions" },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Email", href: "/admin-dashboard/email", icon: PaperPlaneTilt, description: "Campaigns and delivery health" },
      { label: "Settings", href: "/admin-dashboard/settings", icon: SlidersHorizontal, description: "Business profile, salons, legal pages" },
    ],
  },
];

export const adminNavItems = adminNavGroups.flatMap((group) => group.items);

/**
 * The four phone tabs: what an owner opens several times a day. Messages carries the unread badge,
 * so a waiting customer is visible without opening "More". Everything else lives in "More".
 */
export const adminTabHrefs = ["/admin-dashboard", "/admin-dashboard/appointments", "/admin-dashboard/messages", "/admin-dashboard/reports"];
