import {
  MetricRadialPoint,
  RadarAxisPoint,
  SpacecraftEngineeringConfig,
  SpacecraftEngineeringMetrics,
  WarpTelemetry,
  WarpViabilityBreakdown,
} from '../shared/warpTypes';

const SPEED_OF_LIGHT_MS = 299_792_458.0;
const STEFAN_BOLTZMANN = 5.670374419e-8;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computeViabilityBreakdown(
  safeWarp: number,
  distanceLy: number,
  exoticFuelMassKg: number,
  hawkingBubbleTempK: number,
): WarpViabilityBreakdown {
  const energyMarginPct = Math.round(
    clamp(100 * Math.exp(-Math.max(0, exoticFuelMassKg - 900) / 14500), 6, 98),
  );

  const thermalLoadPenalty =
    Math.max(0, hawkingBubbleTempK - 8) * 0.42 + Math.max(0, safeWarp - 8) * 1.1;
  const thermalShieldPct = Math.round(clamp(96 - thermalLoadPenalty, 8, 97));

  const distancePenalty = Math.log10(distanceLy + 1) * 3.8;
  const warpShearPenalty = Math.max(0, safeWarp - 5) * 0.72;
  const metricStabilityPct = Math.round(
    clamp(95 - distancePenalty - warpShearPenalty, 12, 96),
  );

  const simConfidencePct = Math.round(
    0.4 * energyMarginPct + 0.35 * thermalShieldPct + 0.25 * metricStabilityPct,
  );

  const ftlCausalityFactor = safeWarp > 1 ? 1 / (1 + Math.log10(safeWarp) * 0.85) : 1.0;
  const realWorldFeasibilityPct = Number(
    clamp((simConfidencePct / 100) * 14.5 * ftlCausalityFactor, 0.4, 14.5).toFixed(1),
  );

  let bottleneckNote =
    'Experimental TRL 1–2: positive-energy Lentz PDEs are mathematically consistent, but macroscopic soliton coils remain unbuilt.';
  if (energyMarginPct < 45) {
    bottleneckNote = `Energy bottleneck at ${safeWarp.toFixed(1)}c: soliton demand (${Math.round(exoticFuelMassKg).toLocaleString()} kg eq.) exceeds 4.8 GW p-B11 continuous margin.`;
  } else if (thermalShieldPct < 55) {
    bottleneckNote = `Thermal bottleneck at ${safeWarp.toFixed(1)}c: blueshifted bow-shock flux requires active magnetic plasma ablation control.`;
  }

  return {
    simConfidencePct,
    realWorldFeasibilityPct,
    energyMarginPct,
    thermalShieldPct,
    metricStabilityPct,
    bottleneckNote,
  };
}

export function computeClientTelemetry(
  warpFactor: number,
  distanceLy: number,
): WarpTelemetry {
  const safeWarp = Math.max(warpFactor, 0.1);
  const bubbleRadiusM = 50.0;
  const symbolicMetricFactor = Math.pow(safeWarp, 2) * Math.pow(bubbleRadiusM, 2);

  const samples = 25;
  const step = 100.0 / (samples - 1);
  const sigma = 0.15;
  const denom = 2.0 * Math.tanh(sigma * bubbleRadiusM);
  const shapeValues: number[] = [];

  for (let i = 0; i < samples; i++) {
    const r = i * step;
    const f =
      (Math.tanh(sigma * (r + bubbleRadiusM)) -
        Math.tanh(sigma * (r - bubbleRadiusM))) /
      denom;
    shapeValues.push(f);
  }

  let wallGradientPeak = 0;
  const radialProfile: MetricRadialPoint[] = [];
  for (let i = 0; i < samples; i++) {
    let grad = 0;
    if (i === 0) {
      grad = (shapeValues[1] - shapeValues[0]) / step;
    } else if (i === samples - 1) {
      grad = (shapeValues[samples - 1] - shapeValues[samples - 2]) / step;
    } else {
      grad = (shapeValues[i + 1] - shapeValues[i - 1]) / (2 * step);
    }
    const absGrad = Math.abs(grad);
    wallGradientPeak = Math.max(wallGradientPeak, absGrad);
    radialProfile.push({
      radiusM: Number((i * step).toFixed(1)),
      shiftFactor: Number((shapeValues[i] * safeWarp).toFixed(3)),
      energyGradient: Number((absGrad * safeWarp * 10).toFixed(3)),
    });
  }

  const transitYears = distanceLy / safeWarp;
  const transitMonths = transitYears * 12.0;
  const exoticFuelMassKg = Number(
    (
      1480.0 *
      Math.pow(safeWarp / 10.0, 1.85) *
      (1.0 + Math.log10(distanceLy + 1.0) * 0.18)
    ).toFixed(2),
  );
  const hawkingBubbleTempK = Number(
    (2.725 + 0.68 * Math.pow(safeWarp, 1.42)).toFixed(2),
  );
  const gammaBurstOffsetAu = Number((4.2 + safeWarp * 1.06).toFixed(2));
  const viability = computeViabilityBreakdown(
    safeWarp,
    distanceLy,
    exoticFuelMassKg,
    hawkingBubbleTempK,
  );

  return {
    warpFactorC: safeWarp,
    apparentSpeedMs: safeWarp * SPEED_OF_LIGHT_MS,
    distanceLy,
    transitYears: Number(transitYears.toFixed(3)),
    transitMonths: Number(transitMonths.toFixed(2)),
    exoticFuelMassKg,
    hawkingBubbleTempK,
    gammaBurstOffsetAu,
    symbolicMetricFactor: Number(symbolicMetricFactor.toFixed(2)),
    wallGradientPeak: Number(wallGradientPeak.toFixed(5)),
    viability,
    radialProfile,
  };
}

