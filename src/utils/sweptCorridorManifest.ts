import { checkSweptSphereAgainstMesh, type Vec3M } from './sweptSphereMesh';

export interface SweptCorridorRoute {
  id: string;
  startM: Vec3M;
  endM: Vec3M;
  radiusM: number;
  sampleSpacingM?: number;
  obstacleMeshPaths: string[];
}
export interface SweptCorridorCoordinateFrame {
  id: string;
  originM: Vec3M;
  xAxis: Vec3M;
  yAxis: Vec3M;
  zAxis: Vec3M;
  handedness: 'right' | 'left';
  units: 'm';
}
export interface SweptCorridorManifest {
  schemaVersion: 1;
  coordinateFrame: SweptCorridorCoordinateFrame;
  modelBinding: { fileName: string; byteLength: number; sha256: string; digestAlgorithm: 'SHA-256' };
  routes: SweptCorridorRoute[];
}
export interface SweptCorridorMeshEvidence { positions: ArrayLike<number>; indices?: ArrayLike<number> }
export interface SweptCorridorRouteResult {
  routeId: string;
  status: 'blocked' | 'clear-for-human-review' | 'incomplete';
  obstacleResults: Array<{ meshPath: string; status: 'intersects' | 'no-intersection' | 'missing'; sampledCentres?: number; conservativeRadiusM?: number; minimumEvaluatedDistanceM?: number }>;
  limitations: string[];
}
const isRecord=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
const validId=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=240;
const finiteVec=(v:unknown):v is Vec3M=>Array.isArray(v)&&v.length===3&&v.every((n)=>typeof n==='number'&&Number.isFinite(n));
const dot=(a:Vec3M,b:Vec3M)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec3M,b:Vec3M):Vec3M=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
/** Validate an explicit orthonormal metre frame; this does not transform imported geometry. */
function validateCoordinateFrame(value:unknown):SweptCorridorCoordinateFrame {
  if(!isRecord(value)||!validId(value.id)||!finiteVec(value.originM)||!finiteVec(value.xAxis)||!finiteVec(value.yAxis)||!finiteVec(value.zAxis)||!['right','left'].includes(String(value.handedness))||value.units!=='m') {
    throw new Error('Swept corridor manifest requires an explicit metre coordinate frame, finite origin, three axes and handedness.');
  }
  const x=value.xAxis as Vec3M, y=value.yAxis as Vec3M, z=value.zAxis as Vec3M;
  const tolerance=1e-6;
  if([x,y,z].some(axis=>Math.abs(Math.sqrt(dot(axis,axis))-1)>tolerance)
    ||Math.abs(dot(x,y))>tolerance||Math.abs(dot(x,z))>tolerance||Math.abs(dot(y,z))>tolerance) {
    throw new Error('Swept corridor coordinate-frame axes must be unit length and mutually orthogonal.');
  }
  const orientation=dot(cross(x,y),z);
  const expected=value.handedness==='right'?1:-1;
  if(Math.abs(orientation-expected)>tolerance) throw new Error('Swept corridor coordinate-frame axes do not match the declared handedness.');
  return {id:value.id,originM:[...value.originM] as Vec3M,xAxis:[...x] as Vec3M,yAxis:[...y] as Vec3M,zAxis:[...z] as Vec3M,handedness:value.handedness as 'right'|'left',units:'m'};
}
/** Validate a route plan whose coordinates are explicitly expressed in its declared metre frame. */
export function validateSweptCorridorManifest(value:unknown):SweptCorridorManifest {
  if(!isRecord(value)||value.schemaVersion!==1||!isRecord(value.modelBinding)) throw new Error('Swept corridor manifest requires schemaVersion 1 and an exact model binding.');
  const coordinateFrame=validateCoordinateFrame(value.coordinateFrame);
  const b=value.modelBinding;
  if(!validId(b.fileName)||!Number.isSafeInteger(b.byteLength)||(b.byteLength as number)<=0||b.digestAlgorithm!=='SHA-256'||typeof b.sha256!=='string'||! /^[a-f0-9]{64}$/.test(b.sha256)) throw new Error('Swept corridor model binding is invalid.');
  if(!Array.isArray(value.routes)||value.routes.length<1||value.routes.length>500) throw new Error('Swept corridor manifest must contain 1–500 routes.');
  const ids=new Set<string>();
  const routes=value.routes.map((item,index):SweptCorridorRoute=>{
    if(!isRecord(item)||!validId(item.id)||!finiteVec(item.startM)||!finiteVec(item.endM)||typeof item.radiusM!=='number'||!Number.isFinite(item.radiusM)||item.radiusM<=0) throw new Error(`Corridor route ${index+1} has invalid endpoints or body radius.`);
    if(ids.has(item.id)) throw new Error(`Duplicate corridor route ID: ${item.id}`);
    ids.add(item.id);
    if(!Array.isArray(item.obstacleMeshPaths)||item.obstacleMeshPaths.length<1||item.obstacleMeshPaths.length>5000||!item.obstacleMeshPaths.every(validId)||new Set(item.obstacleMeshPaths).size!==item.obstacleMeshPaths.length) throw new Error(`Corridor route ${item.id} requires unique exact obstacle mesh paths.`);
    if(item.sampleSpacingM!==undefined&&(typeof item.sampleSpacingM!=='number'||!Number.isFinite(item.sampleSpacingM)||item.sampleSpacingM<=0)) throw new Error(`Corridor route ${item.id} has invalid sample spacing.`);
    return {id:item.id,startM:[...item.startM] as Vec3M,endM:[...item.endM] as Vec3M,radiusM:item.radiusM,...(item.sampleSpacingM===undefined?{}:{sampleSpacingM:item.sampleSpacingM}),obstacleMeshPaths:[...item.obstacleMeshPaths]};
  });
  return {schemaVersion:1,coordinateFrame,modelBinding:{fileName:b.fileName,byteLength:b.byteLength as number,sha256:b.sha256,digestAlgorithm:'SHA-256'},routes};
}
export function verifySweptCorridorModelBinding(manifest:SweptCorridorManifest,model:{fileName:string;byteLength:number;sha256:string}):void {
  const b=manifest.modelBinding;
  if(b.fileName!==model.fileName||b.byteLength!==model.byteLength||b.sha256!==model.sha256) throw new Error('Swept corridor manifest belongs to a different model file or revision.');
}
/** Evaluate each straight spherical route against every explicitly inventoried static obstacle mesh. */
export function evaluateSweptCorridors(manifest:SweptCorridorManifest,geometryByPath:ReadonlyMap<string,SweptCorridorMeshEvidence>):SweptCorridorRouteResult[] {
  return manifest.routes.map(route=>{
    const obstacleResults:SweptCorridorRouteResult['obstacleResults']=[];
    for(const meshPath of route.obstacleMeshPaths) {
      const geometry=geometryByPath.get(meshPath);
      if(!geometry) { obstacleResults.push({meshPath,status:'missing'}); continue; }
      const result=checkSweptSphereAgainstMesh({startM:route.startM,endM:route.endM,radiusM:route.radiusM,sampleSpacingM:route.sampleSpacingM,positions:geometry.positions,indices:geometry.indices});
      obstacleResults.push({meshPath,status:result.intersects?'intersects':'no-intersection',sampledCentres:result.sampledCentres,conservativeRadiusM:result.conservativeRadiusM,minimumEvaluatedDistanceM:result.minimumEvaluatedDistanceM});
    }
    const status=obstacleResults.some(item=>item.status==='intersects')?'blocked':obstacleResults.some(item=>item.status==='missing')?'incomplete':'clear-for-human-review';
    return {routeId:route.id,status,obstacleResults,limitations:['Straight-line translation and spherical body only; no turns, articulated geometry, posture or swept orientation.','Static mesh geometry only; no moving obstacles, uncertainty, deformation or tolerance stack.','A no-intersection result depends on complete, correctly transformed, exact-revision obstacle inventory and verified metre units.','The declared frame is validated mathematically but imported mesh transforms are not applied or independently verified by this evaluator.','Not a navigation authorization, accessibility assessment, safety case or certification.']};
  });
}
