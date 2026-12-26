import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatScaledEnvelope,
  metresToDrawingMillimetres,
  validateCadUpload,
  validateSpacecraftDimensions,
} from '../src/utils/spacecraftCad';

test('CAD dimensions validate and reject missing, non-finite, negative and implausible values', () => {
  assert.deepEqual(validateSpacecraftDimensions({ lengthM: 142, widthM: 36, heightM: 24 }), { lengthM: 142, widthM: 36, heightM: 24 });
  for (const value of [null, {}, { lengthM: -1, widthM: 2, heightM: 3 }, { lengthM: Infinity, widthM: 2, heightM: 3 }]) {
    assert.throws(() => validateSpacecraftDimensions(value));
  }
});

test('engineering scale conversion uses physical dimensions rather than a decorative ratio label', () => {
  assert.equal(metresToDrawingMillimetres(142, 250), 568);
  assert.deepEqual(formatScaledEnvelope({ lengthM: 142, widthM: 36, heightM: 24 }, 250), {
    lengthMm: 568, widthMm: 144, heightMm: 96,
  });
  assert.throws(() => metresToDrawingMillimetres(142, 0));
});

test('CAD upload gate accepts only non-empty GLB files up to 100 MB', () => {
  assert.equal(validateCadUpload({ name: 'ship.glb', size: 1024 }).valid, true);
  assert.equal(validateCadUpload({ name: 'ship.step', size: 1024 }).valid, false);
  assert.equal(validateCadUpload({ name: 'ship.glb', size: 0 }).valid, false);
  assert.equal(validateCadUpload({ name: 'ship.glb', size: 101 * 1024 * 1024 }).valid, false);
});
