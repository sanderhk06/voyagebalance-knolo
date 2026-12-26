import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {reviewNetwork,networkRules} from './network.mjs';
import {reconcile} from './ledger-core.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const matrix=JSON.parse(read('fixtures/rule-coverage.json'));
const fixtures={ledger:JSON.parse(read('fixtures/ledger-examples.json')),network:JSON.parse(read('fixtures/network-examples.json'))};
const retained=JSON.parse(read('proof/audit-report.json'));
assert.deepEqual(Object.keys(matrix),networkRules);
for(const [rule,claims] of Object.entries(matrix))test('policy coverage '+rule,()=>{
 const linked=retained.receipts.find(r=>r.rule===rule);
 assert.equal(createHash('sha256').update(read(linked.path)).digest('hex'),linked.sha256);
 assert.equal(JSON.parse(read(linked.path)).receipt.query,rule);
 for(const c of claims){
  const example=fixtures[c.collection].find(x=>x.name===c.case);
  assert.ok(example,c.case);
  const r=(c.collection==='ledger'?reconcile:reviewNetwork)(example.input);
  assert.ok(r.ruleIds.includes(rule),c.case);
  if(c.reason){assert.equal(r.decision,'HOLD',c.case);assert.ok(r.reasons.includes(c.reason),c.case+' actual reasons '+r.reasons);assert.equal(r.proof,undefined);assert.equal(r.residualKg,undefined);}
  if(c.decision)assert.equal(r.decision,c.decision,c.case);
  if(c.residualKg!==undefined)assert.equal(r.residualKg,c.residualKg,c.case);
  if(c.possibleResidualKg)assert.deepEqual(r.possibleResidualKg,c.possibleResidualKg,c.case);
  if(c.noProof)assert.equal(r.proof,undefined,c.case);
  if(c.transferInterval)assert.deepEqual(r.transfers[0].commonKg,c.transferInterval,c.case);
  if(c.allLocalPass)assert.ok(r.isolated.every(t=>t.locallyConsistent),c.case);
  if(c.deficitKg)assert.equal(r.proof.deficitKg,c.deficitKg,c.case);
  if(c.transferWitness)assert.equal(r.proof.values.find(t=>t.id===c.transferWitness.id).kg,c.transferWitness.kg,c.case);
 }
 console.log(rule+': '+claims.length+' explicit requirement checks, linked retained rule receipt');
});
