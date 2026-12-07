import { SpaceWeatherSnapshot } from '../src/shared/warpTypes';
import { KM_TO_MILES } from '../src/utils/warpPhysics';

const NOAA_PLASMA_URL =
  'https://services.swpc.noaa.gov/products/solar-wind/plasma-2-hour.json';
const NOAA_KP_URL =
  'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
const NOAA_PROTON_URL =
  'https://services.swpc.noaa.gov/json/goes/primary/integral-protons-plot-6-hour.json';

function classifyKpScale(kp: number | null): string {
  if (kp === null) return 'Unknown';
  if (kp >= 9) return 'G5 Extreme';
  if (kp >= 8) return 'G4 Severe';
  if (kp >= 7) return 'G3 Strong';
  if (kp >= 6) return 'G2 Moderate';
  if (kp >= 5) return 'G1 Minor Storm';
  if (kp >= 4) return 'Active Magnetosphere';
  return 'G0 Quiet';
}

function buildShieldAdvisory(
  kp: number | null,
  solarWindKmS: number | null,
  protonFluxPfu: number | null,
): string {
  if ((protonFluxPfu ?? 0) >= 10 || (kp ?? 0) >= 5) {
    return 'Elevated solar energetic particle storm detected: arm 28T REBCO magnetic deflector prior to LEO bubble initiation (DEP-01).';
  }
  if ((solarWindKmS ?? 0) >= 600) {
    return 'High-speed solar wind stream active (>600 km/s / >1.34M mph): pre-bias forward BNNT/HfC deflector corona.';
  }
  return 'Quiet heliospheric weather at Earth-Moon L1: nominal DEP-01 soliton ignition window.';
}

export async function fetchLiveNoaaSpaceWeather(): Promise<SpaceWeatherSnapshot> {
  const fetchedAt = new Date().toISOString();
  try {
    const [plasmaRes, kpRes, protonRes] = await Promise.all([
      fetch(NOAA_PLASMA_URL, { signal: AbortSignal.timeout(8000) }),
      fetch(NOAA_KP_URL, { signal: AbortSignal.timeout(8000) }),
      fetch(NOAA_PROTON_URL, { signal: AbortSignal.timeout(8000) }),
    ]);

    let solarWindKmS: number | null = null;
    let plasmaDensityPcm3: number | null = null;
    if (plasmaRes.ok) {
      const rows = (await plasmaRes.json()) as string[][];
      for (let i = rows.length - 1; i >= 1; i--) {
        const density = Number(rows[i]?.[1]);
        const speed = Number(rows[i]?.[2]);
        if (Number.isFinite(speed) && speed > 0) {
          solarWindKmS = Number(speed.toFixed(1));
          plasmaDensityPcm3 = Number.isFinite(density) ? Number(density.toFixed(2)) : null;
          break;
        }
      }
    }

    let kpIndex: number | null = null;
    if (kpRes.ok) {
      const kpRows = (await kpRes.json()) as string[][];
      for (let i = kpRows.length - 1; i >= 1; i--) {
        const val = Number(kpRows[i]?.[1]);
        if (Number.isFinite(val)) {
          kpIndex = Number(val.toFixed(2));
          break;
        }
      }
    }

    let protonFluxPfu: number | null = null;
    if (protonRes.ok) {
      const pRows = (await protonRes.json()) as Array<{
        energy?: string;
        flux?: number;
      }>;
      for (let i = pRows.length - 1; i >= 0; i--) {
        if (pRows[i]?.energy === '>=10 MeV' && Number.isFinite(Number(pRows[i]?.flux))) {
          protonFluxPfu = Number(Number(pRows[i].flux).toFixed(3));
          break;
        }
      }
    }

    if (solarWindKmS === null && kpIndex === null && protonFluxPfu === null) {
      return {
        source: 'NOAA SWPC Live JSON',
        sourceStatus: 'UNAVAILABLE',
        solarWindKmS: null,
        solarWindKph: null,
        solarWindMph: null,
        plasmaDensityPcm3: null,
        kpIndex: null,
        geomagneticScale: 'Unavailable',
        protonFluxPfu: null,
        shieldAdvisory: 'NOAA SWPC live endpoints returned no valid observations.',
        fetchedAt,
        error: 'NOAA SWPC live endpoints unreachable or empty.',
      };
    }

    const solarWindKph = solarWindKmS !== null ? Math.round(solarWindKmS * 3600) : null;
    const solarWindMph =
      solarWindKph !== null ? Math.round(solarWindKph * KM_TO_MILES) : null;

    return {
      source: 'NOAA SWPC Live JSON',
      sourceStatus: 'LIVE',
      solarWindKmS,
      solarWindKph,
      solarWindMph,
      plasmaDensityPcm3,
      kpIndex,
      geomagneticScale: classifyKpScale(kpIndex),
      protonFluxPfu,
      shieldAdvisory: buildShieldAdvisory(kpIndex, solarWindKmS, protonFluxPfu),
      fetchedAt,
    };
  } catch (err) {
    return {
      source: 'NOAA SWPC Live JSON',
      sourceStatus: 'UNAVAILABLE',
      solarWindKmS: null,
      solarWindKph: null,
      solarWindMph: null,
      plasmaDensityPcm3: null,
      kpIndex: null,
      geomagneticScale: 'Unavailable',
      protonFluxPfu: null,
      shieldAdvisory: 'Live space weather feed offline; awaiting NOAA SWPC connectivity.',
      fetchedAt,
      error: err instanceof Error ? err.message : 'Failed to fetch NOAA SWPC telemetry.',
    };
  }
}
