import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeCadTriangleGeometry, analyzeTriangleGeometry, transformCadPositionsToMetres } from '../src/utils/spacecraftTriangleGeometry';

test('measures indexed horizontal surface area, bounds and orientation fraction', () => {
  const result = analyzeTriangleGeometry({
    positions: new Float64Array([
      0, 0, 0,
      2, 0, 0,
      2, 0, 3,
      0, 0, 3,
    ]),
    indices: new Uint16Array([0, 2, 1, 0, 3, 2]),
  });
  assert.equal(result.status, 'measured');
  assert.equal(result.vertexCount, 4);
  assert.equal(result.triangleCount, 2);
  assert.equal(result.degenerateTriangleCount, 0);
  assert.equal(result.surfaceAreaM2, 6);
  assert.equal(result.nearHorizontalAreaM2, 6);
  assert.equal(result.nearHorizontalAreaFraction, 1);
  assert.deepEqual(result.boundsM, { min: [0, 0, 0], max: [2, 0, 3] });
});

test('measures non-indexed vertical mesh without classifying it as horizontal area', () => {
  const result = analyzeTriangleGeometry({
    positions: [
      0, 0, 0, 0, 2, 0, 0, 2, 3,
      0, 0, 0, 0, 2, 3, 0, 0, 3,
    ],
  });
  assert.equal(result.triangleCount, 2);
  assert.equal(result.surfaceAreaM2, 6);
  assert.equal(result.nearHorizontalAreaM2, 0);
});

test('counts degenerate triangles without allowing them to inflate surface area', () => {
  const result = analyzeTriangleGeometry({
    positions: [
      0, 0, 0, 2, 0, 0, 0, 0, 2,
      0, 0, 0, 1, 0, 0, 2, 0, 0,
    ],
  });
  assert.equal(result.triangleCount, 2);
  assert.equal(result.degenerateTriangleCount, 1);
  assert.equal(result.surfaceAreaM2, 2);
  assert.equal(result.nearHorizontalAreaFraction, 1);
});

test('honours a bounded horizontal-normal threshold', () => {
  const result = analyzeTriangleGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 1],
  }, { horizontalNormalYThreshold: 0.5 });
  assert.equal(result.triangleCount, 1);
  assert.ok(result.nearHorizontalAreaFraction > 0);
  assert.throws(() => analyzeTriangleGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 1],
  }, { horizontalNormalYThreshold: 0 }), /threshold/);
});

test('rejects malformed, non-finite and out-of-range geometry', () => {
  assert.throws(() => analyzeTriangleGeometry({ positions: [0, 0, 0, 1, 0] }), /positions/);
  assert.throws(() => analyzeTriangleGeometry({ positions: [0, 0, 0, 1, 0, 0, 0, Number.NaN, 1] }), /finite coordinates/);
  assert.throws(() => analyzeTriangleGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
    indices: [0, 1, 3],
  }), /outside the supplied vertex array/);
  assert.throws(() => analyzeTriangleGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
    indices: [0, 1],
  }), /complete triangles/);
});

test('transforms explicitly declared millimetre coordinates through a column-major world matrix', () => {
  // The matrix translation is in the same declared source unit as the local vertices.
  const positions = transformCadPositionsToMetres({
    positions: [1000, 0, 0, 0, 1000, 0],
    matrixWorldElements: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 2000, 3000, 4000, 1],
    declaredUnit: 'mm',
  });
  assert.deepEqual(Array.from(positions), [2, 4, 4, 1, 3, 4]);
});

test('converts supported CAD length units to metres', () => {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const [unit, expected] of [['m', 1], ['cm', 0.01], ['mm', 0.001], ['in', 0.0254], ['ft', 0.3048]] as const) {
    const result = transformCadPositionsToMetres({ positions: [1, 0, 0], matrixWorldElements: identity, declaredUnit: unit });
    assert.equal(result[0], expected);
  }
});

test('rejects undeclared units, projective/singular matrices and non-finite coordinates', () => {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.throws(() => transformCadPositionsToMetres({ positions: [1, 0, 0], matrixWorldElements: identity, declaredUnit: 'unknown' as never }), /unit/);
  assert.throws(() => transformCadPositionsToMetres({ positions: [1, 0, 0], matrixWorldElements: [...identity.slice(0, 15), 2], declaredUnit: 'm' }), /affine/);
  assert.throws(() => transformCadPositionsToMetres({ positions: [1, 0, 0], matrixWorldElements: [0, 0, 0, 0, ...identity.slice(4)], declaredUnit: 'm' }), /non-singular/);
  assert.throws(() => transformCadPositionsToMetres({ positions: [Number.NaN, 0, 0], matrixWorldElements: identity, declaredUnit: 'm' }), /finite coordinates/);
});


test('composes declared CAD units and world transform before measuring triangle geometry', () => {
  const result = analyzeCadTriangleGeometry({
    positions: [0, 0, 0, 2000, 0, 0, 0, 0, 3000],
    matrixWorldElements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1000, 2000, 3000, 1],
    declaredUnit: 'mm',
  });
  assert.deepEqual(Array.from(result.worldPositionsM), [1, 2, 3, 3, 2, 3, 1, 2, 6]);
  assert.equal(result.diagnostics.surfaceAreaM2, 6);
  assert.deepEqual(result.diagnostics.boundsM, { min: [1, 2, 3], max: [3, 2, 6] });
  assert.equal(result.diagnostics.nearHorizontalAreaFraction, 1);
});

test('CAD triangle analysis preserves indexed topology and fails closed on invalid transform input', () => {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const result = analyzeCadTriangleGeometry({
    positions: [0, 0, 0, 2, 0, 0, 0, 0, 2, 100, 100, 100],
    indices: [0, 1, 2],
    matrixWorldElements: identity,
    declaredUnit: 'm',
  });
  assert.equal(result.diagnostics.vertexCount, 4);
  assert.equal(result.diagnostics.triangleCount, 1);
  assert.equal(result.diagnostics.surfaceAreaM2, 2);
  assert.throws(() => analyzeCadTriangleGeometry({
    positions: [0, 0, 0, 1, 0, 0, 0, 0, 1],
    matrixWorldElements: identity,
    declaredUnit: 'mm',
    indices: [0, 1, 9],
  }), /outside the supplied vertex array/);
});
