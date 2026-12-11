import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { ApiRequestError, triggerNodeRouteTest } from "@/services/api";
import type { NodeRouteInfo } from "@/types/komari";

export interface RouteRetestFeedback {
  tone: "error" | "info";
  text: string;
}

interface NodeRetestState {
  submitting: boolean;
  justCompleted: boolean;
  feedback: RouteRetestFeedback | null;
}

const DEFAULT_RETEST_STATE: NodeRetestState = {
  submitting: false,
  justCompleted: false,
  feedback: null,
};

type Listener = () => void;

const stateByUuid = new Map<string, NodeRetestState>();
const listenersByUuid = new Map<string, Set<Listener>>();
const doneTimers = new Map<string, ReturnType<typeof setTimeout>>();
const feedbackTimers = new Map<string, ReturnType<typeof setTimeout>>();

function emit(uuid: string) {
  const set = listenersByUuid.get(uuid);
  if (!set) return;
  for (const listener of set) listener();
}

function patchNodeRetestState(uuid: string, patch: Partial<NodeRetestState>) {
  const prev = stateByUuid.get(uuid) ?? DEFAULT_RETEST_STATE;
  const next: NodeRetestState = { ...prev, ...patch };
  if (
    prev.submitting === next.submitting &&
    prev.justCompleted === next.justCompleted &&
    prev.feedback?.tone === next.feedback?.tone &&
    prev.feedback?.text === next.feedback?.text
  ) {
    return;
  }
  stateByUuid.set(uuid, next);
  emit(uuid);
}

function markJustCompleted(uuid: string) {
  const oldTimer = doneTimers.get(uuid);
  if (oldTimer) clearTimeout(oldTimer);
  patchNodeRetestState(uuid, { submitting: false, justCompleted: true });
  const timer = setTimeout(() => {
    doneTimers.delete(uuid);
    patchNodeRetestState(uuid, { justCompleted: false });
  }, 5000);
  doneTimers.set(uuid, timer);
}

function setTransientFeedback(uuid: string, feedback: RouteRetestFeedback) {
  const oldTimer = feedbackTimers.get(uuid);
  if (oldTimer) clearTimeout(oldTimer);
  patchNodeRetestState(uuid, { feedback });
  const timer = setTimeout(() => {
    feedbackTimers.delete(uuid);
    patchNodeRetestState(uuid, { feedback: null });
  }, 4500);
  feedbackTimers.set(uuid, timer);
}

function subscribe(uuid: string, listener: Listener) {
  let set = listenersByUuid.get(uuid);
  if (!set) {
    set = new Set();
    listenersByUuid.set(uuid, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersByUuid.delete(uuid);
    }
  };
}

function getSnapshot(uuid: string): NodeRetestState {
  return stateByUuid.get(uuid) ?? DEFAULT_RETEST_STATE;
}

export function useRouteRetest(uuid: string, route: NodeRouteInfo | null | undefined) {
  const { data: me } = useAuth();
  const isLoggedIn = me?.logged_in === true;

  const sub = useCallback(
    (listener: Listener) => (uuid ? subscribe(uuid, listener) : () => undefined),
    [uuid],
  );
  const snap = useCallback(
    () => (uuid ? getSnapshot(uuid) : DEFAULT_RETEST_STATE),
    [uuid],
  );
  const state = useSyncExternalStore(sub, snap, snap);

  const prevPendingRef = useRef<boolean>(Boolean(route?.pending));
  const prevTestedAtRef = useRef<number>(route?.tested_at ?? 0);

  useEffect(() => {
    const currentPending = Boolean(route?.pending);
    const currentTestedAt = route?.tested_at ?? 0;

    if (
      prevPendingRef.current &&
      !currentPending &&
      (currentTestedAt >= prevTestedAtRef.current)
    ) {
      markJustCompleted(uuid);
    }
    prevPendingRef.current = currentPending;
    prevTestedAtRef.current = currentTestedAt;
  }, [route?.pending, route?.tested_at, uuid]);

  const isPending = state.submitting || Boolean(route?.pending);
  const canRetest = Boolean(route?.can_retest);

  const triggerRetest = useCallback(async () => {
    if (!uuid || !canRetest || isPending) return;
    patchNodeRetestState(uuid, {
      submitting: true,
      justCompleted: false,
      feedback: null,
    });
    try {
      await triggerNodeRouteTest(uuid, isLoggedIn);
      patchNodeRetestState(uuid, { submitting: false });
    } catch (error) {
      patchNodeRetestState(uuid, { submitting: false });
      const text =
        error instanceof ApiRequestError
          ? error.message
          : error instanceof Error && error.message
            ? error.message
            : "回程重测请求失败";
      setTransientFeedback(uuid, { tone: "error", text });
    }
  }, [canRetest, isLoggedIn, isPending, uuid]);

  return {
    canRetest,
    isPending,
    justCompleted: !isPending && state.justCompleted,
    feedback: state.feedback,
    triggerRetest,
  };
}
