import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSweptSphereAgainstMesh, pointTriangleDistanceM } from '../src/utils/sweptSphereMesh';

const wall = { positions: [0,0,0, 0,2,0, 0,0,2] };

test('point-to-triangle distance returns zero on triangle and exact distance off plane',()=>{
  assert.ok(pointTriangleDistanceM([0.2,0.2,0],[0,0,0],[1,0,0],[0,1,0]) < 1e-12);
  assert.ok(Math.abs(pointTriangleDistanceM([0.2,0.2,1],[0,0,0],[1,0,0],[0,1,0])-1) < 1e-12);
});

test('degenerate triangles fall back to their longest available segment',()=>{
  assert.equal(pointTriangleDistanceM([0.5,1,0],[0,0,0],[1,0,0],[2,0,0]),1);
  assert.equal(pointTriangleDistanceM([1,0,0],[0,0,0],[0,0,0],[0,0,0]),1);
});

test('point-to-triangle distance rejects non-finite coordinates',()=>{
  assert.throws(()=>pointTriangleDistanceM([NaN,0,0],[0,0,0],[1,0,0],[0,1,0]),/finite/);
});

test('swept sphere detects a corridor path crossing a wall triangle',()=>{
  const result=checkSweptSphereAgainstMesh({startM:[-1,0.5,0.5],endM:[1,0.5,0.5],radiusM:0.1,...wall});
  assert.equal(result.intersects,true);
  assert.ok(result.conservativeRadiusM>=0.1);
});

test('swept sphere rejects a path safely separated from a triangle',()=>{
  const result=checkSweptSphereAgainstMesh({startM:[-1,3,3],endM:[1,3,3],radiusM:0.1,...wall});
  assert.equal(result.intersects,false);
});

test('sweep validates bounds and malformed indexed geometry',()=>{
  assert.throws(()=>checkSweptSphereAgainstMesh({startM:[0,0,0],endM:[1,0,0],radiusM:0,...wall}),/positive/);
  assert.throws(()=>checkSweptSphereAgainstMesh({startM:[0,0,0],endM:[1,0,0],radiusM:0.1,positions:wall.positions,indices:[0,1,9]}),/invalid triangle index/);
});
