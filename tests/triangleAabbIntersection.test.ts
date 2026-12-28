import assert from 'node:assert/strict';
import test from 'node:test';
import { meshIntersectsAabb, triangleIntersectsAabb } from '../src/utils/triangleAabbIntersection';

const box = { min: [0,0,0] as const, max: [1,1,1] as const };

test('triangle/AABB SAT detects a triangle crossing the box', () => {
  assert.equal(triangleIntersectsAabb([[-1,0.5,0.5],[2,0.5,0.5],[0.5,2,0.5]],box),true);
});

test('triangle/AABB SAT rejects a triangle whose bounds overlap but geometry misses', () => {
  assert.equal(triangleIntersectsAabb([[1.1,1.1,0],[1.2,1.1,0],[1.1,1.2,0]],box),false);
});

test('mesh narrow phase supports indexed geometry and rejects invalid indices', () => {
  const positions = [-1,0.5,0.5, 2,0.5,0.5, 0.5,2,0.5];
  assert.equal(meshIntersectsAabb({positions,indices:[0,1,2]},box),true);
  assert.throws(()=>meshIntersectsAabb({positions,indices:[0,1,8]},box),/invalid triangle index/);
});

test('mesh narrow phase supports non-indexed geometry and separated triangles', () => {
  assert.equal(meshIntersectsAabb({positions:[2,2,2,3,2,2,2,3,2]},box),false);
});