export function computeSpacecraftEngineering(
  warpFactor: number,
  distanceLy: number,
  config: SpacecraftEngineeringConfig = {
    crewCount: 6,
    seedShipMassKg: 42800,
    shieldThicknessCm: 12,
  },
): SpacecraftEngineeringMetrics {
  const telemetry = computeClientTelemetry(warpFactor, distanceLy);
  const safeWarp = Math.max(warpFactor, 0.1);
  const safeDist = Math.max(distanceLy, 0.1);
  const crewCount = clamp(Math.round(config.crewCount), 0, 24);
  const seedShipMassKg = clamp(config.seedShipMassKg, 5000, 120000);
  const shieldThicknessCm = clamp(config.shieldThicknessCm, 2, 40);

  // p-B11 fusion drive scaling (baseline 4.8 GW at 10c)
  const fusionPowerGw = Number((2.2 + 2.6 * Math.pow(safeWarp / 10, 1.15)).toFixed(2));
  const wasteHeatGw = Number((fusionPowerGw * 0.34).toFixed(2));

  // Stefan-Boltzmann radiator area at T_rad = 1150 K, emissivity = 0.90 (two-sided panel -> factor 2)
  const wasteHeatWatts = wasteHeatGw * 1e9;
  const radFluxWPerM2 = 2 * 0.9 * STEFAN_BOLTZMANN * Math.pow(1150, 4);
  const radiatorAreaM2 = Math.round(wasteHeatWatts / radFluxWPerM2);

  // Mass breakdown (142m titanium-carbon truss + twin 28T REBCO toroids + p-B11 core + radiators)
  const hullAndCoilsKg = Math.round(185_000 + fusionPowerGw * 14_500 + radiatorAreaM2 * 4.2);

  // Forward parabolic deflector + BNNT hull liner (effective surface area ~680 m^2, density ~2,650 kg/m^3)
  const shieldMassKg = Math.round(680 * (shieldThicknessCm / 100) * 2650);

  // Centrifugal ring + ECLSS consumables (3,400 kg per crew member + 32,000 kg habitat ring)
  const crewAndHabitatKg = crewCount > 0 ? 32_000 + crewCount * 3_400 : 8_500;

  const totalDryMassKg = hullAndCoilsKg + shieldMassKg + crewAndHabitatKg + seedShipMassKg;
  const totalWithFuelKg = totalDryMassKg + Math.round(telemetry.exoticFuelMassKg);
  const totalLaunchMassTons = Number((totalWithFuelKg / 1000).toFixed(1));
  // Assuming 150 metric tons LEO payload per heavy-lift orbital assembly launch
  const heavyLiftLaunches = Math.max(1, Math.ceil(totalLaunchMassTons / 150));

  // 1550nm deep-space optical PPM laser downlink (1,400 kbps at 4.24 ly scaled by inverse square)
  const opticalLinkKbps = Number(
    clamp(1400 * Math.pow(4.24 / safeDist, 2), 0.01, 50_000).toFixed(2),
  );

  // 6-axis readiness profile
  const crewBioPct =
    crewCount === 0
      ? 100
      : Math.round(clamp(58 + shieldThicknessCm * 2.1 - Math.max(0, crewCount - 12) * 1.4, 25, 98));
  const isruRatioPct = Math.round(clamp((seedShipMassKg / totalDryMassKg) * 420, 20, 96));
  const opticalScorePct = Math.round(clamp(Math.log10(opticalLinkKbps * 100 + 1) * 18, 12, 98));

  const radarProfile: RadarAxisPoint[] = [
    { axis: 'Energy', score: telemetry.viability.energyMarginPct, fullMark: 100 },
    { axis: 'Thermal', score: telemetry.viability.thermalShieldPct, fullMark: 100 },
    { axis: 'Metric', score: telemetry.viability.metricStabilityPct, fullMark: 100 },
    { axis: 'Crew Bio', score: crewBioPct, fullMark: 100 },
    { axis: 'ISRU Mass', score: isruRatioPct, fullMark: 100 },
    { axis: 'Optical Comms', score: opticalScorePct, fullMark: 100 },
  ];

  return {
    fusionPowerGw,
    wasteHeatGw,
    radiatorAreaM2,
    hullAndCoilsKg,
    shieldMassKg,
    crewAndHabitatKg,
    seedShipMassKg,
    totalDryMassKg,
    totalLaunchMassTons,
    heavyLiftLaunches,
    opticalLinkKbps,
    radarProfile,
  };
}

export function formatTransitDuration(distanceLy: number, warpFactor: number): string {
  const transitYears = distanceLy / Math.max(warpFactor, 0.1);
  if (transitYears < 1) {
    return `${(transitYears * 12).toFixed(1)} months`;
  }
  if (transitYears < 1000) {
    return `${transitYears.toFixed(2)} years`;
  }
  return `${Math.round(transitYears).toLocaleString()} years`;
}
