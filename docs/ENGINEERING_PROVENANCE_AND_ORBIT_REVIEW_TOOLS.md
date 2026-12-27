# Evidence provenance, CAD revision traceability and orbit review tools

This increment adds four bounded engineering utilities to the integration branch.

## 1. Science evidence provenance

`src/shared/scienceEvidenceProvenance.ts` canonicalizes safe HTTPS source URLs and DOI identifiers, evaluates publication-date freshness against an explicit assessment date/window, and validates dated evidence-status transition events with a reviewer and rationale.

The helper does not fetch a source, validate publisher identity, inspect paper contents, compute the content digest, or establish scientific truth. A supplied SHA-256 value is metadata until an upstream trusted ingestion process calculates it from captured bytes. Retracted and superseded records remain visible and cannot be silently reactivated by a status event.

## 2. CAD revision traceability

`src/shared/cadRevisionTraceability.ts` validates a versioned CAD manifest and matches imported filename, byte count and SHA-256 to the manifest. It records explicit units (including unknown), CAD application/version, author/system, UTC export time and optional parent revision digest.

This is byte-level provenance only. It does not parse geometry, verify units from the file, inspect dimensions, or certify manufacturing or flight suitability. The SHA-256 must be calculated by a trusted import pipeline over the actual file bytes.

## 3. Orbital scenario envelope

`src/shared/orbitScenarioEnvelope.ts` runs lower, nominal and upper deterministic scenarios using a bounded coupled scalar change to initial position, initial velocity, primary gravitational parameter and third-body position. Variation is limited to 0–5%.

This is a sensitivity screen, not a statistical distribution, covariance, Monte Carlo analysis or validated mission uncertainty bound. J2, duration and integration step remain fixed. The coupled scalar is not a substitute for independent parameter tolerances or ephemeris covariance.

## 4. Bounded trajectory export

`src/shared/orbitTrajectoryExport.ts` exports propagated states as JSON or CSV. It preserves force-model, run status, duration, integration count, assumptions and a visible analysis-only boundary. Large runs are deterministically sampled to a configurable maximum of 10,000 rows (default 5,000), retaining the first and final state.

Exports do not add ephemerides, forces or missing physical models. A sampled export is not a complete raw integration history; the sampling metadata makes that explicit.

## Validation

`tests/engineeringProvenanceAndOrbitTools.test.ts` covers canonicalization, retraction transitions, CAD byte/digest matching, scenario bounds and JSON/CSV export caps. CI on the exact branch head remains the required validation gate.

No live Supabase schema change, credential update, paid service activation, production deployment or merge is included. Cryosleep remains `not-demonstrated`.


## Specialist-agent access

All registered specialist roles receive two additional bounded, read-only native tools:

- `orbit_scenario_reference` returns a fixed Earth-like illustrative sensitivity run and its assumptions/limitations. It accepts no model-supplied parameters, preventing an agent from silently changing the reference scenario.
- `engineering_provenance_reference` returns the evidence and CAD provenance policy. It cannot authenticate sources, change source status, approve safety, or mutate CAD files.

The existing science curriculum remains the first learning reference for science tasks. Agents must still use current primary research/authoritative sources when available and disclose when live research is unavailable. Tool access is not a provider-availability guarantee or a claim of agent mastery.
