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
  // Runtime callers can bypass TypeScript. Treat malformed payloads as an
  // untrusted event rather than allowing a bad field to break tool execution.
  const candidate = event && typeof event === 'object'
    ? event as NativeToolAuditEvent
    : null;
  const role = candidate?.role;
  const toolName = candidate?.toolName;
  const outcome = candidate?.outcome;
  const durationMs = candidate?.durationMs;
  const occurredAt = candidate?.occurredAt;

  const safeEvent: NativeToolAuditEvent = {
    role: typeof role === 'string' && role !== 'Unknown' && AGENT_ROLES.includes(role as (typeof AGENT_ROLES)[number])
      ? role as NativeToolAuditEvent['role']
      : 'Unknown',
    toolName: typeof toolName === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(toolName)
      ? toolName
      : 'unknown_tool',
    outcome: outcome === 'success' || outcome === 'denied' || outcome === 'error'
      ? outcome
      : 'error',
    durationMs: typeof durationMs === 'number' && Number.isFinite(durationMs)
      ? Math.max(0, Math.min(300_000, Math.floor(durationMs)))
      : 0,
    occurredAt: typeof occurredAt === 'string' && Number.isFinite(Date.parse(occurredAt))
      ? new Date(occurredAt).toISOString()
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
