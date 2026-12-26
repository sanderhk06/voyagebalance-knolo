import {readFileSync,statSync} from 'node:fs';
import {resolve,dirname,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const lines=readFileSync(join(root,'SHA256SUMS'),'utf8').trimEnd().split(/\r?\n/);const seen=new Set();
for(const line of lines){
 const m=/^([0-9a-f]{64})  (.+)$/.exec(line);assert.ok(m,'invalid manifest line');
 const [,expected,rel]=m;assert.ok(!seen.has(rel),'duplicate manifest entry');seen.add(rel);assert.ok(!rel.startsWith('/')&&!rel.includes('\\')&&!rel.split('/').includes('..'),'invalid relative path');
 const p=resolve(root,...rel.split('/'));assert.ok(relative(root,p)===rel.replaceAll('/',sep),'path escape');assert.ok(statSync(p).isFile());assert.equal(createHash('sha256').update(readFileSync(p)).digest('hex'),expected,rel);
}
console.log('Verified '+seen.size+' artifact hashes.');
