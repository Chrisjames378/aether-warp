import assert from 'node:assert/strict';
import test from 'node:test';
import { centerCadInteriorBounds, resolveCadInteriorRooms, validateCadInteriorMetadata, verifyCadInteriorModelBinding } from '../src/utils/spacecraftInterior';

const sample = {
  schemaVersion: 1,
  coordinateFrame: 'gltf-y-up-right-handed',
  units: 'glb',
  decks: [{ id: 'deck-01', name: 'Habitation', elevationUnits: 2.5 }],
  rooms: [
    { id: 'crew-quarters', name: 'Crew quarters', deckId: 'deck-01', meshPaths: ['Habitation / Crew quarters'], walkableBounds: { min: { x: -2, y: 0, z: -3 }, max: { x: 2, y: 2.4, z: 3 } } },
    { id: 'galley', name: 'Galley', deckId: 'deck-01', meshPaths: ['Habitation / Galley'], walkableBounds: { min: { x: 2, y: 0, z: -3 }, max: { x: 4, y: 2.4, z: 3 } } },
  ],
  portals: [{ id: 'door-crew-galley', fromRoomId: 'crew-quarters', toRoomId: 'galley', meshPath: 'Habitation / Door 01' }],
};

test('interior metadata validates decks, rooms, walkable bounds and room-to-room portals', () => {
  const result = validateCadInteriorMetadata(sample);
  assert.equal(result.rooms.length, 2);
  assert.equal(result.portals[0].toRoomId, 'galley');
  assert.deepEqual(result.rooms[0].walkableBounds.min, { x: -2, y: 0, z: -3 });
});

test('interior metadata rejects unsupported frames, duplicate IDs and unknown references', () => {
  assert.throws(() => validateCadInteriorMetadata({ ...sample, units: 'm' }), /authored GLB units/);
  assert.throws(() => validateCadInteriorMetadata({ ...sample, decks: [...sample.decks, sample.decks[0]] }), /Duplicate deck ID/);
  assert.throws(() => validateCadInteriorMetadata({ ...sample, portals: [{ id: 'bad', fromRoomId: 'missing', toRoomId: 'galley' }] }), /two different known rooms/);
  assert.throws(() => validateCadInteriorMetadata({ ...sample, rooms: [{ ...sample.rooms[0], walkableBounds: { min: { x: 1, y: 0, z: 0 }, max: { x: 1, y: 2, z: 3 } } }, sample.rooms[1]] }), /positive volume/);
});

test('interior metadata rejects mesh paths assigned to multiple rooms and malformed paths', () => {
  const duplicate = { ...sample, rooms: [sample.rooms[0], { ...sample.rooms[1], meshPaths: sample.rooms[0].meshPaths }] };
  assert.throws(() => validateCadInteriorMetadata(duplicate), /assigned to more than one room/);
  assert.throws(() => validateCadInteriorMetadata({ ...sample, rooms: [{ ...sample.rooms[0], meshPaths: [] }, sample.rooms[1]] }), /one or more named GLB mesh paths/);
});

test('room resolution reports missing imported geometry rather than substituting a procedural room', () => {
  const metadata = validateCadInteriorMetadata(sample);
  assert.deepEqual(resolveCadInteriorRooms(metadata, [{ path: 'Habitation / Crew quarters' }]), [
    { roomId: 'crew-quarters', matchedMeshPaths: ['Habitation / Crew quarters'], missingMeshPaths: [] },
    { roomId: 'galley', matchedMeshPaths: [], missingMeshPaths: ['Habitation / Galley'] },
  ]);
});


