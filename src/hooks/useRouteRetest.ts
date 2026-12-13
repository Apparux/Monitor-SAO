import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/hooks/useAuth";
import { triggerNodeRouteTest } from "@/services/api";
import { getSnapshotAdmin, onNodeEviction } from "@/services/wsStore";
import type { NodeRouteInfo } from "@/types/komari";

export interface RouteRetestFeedback {
  tone: "error" | "info";
  text: string;
}

interface NodeRetestState {
  submitting?: boolean;
  request?: { id?: string; baseline: number; observed: boolean };
  expiredId?: string | null;
  justCompleted?: boolean;
  feedback?: RouteRetestFeedback;
}

const idle: NodeRetestState = {};
const stateByUuid = new Map<string, NodeRetestState>();
const listenersByUuid = new Map<string, Set<() => void>>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function update(uuid: string, next: NodeRetestState, duration?: number) {
  if (!next.request) {
    clearTimeout(timers.get(uuid));
    timers.delete(uuid);
  }
  if (next === idle) stateByUuid.delete(uuid);
  if (next !== idle) stateByUuid.set(uuid, next);
  if (duration) {
    timers.set(uuid, setTimeout(() => {
      update(uuid, next.expiredId === undefined ? idle : { expiredId: next.expiredId });
    }, duration));
  }
  for (const notify of listenersByUuid.get(uuid) ?? []) notify();
}

function failed(uuid: string, text: string) {
  update(uuid, { feedback: { tone: "error", text } }, 4500);
}

onNodeEviction((removed) => {
  for (const uuid of removed) update(uuid, idle);
});

function subscribe(uuid: string, listener: () => void) {
  const listeners = listenersByUuid.get(uuid) ?? new Set<() => void>();
  listeners.add(listener);
  listenersByUuid.set(uuid, listeners);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) listenersByUuid.delete(uuid);
  };
}

export function useRouteRetest(uuid: string, route: NodeRouteInfo | null | undefined) {
  const { data: me } = useAuth();
  const sub = useCallback((notify: () => void) => subscribe(uuid, notify), [uuid]);
  const snap = useCallback(() => stateByUuid.get(uuid) ?? idle, [uuid]);
  const state = useSyncExternalStore(sub, snap, snap);

  useEffect(() => {
    if (!route || state !== snap()) return;
    if (state.expiredId !== undefined) {
      if (route.pending && state.expiredId === (route.pending_request_id ?? null)) return;
      if (!state.feedback || route.pending) update(uuid, idle);
      return;
    }
    const request = state.request;
    if (!request) return;
    const complete = request.id
      ? route.completed_request_id === request.id
      : !route.pending && route.tested_at > request.baseline;
    if (complete) {
      update(uuid, { justCompleted: true }, 5000);
      return;
    }
    if (route.pending && (!request.id || route.pending_request_id === request.id)) {
      if (!request.observed) update(uuid, { request: { ...request, observed: true } });
      return;
    }
    if (request.observed && !route.pending) failed(uuid, "检测中断或超时，未收到新结果");
  }, [uuid, route, state, snap]);

  const isPending = Boolean(state.submitting || state.request ||
    (route?.pending && state.expiredId !== (route.pending_request_id ?? null)));
  const canRetest = Boolean(route?.can_retest);
  const triggerRetest = useCallback(async () => {
    if (!uuid || !route?.can_retest || route.pending || snap().submitting || snap().request) return;
    const submitting = { submitting: true };
    update(uuid, submitting);
    try {
      const id = await triggerNodeRouteTest(uuid, getSnapshotAdmin() ?? me?.logged_in === true);
      if (snap() !== submitting) return;
      update(uuid, { request: { id, baseline: route.tested_at, observed: false } });
      timers.set(uuid, setTimeout(() => update(uuid, {
        expiredId: id ?? null,
        feedback: { tone: "error", text: "检测超时，未收到新结果" },
      }, 4500), 62_000));
    } catch (error) {
      if (snap() === submitting) failed(uuid, error instanceof Error ? error.message : "回程重测请求失败");
    }
  }, [uuid, route, snap, me?.logged_in]);

  return {
    canRetest,
    isPending,
    justCompleted: !isPending && Boolean(state.justCompleted),
    feedback: state.feedback,
    triggerRetest,
  };
}
