# Spacecraft Engineering Workbench UI and Evidence Export

The Spacecraft Design Studio now embeds five interactive calculators:
- Component mass properties and weighted centre of mass.
- Ideal rocket-equation delta-v.
- Duty-cycle electrical power budget with reserve and margin.
- First-order radiative radiator sizing.
- RF free-space link budget.

The UI exposes editable component and load rows, input validation feedback, and live result summaries. Its initial numbers are explicitly illustrative and are not automatically copied from an Aegis-Yard vessel record.

## Trade-study JSON snapshot

The Export engineering trade-study JSON action uses `createEngineeringTradeStudyReport` to produce schema version 1 containing:
- UTC generation timestamp.
- Every input used by the five calculations.
- All five deterministic calculation outputs.
- Evidence class `hypothesis`.
- Provenance declaring that inputs are user-entered trade-study scenario data and that defaults are not measurements.
- Model-specific assumptions and omitted physics.

The report is a reproducibility snapshot, not a signed or authenticated engineering record. SHA-256 model provenance is not added here because the workbench inputs are not yet bound to a specific imported CAD model. No CAD model, selected vessel, or external project database is silently mutated by these calculators.

## Validation boundary

Repository CI typechecks the UI, runs the unit suite, and builds the production bundle. Unit tests cover calculator mathematics and report snapshot/provenance behavior. Automated browser interaction testing of the new workbench is still outstanding. Results remain preliminary concept trade studies and require traceable input evidence and independent review before engineering decisions.
