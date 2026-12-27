import {
  calculateMassProperties, estimateIdealDeltaV, calculatePowerBudget,
  estimateRadiatorArea, calculateRfLinkBudget,
  type MassElement, type PowerLoad,
} from './spacecraftEngineeringCalculators';

export interface EngineeringTradeStudyInputs {
  massElements: MassElement[];
  propulsion: { dryMassKg: number; initialMassKg: number; specificImpulseS: number };
  power: { generationW: number; reserveFraction: number; loads: PowerLoad[] };
  thermal: { heatDissipationW: number; radiatorTemperatureK: number; environmentTemperatureK: number; emissivity: number };
  communications: {
    transmitPowerDbm: number; transmitGainDbi: number; receiveGainDbi: number;
    frequencyMHz: number; distanceKm: number; systemLossDb: number; receiverSensitivityDbm: number;
  };
}

export interface EngineeringTradeStudyReport {
  schemaVersion: 1;
  generatedAt: string;
  application: 'Aether Warp Spacecraft Engineering Workbench';
  evidenceClass: 'hypothesis';
  provenance: {
    inputSource: 'user-entered trade-study scenario';
    defaultsAreMeasurements: false;
    limitations: string[];
  };
  inputs: EngineeringTradeStudyInputs;
  results: {
    massProperties: ReturnType<typeof calculateMassProperties>;
    propulsion: ReturnType<typeof estimateIdealDeltaV>;
    power: ReturnType<typeof calculatePowerBudget>;
    thermal: ReturnType<typeof estimateRadiatorArea>;
    communications: ReturnType<typeof calculateRfLinkBudget>;
  };
}

export function createEngineeringTradeStudyReport(
  inputs: EngineeringTradeStudyInputs,
  generatedAt = new Date().toISOString(),
): EngineeringTradeStudyReport {
  const timestamp = new Date(generatedAt);
  if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString() !== generatedAt) {
    throw new TypeError('generatedAt must be a valid ISO-8601 timestamp.');
  }
  // Copy caller data so the exported record is a stable snapshot.
  const snapshot: EngineeringTradeStudyInputs = {
    massElements: inputs.massElements.map((item) => ({ ...item, centreOfMassMm: { ...item.centreOfMassMm } })),
    propulsion: { ...inputs.propulsion },
    power: { ...inputs.power, loads: inputs.power.loads.map((load) => ({ ...load })) },
    thermal: { ...inputs.thermal },
    communications: { ...inputs.communications },
  };
  const results = {
    massProperties: calculateMassProperties(snapshot.massElements),
    propulsion: estimateIdealDeltaV(snapshot.propulsion.dryMassKg, snapshot.propulsion.initialMassKg, snapshot.propulsion.specificImpulseS),
    power: calculatePowerBudget(snapshot.power.generationW, snapshot.power.loads, snapshot.power.reserveFraction),
    thermal: estimateRadiatorArea(snapshot.thermal.heatDissipationW, snapshot.thermal.radiatorTemperatureK, snapshot.thermal.environmentTemperatureK, snapshot.thermal.emissivity),
    communications: calculateRfLinkBudget(snapshot.communications),
  };
  return {
    schemaVersion: 1,
    generatedAt,
    application: 'Aether Warp Spacecraft Engineering Workbench',
    evidenceClass: 'hypothesis',
    provenance: {
      inputSource: 'user-entered trade-study scenario',
      defaultsAreMeasurements: false,
      limitations: [
        'Illustrative defaults are not measurements or sourced vessel specifications.',
        'Mass centre inputs must share one verified coordinate frame.',
        'Propulsion is ideal delta-v and omits gravity, drag, staging and finite-burn losses.',
        'Power is a duty-cycle average and does not model transient loads or bus stability.',
        'Thermal sizing is radiative-only and omits view factors, conduction, degradation and transients.',
        'Communications uses free-space path loss and omits atmosphere, pointing, bandwidth/noise, coding and regulatory constraints.',
        'This report is not a flight design, safety approval or feasibility certification.',
      ],
    },
    inputs: snapshot,
    results,
  };
}
