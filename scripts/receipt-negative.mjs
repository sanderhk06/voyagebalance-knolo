import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';import {fileURLToPath} from 'node:url';import {tmpdir} from 'node:os';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {entry,localEnv} from './knolo-runtime.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),image=join(root,'proof','skills.v5');
const temp=mkdtempSync(join(tmpdir(),'voyage-proof-tamper-'));
const run=(...a)=>execFileSync(process.execPath,[entry(root,'knolo'),...a],{encoding:'utf8',timeout:30000,env:localEnv(temp)});
const names=['identity','units','balance','evidence','transfer','network'];
try{
 const original=names.map(n=>{const p=join(root,'proof',n+'.receipt.json');let v=JSON.parse(run('receipt','verify',p,'--pack',image));let cite=JSON.parse(run('receipt','cite',p,'--pack',image));assert.equal(v.ok,true);assert.equal(cite.bundleSha256,'sha256-'+createHash('sha256').update(readFileSync(p)).digest('hex'));return n;});
 const base=JSON.parse(readFileSync(join(root,'proof/network.receipt.json'),'utf8'));
 const changes=[
  ['query-term',x=>{x.receipt.queryResult.plan.textQuery.terms[0].text='vb-units-02'}],
  ['result-root',x=>{x.receipt.queryResult.resultRoot='sha256-'+'0'.repeat(64)}],
  ['hit-object-id',x=>{x.receipt.queryResult.hits[0].objectId='sha256-'+'0'.repeat(64)}],
  ['pack-pin',x=>{x.pack.byteSha256='0'.repeat(64)}],
  ['principal',x=>{x.principal='unauthorized-reviewer'}]
 ];
 const negatives=[];for(const [name,mutate] of changes){let copy=structuredClone(base);mutate(copy);let p=join(temp,name+'.json');writeFileSync(p,JSON.stringify(copy));let rejected=false;try{run('receipt','verify',p,'--pack',image);}catch(e){if(typeof e.status!=='number'||e.status===0)throw e;rejected=true;}assert.ok(rejected,name+' was accepted');negatives.push({mutation:name,rejected});}
 console.log(JSON.stringify({retainedReceiptsVerified:original,negativeCases:negatives},null,2));
}finally{rmSync(temp,{recursive:true,force:true});}
