export type CadBounds3 = {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
};

export interface CadInteriorRoom {
  id: string;
  name: string;
  deckId: string;
  meshPaths: string[];
  walkableBounds: CadBounds3;
}

export interface CadInteriorDeck {
  id: string;
  name: string;
  elevationUnits: number;
}

export interface CadInteriorPortal {
  id: string;
  fromRoomId: string;
  toRoomId: string;
  meshPath?: string;
}

export interface CadInteriorMetadata {
  schemaVersion: 1;
  coordinateFrame: 'gltf-y-up-right-handed';
  units: 'glb';
  modelBinding?: { fileName: string; byteLength: number; sha256: string; digestAlgorithm: 'SHA-256' };
  decks: CadInteriorDeck[];
  rooms: CadInteriorRoom[];
  portals: CadInteriorPortal[];
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
}

function finiteVector(value: unknown, label: string): { x: number; y: number; z: number } {
  if (!record(value) || !['x', 'y', 'z'].every((axis) => typeof value[axis] === 'number' && Number.isFinite(value[axis]))) {
    throw new Error(`${label} must contain finite x, y and z coordinates.`);
  }
  return { x: value.x as number, y: value.y as number, z: value.z as number };
}

/** Validate a companion interior manifest; bounds and paths remain in authored GLB coordinates. */
export function validateCadInteriorMetadata(value: unknown): CadInteriorMetadata {
  if (!record(value) || value.schemaVersion !== 1 || value.coordinateFrame !== 'gltf-y-up-right-handed' || value.units !== 'glb') {
    throw new Error('Interior metadata must use schemaVersion 1, glTF Y-up coordinates and authored GLB units.');
  }
  if (!Array.isArray(value.decks) || !Array.isArray(value.rooms) || !Array.isArray(value.portals)) {
    throw new Error('Interior metadata must include deck, room and portal arrays.');
  }
  if (value.decks.length > 100 || value.rooms.length > 2_000 || value.portals.length > 4_000) {
    throw new Error('Interior metadata exceeds the supported deck, room or portal limits.');
  }

  const deckIds = new Set<string>();
  const decks = value.decks.map((item, index): CadInteriorDeck => {
    if (!record(item) || !nonEmpty(item.id) || !nonEmpty(item.name) || typeof item.elevationUnits !== 'number' || !Number.isFinite(item.elevationUnits)) {
      throw new Error(`Deck ${index + 1} has invalid identity, name or elevation.`);
    }
    if (deckIds.has(item.id)) throw new Error(`Duplicate deck ID: ${item.id}`);
    deckIds.add(item.id);
    return { id: item.id, name: item.name, elevationUnits: item.elevationUnits };
  });

  const roomIds = new Set<string>();
  const ownedMeshPaths = new Set<string>();
  const rooms = value.rooms.map((item, index): CadInteriorRoom => {
    if (!record(item) || !nonEmpty(item.id) || !nonEmpty(item.name) || !nonEmpty(item.deckId) || !deckIds.has(item.deckId)) {
      throw new Error(`Room ${index + 1} has invalid identity or references an unknown deck.`);
    }
    if (roomIds.has(item.id)) throw new Error(`Duplicate room ID: ${item.id}`);
    roomIds.add(item.id);
    if (!Array.isArray(item.meshPaths) || item.meshPaths.length === 0 || item.meshPaths.length > 500 || !item.meshPaths.every(nonEmpty)) {
      throw new Error(`Room ${item.id} must map to one or more named GLB mesh paths.`);
    }
    for (const path of item.meshPaths) {
      if (ownedMeshPaths.has(path)) throw new Error(`GLB mesh path is assigned to more than one room: ${path}`);
      ownedMeshPaths.add(path);
    }
    if (!record(item.walkableBounds)) throw new Error(`Room ${item.id} is missing walkable bounds.`);
    const min = finiteVector(item.walkableBounds.min, `Room ${item.id} minimum bounds`);
    const max = finiteVector(item.walkableBounds.max, `Room ${item.id} maximum bounds`);
    if (!['x', 'y', 'z'].every((axis) => max[axis as 'x' | 'y' | 'z'] > min[axis as 'x' | 'y' | 'z'])) {
      throw new Error(`Room ${item.id} walkable bounds must have positive volume.`);
    }
    return { id: item.id, name: item.name, deckId: item.deckId, meshPaths: [...item.meshPaths], walkableBounds: { min, max } };
  });

  const portalIds = new Set<string>();
  const portals = value.portals.map((item, index): CadInteriorPortal => {
    if (!record(item) || !nonEmpty(item.id) || !nonEmpty(item.fromRoomId) || !nonEmpty(item.toRoomId) || item.fromRoomId === item.toRoomId || !roomIds.has(item.fromRoomId) || !roomIds.has(item.toRoomId)) {
      throw new Error(`Portal ${index + 1} must connect two different known rooms.`);
    }
    if (portalIds.has(item.id)) throw new Error(`Duplicate portal ID: ${item.id}`);
    portalIds.add(item.id);
    if (item.meshPath !== undefined && !nonEmpty(item.meshPath)) throw new Error(`Portal ${item.id} has an invalid mesh path.`);
    return { id: item.id, fromRoomId: item.fromRoomId, toRoomId: item.toRoomId, ...(item.meshPath ? { meshPath: item.meshPath } : {}) };
  });

  let modelBinding: CadInteriorMetadata['modelBinding'];
  if (value.modelBinding !== undefined) {
    if (!record(value.modelBinding)
      || !nonEmpty(value.modelBinding.fileName)
      || typeof value.modelBinding.byteLength !== 'number'
      || !Number.isSafeInteger(value.modelBinding.byteLength)
      || value.modelBinding.byteLength <= 0
      || value.modelBinding.digestAlgorithm !== 'SHA-256'
      || typeof value.modelBinding.sha256 !== 'string'
      || !/^[a-f0-9]{64}$/.test(value.modelBinding.sha256)) {
      throw new Error('Interior model binding must include a filename, positive byte length and SHA-256 digest.');
    }
    modelBinding = {
      fileName: value.modelBinding.fileName,
      byteLength: value.modelBinding.byteLength,
      sha256: value.modelBinding.sha256,
      digestAlgorithm: 'SHA-256',
    };
  }
  return { schemaVersion: 1, coordinateFrame: 'gltf-y-up-right-handed', units: 'glb', ...(modelBinding ? { modelBinding } : {}), decks, rooms, portals };
}

