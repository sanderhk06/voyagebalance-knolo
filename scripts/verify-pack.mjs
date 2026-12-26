import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync,copyFileSync,rmSync,existsSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {reviewNetwork} from './network.mjs';
import {entry,localEnv} from './knolo-runtime.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const chosenOut=process.argv[2] ? resolve(process.argv[2]) : null;
const customPath=process.argv[3] ? resolve(process.argv[3]) : null;
if(chosenOut && existsSync(chosenOut))throw Error('Review requires a new output directory');
if(customPath && !chosenOut)throw Error('Custom review requires a new output directory');
if(customPath){const stat=statSync(customPath);if(!stat.isFile()||stat.size>1500000)throw Error('Custom input must be a regular JSON file up to 1.5 MB');}
const customBytes=customPath?readFileSync(customPath):null;
if(customBytes&&customBytes.length>1500000)throw Error('Custom example larger than 1.5 MB');
const custom=customBytes?JSON.parse(customBytes.toString('utf8')):null;
const tmp=mkdtempSync(join(tmpdir(),'voyagebalance-mount-'));
const env=localEnv(tmp);
const image=join(tmp,'skills.v5'),policy=join(tmp,'policy.json'),config=join(tmp,'mcp.json');
const proof=join(root,'proof'),out=chosenOut||join(tmp,'results');
const run=(n,...args)=>execFileSync(process.execPath,[entry(root,n),...args],{env,encoding:'utf8',timeout:30000});
const digest=(p)=>createHash('sha256').update(readFileSync(p)).digest('hex');
let server;
try {
  mkdirSync(out);
  copyFileSync(join(proof,'skills.v5'),image);copyFileSync(join(proof,'policy.json'),policy);
  const pin=JSON.parse(readFileSync(join(proof,'export-report.json'),'utf8')).images[0];
  assert.equal(digest(image),pin.sha256);
  run('knolo','verify',image);
  run('knolo','mount','add','sha256:'+pin.sha256,'--path',image,'--policy',policy,'--config',config,'--id','skills','--agent','reviewer','--audit-dir',join(tmp,'audit'));
  server=spawn(process.execPath,[entry(root,'knolo-mcp'),'--config',config],{env,stdio:['pipe','pipe','pipe']});
  let id=0; const pending=new Map();
  createInterface({input:server.stdout}).on('line',line=>{try{let m=JSON.parse(line);if(pending.has(m.id)){let {resolve,reject,timer}=pending.get(m.id);pending.delete(m.id);clearTimeout(timer);m.error?reject(new Error(JSON.stringify(m.error))):resolve(m.result);}}catch(e){console.error(e.message);}});
  server.stderr.on('data',()=>{});
  function rpc(method,params) {return new Promise((resolve,reject)=>{let n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(Error('MCP timeout: '+method));},20000);pending.set(n,{resolve,reject,timer});server.stdin.write(JSON.stringify({jsonrpc:'2.0',id:n,method,params})+'\n');});}
  const initialize=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'voyagebalance',version:'0.1.0'}});
  assert.equal(initialize.serverInfo.name,'knolo');
  server.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const list=await rpc('tools/list',{});for(const n of ['knolo_search','knolo_get','knolo_verify'])assert.ok(list.tools.some(t=>t.name===n));
  const call=async(name,args)=>{let r=await rpc('tools/call',{name,arguments:args});assert.notEqual(r.isError,true,JSON.stringify(r));return r.structuredContent;};
  const cards=[['identity','VB-IDENTITY-01','ledger-identity'],['units','VB-UNITS-02','unit-basis'],['balance','VB-BALANCE-03','interval-balance'],['evidence','VB-EVIDENCE-04','evidence-gate'],['transfer','VB-TRANSFER-05','transfer-pair'],['network','VB-NETWORK-06','network-feasibility']];
  let retrieved=[];
  for(const [name,marker,folder] of cards) {
    const found=await call('knolo_search',{query:marker,imageIds:['skills']});
    if(!found.hits?.length) throw Error('No matches for '+marker);
    let hit=found.hits.find(h=>h.excerpt?.includes(marker))||found.hits[0];
    const loaded=await call('knolo_get',{imageId:hit.imageId,objectId:hit.objectId,stateRoot:hit.stateRoot});
    assert.ok(loaded.content.includes(marker),'incorrect card for '+marker);
    // Compare unique rule sentence, not absolute file paths: retrieval may wrap card contents.
    const expected=readFileSync(join(root,'skills',folder,'SKILL.md'),'utf8').split('\n').filter(l=>l.length>80).at(-1);
    assert.ok(loaded.content.includes(expected),'retrieved rule text differs from independently stored source');
    const receipt=found.receipts.find(x=>x.imageId==='skills')||found.receipts[0];
    assert.match(receipt.receiptId,/^qr_/);
    const bundle=join(out,name+'.receipt.json');
    run('knolo','receipt','export',receipt.receiptId,'--config',config,'--out',bundle,'--redact');
    const verified=JSON.parse(run('knolo','receipt','verify',bundle,'--pack',image));
    assert.equal(verified.ok,true);
    const cited=JSON.parse(run('knolo','receipt','cite',bundle,'--pack',image));
    assert.equal(cited.version,'knolo-verified-answer-v1');
    assert.equal(cited.pack.byteSha256,pin.sha256);
    writeFileSync(join(out,name+'.verify.json'),JSON.stringify(verified,null,2)+'\n');
    writeFileSync(join(out,name+'.cite.json'),JSON.stringify(cited,null,2)+'\n');
    retrieved.push({rule:marker,objectId:hit.objectId,receipt:receipt.receiptId,verified:true,ruleText:expected});
  }
  assert.equal(retrieved.length,6);
  const examples=JSON.parse(readFileSync(join(root,'fixtures','network-examples.json'),'utf8'));
  const replay=examples.map(({name,input,expected})=>{const r=reviewNetwork(input);assert.equal(r.decision,expected);return {name,...r};});
  const altered=join(tmp,'altered.v5');let bytes=readFileSync(image);bytes[bytes.length-1]^=1;writeFileSync(altered,bytes);
  let rejection=false;try{run('knolo','receipt','verify',join(out,'balance.receipt.json'),'--pack',altered);}catch{rejection=true;}assert.ok(rejection,'tampered image accepted');
  const alteredBundle=join(tmp,'altered.receipt.json');
  const corrupt=JSON.parse(readFileSync(join(out,'network.receipt.json'),'utf8'));
  corrupt.pack.byteSha256='0'.repeat(64);
  writeFileSync(alteredBundle,JSON.stringify(corrupt));
  let bundleRejection=false;try{run('knolo','receipt','verify',alteredBundle,'--pack',image);}catch{bundleRejection=true;}assert.ok(bundleRejection,'altered receipt accepted');
  writeFileSync(join(out,'replay.json'),JSON.stringify({pin:{sha256:pin.sha256,stateRoot:pin.stateRoot},retrieved,examples:replay,tamperedImageRejected:true,tamperedReceiptRejected:true},null,2)+'\n');
  if(customBytes){
    const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
    const result=reviewNetwork(custom);
    const rules=cards.map(([name,rule])=>({rule,receipt:name+'.receipt.json',sha256:digest(join(out,name+'.receipt.json'))}));
    const report={schema:'voyagebalance-custom-v2',inputSha256:sha(customBytes),pack:{sha256:pin.sha256,stateRoot:pin.stateRoot},rules,result,scope:'Local review of supplied input. Query receipts contain only fixed public rule identifiers; no input records were queried. Recomputed arithmetic is not proof of actual stock.'};
    writeFileSync(join(out,'custom-report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log('Custom report: '+result.decision+' (six verified rule retrieval receipts, exact input hash)');
  }
  console.log('Verified six live MCP rule queries, six redacted receipts, all '+replay.length+' example decisions, and rejected a modified image.');
}finally{if(server&&server.exitCode===null){const exited=new Promise(resolve=>server.once('exit',resolve));server.kill();let timer;await Promise.race([exited,new Promise(resolve=>{timer=setTimeout(resolve,2000);})]);clearTimeout(timer);}rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
