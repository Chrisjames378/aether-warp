import assert from 'node:assert/strict';
import test from 'node:test';
import { measureRectangularPortalAperture } from '../src/utils/portalApertureGeometry';

test('measures a rectangular vertical aperture from its triangulated boundary loop', () => {
  const positions = [0, 0, 0, 0, 2, 0, 0, 2, 0.9, 0, 0, 0.9];
  const result = measureRectangularPortalAperture({ positions, indices: [0, 1, 2, 0, 2, 3] });
  assert.equal(result.status, 'measured');
  assert.equal(result.widthM, 0.9);
  assert.equal(result.heightM, 2);
  assert.equal(result.plane, 'x-constant');
  assert.equal(result.boundaryVertexCount, 4);
});

test('blocks non-rectangular, branched, and malformed portal boundaries', () => {
  assert.equal(measureRectangularPortalAperture({ positions: [0,0,0, 1,0,0, 0,1,0] }).status, 'blocked');
  assert.throws(() => measureRectangularPortalAperture({ positions: [0,0,0, 1,0,0, 0,1,0], indices: [0,1,99] }), /invalid triangle index/);
});

test('measures an aperture in a z-constant vertical plane', () => {
  const positions = [0,0,0, 1,0,0, 1,2,0, 0,2,0];
  const result = measureRectangularPortalAperture({ positions, indices: [0,1,2, 0,2,3] });
  assert.equal(result.status, 'measured');
  assert.equal(result.widthM, 1);
  assert.equal(result.heightM, 2);
  assert.equal(result.plane, 'z-constant');
});
