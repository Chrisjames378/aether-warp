import { useEffect, useState } from 'react';
import { assessFleetCadAssociation, type FleetCadAssociationAssessment, type FleetCadAssociationInput } from '../shared/fleetCadAssociation';
import type { CadRevisionManifest } from '../shared/cadRevisionTraceability';
import { calculateCadModelSha256 } from '../utils/spacecraftCad';
import { buildCadGeometryEvidenceDraft, type CadGeometryEvidenceSnapshot, type CadGeometryComponentSnapshot } from '../shared/cadGeometryEvidenceDraft';

interface Props {
  modelName: string;
  modelData: ArrayBuffer | null;
  vesselId: string;
  geometry: CadGeometryEvidenceSnapshot | null;
  components: readonly CadGeometryComponentSnapshot[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseDocument(value: unknown): Pick<FleetCadAssociationInput, 'manifest' | 'coordinateFrame'> {
  if (!isRecord(value) || !isRecord(value.manifest) || !isRecord(value.coordinateFrame)) {
    throw new Error('Sidecar must contain manifest and coordinateFrame objects.');
  }
  const m = value.manifest;
  const f = value.coordinateFrame;
  const strings = ['modelId', 'revisionId', 'fileName', 'mediaType', 'sha256', 'units', 'exportedAt', 'authorOrSystem', 'cadApplication', 'cadApplicationVersion'];
  if (strings.some((key) => typeof m[key] !== 'string')) throw new Error('CAD manifest is missing required text fields.');
  if (typeof m.fileSizeBytes !== 'number') throw new Error('CAD manifest fileSizeBytes must be a number.');
  if (typeof f.id !== 'string' || typeof f.originDefinition !== 'string' || typeof f.axisDefinition !== 'string' ||
      typeof f.handedness !== 'string' || typeof f.declaredBy !== 'string') {
    throw new Error('Coordinate frame must declare id, origin, axes, handedness and declaredBy.');
  }
  const manifest = m as unknown as CadRevisionManifest;
  const coordinateFrame = f as unknown as FleetCadAssociationInput['coordinateFrame'];
  return { manifest, coordinateFrame };
}

export function FleetCadAssociationPanel({ modelName, modelData, vesselId, geometry, components }: Props) {
  const [assessment, setAssessment] = useState<FleetCadAssociationAssessment | null>(null);
  const [associationInput, setAssociationInput] = useState<FleetCadAssociationInput | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setAssessment(null); setAssociationInput(null); setMessage(''); }, [modelName, modelData, vesselId]);

  const downloadTemplate = async () => {
    if (!modelData || !modelName || !vesselId) return;
    const sha256 = await calculateCadModelSha256(modelData);
    const template = {
      schemaVersion: 1,
      manifest: {
        schemaVersion: 1,
        modelId: vesselId,
        revisionId: 'REVISION-TO-BE-ASSIGNED',
        fileName: modelName,
        mediaType: 'model/gltf-binary',
        fileSizeBytes: modelData.byteLength,
        sha256,
        units: 'unknown',
        exportedAt: new Date().toISOString(),
        authorOrSystem: '',
        cadApplication: 'FreeCAD',
        cadApplicationVersion: '',
        parentRevisionSha256: null,
      },
      coordinateFrame: {
        id: '',
        originDefinition: '',
        axisDefinition: '',
        handedness: 'unknown',
        declaredBy: '',
      },
      instructions: [
        'Complete every blank field from the controlled native FreeCAD source and export record.',
        'The fileName, fileSizeBytes and SHA-256 bind this sidecar to the exact normalized GLB currently loaded in the viewer.',
        'For STL/OBJ imports, use the downloaded normalized GLB as the inspection artifact; retain the original native FreeCAD file separately.',
        'Do not guess units, datum, axes or handedness. Leave units unknown if the source cannot establish them.',
        'A successful result proves byte-level provenance and metadata completeness only; it is not geometry verification, engineering approval or flight certification.',
      ],
    };
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = modelName.replace(/\.glb$/i, '') + '.fleet-cad-association.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const downloadGeometryDraft = async () => {
    if (!assessment || !associationInput || !modelData || !geometry) return;
    try {
      const sha256 = await calculateCadModelSha256(modelData);
      const draft = buildCadGeometryEvidenceDraft({
        association: assessment,
        associationInput,
        artifact: { fileName: modelName, fileSizeBytes: modelData.byteLength, sha256 },
        geometry,
        components,
      });
      const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = modelName.replace(/\\.glb$/i, '') + '.geometry-evidence-draft.json';
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage('Local geometry evidence draft exported. It remains unverified and is not saved to the project.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not prepare the geometry evidence draft.');
    }
  };

