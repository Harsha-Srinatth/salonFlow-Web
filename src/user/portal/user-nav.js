import { CalendarCheck, ChatCircleDots, Crown, Gift, HourglassMedium, House, Scissors, SealPercent, UserCircle } from "@phosphor-icons/react";

export const USER_HOME = "/user-dashboard";
export const USER_BRAND = { name: "Sahasra", tagline: "Your salon", framelessDark: true };

/** Every customer destination. Order = desktop sidebar order. */
export const USER_NAV = [
  { label: "Home", te: "హోమ్", href: USER_HOME, icon: House },
  { label: "Book", te: "బుక్", href: "/user-dashboard/appointments", icon: Scissors },
  { label: "Bookings", te: "బుకింగ్‌లు", href: "/user-dashboard/booking-history", icon: CalendarCheck },
  { label: "Queue", te: "వెయిటింగ్", href: "/user-dashboard/queue", icon: HourglassMedium },
  { label: "Offers", te: "ఆఫర్లు", href: "/user-dashboard/offers", icon: SealPercent },
  { label: "Rewards", te: "గిఫ్టులు", href: "/user-dashboard/loyalty", icon: Gift },
  { label: "Membership", te: "మెంబర్‌షిప్", href: "/user-dashboard/membership", icon: Crown },
  { label: "Messages", te: "మెసేజ్‌లు", href: "/user-dashboard/messages", icon: ChatCircleDots },
  { label: "Profile", te: "నా వివరాలు", href: "/user-dashboard/profile", icon: UserCircle },
];

/** Phone tab bar (max 4); the rest live in the shell's "More" sheet. */
export const USER_TABS = [USER_HOME, "/user-dashboard/appointments", "/user-dashboard/booking-history", "/user-dashboard/offers"];

export const userPath = (label) => USER_NAV.find((item) => item.label === label)?.href ?? USER_HOME;
