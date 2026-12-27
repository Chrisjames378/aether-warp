import { useMemo, useState } from 'react';
import { propagatePerturbedOrbit, compareOrbitTimeSteps } from '../shared/perturbedOrbit';
import { calculateOrbitScenarioEnvelope } from '../shared/orbitScenarioEnvelope';
import { exportOrbitTrajectory } from '../shared/orbitTrajectoryExport';
import {
  calculateMassBudget, calculatePowerBudget, calculatePropulsionBudget,
  calculateRadiatorArea, calculateRadioLinkBudget,
} from '../shared/spacecraftSystemsBudgets';
import { calculateSpacecraftBudgetSensitivity } from '../shared/spacecraftBudgetSensitivity';
import { assessCadManufacturability } from '../shared/cadManufacturingReview';
import { assessCryosleepProgrammeCoverage } from '../shared/cryosleepEvidenceReview';
import { buildUnifiedFleetReadinessRegister } from '../shared/fleetEngineeringReadiness';
import { buildFleetRequirementRegister } from '../shared/engineeringRequirements';
import { buildFleetCadAssociationRegister } from '../shared/fleetCadAssociation';

type Tab = 'orbit' | 'budgets' | 'cad' | 'fleet' | 'requirements' | 'evidence' | 'cryosleep';
const inputClass = 'mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100';
const labelClass = 'block text-[10px] text-slate-400';
const cardClass = 'rounded-xl border border-slate-800 bg-[#0b1423] p-4';
const numberValue = (value: number, digits = 2) => Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: digits }) : '—';