  const handleSidecar = async (file?: File) => {
    if (!file) return;
    if (file.size > 256 * 1024 || !file.name.toLowerCase().endsWith('.json')) {
      setMessage('Choose a JSON sidecar no larger than 256 KiB.');
      return;
    }
    if (!modelData || !vesselId) {
      setMessage('Load a CAD model and select its Aegis vessel before checking the sidecar.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const parsed = parseDocument(JSON.parse(await file.text()));
      const sha256 = await calculateCadModelSha256(modelData);
      const input: FleetCadAssociationInput = {
        vesselId,
        ...parsed,
        importedArtifact: { fileName: modelName, fileSizeBytes: modelData.byteLength, sha256 },
      };
      const result = assessFleetCadAssociation(vesselId, input);
      setAssessment(result);
      setAssociationInput(input);
      setMessage(result.status === 'provenance-matched-awaiting-geometry-review'
        ? 'Byte-level provenance matched. Geometry review is still required.'
        : 'Sidecar did not pass provenance checks. Review the findings below.');
    } catch (error) {
      setAssessment(null);
      setAssociationInput(null);
      setMessage(error instanceof Error ? error.message : 'Could not validate this sidecar.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="mt-3 rounded-lg border border-cyan-900/60 bg-cyan-950/10 p-3">
    <h3 className="text-[11px] font-semibold text-cyan-200">CAD revision → Aegis vessel association</h3>
    {!modelData ? <p className="mt-1 text-[10px] text-slate-400">Import a GLB, STL or OBJ model to begin. STEP/STP files must first be exported from FreeCAD to a supported neutral format.</p> :
      !vesselId ? <p className="mt-1 text-[10px] text-amber-200">Select the matching Aegis vessel above. The current model is not automatically assigned to a vessel.</p> :
      <>
        <p className="mt-1 break-all text-[9px] text-slate-400">Artifact: {modelName} · {modelData.byteLength.toLocaleString()} bytes · vessel ID: {vesselId}</p>
        <button type="button" onClick={() => void downloadTemplate()} className="mt-2 rounded border border-cyan-700 px-2 py-1.5 text-[10px] text-cyan-200">Download sidecar template for this exact model</button>
        <label className="mt-2 block text-[10px] text-slate-300">Completed FreeCAD provenance sidecar (.json)
          <input type="file" accept=".json,application/json" onChange={(event) => void handleSidecar(event.target.files?.[0])} className="mt-1 block w-full text-[9px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1 file:text-cyan-200" />
        </label>
      </>}
    {busy && <p className="mt-2 text-[10px] text-slate-400">Checking digest and manifest…</p>}
    {message && <p role="status" className="mt-2 text-[10px] text-slate-300">{message}</p>}
    {assessment && <div className="mt-2 rounded border border-slate-700 p-2">
      <p className={assessment.status === 'provenance-matched-awaiting-geometry-review' ? 'text-[10px] font-semibold text-emerald-300' : 'text-[10px] font-semibold text-amber-200'}>Status: {assessment.status}</p>
      {assessment.verifiedMetadata.map((item) => <p key={item} className="text-[9px] text-slate-300">✓ {item}</p>)}
      {assessment.errors.map((item) => <p key={item} className="text-[9px] text-rose-300">• {item}</p>)}
      {assessment.warnings.map((item) => <p key={item} className="text-[9px] text-amber-200">• {item}</p>)}
      <p className="mt-2 text-[9px] text-slate-500">{assessment.disclaimer}</p>
      {assessment.status === 'provenance-matched-awaiting-geometry-review' && <div className="mt-3 border-t border-slate-700 pt-2">
        <p className="text-[9px] text-slate-300">Geometry screening: {geometry ? `${geometry.topology.meshCount} meshes · ${geometry.topology.triangleCount.toLocaleString()} triangles · ${components.length} inventory entries` : 'Waiting for the imported model geometry analysis.'}</p>
        <button type="button" disabled={!geometry || !associationInput || busy} onClick={() => void downloadGeometryDraft()} className="mt-2 rounded border border-amber-700 px-2 py-1.5 text-[10px] text-amber-200 disabled:cursor-not-allowed disabled:opacity-40">Export draft geometry evidence for human review</button>
        <p className="mt-1 text-[8px] text-slate-500">Creates local, non-persistent candidate records for geometry and CAD revision requirements only. It does not mark either requirement verified.</p>
      </div>}
    </div>}
  </section>;
}
