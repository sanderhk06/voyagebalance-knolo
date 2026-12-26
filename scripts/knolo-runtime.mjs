import {join} from 'node:path';
// Direct Node entry points avoid Unix-only npm .bin wrappers and shell quoting.
const entrypoints={
 'knolo':['cli','knolo.mjs'],
 'knolo-mcp':['mcp','knolo-mcp.mjs'],
 'knolo-box':['box','knolo-box.mjs']
};
export function entry(root,name){
 if(!Object.hasOwn(entrypoints,name))throw Error('unknown Knolo executable');
 const [pkg,file]=entrypoints[name];return join(root,'node_modules','@knolo',pkg,'bin',file);
}
export function localEnv(home){
 // Only platform necessities. Do not copy model/API tokens, credentials or user profiles.
 const env={HOME:home,USERPROFILE:home,TMP:home,TEMP:home,LANG:'C.UTF-8'};
 const allow=new Set(['path','systemroot','windir','comspec','pathext','systemdrive']);
 for(const [k,v] of Object.entries(process.env))if(allow.has(k.toLowerCase()))env[k]=v;
 return env;
}
