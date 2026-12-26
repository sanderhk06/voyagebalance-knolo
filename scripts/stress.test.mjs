import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewNetwork,solveCirculation} from './network.mjs';
const cases=JSON.parse(readFileSync(new URL('../fixtures/network-examples.json',import.meta.url)));
test('metamorphic: row/manifest/tank/transfer order does not change disposition',()=>{
 for(const c of cases){const x=structuredClone(c.input);
 x.tanks.reverse();x.tankIds.reverse();x.transfers.reverse();x.transferIds.reverse();
 for(const t of x.tanks){t.rows.reverse();t.movementIds.reverse();}
 assert.equal(reviewNetwork(x).decision,reviewNetwork(c.input).decision,c.name);}
});
test('metamorphic: adding equal nonnegative inventory mass preserves outcome, interval',()=>{
 for(const c of cases.slice(0,10)){const x=structuredClone(c.input);for(const t of x.tanks)for(const r of t.rows)if(r.kind==='opening'||r.kind==='closing')r.amount+=317;
 assert.deepEqual(reviewNetwork(x),reviewNetwork(c.input),c.name);}
});
test('metamorphic: all quantities and bounds scaled by 1000 preserve feasible/discrepancy decision',()=>{
 for(const c of cases.slice(0,10)){const x=structuredClone(c.input);for(const t of x.tanks)for(const r of t.rows){r.amount*=1000;r.bound*=1000;}
 for(const tr of x.transfers)for(const r of [tr.send,tr.receive]){r.amount*=1000;r.bound*=1000;}
 assert.equal(reviewNetwork(x).decision,c.expected,c.name);}
});
test('100 tanks and 1000 internal transfers: shared circulation has independently constructed valid solution',()=>{
 const vessel='STRESS',start='2026-01-01T00:00:00Z',end='2026-01-02T00:00:00Z',time='2026-01-01T12:00:00Z';
 const n=100,ids=Array.from({length:n},(_,i)=>'T'+i),net=Array(n).fill(0),transfers=[];
 for(let i=0;i<n;i++)for(let j=1;j<=10;j++){let to=(i+j)%n,amount=(i*17+j*13)%100+1,id='M'+i+'-'+j;net[i]+=amount;net[to]-=amount;const row=(tank,suffix)=>({id:id+'-'+suffix,tank,time,transferId:id,amount,bound:0,unit:'kg',status:'accepted'});transfers.push({id,from:ids[i],to:ids[to],time,send:row(ids[i],'S'),receive:row(ids[to],'R')});}
 const tanks=ids.map((tank,i)=>({tank,vessel,start,end,complete:true,movementIds:[],rows:[{id:tank+'-O',tank,vessel,time:start,kind:'opening',unit:'kg',amount:10000,bound:0,status:'accepted'},{id:tank+'-Z',tank,vessel,time:end,kind:'closing',unit:'kg',amount:10000-net[i],bound:0,status:'accepted'}]}));
 const input={vessel,start,end,complete:true,tankIds:ids,tanks,transferIds:transfers.map(t=>t.id),transfers};
 let r=reviewNetwork(input);assert.equal(r.decision,'NETWORK_CONSISTENT_WITH_BOUNDS');assert.equal(r.proof.values.length,1100);
 // One fixed-mass transfer cannot be independently adjusted to hide a 1kg inventory discrepancy.
 input.tanks[1].rows[1].amount++;
 r=reviewNetwork(input);assert.equal(r.decision,'NETWORK_DISCREPANCY');assert.equal(r.proof.deficitKg,'1');
});
test('1000 bounded edges in chain: exactly one feasible shared flow',()=>{
 // Large graph tests long paths and iterative BFS rather than recursion.
 const vs=Array.from({length:1001},(_,i)=>'V'+i);const edges=Array.from({length:1000},(_,i)=>({id:'e'+i,from:vs[i],to:vs[i+1],lo:0n,hi:200n}));
 edges.push({id:'return',from:vs[1000],to:vs[0],lo:100n,hi:100n});
 let r=solveCirculation(vs,edges);assert.equal(r.feasible,true);assert.ok(r.values.every(x=>x.value===100n));
 edges[500].hi=99n;r=solveCirculation(vs,edges);assert.equal(r.feasible,false);assert.equal(r.required-r.delivered,1n);
});
test('oversized graph rejects instead of silently truncating',()=>{
 let x=structuredClone(cases[0].input);x.tanks=Array(101).fill(x.tanks[0]);assert.equal(reviewNetwork(x).decision,'HOLD');
});
