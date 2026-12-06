import { WarpTelemetry } from '../src/shared/warpTypes';
import { computeClientTelemetry } from '../src/utils/warpPhysics';

export function calculateMissionTelemetry(
  warpFactor: number,
  distanceLy: number,
): WarpTelemetry {
  return computeClientTelemetry(warpFactor, distanceLy);
}
