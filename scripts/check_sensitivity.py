"""Independent math verification for bound sensitivity on retained synthetic fixtures.
Monotonicity: enlarging one upper bound adds feasible assignments, never removes them.
A feasible witness at m plus an infeasible cut at m-1 proves m is the least integer increase.
"""
import json,sys,copy
from pathlib import Path
from check_certificate import ROOT,read,sha,req,external_edges,pair
def witness(vertices,edges,p):
    req(p['kind']=='feasible-assignment' and len(p['values'])==len(edges),'witness count/type')
    net={v:0 for v in vertices}
    for (id,a,b,lo,hi),w in zip(edges,p['values']):
        req((w['id'],w['from'],w['to'],w['boundsKg'])==(id,a,b,pair(lo,hi)),'witness edges')
        val=int(w['kg']);req(str(val)==w['kg'] and lo<=val<=hi,'witness bound')
        net[a]-=val;net[b]+=val
    req(all(n==0 for n in net.values()),'conservation')
def cut(vertices,edges,p):
    req(p['kind']=='infeasible-cut','cut type')
    S=set(p['reachableVertices']);req(len(S)==len(p['reachableVertices']) and S<=set(vertices),'cut vertices')
    surplus={v:0 for v in vertices};capacity=0
    for _,a,b,l,u in edges:
        surplus[a]-=l;surplus[b]+=l
        if a in S and b not in S:capacity+=u-l
    required=sum(max(n,0) for n in surplus.values())
    capacity+=sum(surplus[v] for v in vertices if surplus[v]>0 and v not in S)
    capacity+=sum(-surplus[v] for v in vertices if surplus[v]<0 and v in S)
    req(capacity<required,'not an infeasible cut')
    req(p['requiredKg']==str(required) and p['cutCapacityKg']==str(capacity) and p['deliveredKg']==str(capacity) and p['deficitKg']==str(required-capacity),'bad cut counts')
def check(report):
    fixture=read('fixtures/network-examples.json');req(report['schema']=='voyagebalance-sensitivity-v1' and report['fixtureSha256']==sha(fixture),'fixture hash')
    cases=json.loads(fixture);counts={}
    expected=[(2,'DB','100'),(2,'DB','13'),(2,'AB','1000'),(0,'AB','100')]
    req([(j['caseIndex'],j['transferId'],j['maxExtraKg']) for j in report['results']]==expected,'retained diagnostic matrix incomplete')
    for job in report['results']:
        i=job['caseIndex'];req(type(i) is int and 0<=i<len(cases),'case index')
        x=cases[i]['input'];r=job['result'];vertices,edges,_,_,conflicts=external_edges(x);req(not conflicts,'conflicts must HOLD')
        selected='TRANSFER:'+job['transferId']
        matching=[e for e in edges if e[0]==selected];req(len(matching)==1,'transfer missing')
        lo,hi=matching[0][3:5];cap=int(job['maxExtraKg'])
        req(r['transferId']==job['transferId'] and r['originalLowerKg']==str(lo) and r['originalUpperKg']==str(hi) and r['maxExtraKg']==str(cap),'header mismatch')
        req(0<=cap<=999999999,'invalid cap')
        def widened(m):return [(ident,a,b,l,u+m if ident==selected else u) for ident,a,b,l,u in edges]
        decision=r['decision'];counts[decision]=counts.get(decision,0)+1
        if decision=='MINIMUM_HYPOTHETICAL_WIDENING':
            m=int(r['minimumExtraKg']);req(0<m<=cap and r['newUpperKg']==str(hi+m),'invalid minimum')
            witness(vertices,widened(m),r['feasibleAtMinimum']);cut(vertices,widened(m-1),r['infeasibleImmediatelyBelow'])
        elif decision=='NO_FEASIBLE_WIDENING_WITHIN_LIMIT':
            req(r['testedUpperKg']==str(hi+cap),'cap mismatch')
            cut(vertices,widened(cap),r['infeasibleAtLimit'])
        elif decision=='ALREADY_CONSISTENT':
            req(r['minimumExtraKg']=='0' and r['newUpperKg']==str(hi),'invalid zero')
            witness(vertices,widened(0),r['feasibleAtMinimum'])
        else:raise ValueError('unsupported result')
    return counts
if __name__=='__main__':
    report=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else ROOT/'proof'/'sensitivity-report.json').read_text())
    print(json.dumps(check(report),sort_keys=True))
