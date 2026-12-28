import { useMemo, useState } from 'react';
import { SpacecraftFlightSimulation } from './SpacecraftFlightSimulation';
import { CryosleepResearchPanel } from './CryosleepResearchPanel';
import { createEngineeringTradeStudyReport } from '../shared/engineeringTradeStudyReport';
import {
  calculateMassProperties,
  estimateIdealDeltaV,
  calculatePowerBudget,
  estimateRadiatorArea,
  calculateRfLinkBudget,
  type MassElement,
  type PowerLoad,
} from '../shared/spacecraftEngineeringCalculators';

type Result<T> = { value: T; error: null } | { value: null; error: string };
function calculate<T>(run: () => T): Result<T> {
  try { return { value: run(), error: null }; }
  catch (error) { return { value: null, error: error instanceof Error ? error.message : 'Calculation failed.' }; }
}
const field = 'mt-1 w-full min-w-0 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100';
function NumberField({ label, value, onChange, unit, min = 0, step = 'any' }: { label: string; value: number; onChange: (value: number) => void; unit: string; min?: number; step?: string }) {
  return <label className="block text-[10px] text-slate-400">{label} <span className="text-slate-600">({unit})</span><input type="number" min={min} step={step} value={Number.isFinite(value) ? value : ''} onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))} className={field} /></label>;
}
function Output({ label, value }: { label: string; value: string }) {
  return <div className="rounded border border-slate-800 bg-slate-950/70 p-2"><p className="text-[9px] text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-semibold tabular-nums text-cyan-200">{value}</p></div>;
}
function ErrorLine({ result }: { result: Result<unknown> }) {
  return result.error ? <p role="alert" className="mt-2 text-[10px] text-rose-300">{result.error}</p> : null;
}

