
  // A document owns its save queue, recovery record and committed baseline.
  const L = (ar,en) => state.lang === 'en' ? en : ar;
  const normalLF = s => (s || '').replace(/\r\n?/g,'\n');
  const editorText = d => d.crlf ? editorArea.value.replace(/\n/g,'\r\n') : editorArea.value;
  const freshId = prefix => prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const storageError = () => L('تعذّر الحفظ المحلي. احفظ نسخة في ملف.','Local storage failed. Save a copy to disk.');
  function quietGet(k) { try {return localStorage.getItem('quiet-reader:'+k);} catch (_) {return null;} }
  function quietSet(k,v) { try {localStorage.setItem('quiet-reader:'+k,v);return true;} catch (_) {return false;} }
  function docKey(d) {return !FS.virtual && d.path ? 'path:'+d.path : 'id:'+d.id;}
  function prepareDoc(d) {
    if (d.baseline === undefined) d.baseline = d.body || '';
    d.crlf = /\r\n/.test(d.body);
    quietSet('last',d.id);
  }
  function validLeaf(s) {return !!s && !/[\\/\x00-\x1f]/.test(s) && !/^\.+$/.test(s);}
  function uniqueVirtualName(dir,name) {
    FS.load();
    let result = name, n = 2;
    const i = name.lastIndexOf('.');
    while (FS.files[treeJoin(dir,result)] || FS.dirs.includes(treeJoin(dir,result))) {
      result = (i>0?name.slice(0,i):name)+' ('+ n++ +')'+(i>0?name.slice(i):'');
    }
    return result;
  }
  function makeCopy(d,name,dir) {
    const copy = {id:freshId('doc-new-'),kind:'text',title:uniqueVirtualName(dir,name),targetDir:dir,
      path:'',md:isMarkdownName(name),ext:d.ext,body:d.body,baseline:'',addedAt:Date.now()};
    state.docs.push(copy);
    markDirty(copy,true);
    return copy;
  }
  function snapshotNow(d = currentDoc()) {
    if (!d || d.removed || !state.dirty[d.id] || d.kind !== 'text') return;
    if (d === currentDoc()) pullEditorInto(d);
    const ok = d.body.length <= SNAP_MAX_CHARS && quietSet('autosnap:'+docKey(d),JSON.stringify({
      path:d.path || '',id:d.id,title:d.title,body:d.body,ext:d.ext,ts:Date.now(),targetDir:d.targetDir,
      base:hashPath(d.baseline),baseSize:(d.baseline||'').length
    }));
    if (!ok && !d.snapWarning) { d.snapWarning = true; toast(L('نسخة الطوارئ غير متاحة. احفظ الملف الآن.','Recovery unavailable. Save now.')); }
  }
  function clearSnapshotIf(d) {
    try {localStorage.removeItem(SNAP_KEY+':'+docKey(d));} catch (_) {}
  }
  async function restoreSnapshot() {
    let keys;
    try { keys = Object.keys(localStorage).filter(k => k === SNAP_KEY || k.startsWith(SNAP_KEY+':')); } catch (_) {return;}
    for (const key of keys) {
      let s;
      try {s = JSON.parse(localStorage.getItem(key));} catch (_) {continue;}
      if (!s || typeof s.body !== 'string') continue;
      let d = state.docs.find(x => x.kind === 'text' && (s.path && !FS.virtual ? s.path === x.path : s.id === x.id));
      if (d && (state.dirty[d.id] || d.writing)) continue;
      if (d && d.body === s.body) {localStorage.removeItem(key); continue;}
      if (!d || s.base !== hashPath(d.body) || s.baseSize !== d.body.length) {
        // Never overwrite a file which changed outside Quiet while it was closed.
        const title = L('استعادة - ','Recovered - ')+(s.title || 'Note.md');
        d = {id:freshId('recovery-'),kind:'text',path:'',title:FS.virtual?uniqueVirtualName('',title):title,
          md:isMarkdownName(title),body:'',baseline:'',ext:s.ext || '.md'};
        state.docs.push(d);
      }
      d.baseline = d.body;
      d.body = s.body;
      markDirty(d,true);
      snapshotNow(d);
      if (key !== SNAP_KEY+':'+docKey(d) && quietGet('autosnap:'+docKey(d))) localStorage.removeItem(key);
      if (FS.virtual) vfsRegisterDoc(d);
      if (d === currentDoc()) renderDoc();
      else if (!d.path && !FS.virtual) openDoc(d.id);
      if (FS.virtual) await saveTextDoc(d,{auto:true});
      toast(t('toast.restored'));
    }
  }

  // Local snapshots survive a restart and are separate from the undo stack.
  let archiveDb;
  function versions(d,previous) {
    const key = docKey(d);
    if (!archiveDb) archiveDb = new Promise((resolve,reject) => {
      const req = indexedDB.open('quiet-reader-history',1);
      req.onupgradeneeded = () => req.result.createObjectStore('versions');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
    return archiveDb.then(db => new Promise((resolve,reject) => {
      const tx = db.transaction('versions',previous === undefined?'readonly':'readwrite');
      const store = tx.objectStore('versions');
      const get = store.get(key);
      let list = [];
      get.onsuccess = () => {
        list = get.result || [];
        if (previous !== undefined && list[0]?.body !== previous) {
          list.unshift({body:previous,ts:Date.now()});
          list = list.slice(0,12);
          store.put(list,key);
        }
      };
      tx.oncomplete = () => resolve(list);
      tx.onabort = () => reject(tx.error);
    }));
  }
  async function saveTextDoc(d, opts = {}) {
    if (!d || d.kind !== 'text' || d.removed) return false;
    const auto = !!opts.auto;
    if (!FS.virtual && !d.path && !opts.target) {
      snapshotNow(d);
      if (!auto) return saveTextDocAs(d);
      return false;
    }
    const job = async () => {
      if (d.removed || (auto && !state.dirty[d.id])) return true;
      if (auto && d===currentDoc() && !$('qCue').hidden) return false;
      if (d === currentDoc()) pullEditorInto(d);
      const body = d.body, rev = d.rev, prior = d.baseline, ts = Date.now();
      const path = opts.target || d.path;
      const handle = opts.handle || d.fileHandle;
      const conflict = L('تغيّر الملف خارجيًا. احفظ باسم مختلف لحماية النسختين.','File changed outside Quiet. Save As to keep both copies.');
      d.writing = true; d.failure = ''; refreshControls();
      try {
        if (state.dirty[d.id]) snapshotNow(d);
        if (prior && prior !== body && prior.length <= HUGE_FILE) {
          try { await versions(d,prior); }
          catch (_) {if (!d.noVersions) toast(L('سجل النسخ غير متاح','Version history unavailable')); d.noVersions=true;}
        }
        if (!FS.virtual) {
          const clone = opts.target && path !== d.path;
          if (clone && state.docs.some(x=>x!==d && x.path===path)) throw Error(L('المسار مفتوح بالفعل. اختر اسمًا جديدًا.','This path is already open. Choose a new name.'));
          const ok = clone ? await Bridge.writeFile(path,body) : await Bridge.writeChecked(path,body,prior);
          if (!ok) {
            const why = await Bridge.lastError();
            throw Error(why === 'QR_CONFLICT'?conflict:why === 'QR_ENCODING'?L('استخدم حفظ باسم بتنسيق UTF-8','Save As a UTF-8 copy'):why || path);
          }
        } else {
          if (handle) {
            const original = await handle.getFile();
            if ((!opts.handle || (d.fileHandle && await handle.isSameEntry(d.fileHandle))) && await original.text() !== prior) throw Error(conflict);
            const w = await handle.createWritable();
            const bom = new Uint8Array(await original.slice(0,3).arrayBuffer());
            const data = bom[0]===239 && bom[1]===187 && bom[2]===191 ? '\uFEFF'+body : body;
            try {await w.write(data); await w.close();} catch (err) {try {await w.abort();} catch (_) {} throw err;}
          }
          const result = await bsStoreDoc({...d,body,savedAt:ts},prior);
          if (result !== true) throw Error(result === 'conflict'?conflict:storageError());
        }
        d.savedAt = ts; d.baseline = body;
        if (opts.target || opts.handle) {
          clearSnapshotIf(d);
          if (opts.handle) d.fileHandle = handle;
          else { d.path=path; d.title=baseName(path); d.targetDir=treeParent(path); Bridge.noteOpen(path); }
          if (currentDoc()===d) docTitleText.textContent = d.title;
          renderFolderTree();
        }
        if (d.rev === rev && body === d.body && !d.paperPending) {
          markDirty(d,false); clearSnapshotIf(d);
        } else {snapshotNow(d); if (currentDoc() === d) scheduleAutosave();}
        if (FS.virtual && !pathOfDoc(d)) vfsRegisterDoc(d);
        if (!auto) {
          pushRecentName(d); renderRecentsUI();
          toast(FS.virtual && !handle ? L('حُفظ في المتصفح. استخدم «حفظ باسم» لنسخة على القرص.','Saved in browser. Use Save As for a disk copy.'):t('toast.saved'));
        }
        return true;
      } catch (e) {
        d.failure = e.message || storageError();
        markDirty(d,true); snapshotNow(d);
        toast(t('toast.saveFail',{e:d.failure}));
        return false;
      } finally {d.writing=false; refreshControls();}
    };
    d.queue = (d.queue || Promise.resolve()).then(job,job);
    return d.queue;
  }
  async function saveTextDocAs(d) {
    const ext = d.ext || (isMarkdownName(d.title)?'.md':'.txt');
    const suggested = suggestFileName(d,ext);
    if (FS.virtual) {
      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({suggestedName:suggested});
          return saveTextDoc(d,{handle});
        } catch (e) {if (e.name==='AbortError') return;}
      }
      return saveBrowserDownload(d);
    }
    const path = await Bridge.saveDialog(joinDir(d.targetDir || state.saveDir || '',suggested),ext);
    if (path) return saveTextDoc(d,{target:path});
  }
  function saveBrowserDownload(d) {
    if (!d || d.kind!=='text') return;
    pullEditorInto(d);
    downloadBlob(suggestFileName(d,d.ext || (d.md?'.md':'.txt')),new Blob([d.body],{type:'text/plain;charset=utf-8'}));
    toast(t('toast.savedDownload'));
  }
  function autoSaveActive() {
    const d = currentDoc();
    if (!d || d.kind!=='text') return;
    pullEditorInto(d);
    if (state.dirty[d.id]) return saveTextDoc(d,{auto:true});
  }
  function flushEditorNow() {
    const d = currentDoc();
    if (!d || d.kind!=='text') return;
    clearAutoTimers(); pullEditorInto(d);
    if (state.dirty[d.id]) {snapshotNow(d); saveTextDoc(d,{auto:true});}
  }
  async function settlePaths(ids) {
    for (const d of state.docs.filter(d=>ids.includes(d.id) && d.kind==='text')) {
      if (d === currentDoc()) pullEditorInto(d);
      if (d.queue) await d.queue;
      if (state.dirty[d.id] && !await saveTextDoc(d,{auto:true})) return false;
      if (state.dirty[d.id]) return false;
    }
    return true;
  }
  async function moveOpenDocs(oldPath,newPath,ids) {
    const moved = p => p === oldPath || p?.startsWith(oldPath+'/') || p?.startsWith(oldPath+'\\') ? newPath+p.slice(oldPath.length):p;
    for (const p of [...openTreeDirs]) if (moved(p)!==p) {openTreeDirs.delete(p);openTreeDirs.add(moved(p));}
    treeSelectedPath=moved(treeSelectedPath);
    persistTreeState();
    for (const d of state.docs.filter(d=>ids.includes(d.id))) {
      const next = FS.virtual ? pathOfDoc(d) : moved(d.path);
      if (!next) continue;
      d.title=baseName(next); d.targetDir=treeParent(next);
      if(d.kind==='text'){ d.md=isMarkdownName(d.title); d.ext=d.md?'.md':'.txt'; }
      if (!FS.virtual) {d.path=next; Bridge.noteOpen(next);}
      else if (!await bsStoreDoc(d)) toast(storageError());
      if (d===currentDoc()) {docTitleText.textContent = d.title; document.title=d.title+' — Quiet';}
    }
  }

