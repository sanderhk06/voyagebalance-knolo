import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assessUpperBound} from './sensitivity.mjs';
const path=new URL('../fixtures/network-examples.json',import.meta.url),bytes=readFileSync(path),cases=JSON.parse(bytes);
const jobs=[{caseIndex:2,transferId:'DB',maxExtraKg:'100'},{caseIndex:2,transferId:'DB',maxExtraKg:'13'},{caseIndex:2,transferId:'AB',maxExtraKg:'1000'},{caseIndex:0,transferId:'AB',maxExtraKg:'100'}];
const results=jobs.map(j=>({...j,result:assessUpperBound(cases[j.caseIndex].input,j.transferId,j.maxExtraKg)}));
console.log(JSON.stringify({schema:'voyagebalance-sensitivity-v1',fixtureSha256:createHash('sha256').update(bytes).digest('hex'),results},null,2));