test('portal resolution distinguishes matched, missing and unmapped portal geometry', async () => {
  const { resolveCadInteriorPortals } = await import('../src/utils/spacecraftInterior');
  const metadata = validateCadInteriorMetadata({
    ...sample,
    portals: [
      sample.portals[0],
      { id: 'door-missing', fromRoomId: 'crew-quarters', toRoomId: 'galley', meshPath: 'Habitation / Door 02' },
      { id: 'logical-link', fromRoomId: 'crew-quarters', toRoomId: 'galley' },
    ],
  });
  assert.deepEqual(resolveCadInteriorPortals(metadata, [{ path: 'Habitation / Door 01' }]), [
    { portalId: 'door-crew-galley', fromRoomId: 'crew-quarters', toRoomId: 'galley', matchedMeshPath: 'Habitation / Door 01', missingMeshPath: null, geometryStatus: 'matched' },
    { portalId: 'door-missing', fromRoomId: 'crew-quarters', toRoomId: 'galley', matchedMeshPath: null, missingMeshPath: 'Habitation / Door 02', geometryStatus: 'missing' },
    { portalId: 'logical-link', fromRoomId: 'crew-quarters', toRoomId: 'galley', matchedMeshPath: null, missingMeshPath: null, geometryStatus: 'unmapped' },
  ]);
});


test('interior route finder returns deterministic logical and geometry-linked routes', async () => {
  const { findCadInteriorRoute, resolveCadInteriorPortals } = await import('../src/utils/spacecraftInterior');
  const metadata = validateCadInteriorMetadata({
    ...sample,
    rooms: [
      ...sample.rooms,
      { id: 'lab', name: 'Science lab', deckId: 'deck-01', meshPaths: ['Habitation / Lab'], walkableBounds: { min: { x: 4, y: 0, z: -3 }, max: { x: 6, y: 2.4, z: 3 } } },
    ],
    portals: [
      sample.portals[0],
      { id: 'door-galley-lab', fromRoomId: 'galley', toRoomId: 'lab', meshPath: 'Habitation / Door 02' },
    ],
  });
  const resolutions = resolveCadInteriorPortals(metadata, [{ path: 'Habitation / Door 01' }]);
  assert.deepEqual(findCadInteriorRoute(metadata, 'crew-quarters', 'galley', resolutions), {
    roomIds: ['crew-quarters', 'galley'], portalIds: ['door-crew-galley'], portalGeometryStatus: 'matched',
  });
  assert.equal(findCadInteriorRoute(metadata, 'crew-quarters', 'lab', resolutions), null);
  assert.deepEqual(findCadInteriorRoute(metadata, 'crew-quarters', 'lab', resolutions, 'logical'), {
    roomIds: ['crew-quarters', 'galley', 'lab'], portalIds: ['door-crew-galley', 'door-galley-lab'], portalGeometryStatus: 'unverified',
  });
});

test('interior route finder handles same-room and unknown-room requests', async () => {
  const { findCadInteriorRoute, resolveCadInteriorPortals } = await import('../src/utils/spacecraftInterior');
  const metadata = validateCadInteriorMetadata(sample);
  const resolutions = resolveCadInteriorPortals(metadata, []);
  assert.deepEqual(findCadInteriorRoute(metadata, 'crew-quarters', 'crew-quarters', resolutions), {
    roomIds: ['crew-quarters'], portalIds: [], portalGeometryStatus: 'not-required',
  });
  assert.equal(findCadInteriorRoute(metadata, 'unknown', 'galley', resolutions), null);
});


test('room bounds transform from authored GLB coordinates into the centered viewer frame', () => {
  const result = centerCadInteriorBounds(
    { min: { x: 8, y: -2, z: 4 }, max: { x: 12, y: 2, z: 10 } },
    { x: 10, y: 1, z: 7 },
  );
  assert.deepEqual(result, {
    min: { x: -2, y: -3, z: -3 },
    max: { x: 2, y: 1, z: 3 },
  });
});

test('room bounds centering rejects invalid centers and degenerate bounds', () => {
  assert.throws(() => centerCadInteriorBounds(
    { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
    { x: 0, y: Number.NaN, z: 0 },
  ), /finite coordinates/);
  assert.throws(() => centerCadInteriorBounds(
    { min: { x: 1, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } },
    { x: 0, y: 0, z: 0 },
  ), /positive volume/);
});


test('interior bounds transform through translation, rotation and non-uniform scale before centering', async () => {
  const { transformCadInteriorBounds } = await import('../src/utils/spacecraftInterior');
  const transformed = transformCadInteriorBounds(
    { min: { x: 0, y: 0, z: 0 }, max: { x: 2, y: 1, z: 3 } },
    [0, 0, -2, 0, 0, 1, 0, 0, 1, 0, 0, 0, 10, 3, -4, 1],
  );
  assert.deepEqual(transformed, { min: { x: 10, y: 3, z: -8 }, max: { x: 13, y: 4, z: -4 } });
  assert.deepEqual(centerCadInteriorBounds(transformed, { x: 11.5, y: 3.5, z: -6 }), { min: { x: -1.5, y: -0.5, z: -2 }, max: { x: 1.5, y: 0.5, z: 2 } });
});

test('interior bounds transform rejects malformed matrices and invalid homogeneous results', async () => {
  const { transformCadInteriorBounds } = await import('../src/utils/spacecraftInterior');
  const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } };
  assert.throws(() => transformCadInteriorBounds(bounds, [1, 0, 0]), /16 finite matrix elements/);
  assert.throws(() => transformCadInteriorBounds(bounds, Array(16).fill(0)), /invalid homogeneous coordinate/);
});


