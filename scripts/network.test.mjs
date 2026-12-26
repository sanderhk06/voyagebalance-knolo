import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {reviewNetwork,solveCirculation} from './network.mjs';
import {reconcile} from './ledger-core.mjs';
const cases=JSON.parse(readFileSync(new URL('../fixtures/network-examples.json',import.meta.url)));
const baseCases=JSON.parse(readFileSync(new URL('../fixtures/ledger-examples.json',import.meta.url)));
for(const c of cases)test(c.name,()=>{const r=reviewNetwork(c.input);assert.equal(r.decision,c.expected);if(c.expected==='HOLD'){assert.ok(r.reasons.length);assert.equal(r.proof,undefined)}});
for(const c of baseCases)test('ledger '+c.name,()=>assert.equal(reconcile(c.input).decision,c.expected));
test('both local tests pass yet network fails',()=>{let r=reviewNetwork(cases[1].input);assert.ok(r.isolated.every(x=>x.locallyConsistent));assert.equal(r.proof.deficitKg,'20');});
test('bottleneck with balanced aggregate is still impossible',()=>{let r=reviewNetwork(cases[2].input);assert.ok(r.isolated.every(x=>x.locallyConsistent));assert.equal(r.proof.deficitKg,'14');assert.equal(r.tanks.reduce((s,t)=>s+BigInt(t.externalResidualKg[0]),0n),0n);});
test('valid case has exact common assignment',()=>{let r=reviewNetwork(cases[0].input);assert.equal(r.proof.values.find(x=>x.id==='TRANSFER:AB').kg,'100');});
test('large integer conversion and signed lower bound',()=>{let t=10n**20n;let r=solveCirculation(['O','A','B'],[{id:'1',from:'O',to:'A',lo:t,hi:t},{id:'2',from:'O',to:'B',lo:-t,hi:-t},{id:'3',from:'A',to:'B',lo:t-5n,hi:t+5n}]);assert.equal(r.feasible,true);assert.equal(r.values[2].value,t);});
test('invalid input fails closed',()=>assert.equal(reviewNetwork(null).decision,'HOLD'));
// Independent brute-force exhaustive oracle for thousands of small integer problems.
// No flow/circulation code is shared with the solver.
function exhaustive(vertices,edges){
 const flow=Array(vertices.length).fill(0n),i=new Map(vertices.map((v,k)=>[v,k]));
 function visit(j){if(j===edges.length)return flow.every(q=>q===0n);const e=edges[j],a=i.get(e.from),b=i.get(e.to);for(let x=e.lo;x<=e.hi;x++){flow[a]-=x;flow[b]+=x;if(visit(j+1))return true;flow[a]+=x;flow[b]-=x;}return false;}
 return visit(0);
}
test('6000 fixed-seed small networks against brute-force oracle',()=>{
 let state=0x5eeda123;const rand=n=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n;};
 let positives=0,negatives=0;
 for(let k=0;k<6000;k++){
  const vertices=['O','A','B','C']; const edges=[];
  const count=3+rand(4);for(let j=0;j<count;j++){let u=rand(4),v=rand(3);if(v>=u)v++;let lo=BigInt(rand(6)-3),hi=lo+BigInt(rand(4));edges.push({id:String(j),from:vertices[u],to:vertices[v],lo,hi});}
  const expected=exhaustive(vertices,edges),r=solveCirculation(vertices,edges);
  assert.equal(r.feasible,expected,'oracle trial '+k);
  if(r.feasible){positives++; independentWitness(vertices,edges,r.values);}
  else{negatives++; independentCut(vertices,edges,r);}
 }
 assert.ok(positives>100&&negatives>100);
 console.log('Oracle cases: feasible='+positives+', infeasible='+negatives);
});
function independentWitness(vertices,edges,values){
 assert.equal(edges.length,values.length);
 const sums=Object.fromEntries(vertices.map(x=>[x,0n]));
 for(let i=0;i<edges.length;i++){
  const e=edges[i],v=values[i];
  assert.equal(v.id,e.id);assert.equal(v.from,e.from);assert.equal(v.to,e.to);
  assert.ok(v.value>=e.lo&&v.value<=e.hi);sums[e.from]-=v.value;sums[e.to]+=v.value;
 }
 assert.ok(Object.values(sums).every(x=>x===0n),'witness must conserve at every vertex');
}
function independentCut(vertices,edges,r){
 const side=new Set(r.reachable);
 assert.ok(r.reachable.every(v=>vertices.includes(v)));
 const net=Object.fromEntries(vertices.map(v=>[v,0n]));
 let cap=0n,required=0n;
 for(const e of edges){net[e.from]-=e.lo;net[e.to]+=e.lo;if(side.has(e.from)&&!side.has(e.to))cap+=e.hi-e.lo;}
 for(const v of vertices){if(net[v]>0n){required+=net[v];if(!side.has(v))cap+=net[v];}else if(net[v]<0n&&side.has(v)){cap-=net[v];}}
 assert.equal(required,r.required);assert.equal(cap,r.cutCapacity);assert.equal(cap,r.delivered);assert.ok(cap<required,'certificate must demonstrate a deficient cut');
}
test('exhaustive 21,952 interval triples on one-transfer network',()=>{
 const vs=['O','A','B'];const intervals=[];
 for(let a=-3;a<=3;a++)for(let b=a;b<=3;b++)intervals.push([BigInt(a),BigInt(b)]);
 let count=0,yes=0,no=0;
 for(const a of intervals)for(const b of intervals)for(const c of intervals){
  const es=[{id:'e1',from:'O',to:'A',lo:a[0],hi:a[1]},{id:'e2',from:'O',to:'B',lo:b[0],hi:b[1]},{id:'t',from:'A',to:'B',lo:c[0],hi:c[1]}];
  const r=solveCirculation(vs,es);
  assert.equal(r.feasible,exhaustive(vs,es));
  if(r.feasible){yes++;independentWitness(vs,es,r.values)}else{no++;independentCut(vs,es,r)}
  count++;
 }
 assert.equal(count,21952);console.log('Exhaustive cases: feasible='+yes+', infeasible='+no);
});
