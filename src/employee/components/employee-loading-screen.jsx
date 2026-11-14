"use client";
import { BrandLoader } from "@/components/kit";

/** Inline (not full-screen): the shell stays on screen while the stylist session resolves. */
export function EmployeeLoadingScreen({ message = "Loading your shift…" }) {
  return <BrandLoader className="py-24" label={message} />;
}