test('interior manifest model binding validates exact filename, byte length and SHA-256', () => {
  const bound = validateCadInteriorMetadata({
    ...sample,
    modelBinding: { fileName: 'ship.glb', byteLength: 4096, sha256: 'a'.repeat(64), digestAlgorithm: 'SHA-256' },
  });
  assert.deepEqual(bound.modelBinding, {
    fileName: 'ship.glb', byteLength: 4096, sha256: 'a'.repeat(64), digestAlgorithm: 'SHA-256',
  });
  verifyCadInteriorModelBinding(bound, { fileName: 'ship.glb', byteLength: 4096, sha256: 'a'.repeat(64) });
  assert.throws(() => verifyCadInteriorModelBinding(bound, { fileName: 'other.glb', byteLength: 4096, sha256: 'a'.repeat(64) }), /different GLB/);
  assert.throws(() => verifyCadInteriorModelBinding(bound, { fileName: 'ship.glb', byteLength: 4096, sha256: 'b'.repeat(64) }), /different GLB/);
  assert.throws(() => verifyCadInteriorModelBinding(validateCadInteriorMetadata(sample), { fileName: 'ship.glb', byteLength: 4096, sha256: 'a'.repeat(64) }), /not bound/);
  assert.throws(() => validateCadInteriorMetadata({
    ...sample,
    modelBinding: { fileName: 'ship.glb', byteLength: 0, sha256: 'bad', digestAlgorithm: 'SHA-256' },
  }), /filename, positive byte length and SHA-256/);
});


test('room visibility isolates mapped meshes while preserving unmapped components', async () => {
  const { resolveCadInteriorRoomVisibility } = await import('../src/utils/spacecraftInterior');
  const metadata = validateCadInteriorMetadata(sample);
  assert.deepEqual(resolveCadInteriorRoomVisibility(metadata, 'crew-quarters', [
    { path: 'Habitation / Crew quarters' },
    { path: 'Habitation / Galley' },
    { path: 'Hull / Frame 01' },
  ]), {
    roomId: 'crew-quarters',
    visibleMeshPaths: ['Habitation / Crew quarters'],
    hiddenMeshPaths: ['Habitation / Galley'],
    missingMeshPaths: [],
    unmappedMeshPaths: ['Hull / Frame 01'],
  });
  assert.deepEqual(resolveCadInteriorRoomVisibility(metadata, 'galley', [
    { path: 'Habitation / Crew quarters' },
    { path: 'Hull / Frame 01' },
  ]), {
    roomId: 'galley',
    visibleMeshPaths: [],
    hiddenMeshPaths: ['Habitation / Crew quarters'],
    missingMeshPaths: ['Habitation / Galley'],
    unmappedMeshPaths: ['Hull / Frame 01'],
  });
  assert.equal(resolveCadInteriorRoomVisibility(metadata, 'unknown-room', []), null);
});


