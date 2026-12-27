/**
 * Transparent first-pass spacecraft subsystem budget calculators.
 * All inputs are explicit assumptions in SI units; outputs are trade-study results,
 * not supplier data, verified hardware performance or safety margins.
 */
const G0 = 9.80665;
const SIGMA = 5.670374419e-8;
const C = 299_792_458;

function finiteNonNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be finite and non-negative.`);
}
function finitePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${name} must be finite and positive.`);
}

export interface MassBudgetInput {
  structureKg: number;
  propulsionDryKg: number;
  propellantKg: number;
  powerKg: number;
  thermalKg: number;
  avionicsKg: number;
  lifeSupportKg: number;
  payloadKg: number;
  crewKg: number;
  reserveFraction: number;
}
export function calculateMassBudget(input: MassBudgetInput) {
  const entries = Object.entries(input).filter(([key]) => key !== 'reserveFraction');
  entries.forEach(([key, value]) => finiteNonNegative(value, key));
  if (!Number.isFinite(input.reserveFraction) || input.reserveFraction < 0 || input.reserveFraction > 1) {
    throw new RangeError('Reserve fraction must be between 0 and 1.');
  }
  const dryMassKg = input.structureKg + input.propulsionDryKg + input.powerKg + input.thermalKg
    + input.avionicsKg + input.lifeSupportKg + input.payloadKg + input.crewKg;
  const wetMassKg = dryMassKg + input.propellantKg;
  const reserveMassKg = wetMassKg * input.reserveFraction;
  return {
    dryMassKg, propellantKg: input.propellantKg, wetMassKg,
    reserveMassKg, planningMassWithReserveKg: wetMassKg + reserveMassKg,
    massClosure: 'complete-input-set',
    note: 'Mass closure is arithmetic only; verify every line item, growth allowance, interfaces and measured mass independently.',
  };
}

export interface PropulsionBudgetInput {
  dryMassKg: number;
  payloadMassKg: number;
  propellantMassKg: number;
  specificImpulseS: number;
  thrustN: number;
}
export function calculatePropulsionBudget(input: PropulsionBudgetInput) {
  for (const [key, value] of Object.entries(input)) finiteNonNegative(value, key);
  finitePositive(input.specificImpulseS, 'specificImpulseS');
  finitePositive(input.thrustN, 'thrustN');
  finitePositive(input.dryMassKg + input.payloadMassKg, 'dry plus payload mass');
  const initialMass = input.dryMassKg + input.payloadMassKg + input.propellantMassKg;
  const finalMass = input.dryMassKg + input.payloadMassKg;
  const massRatio = initialMass / finalMass;
  const idealDeltaVMps = input.specificImpulseS * G0 * Math.log(massRatio);
  const massFlowKgPerS = input.thrustN / (input.specificImpulseS * G0);
  return {
    initialMassKg: initialMass, finalMassKg: finalMass, massRatio,
    idealDeltaVMps, idealDeltaVKmps: idealDeltaVMps / 1000,
    idealBurnDurationS: input.propellantMassKg / massFlowKgPerS,
    massFlowKgPerS, thrustToInitialWeightRatio: input.thrustN / (initialMass * G0),
    assumptions: ['Ideal rocket equation.', 'Constant effective specific impulse and thrust.', 'No gravity, drag, steering, staging, residuals or engine transient losses.'],
  };
}

export interface PowerBudgetInput {
  generationW: number;
  loads: Array<{ id: string; name: string; peakW: number; dutyCycle: number }>;
  reserveFraction: number;
}
export function calculatePowerBudget(input: PowerBudgetInput) {
  finiteNonNegative(input.generationW, 'generationW');
  if (!Number.isFinite(input.reserveFraction) || input.reserveFraction < 0 || input.reserveFraction > 1) throw new RangeError('Reserve fraction must be between 0 and 1.');
  if (!Array.isArray(input.loads) || input.loads.length === 0 || input.loads.length > 500) throw new RangeError('Provide 1 to 500 explicit electrical loads.');
  const ids = new Set<string>();
  let averageLoadW = 0, coincidentPeakW = 0;
  for (const load of input.loads) {
    if (!load.id.trim() || ids.has(load.id)) throw new Error('Power-load IDs must be non-empty and unique.');
    ids.add(load.id);
    finiteNonNegative(load.peakW, `${load.id}.peakW`);
    if (!Number.isFinite(load.dutyCycle) || load.dutyCycle < 0 || load.dutyCycle > 1) throw new RangeError(`${load.id} duty cycle must be between 0 and 1.`);
    averageLoadW += load.peakW * load.dutyCycle;
    coincidentPeakW += load.peakW;
  }
  const requiredAverageWithReserveW = averageLoadW * (1 + input.reserveFraction);
  return {
    averageLoadW, coincidentPeakW, generationW: input.generationW,
    averageMarginW: input.generationW - requiredAverageWithReserveW,
    averageMarginPct: input.generationW > 0 ? (input.generationW - requiredAverageWithReserveW) / input.generationW * 100 : null,
    reserveFraction: input.reserveFraction,
    averageStatus: input.generationW >= requiredAverageWithReserveW ? 'meets-assumed-average-budget' as const : 'deficit' as const,
    warning: 'Average duty-cycle arithmetic does not prove transient peak power, battery sizing, degradation, fault tolerance or eclipse survival.',
  };
}

