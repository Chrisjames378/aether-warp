import { createHash } from 'node:crypto';

export type EvidenceSourceKind = 'model_output' | 'external_source' | 'calculation' | 'human_review';
export type EvidenceStatus = 'unverified' | 'corroborated' | 'disputed' | 'rejected';

export interface EvidenceRecordInput {
  agent: string;
  sourceKind: EvidenceSourceKind;
  source: string;
  claim: string;
  confidence?: number | null;
  status?: EvidenceStatus;
  recordedAt?: string;
}

export interface EvidenceRecord extends EvidenceRecordInput {
  id: string;
  confidence: number | null;
  status: EvidenceStatus;
  recordedAt: string;
  previousHash: string;
  hash: string;
}

const MAX_RECORDS = 500;
const records: EvidenceRecord[] = [];
let anchorHash = 'GENESIS';

function hashRecord(record: Omit<EvidenceRecord, 'hash'>): string {
  return createHash('sha256').update(JSON.stringify(record)).digest('hex');
}

export function appendEvidenceRecord(input: EvidenceRecordInput): EvidenceRecord {
  const confidence = input.confidence == null
    ? null
    : Number.isFinite(input.confidence)
      ? Math.max(0, Math.min(1, input.confidence))
      : null;
  const previousHash = records.at(-1)?.hash ?? anchorHash;
  const base = {
    id: `evidence-${Date.now()}-${records.length}`,
    agent: input.agent.slice(0, 80),
    sourceKind: input.sourceKind,
    source: input.source.slice(0, 500),
    claim: input.claim.slice(0, 12_000),
    confidence,
    status: input.status ?? 'unverified',
    recordedAt: input.recordedAt ?? new Date().toISOString(),
    previousHash,
  };
  const record: EvidenceRecord = { ...base, hash: hashRecord(base) };
  records.push(record);
  if (records.length > MAX_RECORDS) {
    const removed = records.shift();
    if (removed) anchorHash = removed.hash;
  }
  return { ...record };
}

export function getEvidenceSnapshot() {
  return {
    generatedAt: new Date().toISOString(),
    count: records.length,
    anchorHash,
    chainValid: verifyEvidenceChain(),
    records: records.map((record) => ({ ...record })).reverse(),
  };
}

export function verifyEvidenceChain(): boolean {
  let previousHash = anchorHash;
  for (const record of records) {
    if (record.previousHash !== previousHash) return false;
    const { hash, ...base } = record;
    if (hashRecord(base) !== hash) return false;
    previousHash = hash;
  }
  return true;
}

export function resetEvidenceLedger(): void {
  records.length = 0;
  anchorHash = 'GENESIS';
}
