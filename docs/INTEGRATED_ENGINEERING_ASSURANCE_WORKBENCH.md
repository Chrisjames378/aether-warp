# Integrated Engineering Assurance Workbench

The main application now exposes an **Engineering Assurance** workspace with five linked workstreams. The UI is a transparent first-pass tool for scenario analysis and evidence readiness; it is not a substitute for CAD, mission analysis, qualified engineering review or clinical evidence.

## 1. Higher-fidelity orbital analysis foundation

`src/shared/perturbedOrbit.ts` adds:

- Primary-body J2 oblateness acceleration with a separately specified equatorial reference radius and inertial-axis convention.
- Differential third-body gravity (direct plus indirect acceleration).
- Fixed-step RK4 propagation with bounded duration, step size and 50,000-step workload.
- Impact screening against the supplied primary-body radius.
- Force-model declaration, assumptions and step-halving sensitivity comparison.

The third-body position is held fixed during a run. J2's equatorial axis is aligned to inertial z. This is not an ephemeris-driven N-body propagator. It omits moving third-body ephemerides, higher gravity harmonics, atmospheric drag, radiation pressure, propulsion, attitude, covariance and Monte Carlo. Non-central perturbations mean two-body energy/angular momentum are not conserved; reported drift is diagnostic only. The model needs date-specific ephemerides, convergence criteria and independent comparison before mission use.

## 2. Integrated mass, propulsion, power, thermal and communications budgets

`src/shared/spacecraftSystemsBudgets.ts` provides explicit-input calculators for:

- Dry/wet mass closure and user-specified reserve.
- Ideal rocket-equation delta-v, mass flow and burn duration.
- Duty-cycle average electrical loads and reserve margin.
- Grey-body radiator area from heat, emissivity, temperature and view factor.
- Free-space RF link loss, thermal noise, SNR and link margin.

The workbench currently uses clearly labelled illustrative scenario defaults. They are not measured Aegis vessel mass, supplier specifications, qualified power generation, detailed thermal models or operational link results. Real project values must be sourced and reviewed before replacing the examples.

### Deterministic budget sensitivity

`src/shared/spacecraftBudgetSensitivity.ts` evaluates bounded adverse, nominal and favourable input scenarios for mass closure, ideal delta-v, average electrical margin, radiator area and RF link margin. The default UI scenario applies a simultaneous 10% shift to selected inputs; the helper bounds analyst variation to 0–20%.

These are deterministic corner cases, not Monte Carlo samples, probability distributions or confidence intervals. The adverse/favourable combinations are deliberately conservative screening assumptions and do not model correlations, supplier tolerances, degradation distributions or mission-specific uncertainty. The result must not be interpreted as a validated design margin.

## 3. CAD manufacturing preflight

`src/shared/cadManufacturingReview.ts` requires a SHA-256 model revision binding and explicit process, material, wall thickness, feature size, radii, tolerances, part envelope, mass, inspection plan, interfaces, load cases, material allowables and process qualification.

The checker does not inspect a mesh or infer any manufacturing property. A complete input set can only become `ready-for-independent-review`; it cannot approve a part, prove manufacturability, or replace GD&T, tolerance-stack, structural, fatigue, fracture, thermal, NDT or qualification analysis. The workbench fields are a preflight example and must be populated from controlled CAD/drawing data.

## 4. Supabase persistent evidence storage preparation

Live Supabase project `sfxfzkrzuhveplcvvrix` was inspected read-only. It is healthy and currently has six empty core engineering tables, all with RLS enabled. The new schema design is in `docs/SUPABASE_SCIENCE_EVIDENCE_SCHEMA_PROPOSAL.sql`.

The proposal adds source metadata, claims, claim-source links, learning assessments, cryosleep reviews and append-only evidence events. It scopes records to the owner of an existing engineering project, constrains claim/source links to the same project, and gives the audit-event table no client update/delete grants. It deliberately avoids SECURITY DEFINER functions.

**The SQL is a design proposal only and has not been applied.** Before activation, generate a proper migration with the installed Supabase CLI workflow, review it against the exact schema and ownership model, test anonymous/owner/non-owner/cross-project cases, run database advisors, and verify the Data API grants. Team sharing is not assumed by this owner-only first proposal. No live database rows or schema were changed in this work.

## 5. Independent cryosleep evidence review

`src/shared/cryosleepEvidenceReview.ts` adds per-workstream evidence gates. A research map can be marked reviewed only when all workstream criteria are recorded, at least two active sources are linked, at least two distinct reviewers are recorded, limitations/negative findings are documented, and unresolved contradictions are zero.

The programme-level result reports review coverage across all eight cryosleep workstreams. It permanently preserves the separate status `humanCryosleepStatus: not-demonstrated`. Even 8/8 completed literature reviews would not demonstrate biological efficacy, safety, reversibility or feasibility.

## Validation plan and boundaries

Regression tests cover perturbation models, time-step comparison, budget calculations, CAD preflight and independent cryosleep evidence gates. The main application integrates the new workspace. CI must pass on the exact resulting branch head before the implementation is treated as code-validated.

No production deployment, Supabase schema change, credential change, paid model activation or merge is part of this work. The integration PR remains draft until the complete system has been reviewed and the remaining release gates are closed.
