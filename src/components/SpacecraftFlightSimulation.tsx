import { useMemo, useState } from 'react';
import { simulateConstantThrustFlight } from '../shared/spacecraftFlightSimulation';

const inputClass = 'mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100';
function FlightField({ label, value, unit, onChange, step = 'any' }: { label: string; value: number; unit: string; onChange: (value: number) => void; step?: string }) {
  return <label className="block text-[10px] text-slate-400">{label} ({unit})<input type="number" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))} className={inputClass}/></label>;
}
export function SpacecraftFlightSimulation() {
  const [dryMass, setDryMass] = useState(10000);
  const [propellant, setPropellant] = useState(8000);
  const [thrust, setThrust] = useState(120000);
  const [isp, setIsp] = useState(320);
  const [duration, setDuration] = useState(180);
  const [step, setStep] = useState(0.5);
  const result = useMemo(() => {
    try { return { value: simulateConstantThrustFlight({ dryMassKg: dryMass, propellantMassKg: propellant, thrustN: thrust, specificImpulseS: isp, burnDurationS: duration, timeStepS: step }), error: '' }; }
    catch (error) { return { value: null, error: error instanceof Error ? error.message : 'Simulation failed.' }; }
  }, [dryMass, propellant, thrust, isp, duration, step]);
  const output = (label: string, value: string) => <div className="rounded border border-slate-800 bg-slate-950/70 p-2"><p className="text-[9px] text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold tabular-nums text-cyan-200">{value}</p></div>;
  return <details className="rounded-lg border border-cyan-800/70 p-3">
    <summary className="cursor-pointer text-[11px] font-semibold text-cyan-200">06 · Flight and fuel simulation</summary>
    <p className="mt-2 text-[9px] leading-relaxed text-slate-400">Live constant-thrust, straight-line vacuum burn estimate. Defaults are illustrative, not Aegis vessel specifications.</p>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <FlightField label="Dry mass" unit="kg" value={dryMass} onChange={setDryMass}/>
      <FlightField label="Propellant" unit="kg" value={propellant} onChange={setPropellant}/>
      <FlightField label="Thrust" unit="N" value={thrust} onChange={setThrust}/>
      <FlightField label="Specific impulse" unit="s" value={isp} onChange={setIsp}/>
      <FlightField label="Burn duration" unit="s" value={duration} onChange={setDuration}/>
      <FlightField label="Time step" unit="s" value={step} onChange={setStep}/>
    </div>
    {result.error && <p role="alert" className="mt-2 text-[10px] text-rose-300">{result.error}</p>}
    {result.value && <div className="mt-3 grid grid-cols-2 gap-2">
      {output('Propellant used', result.value.propellantUsedKg.toFixed(2)+' kg')}
      {output('Propellant remaining', result.value.propellantRemainingKg.toFixed(2)+' kg')}
      {output('Final speed', result.value.finalSpeedKmPerS.toFixed(4)+' km/s')}
      {output('Delta-v', result.value.deltaVMPerS.toFixed(2)+' m/s')}
      {output('Peak acceleration', (result.value.maximumAccelerationMPerS2/9.80665).toFixed(3)+' g')}
      {output('Distance during burn', (result.value.distanceTravelledM/1000).toFixed(2)+' km')}
      {output('Final mass', result.value.finalMassKg.toFixed(2)+' kg')}
      {output('Actual burn time', result.value.burnDurationS.toFixed(2)+' s')}
    </div>}
    <p className="mt-2 text-[8px] text-amber-200">Not an orbital or full mission simulation: gravity, drag, steering, staging, engine transients and structural/thermal limits are omitted.</p>
  </details>;
}
