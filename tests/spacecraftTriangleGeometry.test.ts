import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeTriangleGeometry } from '../src/utils/spacecraftTriangleGeometry';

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
