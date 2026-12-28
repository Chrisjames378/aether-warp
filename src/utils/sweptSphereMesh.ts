export type Vec3M = readonly [number, number, number];

export interface SweptSphereMeshInput {
  startM: Vec3M;
  endM: Vec3M;
  radiusM: number;
  /** Maximum spacing between sampled sphere centres. */
  sampleSpacingM?: number;
  positions: ArrayLike<number>;
  indices?: ArrayLike<number>;
}

export interface SweptSphereMeshResult {
  intersects: boolean;
  sampledCentres: number;
  conservativeRadiusM: number;
  minimumSampledDistanceM: number;
}

/** Squared distance from a point to a triangle using Voronoi-region tests. */
export function pointTriangleDistanceM(point: Vec3M, a: Vec3M, b: Vec3M, c: Vec3M): number {
  const sub = (u: Vec3M, v: Vec3M): Vec3M => [u[0]-v[0],u[1]-v[1],u[2]-v[2]];
  const dot = (u: Vec3M, v: Vec3M) => u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
  const ab=sub(b,a), ac=sub(c,a), ap=sub(point,a);
  const d1=dot(ab,ap), d2=dot(ac,ap);
  let closest: Vec3M;
  if(d1<=0 && d2<=0) closest=a;
  else {
    const bp=sub(point,b), d3=dot(ab,bp), d4=dot(ac,bp);
    if(d3>=0 && d4<=d3) closest=b;
    else {
      const vc=d1*d4-d3*d2;
      if(vc<=0 && d1>=0 && d3<=0) { const v=d1/(d1-d3); closest=[a[0]+v*ab[0],a[1]+v*ab[1],a[2]+v*ab[2]]; }
      else {
        const cp=sub(point,c), d5=dot(ab,cp), d6=dot(ac,cp);
        if(d6>=0 && d5<=d6) closest=c;
        else {
          const vb=d5*d2-d1*d6;
          if(vb<=0 && d2>=0 && d6<=0) { const w=d2/(d2-d6); closest=[a[0]+w*ac[0],a[1]+w*ac[1],a[2]+w*ac[2]]; }
          else {
            const va=d3*d6-d5*d4;
            if(va<=0 && d4-d3>=0 && d5-d6>=0) {
              const w=(d4-d3)/((d4-d3)+(d5-d6));
              closest=[b[0]+w*(c[0]-b[0]),b[1]+w*(c[1]-b[1]),b[2]+w*(c[2]-b[2])];
            } else {
              const denom=1/(va+vb+vc), v=vb*denom, w=vc*denom;
              closest=[a[0]+ab[0]*v+ac[0]*w,a[1]+ab[1]*v+ac[1]*w,a[2]+ab[2]*v+ac[2]*w];
            }
          }
        }
      }
    }
  }
  return Math.hypot(point[0]-closest[0],point[1]-closest[1],point[2]-closest[2]);
}

/**
 * Conservative sampled swept-sphere check against static triangle geometry.
 * Every path point lies within sampleSpacing/2 of a sample centre; inflating
 * the tested radius by that amount prevents a between-sample miss, at the cost
 * of possible false positives. Coordinates and radius are in world-space metres.
 */
export function checkSweptSphereAgainstMesh(input: SweptSphereMeshInput): SweptSphereMeshResult {
  const {startM,endM,radiusM,positions,indices}=input;
  const finiteVec=(v:Vec3M)=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite);
  if(!finiteVec(startM)||!finiteVec(endM)) throw new Error('Sweep endpoints must be finite 3D metre coordinates.');
  if(!Number.isFinite(radiusM)||radiusM<=0) throw new Error('Sweep radius must be finite and positive.');
  if(!positions||positions.length<9||positions.length%3!==0||positions.length/3>2_000_000) throw new Error('Mesh positions are invalid or exceed the vertex limit.');
  const triangleCount=(indices?.length ?? positions.length/3)/3;
  if(!Number.isSafeInteger(triangleCount)||triangleCount<1||triangleCount>1_000_000) throw new Error('Mesh triangle count is invalid or exceeds the limit.');
  if(indices && indices.length%3!==0) throw new Error('Mesh index count must form complete triangles.');
  const spacing=input.sampleSpacingM ?? radiusM;
  if(!Number.isFinite(spacing)||spacing<=0) throw new Error('Sample spacing must be finite and positive.');
  const length=Math.hypot(endM[0]-startM[0],endM[1]-startM[1],endM[2]-startM[2]);
  const segments=Math.max(1,Math.ceil(length/spacing));
  if(segments>100_000) throw new Error('Sweep exceeds the 100,000 segment workload limit.');
  const sampleCount=segments+1, conservativeRadiusM=radiusM+length/(2*segments);
  let minimum=Number.POSITIVE_INFINITY;
  for(let sample=0;sample<=segments;sample++){
    const t=sample/segments;
    const point:Vec3M=[startM[0]+(endM[0]-startM[0])*t,startM[1]+(endM[1]-startM[1])*t,startM[2]+(endM[2]-startM[2])*t];
    for(let tri=0;tri<triangleCount;tri++){
      const get=(corner:number):Vec3M=>{
        const index=indices?indices[tri*3+corner]:tri*3+corner;
        if(!Number.isSafeInteger(index)||index<0||index>=positions.length/3) throw new Error('Mesh contains an invalid triangle index.');
        const v:Vec3M=[positions[index*3],positions[index*3+1],positions[index*3+2]];
        if(!v.every(Number.isFinite)) throw new Error('Mesh coordinates must be finite.');
        return v;
      };
      const distance=pointTriangleDistanceM(point,get(0),get(1),get(2));
      minimum=Math.min(minimum,distance);
      if(distance<=conservativeRadiusM) return {intersects:true,sampledCentres:sampleCount,conservativeRadiusM,minimumSampledDistanceM:minimum};
    }
  }
  return {intersects:false,sampledCentres:sampleCount,conservativeRadiusM,minimumSampledDistanceM:minimum};
}
