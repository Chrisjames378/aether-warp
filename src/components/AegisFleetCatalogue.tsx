import { AEGIS_YARD_FLEET, AEGIS_YARD_FLEET_SOURCE } from '../shared/aegisYardFleet';

interface AegisFleetCatalogueProps {
  isOpen: boolean;
  onClose: () => void;
}

const tonnes = (kg: number) => (kg / 1_000).toLocaleString('en-NZ', {
  maximumFractionDigits: 1,
});

export function AegisFleetCatalogue({ isOpen, onClose }: AegisFleetCatalogueProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="aegis-fleet-title"
        className="my-auto w-full max-w-6xl overflow-hidden rounded-2xl border border-slate-700 bg-[#080e1b] shadow-2xl"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0c1525] px-5 py-4 sm:px-6">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-400">
              Unified Engineering Workspace · Aegis-Yard
            </p>
            <h2 id="aegis-fleet-title" className="mt-1 text-lg font-semibold text-slate-100">
              Aegis-Yard Fleet Catalogue
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Six source vessels imported into the shared SI-unit engineering record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Close
          </button>
        </header>

        <div className="border-b border-amber-500/20 bg-amber-500/5 px-5 py-3 text-xs leading-relaxed text-amber-100/90 sm:px-6">
          Evidence boundary: all six imported records are labelled HYPOTHESIS. Source labels such as
          “Flight Spec” and “Active CAD” describe design maturity only; they are not independent
          test evidence, certification or flight-readiness claims.
        </div>

        <div className="grid max-h-[72vh] grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">
          {AEGIS_YARD_FLEET.map((vessel) => {
            const source = AEGIS_YARD_FLEET_SOURCE.find((item) => item.id === vessel.sourceId);
            const mass = vessel.massBreakdownKg;
            return (
              <article key={vessel.id} className="rounded-xl border border-slate-800 bg-[#0c1525] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] text-cyan-400">{vessel.designation}</p>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-100">{vessel.name}</h3>
                    <p className="mt-1 text-[11px] text-slate-400">{source?.status ?? 'Source status unavailable'}</p>
                  </div>
                  <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 font-mono text-[9px] font-semibold text-amber-200">
                    HYPOTHESIS
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Length</dt>
                    <dd className="mt-0.5 font-mono text-slate-200">{vessel.dimensionsM.length.toFixed(1)} m</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Beam × height</dt>
                    <dd className="mt-0.5 font-mono text-slate-200">
                      {vessel.dimensionsM.beam.toFixed(1)} × {vessel.dimensionsM.height.toFixed(1)} m
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Total listed mass</dt>
                    <dd className="mt-0.5 font-mono text-slate-200">{tonnes(vessel.massKg ?? 0)} t</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Crew</dt>
                    <dd className="mt-0.5 font-mono text-slate-200">{vessel.crewCount ?? 'Unknown'}</dd>
                  </div>
                </dl>

                {mass && (
                  <div className="mt-4 border-t border-slate-800 pt-3">
                    <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">Source mass breakdown</p>
                    <div className="grid grid-cols-3 gap-2 text-[10px]">
                      <div><p className="text-slate-500">Dry</p><p className="mt-0.5 font-mono text-slate-300">{tonnes(mass.dry)} t</p></div>
                      <div><p className="text-slate-500">Propellant</p><p className="mt-0.5 font-mono text-slate-300">{tonnes(mass.propellant)} t</p></div>
                      <div><p className="text-slate-500">Payload</p><p className="mt-0.5 font-mono text-slate-300">{tonnes(mass.payload)} t</p></div>
                    </div>
                  </div>
                )}
                <p className="mt-3 break-all font-mono text-[9px] text-slate-600">
                  Source ID: {vessel.sourceId}
                </p>
              </article>
            );
          })}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-5 py-3 sm:px-6">
          <p className="text-[10px] text-slate-500">
            Source: Aegis-Yard main · values retained as supplied, not independently verified.
          </p>
          <a
            href="https://github.com/Chrisjames378/Aegis-Yard/blob/main/src/data/fleetData.ts"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-cyan-300 underline underline-offset-4 hover:text-cyan-200"
          >
            View source fleet data
          </a>
        </footer>
      </section>
    </div>
  );
}
