import type { EngineeringEvidenceClass } from './evidencePolicy';

export type FleetRegistryBasis = 'source-derived' | 'proposed';

export interface FleetVesselRecord {
  id: string;
  name: string;
  role: string;
  registryBasis: FleetRegistryBasis;
  evidenceClass: EngineeringEvidenceClass;
  massKg: number | null;
  crewCount: number | null;
  propulsion: string;
  statedPowerGw: number | null;
  lengthM: number | null;
  capacity: string;
  mission: string;
  notes: string;
  sourceTraceability: string;
}

/**
 * Canonical typed catalogue for the six conceptual fleet hulls.
 * Null means the value is not defined in the source catalogue; it is not zero.
 * Source-derived entries still require their underlying citations to be attached
 * before this register is treated as an externally auditable engineering record.
 */
export const FLEET_REGISTRY: readonly FleetVesselRecord[] = [
  {
    id: 'seed',
    name: 'Robotic Colony Seed Ship',
    role: 'Autonomous colony infrastructure precursor',
    registryBasis: 'source-derived',
    evidenceClass: 'derived',
    massKg: 42_800,
    crewCount: 0,
    propulsion: 'TBD',
    statedPowerGw: null,
    lengthM: null,
    capacity: '12 quadruped surface scouts',
    mission: 'Colony precursor',
    notes: 'Autonomous Von Neumann seed-ship concept. Multi-axis electron-beam and regolith sintering fabricators. Dimensions, propulsion, power and performance are unspecified.',
    sourceTraceability: 'Source citation not attached in this repository; verify the 42,800 kg figure before external engineering use.',
  },
  {
    id: 'warp',
    name: 'AETHER-WARP',
    role: 'Unmanned autonomous interstellar R&D vessel',
    registryBasis: 'source-derived',
    evidenceClass: 'hypothesis',
    massKg: null,
    crewCount: 0,
    propulsion: 'Alcubierre–Lentz soliton geometry (theoretical)',
    statedPowerGw: 4.8,
    lengthM: null,
    capacity: 'TBD',
    mission: 'Interstellar R&D',
    notes: 'Dual counter-rotating REBCO superconducting plasma toroids (28 T). Stated target: Warp Factor 10.0c. Destination reference: Proxima Centauri b (4.24 light-years). None of these propulsion or performance claims are demonstrated capabilities.',
    sourceTraceability: 'Concept parameters only. No experimental validation or verified engineering source is recorded.',
  },
  {
    id: 'explorer',
    name: 'Deep-Space Explorer',
    role: 'Long-duration autonomous exploration platform',
    registryBasis: 'proposed',
    evidenceClass: 'hypothesis',
    massKg: null,
    crewCount: null,
    propulsion: 'Proposed: nuclear-electric / hybrid',
    statedPowerGw: null,
    lengthM: null,
    capacity: 'Proposed: modular science payloads',
    mission: 'Outer-system survey',
    notes: 'Proposed fleet extension. Mass, dimensions, propulsion ratings, payload capacity and performance require engineering definition.',
    sourceTraceability: 'Proposed concept; no source specification or validated design baseline.',
  },
  {
    id: 'research',
    name: 'Scientific Research Vessel',
    role: 'Multi-discipline deep-space laboratory',
    registryBasis: 'proposed',
    evidenceClass: 'hypothesis',
    massKg: null,
    crewCount: null,
    propulsion: 'Proposed: hybrid propulsion',
    statedPowerGw: null,
    lengthM: null,
    capacity: 'Proposed: modular laboratory',
    mission: 'Orbital science',
    notes: 'Proposed fleet extension. Habitat, life support, shielding, laboratory volume and power budgets are TBD.',
    sourceTraceability: 'Proposed concept; no source specification or validated design baseline.',
  },
  {
    id: 'carrier',
    name: 'Heavy Interstellar Carrier',
    role: 'Large-volume logistics and deployment platform',
    registryBasis: 'proposed',
    evidenceClass: 'hypothesis',
    massKg: null,
    crewCount: null,
    propulsion: 'Proposed: high-efficiency propulsion',
    statedPowerGw: null,
    lengthM: null,
    capacity: 'Proposed: modular cargo bays',
    mission: 'Logistics and cargo',
    notes: 'Proposed fleet extension. Cargo capacity, structural design, propulsion and thermal rejection are TBD.',
    sourceTraceability: 'Proposed concept; no source specification or validated design baseline.',
  },
  {
    id: 'scout',
    name: 'Autonomous Scout',
    role: 'Small uncrewed reconnaissance craft',
    registryBasis: 'proposed',
    evidenceClass: 'hypothesis',
    massKg: null,
    crewCount: 0,
    propulsion: 'Proposed: electric propulsion',
    statedPowerGw: null,
    lengthM: null,
    capacity: 'Proposed: sensor package',
    mission: 'Autonomous scouting',
    notes: 'Proposed fleet extension. Endurance, communications, autonomy limits and propulsion performance are TBD.',
    sourceTraceability: 'Proposed concept; no source specification or validated design baseline.',
  },
] as const;

export function getFleetVessel(id: string): FleetVesselRecord | undefined {
  return FLEET_REGISTRY.find((vessel) => vessel.id === id);
}
