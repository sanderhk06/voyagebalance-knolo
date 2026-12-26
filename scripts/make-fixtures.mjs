import {writeFileSync} from 'node:fs';
const vessel='DEMO-VESSEL',start='2026-01-01T00:00:00Z',end='2026-01-02T00:00:00Z',time='2026-01-01T12:00:00Z';
function tank(tank,net,uncertainty=0){
  const row=(id,kind,time,amount,bound)=>({id:tank+'-'+id,kind,time,amount,bound,unit:'kg',tank,vessel,status:'accepted'});
  return {tank,vessel,start,end,complete:true,movementIds:[],rows:[row('O','opening',start,1000,uncertainty),row('Z','closing',end,1000-net,0)]};
}
function transfer(id,from,to,sendAmount,sendBound,receiveAmount=sendAmount,receiveBound=sendBound){
  return {id,from,to,time,send:{id:id+'-SEND',transferId:id,tank:from,time,amount:sendAmount,bound:sendBound,unit:'kg',status:'accepted'},receive:{id:id+'-RECV',transferId:id,tank:to,time,amount:receiveAmount,bound:receiveBound,unit:'kg',status:'accepted'}};
}
function base(nets,tr=[]){return {vessel,start,end,complete:true,tankIds:nets.map(n=>n[0]),transferIds:tr.map(t=>t.id),tanks:nets.map(n=>tank(...n)),transfers:tr};}
const clean=base([['A',100],['B',-100]],[transfer('AB','A','B',100,20,110,20)]);
const conflict=base([['A',100],['B',-120]],[transfer('AB','A','B',100,30,120,30)]);
const bottleneck=base([['A',100],['B',-120],['C',120],['D',-100]],[transfer('AB','A','B',110,20),transfer('CD','C','D',110,20),transfer('DB','D','B',3,3)]);
const tests=[
  {name:'common-transfer-feasible',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:clean},
  {name:'each-tank-passes-jointly-incompatible',expected:'NETWORK_DISCREPANCY',input:conflict},
  {name:'zero-total-residual-but-bottleneck',expected:'NETWORK_DISCREPANCY',input:bottleneck},
  {name:'bottleneck-repaired',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:base([['A',100],['B',-120],['C',120],['D',-100]],[transfer('AB','A','B',110,20),transfer('CD','C','D',110,20),transfer('DB','D','B',20,0)])},
  {name:'cycle-feasible',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:base([['A',0],['B',0],['C',0]],[transfer('AB','A','B',10,1),transfer('BC','B','C',10,1),transfer('CA','C','A',10,1)])},
  {name:'no-transfers-each-zero',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:base([['A',0],['B',0]])},
  {name:'negative-external-net',expected:'NETWORK_DISCREPANCY',input:base([['A',-1]])},
  {name:'interval-endpoint-feasible',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:base([['A',90],['B',-90]],[transfer('AB','A','B',100,10,90,0)])},
  {name:'uncertainty-allows-common-value',expected:'NETWORK_CONSISTENT_WITH_BOUNDS',input:base([['A',100,10],['B',-120,10]],[transfer('AB','A','B',110,0)])},
  {name:'paired-meter-conflict',expected:'TRANSFER_MEASUREMENTS_CONFLICT',input:base([['A',100],['B',-120]],[transfer('AB','A','B',100,1,120,1)])},
];
function add(name,mut){const x=structuredClone(clean);mut(x);tests.push({name,expected:'HOLD',input:x});}
add('unknown-tank',x=>x.transfers[0].to='Z');
add('duplicate-transfer',x=>x.transfers.push(structuredClone(x.transfers[0])));
add('missing-transfer',x=>x.transfers=[]);
add('missing-transfer-observation',x=>delete x.transfers[0].receive);
add('external-row-used-as-transfer-observation',x=>x.transfers[0].send.id=x.tanks[0].rows[0].id);
add('sending-and-receiving-same-observation',x=>x.transfers[0].send.id=x.transfers[0].receive.id);
add('wrong-transfer-account',x=>x.transfers[0].send.transferId='OTHER');
add('cross-tank-observation',x=>x.transfers[0].receive.tank='A');
add('unsupported-litres',x=>x.transfers[0].send.unit='L');
add('transfer-at-end-excluded',x=>x.transfers[0].time=end);
add('invalid-date',x=>x.transfers[0].time='2026-02-31T12:00:00Z');
add('negative-bound',x=>x.transfers[0].send.bound=-1);
add('tank-interval-mismatch',x=>x.tanks[0].end='2026-01-03T00:00:00Z');
add('tank-missing-closing',x=>x.tanks[0].rows.pop());
add('tank-completeness-false',x=>x.tanks[0].complete=false);
add('global-completeness-false',x=>x.complete=false);
add('duplicate-manifest-id',x=>x.transferIds.push('AB'));
add('duplicate-tank-id',x=>x.tanks.push(structuredClone(x.tanks[0])));
add('extra-tank',x=>x.tankIds.pop());
add('negative-qty',x=>x.tanks[0].rows[0].amount=-1);
add('pending-status',x=>x.transfers[0].receive.status='pending');
add('self-transfer',x=>x.transfers[0].to='A');
writeFileSync('fixtures/network-examples.json',JSON.stringify(tests,null,2)+'\n');
