"use client";

import { BrandLoader } from "@/components/kit";
import { StaffProfileCard } from "@/components/kit-extra/staff-profile-card";
import { useReceptionBootstrap } from "@/receptionist/hooks/use-reception-bootstrap";
import { useReceptionSession } from "@/receptionist/hooks/use-reception-session";
import { ReceptionLayout, ReceptionSignOutButton } from "@/receptionist/portal/reception-layout";
import { BellRinging as ConciergeBell } from "@phosphor-icons/react";
import { useSelector } from "react-redux";

export default function ReceptionProfilePage() {
  const { loading, user } = useReceptionSession();
  const { realtimeConnected } = useSelector((state) => state.receptionBookings);
  // Keeps the live connection (and the Live pill) up while the profile is open.
  useReceptionBootstrap({ enabled: Boolean(user) });

  if (loading) return <BrandLoader className="py-24" label="Loading profile…" />;
  if (!user) return null;

  return (
    <ReceptionLayout pageTitle="Profile" pageSubtitle="Your desk account" realtimeConnected={realtimeConnected} user={user} hideFab>
      <StaffProfileCard user={user} roleLabel="Receptionist" roleIcon={ConciergeBell} signOut={<ReceptionSignOutButton />} />
    </ReceptionLayout>
  );
}
