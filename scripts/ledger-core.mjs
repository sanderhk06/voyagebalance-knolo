const RULES = ['VB-IDENTITY-01','VB-UNITS-02','VB-BALANCE-03','VB-EVIDENCE-04'];
const bad = (reasons) => ({decision:'HOLD',reasons:[...new Set(reasons)],ruleIds:RULES});
const utc = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().replace('.000Z','Z')===x;
const id = x => typeof x === 'string' && /^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(x);
function mass(row) {
  if (!['kg','t'].includes(row.unit) || !Number.isSafeInteger(row.amount) || !Number.isSafeInteger(row.bound) || row.amount<0 || row.bound<0 || row.bound>row.amount) return null;
  let factor=row.unit==='t'?1000n:1n;
  return {value:BigInt(row.amount)*factor,bound:BigInt(row.bound)*factor};
}
export function reconcile(input) {
  if(!input || typeof input!=='object' || Array.isArray(input)) return bad(['INVALID_INPUT']);
  const e=[];
  let {vessel,tank,start,end,complete,movementIds,rows}=input;
  if(!id(vessel)||!id(tank)||!utc(start)||!utc(end)||start>=end) e.push('INVALID_PERIOD_OR_IDENTITY');
  if(complete!==true||!Array.isArray(movementIds)||!movementIds.every(id)||new Set(movementIds).size!==movementIds.length) e.push('INCOMPLETE_MOVEMENT_MANIFEST');
  if(!Array.isArray(rows)||!rows.every(r=>r && typeof r==='object' && !Array.isArray(r))) return bad([...e,'INVALID_ROWS']);
  const seen=new Set(), moves=new Set(); let openings=0, closings=0, residual=0n, uncertainty=0n;
  for(const r of rows) {
    if(!id(r.id)||seen.has(r.id)) e.push('DUPLICATE_OR_INVALID_ROW_ID');
    seen.add(r.id);
    if(r.vessel!==vessel||r.tank!==tank||r.status!=='accepted') e.push('ROW_IDENTITY_OR_STATUS');
    if(!utc(r.time)) e.push('INVALID_TIMESTAMP');
    if(r.kind==='opening'){openings++;if(r.time!==start)e.push('OPENING_BOUNDARY');}
    else if(r.kind==='closing'){closings++;if(r.time!==end)e.push('CLOSING_BOUNDARY');}
    else if(r.kind==='received'||r.kind==='consumed'){moves.add(r.id);if(!(r.time>=start&&r.time<end))e.push('MOVEMENT_OUTSIDE_PERIOD');}
    else {e.push('UNKNOWN_KIND');continue;}
    const m=mass(r);if(!m){e.push('UNSUPPORTED_MASS_OR_BOUND');continue;}
    uncertainty+=m.bound; residual+=(r.kind==='opening'||r.kind==='received'?1n:-1n)*m.value;
  }
  if(openings!==1||closings!==1)e.push('INVENTORY_BOUNDARY_COUNT');
  if(Array.isArray(movementIds)&&(movementIds.length!==moves.size||movementIds.some(x=>!moves.has(x))))e.push('MOVEMENT_MANIFEST_MISMATCH');
  if(e.length)return bad(e);
  let lo=residual-uncertainty,hi=residual+uncertainty;
  return {decision:lo<=0n&&hi>=0n?'CONSISTENT_WITH_BOUNDS':'DISCREPANCY',residualKg:String(residual),uncertaintyKg:String(uncertainty),possibleResidualKg:[String(lo),String(hi)],ruleIds:RULES};
}
