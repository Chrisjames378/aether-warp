export const AEGIS_YARD_INTEGRATION = {
  name: 'Aegis Yard',
  repository: 'https://github.com/Chrisjames378/Aegis-Yard',
  application: 'https://aegis-yard.vercel.app',
  integrationMode: 'companion-workspace',
  status: 'linked-not-runtime-merged',
  capabilities: [
    'High-fidelity Three.js spacecraft viewport and component inspection',
    '4D build-sequence and 5D cost/risk modelling',
    'CAD import, validation and FreeCAD script generation',
    'Orthographic and multi-panel blueprint workflows',
    'Fleet data and engineering analysis overlays',
  ],
  plannedAdapters: [
    'Normalized spacecraft and component schema',
    'FreeCAD STEP/IGES source with GLB visual derivative',
    'Verified dimensions and CAD provenance sidecar',
    'Model-evaluation and human-review evidence',
  ],
  securityBoundary: {
    shareSecrets: false,
    shareFirebaseCredentials: false,
    trustImportedGeometry: false,
    requireHumanReviewForEngineeringClaims: true,
  },
} as const;
