import {
  adaptAegisYardVessel,
  type AegisYardVesselInput,
  type EngineeringVesselRecord,
} from './engineeringWorkspace';

/**
 * Compact, traceable catalogue projection of Aegis-Yard's INITIAL_FLEET.
 * Source geometry, decks and component manifests remain in Aegis-Yard until
 * their full schema and validation parity are migrated.
 */
export const AEGIS_YARD_FLEET_SOURCE: readonly AegisYardVesselInput[] = [
  {
    id: 'av-01-kestrel',
    designation: 'AV-01',
    name: 'Kestrel',
    status: 'Flight Spec',
    dimensionsM: { length: 34.0, beam: 11.4, height: 9.8 },
    mass: { dryTonnes: 42.6, propellantTonnes: 31.4, payloadTonnes: 8.5 },
    crew: 12,
  },
  {
    id: 'av-02-meridian',
    designation: 'AV-02',
    name: 'Meridian',
    status: 'Active CAD',
    dimensionsM: { length: 48.5, beam: 16.0, height: 14.2 },
    mass: { dryTonnes: 68.4, propellantTonnes: 94.0, payloadTonnes: 120.0 },
    crew: 4,
  },
  {
    id: 'av-03-helios',
    designation: 'AV-03',
    name: 'Helios',
    status: 'Active CAD',
    dimensionsM: { length: 86.0, beam: 24.6, height: 21.0 },
    mass: { dryTonnes: 194.0, propellantTonnes: 280.0, payloadTonnes: 42.0 },
    crew: 24,
  },
  {
    id: 'av-04-boreal',
    designation: 'AV-04',
    name: 'Boreal',
    status: 'Concept',
    dimensionsM: { length: 18.4, beam: 14.2, height: 19.6 },
    mass: { dryTonnes: 19.8, propellantTonnes: 34.2, payloadTonnes: 12.0 },
    crew: 6,
  },
  {
    id: 'av-05-valence',
    designation: 'AV-05',
    name: 'Valence',
    status: 'Active CAD',
    dimensionsM: { length: 64.0, beam: 22.8, height: 22.8 },
    mass: { dryTonnes: 54.0, propellantTonnes: 420.0, payloadTonnes: 0 },
    crew: 2,
  },
  {
    id: 'av-06-vesper',
    designation: 'AV-06',
    name: 'Vesper',
    status: 'Flight Spec',
    dimensionsM: { length: 112.0, beam: 28.0, height: 24.0 },
    mass: { dryTonnes: 285.0, propellantTonnes: 340.0, payloadTonnes: 60.0 },
    crew: 32,
  },
] as const;

/**
 * All Aegis-Yard source entries remain hypotheses until independent evidence
 * is attached and reviewed. "Flight Spec" and "Active CAD" are source labels,
 * not verification claims.
 */
export const AEGIS_YARD_FLEET: readonly EngineeringVesselRecord[] =
  AEGIS_YARD_FLEET_SOURCE.map((vessel) =>
    adaptAegisYardVessel(vessel, 'hypothesis'),
  );
