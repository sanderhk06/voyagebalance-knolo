"""Independently verify one custom review directory and its exact original JSON bytes.
Uses the official Knolo CLI to replay each receipt and independently checks the math.
"""
import json,sys,subprocess,tempfile,os
from pathlib import Path
from check_certificate import req,sha,read,check_result,ROOT
def check(input_path,out):
    content=Path(input_path).read_bytes()
    req(len(content)<=1500000,'example size limit')
    report=json.loads((out/'custom-report.json').read_text())
    req(report['schema']=='voyagebalance-custom-v2','schema')
    req(report['inputSha256']==sha(content),'input bytes changed')
    req(report['pack']['sha256']==sha(read('proof/skills.v5')),'pack hash')
    exported=json.loads(read('proof/export-report.json'))['images'][0]
    req(report['pack']['stateRoot']==exported['stateRoot'],'state root')
    cli=ROOT/'node_modules'/'@knolo'/'cli'/'bin'/'knolo.mjs'
    names=['identity','units','balance','evidence','transfer','network']
    markers=['VB-IDENTITY-01','VB-UNITS-02','VB-BALANCE-03','VB-EVIDENCE-04','VB-TRANSFER-05','VB-NETWORK-06']
    req(len(report['rules'])==6,'wrong receipt count')
    req(report['result']['ruleIds']==markers,'wrong rules')
    for n,marker,rec in zip(names,markers,report['rules']):
        req(rec['rule']==marker and rec['receipt']==n+'.receipt.json','receipt reference mismatch')
        b=(out/rec['receipt']).read_bytes()
        req(rec['sha256']==sha(b),'receipt digest')
        bundle=json.loads(b);pin=bundle['pack']
        req(pin['byteSha256']==report['pack']['sha256'] and pin['stateRoot']==report['pack']['stateRoot'],'receipt pin')
        req(bundle['receipt']['query']==marker,'unexpected receipt query')
        req(bundle['receipt']['queryResult']['plan']['textQuery']['terms']==[{'text':marker.lower(),'phrase':False}],'receipt plan query mismatch')
        def run(action):
            allowed={'path','systemroot','windir','comspec','pathext','systemdrive'}
            with tempfile.TemporaryDirectory() as home:
                env={k:v for k,v in os.environ.items() if k.lower() in allowed}
                env.update(HOME=home,USERPROFILE=home,TMP=home,TEMP=home,LANG='C.UTF-8')
                proc=subprocess.run(['node',str(cli),'receipt',action,str(out/rec['receipt']),'--pack',str(ROOT/'proof'/'skills.v5')],capture_output=True,text=True,timeout=30,env=env)
            req(proc.returncode==0,'Knolo official receipt replay failed')
            return json.loads(proc.stdout)
        verified=run('verify');cite=run('cite')
        req(verified['ok'] is True and cite['bundleSha256']=='sha256-'+sha(b),'official receipt or citation mismatch')
    return check_result(json.loads(content),report['result'])
if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('Usage: python3 -B scripts/check_custom.py INPUT.json NEW-OUTPUT-DIRECTORY')
    print(check(sys.argv[1],Path(sys.argv[2])))