/** Reject a bound interior manifest when it was authored for a different GLB. */
export function verifyCadInteriorModelBinding(
  metadata: CadInteriorMetadata,
  model: { fileName: string; byteLength: number; sha256: string },
): void {
  if (!metadata.modelBinding) {
    throw new Error('This interior manifest is not bound to a specific GLB. Export a fresh starter manifest and transfer its modelBinding before using it.');
  }
  if (metadata.modelBinding.fileName !== model.fileName
    || metadata.modelBinding.byteLength !== model.byteLength
    || metadata.modelBinding.sha256 !== model.sha256) {
    throw new Error('Interior manifest belongs to a different GLB file or revision. Export a new starter manifest for the currently inspected model.');
  }
}

export interface CadInteriorRoomResolution {
  roomId: string;
  matchedMeshPaths: string[];
  missingMeshPaths: string[];
}

/** Resolve metadata paths against the imported component manifest without fabricating missing geometry. */
export function resolveCadInteriorRooms(
  metadata: CadInteriorMetadata,
  components: readonly { path: string }[],
): CadInteriorRoomResolution[] {
  const available = new Set(components.map((component) => component.path));
  return metadata.rooms.map((room) => ({
    roomId: room.id,
    matchedMeshPaths: room.meshPaths.filter((path) => available.has(path)),
    missingMeshPaths: room.meshPaths.filter((path) => !available.has(path)),
  }));
}


export interface CadInteriorPortalResolution {
  portalId: string;
  fromRoomId: string;
  toRoomId: string;
  matchedMeshPath: string | null;
  missingMeshPath: string | null;
  geometryStatus: 'matched' | 'missing' | 'unmapped';
}

/**
 * Resolve optional portal mesh paths against imported geometry.
 * A logical room link without a portal mesh remains explicitly unmapped;
 * a matching mesh path is association evidence, not proof of an operable door.
 */
