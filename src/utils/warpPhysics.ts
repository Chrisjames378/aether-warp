import {
  FaultScenarioId,
  MetricRadialPoint,
  MultiLegRoutePlan,
  RadarAxisPoint,
  RouteLegSummary,
  SpacecraftEngineeringConfig,
  SpacecraftEngineeringMetrics,
  StarSystem,
  StressHeatmapCell,
  TrajectoryWaypoint,
  USD_TO_NZD,
  WarpTelemetry,
  WarpViabilityBreakdown,
} from '../shared/warpTypes';

export const SPEED_OF_LIGHT_MS = 299_792_458.0;
export const KM_PER_MILE = 1.609344;
export const KM_TO_MILES = 1 / KM_PER_MILE;
export const SPEED_OF_LIGHT_KPH = SPEED_OF_LIGHT_MS * 3.6;
export const SPEED_OF_LIGHT_MPH = SPEED_OF_LIGHT_KPH * KM_TO_MILES;
export const LIGHT_YEAR_KM = 9_460_730_472_580.8;
export const LIGHT_YEAR_MILES = LIGHT_YEAR_KM * KM_TO_MILES;
export const AU_TO_KM = 149_597_870.7;
export const AU_TO_MILES = AU_TO_KM * KM_TO_MILES;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function kmToLightYears(km: number): number {
  return Math.max(0.0001, km / LIGHT_YEAR_KM);
}

export function milesToLightYears(miles: number): number {
  return Math.max(0.0001, miles / LIGHT_YEAR_MILES);
}

export function formatScaledMagnitude(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1e15) {
    return value.toExponential(2).replace('e+', '×10^');
  }
  if (value >= 1e12) {
    return `${(value / 1e12).toFixed(2)}T`;
  }
  if (value >= 1e9) {
    return `${(value / 1e9).toFixed(2)}B`;
  }
  if (value >= 1e6) {
    return `${(value / 1e6).toFixed(2)}M`;
  }
  if (value >= 1e3) {
    return `${(value / 1e3).toFixed(1)}K`;
  }
  return value.toFixed(1);
}

export function formatAstronomicalDistance(
  value: number,
  unit: 'km' | 'mi',
): string {
  return `${formatScaledMagnitude(value)} ${unit}`;
}

export function formatWarpVelocityUnit(
  value: number,
  unit: 'kph' | 'mph',
): string {
  return `${formatScaledMagnitude(value)} ${unit === 'kph' ? 'km/h' : 'mph'}`;
}

