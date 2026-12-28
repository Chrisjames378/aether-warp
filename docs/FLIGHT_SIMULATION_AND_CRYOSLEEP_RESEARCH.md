# Flight simulation and cryosleep research foundations

## Constant-thrust flight simulator
The first simulation increment adds a deterministic one-dimensional vacuum burn model. Inputs are dry mass, propellant mass, thrust, specific impulse, burn duration, time step and optional initial velocity. Outputs include fuel used/remaining, burn duration, final mass, delta-v, final speed, peak acceleration and distance travelled.

The integrator uses thrust-derived propellant mass flow and midpoint mass for each time step. It stops at the requested burn duration or propellant depletion and bounds runs to 100,000 steps.

**Not included:** gravity, orbital mechanics, atmosphere/drag, thrust vectoring, steering, staging, engine start/shutdown transients, thermal limits, structural loads or navigation. It is a straight-line concept estimate, not a full mission simulator or a flight-safety result. The next simulation layers are gravity/orbit propagation, 3D thrust vectors, manoeuvre planning and independent numerical validation.

## Cryosleep research roadmap
The research framework separates eight workstreams: reversible metabolic suppression, organ protection, rewarming, muscle/bone/cardiovascular preservation, immune/infection risks, radiation, autonomous life support and ethics/governance.

The roadmap deliberately marks human long-duration suspended animation as **not demonstrated**. Adjacent science (clinical temperature management, organ preservation, hibernation biology, life-support monitoring) does not prove safe whole-human cryosleep. AI agents may map literature, compare evidence, expose unknowns and propose non-clinical research questions; they must not invent a human protocol or present an unvalidated method as safe.

## Verification
Unit tests cover fuel depletion, mass conservation bounds, velocity/distance outputs, invalid inputs and computational limits, plus explicit cryosleep evidence-status safeguards.
