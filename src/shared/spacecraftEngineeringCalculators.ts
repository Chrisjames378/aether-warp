/**
 * Deterministic, unit-explicit spacecraft trade-study calculators.
 * Outputs are preliminary engineering estimates, not flight certification.
 */
export interface Vector3Mm { x: number; y: number; z: number }
export interface MassElement { id: string; massKg: number; centreOfMassMm: Vector3Mm }
export interface MassProperties { totalMassKg: number; centreOfMassMm: Vector3Mm }
export interface PropulsionEstimate { deltaVKmPerS: number; effectiveExhaustVelocityMPerS: number; massRatio: number }
export interface PowerLoad { id: string; powerW: number; dutyCycle: number }
export interface PowerBudget { averageLoadW: number; generationW: number; reserveW: number; marginW: number; marginPercent: number | null }
export interface ThermalEstimate { netHeatW: number; radiatorAreaM2: number; radiativeFluxWPerM2: number }
export interface LinkBudget { freeSpacePathLossDb: number; receivedPowerDbm: number; linkMarginDb: number }

const G0 = 9.80665;
const SIGMA = 5.670374419e-8;
const finite = (n: number) => Number.isFinite(n);
function positive(n: number, name: string): void {
  if (!finite(n) || n <= 0) throw new RangeError(`${name} must be finite and greater than zero.`);
}
function nonNegative(n: number, name: string): void {
  if (!finite(n) || n < 0) throw new RangeError(`${name} must be finite and non-negative.`);
}
function validId(id: string): void {
  if (!id || id.trim() !== id || id.length > 128) throw new TypeError('Element IDs must be non-empty, trimmed strings up to 128 characters.');
}

export function calculateMassProperties(elements: MassElement[]): MassProperties {
  if (!Array.isArray(elements) || elements.length === 0) throw new RangeError('At least one mass element is required.');
  const ids = new Set<string>();
  let total = 0, x = 0, y = 0, z = 0;
  for (const item of elements) {
    validId(item.id);
    if (ids.has(item.id)) throw new TypeError(`Duplicate mass element ID: ${item.id}`);
    ids.add(item.id);
    positive(item.massKg, `${item.id} massKg`);
    const c = item.centreOfMassMm;
    if (!c || ![c.x, c.y, c.z].every(finite)) throw new RangeError(`${item.id} centre of mass must contain finite millimetre coordinates.`);
    total += item.massKg; x += item.massKg * c.x; y += item.massKg * c.y; z += item.massKg * c.z;
  }
  if (![total, x, y, z].every(finite)) throw new RangeError('Mass-property calculation exceeded the supported numeric range.');
  return { totalMassKg: total, centreOfMassMm: { x: x / total, y: y / total, z: z / total } };
}

export function estimateIdealDeltaV(dryMassKg: number, initialMassKg: number, specificImpulseS: number): PropulsionEstimate {
  positive(dryMassKg, 'dryMassKg'); positive(initialMassKg, 'initialMassKg'); positive(specificImpulseS, 'specificImpulseS');
  if (initialMassKg <= dryMassKg) throw new RangeError('initialMassKg must exceed dryMassKg to represent usable propellant.');
  const massRatio = initialMassKg / dryMassKg;
  const effectiveExhaustVelocityMPerS = specificImpulseS * G0;
  const deltaVKmPerS = effectiveExhaustVelocityMPerS * Math.log(massRatio) / 1000;
  if (![massRatio, effectiveExhaustVelocityMPerS, deltaVKmPerS].every(finite)) throw new RangeError('Propulsion estimate exceeded the supported numeric range.');
  return { deltaVKmPerS, effectiveExhaustVelocityMPerS, massRatio };
}

