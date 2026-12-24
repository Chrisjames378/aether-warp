import { AGENT_ROLES } from '../src/shared/warpTypes';
import type { NativeToolAuditEvent } from './nativeAgentTools';

const MAX_EVENTS = 500;
const events: NativeToolAuditEvent[] = [];

export interface NativeToolAuditSnapshot {
  capacity: number;
  retained: number;
  dropped: number;
  events: NativeToolAuditEvent[];
}

let dropped = 0;

/**
 * Retain a bounded, process-local audit trail. Events deliberately contain
 * metadata only; prompts, tool arguments and tool results are never accepted.
 */
export function recordNativeToolAudit(event: NativeToolAuditEvent): void {
  const safeEvent: NativeToolAuditEvent = {
    role: event.role !== 'Unknown' && AGENT_ROLES.includes(event.role) ? event.role : 'Unknown',
    toolName: /^[a-z][a-z0-9_]{0,63}$/.test(event.toolName) ? event.toolName : 'unknown_tool',
    outcome: event.outcome === 'success' || event.outcome === 'denied' || event.outcome === 'error'
      ? event.outcome
      : 'error',
    durationMs: Number.isFinite(event.durationMs)
      ? Math.max(0, Math.min(300_000, Math.floor(event.durationMs)))
      : 0,
    occurredAt: Number.isFinite(Date.parse(event.occurredAt))
      ? new Date(event.occurredAt).toISOString()
      : new Date().toISOString(),
  };

  if (events.length === MAX_EVENTS) {
    events.shift();
    dropped += 1;
  }
  events.push(safeEvent);
}

export function getNativeToolAuditSnapshot(limit = 100): NativeToolAuditSnapshot {
  const boundedLimit = Number.isFinite(limit)
    ? Math.max(0, Math.min(MAX_EVENTS, Math.floor(limit)))
    : 100;
  return {
    capacity: MAX_EVENTS,
    retained: events.length,
    dropped,
    events: events.slice(-boundedLimit).map((event) => ({ ...event })),
  };
}

/** Test/process lifecycle helper; never exposed as an application route. */
export function resetNativeToolAuditForTests(): void {
  events.length = 0;
  dropped = 0;
}
