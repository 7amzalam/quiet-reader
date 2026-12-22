
  // Search collapsed branches on demand, leaving the expansion state untouched.
  let ordering=quietGet('sort')||'name', findSeq=0;
  const natural = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  function sortEntry(a,b) {
    const byName=natural.compare(a.name,b.name);
    if (ordering==='reverse') return -byName;
    if (ordering==='kind' && !a.isDir) return treeKindOf(a.name).localeCompare(treeKindOf(b.name)) || byName;
    return byName;
  }
  function attachRowMenu(row) {
    row.title=row.dataset.path;
    const btn=action('•••',null,'q-more');
    btn.dataset.action='menu';btn.setAttribute('aria-label',L('خيارات','Actions')+' · '+row.dataset.name);
    btn.title=btn.getAttribute('aria-label'); row.append(btn);
    row.oncontextmenu=e=>{if (!row.classList.contains('is-renaming')) {e.preventDefault();showRowMenu(row);}};
  }
  function showRowMenu(row) {
    const box=panel(row.dataset.name,true);
    const p=note(row.dataset.path);p.dir='auto'; p.className='q-path';box.append(p);
    box.append(action(L('نقل إلى…','Move to…'),()=>{box.close();moveDialog(row);},'q-move'));
    if(row.dataset.kind==='file' && !isPdfName(row.dataset.name)) box.append(action(L('إنشاء نسخة','Duplicate'),()=>{box.close();duplicateText(row);},'q-duplicate'));
    box.append(action(L('نسخ المسار','Copy path'),()=>{box.close();copyText(row.dataset.path);}));
    for(const original of row.querySelectorAll('.tree-actions button')) {
      const a=original.dataset.action;
      const title=({rename:L('إعادة تسمية','Rename'),delete:L('حذف','Delete'),'new-folder':L('مجلد جديد','New folder'),'new-file':L('ملف جديد','New file')})[a];
      const b=action(title,()=>{box.close();original.click();},a==='delete'?'q-danger':'');
      b.prepend(original.querySelector('svg').cloneNode(true));
      box.append(b);
    }
    box.showModal();
  }
  const filter=$('qFilter'),results=$('qResults');
  function quickFind() {
    if (!state.sidebarOpen) toggleSidebar();
    if (state.focus) setFocus(false);
    setSideTab('files');filter.focus();filter.select();
  }
  function resetFilter() {filter.value='';applyTreeFilter();}
  async function applyTreeFilter() {
    const seq=++findSeq;
    const q=buildNorm(filter.value.trim()).norm;
    folderTreeEl.hidden=!!q;results.hidden=!q; results.replaceChildren();
    if (!q) return;
    const root=nfRootPath(), todo=[root];
    if (!FS.virtual && !root) {results.append(note(t('side.noFolderShort')));return;}
    const summary=note(L('جارٍ البحث…','Searching…'));results.append(summary);
    let count=0,dirs=0;
    while (todo.length && dirs<600 && count<150) {
      const path=todo.shift();
      const items=(await FS.listDir(path) || []).sort(sortEntry);
      if (seq!==findSeq) return;
      dirs++;
      for (const item of items) {
        if (item.name.startsWith('.')) continue;
        const full=treeJoin(path,item.name);
        if (item.isDir && !item.name.startsWith('.')) todo.push(full);
        if (!item.isDir && !treeFileVisible(item.name)) continue;
        if (!buildNorm(item.name).norm.includes(q)) continue;
        const btn=action('',async()=>{
          resetFilter();
          if (item.isDir) {
            openTreeDirs.add(full);expandChainToDoc({path:full});persistTreeState();
            treeSelectedPath=full;await renderFolderTree();revealRow(full);
          } else if (FS.virtual) openVfsFile(item);
          else await openLocalPath(full);
        },'q-match');
        const name=document.createElement('bdi'),dir=document.createElement('small');
        name.textContent=item.name;dir.textContent=path.slice(root.length)||nfRootLabel();dir.dir='auto';
        btn.append(name,dir);results.append(btn);
        if (++count>=150) break;
      }
    }
    summary.textContent=(count?fmtCount(count)+' '+L('نتيجة','matches'):L('لا توجد نتائج','No matches'))+
      (todo.length||count>=150?L(' · نتائج جزئية',' · Partial results'):'');
  }
  function revealRow(path) {
    let count=0;
    const find=()=>{
      const row=[...folderTreeEl.querySelectorAll('.tree-row')].find(x=>x.dataset.path===path);
      if(row) {row.scrollIntoView({block:'nearest'});row.focus({preventScroll:true});}
      else if(count++<15) setTimeout(find,50);
    };
    find();
  }
  const queueFilter=debounce(applyTreeFilter,120);
  filter.oninput=()=>{findSeq++;results.replaceChildren();queueFilter();};
  filter.onkeydown=e=>{
    if (e.key==='Escape') {e.preventDefault();resetFilter();filter.blur();}
    else if (e.key==='Enter'||e.key==='ArrowDown') {
      e.preventDefault();const first=results.querySelector('button');
      if(first) e.key==='Enter'?first.click():first.focus();
    }
  };
  $('panelFiles').addEventListener('keydown',e=>{
    if(e.target.matches('input,.q-more'))return;
    if(e.key==='Escape' && filter.value) {resetFilter();filter.focus();e.preventDefault();return;}
    if (!e.target.matches('.tree-row,.q-match')) return;
    const rows=[...$('panelFiles').querySelectorAll('.tree-row,.q-match')].filter(r=>r.getClientRects().length);
    const i=rows.indexOf(e.target);
    const target=({ArrowUp:rows[i-1]||filter,ArrowDown:rows[i+1],Home:rows[0],End:rows.at(-1)})[e.key];
    if (target) {e.preventDefault();target.focus();return;}
    if (!['ArrowLeft','ArrowRight'].includes(e.key))return;
    const open=(e.key==='ArrowRight')!==(state.uiDir==='rtl');
    const r=e.target;
    if (r.dataset.kind==='dir' && (r.getAttribute('aria-expanded')==='true')!==open) r.click();
    else if (open) r.parentElement.querySelector('.tree-children .tree-row')?.focus();
    else r.parentElement.parentElement.closest('.tree-folder')?.querySelector('.tree-row')?.focus();
    e.preventDefault();
  });
  $('qRoot').onclick=()=>{resetFilter();quickCreateFolder(nfRootPath());};
  $('qCollapse').onclick=()=>{resetFilter();openTreeDirs.clear();persistTreeState();renderFolderTree();};
  $('qLocate').onclick=async()=>{
    resetFilter(); const d=currentDoc();const p=pathOfDoc(d);
    if (!p) return;
    expandChainToDoc(d);await renderFolderTree();revealRow(p);
  };
  $('qSort').onclick=()=>{
    const box=panel(L('ترتيب الملفات','Sort files'),true);
    for (const [k,v] of [['name',L('الاسم تصاعديًا','Name A–Z')],['reverse',L('الاسم تنازليًا','Name Z–A')],['kind',L('نوع الملف','File type')]]) {
      box.append(action((ordering===k?'✓  ':'')+v,()=>{ordering=k;quietSet('sort',k);box.close();renderFolderTree();}));
    }
    box.append(action(L('تحديث الشجرة','Refresh tree'),()=>{box.close();renderFolderTree();}));
    box.showModal();
  };
  $('qRoot').innerHTML=sideIco('i-folder-plus');
  iconButton('qCollapse','M5 8h14M5 16h14M9 2l3 3 3-3M9 22l3-3 3 3');
  iconButton('qLocate','M12 2v4m0 12v4M2 12h4m12 0h4M5 12a7 7 0 1 1 14 0 7 7 0 1 1-14 0m5 0a2 2 0 1 1 4 0 2 2 0 1 1-4 0');
  iconButton('qSort','M4 5h11M4 11h8M4 17h5M18 5v15m-4-4 4 4 4-4');


  async function moveDialog(row) {
    const old=row.dataset.path, name=row.dataset.name;
    const box=panel(L('نقل إلى مجلد','Move to folder'));
    const body=document.createElement('div'), label=note('');
    label.dir='auto'; box.append(label,body);
    let at=nfRootPath(), seq=0;
    async function list(dir) {
      confirm.disabled=true;at=dir;const request=++seq;
      label.textContent=nfRootLabel()+' / '+dir.slice(nfRootPath().length).replace(/^[\\/]+/,'');
      const entries=await FS.listDir(dir);
      if (request!==seq || !entries)return;
      body.replaceChildren();
      if(dir!==nfRootPath())body.append(action(L('↑ المجلد الأعلى','↑ Up'),()=>list(treeParent(dir)),'q-match'));
      for(const folder of entries.filter(f=>f.isDir && !f.name.startsWith('.')).sort(sortEntry)) {
        const path=treeJoin(dir,folder.name);
        if (path===old)continue;
        const btn=action(folder.name,()=>list(path),'q-match');
        btn.prepend(sideIcoNode());body.append(btn);
      }
      confirm.disabled=treeParent(old)===dir || entries.some(v=>v.name===name);
    }
    const confirm=action(L('نقل هنا','Move here'),async()=>{
      confirm.disabled=true;
      const dest=treeJoin(at,name),ids=docIdsUnderPath(old);
      if (dest===old || at===old || at.startsWith(old+'/') || at.startsWith(old+'\\')) return;
      if (!await settlePaths(ids)) {box.close();return;}
      if (!await FS.renamePath(old,dest)) {label.textContent=L('تعذّر النقل. تحقق من الاسم والمجلد.','Could not move. Check the name and destination.');return;}
      await moveOpenDocs(old,dest,ids);
      box.close(); resetFilter();expandChainToDoc({path:dest});await renderFolderTree();revealRow(dest);
    },'primary');
    confirm.disabled=true;
    box.append(confirm);box.showModal();list(at);
    function sideIcoNode() {const el=document.createElement('span');el.innerHTML=sideIco('i-folder');return el;}
  }
  async function duplicateText(row) {
    const path=row.dataset.path, dir=treeParent(path);
    const d=state.docs.find(d=>pathOfDoc(d)===path);
    if (d===currentDoc() && d) pullEditorInto(d);
    let text=d?.body;
    if (text===undefined && !FS.virtual) text=(await Bridge.readPaths([path]))?.[0]?.text;
    if (typeof text!=='string') return toast(t('toast.cannotOpen'));
    const name=row.dataset.name.replace(/(\.[^.]+)?$/,m=>L(' - نسخة',' - Copy')+m);
    await createNewFileIn(dir,name,isMarkdownName(name)?'.md':'.txt',text);
  }

