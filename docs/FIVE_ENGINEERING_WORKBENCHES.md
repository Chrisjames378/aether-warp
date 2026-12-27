# Five new deterministic spacecraft engineering workbenches

This increment adds five unit-explicit trade-study calculation primitives to the unified Aether Warp / Fleet Design Lab / Aegis-Yard workspace.

1. **Mass properties** — total mass and weighted centre of mass from component-level masses and millimetre coordinates.
2. **Propulsion** — ideal Tsiolkovsky delta-v estimate from dry mass, initial mass and specific impulse.
3. **Electrical power** — duty-cycle-weighted loads, generation, explicit reserve and remaining margin.
4. **Thermal rejection** — first-order radiator area from heat load, radiator/environment temperatures and emissivity.
5. **RF communications** — free-space path loss, received power and link margin from an explicit link-budget input.

## Engineering boundaries

- Inputs are validated for finite values, ranges, duplicate identifiers and physically meaningful denominators.
- Units are part of every public field name; no implicit unit conversion is performed.
- Outputs are preliminary estimates for concept trade studies, not flight design approval, safety certification, or proof of mission feasibility.
- These functions do not silently add margins beyond the explicitly supplied reserve/loss inputs.
- Thermal sizing is a simplified radiative-only model; it omits conduction, view factors, multi-surface exchange, degradation and transient loads.
- RF sizing uses free-space path loss only; it omits atmospheric, pointing, polarization, multipath, coding, bandwidth/noise and regulatory constraints.
- Propulsion delta-v is ideal and excludes gravity/drag losses, staging, finite-burn effects and propellant residuals.
- Mass properties assume each component's supplied centre of mass is already expressed in one shared coordinate frame.

## Verification

The matching test file checks nominal results, weighted calculations, invalid ranges, duplicate IDs and physical edge cases. The repository CI remains the authoritative full-suite/build verification for the exact commit.
