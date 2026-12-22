"""Run the desktop Javascript bridge against app.Api with a temporary filesystem.
Uses a disposable Chromium profile to stand in for the webview shell.
"""
from regression import *

def native(browser,url,root):
    api=app.Api.__new__(app.Api)
    api.state_path=str(root/'state.json')
    api.recents_path=str(root/'recent.json')
    data=root/'Deutsch'
    data.mkdir()
    original=data/'Lektion.md'
    original.write_text('Hallo\n\n__Deutsch__\n',encoding='utf-8')
    api.save_state('{"saveDir":'+__import__('json').dumps(str(data))+'}')
    api.launch_files=[str(original)]
    t=browser.new_page(viewport={'width':1100,'height':760})
    t.set_default_timeout(4500)
    errors=[]
    t.on('pageerror',lambda error:errors.append(str(error)))
    for method in ['get_state','save_state','note_open','get_recents','list_dir','read_paths','create_dir','rename_path','delete_path',
                   'take_launch_files','take_external_files','get_last_error','write_checked','write_file']:
        t.expose_function('qr_'+method,getattr(api,method))
    t.add_init_script("""window.addEventListener('load',()=>{
        const api={};
        for(const name of Object.keys(window).filter(k=>k.startsWith('qr_'))) api[name.slice(3)]=window[name];
        api.get_data=async()=>null;
        api.set_title=async()=>true;
        window.pywebview={api};
        setTimeout(()=>window.dispatchEvent(new Event('pywebviewready')),150);
    })""")
    t.goto(url)
    wait=t.wait_for_function
    e=t.evaluate
    k=t.keyboard
    wait('document.getElementById("docTitleText").textContent==="Lektion.md"')
    t.wait_for_timeout(230)
    assert e('__quiet.bridge.kind')=='pywebview'
    k.press('Control+e');k.press('Control+End');k.insert_text('Wort')
    e('__quiet.saveActive()')
    assert original.read_text(encoding='utf8')=='Hallo\n\n__Deutsch__\nWort'
    original.write_text('edit from another app',encoding='utf8')
    k.insert_text('!');e('__quiet.saveActive()')
    assert original.read_text(encoding='utf8')=='edit from another app'
    assert e('__quiet.state.dirty[__quiet.state.activeId]')
    e("()=>{window.pywebview.api.save_dialog=async()=>__quiet.state.saveDir+'/Neu.md'}")
    e('__quiet.saveActiveAs()')
    assert (data/'Neu.md').read_text(encoding='utf8').endswith('Wort!')
    t.click('#qRoot');t.fill('.tree-rename','Kurs');k.press('Enter')
    t.click('[data-name="Kurs"] .q-more');t.locator('dialog').get_by_text('ملف جديد',exact=True).click()
    t.fill('#nfName','Test');t.click('#nfConfirm')
    wait('document.getElementById("docTitleText").textContent==="Test.md"')
    k.insert_text('Das ist ein Test.')
    t.click('[data-name="Neu.md"]')
    wait('document.getElementById("docTitleText").textContent==="Neu.md"')
    t.wait_for_timeout(300)
    assert (data/'Kurs'/'Test.md').read_text(encoding='utf8')=='Das ist ein Test.'
    assert not errors,errors
    print('PASS desktop bridge simulation: load, checked save, external conflict, Save As, folder, new file and switch')
    t.close()

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'ui')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.getenv('QR_CHROMIUM'))
            native(b,'http://127.0.0.1:'+str(server.server_port),Path(tmp))
            b.close()
    finally:server.shutdown()

