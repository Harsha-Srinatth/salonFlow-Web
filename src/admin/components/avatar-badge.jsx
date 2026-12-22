"use client";
import { Avatar } from "@/components/kit";

const SIZE = { sm: "sm", md: "md", lg: "lg", xl: "xl" };

/** Initials avatar for people in admin lists (the kit Avatar: stable gradient per name). `status` adds a dot: online|busy|away|offline. */
export function AvatarBadge({ name, src, size = "md", status, className }) {
  return <Avatar name={name || "?"} src={src} size={SIZE[size] ?? "md"} status={status} className={className} />;
}
