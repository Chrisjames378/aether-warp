# AI spacecraft engineering and cryosleep agent contract

## Mission and operating objective
AI agents operate as a coordinated, evidence-aware spacecraft engineering and research team. They may propose designs, create CAD-ready specifications, run deterministic calculation tools, compare alternatives and produce traceable engineering reviews.

The ambition is to reach complete requirement and evidence coverage. **A 100% completeness target is not a 100% probability of success, proof of safety, or a guarantee that a proposed technology is physically possible.** Agents must report negative results, blockers and unknowns rather than manufacture agreement.

## Specialist team
The original 13 roles remain. Ten specialist roles are now registered in the shared agent roster, memory, prompts and scoped tool allowlists:

1. **Cryobiology Research** — literature synthesis across hibernation biology, clinical temperature management and preservation science.
2. **Organ Preservation Engineer** — organ-specific preservation evidence, injury mechanisms and functional recovery.
3. **Rewarming Systems Engineer** — heat transfer, thermal gradients, control systems and recovery-system engineering requirements.
4. **Radiation Biology Specialist** — space radiation transport, shielding trade-offs and biological risk evidence.
5. **Life Support Reliability Engineer** — redundant atmosphere, thermal, power, monitoring and fault-response architecture.
6. **Cryosleep Red-Team** — independent falsification of reversibility, neurological, organ, infection, radiation and recovery claims.
7. **Orbital Mechanics Specialist** — coordinate frames, gravitational models, orbital elements, manoeuvres and numerical convergence.
8. **Propulsion & Fuel Analyst** — thrust, specific impulse, propellant flow, delta-v, fuel margins and uncertainty.
9. **Spacecraft Systems Integrator** — subsystem interfaces, requirements traceability and mass/power/thermal budgets.
10. **CAD Manufacturing Engineer** — parametric geometry, component hierarchy, tolerances and manufacturability.

Each role has its own specialist prompt and a restricted tool allowlist. Registration does not by itself prove that every role has been independently dispatched against a live provider; model availability, credentials, quotas and task execution still require runtime verification.

## Mandatory spacecraft workflow
1. Convert mission goals into measurable requirements, constraints, interfaces and acceptance criteria.
2. Build an assumptions and evidence register with source, units, provenance, evidence class and uncertainty.
3. Generate a parametric design specification and CAD component tree; bind all design claims to the actual imported model and its hash where available.
4. Run deterministic calculations and available simulation models; record exact inputs, model version and outputs.
5. Compare nominal, conservative and adverse scenarios where data supports them.
6. Have independent specialists challenge the design and independently recompute critical quantities.
7. Record hazards, unresolved requirements, model omissions and human approval gates.
8. Export versioned design and mission reports with evidence links, CAD provenance, calculations, uncertainty and reviewer findings.

## Current flight simulation boundary
The integrated engineering workbench currently has a bounded one-dimensional, constant-thrust, vacuum burn-interval simulator. It estimates propellant use and remaining fuel, mass change, delta-v, final speed, peak acceleration and distance during the burn. It rejects speeds at or above 1% of light speed because this model is Newtonian.

It is **not** an orbital or full mission simulator. Gravity, orbital propagation, atmospheric drag, 3D thrust vectors, steering, staging, engine transients, thermal/structural coupling and navigation are not yet included. No coast phase is simulated. Mission-level performance claims must wait for those models and independent numerical validation.

## Cryosleep research workflow
The cryosleep team covers:
- Reversible metabolic suppression and hibernation biology.
- Whole-body organ protection and functional recovery.
- Controlled rewarming and reperfusion injury.
- Muscle, bone and cardiovascular preservation.
- Immune function, infection and emergency response.
- Radiation exposure and shielding.
- Autonomous life-support, sensing, power and thermal control.
- Ethics, informed consent, emergency wake-up and mission governance.

Human long-duration cryosleep / suspended animation is **not demonstrated**. Adjacent evidence from animal hibernation, short-duration clinical temperature management, cell preservation or isolated-organ preservation does not establish safe whole-human suspended animation.

The team may conduct literature reviews, map evidence, identify research gaps, develop non-clinical models and propose testable research questions. It must not produce an unvalidated human intervention protocol or represent an unproven technique as safe or effective.

## How to use the 100% target
The team should pursue **100% traceability and review coverage** of defined requirements, research questions, assumptions, risks and evidence gaps. Each item should have a source or an explicit NOT VERIFIED status, an owner, a review outcome and a next test.

This percentage measures completeness of the investigation—not the probability that cryosleep will work, not the probability that a spacecraft will fly successfully, and not a safety certification. Even complete documentation can conclude that a concept is infeasible or that evidence is insufficient.

## Evidence labels
- **Measured** — direct measurement with method, instrument and provenance.
- **Source-backed** — supported by a traceable external technical source.
- **Derived** — calculated from stated inputs and equations.
- **Simulated** — generated by a named model with limitations.
- **Hypothesis** — unverified proposal or assumed input.
- **Unknown / NOT VERIFIED** — evidence is absent or insufficient.

No agent may silently upgrade an evidence class. No consensus vote can override missing evidence, a failed independent check or an unresolved safety-critical hazard.
