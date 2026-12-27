import {
  calculateMassBudget, calculatePowerBudget, calculatePropulsionBudget,
  calculateRadiatorArea, calculateRadioLinkBudget,
} from './spacecraftSystemsBudgets';
import type {
  MassBudgetInput, PowerBudgetInput, PropulsionBudgetInput, RadiatorInput, RadioLinkBudgetInput,
} from './spacecraftSystemsBudgets';

export interface SpacecraftBudgetSensitivityInput {
  mass: MassBudgetInput;
  propulsion: Omit<PropulsionBudgetInput, 'dryMassKg' | 'payloadMassKg' | 'propellantMassKg'>;
  power: PowerBudgetInput;
  radiator: RadiatorInput;
  radio: RadioLinkBudgetInput;
  variationFraction?: number;
}

export interface SensitivityRange {
  low: number;
  nominal: number;
  high: number;
}

/**
 * Deterministic bounded corner cases, not probability distributions or confidence intervals.
 * The conservative case applies simultaneous adverse input shifts; favourable applies the
 * opposite. Correlations and true engineering uncertainty must be supplied by the analyst.
 */
export function calculateSpacecraftBudgetSensitivity(input: SpacecraftBudgetSensitivityInput) {
  const fraction = input.variationFraction ?? 0.1;
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 0.2) {
    throw new RangeError('Variation fraction must be between 0 and 0.2.');
  }
  const massKeys = [
    'structureKg', 'propulsionDryKg', 'powerKg', 'thermalKg',
    'avionicsKg', 'lifeSupportKg', 'payloadKg', 'crewKg',
  ] as const;
  const scaleMass = (factor: number, propellantFactor: number) => {
    const adjusted = { ...input.mass, propellantKg: input.mass.propellantKg * propellantFactor };
    for (const key of massKeys) adjusted[key] *= factor;
    return calculateMassBudget(adjusted);
  };
  const nominalMass = calculateMassBudget(input.mass);
  const conservativeMass = scaleMass(1 + fraction, 1 - fraction);
  const favourableMass = scaleMass(1 - fraction, 1 + fraction);

  const propulsionFor = (mass: ReturnType<typeof calculateMassBudget>, ispFactor: number) =>
    calculatePropulsionBudget({
      ...input.propulsion,
      dryMassKg: mass.dryMassKg,
      payloadMassKg: 0,
      propellantMassKg: mass.propellantKg,
      specificImpulseS: input.propulsion.specificImpulseS * ispFactor,
    });
  const nominalPropulsion = propulsionFor(nominalMass, 1);
  const conservativePropulsion = propulsionFor(conservativeMass, 1 - fraction);
  const favourablePropulsion = propulsionFor(favourableMass, 1 + fraction);

  const powerFor = (generationFactor: number, loadFactor: number) =>
    calculatePowerBudget({
      ...input.power,
      generationW: input.power.generationW * generationFactor,
      loads: input.power.loads.map((load) => ({ ...load, peakW: load.peakW * loadFactor })),
    });
  const nominalPower = calculatePowerBudget(input.power);
  const conservativePower = powerFor(1 - fraction, 1 + fraction);
  const favourablePower = powerFor(1 + fraction, 1 - fraction);

  const radiatorFor = (heatFactor: number, temperatureFactor: number, emissivityFactor: number, viewFactorFactor: number) =>
    calculateRadiatorArea({
      ...input.radiator,
      rejectedHeatW: input.radiator.rejectedHeatW * heatFactor,
      radiatorTemperatureK: input.radiator.radiatorTemperatureK * temperatureFactor,
      emissivity: Math.min(1, input.radiator.emissivity * emissivityFactor),
      viewFactor: Math.min(1, input.radiator.viewFactor * viewFactorFactor),
    });
  const nominalRadiator = calculateRadiatorArea(input.radiator);
  const conservativeRadiator = radiatorFor(1 + fraction, 1 - fraction, 1 - fraction, 1 - fraction);
  const favourableRadiator = radiatorFor(1 - fraction, 1 + fraction, 1 + fraction, 1 + fraction);

  const radioFor = (rangeFactor: number, powerFactor: number, lossDeltaDb: number, bandwidthFactor: number) =>
    calculateRadioLinkBudget({
      ...input.radio,
      rangeM: input.radio.rangeM * rangeFactor,
      transmitPowerW: input.radio.transmitPowerW * powerFactor,
      systemLossDb: input.radio.systemLossDb + lossDeltaDb,
      bandwidthHz: input.radio.bandwidthHz * bandwidthFactor,
    });
  const nominalRadio = calculateRadioLinkBudget(input.radio);
  const conservativeRadio = radioFor(1 + fraction, 1 - fraction, fraction * 10, 1 + fraction);
  const favourableRadio = radioFor(1 - fraction, 1 + fraction, -fraction * 10, 1 - fraction);

  const range = (values: number[]): SensitivityRange => ({
    low: Math.min(...values), nominal: values[1], high: Math.max(...values),
  });
  return {
    variationFraction: fraction,
    interpretation: 'Deterministic simultaneous adverse/favourable corner cases; not statistical confidence bounds.',
    mass: {
      dryMassKg: range([conservativeMass.dryMassKg, nominalMass.dryMassKg, favourableMass.dryMassKg]),
      wetMassKg: range([conservativeMass.wetMassKg, nominalMass.wetMassKg, favourableMass.wetMassKg]),
    },
    propulsion: {
      idealDeltaVKmps: range([conservativePropulsion.idealDeltaVKmps, nominalPropulsion.idealDeltaVKmps, favourablePropulsion.idealDeltaVKmps]),
    },
    power: {
      averageMarginW: range([conservativePower.averageMarginW, nominalPower.averageMarginW, favourablePower.averageMarginW]),
      conservativeStatus: conservativePower.averageStatus,
    },
    radiator: {
      requiredAreaM2: range([conservativeRadiator.requiredAreaM2, nominalRadiator.requiredAreaM2, favourableRadiator.requiredAreaM2]),
    },
    radio: {
      linkMarginDb: range([conservativeRadio.linkMarginDb, nominalRadio.linkMarginDb, favourableRadio.linkMarginDb]),
      conservativeStatus: conservativeRadio.status,
    },
  };
}
