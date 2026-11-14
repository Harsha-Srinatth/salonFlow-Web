import { useCallback, useEffect, useRef, useState } from "react";
import { apiJson } from "@/lib/api-json";
import { getFirebaseIdToken } from "@/lib/auth/auth-client";
import {
  connectAdminBookingsSocket,
  connectCustomerBookingsSocket,
  disconnectAdminBookingsSocket,
  disconnectCustomerBookingsSocket,
  removeSocketListener,
} from "@/lib/realtime/admin-bookings-socket";

/** Support chat API (customer <-> salon). Both sides use the signed-in Firebase session. */
const json = (path, init) => apiJson(path, { auth: true, ...init });

export const customerSupport = {
  thread: (before) => json(`/api/customer/support${before ? `?before=${before}` : ""}`),
  unread: () => json("/api/customer/support/unread"),
  send: (body, clientMessageId) => json("/api/customer/support/messages", { method: "POST", body: { body, clientMessageId } }),
  read: (upToSeq) => json("/api/customer/support/read", { method: "POST", body: { upToSeq } }),
};

export const adminSupport = {
  inbox: ({ filter = "all", q = "" } = {}) => json(`/api/admin/support/conversations?filter=${filter}${q ? `&q=${encodeURIComponent(q)}` : ""}`),
  thread: (id, before) => json(`/api/admin/support/conversations/${id}${before ? `?before=${before}` : ""}`),
  open: (customerId) => json("/api/admin/support/conversations", { method: "POST", body: { customerId } }),
  send: (id, body, clientMessageId) => json(`/api/admin/support/conversations/${id}/messages`, { method: "POST", body: { body, clientMessageId } }),
  read: (id, upToSeq) => json(`/api/admin/support/conversations/${id}/read`, { method: "POST", body: { upToSeq } }),
  setStatus: (id, status) => json(`/api/admin/support/conversations/${id}`, { method: "PATCH", body: { status } }),
  customers: (q) => json(`/api/admin/support/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`),
};

export const newClientId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (Math.random() * 16) >> (c / 4)).toString(16));

const PORTALS = {
  admin: { connect: connectAdminBookingsSocket, disconnect: disconnectAdminBookingsSocket },
  customer: { connect: connectCustomerBookingsSocket, disconnect: disconnectCustomerBookingsSocket },
};

/**
 * Live support events on the portal's shared socket. Handlers can change every render; the
 * latest ones are always called. Cleans its own listeners up on unmount.
 */
export function useSupportSocket(portal, { onMessage, onRead, onStatus, enabled = true } = {}) {
  const handlers = useRef({ onMessage, onRead, onStatus });
  handlers.current = { onMessage, onRead, onStatus };
  useEffect(() => {
    if (!enabled || !PORTALS[portal]) return undefined;
    const msg = (p) => handlers.current.onMessage?.(p);
    const read = (p) => handlers.current.onRead?.(p);
    const status = (p) => handlers.current.onStatus?.(p);
    let alive = true;
    void getFirebaseIdToken()
      .catch(() => null)
      .then((token) => {
        if (!alive) return;
        void PORTALS[portal].connect({ token, onSupportMessage: msg, onSupportRead: read, onSupportStatus: status });
      });
    return () => {
      alive = false;
      removeSocketListener(portal, "onSupportMessage", msg);
      removeSocketListener(portal, "onSupportRead", read);
      removeSocketListener(portal, "onSupportStatus", status);
      PORTALS[portal].disconnect();
    };
  }, [portal, enabled]);
}

/**
 * Unread support count for a portal's nav badge: customer = unread messages in their thread,
 * admin = conversations waiting on the salon. Refreshes on live support events.
 */
export function useSupportUnread(portal, enabled = true) {
  const [count, setCount] = useState(0);
  const timer = useRef(null);
  const refresh = useCallback(() => {
    if (!enabled) return;
    const req = portal === "admin" ? adminSupport.inbox({ filter: "unread" }).then((r) => r.counts?.unreadThreads ?? 0) : customerSupport.unread().then((r) => r.unread ?? 0);
    req.then(setCount).catch(() => {});
  }, [portal, enabled]);
  const soon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 600);
  }, [refresh]);
  useEffect(() => {
    refresh();
    return () => clearTimeout(timer.current);
  }, [refresh]);
  useSupportSocket(portal, { enabled, onMessage: soon, onRead: soon, onStatus: soon });
  return count;
}
