import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateSweptCorridors, sweptCorridorPointToWorldM, validateSweptCorridorManifest, verifySweptCorridorModelBinding } from '../src/utils/sweptCorridorManifest';

const frame={id:'cad-world-v1',originM:[0,0,0],xAxis:[1,0,0],yAxis:[0,1,0],zAxis:[0,0,1],handedness:'right',units:'m'} as const;
const binding={fileName:'test.glb',byteLength:100,sha256:'a'.repeat(64),digestAlgorithm:'SHA-256' as const};
const wall={positions:[0,0,0,0,2,0,0,0,2]};
const manifest=()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:frame,modelBinding:binding,routes:[{id:'route-a',startM:[-1,0.5,0.5],endM:[1,0.5,0.5],radiusM:0.1,obstacleMeshPaths:['wall']} ]});

test('validates route manifest and exact model revision binding',()=>{
 const value=manifest();
 verifySweptCorridorModelBinding(value,{fileName:'test.glb',byteLength:100,sha256:'a'.repeat(64)});
 assert.throws(()=>verifySweptCorridorModelBinding(value,{fileName:'other.glb',byteLength:100,sha256:'a'.repeat(64)}),/different model/);
});

test('rejects duplicate route IDs, empty obstacle coverage and invalid dimensions',()=>{
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:frame,modelBinding:binding,routes:[{id:'x',startM:[0,0,0],endM:[1,0,0],radiusM:1,obstacleMeshPaths:[]}] }),/obstacle mesh paths/);
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:frame,modelBinding:binding,routes:[{id:'x',startM:[0,0,0],endM:[1,0,0],radiusM:1,obstacleMeshPaths:['w']},{id:'x',startM:[0,0,0],endM:[1,0,0],radiusM:1,obstacleMeshPaths:['w']}] }),/Duplicate corridor route/);
});

test('route evaluation distinguishes collision, complete clearance and missing geometry',()=>{
 const value=manifest();
 assert.equal(evaluateSweptCorridors(value,new Map([['wall',wall]]))[0].status,'blocked');
 const clear=validateSweptCorridorManifest({...value,routes:[{...value.routes[0],startM:[-1,3,3],endM:[1,3,3]}]});
 assert.equal(evaluateSweptCorridors(clear,new Map([['wall',wall]]))[0].status,'clear-for-human-review');
 assert.equal(evaluateSweptCorridors(value,new Map())[0].status,'incomplete');
});

test('preflights aggregate route/triangle workload before evaluating any corridor',()=>{
 const value=validateSweptCorridorManifest({
  schemaVersion:1,coordinateFrame:frame,modelBinding:binding,
  routes:[
   {id:'long-route-a',startM:[0,0,0],endM:[1000,0,0],radiusM:0.01,sampleSpacingM:0.1,obstacleMeshPaths:['dense-wall']},
   {id:'long-route-b',startM:[0,0,0],endM:[1000,0,0],radiusM:0.01,sampleSpacingM:0.1,obstacleMeshPaths:['dense-wall']},
  ],
 });
 const positions = new Float64Array(499 * 9);
 assert.throws(
  ()=>evaluateSweptCorridors(value,new Map([['dense-wall',{positions}]])),
  /aggregate 5,000,000/,
 );
});

test('requires explicit, metre-based, orthonormal coordinate-frame provenance',()=>{
 const value=manifest();
 assert.equal(value.coordinateFrame.id,'cad-world-v1');
 const route={id:'r',startM:[0,0,0],endM:[1,0,0],radiusM:1,obstacleMeshPaths:['wall']};
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,modelBinding:binding,routes:[route]}),/explicit metre coordinate frame/);
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:{...frame,units:'mm'},modelBinding:binding,routes:[route]}),/explicit metre coordinate frame/);
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:{...frame,xAxis:[2,0,0]},modelBinding:binding,routes:[route]}),/unit length/);
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:{...frame,zAxis:[0,1,0]},modelBinding:binding,routes:[route]}),/orthogonal/);
 assert.throws(()=>validateSweptCorridorManifest({schemaVersion:1,coordinateFrame:{...frame,handedness:'left'},modelBinding:binding,routes:[route]}),/handedness/);
});

test('transforms route endpoints through translated and rotated coordinate frames before collision evaluation',()=>{
 const translatedRotated=validateSweptCorridorManifest({
  schemaVersion:1,
  coordinateFrame:{id:'rotated-frame',originM:[10,0,0],xAxis:[0,0,-1],yAxis:[0,1,0],zAxis:[1,0,0],handedness:'right',units:'m'},
  modelBinding:binding,
  routes:[{id:'transformed-route',startM:[-0.5,0.5,-1],endM:[-0.5,0.5,1],radiusM:0.1,obstacleMeshPaths:['wall']}],
 });
 assert.deepEqual(sweptCorridorPointToWorldM(translatedRotated.coordinateFrame,[-0.5,0.5,-1]),[9,0.5,0.5]);
 const wallAtFrameOrigin={positions:[10,0,0,10,2,0,10,0,2]};
 assert.equal(evaluateSweptCorridors(translatedRotated,new Map([['wall',wallAtFrameOrigin]]))[0].status,'blocked');
});
