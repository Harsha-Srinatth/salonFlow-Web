"use client";

import { fetchStaffMe } from "@/lib/staff-auth-client";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/*
 * The signed-in stylist, fetched once per tab and shared by every stylist page. It used to be
 * fetched again on each page, so every tab switch showed a full-screen loader over the shell.
 */
let cachedUser = null;
let inflight = null;

function loadStaff() {
  if (!inflight) {
    inflight = fetchStaffMe()
      .then((me) => {
        cachedUser = me && me.role === "STAFF" ? me : null;
        return cachedUser;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Forget the cached session (call on sign-out). */
export function clearEmployeeSession() {
  cachedUser = null;
}

export function useEmployeeSession() {
  const navigate = useNavigate();
  const [user, setUser] = useState(cachedUser);
  const [loading, setLoading] = useState(!cachedUser);

  useEffect(() => {
    let cancelled = false;
    void loadStaff().then((me) => {
      if (cancelled) return;
      setLoading(false);
      if (!me) {
        navigate("/auth/login", { replace: true });
        return;
      }
      setUser(me);
    });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  return { loading, user };
}
