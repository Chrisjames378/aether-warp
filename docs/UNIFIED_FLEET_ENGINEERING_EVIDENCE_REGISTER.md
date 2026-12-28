# Unified fleet engineering evidence-gap register

## Purpose

`src/shared/fleetEngineeringReadiness.ts` turns the six Aegis-Yard vessel catalogue entries into a common evidence-gap register used by the Engineering Assurance workbench and specialist agents.

The register is deliberately not a readiness percentage or pass/fail certification. It reports whether each field exists in the shared vessel record and whether it remains a hypothesis.

## Fourteen domains

1. Identity and configuration control
2. Geometry and coordinate/unit provenance
3. Mass properties and component-level ledger
4. Crew capacity and occupancy/egress basis
5. Propulsion performance and feed-system evidence
6. Electrical generation, storage, loads and degraded modes
7. Thermal loads, rejection and transients
8. Communications link budgets and pointing
9. Structural loads, materials and margins
10. CAD revision, export metadata and SHA-256 binding
11. Life-support closure, reliability and emergency provisions
12. Radiation environment, shielding and dose uncertainty
13. Mission profile, trajectory, abort and disposal
14. Verification requirements, tests and independent review

The present six Aegis records contain only identity, geometry, mass and crew fields. Those values are classified as `hypothesis`; source labels such as "Flight Spec" and "Active CAD" are retained as source metadata and are not verification.

## Current register interpretation

Each of the six catalogue records has four populated domains and ten missing domains. Across the fleet, this is 24 declared-hypothesis domain entries and 60 missing domain entries. The count is a data-coverage inventory only; it is not a measure of design maturity, mission readiness or safety.

Every missing domain lists the evidence expected before that subsystem can be reviewed. No numerical subsystem values, material properties, test outcomes, mission trajectories or CAD hashes are inferred.

## Agent and UI integration

- The Engineering Assurance workbench has a Fleet evidence gaps tab.
- All 23 specialist roles receive the same no-argument, read-only `fleet_engineering_readiness` tool.
- The tool cannot change vessel records, evidence classifications, mission state, approvals or deployment state.
- Tests verify all six vessels, all 14 domains, expected missing-field counts, invalid-record handling and identical agent-visible register output.

## Release boundary

This is a migration and evidence-planning aid. It does not establish that any Aegis vessel exists as a built spacecraft, that the listed dimensions/masses are verified, or that any subsystem is safe, manufacturable, operable or flight-ready. Actual CAD assemblies, controlled requirements, analysis inputs, test records and independent reviews remain outstanding.