export interface RadiatorInput {
  rejectedHeatW: number;
  emissivity: number;
  radiatorTemperatureK: number;
  sinkTemperatureK: number;
  viewFactor: number;
}
export function calculateRadiatorArea(input: RadiatorInput) {
  finiteNonNegative(input.rejectedHeatW, 'rejectedHeatW');
  finitePositive(input.radiatorTemperatureK, 'radiatorTemperatureK');
  finiteNonNegative(input.sinkTemperatureK, 'sinkTemperatureK');
  if (!Number.isFinite(input.emissivity) || input.emissivity <= 0 || input.emissivity > 1) throw new RangeError('Emissivity must be in (0, 1].');
  if (!Number.isFinite(input.viewFactor) || input.viewFactor <= 0 || input.viewFactor > 1) throw new RangeError('View factor must be in (0, 1].');
  const radiativeFluxWm2 = input.emissivity * SIGMA * (input.radiatorTemperatureK ** 4 - input.sinkTemperatureK ** 4) * input.viewFactor;
  if (!(radiativeFluxWm2 > 0) || !Number.isFinite(radiativeFluxWm2)) throw new RangeError('Radiator temperature must exceed sink temperature and produce positive radiative flux.');
  return {
    radiativeFluxWm2, requiredAreaM2: input.rejectedHeatW / radiativeFluxWm2,
    assumptions: ['Idealised grey-body radiation.', 'Uniform radiator temperature and emissivity.', 'Supplied view factor and sink temperature are assumptions.', 'No conduction, plumbing, pumping, degradation, shadowing or mass penalty included.'],
  };
}

export interface RadioLinkBudgetInput {
  frequencyHz: number;
  rangeM: number;
  transmitPowerW: number;
  transmitGainDbi: number;
  receiveGainDbi: number;
  systemLossDb: number;
  bandwidthHz: number;
  noiseFigureDb: number;
  requiredSnrDb: number;
}
export function calculateRadioLinkBudget(input: RadioLinkBudgetInput) {
  finitePositive(input.frequencyHz, 'frequencyHz');
  finitePositive(input.rangeM, 'rangeM');
  finitePositive(input.transmitPowerW, 'transmitPowerW');
  finitePositive(input.bandwidthHz, 'bandwidthHz');
  for (const [key, value] of Object.entries(input)) if (key.endsWith('Dbi') || key.endsWith('Db')) {
    if (!Number.isFinite(value)) throw new RangeError(`${key} must be finite.`);
  }
  const wavelengthM = C / input.frequencyHz;
  const freeSpacePathLossDb = 20 * Math.log10(4 * Math.PI * input.rangeM / wavelengthM);
  const transmitPowerDbw = 10 * Math.log10(input.transmitPowerW);
  const receivedPowerDbw = transmitPowerDbw + input.transmitGainDbi + input.receiveGainDbi - freeSpacePathLossDb - input.systemLossDb;
  const thermalNoiseDbw = -228.6 + 10 * Math.log10(input.bandwidthHz) + input.noiseFigureDb;
  const receivedSnrDb = receivedPowerDbw - thermalNoiseDbw;
  return {
    wavelengthM, freeSpacePathLossDb, receivedPowerDbw, thermalNoiseDbw,
    receivedSnrDb, linkMarginDb: receivedSnrDb - input.requiredSnrDb,
    status: receivedSnrDb >= input.requiredSnrDb ? 'meets-assumed-link-threshold' as const : 'below-assumed-link-threshold' as const,
    assumptions: ['Free-space line-of-sight Friis link.', 'No pointing, polarization, atmospheric, plasma, scintillation, coding or implementation losses beyond the explicit systemLossDb input.', 'Thermal noise uses kTB with a 290 K reference approximation.'],
  };
}
