import { reconcile } from './ledger-core.mjs';

export const networkRules = ['VB-IDENTITY-01','VB-UNITS-02','VB-BALANCE-03','VB-EVIDENCE-04','VB-TRANSFER-05','VB-NETWORK-06'];
const validID=x=>typeof x==='string'&&/^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(x);
const validUTC=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().replace('.000Z','Z')===x;
const validManifest=(m)=>Array.isArray(m)&&m.every(validID)&&new Set(m).size===m.length;
const same=(m,s)=>m.length===s.size&&m.every(x=>s.has(x));
const range=(o)=> {
  if(!o || !['kg','t'].includes(o.unit)||!Number.isSafeInteger(o.amount)||!Number.isSafeInteger(o.bound)||o.amount<0||o.bound<0||o.bound>o.amount)return null;
  const f=o.unit==='t'?1000n:1n,a=BigInt(o.amount)*f,b=BigInt(o.bound)*f;return [a-b,a+b];
};
const max=(a,b)=>a>b?a:b,min=(a,b)=>a<b?a:b;
const stringifyBounds=([l,u])=>[String(l),String(u)];
const hold=(reasons)=>({decision:'HOLD',reasons:[...new Set(reasons)],ruleIds:networkRules});
/**
 * Exact bounded circulation. For each original edge set f=lo+x, 0<=x<=hi-lo.
 * Add source->vertices with surplus incoming lower-bound flow, and
 * vertices needing incoming flow->sink. A full auxiliary flow is necessary
 * and sufficient for conservation. Signed lower bounds on external edges are
 * legal; only residual capacities must be nonnegative.
 */
