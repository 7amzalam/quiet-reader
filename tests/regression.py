"""Local integration suite. Install Python Playwright and its Chromium, or set QR_CHROMIUM."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import sys,os,threading,tempfile,functools
from unittest.mock import patch
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import app

def filesystem():
    api=app.Api.__new__(app.Api)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'دروس.md'
        assert api.write_checked(str(path),'',None)
        assert not api.write_checked(str(path),'',None)
        for enc in ['utf-8','utf-8-sig','utf-16']:
            path.write_bytes('Grüße\r\nمرحبا'.encode(enc))
            assert api.write_checked(str(path),'تغيير','Grüße\r\nمرحبا')
            assert path.read_bytes()=='تغيير'.encode(enc)
            assert not api.write_checked(str(path),'mistake','older')
            with patch('os.replace',side_effect=PermissionError(13,'denied')):
                assert not api.write_checked(str(path),'oops','تغيير')
            assert path.read_bytes()=='تغيير'.encode(enc)
        assert len(list(Path(tmp).iterdir()))==1
    print('PASS native Python file creation, BOM/UTF-16, conflicts, failed replace and temp cleanup')

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def suite(b,url):
    t=b.new_page(viewport={'width':1200,'height':780})
    errors=[]
    t.on('pageerror',lambda e: errors.append(str(e)))
    t.set_default_timeout(4000)
    t.add_init_script("window.copied=[]; navigator.clipboard.writeText=async s=>{window.copied.push(s)};")
    e=t.evaluate
    k=t.keyboard
    key=k.press
    click=t.click
    wait=t.wait_for_function
    def load(name,txt):
        e("([f,v])=>__quiet.loadFiles([new File([v],f,{type:'text/plain'})])",[name,txt])
        t.wait_for_timeout(80)
    def body():
        return e('__quiet.state.docs.find(d=>d.id===__quiet.state.activeId)?.body')
    def reboot():
        t.reload()
        wait('window.__quiet && qFilter.placeholder')
        t.wait_for_timeout(160)
    t.goto(url)
    wait('window.__quiet && qFilter.placeholder')
    load('Lektion 15.md','# Deutsch B1\n\nIch lerne')
    key('Control+e'); key('Control+End')
    k.insert_text(' warten==ينتظر')
    assert not e('qCue.hidden')
    click('#qCue [data-color="#258d77"]')
    key('Enter')
    assert body().endswith('warten') and e("paper.querySelector('.q-word').style.getPropertyValue('--pen')")== '#258d77'
    click('.q-word');assert 'ينتظر' in t.inner_text('dialog');key('Escape')
    key('Control+z');assert body().endswith('==ينتظر')
    key('Control+Shift+z');assert body().endswith('warten')
    e('__quiet.saveActive()');reboot()
    assert body().endswith('warten') and t.locator('.q-word').count()==1
    click('#qVersions');click('dialog summary');click('dialog .primary')
    assert body().endswith('lerne')
    key('Control+z');assert body().endswith('warten')
    print('PASS meaning, colour, click, undo/redo, save, reload, history restore and undo')
    load('Notes.txt','Heute')
    click('#paper');key('Control+End');k.insert_text(' lernen==يتعلّم');key('Enter')
    assert body()=='Heute lernen',body()
    click('.q-word');assert 'يتعلّم' in t.inner_text('dialog');key('Escape')
    key('Control+e');key('Control+End');key('Enter');k.insert_text('neue Zeile')
    e('__quiet.saveActive()');assert body()=='Heute lernen\nneue Zeile'
    print('PASS plain text and inline meaning')
    raw='# Tag\r\n\r\n\r\n- [ ] Eins\r\n- [x] Zwei\r\n\r\n\r\n__Hilfe__\r\n'
    load('Aufgaben.md',raw); key('Control+e');key('Control+e')
    assert body()==raw
    click('.md-check:first-of-type'); assert body()==raw.replace('[ ]','[x]')
    wait('!__quiet.state.dirty[__quiet.state.activeId]')
    key('Control+z');assert body()==raw
    key('Control+y');assert body()==raw.replace('[ ]','[x]')
    key('Control+e');key('Control+End');k.insert_text('- [ ] Drei');key('Enter')
    assert body().endswith('\r\n- [ ] ')
    key('Tab');key('Control+z');assert body().endswith('- [ ] ')
    print('PASS source fidelity, CRLF, tasks, autosave, list continuation and Tab')
    md='''# Deutsch B1

[Warten]{#258d77} auf den **Bus** · ==wichtig==

| Deutsch | العربية |
| :--- | ---: |
| erinnern | يتذكر |
| warten | ينتظر |

```python
print("Hallo")
```

$x^2$ und H~2~O
'''
    load('Test.md',md)
    for selector in ['.katex','.hljs-string','bdi[data-quiet-style]','sub','table th','mark:not(.search-hit)']:
        assert t.locator('#paper '+selector).count(),selector
    assert e("getComputedStyle(paper.querySelector('th:nth-child(2)')).direction")=='rtl'
    assert e("getComputedStyle(paper.querySelector('td')).direction")=='ltr'
    t.locator('#paper td').first.click(button='right')
    t.locator('dialog .q-action').first.click()
    assert t.locator('tbody tr').count()==3
    key('Control+z')
    assert body()==md and t.locator('tbody tr').count()==2
    click('.q-code-copy');click('#qCopy')
    assert e('copied.slice(-2)')==['print("Hallo")\n',md]
    t.locator('#paper h1').click();key('End');k.insert_text('!')
    assert body()==md.replace('B1','B1!'),repr(body())
    key('Control+z');assert body()==md
    key('Control+e');key('Control+End');key('Control+b')
    assert '**نص**' in body()
    key('Control+z');assert body()==md
    key('Control+f'); t.fill('#searchInput','Warten')
    wait('editorArea.selectionEnd-editorArea.selectionStart === 6')
    key('Escape')
    print('PASS tables, bidi, colours, KaTeX, highlighting, code/file copy, rich edit, formatting and source search')
    load('Extra.md','Word[^1]\n\n[^1]: footnote\n\nHaus\n: house\n\n<script>bad()</script>')
    assert t.locator('#paper .footnotes').count() and t.locator('#paper dl').count()
    assert not t.locator('#paper script').count()
    click('#footMdBtn');assert t.locator('.md-guide__row').count()>=35;click('#mdCopyAll')
    assert '[الكلمة]' in e('copied.at(-1)')
    click('#footMdBtn')
    print('PASS footnotes, definitions, escaped HTML and Markdown guide')
    click('#qRoot');t.locator('.tree-rename').fill('Deutsch');key('Enter')
    click('[data-name="Deutsch"] .q-more');t.get_by_text('مجلد جديد',exact=True).last.click()
    t.locator('.tree-rename').fill('B1');key('Enter')
    click('[data-name="B1"] .q-more');t.locator('dialog').get_by_text('ملف جديد',exact=True).click()
    t.fill('#nfName','Test 9');click('#nfConfirm')
    wait('__quiet.state.editing');k.insert_text('B1 / Deutsch')
    key('Control+s');wait('!__quiet.state.dirty[__quiet.state.activeId]')
    click('[data-path="Deutsch/B1/Test 9.md"] .q-more');click('.q-duplicate')
    wait('Object.keys(__quiet.FS.files).some(p=>p.includes("نسخة"))')
    assert body()=='B1 / Deutsch'
    click('[data-path="Deutsch/B1/Test 9.md"] .q-more');click('.q-move');click('dialog .primary')
    wait('!!__quiet.FS.files["Test 9.md"]')
    t.locator('.tree-row[data-path="Deutsch/B1"]').focus();key('F2');t.fill('.tree-rename','Wörter');key('Enter')
    wait('Object.keys(__quiet.FS.files).some(p=>p.includes("Wörter/"))')
    click('#qCollapse');key('Control+p');t.fill('#qFilter','نسخة')
    click('.q-match');assert body()=='B1 / Deutsch'
    reboot();assert body()=='B1 / Deutsch'
    assert e('Object.keys(__quiet.FS.files).some(p=>p.includes("Wörter/"))')
    print('PASS folders, nested creation, duplicate, move, F2, recall, Ctrl+P and collapsed branch search')
    load('big.txt','a'*405000+'TAIL')
    assert not e('paper.isContentEditable')
    click('#qCopy');assert e('copied.at(-1).length')==405004
    key('Control+e');key('Control+End');k.insert_text('test');key('Control+z')
    assert body().endswith('TAIL')
    print('PASS protected partial preview, full copy and large file undo')
    e("""async()=>{let doc=await PDFLib.PDFDocument.create();for(let i=1;i<=12;i++){const p=doc.addPage([420,530]);p.drawText('Deutsch B1 page '+i,{x:40,y:450,size:24});} await __quiet.loadFiles([new File([await doc.save()],'test.pdf',{type:'application/pdf'})])}""")
    wait('__quiet.PDF._P.pages.get(1)?.rendered')
    click('#inkToggle');t.wait_for_timeout(300)
    t.mouse.move(335,370);t.mouse.down();t.mouse.move(590,410,steps=9);t.mouse.up()
    selector='.ink-layer polyline'
    def geometry():
        return t.locator(selector).first.evaluate('el=>Array.from(el.points,p=>[+p.x.toFixed(1),+p.y.toFixed(1)])')
    points=geometry()
    assert len(points)>=5
    click('#pdfZoomOut');t.wait_for_timeout(380)
    assert geometry()==points,(geometry(),points)
    key('Control+z');assert not t.locator(selector).count()
    key('Control+Shift+z');assert t.locator(selector).count()==1
    click('#inkDone');click('#pdfTone');t.locator('dialog .q-action').last.click()
    assert e('document.body.dataset.pdfTone')=='night'
    e('__quiet.PDF.gotoPage(10)');t.wait_for_timeout(500)
    drawn=e('[...__quiet.PDF._P.pages].filter(([n,v])=>v.canvas.width>0).map(([n])=>n)')
    assert 10 in drawn and len(drawn)<6,drawn
    e("__quiet.PDF.search('Deutsch')");assert e('__quiet.PDF._P.searchMatches.length')==12
    pid=e('__quiet.state.activeId');reboot()
    e('(id)=>__quiet.openDoc(id)',pid);wait('__quiet.PDF._P.pages.size===12')
    t.wait_for_timeout(380);e('__quiet.PDF.gotoPage(1)');t.wait_for_timeout(450)
    assert geometry()==points,(geometry(),points)
    click('#inkToggle');click('#inkErase')
    t.locator(selector).first.click(force=True)
    assert t.locator(selector).count()==0
    click('#inkDone')
    load('Zurück.md','Zurück');click('#qCopy');assert e('copied.at(-1)')=='Zurück'
    print('PASS 12-page PDF, ink persistence, zoom, undo/redo, tone, search, canvas recycling, return to text')
    key('Control+e');key('Control+End');k.insert_text('!')
    e("""()=>new Promise(resolve=>{let q=indexedDB.open('quiet-reader');q.onsuccess=()=>{let tx=q.result.transaction('files','readwrite'),st=tx.objectStore('files');let r=st.get(__quiet.state.activeId);r.onsuccess=()=>st.put({...r.result,body:'EXTERNAL'});tx.oncomplete=resolve;}})""")
    e('__quiet.saveActive()')
    assert e('qSaved.classList.contains("has-error")') and body()=='Zurück!'
    assert e('Object.keys(localStorage).some(k=>k.includes("autosnap:"))')
    reboot()
    assert e('__quiet.state.docs.some(d=>d.body==="EXTERNAL") && __quiet.state.docs.some(d=>d.body==="Zurück!")')
    e('__quiet.setLang("en")')
    assert t.locator('#qFilter').get_attribute('placeholder')=='Find a file…'
    click('[data-theme-set="night"]')
    assert e('document.body.dataset.theme')=='night'
    t.set_viewport_size({'width':440,'height':650})
    assert e('document.getElementById("qCopy").getBoundingClientRect().left')>=0
    assert not errors,errors
    print('PASS external conflict and separate recovered copy')
    t.close()

if __name__=='__main__':
    filesystem()
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'ui')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('QR_CHROMIUM'))
            suite(b,'http://127.0.0.1:'+str(server.server_port))
            b.close()
    finally:server.shutdown()

