import { checkSweptSphereAgainstMesh, type Vec3M } from './sweptSphereMesh';

export interface SweptCorridorRoute {
  id: string;
  startM: Vec3M;
  endM: Vec3M;
  radiusM: number;
  sampleSpacingM?: number;
  obstacleMeshPaths: string[];
}
export interface SweptCorridorManifest {
  schemaVersion: 1;
  coordinateFrame: { id: string; originDescription: string; xAxisDirection: string; yAxisDirection: string; zAxisDirection: string; handedness: 'right' | 'left'; units: 'm' };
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
/** Validate a route plan whose coordinates are explicitly world-space metres. */
export function validateSweptCorridorManifest(value:unknown):SweptCorridorManifest {
  if(!isRecord(value)||value.schemaVersion!==1||!isRecord(value.modelBinding)) throw new Error('Swept corridor manifest requires schemaVersion 1 and an exact model binding.');
  const frame=value.coordinateFrame;
  if(!isRecord(frame)||!validId(frame.id)||!validId(frame.originDescription)||!validId(frame.xAxisDirection)||!validId(frame.yAxisDirection)||!validId(frame.zAxisDirection)||!['right','left'].includes(String(frame.handedness))||frame.units!=='m') throw new Error('Swept corridor manifest requires an explicit metre coordinate frame, origin, axes and handedness.');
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
    return {id:item.id,startM:item.startM,endM:item.endM,radiusM:item.radiusM,...(item.sampleSpacingM===undefined?{}:{sampleSpacingM:item.sampleSpacingM}),obstacleMeshPaths:[...item.obstacleMeshPaths]};
  });
  return {schemaVersion:1,coordinateFrame:{id:frame.id,originDescription:frame.originDescription,xAxisDirection:frame.xAxisDirection,yAxisDirection:frame.yAxisDirection,zAxisDirection:frame.zAxisDirection,handedness:frame.handedness as 'right'|'left',units:'m'},modelBinding:{fileName:b.fileName,byteLength:b.byteLength as number,sha256:b.sha256,digestAlgorithm:'SHA-256'},routes};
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
    return {routeId:route.id,status,obstacleResults,limitations:['Straight-line translation and spherical body only; no turns, articulated geometry, posture or swept orientation.','Static mesh geometry only; no moving obstacles, uncertainty, deformation or tolerance stack.','A no-intersection result depends on complete, correctly transformed, exact-revision obstacle inventory and verified metre units.','Not a navigation authorization, accessibility assessment, safety case or certification.']};
  });
}