export function SpacecraftEngineeringWorkbench() {
  const [massElements, setMassElements] = useState<MassElement[]>([
    { id: 'primary-hull', massKg: 10000, centreOfMassMm: { x: 0, y: 0, z: 0 } },
    { id: 'payload-module', massKg: 2500, centreOfMassMm: { x: 4200, y: 0, z: 0 } },
  ]);
  const [dryMassKg, setDryMassKg] = useState(10000);
  const [initialMassKg, setInitialMassKg] = useState(18000);
  const [specificImpulseS, setSpecificImpulseS] = useState(320);
  const [generationW, setGenerationW] = useState(18000);
  const [reserveFraction, setReserveFraction] = useState(0.2);
  const [loads, setLoads] = useState<PowerLoad[]>([
    { id: 'avionics', powerW: 1800, dutyCycle: 1 },
    { id: 'life-support', powerW: 4200, dutyCycle: 1 },
    { id: 'payload', powerW: 6000, dutyCycle: 0.5 },
  ]);
  const [heatW, setHeatW] = useState(8000);
  const [radiatorK, setRadiatorK] = useState(320);
  const [environmentK, setEnvironmentK] = useState(3);
  const [emissivity, setEmissivity] = useState(0.9);
  const [txDbm, setTxDbm] = useState(30);
  const [txGain, setTxGain] = useState(35);
  const [rxGain, setRxGain] = useState(35);
  const [frequencyMHz, setFrequencyMHz] = useState(8400);
  const [distanceKm, setDistanceKm] = useState(1000000);
  const [lossDb, setLossDb] = useState(3);
  const [sensitivityDbm, setSensitivityDbm] = useState(-120);
  const [exportError, setExportError] = useState('');

  const mass = useMemo(() => calculate(() => calculateMassProperties(massElements)), [massElements]);
  const propulsion = useMemo(() => calculate(() => estimateIdealDeltaV(dryMassKg, initialMassKg, specificImpulseS)), [dryMassKg, initialMassKg, specificImpulseS]);
  const power = useMemo(() => calculate(() => calculatePowerBudget(generationW, loads, reserveFraction)), [generationW, loads, reserveFraction]);
  const thermal = useMemo(() => calculate(() => estimateRadiatorArea(heatW, radiatorK, environmentK, emissivity)), [heatW, radiatorK, environmentK, emissivity]);
  const link = useMemo(() => calculate(() => calculateRfLinkBudget({ transmitPowerDbm: txDbm, transmitGainDbi: txGain, receiveGainDbi: rxGain, frequencyMHz, distanceKm, systemLossDb: lossDb, receiverSensitivityDbm: sensitivityDbm })), [txDbm, txGain, rxGain, frequencyMHz, distanceKm, lossDb, sensitivityDbm]);

  const updateMass = (index: number, patch: Partial<MassElement> & { centreOfMassMm?: Partial<MassElement['centreOfMassMm']> }) => setMassElements((items) => items.map((item, i) => i === index ? { ...item, ...patch, centreOfMassMm: { ...item.centreOfMassMm, ...patch.centreOfMassMm } } : item));
  const updateLoad = (index: number, patch: Partial<PowerLoad>) => setLoads((items) => items.map((item, i) => i === index ? { ...item, ...patch } : item));

  const downloadTradeStudyReport = () => {
    try {
      const report = createEngineeringTradeStudyReport({
        massElements,
        propulsion: { dryMassKg, initialMassKg, specificImpulseS },
        power: { generationW, reserveFraction, loads },
        thermal: { heatDissipationW: heatW, radiatorTemperatureK: radiatorK, environmentTemperatureK: environmentK, emissivity },
        communications: { transmitPowerDbm: txDbm, transmitGainDbi: txGain, receiveGainDbi: rxGain, frequencyMHz, distanceKm, systemLossDb: lossDb, receiverSensitivityDbm: sensitivityDbm },
      });
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'AETHER-WARP-ENGINEERING-TRADE-STUDY.json';
      anchor.click();
      URL.revokeObjectURL(url);
      setExportError('');
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not create the engineering report.');
    }
  };

  return <section className="space-y-3" aria-label="Spacecraft engineering calculations">
    <SpacecraftFlightSimulation />
    <CryosleepResearchPanel />
    <div className="rounded-lg border border-cyan-900/60 bg-cyan-950/20 p-3">
      <p className="text-[11px] font-semibold text-cyan-200">Engineering trade-study workbench</p>
      <p className="mt-1 text-[9px] leading-relaxed text-slate-400">Five live calculators. Initial values are illustrative scenario inputs, not measurements or values taken from the selected Aegis vessel. Edit them to match a sourced design and record evidence separately.</p>
    </div>
    <details open className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-200">01 · Mass properties</summary>
      <div className="mt-3 space-y-2">
        {massElements.map((item, index) => <div key={item.id} className="rounded border border-slate-800 p-2">
          <div className="flex items-center justify-between"><span className="text-[10px] font-semibold text-cyan-200">Component {index + 1}</span><button type="button" onClick={() => setMassElements((items) => items.filter((_, i) => i !== index))} className="text-[9px] text-rose-300">Remove</button></div>
          <label className="mt-1 block text-[9px] text-slate-500">Stable component ID<input aria-label={`Mass component ${index + 1} ID`} value={item.id} onChange={(event) => updateMass(index, { id: event.target.value })} className={field} /></label>
          <div className="mt-2 grid grid-cols-2 gap-2"><NumberField label="Mass" unit="kg" value={item.massKg} onChange={(v) => updateMass(index, { massKg: v })}/>{(['x','y','z'] as const).map((axis) => <NumberField key={axis} label={`Centre ${axis.toUpperCase()}`} unit="mm" value={item.centreOfMassMm[axis]} onChange={(v) => { const centre: MassElement['centreOfMassMm'] = { ...item.centreOfMassMm }; centre[axis] = v; updateMass(index, { centreOfMassMm: centre }); }}/>)}</div>
        </div>)}
        <button type="button" onClick={() => setMassElements((items) => [...items, { id: `component-${items.length + 1}`, massKg: 100, centreOfMassMm: { x: 0, y: 0, z: 0 } }])} className="rounded border border-cyan-800 px-2 py-1.5 text-[9px] text-cyan-200">Add mass component</button>
        <ErrorLine result={mass}/>{mass.value && <div className="grid grid-cols-2 gap-2"><Output label="Total mass" value={`${mass.value.totalMassKg.toLocaleString(undefined,{maximumFractionDigits:2})} kg`}/><Output label="Centre of mass" value={`${mass.value.centreOfMassMm.x.toFixed(1)}, ${mass.value.centreOfMassMm.y.toFixed(1)}, ${mass.value.centreOfMassMm.z.toFixed(1)} mm`}/></div>}
      </div>
    </details>
    <details open className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-200">02 · Propulsion delta-v</summary>
      <div className="mt-3 grid grid-cols-2 gap-2"><NumberField label="Dry mass" unit="kg" value={dryMassKg} onChange={setDryMassKg}/><NumberField label="Initial mass" unit="kg" value={initialMassKg} onChange={setInitialMassKg}/><NumberField label="Specific impulse" unit="s" value={specificImpulseS} onChange={setSpecificImpulseS}/></div>
      <ErrorLine result={propulsion}/>{propulsion.value && <div className="mt-2 grid grid-cols-2 gap-2"><Output label="Ideal delta-v" value={`${propulsion.value.deltaVKmPerS.toFixed(3)} km/s`}/><Output label="Mass ratio" value={propulsion.value.massRatio.toFixed(3)}/></div>}
      <p className="mt-1 text-[8px] text-slate-500">Ideal rocket equation only; no gravity, drag, staging or finite-burn losses.</p>
    </details>
    <details open className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-200">03 · Electrical power budget</summary>
      <div className="mt-3 grid grid-cols-2 gap-2"><NumberField label="Generation" unit="W" value={generationW} onChange={setGenerationW}/><NumberField label="Reserve fraction" unit="0–0.99" value={reserveFraction} onChange={setReserveFraction} step="0.01"/></div>
      {loads.map((load,index) => <div key={load.id} className="mt-2 rounded border border-slate-800 p-2"><div className="grid grid-cols-3 gap-2"><label className="text-[9px] text-slate-500">Load ID<input value={load.id} onChange={(e) => updateLoad(index,{id:e.target.value})} className={field}/></label><NumberField label="Power" unit="W" value={load.powerW} onChange={(v) => updateLoad(index,{powerW:v})}/><NumberField label="Duty" unit="0–1" value={load.dutyCycle} onChange={(v) => updateLoad(index,{dutyCycle:v})} step="0.01"/></div><button type="button" onClick={() => setLoads((items) => items.filter((_,i) => i !== index))} className="mt-1 text-[9px] text-rose-300">Remove load</button></div>)}
      <button type="button" onClick={() => setLoads((items) => [...items,{id:`load-${items.length+1}`,powerW:100,dutyCycle:1}])} className="mt-2 rounded border border-cyan-800 px-2 py-1.5 text-[9px] text-cyan-200">Add electrical load</button>
      <ErrorLine result={power}/>{power.value && <div className="mt-2 grid grid-cols-2 gap-2"><Output label="Average load" value={`${power.value.averageLoadW.toLocaleString()} W`}/><Output label="Reserve" value={`${power.value.reserveW.toLocaleString()} W`}/><Output label="Remaining margin" value={`${power.value.marginW.toLocaleString()} W`}/><Output label="Margin / generation" value={power.value.marginPercent === null ? 'N/A' : `${power.value.marginPercent.toFixed(1)}%`}/></div>}
    </details>
    <details open className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-200">04 · Thermal radiator estimate</summary>
      <div className="mt-3 grid grid-cols-2 gap-2"><NumberField label="Heat dissipation" unit="W" value={heatW} onChange={setHeatW}/><NumberField label="Radiator temperature" unit="K" value={radiatorK} onChange={setRadiatorK}/><NumberField label="Environment temperature" unit="K" value={environmentK} onChange={setEnvironmentK}/><NumberField label="Emissivity" unit="0–1" value={emissivity} onChange={setEmissivity} step="0.01"/></div>
      <ErrorLine result={thermal}/>{thermal.value && <div className="mt-2 grid grid-cols-2 gap-2"><Output label="Radiator area" value={`${thermal.value.radiatorAreaM2.toFixed(3)} m²`}/><Output label="Radiative flux" value={`${thermal.value.radiativeFluxWPerM2.toFixed(1)} W/m²`}/></div>}
      <p className="mt-1 text-[8px] text-slate-500">Radiation-only first-order estimate; view factors, conduction and transients are omitted.</p>
    </details>
    <details open className="rounded-lg border border-slate-800 p-3">
      <summary className="cursor-pointer text-[11px] font-semibold text-slate-200">05 · RF communications link</summary>
      <div className="mt-3 grid grid-cols-2 gap-2"><NumberField label="Transmit power" unit="dBm" value={txDbm} onChange={setTxDbm}/><NumberField label="TX antenna gain" unit="dBi" value={txGain} onChange={setTxGain}/><NumberField label="RX antenna gain" unit="dBi" value={rxGain} onChange={setRxGain}/><NumberField label="Frequency" unit="MHz" value={frequencyMHz} onChange={setFrequencyMHz}/><NumberField label="Distance" unit="km" value={distanceKm} onChange={setDistanceKm}/><NumberField label="System loss" unit="dB" value={lossDb} onChange={setLossDb}/><NumberField label="Receiver sensitivity" unit="dBm" value={sensitivityDbm} onChange={setSensitivityDbm}/></div>
      <ErrorLine result={link}/>{link.value && <div className="mt-2 grid grid-cols-2 gap-2"><Output label="Free-space path loss" value={`${link.value.freeSpacePathLossDb.toFixed(2)} dB`}/><Output label="Received power" value={`${link.value.receivedPowerDbm.toFixed(2)} dBm`}/><Output label="Link margin" value={`${link.value.linkMarginDb.toFixed(2)} dB`}/></div>}
      <p className="mt-1 text-[8px] text-slate-500">Free-space only; atmosphere, pointing, bandwidth/noise and coding are not modelled.</p>
    </details>
    <div className="rounded-lg border border-cyan-900/60 p-3">
      <p className="text-[10px] font-semibold text-slate-200">Engineering evidence package</p>
      <p className="mt-1 text-[9px] text-slate-400">Export all five input sets and calculated outputs in one versioned JSON snapshot. The report is explicitly marked HYPOTHESIS until sourced data and independent review are attached.</p>
      <button type="button" disabled={Boolean(mass.error || propulsion.error || power.error || thermal.error || link.error)} onClick={downloadTradeStudyReport} className="mt-2 w-full rounded border border-cyan-700 bg-cyan-500/10 px-3 py-2 text-[10px] font-semibold text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40">Export engineering trade-study JSON</button>
      {exportError && <p role="alert" className="mt-2 text-[9px] text-rose-300">{exportError}</p>}
    </div>
    <p className="text-[9px] leading-relaxed text-amber-200">Results are editable concept trade studies, not certified spacecraft design values. Inputs must be replaced with traceable engineering data and independently reviewed before design decisions.</p>
  </section>;
}
