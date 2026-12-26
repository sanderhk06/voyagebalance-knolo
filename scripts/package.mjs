import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const roots=['README.md','NOTICE','LICENSE','.gitattributes','.github/workflows/verify.yml','package.json','package-lock.json','skills','scripts','fixtures','proof','preview'];
const allowed=['.md','.json','.mjs','.py','.txt','.html','.v5','.png'];
const files=[];
function collect(p){
 const stat=statSync(p);if(stat.isDirectory()){for(const name of readdirSync(p)){if(name==='__pycache__'||name==='node_modules'||name.startsWith('.'))continue;collect(join(p,name));}}
 else if(stat.isFile()){const rp=relative(root,p).split('\\').join('/');if(roots.includes(rp)||allowed.some(ext=>rp.endsWith(ext)))files.push(rp);else throw new Error('Unreviewed file type '+rp);}
}
for(const p of roots)collect(join(root,p));
files.sort();const manifest=files.map(p=>createHash('sha256').update(readFileSync(join(root,p))).digest('hex')+'  '+p).join('\n')+'\n';
writeFileSync(join(root,'SHA256SUMS'),manifest);
console.log('Manifest: '+files.length+' files');
