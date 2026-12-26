import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewNetwork} from './network.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>readFileSync(join(root,p));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const canonical=o=>Array.isArray(o)?'['+o.map(canonical).join(',')+']':o!==null&&typeof o==='object'?'{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}':JSON.stringify(o);
const fixturePath='fixtures/network-examples.json';
const cases=JSON.parse(read(fixturePath));
const pack=JSON.parse(read('proof/export-report.json')).images[0];
if(sha(read('proof/skills.v5'))!==pack.sha256)throw Error('image pin mismatch');
const cards=[['identity','VB-IDENTITY-01'],['units','VB-UNITS-02'],['balance','VB-BALANCE-03'],['evidence','VB-EVIDENCE-04'],['transfer','VB-TRANSFER-05'],['network','VB-NETWORK-06']];
const receipts=cards.map(([name,rule])=>{
 const path='proof/'+name+'.receipt.json',bytes=read(path),bundle=JSON.parse(bytes);
 if(bundle.pack.byteSha256!==pack.sha256||bundle.pack.stateRoot!==pack.stateRoot)throw Error('receipt pack mismatch: '+name);
 return {rule,path,sha256:sha(bytes)};
});
const rows=cases.map(({name,input,expected})=>{
 const result=reviewNetwork(input);
 if(result.decision!==expected)throw Error('unexpected result: '+name);
 return {name,inputSha256:sha(canonical(input)),decision:result.decision,result,resultSha256:sha(canonical(result))};
});
const report={schema:'voyagebalance-audit-v2',pack:{sha256:pack.sha256,stateRoot:pack.stateRoot},input:{path:fixturePath,sha256:sha(read(fixturePath))},receipts,results:rows,scope:'Synthetic educational evidence. Digests bind file versions, not authors or real-world truth.'};
const rendered=JSON.stringify(report,null,2)+'\n';
if(process.argv[2])writeFileSync(resolve(process.argv[2]),rendered,{flag:'wx'});
else process.stdout.write(rendered);