export function resolveCadInteriorPortals(
  metadata: CadInteriorMetadata,
  components: readonly { path: string }[],
): CadInteriorPortalResolution[] {
  const available = new Set(components.map((component) => component.path));
  return metadata.portals.map((portal) => {
    if (!portal.meshPath) {
      return { portalId: portal.id, fromRoomId: portal.fromRoomId, toRoomId: portal.toRoomId, matchedMeshPath: null, missingMeshPath: null, geometryStatus: 'unmapped' };
    }
    const matched = available.has(portal.meshPath);
    return {
      portalId: portal.id,
      fromRoomId: portal.fromRoomId,
      toRoomId: portal.toRoomId,
      matchedMeshPath: matched ? portal.meshPath : null,
      missingMeshPath: matched ? null : portal.meshPath,
      geometryStatus: matched ? 'matched' : 'missing',
    };
  });
}


export interface CadInteriorRoute {
  roomIds: string[];
  portalIds: string[];
  portalGeometryStatus: 'matched' | 'unverified' | 'not-required';
}

/**
 * Find a deterministic room route. Geometry-linked mode only traverses portals
 * whose declared mesh paths resolve in the imported GLB hierarchy. This does
 * not establish door operability, clearances or collision-free traversal.
 */
export function findCadInteriorRoute(
  metadata: CadInteriorMetadata,
  fromRoomId: string,
  toRoomId: string,
  portalResolutions: readonly CadInteriorPortalResolution[],
  mode: 'logical' | 'geometry-linked' = 'geometry-linked',
): CadInteriorRoute | null {
  const roomIds = new Set(metadata.rooms.map((room) => room.id));
  if (!roomIds.has(fromRoomId) || !roomIds.has(toRoomId)) return null;
  if (fromRoomId === toRoomId) return { roomIds: [fromRoomId], portalIds: [], portalGeometryStatus: 'not-required' };

  const resolutionById = new Map(portalResolutions.map((resolution) => [resolution.portalId, resolution]));
  const adjacency = new Map<string, Array<{ roomId: string; portalId: string; matched: boolean }>>();
  for (const roomId of roomIds) adjacency.set(roomId, []);
  for (const portal of metadata.portals) {
    const matched = resolutionById.get(portal.id)?.geometryStatus === 'matched';
    if (mode === 'geometry-linked' && !matched) continue;
    adjacency.get(portal.fromRoomId)?.push({ roomId: portal.toRoomId, portalId: portal.id, matched });
    adjacency.get(portal.toRoomId)?.push({ roomId: portal.fromRoomId, portalId: portal.id, matched });
  }

  const queue = [fromRoomId];
  const previous = new Map<string, { roomId: string; portalId: string }>();
  const visited = new Set([fromRoomId]);
  while (queue.length) {
    const current = queue.shift()!;
    for (const edge of adjacency.get(current) ?? []) {
      if (visited.has(edge.roomId)) continue;
      visited.add(edge.roomId);
      previous.set(edge.roomId, { roomId: current, portalId: edge.portalId });
      if (edge.roomId === toRoomId) {
        const routeRooms = [toRoomId];
        const routePortals: string[] = [];
        let cursor = toRoomId;
        while (cursor !== fromRoomId) {
          const step = previous.get(cursor);
          if (!step) return null;
          routePortals.push(step.portalId);
          cursor = step.roomId;
          routeRooms.push(cursor);
        }
        routeRooms.reverse();
        routePortals.reverse();
        const allMatched = routePortals.every((id) => resolutionById.get(id)?.geometryStatus === 'matched');
        return { roomIds: routeRooms, portalIds: routePortals, portalGeometryStatus: allMatched ? 'matched' : 'unverified' };
      }
      queue.push(edge.roomId);
    }
  }
  return null;
}


