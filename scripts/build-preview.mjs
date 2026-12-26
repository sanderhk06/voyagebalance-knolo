import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const escapeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const engine=read('scripts/ledger-core.mjs').replace(/^export /gm,'')+'\n'+read('scripts/network.mjs').replace(/^import .*?;\n/gm,'').replace(/^export /gm,'')+'\n'+read('scripts/sensitivity.mjs').replace(/^import .*?;\n/gm,'').replace(/^export /gm,'');
const fixtures=read('fixtures/network-examples.json').replace(/</g,'\\u003c');
const replay=read('proof/replay.json').replace(/</g,'\\u003c');
const page=read('preview/template.html').replace('/*__ENGINE__*/',()=>escapeScript(engine)).replace('/*__FIXTURES__*/',()=>fixtures).replace('/*__REPLAY__*/',()=>replay);
writeFileSync(new URL('../preview/index.html',import.meta.url),page);
