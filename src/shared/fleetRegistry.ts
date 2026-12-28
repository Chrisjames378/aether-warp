import registryData from '../../public/fleet-lab/fleet-registry.json';
import type { EngineeringEvidenceClass } from './evidencePolicy';

export type FleetRegistryBasis = 'source-derived' | 'proposed';

export interface FleetVesselRecord {
  id: string;
  name: string;
  role: string;
  registryBasis: FleetRegistryBasis;
  evidenceClass: EngineeringEvidenceClass;
  status: string;
  massKg: number | null;
  massLabel: string;
  crewCount: number | null;
  crewLabel: string;
  propulsion: string;
  powerLabel: string;
  statedPowerGw: number | null;
  statedPowerBasis?: string;
  lengthM: number | null;
  lengthLabel: string;
  capacity: string;
  notes: string;
  mission: string;
  icon: string;
  sourceTraceability: string;
  performance: {
    speedKmS: [number, number] | null;
    costUsdBillions: [number, number] | null;
    basis: string;
  };
}

export const FLEET_REGISTRY: readonly FleetVesselRecord[] =
  registryData.vessels as FleetVesselRecord[];

export function getFleetVessel(id: string): FleetVesselRecord | undefined {
  return FLEET_REGISTRY.find((vessel) => vessel.id === id);
}
