import { toApiUrl } from "@/lib/api-base";
import { getFirebaseIdToken, signOutUser } from "@/lib/auth/auth-client";
import { handleUnauthorizedStatus } from "@/lib/auth/session-manager";

export async function staffLogout() {
    await signOutUser();
}

export async function staffApiFetch(path, init = {}) {
    const token = await getFirebaseIdToken().catch(() => null);
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(path, { ...init, credentials: "include", headers });
    if (response.status === 401) {
        handleUnauthorizedStatus(401, typeof window !== "undefined" ? window.location.pathname : undefined);
    }
    return response;
}

export async function fetchStaffMe() {
    const response = await staffApiFetch(toApiUrl("/api/auth/staff/me"));
    if (!response.ok) return null;
    return (await response.json()).user ?? null;
}