export function EngineeringAssuranceWorkbench({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('orbit');
  const fleetReadiness = useMemo(() => buildUnifiedFleetReadinessRegister(), []);
  const requirementRegister = useMemo(() => buildFleetRequirementRegister(), []);
  const cadAssociationRegister = useMemo(() => buildFleetCadAssociationRegister(), []);
  const [j2Enabled, setJ2Enabled] = useState(true);
  const [thirdBodyEnabled, setThirdBodyEnabled] = useState(false);
  const [durationHours, setDurationHours] = useState('3');
  const [stepSeconds, setStepSeconds] = useState('30');
  const [massReserve, setMassReserve] = useState('0.15');
  const [powerGeneration, setPowerGeneration] = useState('5000');
  const [rejectedHeat, setRejectedHeat] = useState('12000');
  const [cadProcess, setCadProcess] = useState('cnc-machining');
  const [cadHash, setCadHash] = useState('a'.repeat(64));
  const [cadWall, setCadWall] = useState('2');
  const [cadTolerance, setCadTolerance] = useState('0.1');
  const [cadMaterial, setCadMaterial] = useState('Material specification to be confirmed');
  const [cadLoads, setCadLoads] = useState(false);
  const [cadAllowables, setCadAllowables] = useState(false);
  const [cadQualification, setCadQualification] = useState(false);

  const orbit = useMemo(() => {
    try {
      return propagatePerturbedOrbit({
        positionM: [7_000_000, 0, 0],
        velocityMps: [0, 7_546.05329, 0],
        gravitationalParameterM3ps2: 3.986004418e14,
        primaryBodyRadiusM: 6_371_000,
        j2ReferenceRadiusM: 6_378_137,
        durationS: Number(durationHours) * 3600,
        timeStepS: Number(stepSeconds),
        ...(j2Enabled ? { primaryJ2: 1.08262668e-3, j2ReferenceRadiusM: 6_378_137 } : {}),
        ...(thirdBodyEnabled ? { thirdBody: { gravitationalParameterM3ps2: 1.32712440018e20, positionFromPrimaryM: [149_597_870_700, 0, 0] as [number, number, number] } } : {}),
      });
    } catch (error) { return { error: error instanceof Error ? error.message : 'Invalid orbit inputs' } as const; }
  }, [durationHours, stepSeconds, j2Enabled, thirdBodyEnabled]);

  const orbitSensitivity = useMemo(() => {
    try {
      return calculateOrbitScenarioEnvelope({
        nominal: {
          positionM: [7_000_000, 0, 0], velocityMps: [0, 7_546.05329, 0],
          gravitationalParameterM3ps2: 3.986004418e14, primaryBodyRadiusM: 6_371_000,
          j2ReferenceRadiusM: 6_378_137, durationS: Number(durationHours) * 3600,
          timeStepS: Number(stepSeconds),
          ...(j2Enabled ? { primaryJ2: 1.08262668e-3 } : {}),
          ...(thirdBodyEnabled ? { thirdBody: { gravitationalParameterM3ps2: 1.32712440018e20, positionFromPrimaryM: [149_597_870_700, 0, 0] as [number, number, number] } } : {}),
        }, variationFraction: 0.001,
      });
    } catch (error) { return { error: error instanceof Error ? error.message : 'Scenario sensitivity unavailable' } as const; }
  }, [durationHours, stepSeconds, j2Enabled, thirdBodyEnabled]);

  const convergence = useMemo(() => {
    if (Number(stepSeconds) <= 1 || Number(stepSeconds) > 1800) return null;
    try {
      return compareOrbitTimeSteps({
        positionM: [7_000_000, 0, 0], velocityMps: [0, 7_546.05329, 0],
        gravitationalParameterM3ps2: 3.986004418e14, primaryBodyRadiusM: 6_371_000,
        durationS: Number(durationHours) * 3600, timeStepS: Number(stepSeconds),
        ...(j2Enabled ? { primaryJ2: 1.08262668e-3, j2ReferenceRadiusM: 6_378_137 } : {}),
      }, Number(stepSeconds), Number(stepSeconds) / 2);
    } catch { return null; }
  }, [durationHours, stepSeconds, j2Enabled]);

  const budgets = useMemo(() => {
    try {
      const mass = calculateMassBudget({
        structureKg: 42_600, propulsionDryKg: 5_000, propellantKg: 31_400,
        powerKg: 2_000, thermalKg: 1_500, avionicsKg: 800,
        lifeSupportKg: 1_200, payloadKg: 8_500, crewKg: 900,
        reserveFraction: Number(massReserve),
      });
      const propulsion = calculatePropulsionBudget({
        dryMassKg: mass.dryMassKg, payloadMassKg: 0, propellantMassKg: 31_400,
        specificImpulseS: 450, thrustN: 250_000,
      });
      const power = calculatePowerBudget({
        generationW: Number(powerGeneration), reserveFraction: 0.2,
        loads: [
          { id: 'avionics', name: 'Avionics', peakW: 900, dutyCycle: 1 },
          { id: 'life-support', name: 'Life support', peakW: 2_000, dutyCycle: 1 },
          { id: 'thermal', name: 'Thermal control', peakW: 1_800, dutyCycle: 0.7 },
          { id: 'communications', name: 'Communications', peakW: 1_200, dutyCycle: 0.25 },
        ],
      });
      const radiator = calculateRadiatorArea({
        rejectedHeatW: Number(rejectedHeat), emissivity: 0.9,
        radiatorTemperatureK: 350, sinkTemperatureK: 3, viewFactor: 0.8,
      });
      const radio = calculateRadioLinkBudget({
        frequencyHz: 8.4e9, rangeM: 1.5e11, transmitPowerW: 50,
        transmitGainDbi: 45, receiveGainDbi: 65, systemLossDb: 4,
        bandwidthHz: 1e6, noiseFigureDb: 2, requiredSnrDb: 10,
      });
      const sensitivity = calculateSpacecraftBudgetSensitivity({
        mass: {
          structureKg: 42_600, propulsionDryKg: 5_000, propellantKg: 31_400,
          powerKg: 2_000, thermalKg: 1_500, avionicsKg: 800,
          lifeSupportKg: 1_200, payloadKg: 8_500, crewKg: 900,
          reserveFraction: Number(massReserve),
        },
        propulsion: { specificImpulseS: 450, thrustN: 250_000 },
        power: {
          generationW: Number(powerGeneration), reserveFraction: 0.2,
          loads: [
            { id: 'avionics', name: 'Avionics', peakW: 900, dutyCycle: 1 },
            { id: 'life-support', name: 'Life support', peakW: 2_000, dutyCycle: 1 },
            { id: 'thermal', name: 'Thermal control', peakW: 1_800, dutyCycle: 0.7 },
            { id: 'communications', name: 'Communications', peakW: 1_200, dutyCycle: 0.25 },
          ],
        },
        radiator: {
          rejectedHeatW: Number(rejectedHeat), emissivity: 0.9,
          radiatorTemperatureK: 350, sinkTemperatureK: 3, viewFactor: 0.8,
        },
        radio: {
          frequencyHz: 8.4e9, rangeM: 1.5e11, transmitPowerW: 50,
          transmitGainDbi: 45, receiveGainDbi: 65, systemLossDb: 4,
          bandwidthHz: 1e6, noiseFigureDb: 2, requiredSnrDb: 10,
        },
      });
      return { mass, propulsion, power, radiator, radio, sensitivity };
    } catch (error) { return { error: error instanceof Error ? error.message : 'Invalid budget inputs' } as const; }
  }, [massReserve, powerGeneration, rejectedHeat]);

  const cad = useMemo(() => {
    try {
      return assessCadManufacturability({
        modelSha256: cadHash, process: cadProcess as 'cnc-machining' | 'sheet-metal' | 'additive-metal' | 'polymer-additive' | 'composite-layup' | 'welded-assembly' | 'unknown',
        materialSpecification: cadMaterial, minimumWallThicknessMm: Number(cadWall),
        minimumFeatureSizeMm: 1, minimumInternalRadiusMm: 1, toleranceMm: Number(cadTolerance),
        maximumPartEnvelopeMm: [100, 100, 100], estimatedPartMassKg: 10,
        inspectionMethod: 'Specify drawing-linked inspection / NDT plan',
        criticalInterfacesDefined: true, loadCasesLinked: cadLoads,
        materialAllowablesLinked: cadAllowables, processQualificationLinked: cadQualification,
      });
    } catch (error) { return { error: error instanceof Error ? error.message : 'Invalid CAD inputs' } as const; }
  }, [cadHash, cadProcess, cadMaterial, cadWall, cadTolerance, cadLoads, cadAllowables, cadQualification]);

  if (!isOpen) return null;

  const tabs: { id: Tab; label: string }[] = [
    { id: 'orbit', label: 'Orbit & perturbations' },
    { id: 'budgets', label: 'Mass / propulsion / systems' },
    { id: 'cad', label: 'CAD manufacturing' },
    { id: 'fleet', label: 'Fleet evidence gaps' },
    { id: 'requirements', label: 'Requirements & defects' },
    { id: 'evidence', label: 'Evidence storage' },
    { id: 'cryosleep', label: 'Cryosleep research' },
  ];

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="engineering-assurance-title" className="my-auto w-full max-w-6xl overflow-hidden rounded-2xl border border-cyan-900/60 bg-[#070d18] shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0b1423] px-5 py-4">
          <div><p className="font-mono text-[9px] uppercase tracking-[0.2em] text-cyan-400">Aether Warp · Engineering assurance</p><h2 id="engineering-assurance-title" className="mt-1 text-lg font-semibold text-slate-100">Integrated engineering workbench</h2><p className="mt-1 text-[10px] text-slate-400">Five connected engineering workstreams · transparent assumptions · human review required</p></div>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200">Close</button>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b border-slate-800 bg-[#080f1c] p-2" aria-label="Engineering workstreams">
          {tabs.map((item) => <button key={item.id} type="button" onClick={() => setTab(item.id)} aria-pressed={tab === item.id} className={`shrink-0 rounded-lg px-3 py-2 text-[10px] ${tab === item.id ? 'border border-cyan-500/40 bg-cyan-500/10 text-cyan-200' : 'text-slate-400 hover:bg-slate-800'}`}>{item.label}</button>)}
        </nav>
        <div className="max-h-[72vh] overflow-y-auto p-4 sm:p-5">
          {tab === 'orbit' && <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Force model controls</h3><p className="mt-1 text-[10px] text-slate-400">Earth-like reference orbit; illustrative constants.</p>
              <label className={labelClass + ' mt-3'}>Propagation duration (hours)<input type="number" min="0.01" max="8760" step="0.5" value={durationHours} onChange={(e) => setDurationHours(e.target.value)} className={inputClass} /></label>
              <label className={labelClass + ' mt-3'}>Maximum step (seconds)<input type="number" min="0.1" max="3600" step="1" value={stepSeconds} onChange={(e) => setStepSeconds(e.target.value)} className={inputClass} /></label>
              <label className="mt-3 flex items-center gap-2 text-[10px] text-slate-300"><input type="checkbox" checked={j2Enabled} onChange={(e) => setJ2Enabled(e.target.checked)} /> Primary J2 oblateness</label>
              <label className="mt-2 flex items-center gap-2 text-[10px] text-slate-300"><input type="checkbox" checked={thirdBodyEnabled} onChange={(e) => setThirdBodyEnabled(e.target.checked)} /> Solar third-body tide (fixed position)</label>
              <p className="mt-4 text-[9px] leading-relaxed text-amber-200">The third-body ephemeris is frozen for this run. It is not a real date-specific planetary position.</p>
            </div>
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Trajectory results</h3>
              {'error' in orbit ? <p role="alert" className="mt-3 text-xs text-rose-300">{orbit.error}</p> : <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[
                  ['Force model', orbit.forceModel], ['States', orbit.states.length.toString()],
                  ['Final radius', numberValue(orbit.states.at(-1)!.radiusM / 1000) + ' km'],
                  ['Energy drift', numberValue(orbit.relativeEnergyDrift * 100, 6) + '%'],
                ].map(([name, value]) => <div key={name} className="rounded-lg bg-slate-950 p-3"><p className="text-[9px] text-slate-500">{name}</p><p className="mt-1 break-words text-xs font-semibold text-cyan-200">{value}</p></div>)}</div>
                <p className="mt-3 text-[10px] text-slate-300">Angular momentum diagnostic: {numberValue(orbit.relativeAngularMomentumDrift * 100, 6)}% relative change. Non-central perturbations mean two-body invariants need not remain constant.</p>
                {convergence && <p className="mt-2 text-[10px] text-slate-400">Step-halving sensitivity: {numberValue(convergence.positionDifferenceM, 4)} m position difference; {numberValue(convergence.velocityDifferenceMps, 6)} m/s velocity difference.</p>}
                {'error' in orbitSensitivity ? <p role="alert" className="mt-2 text-[10px] text-rose-300">Scenario sensitivity: {orbitSensitivity.error}</p> : <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 p-3"><p className="text-[10px] font-semibold text-slate-200">Coupled orbital input sensitivity (±0.1%)</p><p className="mt-1 text-[10px] text-slate-400">Final radius envelope: {numberValue(orbitSensitivity.envelope.finalRadiusM.min / 1000, 3)}–{numberValue(orbitSensitivity.envelope.finalRadiusM.max / 1000, 3)} km</p><p className="text-[10px] text-slate-400">Final speed envelope: {numberValue(orbitSensitivity.envelope.finalSpeedMps.min, 3)}–{numberValue(orbitSensitivity.envelope.finalSpeedMps.max, 3)} m/s</p><p className="mt-1 text-[9px] text-amber-200">Deterministic coupled scenario only; not covariance, Monte Carlo or a validated mission uncertainty bound.</p></div>}
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { const blob = new Blob([exportOrbitTrajectory(orbit, 'csv')], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'aether-warp-orbit-trajectory.csv'; anchor.click(); URL.revokeObjectURL(url); }} className="rounded-lg border border-cyan-800 px-3 py-2 text-[10px] text-cyan-200">Export CSV</button><button type="button" onClick={() => { const blob = new Blob([exportOrbitTrajectory(orbit, 'json')], { type: 'application/json;charset=utf-8' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'aether-warp-orbit-trajectory.json'; anchor.click(); URL.revokeObjectURL(url); }} className="rounded-lg border border-cyan-800 px-3 py-2 text-[10px] text-cyan-200">Export JSON</button></div>
                <p className="mt-3 text-[9px] text-slate-500">{orbit.assumptions.join(' ')}</p>
              </>}
            </div>
          </div>}
          {tab === 'budgets' && <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={labelClass}>Mass reserve fraction<input type="number" min="0" max="1" step="0.01" value={massReserve} onChange={(e) => setMassReserve(e.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Power generation (W)<input type="number" min="0" value={powerGeneration} onChange={(e) => setPowerGeneration(e.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Rejected heat (W)<input type="number" min="0" value={rejectedHeat} onChange={(e) => setRejectedHeat(e.target.value)} className={inputClass} /></label>
            </div>
            {'error' in budgets ? <p role="alert" className="text-xs text-rose-300">{budgets.error}</p> : <div className="grid gap-3 md:grid-cols-2">
              <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Mass & propulsion scenario</h3><p className="mt-2 text-xs text-cyan-200">Dry mass: {numberValue(budgets.mass.dryMassKg)} kg</p><p className="text-xs text-cyan-200">Wet mass: {numberValue(budgets.mass.wetMassKg)} kg</p><p className="text-xs text-cyan-200">With reserve: {numberValue(budgets.mass.planningMassWithReserveKg)} kg</p><p className="mt-2 text-xs text-slate-300">Ideal delta-v: {numberValue(budgets.propulsion.idealDeltaVKmps, 4)} km/s</p><p className="text-xs text-slate-300">Ideal burn time: {numberValue(budgets.propulsion.idealBurnDurationS / 3600)} h</p></div>
              <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Power & thermal scenario</h3><p className="mt-2 text-xs text-slate-300">Average power margin: {numberValue(budgets.power.averageMarginW)} W · {budgets.power.averageStatus}</p><p className="text-xs text-slate-300">Radiator area: {numberValue(budgets.radiator.requiredAreaM2)} m²</p><p className="mt-2 text-[9px] text-slate-500">{budgets.radiator.assumptions.join(' ')}</p></div>
              <div className={cardClass + ' md:col-span-2'}><h3 className="text-xs font-semibold text-slate-100">Communications link scenario</h3><p className="mt-2 text-xs text-slate-300">Free-space loss: {numberValue(budgets.radio.freeSpacePathLossDb)} dB · SNR: {numberValue(budgets.radio.receivedSnrDb)} dB · Margin: {numberValue(budgets.radio.linkMarginDb)} dB</p><p className="text-[9px] text-slate-500">{budgets.radio.assumptions.join(' ')}</p></div>
            </div>}
            {'error' in budgets ? null : <div className={cardClass}>
              <h3 className="text-xs font-semibold text-slate-100">Deterministic sensitivity envelope</h3>
              <p className="mt-1 text-[9px] text-slate-400">Simultaneous adverse / nominal / favourable input shifts of {numberValue(budgets.sensitivity.variationFraction * 100, 0)}%. These are scenario bounds, not probabilities or confidence intervals.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Dry mass (kg)', budgets.sensitivity.mass.dryMassKg],
                  ['Ideal delta-v (km/s)', budgets.sensitivity.propulsion.idealDeltaVKmps],
                  ['Average power margin (W)', budgets.sensitivity.power.averageMarginW],
                  ['Radiator area (m²)', budgets.sensitivity.radiator.requiredAreaM2],
                  ['RF link margin (dB)', budgets.sensitivity.radio.linkMarginDb],
                ].map(([label, value]) => {
                  const range = value as { low: number; nominal: number; high: number };
                  return <div key={String(label)} className="rounded-lg bg-slate-950 p-3">
                    <p className="text-[9px] text-slate-500">{String(label)}</p>
                    <p className="mt-1 text-[10px] text-slate-300">Low {numberValue(range.low, 3)} · Base {numberValue(range.nominal, 3)}</p>
                    <p className="text-[10px] text-cyan-200">High {numberValue(range.high, 3)}</p>
                  </div>;
                })}
              </div>
              <p className="mt-2 text-[9px] text-slate-500">{budgets.sensitivity.interpretation} Correlations and uncertainty distributions are not inferred.</p>
              <p className="mt-2 text-[9px] text-amber-200">Adverse-case checks: power {budgets.sensitivity.power.conservativeStatus}; RF {budgets.sensitivity.radio.conservativeStatus}.</p>
            </div>}
            <p className="text-[9px] text-amber-200">All displayed values are illustrative defaults, not Aegis vessel verified mass, supplier specifications, qualified power capacity, thermal design or an operational communications link.</p>
          </div>}
          {tab === 'cad' && <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Manufacturing inputs</h3><label className={labelClass + ' mt-3'}>Model SHA-256<input value={cadHash} onChange={(e) => setCadHash(e.target.value)} className={inputClass} /></label><label className={labelClass + ' mt-3'}>Process<select value={cadProcess} onChange={(e) => setCadProcess(e.target.value)} className={inputClass}><option value="cnc-machining">CNC machining</option><option value="sheet-metal">Sheet metal</option><option value="additive-metal">Metal additive</option><option value="polymer-additive">Polymer additive</option><option value="composite-layup">Composite layup</option><option value="welded-assembly">Welded assembly</option><option value="unknown">Unknown</option></select></label><label className={labelClass + ' mt-3'}>Material specification<input value={cadMaterial} onChange={(e) => setCadMaterial(e.target.value)} className={inputClass} /></label><div className="mt-3 grid grid-cols-2 gap-2"><label className={labelClass}>Minimum wall (mm)<input type="number" min="0" value={cadWall} onChange={(e) => setCadWall(e.target.value)} className={inputClass} /></label><label className={labelClass}>Tolerance (mm)<input type="number" min="0" value={cadTolerance} onChange={(e) => setCadTolerance(e.target.value)} className={inputClass} /></label></div><div className="mt-4 space-y-2">{[['Structural/thermal load cases linked',cadLoads,setCadLoads],['Material allowables linked',cadAllowables,setCadAllowables],['Process qualification evidence linked',cadQualification,setCadQualification]].map(([label,checked,setter]) => <label key={String(label)} className="flex items-center gap-2 text-[10px] text-slate-300"><input type="checkbox" checked={Boolean(checked)} onChange={(e) => (setter as (value: boolean) => void)(e.target.checked)} />{String(label)}</label>)}</div></div>
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Preflight outcome</h3>{'error' in cad ? <p role="alert" className="mt-2 text-xs text-rose-300">{cad.error}</p> : <><p className="mt-2 text-xs font-semibold text-amber-200">{cad.status.toUpperCase()}</p><p className="mt-2 text-[10px] text-slate-400">Missing explicit inputs: {cad.missingInputs.length}</p><ul className="mt-2 list-disc space-y-1 pl-4 text-[10px] text-slate-300">{cad.missingInputs.map((item) => <li key={item}>{item}</li>)}</ul><ul className="mt-3 space-y-1 text-[10px] text-slate-400">{cad.findings.map((item) => <li key={item.id}>[{item.severity}] {item.message}</li>)}</ul><p className="mt-3 text-[9px] text-slate-500">{cad.disclaimer}</p><p className="mt-2 text-[9px] text-slate-400">Revision traceability is available through the CAD manifest checker: filename, byte count and SHA-256 must match the imported artifact. Units and CAD application/version remain explicit metadata; this does not inspect geometry.</p></>}</div>
          </div>}
          {tab === 'cad' && <div className={cardClass + ' mt-4'}><h3 className="text-xs font-semibold text-slate-100">CAD-to-vessel revision associations</h3><p className="mt-2 text-[10px] text-slate-300">{cadAssociationRegister.associatedCount} of {cadAssociationRegister.vesselCount} vessels have a provenance-matched CAD artifact; {cadAssociationRegister.missingCount} are still missing CAD files.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{cadAssociationRegister.vessels.map((item) => <div key={item.vesselId} className="rounded-lg bg-slate-950 p-3"><p className="text-[10px] font-semibold text-slate-200">{item.vesselName ?? item.vesselId}</p><p className="mt-1 text-[9px] text-amber-300">{item.status.replace(/-/g,' ')}</p><p className="mt-1 text-[8px] text-slate-500">{item.warnings[0] ?? 'No association warnings.'}</p></div>)}</div><p className="mt-3 text-[9px] text-amber-200">No CAD files have been attached to this register. A future exact filename/byte-count/SHA-256 match will establish provenance only; coordinate frames and geometry still require independent inspection.</p><p className="mt-2 text-[9px] text-slate-500">{cadAssociationRegister.interpretation}</p></div>}
          {tab === 'fleet' && <div className="space-y-4">
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Unified Aegis fleet evidence-gap register</h3><p className="mt-2 text-[10px] text-slate-300">Six vessel records · 14 engineering evidence domains · source values remain hypotheses.</p><div className="mt-3 grid grid-cols-3 gap-2">{[['Vessels',fleetReadiness.vesselCount],['Domains populated',fleetReadiness.populatedDomainCount],['Domains missing',fleetReadiness.missingDomainCount]].map(([label,value]) => <div key={String(label)} className="rounded-lg bg-slate-950 p-3"><p className="text-[9px] text-slate-500">{String(label)}</p><p className="mt-1 text-lg font-semibold text-cyan-200">{value}</p></div>)}</div><p className="mt-3 text-[9px] text-amber-200">This is an evidence-gap register, not a readiness score, certification or design approval. Declared geometry, mass and crew values are hypotheses until independently supported.</p></div>
            <div className="grid gap-3 md:grid-cols-2">{fleetReadiness.vessels.map((vessel) => <div key={vessel.vesselId} className={cardClass}><div className="flex items-start justify-between gap-2"><div><h4 className="text-xs font-semibold text-slate-100">{vessel.designation} · {vessel.name}</h4><p className="mt-1 text-[9px] text-slate-500">{vessel.sourceModule} · {vessel.overallStatus}</p></div><span className="rounded-md border border-amber-800/60 px-2 py-1 text-[9px] text-amber-200">{vessel.missingDomains} missing</span></div><div className="mt-3 grid grid-cols-2 gap-2">{vessel.domains.map((domain) => <div key={domain.domain} className="rounded-md bg-slate-950 p-2"><p className="text-[9px] text-slate-300">{domain.domain.replace(/-/g,' ')}</p><p className={`mt-1 text-[8px] ${domain.status === 'not-provided' ? 'text-amber-300' : 'text-cyan-300'}`}>{domain.status.replace(/-/g,' ')}</p></div>)}</div><p className="mt-2 text-[9px] text-slate-500">Required evidence is listed per domain in the machine-readable register and agent context.</p></div>)}</div>
            <p className="text-[9px] text-slate-500">{fleetReadiness.interpretation}</p>
          </div>}
          {tab === 'requirements' && <div className="space-y-4">
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Fleet requirement traceability baseline</h3><p className="mt-2 text-[10px] text-slate-300">{requirementRegister.requirementCount} requirement shells across {requirementRegister.vesselCount} vessels and 14 engineering domains.</p><div className="mt-3 grid grid-cols-3 gap-2">{[['Needs evidence',requirementRegister.needsEvidenceCount],['Ready for review',requirementRegister.readyForReviewCount],['Verified',requirementRegister.verifiedCount]].map(([label,value]) => <div key={String(label)} className="rounded-lg bg-slate-950 p-3"><p className="text-[9px] text-slate-500">{String(label)}</p><p className="mt-1 text-lg font-semibold text-cyan-200">{value}</p></div>)}</div><p className="mt-3 text-[9px] text-amber-200">All requirements are draft shells. They have no attached evidence and none is verified. Tailor and approve each acceptance criterion before use.</p></div>
            <div className="grid gap-3 md:grid-cols-2">{fleetReadiness.vessels.map((vessel) => <div key={vessel.vesselId} className={cardClass}><h4 className="text-xs font-semibold text-slate-100">{vessel.designation} · {vessel.name}</h4><div className="mt-3 grid grid-cols-2 gap-2">{requirementRegister.requirements.filter((item) => vessel.vesselId.endsWith(item.vesselId)).map((item) => <div key={item.id} className="rounded-md bg-slate-950 p-2"><p className="text-[9px] text-slate-300">{item.title}</p><p className="mt-1 text-[8px] text-amber-300">{item.status.replace(/-/g,' ')}</p><p className="mt-1 text-[8px] text-slate-500">Method: {item.verificationMethod}</p></div>)}</div></div>)}</div>
            <div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Defect and independent-review controls</h3><p className="mt-2 text-[10px] text-slate-300">Defect schema links every issue to a vessel and requirement, records severity and keeps status open, contained or awaiting review. Review records require two distinct reviewer identifiers, rationale and evidence references.</p><p className="mt-2 text-[9px] text-amber-200">Reviewer identity is not authenticated and records are not persisted. Agent-generated review claims cannot verify requirements or close defects.</p><p className="mt-2 text-[9px] text-slate-500">{requirementRegister.interpretation}</p></div>
          </div>}
          {tab === 'evidence' && <div className="space-y-3"><div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Supabase evidence persistence — preparation status</h3><p className="mt-2 text-xs text-emerald-200">Existing workspace: six core engineering tables have RLS enabled; current tables are empty.</p><p className="mt-2 text-[10px] text-slate-300">New schema proposal prepared for evidence sources, scientific claims, claim-source links, learning assessments, cryosleep reviews and append-only evidence events.</p><p className="mt-2 text-[10px] text-amber-200">Not applied to the live database. No persistent evidence records are being stored yet.</p><ul className="mt-3 list-disc space-y-1 pl-4 text-[10px] text-slate-400"><li>Project-owner scoped RLS policies</li><li>Composite same-project claim/source constraints</li><li>Append-only audit-event permissions</li><li>No SECURITY DEFINER functions or service-role exposure</li><li>Migration and cross-project/anonymous tests still required</li></ul></div><div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Evidence quality and provenance</h3><p className="mt-2 text-[10px] text-slate-300">Distinguish measured results, derived results, hypotheses, simulation outputs and agent assertions. Keep methods, uncertainty, assumptions, contradictions, retractions and negative findings visible.</p><p className="mt-2 text-[10px] text-slate-400">New provenance checks canonicalize HTTPS URLs and DOI identifiers, flag stale/retracted/superseded records, and require reviewer, date and rationale for status transitions. They do not authenticate a publisher or prove a claim.</p></div></div>}
          {tab === 'cryosleep' && <div className="grid gap-4 md:grid-cols-[1fr_1fr]"><div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Eight independent research workstreams</h3><p className="mt-2 text-2xl font-semibold text-amber-200">0 / 8</p><p className="text-[10px] text-slate-400">No independent review records have been entered yet.</p><ul className="mt-3 list-disc space-y-1 pl-4 text-[10px] text-slate-300">{['Metabolic suppression','Organ protection','Rewarming','Muscle / bone / cardiovascular preservation','Immune function and infection','Radiation exposure','Autonomous life support','Ethics and governance'].map((name) => <li key={name}>{name}</li>)}</ul></div><div className={cardClass}><h3 className="text-xs font-semibold text-slate-100">Independent review gate</h3><p className="mt-2 text-[10px] text-slate-300">Each workstream requires its complete evidence criteria, at least two active relevant sources, two distinct reviewers, documented limitations and negative findings, and no unresolved contradictions.</p><p className="mt-3 text-xs font-semibold text-amber-200">Human cryosleep: NOT DEMONSTRATED</p><p className="mt-2 text-[9px] text-slate-500">Even a fully reviewed literature map would not prove human cryosleep efficacy, safety, reversibility or feasibility.</p></div></div>}
        </div>
        <footer className="border-t border-slate-800 bg-[#080f1c] px-5 py-3 text-[9px] text-slate-500">Engineering analysis aid only · verify inputs, units, independent sources and model convergence · human safety and certification decisions remain outside this tool.</footer>
      </section>
    </div>
  );
}
