import {readFileSync} from 'node:fs';
import {reviewNetwork} from './network.mjs';
const x=JSON.parse(readFileSync(process.argv[2]||new URL('../fixtures/network-examples.json',import.meta.url),'utf8'));
console.log(JSON.stringify(Array.isArray(x)?x.map(({name,input})=>({name,...reviewNetwork(input)})):reviewNetwork(x),null,2));
