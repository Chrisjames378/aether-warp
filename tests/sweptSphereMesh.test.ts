import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSweptSphereAgainstMesh, pointTriangleDistanceM, MAX_SWEPT_SPHERE_TRIANGLE_TESTS } from '../src/utils/sweptSphereMesh';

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

test('combined sample and triangle work is capped before geometry evaluation',()=>{
  const positions=new Array(30*3).fill(0);
  for(let i=0;i<30;i++) positions.splice(i*9,9,0,0,0,0,1,0,0,0,1);
  assert.equal(MAX_SWEPT_SPHERE_TRIANGLE_TESTS,5_000_000);
  assert.throws(()=>checkSweptSphereAgainstMesh({startM:[0,10,0],endM:[1000,10,0],radiusM:0.001,sampleSpacingM:0.01,positions}),/pair count exceeds/);
});

test('all indexed triangles are validated even when the first triangle collides',()=>{
  assert.throws(()=>checkSweptSphereAgainstMesh({startM:[0,0,0],endM:[0,0,0],radiusM:1,positions:wall.positions,indices:[0,1,2,0,1,99]}),/invalid triangle index/);
});