function computeViabilityBreakdown(
  safeWarp: number,
  distanceLy: number,
  exoticFuelMassKg: number,
  hawkingBubbleTempK: number,
  shieldThicknessCm = 12,
): WarpViabilityBreakdown {
  const safeShield = clamp(shieldThicknessCm, 2, 40);
  const shieldThermalBonus = Math.max(0, safeShield - 12) * 0.6;
  const shieldStabilityBonus = Math.max(0, safeShield - 12) * 0.55;

  const energyMarginPct = Math.round(
    clamp(100 * Math.exp(-Math.max(0, exoticFuelMassKg - 900) / 14500), 6, 100),
  );

  const thermalLoadPenalty =
    Math.max(0, hawkingBubbleTempK - 8) * 0.42 + Math.max(0, safeWarp - 8) * 1.1;
  const thermalShieldPct = Math.round(
    clamp(97 - thermalLoadPenalty + shieldThermalBonus, 8, 100),
  );

  const distancePenalty = Math.log10(distanceLy + 1) * 1.85;
  const warpShearPenalty = Math.max(0, safeWarp - 4.5) * 0.72;
  const metricStabilityPct = Math.round(
    clamp(96.5 - distancePenalty - warpShearPenalty + shieldStabilityBonus, 12, 100),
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
  if (simConfidencePct === 100) {
    bottleneckNote = `100% Simulation Integrity achieved at ${safeWarp.toFixed(1)}c (${safeShield} cm HfC/BNNT shield). Experimental real-world TRL 1–2 remains ${realWorldFeasibilityPct.toFixed(1)}%.`;
  } else if (energyMarginPct < 45) {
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
  shieldThicknessCm = 12,
): WarpTelemetry {
  const safeWarp = Math.max(warpFactor, 0.1);
  const safeDistanceLy = Math.max(distanceLy, 0.0001);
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

  const transitYears = safeDistanceLy / safeWarp;
  const transitMonths = transitYears * 12.0;
  const exoticFuelMassKg = Number(
    (
      1480.0 *
      Math.pow(safeWarp / 10.0, 1.85) *
      (1.0 + Math.log10(safeDistanceLy + 1.0) * 0.18)
    ).toFixed(2),
  );
  const hawkingBubbleTempK = Number(
    (2.725 + 0.68 * Math.pow(safeWarp, 1.42)).toFixed(2),
  );
  const gammaBurstOffsetAu = Number((4.2 + safeWarp * 1.06).toFixed(2));
  const gammaBurstOffsetKm = Math.round(gammaBurstOffsetAu * AU_TO_KM);
  const gammaBurstOffsetMiles = Math.round(gammaBurstOffsetAu * AU_TO_MILES);

  // ISM neutral hydrogen / proton encounter scaling at bow-shock boundary
  const bowShockFluxWm2 = Number(
    (4.2e4 * Math.pow(safeWarp / 10.0, 2.35)).toFixed(0),
  );
  const ismProtonEnergyKev = Number((18.5 * Math.pow(safeWarp / 10.0, 1.55)).toFixed(1));

  const distanceKm = safeDistanceLy * LIGHT_YEAR_KM;
  const distanceMiles = safeDistanceLy * LIGHT_YEAR_MILES;
  const apparentSpeedMs = safeWarp * SPEED_OF_LIGHT_MS;
  const apparentSpeedKph = safeWarp * SPEED_OF_LIGHT_KPH;
  const apparentSpeedMph = safeWarp * SPEED_OF_LIGHT_MPH;
  const opticalSignalRoundTripYears = Number((safeDistanceLy * 2).toFixed(2));

  const viability = computeViabilityBreakdown(
    safeWarp,
    safeDistanceLy,
    exoticFuelMassKg,
    hawkingBubbleTempK,
    shieldThicknessCm,
  );

  return {
    warpFactorC: safeWarp,
    apparentSpeedMs,
    apparentSpeedKph,
    apparentSpeedMph,
    distanceLy: safeDistanceLy,
    distanceKm,
    distanceMiles,
    transitYears: Number(transitYears.toFixed(3)),
    transitMonths: Number(transitMonths.toFixed(2)),
    exoticFuelMassKg,
    hawkingBubbleTempK,
    gammaBurstOffsetAu,
    gammaBurstOffsetKm,
    gammaBurstOffsetMiles,
    bowShockFluxWm2,
    ismProtonEnergyKev,
    opticalSignalRoundTripYears,
    symbolicMetricFactor: Number(symbolicMetricFactor.toFixed(2)),
    wallGradientPeak: Number(wallGradientPeak.toFixed(5)),
    viability,
    radialProfile,
  };
}

export interface WarpEnvelopeOptimization {
  optimalWarpFactor: number;
  optimalShieldThicknessCm: number;
  projectedSimConfidencePct: number;
  projectedRealWorldFeasibilityPct: number;
}

export function computeOptimalWarpEnvelope(
  distanceLy: number,
  config: SpacecraftEngineeringConfig = {
    crewCount: 6,
    seedShipMassKg: 42800,
    shieldThicknessCm: 12,
  },
): WarpEnvelopeOptimization {
  let best: WarpEnvelopeOptimization = {
    optimalWarpFactor: 1,
    optimalShieldThicknessCm: clamp(config.shieldThicknessCm, 12, 40),
    projectedSimConfidencePct: 0,
    projectedRealWorldFeasibilityPct: 0,
  };

  for (let warp = 50; warp >= 1; warp -= 0.5) {
    for (let shield = 12; shield <= 40; shield += 2) {
      const tel = computeClientTelemetry(warp, distanceLy, shield);
      if (tel.viability.simConfidencePct === 100) {
        return {
          optimalWarpFactor: Number(warp.toFixed(1)),
          optimalShieldThicknessCm: shield,
          projectedSimConfidencePct: tel.viability.simConfidencePct,
          projectedRealWorldFeasibilityPct: tel.viability.realWorldFeasibilityPct,
        };
      }
      if (tel.viability.simConfidencePct > best.projectedSimConfidencePct) {
        best = {
          optimalWarpFactor: Number(warp.toFixed(1)),
          optimalShieldThicknessCm: shield,
          projectedSimConfidencePct: tel.viability.simConfidencePct,
          projectedRealWorldFeasibilityPct: tel.viability.realWorldFeasibilityPct,
        };
      }
    }
  }
  return best;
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
  const crewCount = clamp(Math.round(config.crewCount), 0, 24);
  const seedShipMassKg = clamp(config.seedShipMassKg, 5000, 120000);
  const shieldThicknessCm = clamp(config.shieldThicknessCm, 2, 40);
  const telemetry = computeClientTelemetry(warpFactor, distanceLy, shieldThicknessCm);
  const safeWarp = Math.max(warpFactor, 0.1);
  const safeDist = Math.max(distanceLy, 0.1);

  const fusionPowerGw = Number((2.2 + 2.6 * Math.pow(safeWarp / 10, 1.15)).toFixed(2));
  const wasteHeatGw = Number((fusionPowerGw * 0.34).toFixed(2));

  const wasteHeatWatts = wasteHeatGw * 1e9;
  const radFluxWPerM2 = 2 * 0.9 * 5.670374419e-8 * Math.pow(1150, 4);
  const radiatorAreaM2 = Math.round(wasteHeatWatts / radFluxWPerM2);

  const hullAndCoilsKg = Math.round(185_000 + fusionPowerGw * 14_500 + radiatorAreaM2 * 4.2);
  const shieldMassKg = Math.round(680 * (shieldThicknessCm / 100) * 2650);
  const crewAndHabitatKg = crewCount > 0 ? 32_000 + crewCount * 3_400 : 8_500;

  const totalDryMassKg = hullAndCoilsKg + shieldMassKg + crewAndHabitatKg + seedShipMassKg;
  const totalWithFuelKg = totalDryMassKg + Math.round(telemetry.exoticFuelMassKg);
  const totalLaunchMassTons = Number((totalWithFuelKg / 1000).toFixed(1));
  const heavyLiftLaunches = Math.max(1, Math.ceil(totalLaunchMassTons / 150));

  // Reusable heavy-lift orbital assembly (~$12.5M/flight cadence baseline)
  const launchCampaignCostUsdM = Number((heavyLiftLaunches * 12.5).toFixed(1));
  // p-B11 fusion propellant consumption (~0.18 kg/GW-day * transit days, capped cleanly)
  const fusionFuelBurnKg = Math.round(
    fusionPowerGw * 0.18 * Math.min(telemetry.transitYears * 365.25, 365_000),
  );
  const magneticStandoffTesla = Number((18.0 + safeWarp * 0.42).toFixed(1));

  const opticalLinkKbps = Number(
    clamp(1400 * Math.pow(4.24 / safeDist, 2), 0.01, 50_000).toFixed(2),
  );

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
    launchCampaignCostUsdM,
    fusionFuelBurnKg,
    magneticStandoffTesla,
    radarProfile,
  };
}

export function computeTrajectoryProfile(
  warpFactor: number,
  distanceLy: number,
  shieldThicknessCm = 12,
): TrajectoryWaypoint[] {
  const safeWarp = Math.max(warpFactor, 0.1);
  const safeDistLy = Math.max(distanceLy, 0.0001);
  const totalTel = computeClientTelemetry(safeWarp, safeDistLy, shieldThicknessCm);

  const stages: Array<{
    phaseCode: string;
    label: string;
    progressPct: number;
    velFraction: number;
  }> = [
    { phaseCode: 'DEP-01', label: 'LEO Departure & Bubble Arming', progressPct: 0, velFraction: 0.15 },
    { phaseCode: 'RMP-02', label: 'Heliosphere Soliton Ramp-Up', progressPct: 10, velFraction: 0.65 },
    { phaseCode: 'CRZ-03', label: 'Deep ISM Superluminal Cruise', progressPct: 50, velFraction: 1.0 },
    { phaseCode: 'DEC-04', label: 'Terminal Collapse Gamma Offset', progressPct: 90, velFraction: 0.45 },
    { phaseCode: 'ORB-05', label: 'Exoplanet Orbital Capture', progressPct: 100, velFraction: 0.05 },
  ];

  return stages.map((st) => {
    const frac = st.progressPct / 100;
    const distanceCoveredLy = Number((safeDistLy * frac).toFixed(4));
    const distanceCoveredKm = distanceCoveredLy * LIGHT_YEAR_KM;
    const distanceCoveredMiles = distanceCoveredLy * LIGHT_YEAR_MILES;
    const distanceRemainingKm = Math.max(0, totalTel.distanceKm - distanceCoveredKm);
    const distanceRemainingMiles = Math.max(0, totalTel.distanceMiles - distanceCoveredMiles);
    const velocityC = Number(Math.max(0.1, safeWarp * st.velFraction).toFixed(2));
    const stageTel = computeClientTelemetry(velocityC, safeDistLy, shieldThicknessCm);
    const elapsedYears = Number((totalTel.transitYears * frac).toFixed(3));

    return {
      phaseCode: st.phaseCode,
      label: st.label,
      progressPct: st.progressPct,
      distanceCoveredLy,
      distanceCoveredKm,
      distanceCoveredMiles,
      distanceRemainingKm,
      distanceRemainingMiles,
      velocityC,
      velocityKph: stageTel.apparentSpeedKph,
      velocityMph: stageTel.apparentSpeedMph,
      elapsedYears,
      hawkingTempK: stageTel.hawkingBubbleTempK,
      bowShockFluxWm2: stageTel.bowShockFluxWm2,
    };
  });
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

export const HEATMAP_WARP_ROWS = [5, 10, 15, 20, 25, 35, 50] as const;
export const HEATMAP_SHIELD_COLS = [4, 8, 12, 18, 24, 32, 40] as const;

export function computeThermalCostHeatmap(
  distanceLy: number,
  config: SpacecraftEngineeringConfig,
): StressHeatmapCell[] {
  const cells: StressHeatmapCell[] = [];
  for (const warpFactor of HEATMAP_WARP_ROWS) {
    for (const shieldThicknessCm of HEATMAP_SHIELD_COLS) {
      const tel = computeClientTelemetry(warpFactor, distanceLy, shieldThicknessCm);
      const eng = computeSpacecraftEngineering(warpFactor, distanceLy, {
        ...config,
        shieldThicknessCm,
      });
      cells.push({
        warpFactor,
        shieldThicknessCm,
        simConfidencePct: tel.viability.simConfidencePct,
        hawkingTempK: tel.hawkingBubbleTempK,
        bowShockKwM2: Number((tel.bowShockFluxWm2 / 1000).toFixed(1)),
        launchCampaignCostUsdM: eng.launchCampaignCostUsdM,
        realWorldFeasibilityPct: tel.viability.realWorldFeasibilityPct,
      });
    }
  }
  return cells;
}

export function computeMultiLegRoutePlan(
  waypointStars: StarSystem[],
  warpFactor: number,
  config: SpacecraftEngineeringConfig,
): MultiLegRoutePlan {
  const safeWarp = Math.max(warpFactor, 0.1);
  const legs: RouteLegSummary[] = [];
  let prevDistFromEarth = 0;
  let prevName = 'Earth Orbit (LEO)';
  let totalDistanceLy = 0;
  let totalTransitYears = 0;
  let totalExoticFuelKg = 0;
  let totalFusionBurnKg = 0;
  let totalLaunches = 0;
  let totalCostUsdM = 0;
  let maxOpticalRelayHopYears = 0;

  waypointStars.forEach((star, idx) => {
    const legDistanceLy =
      idx === 0
        ? Math.max(0.0001, star.distanceLy)
        : Math.max(
            0.5,
            Math.abs(star.distanceLy - prevDistFromEarth) +
              0.35 * Math.min(star.distanceLy, prevDistFromEarth),
          );
    const tel = computeClientTelemetry(
      safeWarp,
      legDistanceLy,
      config.shieldThicknessCm,
    );
    const eng = computeSpacecraftEngineering(safeWarp, legDistanceLy, config);
    const legDistanceKm = legDistanceLy * LIGHT_YEAR_KM;
    const legDistanceMiles = legDistanceLy * LIGHT_YEAR_MILES;
    const opticalRelayLatencyYears = Number(legDistanceLy.toFixed(2));

    // Only the initial orbital assembly launch count is required once; subsequent legs burn incremental propellant
    const legLaunches = idx === 0 ? eng.heavyLiftLaunches : Math.max(1, Math.ceil(eng.fusionFuelBurnKg / 150_000));
    const legCostUsdM = Number((legLaunches * 12.5).toFixed(1));

    legs.push({
      legIndex: idx + 1,
      fromName: prevName,
      toStarId: star.id,
      toName: star.shortName,
      legDistanceLy: Number(legDistanceLy.toFixed(2)),
      legDistanceKm,
      legDistanceMiles,
      transitDuration: formatTransitDuration(legDistanceLy, safeWarp),
      transitYears: tel.transitYears,
      exoticFuelMassKg: Math.round(tel.exoticFuelMassKg),
      fusionFuelBurnKg: eng.fusionFuelBurnKg,
      opticalRelayLatencyYears,
      heavyLiftLaunches: legLaunches,
      legCostUsdM,
    });

    totalDistanceLy += legDistanceLy;
    totalTransitYears += tel.transitYears;
    totalExoticFuelKg += tel.exoticFuelMassKg;
    totalFusionBurnKg += eng.fusionFuelBurnKg;
    totalLaunches += legLaunches;
    totalCostUsdM += legCostUsdM;
    maxOpticalRelayHopYears = Math.max(maxOpticalRelayHopYears, opticalRelayLatencyYears);

    prevDistFromEarth = star.distanceLy;
    prevName = star.shortName;
  });

  const roundedDistLy = Number(totalDistanceLy.toFixed(2));
  return {
    warpFactor: safeWarp,
    legs,
    totalDistanceLy: roundedDistLy,
    totalDistanceKm: roundedDistLy * LIGHT_YEAR_KM,
    totalDistanceMiles: roundedDistLy * LIGHT_YEAR_MILES,
    totalTransitYears: Number(totalTransitYears.toFixed(3)),
    totalTransitLabel: formatTransitDuration(roundedDistLy, safeWarp),
    totalExoticFuelKg: Math.round(totalExoticFuelKg),
    totalFusionBurnKg: Math.round(totalFusionBurnKg),
    totalLaunches,
    totalCostUsdM: Number(totalCostUsdM.toFixed(1)),
    totalCostNzdM: Number((totalCostUsdM * USD_TO_NZD).toFixed(1)),
    maxOpticalRelayHopYears,
    updatedAt: new Date().toISOString(),
  };
}

export const FAULT_SCENARIO_CATALOG: Record<
  Exclude<FaultScenarioId, 'NONE'>,
  {
    id: Exclude<FaultScenarioId, 'NONE'>;
    title: string;
    severity: 'warning' | 'critical';
    summary: string;
    shieldDropCm: number;
    tempPenaltyK: number;
  }
> = {
  REBCO_QUENCH: {
    id: 'REBCO_QUENCH',
    title: '28T REBCO Toroid Quench',
    severity: 'critical',
    summary: 'Asymmetric magnetic quench detected on aft superconducting toroid; standoff field dropping.',
    shieldDropCm: 6,
    tempPenaltyK: 34,
  },
  ISM_DUST_SPIKE: {
    id: 'ISM_DUST_SPIKE',
    title: 'Dense ISM Dust Grain Cloud',
    severity: 'warning',
    summary: 'Neutral hydrogen & silicate micro-grain impact flux surging across forward HfC deflector.',
    shieldDropCm: 4,
    tempPenaltyK: 22,
  },
  PB11_THERMAL_SURGE: {
    id: 'PB11_THERMAL_SURGE',
    title: 'p-B11 Core Radiator Surge',
    severity: 'warning',
    summary: 'Fusion waste-heat rejection loop exceeding 1150 K carbon-carbon radiator threshold.',
    shieldDropCm: 2,
    tempPenaltyK: 41,
  },
  BOW_COLLAPSE: {
    id: 'BOW_COLLAPSE',
    title: 'Soliton Bow-Shock Instability',
    severity: 'critical',
    summary: 'Forward York-time metric wall shear oscillating; emergency gamma-offset corridor armed.',
    shieldDropCm: 8,
    tempPenaltyK: 52,
  },
};