export function solveCirculation(vertices, edges) {
  const N=vertices.length, S=N,T=N+1;const graph=Array.from({length:N+2},()=>[]),balance=Array(N).fill(0n);
  function add(u,v,cap) {
    if(cap<0n)throw Error('negative capacity');
    const f={to:v,cap,original:cap,rev:graph[v].length};
    const r={to:u,cap:0n,original:0n,rev:graph[u].length};
    graph[u].push(f);graph[v].push(r);return f;
  }
  const index=new Map(vertices.map((v,i)=>[v,i])); if(index.size!==N)throw Error('duplicate vertex');
  const originals=edges.map(e=>{
    const u=index.get(e.from),v=index.get(e.to);if(u===undefined||v===undefined||u===v||e.hi<e.lo)throw Error('invalid edge');
    balance[u]-=e.lo;balance[v]+=e.lo;return {e,arc:add(u,v,e.hi-e.lo)};
  });
  let required=0n;for(let i=0;i<N;i++){if(balance[i]>0n){add(S,i,balance[i]);required+=balance[i];}else if(balance[i]<0n)add(i,T,-balance[i]);}
  let total=0n;
  // Edmonds-Karp: finite BFS augmentations, exact capacities, no recursion.
  while(true){
    const parents=Array(N+2).fill(null),q=[S];parents[S]=[-1,-1];
    for(let i=0;i<q.length&&parents[T]===null;i++){let u=q[i];for(let j=0;j<graph[u].length;j++){let a=graph[u][j];if(a.cap>0n&&parents[a.to]===null){parents[a.to]=[u,j];q.push(a.to);if(a.to===T)break;}}}
    if(parents[T]===null){
      const reachable=q.filter(v=>v<N).map(v=>vertices[v]);
      // Total capacity of the original auxiliary arcs crossing the reachable cut.
      const set=new Set(q);let cut=0n;for(let u of q)for(let a of graph[u])if(!set.has(a.to))cut+=a.original;
      if(total!==cut)throw Error('max-flow/min-cut mismatch');
      if(total!==required)return {feasible:false,required,delivered:total,cutCapacity:cut,reachable};
      const values=originals.map(({e,arc})=>({id:e.id,from:e.from,to:e.to,value:e.lo+arc.original-arc.cap,lo:e.lo,hi:e.hi}));
      const conserved=new Map(vertices.map(v=>[v,0n]));
      for(const e of values){if(e.value<e.lo||e.value>e.hi)throw Error('invalid witness bounds');conserved.set(e.from,conserved.get(e.from)-e.value);conserved.set(e.to,conserved.get(e.to)+e.value);}
      if([...conserved.values()].some(x=>x!==0n))throw Error('invalid witness conservation');
      return {feasible:true,values};
    }
    let push=null;for(let v=T;v!==S;){const [u,j]=parents[v];const a=graph[u][j];push=push===null?a.cap:min(push,a.cap);v=u;}
    for(let v=T;v!==S;){const[u,j]=parents[v];const a=graph[u][j];a.cap-=push;graph[v][a.rev].cap+=push;v=u;}
    total+=push;
  }
}
export function reviewNetwork(input) {
  if(!input||typeof input!=='object'||Array.isArray(input))return hold(['INVALID_INPUT']);
  const e=[];const {vessel,start,end,complete,tankIds,tanks,transferIds,transfers}=input;
  if(!validID(vessel)||!validUTC(start)||!validUTC(end)||start>=end)e.push('INVALID_PERIOD_OR_VESSEL');
  if(complete!==true||!validManifest(tankIds)||!validManifest(transferIds))e.push('INCOMPLETE_MANIFEST');
  if(!Array.isArray(tanks)||!Array.isArray(transfers))return hold([...e,'INVALID_COLLECTION']);
  // Browser-demo/CLI guard: bounded example size, not an arbitrary production solver.
  if(tanks.length<1||tanks.length>100||transfers.length>1000)return hold([...e,'EXAMPLE_SIZE_LIMIT']);
  const tankSet=new Set(),rowSet=new Set(),transferSet=new Set(),residuals=[],pairs=[],conflicts=[];
  const claim=(key)=>{if(!validID(key)||rowSet.has(key))e.push('DUPLICATE_OR_INVALID_OBSERVATION_ID');rowSet.add(key);};
  for(const t of tanks) {
    if(!t||!validID(t.tank)||t.tank==='OUTSIDE'||tankSet.has(t.tank)){e.push('DUPLICATE_OR_INVALID_TANK');continue;}
    tankSet.add(t.tank);
    // Each tank must independently assert complete external inventory evidence.
    const normalized={...t,vessel,start,end};
    if(t.vessel!==vessel||t.start!==start||t.end!==end)e.push('TANK_PERIOD_OR_VESSEL');
    const r=reconcile(normalized);
    if(r.decision==='HOLD'){e.push(...r.reasons.map(x=>t.tank+':'+x));continue;}
    for(const row of t.rows)claim(row.id);
    residuals.push({tank:t.tank,range:r.possibleResidualKg.map(BigInt)});
  }
  if(validManifest(tankIds)&&!same(tankIds,tankSet))e.push('TANK_MANIFEST_MISMATCH');
  for(const tr of transfers) {
    if(!tr||!validID(tr.id)||transferSet.has(tr.id)){e.push('DUPLICATE_OR_INVALID_TRANSFER_ID');continue;}
    transferSet.add(tr.id);
    if(!tankSet.has(tr.from)||!tankSet.has(tr.to)||tr.from===tr.to||!validUTC(tr.time)||tr.time<start||tr.time>=end)e.push('TRANSFER_ENDPOINT_OR_TIME');
    if(!tr.send||!tr.receive){e.push('MISSING_TRANSFER_OBSERVATION');continue;}
    claim(tr.send.id);claim(tr.receive.id);
    if(tr.send.tank!==tr.from||tr.receive.tank!==tr.to||tr.send.transferId!==tr.id||tr.receive.transferId!==tr.id||tr.send.time!==tr.time||tr.receive.time!==tr.time||tr.send.status!=='accepted'||tr.receive.status!=='accepted')e.push('TRANSFER_OBSERVATION_IDENTITY');
    const a=range(tr.send),b=range(tr.receive);
    if(!a||!b){e.push('UNSUPPORTED_TRANSFER_MASS_OR_BOUND');continue;}
    const lo=max(a[0],b[0]),hi=min(a[1],b[1]);
    if(lo>hi){conflicts.push({transferId:tr.id,sendingKg:stringifyBounds(a),receivingKg:stringifyBounds(b)});continue;}
    pairs.push({id:tr.id,from:tr.from,to:tr.to,lo,hi,sendingKg:stringifyBounds(a),receivingKg:stringifyBounds(b)});
  }
  if(validManifest(transferIds)&&!same(transferIds,transferSet))e.push('TRANSFER_MANIFEST_MISMATCH');
  if(e.length)return hold(e);
  if(conflicts.length)return {decision:'TRANSFER_MEASUREMENTS_CONFLICT',conflicts,ruleIds:networkRules};
  // Isolated comparison: independent edge extrema may locally include zero.
  // This is necessary but not sufficient for network feasibility.
  const isolated=residuals.map(({tank,range})=>{
    let lo=range[0],hi=range[1];for(const p of pairs){if(p.from===tank){lo-=p.hi;hi-=p.lo;}if(p.to===tank){lo+=p.lo;hi+=p.hi;}}
    return {tank,possibleResidualKg:stringifyBounds([lo,hi]),locallyConsistent:lo<=0n&&hi>=0n};
  });
  const edges=[...residuals.map(({tank,range})=>({id:'EXTERNAL:'+tank,from:'OUTSIDE',to:tank,lo:range[0],hi:range[1]})),...pairs.map(p=>({id:'TRANSFER:'+p.id,from:p.from,to:p.to,lo:p.lo,hi:p.hi}))];
  const solution=solveCirculation(['OUTSIDE',...residuals.map(x=>x.tank)],edges);
  return {decision:solution.feasible?'NETWORK_CONSISTENT_WITH_BOUNDS':'NETWORK_DISCREPANCY',
    tanks:residuals.map(({tank,range})=>({tank,externalResidualKg:stringifyBounds(range)})),
    transfers:pairs.map(p=>({id:p.id,from:p.from,to:p.to,sendingKg:p.sendingKg,receivingKg:p.receivingKg,commonKg:stringifyBounds([p.lo,p.hi])})),
    isolated,
    proof:solution.feasible?{kind:'feasible-assignment',values:solution.values.map(x=>({id:x.id,from:x.from,to:x.to,kg:String(x.value),boundsKg:stringifyBounds([x.lo,x.hi])}))}:{kind:'infeasible-cut',requiredKg:String(solution.required),deliveredKg:String(solution.delivered),deficitKg:String(solution.required-solution.delivered),cutCapacityKg:String(solution.cutCapacity),reachableVertices:solution.reachable},
    ruleIds:networkRules};
}
