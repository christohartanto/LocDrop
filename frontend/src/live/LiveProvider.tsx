// Owns the list of notes in range. New notes arrive instantly over the WebSocket (api.md "Live pop-ups");
// polling /notes/nearby catches anything the WebSocket misses, so nobody ever has to reload.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, API_URL, TOKEN_KEY } from "../api/client";
import { friendlyError } from "../api/errors";
import type { NoteSummary } from "../api/types";
import { useSession } from "../auth/session";
import { useGeolocation } from "../hooks/useGeolocation";
import { distanceM } from "../lib/geo";
import { readStorage } from "../lib/storage";

export type LiveMessage = { type: "note_nearby"; note: NoteSummary } | { type: "note_gone"; id: string };
export type LiveStatus = "off" | "connecting" | "live";

const MOVE_M = 20;
const MAX_BACKOFF_MS = 30_000;
const POLL_MS = 5_000;
const FRESH_MS = 60_000; // a polled note older than this was already there (I walked up to it): no banner

// VITE_WS_URL on AWS; locally the API's own address (or /api through Vite in phone mode).
export function liveUrl(): string | null {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit) return explicit;
  if (/^https?:\/\//.test(API_URL)) return API_URL.replace(/^http/, "ws");
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}${API_URL}`;
}

interface Live {
  status: LiveStatus;
  notes: NoteSummary[] | null; // null = not loaded yet
  error: string | null;
  refresh: () => Promise<void>;
  subscribe: (fn: (m: LiveMessage) => void) => () => void;
}

const LiveContext = createContext<Live>({
  status: "off",
  notes: null,
  error: null,
  refresh: async () => {},
  subscribe: () => () => {},
});

export function LiveProvider({ children }: { children: ReactNode }) {
  const { username } = useSession();
  const geo = useGeolocation();
  const [status, setStatus] = useState<LiveStatus>("off");
  const [attempt, setAttempt] = useState(0);
  const [notes, setNotes] = useState<NoteSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null); // ids already shown; null until the first load
  const lastLoad = useRef<{ lat: number; lng: number } | null>(null);
  const requests = useRef({ sent: 0, applied: 0 });
  const pushes = useRef(0);
  const listeners = useRef(new Set<(m: LiveMessage) => void>());
  const socket = useRef<WebSocket | null>(null);
  const lastSent = useRef<{ lat: number; lng: number } | null>(null);
  const here = useRef<{ lat: number; lng: number } | null>(null);
  const failures = useRef(0);

  here.current = geo.status === "ok" && geo.lat !== null && geo.lng !== null ? { lat: geo.lat, lng: geo.lng } : null;
  const haveLocation = here.current !== null;
  const url = liveUrl();

  const emit = useCallback((m: LiveMessage) => {
    for (const fn of listeners.current) fn(m);
  }, []);

  const refresh = useCallback(async () => {
    const pos = here.current;
    if (!pos) return;
    const request = ++requests.current.sent;
    const pushesBefore = pushes.current;
    try {
      const found = (await api.getNearby(pos.lat, pos.lng)).notes;
      // Skip answers that are out of date: a newer one was applied, or a push arrived in the meantime.
      if (request < requests.current.applied) return;
      if (seen.current && pushes.current !== pushesBefore) return;
      requests.current.applied = request;
      lastLoad.current = pos;
      setNotes(found);
      setError(null);

      const known = seen.current;
      seen.current = new Set([...(known ?? []), ...found.map((n) => n.id)]);
      if (!known) return;
      let fresh = found.filter(
        (n) => !known.has(n.id) && n.authorName !== username && Date.now() - Date.parse(n.createdAt) < FRESH_MS,
      );
      if (fresh.some((n) => n.authorName === null)) {
        const mine = new Set((await api.getMyNotes()).notes.map((n) => n.id)); // my own anonymous notes
        fresh = fresh.filter((n) => !mine.has(n.id));
      }
      for (const note of fresh) emit({ type: "note_nearby", note });
    } catch (err) {
      setError(friendlyError(err));
    }
  }, [username, emit]);

  const sendLocation = useCallback((force: boolean) => {
    const ws = socket.current;
    const pos = here.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !pos) return;
    const prev = lastSent.current;
    if (!force && prev && distanceM(prev.lat, prev.lng, pos.lat, pos.lng) < MOVE_M) return;
    ws.send(JSON.stringify({ action: "location", lat: pos.lat, lng: pos.lng }));
    lastSent.current = pos;
  }, []);

  useEffect(() => {
    const token = readStorage(TOKEN_KEY);
    if (!username || !token || !url || !haveLocation) {
      setStatus("off");
      return;
    }
    let closedOnPurpose = false;
    let retryTimer: number | undefined;
    setStatus("connecting");
    const ws = new WebSocket(`${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`);
    socket.current = ws;

    ws.onopen = () => {
      failures.current = 0;
      lastSent.current = null;
      setStatus("live");
      sendLocation(true);
      void refresh(); // catch up on anything missed while disconnected
    };
    ws.onmessage = (e) => {
      let msg: LiveMessage;
      try {
        msg = JSON.parse(String(e.data)) as LiveMessage;
      } catch {
        return;
      }
      if (msg?.type !== "note_nearby" && msg?.type !== "note_gone") return;
      pushes.current++;
      if (msg.type === "note_gone") {
        const { id } = msg;
        setNotes((prev) => prev && prev.filter((n) => n.id !== id));
      } else {
        const { note } = msg;
        if (seen.current?.has(note.id)) return; // polling got there first
        seen.current?.add(note.id);
        setNotes((prev) => prev && [...prev.filter((n) => n.id !== note.id), note].sort((a, b) => a.distanceM - b.distanceM));
      }
      emit(msg);
    };
    ws.onclose = () => {
      if (socket.current === ws) socket.current = null;
      if (closedOnPurpose) return;
      setStatus("connecting");
      const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** failures.current) * (0.75 + Math.random() * 0.5);
      failures.current++;
      retryTimer = window.setTimeout(() => setAttempt((a) => a + 1), delay);
    };

    return () => {
      closedOnPurpose = true;
      window.clearTimeout(retryTimer);
      ws.close();
      if (socket.current === ws) socket.current = null;
    };
  }, [username, url, haveLocation, attempt, sendLocation, refresh, emit]);

  useEffect(() => {
    sendLocation(false);
    const pos = here.current;
    const prev = lastLoad.current;
    if (pos && prev && distanceM(prev.lat, prev.lng, pos.lat, pos.lng) > MOVE_M) void refresh();
  }, [geo.lat, geo.lng, sendLocation, refresh]);

  // Depends on having a location, not on its value: GPS updates every second and would keep resetting the timer.
  useEffect(() => {
    if (!haveLocation) return;
    void refresh();
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [haveLocation, refresh]);

  // Phones suspend background tabs: reconnect as soon as the app is visible again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void refresh();
      const ws = socket.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        failures.current = 0;
        setAttempt((a) => a + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const subscribe = useCallback((fn: (m: LiveMessage) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const value = useMemo(
    () => ({ status, notes, error, refresh, subscribe }),
    [status, notes, error, refresh, subscribe],
  );
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export const useLive = () => useContext(LiveContext);

export function useLiveMessages(fn: (m: LiveMessage) => void): void {
  const { subscribe } = useLive();
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => subscribe((m) => latest.current(m)), [subscribe]);
}
