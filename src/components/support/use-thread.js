import { useCallback, useEffect, useRef, useState } from "react";
import { newClientId } from "@/lib/support-chat";

/** Insert/replace by seq (server messages) or clientMessageId (our pending ones), kept in order. */
function merge(list, incoming) {
  const out = list.filter(
    (m) => !(incoming.clientMessageId && m.clientMessageId === incoming.clientMessageId) && !(m.id && m.id === incoming.id)
  );
  out.push(incoming);
  return out.sort((a, b) => {
    if (a.status && !b.status) return 1;
    if (!a.status && b.status) return -1;
    return (a.seq ?? Infinity) - (b.seq ?? Infinity) || new Date(a.createdAt) - new Date(b.createdAt);
  });
}

/**
 * State for one support thread. `fetchPage(before?)` returns { conversation, messages, hasMore };
 * `sendFn(body, clientMessageId)` returns { message, conversation }; `markRead(seq)` acks.
 * Sends are optimistic and idempotent (the same clientMessageId is reused on retry).
 */
export function useThread({ threadKey, fetchPage, sendFn, markRead, mySide, enabled = true }) {
  const [state, setState] = useState({ conversation: null, messages: [], hasMore: false, loading: true, error: null });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const readUpTo = useRef(0);
  const keyRef = useRef(threadKey);
  keyRef.current = threadKey;

  const load = useCallback(async () => {
    if (!enabled) return;
    const key = threadKey;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const page = await fetchPage();
      if (keyRef.current !== key) return;
      readUpTo.current = 0;
      setState({ conversation: page.conversation, messages: page.messages ?? [], hasMore: Boolean(page.hasMore), loading: false, error: null });
    } catch (error) {
      if (keyRef.current === key) setState((s) => ({ ...s, loading: false, error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadKey, enabled]);

  useEffect(() => {
    setState({ conversation: null, messages: [], hasMore: false, loading: true, error: null });
    void load();
  }, [load]);

  const loadOlder = useCallback(async () => {
    const first = state.messages.find((m) => m.seq != null)?.seq;
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await fetchPage(first);
      setState((s) => ({ ...s, messages: [...(page.messages ?? []), ...s.messages.filter((m) => !(page.messages ?? []).some((p) => p.id === m.id))], hasMore: Boolean(page.hasMore) }));
    } catch {
      /* the button stays; the user can try again */
    } finally {
      setLoadingOlder(false);
    }
  }, [state.messages, loadingOlder, fetchPage]);

  const deliver = useCallback(
    async (pending) => {
      try {
        const res = await sendFn(pending.body, pending.clientMessageId);
        setState((s) => ({ ...s, conversation: res.conversation ?? s.conversation, messages: merge(s.messages, res.message) }));
        return res;
      } catch (error) {
        setState((s) => ({ ...s, messages: merge(s.messages, { ...pending, status: "failed", error: error.message }) }));
        return null;
      }
    },
    [sendFn]
  );

  const send = useCallback(
    (body) => {
      const pending = { id: null, seq: null, sender: mySide, body, clientMessageId: newClientId(), createdAt: new Date().toISOString(), status: "sending" };
      setState((s) => ({ ...s, messages: merge(s.messages, pending) }));
      return deliver(pending);
    },
    [deliver, mySide]
  );

  const retry = useCallback(
    (message) => {
      const pending = { ...message, status: "sending" };
      setState((s) => ({ ...s, messages: merge(s.messages, pending) }));
      return deliver(pending);
    },
    [deliver]
  );

  /** A live message for this thread (ours from another tab, or theirs). */
  const applyIncoming = useCallback((message, conversation) => {
    setState((s) => ({ ...s, conversation: conversation ? { ...(s.conversation ?? {}), ...conversation, unread: s.conversation?.unread ?? 0 } : s.conversation, messages: merge(s.messages, message) }));
  }, []);

  /** The other side read up to `seq`. */
  const applyOtherRead = useCallback((seq) => {
    setState((s) => (s.conversation ? { ...s, conversation: { ...s.conversation, otherReadSeq: Math.max(s.conversation.otherReadSeq ?? 0, seq) } } : s));
  }, []);

  // Mark read whenever the page is visible and the newest message is theirs.
  useEffect(() => {
    if (!enabled) return undefined;
    const ack = () => {
      if (document.visibilityState !== "visible") return;
      const last = [...state.messages].reverse().find((m) => m.seq != null);
      if (!last || last.seq <= readUpTo.current) return;
      readUpTo.current = last.seq;
      void Promise.resolve(markRead(last.seq)).catch(() => {
        readUpTo.current = 0;
      });
    };
    ack();
    document.addEventListener("visibilitychange", ack);
    return () => document.removeEventListener("visibilitychange", ack);
  }, [state.messages, enabled, markRead]);

  return { ...state, loadingOlder, reload: load, loadOlder, send, retry, applyIncoming, applyOtherRead, setConversation: (c) => setState((s) => ({ ...s, conversation: c })) };
}