test('deck visibility isolates rooms on the selected deck and preserves unmapped structure', async () => {
  const { resolveCadInteriorDeckVisibility } = await import('../src/utils/spacecraftInterior');
  const metadata = validateCadInteriorMetadata({
    ...sample,
    decks: [...sample.decks, { id: 'deck-02', name: 'Engineering', elevationUnits: -1 }],
    rooms: [...sample.rooms, {
      id: 'reactor-room',
      name: 'Reactor room',
      deckId: 'deck-02',
      meshPaths: ['Engineering / Reactor room'],
      walkableBounds: { min: { x: -2, y: -2, z: -3 }, max: { x: 2, y: 0, z: 3 } },
    }],
  });
  assert.deepEqual(resolveCadInteriorDeckVisibility(metadata, 'deck-01', [
    { path: 'Habitation / Crew quarters' },
    { path: 'Habitation / Galley' },
    { path: 'Engineering / Reactor room' },
    { path: 'Hull / Frame 01' },
  ]), {
    deckId: 'deck-01',
    visibleMeshPaths: ['Habitation / Crew quarters', 'Habitation / Galley'],
    hiddenMeshPaths: ['Engineering / Reactor room'],
    missingMeshPaths: [],
    unmappedMeshPaths: ['Hull / Frame 01'],
  });
  assert.equal(resolveCadInteriorDeckVisibility(metadata, 'unknown-deck', []), null);
});


test('walkable bounds screening detects bounds inside, partially outside and outside the assembly envelope', async () => {
  const { screenCadInteriorWalkableBounds } = await import('../src/utils/spacecraftInterior');
  const assembly = { min: { x: -5, y: -2, z: -5 }, max: { x: 5, y: 4, z: 5 } };
  assert.deepEqual(screenCadInteriorWalkableBounds(
    { min: { x: -2, y: 0, z: -2 }, max: { x: 2, y: 3, z: 2 } }, assembly,
  ), {
    status: 'inside-assembly-envelope', outsideAxes: [], overlapVolumeUnits3: 48, walkableVolumeUnits3: 48,
  });
  const partial = screenCadInteriorWalkableBounds(
    { min: { x: 4, y: 0, z: -2 }, max: { x: 7, y: 3, z: 2 } }, assembly,
  );
  assert.equal(partial.status, 'partially-outside-assembly-envelope');
  assert.deepEqual(partial.outsideAxes, ['x']);
  assert.equal(partial.overlapVolumeUnits3, 12);
  const outside = screenCadInteriorWalkableBounds(
    { min: { x: 8, y: 0, z: -2 }, max: { x: 10, y: 3, z: 2 } }, assembly,
  );
  assert.equal(outside.status, 'outside-assembly-envelope');
  assert.equal(outside.overlapVolumeUnits3, 0);
});

test('walkable bounds screening validates tolerance and both positive-volume bounds', async () => {
  const { screenCadInteriorWalkableBounds } = await import('../src/utils/spacecraftInterior');
  const bounds = { min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } };
  assert.throws(() => screenCadInteriorWalkableBounds(bounds, bounds, -1), /tolerance/);
  assert.throws(() => screenCadInteriorWalkableBounds(bounds, bounds, Number.NaN), /tolerance/);
  assert.throws(() => screenCadInteriorWalkableBounds(bounds, { ...bounds, max: { x: 0, y: 1, z: 1 } }), /positive volume/);
});


test('walkable bounds screening applies tolerance per axis instead of to overlap volume', async () => {
  const { screenCadInteriorWalkableBounds } = await import('../src/utils/spacecraftInterior');
  const assembly = { min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 100, z: 100 } };
  const barelyTouching = screenCadInteriorWalkableBounds(
    { min: { x: 99.999, y: 10, z: 10 }, max: { x: 101, y: 90, z: 90 } },
    assembly,
    0.01,
  );
  assert.equal(barelyTouching.status, 'outside-assembly-envelope');
  assert.ok(Math.abs(barelyTouching.overlapVolumeUnits3 - 6.4) < 1e-9);
  const meaningfulOverlap = screenCadInteriorWalkableBounds(
    { min: { x: 99, y: 10, z: 10 }, max: { x: 101, y: 90, z: 90 } },
    assembly,
    0.01,
  );
  assert.equal(meaningfulOverlap.status, 'partially-outside-assembly-envelope');
});

test('walkable bounds screening rejects volumes that overflow numeric range', async () => {
  const { screenCadInteriorWalkableBounds } = await import('../src/utils/spacecraftInterior');
  const huge = { min: { x: 0, y: 0, z: 0 }, max: { x: 1e200, y: 1e200, z: 1e200 } };
  assert.throws(() => screenCadInteriorWalkableBounds(huge, huge), /numeric range/);
});
