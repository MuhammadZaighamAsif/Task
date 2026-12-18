"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { atRetentionLimit, chatRetention } from "@/lib/chats/limits";
import { readMessages } from "@/lib/chats/messages";
import { normalizeTitle } from "@/lib/chats/title";
import type { ChatThreadSummary } from "@/lib/chats/types";
import type { Plan } from "@/lib/plans";
import { createThread, fetchThread, fetchThreads, HistoryError, removeThread, saveThread } from "./history-api";
import { SAVE_DELAY_MS, canAutosave, readActiveThread, signature, toSavePayload, writeActiveThread } from "./history-lib";
import type { CopilotMessage } from "./storage";

export type HistoryStatus = "loading" | "ready" | "unavailable";

/** The conversation on screen: its saved id (once it has one) and what was last saved. */
type Conversation = { id: string | null; savedSignature: string | null };

/**
 * Saved conversations for one context (a spreadsheet, or the general assistant).
 *
 * History is optional: when any request fails (migration not applied, offline,
 * server error) the status becomes "unavailable", saving pauses quietly, and the
 * assistant keeps working from session storage exactly as before.
 */
export function useChatThreads({
  userId,
  plan,
  datasetId,
  messages,
  sending,
  onReplace,
}: {
  userId: string;
  plan: Plan;
  datasetId: string | null;
  messages: CopilotMessage[];
  sending: boolean;
  /** Put another conversation on screen (an empty list starts a new chat). */
  onReplace: (messages: CopilotMessage[]) => void;
}) {
  const contextKey = datasetId ?? "general";
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [status, setStatus] = useState<HistoryStatus>("loading");
  const [notice, setNotice] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(() => readActiveThread(userId, contextKey) || null);

  const conversationRef = useRef<Conversation>({ id: activeId, savedSignature: null });
  // Saves run one at a time, so a create is finished before the next update needs its id.
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const timerRef = useRef<number | null>(null);

  // Latest values for callbacks that outlive a render (timers, unmount, async results).
  const messagesRef = useRef(messages);
  const sendingRef = useRef(sending);
  const statusRef = useRef(status);
  const onReplaceRef = useRef(onReplace);
  useEffect(() => {
    messagesRef.current = messages;
    sendingRef.current = sending;
    statusRef.current = status;
    onReplaceRef.current = onReplace;
  });

  const refresh = useCallback(async (): Promise<ChatThreadSummary[] | null> => {
    try {
      const list = await fetchThreads(datasetId);
      setThreads(list);
      setStatus("ready");
      return list;
    } catch {
      setStatus("unavailable");
      return null;
    }
  }, [datasetId]);

  const select = useCallback(
    (id: string | null) => {
      setActiveId(id);
      writeActiveThread(userId, contextKey, id);
    },
    [userId, contextKey],
  );

  /* -------------------------------- saving -------------------------------- */

  const run = useCallback(
    async (conversation: Conversation, snapshot: CopilotMessage[], sig: string) => {
      if (statusRef.current === "unavailable" || conversation.savedSignature === sig) return;
      const payload = toSavePayload(snapshot);
      if (!payload) {
        conversation.savedSignature = sig; // too large to keep: don't retry the same content
        return;
      }
      try {
        if (conversation.id) {
          try {
            await saveThread(conversation.id, { messages: payload });
          } catch (error) {
            // Deleted elsewhere (or pruned): keep the conversation by saving it as a new one.
            if (error instanceof HistoryError && error.status === 404) conversation.id = null;
            else throw error;
          }
        }
        if (!conversation.id) {
          const created = await createThread(datasetId, payload);
          conversation.id = created.id;
          if (conversationRef.current === conversation) select(created.id);
        }
        conversation.savedSignature = sig;
        void refresh();
      } catch (error) {
        if (error instanceof HistoryError && error.status === 413) conversation.savedSignature = sig;
        else setStatus("unavailable");
      }
    },
    [datasetId, refresh, select],
  );

  /** Save the conversation as it is right now (queued behind any save in progress). */
  const persist = useCallback(() => {
    const conversation = conversationRef.current;
    const snapshot = messagesRef.current;
    const sig = signature(snapshot);
    if (sig === conversation.savedSignature) return;
    queueRef.current = queueRef.current.then(() => run(conversation, snapshot, sig)).catch(() => undefined);
  }, [run]);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (statusRef.current !== "unavailable" && canAutosave(messagesRef.current, sendingRef.current)) persist();
  }, [persist]);

  // Autosave after a finished assistant turn, never while a request is in flight.
  useEffect(() => {
    if (status === "unavailable" || !canAutosave(messages, sending)) return;
    if (signature(messages) === conversationRef.current.savedSignature) return;
    const timer = window.setTimeout(() => {
      timerRef.current = null;
      persist();
    }, SAVE_DELAY_MS);
    timerRef.current = timer;
    return () => window.clearTimeout(timer);
  }, [messages, sending, status, persist]);

  // Don't lose the last turn when the panel is replaced (another spreadsheet) or the tab is hidden.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  /* ------------------------------ conversations ----------------------------- */

  const begin = useCallback(
    (id: string | null, saved: string | null) => {
      conversationRef.current = { id, savedSignature: saved };
      select(id);
    },
    [select],
  );

  /** Start an empty conversation; the one on screen is saved first. */
  const startNew = useCallback(() => {
    flush();
    begin(null, null);
  }, [flush, begin]);

  const open = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const thread = await fetchThread(id);
        // Reading goes through the assistant's own parser, which retires any preview still waiting for confirmation.
        const loaded = readMessages(thread.messages);
        if (loaded.length === 0) throw new HistoryError(404);
        flush();
        begin(id, signature(loaded));
        onReplaceRef.current(loaded);
        setNotice(null);
        return true;
      } catch (error) {
        if (error instanceof HistoryError && error.status === 404) void refresh();
        setNotice("We couldn't open that conversation.");
        return false;
      }
    },
    [flush, begin, refresh],
  );

  // A fresh tab resumes the most recent conversation, unless the user already started something.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const list = await refresh();
      if (cancelled || !list || list.length === 0) return;
      const untouched =
        readActiveThread(userId, contextKey) === null &&
        messagesRef.current.length === 0 &&
        !sendingRef.current &&
        conversationRef.current.id === null;
      if (untouched) await open(list[0].id);
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per panel: the panel is re-created when the spreadsheet changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rename = useCallback(
    async (id: string, input: string) => {
      const title = normalizeTitle(input);
      if (!title) return;
      setThreads((list) => list.map((t) => (t.id === id ? { ...t, title } : t)));
      try {
        const saved = await saveThread(id, { title });
        setThreads((list) => list.map((t) => (t.id === id ? { ...t, title: saved.title } : t)));
      } catch {
        setNotice("We couldn't rename that conversation.");
        void refresh();
      }
    },
    [refresh],
  );

  const remove = useCallback(
    async (id: string) => {
      setThreads((list) => list.filter((t) => t.id !== id));
      try {
        await removeThread(id);
      } catch (error) {
        if (!(error instanceof HistoryError && error.status === 404)) {
          setNotice("We couldn't delete that conversation.");
          void refresh();
          return;
        }
      }
      // Deleting the open conversation leaves an empty new chat instead of quietly re-saving it.
      if (conversationRef.current.id === id) {
        begin(null, null);
        onReplaceRef.current([]);
      }
    },
    [begin, refresh],
  );

  return {
    threads,
    status,
    activeId,
    notice,
    dismissNotice: () => setNotice(null),
    refresh,
    open,
    rename,
    remove,
    startNew,
    retention: chatRetention(plan),
    /** Free plans that have filled their quota: worth a gentle mention of Pro. */
    showProHint: plan === "free" && status === "ready" && atRetentionLimit(threads.length, plan),
  };
}
