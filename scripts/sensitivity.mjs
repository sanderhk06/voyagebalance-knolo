import {reviewNetwork,solveCirculation} from './network.mjs';
/**
 * Isolated, synthetic counterfactual. This never edits observed quantities,
 * the retained result, an input file, or claimed receipt evidence. It asks:
 * if one mathematical upper interval bound alone were wider, how much
 * additional room is needed for simultaneous conservation?
 */
export function assessUpperBound(input,transferId,maxExtraKg='1000') {
  const base=reviewNetwork(input);
  const scope='Counterfactual bound sensitivity for synthetic examples, not corrected evidence, an operating instruction, or a recommendation to change records.';
  if(typeof maxExtraKg!=='string'||! /^(0|[1-9][0-9]{0,8})$/.test(maxExtraKg))return {decision:'INVALID_SEARCH_LIMIT',scope};
  if(base.decision==='HOLD'||base.decision==='TRANSFER_MEASUREMENTS_CONFLICT')return {decision:'NOT_APPLICABLE',baseDecision:base.decision,scope};
  const selected=base.transfers.find(t=>t.id===transferId);
  if(!selected)return {decision:'UNKNOWN_TRANSFER',baseDecision:base.decision,scope};
  const cap=BigInt(maxExtraKg),oldHi=BigInt(selected.commonKg[1]),oldLo=BigInt(selected.commonKg[0]),id='TRANSFER:'+transferId;
  const vertices=['OUTSIDE',...base.tanks.map(t=>t.tank)];
  const edges=[...base.tanks.map(t=>({id:'EXTERNAL:'+t.tank,from:'OUTSIDE',to:t.tank,lo:BigInt(t.externalResidualKg[0]),hi:BigInt(t.externalResidualKg[1])})),...base.transfers.map(t=>({id:'TRANSFER:'+t.id,from:t.from,to:t.to,lo:BigInt(t.commonKg[0]),hi:BigInt(t.commonKg[1])}))];
  const solve=extra=>solveCirculation(vertices,edges.map(e=>e.id===id?{...e,hi:e.hi+extra}:e));
  const encode = (r) => r.feasible?{kind:'feasible-assignment',values:r.values.map(x=>({id:x.id,from:x.from,to:x.to,kg:String(x.value),boundsKg:[String(x.lo),String(x.hi)]}))}:{kind:'infeasible-cut',requiredKg:String(r.required),deliveredKg:String(r.delivered),deficitKg:String(r.required-r.delivered),cutCapacityKg:String(r.cutCapacity),reachableVertices:r.reachable};
  const header={transferId,originalUpperKg:String(oldHi),originalLowerKg:String(oldLo),maxExtraKg,baseDecision:base.decision,scope};
  if(base.decision==='NETWORK_CONSISTENT_WITH_BOUNDS')return {...header,decision:'ALREADY_CONSISTENT',minimumExtraKg:'0',newUpperKg:String(oldHi),feasibleAtMinimum:base.proof};
  // Widening a single upper bound (keeping every other bound fixed) is monotone.
  const ceiling=solve(cap);
  if(!ceiling.feasible)return {...header,decision:'NO_FEASIBLE_WIDENING_WITHIN_LIMIT',testedUpperKg:String(oldHi+cap),infeasibleAtLimit:encode(ceiling)};
  let low=0n,high=cap;
  while(high-low>1n){const mid=(low+high)/2n;if(solve(mid).feasible)high=mid;else low=mid;}
  const at=solve(high),before=solve(high-1n);
  if(!at.feasible||before.feasible)throw Error('sensitivity boundary check failed');
  return {...header,decision:'MINIMUM_HYPOTHETICAL_WIDENING',minimumExtraKg:String(high),newUpperKg:String(oldHi+high),feasibleAtMinimum:encode(at),infeasibleImmediatelyBelow:encode(before)};
}