export interface CadInteriorCenteredBounds {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

/**
 * Convert authored GLB room bounds into the centered scene frame used by the
 * Design Studio after subtracting the imported model's world-space bounds
 * center. The input center must be measured before that recentering operation.
 */
export function centerCadInteriorBounds(
  bounds: CadBounds3,
  modelCenter: { x: number; y: number; z: number },
): CadInteriorCenteredBounds {
  const axes = ['x', 'y', 'z'] as const;
  for (const axis of axes) {
    if (!Number.isFinite(modelCenter[axis])) throw new Error('Model center must contain finite coordinates.');
    if (!Number.isFinite(bounds.min[axis]) || !Number.isFinite(bounds.max[axis]) || bounds.max[axis] <= bounds.min[axis]) {
      throw new Error('Room bounds must contain finite coordinates and positive volume.');
    }
  }
  return {
    min: { x: bounds.min.x - modelCenter.x, y: bounds.min.y - modelCenter.y, z: bounds.min.z - modelCenter.z },
    max: { x: bounds.max.x - modelCenter.x, y: bounds.max.y - modelCenter.y, z: bounds.max.z - modelCenter.z },
  };
}


/** Transform authored GLB bounds through a column-major 4×4 matrix into world-space AABB bounds. */
export function transformCadInteriorBounds(bounds: CadBounds3, matrixElements: readonly number[]): CadBounds3 {
  if (matrixElements.length !== 16 || !matrixElements.every(Number.isFinite)) throw new Error('Interior transform must contain 16 finite matrix elements.');
  const axes = ['x', 'y', 'z'] as const;
  for (const axis of axes) if (!Number.isFinite(bounds.min[axis]) || !Number.isFinite(bounds.max[axis]) || bounds.max[axis] <= bounds.min[axis]) throw new Error('Room bounds must contain finite coordinates and positive volume.');
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    const w = matrixElements[3] * x + matrixElements[7] * y + matrixElements[11] * z + matrixElements[15];
    if (!Number.isFinite(w) || Math.abs(w) < 1e-12) throw new Error('Interior transform produced an invalid homogeneous coordinate.');
    const point = {
      x: (matrixElements[0] * x + matrixElements[4] * y + matrixElements[8] * z + matrixElements[12]) / w,
      y: (matrixElements[1] * x + matrixElements[5] * y + matrixElements[9] * z + matrixElements[13]) / w,
      z: (matrixElements[2] * x + matrixElements[6] * y + matrixElements[10] * z + matrixElements[14]) / w,
    };
    for (const axis of axes) { if (!Number.isFinite(point[axis])) throw new Error('Interior transform produced non-finite bounds.'); min[axis] = Math.min(min[axis], point[axis]); max[axis] = Math.max(max[axis], point[axis]); }
  }
  return { min, max };
}


export interface CadInteriorRoomVisibility {
  roomId: string;
  visibleMeshPaths: string[];
  hiddenMeshPaths: string[];
  missingMeshPaths: string[];
  unmappedMeshPaths: string[];
}

/**
 * Resolve a room inspection view without guessing mesh ownership.
 * Components not assigned to any room remain visible; meshes assigned to
 * other rooms are hidden. Missing room paths are reported, never substituted.
 */
export function resolveCadInteriorRoomVisibility(
  metadata: CadInteriorMetadata,
  roomId: string,
  components: readonly { path: string }[],
): CadInteriorRoomVisibility | null {
  const room = metadata.rooms.find((candidate) => candidate.id === roomId);
  if (!room) return null;
  const available = new Set(components.map((component) => component.path));
  const owners = new Map<string, string>();
  for (const candidate of metadata.rooms) {
    for (const path of candidate.meshPaths) owners.set(path, candidate.id);
  }
  const visibleMeshPaths = room.meshPaths.filter((path) => available.has(path));
  const missingMeshPaths = room.meshPaths.filter((path) => !available.has(path));
  const hiddenMeshPaths = [...owners.entries()]
    .filter(([path, owner]) => owner !== roomId && available.has(path))
    .map(([path]) => path);
  const unmappedMeshPaths = components
    .map((component) => component.path)
    .filter((path) => !owners.has(path));
  return { roomId, visibleMeshPaths, hiddenMeshPaths, missingMeshPaths, unmappedMeshPaths };
}


export interface CadInteriorDeckVisibility {
  deckId: string;
  visibleMeshPaths: string[];
  hiddenMeshPaths: string[];
  missingMeshPaths: string[];
  unmappedMeshPaths: string[];
}

