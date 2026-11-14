"use client";

import { StaffProfileCard } from "@/components/kit-extra/staff-profile-card";
import { EmployeeLoadingScreen } from "@/employee/components/employee-loading-screen";
import { useEmployeeSession } from "@/employee/hooks/use-employee-session";
import { EmployeeLayout, EmployeeSignOutButton } from "@/employee/portal/employee-layout";
import { Scissors } from "@phosphor-icons/react";
import { useEmployeeQueue } from "@/employee/hooks/use-employee-queue";
import { MyReviews } from "@/employee/components/my-reviews";

export default function EmployeeProfilePage() {
  const { loading, user } = useEmployeeSession();
  // The shared queue keeps the live connection (and the Live pill) up on this page too.
  const { realtimeConnected } = useEmployeeQueue({ user, enabled: Boolean(user) });

  if (loading) return <EmployeeLoadingScreen message="Loading profile…" />;
  if (!user) return null;

  return (
    <EmployeeLayout pageTitle="Profile" pageSubtitle="Your account and reviews" realtimeConnected={realtimeConnected} user={user}>
      <div className="space-y-6">
        <StaffProfileCard user={user} roleLabel="Stylist" roleIcon={Scissors} signOut={<EmployeeSignOutButton />} />
        <div>
          <h2 className="section-title mb-3">My reviews</h2>
          <MyReviews />
        </div>
      </div>
    </EmployeeLayout>
  );
}
