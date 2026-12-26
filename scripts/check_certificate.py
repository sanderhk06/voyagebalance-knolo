"""Independent, standard-library verification of retained synthetic certificates.
Does not import or call the JavaScript solver and performs no optimization.
Network-discrepancy proof = a deficient auxiliary circulation cut.
Network-consistency proof = one exact assignment with conservation at all vertices.
"""
from pathlib import Path
import hashlib, json, sys, re, datetime
ROOT=Path(__file__).resolve().parents[1]
def sha(b): return hashlib.sha256(b).hexdigest()
def canonical(x): return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
def read(path): return (ROOT/path).read_bytes()
def req(test,message):
    if not test: raise ValueError(message)
def pair(a,b): return [str(a),str(b)]
def timestamp(s):
    try:
        return bool(re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',s)) and datetime.datetime.fromisoformat(s.replace('Z','+00:00')) is not None
    except (ValueError,TypeError,AttributeError): return False
def ident(s): return isinstance(s,str) and re.fullmatch(r'[A-Z0-9][A-Z0-9_-]{0,63}',s) is not None
def units(r):
    req(r['unit'] in {'kg','t'},'unsupported unit')
    a,b=r['amount'],r['bound']
    req(type(a) is int and type(b) is int and 0<=b<=a<=9007199254740991,'invalid integer/bound')
    f=1000 if r['unit']=='t' else 1
    return (a*f,b*f)
def interval(r):
    a,b=units(r); return (a-b,a+b)
def external_edges(x):
    req(x['complete'] is True,'incomplete case')
    req(ident(x['vessel']) and timestamp(x['start']) and timestamp(x['end']) and x['start']<x['end'],'bad header')
    req(len(x['tanks'])==len(x['tankIds'])==len(set(x['tankIds'])) and {t['tank'] for t in x['tanks']}==set(x['tankIds']),'tank manifest')
    req(1<=len(x['tanks'])<=100 and len(x['transfers'])<=1000,'example size limit')
    vertices=['OUTSIDE']+x['tankIds']
    obs=set(); edges=[]; tank_view=[]
    def record_id(r):
        req(ident(r['id']) and r['id'] not in obs,'duplicate ID')
        obs.add(r['id'])
    for t in x['tanks']:
        tank=t['tank'];req(ident(tank) and tank!='OUTSIDE' and t['complete'] is True,'bad tank')
        req(all(t[k]==x[k] for k in ('vessel','start','end')),'bad tank period')
        movement_ids=[];open_count=close_count=0;total=bound=0
        for r in t['rows']:
            record_id(r);req(r['tank']==tank and r['vessel']==x['vessel'] and r['status']=='accepted' and timestamp(r['time']),'bad external row')
            a,b=units(r);kind=r['kind']
            if kind=='opening': open_count+=1;req(r['time']==x['start'],'bad opening time')
            elif kind=='closing': close_count+=1;req(r['time']==x['end'],'bad closing time')
            elif kind in ('received','consumed'):
                req(x['start']<=r['time']<x['end'],'movement time');movement_ids.append(r['id'])
            else: raise ValueError('unknown external kind')
            total+=a if kind in ('opening','received') else -a;bound+=b
        req(open_count==1 and close_count==1,'boundary counts')
        req(sorted(movement_ids)==sorted(t['movementIds']) and len(set(t['movementIds']))==len(t['movementIds']),'external manifest')
        lo,hi=total-bound,total+bound
        edges.append(('EXTERNAL:'+tank,'OUTSIDE',tank,lo,hi))
        tank_view.append({'tank':tank,'externalResidualKg':pair(lo,hi)})
    req(len(x['transfers'])==len(x['transferIds'])==len(set(x['transferIds'])) and {t['id'] for t in x['transfers']}==set(x['transferIds']),'transfer manifest')
    transfer_view=[];conflicts=[]
    for tr in x['transfers']:
        req(ident(tr['id']) and tr['from'] in x['tankIds'] and tr['to'] in x['tankIds'] and tr['from']!=tr['to'] and timestamp(tr['time']) and x['start']<=tr['time']<x['end'],'bad transfer header')
        for role,endpoint in (('send','from'),('receive','to')):
            r=tr[role];record_id(r);req(r['tank']==tr[endpoint] and r['transferId']==tr['id'] and r['time']==tr['time'] and r['status']=='accepted','bad transfer observation')
        a,b=interval(tr['send']),interval(tr['receive'])
        lo=max(a[0],b[0]);hi=min(a[1],b[1])
        if lo>hi:
            conflicts.append({'transferId':tr['id'],'sendingKg':pair(*a),'receivingKg':pair(*b)});continue
        edges.append(('TRANSFER:'+tr['id'],tr['from'],tr['to'],lo,hi))
        transfer_view.append({'id':tr['id'],'from':tr['from'],'to':tr['to'],'sendingKg':pair(*a),'receivingKg':pair(*b),'commonKg':pair(lo,hi)})
    return vertices,edges,tank_view,transfer_view,conflicts
def check_result(x,r):
    if r['decision']=='HOLD':
        req('proof' not in r and bool(r['reasons']),'HOLD must have no arithmetic certificate')
        # All supplied HOLD examples have invalid evidence, confirm independently.
        try:
            external_edges(x)
        except (ValueError,KeyError,TypeError,AttributeError): return 'hold-confirmed'
        raise ValueError('HOLD was not explained by independently checked evidence')
    vs,edges,tv,trv,conflicts=external_edges(x)
    if r['decision']=='TRANSFER_MEASUREMENTS_CONFLICT':
        req(bool(conflicts) and r['conflicts']==conflicts and 'proof' not in r,'meter conflict invalid')
        return 'meter-conflict-confirmed'
    req(not conflicts and r['tanks']==tv and r['transfers']==trv,'edge evidence mismatch')
    independent_isolated=[]
    for tank in tv:
        label=tank['tank'];lo,hi=map(int,tank['externalResidualKg'])
        for transfer in trv:
            a,b=map(int,transfer['commonKg'])
            if transfer['from']==label:lo-=b;hi-=a
            elif transfer['to']==label:lo+=a;hi+=b
        independent_isolated.append({'tank':label,'possibleResidualKg':pair(lo,hi),'locallyConsistent':lo<=0<=hi})
    req(r['isolated']==independent_isolated,'isolated comparison mismatch')
    p=r['proof']
    if r['decision']=='NETWORK_CONSISTENT_WITH_BOUNDS':
        req(p['kind']=='feasible-assignment' and len(p['values'])==len(edges),'bad witness type/count')
        net={v:0 for v in vs}
        for e,w in zip(edges,p['values']):
            ident_,a,b,lo,hi=e
            req((w['id'],w['from'],w['to'],w['boundsKg'])==(ident_,a,b,pair(lo,hi)),'witness edge mismatch')
            amount=int(w['kg']);req(str(amount)==w['kg'] and lo<=amount<=hi,'witness amount outside bounds')
            net[a]-=amount;net[b]+=amount
        req(all(v==0 for v in net.values()),'conservation violated')
        return 'feasible-witness-confirmed'
    req(r['decision']=='NETWORK_DISCREPANCY' and p['kind']=='infeasible-cut','unknown decision')
    side=set(p['reachableVertices']);req(len(side)==len(p['reachableVertices']) and side<=set(vs),'invalid cut vertices')
    surplus={v:0 for v in vs};capacity=0
    for _,a,b,lo,hi in edges:
        surplus[a]-=lo;surplus[b]+=lo
        if a in side and b not in side:capacity+=hi-lo
    required=sum(max(v,0) for v in surplus.values())
    capacity+=sum(surplus[v] for v in vs if surplus[v]>0 and v not in side)
    capacity+=sum(-surplus[v] for v in vs if surplus[v]<0 and v in side)
    req(capacity<required,'cut does not establish infeasibility')
    req(p['requiredKg']==str(required) and p['cutCapacityKg']==str(capacity) and p['deliveredKg']==str(capacity) and p['deficitKg']==str(required-capacity),'cut totals mismatch')
    return 'infeasible-cut-confirmed'
def verify(report):
    req(report['schema']=='voyagebalance-audit-v2','unknown report')
    req(report['pack']['sha256']==sha(read('proof/skills.v5')),'pack hash')
    req(report['input']['path']=='fixtures/network-examples.json' and report['input']['sha256']==sha(read(report['input']['path'])),'fixture hash')
    expected_rules=['VB-IDENTITY-01','VB-UNITS-02','VB-BALANCE-03','VB-EVIDENCE-04','VB-TRANSFER-05','VB-NETWORK-06']
    names=['identity','units','balance','evidence','transfer','network']
    req(len(report['receipts'])==6,'receipt count')
    for rec,rule,name in zip(report['receipts'],expected_rules,names):
        req(rec['rule']==rule and rec['path']=='proof/'+name+'.receipt.json','receipt reference mismatch')
        b=read(rec['path']);req(sha(b)==rec['sha256'],'receipt hash')
        p=json.loads(b)['pack'];req(p['byteSha256']==report['pack']['sha256'] and p['stateRoot']==report['pack']['stateRoot'],'receipt pin')
    source=json.loads(read(report['input']['path']))
    req(len(report['results'])==len(source),'report result count')
    summary={}
    for c,r in zip(source,report['results']):
        req(c['name']==r['name'] and c['expected']==r['decision']==r['result']['decision'],'case decision mismatch')
        req(r['result']['ruleIds']==expected_rules,'rule identifiers mismatch')
        req(sha(canonical(c['input']))==r['inputSha256'] and sha(canonical(r['result']))==r['resultSha256'],'case digest mismatch')
        result=check_result(c['input'],r['result']);summary[result]=summary.get(result,0)+1
    return summary
if __name__=='__main__':
    report=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else ROOT/'proof'/'audit-report.json').read_text())
    print(json.dumps(verify(report),sort_keys=True))