export function calculatePowerBudget(generationW: number, loads: PowerLoad[], reserveFraction = 0.2): PowerBudget {
  nonNegative(generationW, 'generationW');
  if (!Array.isArray(loads) || loads.length === 0) throw new RangeError('At least one electrical load is required.');
  if (!finite(reserveFraction) || reserveFraction < 0 || reserveFraction >= 1) throw new RangeError('reserveFraction must be in the range [0, 1).');
  const ids = new Set<string>();
  let averageLoadW = 0;
  for (const load of loads) {
    validId(load.id);
    if (ids.has(load.id)) throw new TypeError(`Duplicate power load ID: ${load.id}`);
    ids.add(load.id);
    nonNegative(load.powerW, `${load.id} powerW`);
    if (!finite(load.dutyCycle) || load.dutyCycle < 0 || load.dutyCycle > 1) throw new RangeError(`${load.id} dutyCycle must be in the range [0, 1].`);
    averageLoadW += load.powerW * load.dutyCycle;
    if (!finite(averageLoadW)) throw new RangeError('Power budget exceeded the supported numeric range.');
  }
  const reserveW = averageLoadW * reserveFraction;
  const marginW = generationW - averageLoadW - reserveW;
  if (![reserveW, marginW].every(finite)) throw new RangeError('Power budget exceeded the supported numeric range.');
  return { averageLoadW, generationW, reserveW, marginW, marginPercent: generationW > 0 ? marginW / generationW * 100 : null };
}

export function estimateRadiatorArea(heatDissipationW: number, radiatorTemperatureK: number, environmentTemperatureK: number, emissivity: number): ThermalEstimate {
  nonNegative(heatDissipationW, 'heatDissipationW');
  positive(radiatorTemperatureK, 'radiatorTemperatureK');
  nonNegative(environmentTemperatureK, 'environmentTemperatureK');
  if (environmentTemperatureK >= radiatorTemperatureK) throw new RangeError('Radiator temperature must exceed environment temperature for positive net radiative rejection.');
  if (!finite(emissivity) || emissivity <= 0 || emissivity > 1) throw new RangeError('emissivity must be in the range (0, 1].');
  const radiativeFluxWPerM2 = emissivity * SIGMA * (radiatorTemperatureK ** 4 - environmentTemperatureK ** 4);
  positive(radiativeFluxWPerM2, 'radiativeFluxWPerM2');
  const radiatorAreaM2 = heatDissipationW / radiativeFluxWPerM2;
  if (!finite(radiatorAreaM2)) throw new RangeError('Thermal estimate exceeded the supported numeric range.');
  return { netHeatW: heatDissipationW, radiatorAreaM2, radiativeFluxWPerM2 };
}

export function calculateRfLinkBudget(input: {
  transmitPowerDbm: number; transmitGainDbi: number; receiveGainDbi: number;
  frequencyMHz: number; distanceKm: number; systemLossDb: number; receiverSensitivityDbm: number;
}): LinkBudget {
  const { transmitPowerDbm, transmitGainDbi, receiveGainDbi, frequencyMHz, distanceKm, systemLossDb, receiverSensitivityDbm } = input;
  for (const [name, value] of Object.entries({ transmitPowerDbm, transmitGainDbi, receiveGainDbi, systemLossDb, receiverSensitivityDbm })) {
    if (!finite(value)) throw new RangeError(`${name} must be finite.`);
  }
  positive(frequencyMHz, 'frequencyMHz'); positive(distanceKm, 'distanceKm'); nonNegative(systemLossDb, 'systemLossDb');
  const freeSpacePathLossDb = 32.44 + 20 * Math.log10(frequencyMHz) + 20 * Math.log10(distanceKm);
  const receivedPowerDbm = transmitPowerDbm + transmitGainDbi + receiveGainDbi - freeSpacePathLossDb - systemLossDb;
  const linkMarginDb = receivedPowerDbm - receiverSensitivityDbm;
  if (![freeSpacePathLossDb, receivedPowerDbm, linkMarginDb].every(finite)) throw new RangeError('RF link estimate exceeded the supported numeric range.');
  return { freeSpacePathLossDb, receivedPowerDbm, linkMarginDb };
}
