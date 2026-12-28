# Two-Body Orbital Propagation

## Implementation

The shared utility at src/shared/twoBodyOrbit.ts propagates an inertial Cartesian position and velocity under Newtonian point-mass gravity from one spherical primary body. It uses fixed-step fourth-order Runge-Kutta (RK4), SI units and a caller-supplied primary-body gravitational parameter and collision radius.

The implementation returns time-stamped states, radius, specific mechanical energy, specific angular momentum, relative conservation drift, integration-step count and a completion/impact status. It rejects invalid inputs and computational workloads above 50,000 integration steps. Duration is bounded to one year and the maximum step is one hour. A collision boundary terminates propagation before reporting an interior state.

## Model boundary

This is a first orbital-dynamics foundation, not a mission-grade propagator. It omits:

- Primary-body oblateness and non-spherical gravity.
- Third-body perturbations and multi-body dynamics.
- Atmospheric density, drag, lift and aerothermal effects.
- Solar radiation pressure and eclipses.
- Propulsion, finite burns, staging and attitude dynamics.
- Relativistic effects, rotating frames and navigation measurement errors.
- Uncertainty propagation, covariance, Monte Carlo analysis and ephemeris updates.

A converged two-body trajectory is only a result within this simplified force model. It is not proof of spacecraft design safety, mission feasibility or flight readiness. For mission analysis, compare against independent validated tools and authoritative body constants/ephemerides, perform time-step convergence studies, and add perturbations appropriate to the mission.

## Regression coverage

The tests cover a circular orbit over one period, conservation drift, collision termination, a positive-energy escape trajectory, invalid inputs and computational bounds. The tests do not constitute validation against flight data or an independent mission-analysis package.