/** Resolve a deck inspection view; unassigned components remain visible. */
export function resolveCadInteriorDeckVisibility(
  metadata: CadInteriorMetadata,
  deckId: string,
  components: readonly { path: string }[],
): CadInteriorDeckVisibility | null {
  if (!metadata.decks.some((deck) => deck.id === deckId)) return null;
  const deckRoomIds = new Set(metadata.rooms.filter((room) => room.deckId === deckId).map((room) => room.id));
  const allRoomPaths = new Set(metadata.rooms.flatMap((room) => room.meshPaths));
  const available = new Set(components.map((component) => component.path));
  const visibleMeshPaths = metadata.rooms
    .filter((room) => room.deckId === deckId)
    .flatMap((room) => room.meshPaths)
    .filter((path) => available.has(path));
  const missingMeshPaths = metadata.rooms
    .filter((room) => room.deckId === deckId)
    .flatMap((room) => room.meshPaths)
    .filter((path) => !available.has(path));
  const hiddenMeshPaths = metadata.rooms
    .filter((room) => !deckRoomIds.has(room.id))
    .flatMap((room) => room.meshPaths)
    .filter((path) => available.has(path));
  const unmappedMeshPaths = components.map((component) => component.path).filter((path) => !allRoomPaths.has(path));
  return { deckId, visibleMeshPaths, hiddenMeshPaths, missingMeshPaths, unmappedMeshPaths };
}


export interface CadInteriorBoundsScreen {
  status: 'inside-assembly-envelope' | 'partially-outside-assembly-envelope' | 'outside-assembly-envelope';
  outsideAxes: Array<'x' | 'y' | 'z'>;
  overlapVolumeUnits3: number;
  walkableVolumeUnits3: number;
}

/**
 * Compare authored walkable bounds with the complete imported assembly AABB.
 * This is only a coordinate/envelope sanity check: it does not inspect floors,
 * walls, obstacles, door openings, slopes or physical traversability.
 */
export function screenCadInteriorWalkableBounds(
  walkableBounds: CadBounds3,
  assemblyBounds: CadBounds3,
  tolerance = 1e-6,
): CadInteriorBoundsScreen {
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1) {
    throw new Error('Bounds-screen tolerance must be finite and between 0 and 1 GLB units.');
  }
  const axes = ['x', 'y', 'z'] as const;
  for (const axis of axes) {
    if (!Number.isFinite(walkableBounds.min[axis]) || !Number.isFinite(walkableBounds.max[axis])
      || walkableBounds.max[axis] <= walkableBounds.min[axis]
      || !Number.isFinite(assemblyBounds.min[axis]) || !Number.isFinite(assemblyBounds.max[axis])
      || assemblyBounds.max[axis] <= assemblyBounds.min[axis]) {
      throw new Error('Walkable and assembly bounds must contain finite coordinates and positive volume.');
    }
  }
  const outsideAxes = axes.filter((axis) =>
    walkableBounds.min[axis] < assemblyBounds.min[axis] - tolerance
    || walkableBounds.max[axis] > assemblyBounds.max[axis] + tolerance,
  );
  const overlapSize = axes.map((axis) => Math.max(0,
    Math.min(walkableBounds.max[axis], assemblyBounds.max[axis])
    - Math.max(walkableBounds.min[axis], assemblyBounds.min[axis]),
  ));
  const walkableSize = axes.map((axis) => walkableBounds.max[axis] - walkableBounds.min[axis]);
  // Use a per-axis linear tolerance to detect separation. Comparing a volume
  // against tolerance cubed incorrectly classified thin, real intersections
  // as wholly outside when tolerance was larger than one axis of overlap.
  const separatedAxes = overlapSize.filter((size) => size <= tolerance).length;
  const overlapVolumeUnits3 = overlapSize[0] * overlapSize[1] * overlapSize[2];
  const walkableVolumeUnits3 = walkableSize[0] * walkableSize[1] * walkableSize[2];
  if (!Number.isFinite(overlapVolumeUnits3) || !Number.isFinite(walkableVolumeUnits3)) {
    throw new Error('Walkable bounds volume exceeds the supported numeric range.');
  }
  const status = outsideAxes.length === 0
    ? 'inside-assembly-envelope'
    : separatedAxes > 0
      ? 'outside-assembly-envelope'
      : 'partially-outside-assembly-envelope';
  return { status, outsideAxes: [...outsideAxes], overlapVolumeUnits3, walkableVolumeUnits3 };
}
