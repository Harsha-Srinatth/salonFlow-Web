import { CalendarDots, ChatTeardropText, HouseLine, IdentificationBadge, ListNumbers, Medal, Scissors, Ticket, UserGear } from "@phosphor-icons/react";

export const USER_HOME = "/user-dashboard";
export const USER_BRAND = { name: "Sahasra", tagline: "Your salon", framelessDark: true };

/** Every customer destination. Order = desktop sidebar order. */
export const USER_NAV = [
  { label: "Home", te: "హోమ్", href: USER_HOME, icon: HouseLine },
  { label: "Book", te: "బుక్", href: "/user-dashboard/appointments", icon: Scissors },
  { label: "Bookings", te: "బుకింగ్‌లు", href: "/user-dashboard/booking-history", icon: CalendarDots },
  { label: "Queue", te: "వెయిటింగ్", href: "/user-dashboard/queue", icon: ListNumbers },
  { label: "Offers", te: "ఆఫర్లు", href: "/user-dashboard/offers", icon: Ticket },
  { label: "Rewards", te: "గిఫ్టులు", href: "/user-dashboard/loyalty", icon: Medal },
  { label: "Membership", te: "మెంబర్‌షిప్", href: "/user-dashboard/membership", icon: IdentificationBadge },
  { label: "Messages", te: "మెసేజ్‌లు", href: "/user-dashboard/messages", icon: ChatTeardropText },
  { label: "Profile", te: "నా వివరాలు", href: "/user-dashboard/profile", icon: UserGear },
];

/** Phone tab bar (max 4); the rest live in the shell's "More" sheet. */
export const USER_TABS = [USER_HOME, "/user-dashboard/appointments", "/user-dashboard/booking-history", "/user-dashboard/loyalty"];

export const userPath = (label) => USER_NAV.find((item) => item.label === label)?.href ?? USER_HOME;
