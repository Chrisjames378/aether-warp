/**
 * Evidence provenance helpers. Metadata checks are not source authentication.
 * Hashes are supplied by the ingest layer; this module never invents a digest.
 */
import type { EvidenceSourceRecord, EvidenceStatus } from './scienceEvidenceLedger';

export interface EvidenceProvenanceAssessment {
  canonicalUrl: string | null;
  canonicalDoi: string | null;
  sourceAgeDays: number | null;
  freshness: 'current' | 'review-recommended' | 'unknown-date';
  status: EvidenceStatus;
  warnings: string[];
}

export interface EvidenceStatusEvent {
  sourceId: string;
  from: EvidenceStatus;
  to: EvidenceStatus;
  changedAt: string;
  reason: string;
  reviewerId: string;
}

const SHA256 = /^[a-f0-9]{64}$/i;

export function canonicalizeEvidenceUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    url.hash = '';
    url.hostname = url.hostname.toLowerCase();
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.toString();
  } catch { return null; }
}

export function canonicalizeDoi(doi?: string): string | null {
  if (!doi) return null;
  const cleaned = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return /^10\.\d{4,9}\/.+$/i.test(cleaned) ? cleaned.toLowerCase() : null;
}

export function assessEvidenceProvenance(
  source: EvidenceSourceRecord,
  asOf: string,
  freshnessWindowDays = 1095,
): EvidenceProvenanceAssessment {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(asOf))) throw new Error('asOf must be a valid YYYY-MM-DD date.');
  if (!Number.isSafeInteger(freshnessWindowDays) || freshnessWindowDays < 1 || freshnessWindowDays > 36500) throw new Error('Freshness window must be an integer from 1 to 36,500 days.');
  const canonicalUrl = canonicalizeEvidenceUrl(source.url);
  const canonicalDoi = canonicalizeDoi(source.doi);
  const warnings: string[] = [];
  if (!canonicalUrl) warnings.push('Source URL is not a safe absolute HTTPS URL.');
  if (source.doi && !canonicalDoi) warnings.push('DOI metadata is malformed.');
  if (source.contentSha256 && !SHA256.test(source.contentSha256)) warnings.push('Content digest is not a valid SHA-256 value.');
  const published = source.publishedAt ? Date.parse(source.publishedAt) : NaN;
  const age = Number.isFinite(published) ? Math.floor((Date.parse(asOf) - published) / 86400000) : null;
  if (age !== null && age < 0) warnings.push('Publication date is in the future relative to the assessment date.');
  if (age !== null && age > freshnessWindowDays) warnings.push('Source is older than the configured freshness window; check for updates or supersession.');
  if (source.status === 'retracted') warnings.push('Retracted source must not be treated as supporting evidence.');
  if (source.status === 'superseded') warnings.push('Superseded source requires a link to its replacement or a documented reason to retain it.');
  if (source.status === 'needs-review') warnings.push('Source requires a freshness and integrity review.');
  return {
    canonicalUrl, canonicalDoi,
    sourceAgeDays: age,
    freshness: age === null ? 'unknown-date' : age > freshnessWindowDays || age < 0 ? 'review-recommended' : 'current',
    status: source.status, warnings,
  };
}

export function validateEvidenceStatusEvent(event: EvidenceStatusEvent): string[] {
  const errors: string[] = [];
  if (!event.sourceId.trim()) errors.push('Status event sourceId is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(event.changedAt) || Number.isNaN(Date.parse(event.changedAt))) errors.push('Status event date must be a valid YYYY-MM-DD date.');
  if (!event.reason.trim()) errors.push('A reason is required for evidence status changes.');
  if (!event.reviewerId.trim()) errors.push('A reviewer identifier is required for evidence status changes.');
  if (event.from === event.to) errors.push('Status event must record an actual status transition.');
  if (event.to === 'active' && (event.from === 'retracted' || event.from === 'superseded')) errors.push('Reactivation from retracted or superseded requires a new source record and review.');
  return errors;
}
