"""Optional real-browser integration tests. Requires Python Playwright and Chromium."""
from pathlib import Path
import json,os,shutil,tempfile
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
cases=json.loads((ROOT/'fixtures/network-examples.json').read_text())
expected=json.loads((ROOT/'proof/audit-report.json').read_text())['results']
def check(p,i):
    p.locator('#preset').select_option(str(i))
    got=json.loads(p.locator('#result-json').text_content())
    assert got==expected[i]['result'],cases[i]['name']
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1366,'height':1350})
    errors=[];external=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:external.append(r.url) if r.url.startswith(('http://','https://')) else None)
    p.goto((ROOT/'preview/index.html').as_uri())
    assert 'cannot jointly balance' in p.locator('#decision').inner_text()
    assert p.locator('#score').inner_text()=='14 kg short'
    for i in range(len(cases)):check(p,i)
    check(p,2)
    for n,decision in [(19,'NETWORK_DISCREPANCY'),(20,'NETWORK_CONSISTENT_WITH_BOUNDS'),(21,'NETWORK_DISCREPANCY')]:
        p.locator('#capacity').evaluate('(e,n)=>{e.value=n;e.dispatchEvent(new Event("input",{bubbles:true}))}',n)
        assert json.loads(p.locator('#result-json').text_content())['decision']==decision
    p.locator('#reset').click();assert p.locator('#score').inner_text()=='14 kg short'
    p.locator('#sensitivity-panel > summary').click()
    p.locator('#sensitivity-run').click()
    d=json.loads(p.locator('#sensitivity-json').text_content())
    assert d['minimumExtraKg']=='14' and d['newUpperKg']=='20'
    p.locator('#sensitivity-panel').screenshot(path=str(ROOT/'proof'/'preview-sensitivity.png'))
    p.locator('#sensitivity-cap').fill('13')
    p.locator('#sensitivity-run').click()
    assert json.loads(p.locator('#sensitivity-json').text_content())['decision']=='NO_FEASIBLE_WIDENING_WITHIN_LIMIT'
    assert json.loads(p.locator('#result-json').text_content())==expected[2]['result']
    p.locator('#sensitivity-panel > summary').click()
    p.locator('#edit-panel > summary').click()
    p.locator('#source').fill('{')
    p.locator('#calculate').click();assert 'could not be calculated' in p.locator('#decision').inner_text()
    p.locator('#source').fill(json.dumps(cases[0]['input']))
    p.locator('#calculate').click();assert json.loads(p.locator('#result-json').text_content())['decision']==cases[0]['expected']
    p.locator('#source').fill(json.dumps(cases[-1]['input']))
    p.locator('#calculate').click();assert json.loads(p.locator('#result-json').text_content())['decision']=='HOLD'
    check(p,2)
    if not p.locator('#edit-panel').evaluate('(e)=>e.open'):p.locator('#edit-panel > summary').click()
    with p.expect_download() as downloaded:
        p.locator('#download').click()
    download=downloaded.value
    content=json.loads(Path(download.path()).read_text())
    assert content['result']==expected[2]['result']
    p.locator('#edit-panel > summary').click()
    p.evaluate('window.scrollTo(0,0)')
    p.screenshot(path=str(ROOT/'proof'/'preview-desktop.png'),full_page=False)
    mobile=browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,device_scale_factor=1)
    mobile.on('pageerror',lambda e:errors.append(str(e)))
    mobile.goto((ROOT/'preview/index.html').as_uri())
    assert mobile.locator('#score').inner_text()=='14 kg short'
    assert mobile.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    mobile.screenshot(path=str(ROOT/'proof'/'preview-mobile.png'),full_page=False)
    assert not errors,errors
    assert not external,external
    browser.close()
    print('Browser: 32 fixture results match CLI, slider decisions 19/20/21, sensitivity 14kg and bounded failure, original result unchanged, invalid JSON, edits, reset, result download, mobile layout, no page errors or network requests.')
