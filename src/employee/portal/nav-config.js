import { CalendarDots, CalendarStar, UserGear } from "@phosphor-icons/react";

export const employeeNavItems = [
  { label: "My day", href: "/employee-dashboard", icon: CalendarStar },
  { label: "Bookings", href: "/employee-dashboard/appointments", icon: CalendarDots },
  { label: "Profile", href: "/employee-dashboard/profile", icon: UserGear },
];
