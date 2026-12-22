
  // Map unchanged top-level blocks to their exact Markdown, including gaps and line breaks.
  let sourceBlocks = new WeakMap(), ending = '';
  function preparePaper(d) {
    d.taskSource=d.body;
    sourceBlocks = new WeakMap();
    ending = '';
    if (currentMode(d)==='markdown') {
      const lines = normalLF(d.body).split('\n');
      let end = 0;
      Array.from(paper.children).forEach((el,i) => {
        const span = lastBlocks[i];
        if (!span) return;
        const [from,to] = span;
        const raw = lines.slice(from,to).join('\n');
        const gap = lines.slice(end,from).join('\n') + '\n'.repeat((from>end?1:0)+(i?1:0));
        sourceBlocks.set(el,{raw,gap,canonical:serializePaperBlock(el).join('\n')});
        end = to;
      });
      ending = end && lines.length>end ? '\n'+lines.slice(end).join('\n') : '';
    }
    d.paperPending = false;
    paper.querySelectorAll('pre').forEach(pre=>{
      const btn=action(L('نسخ','Copy'),()=>copyText(pre.querySelector('code')?.textContent || ''),'q-code-copy');
      btn.contentEditable='false';btn.onmousedown=e=>e.preventDefault();
      pre.prepend(btn);
    });
    paintWords();
  }
  function readPaper(d) {
    if (paper.querySelector(':scope > .md-plain') || currentMode(d)==='plain') {
      const plain = paper.children.length===1 && paper.firstElementChild?.classList.contains('md-plain') ? paper.firstElementChild : paper;
      const s = plain.innerText.replace(/\u00a0/g,' ');
      return d.crlf?normalLF(s).replace(/\n/g,'\r\n'):s;
    }
    const parts = [];
    for (const el of paper.childNodes) {
      if (el.nodeType===3) {
        if (el.nodeValue.trim()) parts.push((parts.length?'\n\n':'')+el.nodeValue);
        continue;
      }
      if (el.nodeType!==1 || el.tagName==='BR') continue;
      const ref = sourceBlocks.get(el);
      const current = serializePaperBlock(el).join('\n');
      const raw = ref && ref.canonical===current ? ref.raw : current;
      const gap = parts.length ? (ref?.gap || '\n\n') : (ref && el===paper.firstElementChild && lastBlocks[0]?.[0] ? ref.gap:'');
      parts.push(gap+raw);
    }
    const s = parts.join('')+(parts.length?ending:'');
    return d.crlf?s.replace(/\n/g,'\r\n'):s;
  }

  const histories = new WeakMap();
  function historyFor(d) {
    if (!histories.has(d)) histories.set(d,{undo:[],redo:[],size:0});
    return histories.get(d);
  }
  function cursor() {
    if (state.editing) return [editorArea.selectionStart,editorArea.selectionEnd];
    const s = getSelection();
    if (!s.rangeCount || !paper.contains(s.anchorNode)) return [0,0];
    const r = s.getRangeAt(0).cloneRange();
    const length = r.toString().length;
    r.setStart(paper,0);
    const end = r.toString().length;
    return [end-length,end];
  }
  function setCursor(pair,focus=true) {
    if (state.editing) {
      if (focus) editorArea.focus({preventScroll:true});
      editorArea.setSelectionRange(pair[0],pair[1]);
      return;
    }
    if (focus) paper.focus({preventScroll:true});
    const w = document.createTreeWalker(paper,NodeFilter.SHOW_TEXT);
    let at = 0, node, first, last;
    while ((node=w.nextNode())) {
      const next = at+node.length;
      if (!first && pair[0]<=next) first=[node,pair[0]-at];
      if (pair[1]<=next) {last=[node,pair[1]-at];break;}
      at=next;
    }
    if (first && last) getSelection().setBaseAndExtent(...first,...last);
  }
  function beforeEdit() {
    const d = currentDoc();
    if (!d || d.kind!=='text') return;
    d.before = {body:d.body,source:state.editing,range:cursor()};
  }
  function remember(d,kind) {
    const before=d.before;
    d.before=null;
    if (!before || d.body===before.body) return;
    const h=historyFor(d), prev=h.undo.at(-1), now=Date.now();
    const group = /^(insertText|deleteContentBackward|deleteContentForward|insertCompositionText)$/.test(kind)
      && prev && prev.kind===kind && now-prev.time<750 && before.source===prev.source
      && prev.afterPos===before.range[0] && before.range[0]===before.range[1];
    if (group) {
      prev.time=now; prev.afterPos=cursor()[1];
    } else {
      h.undo.push({...before,kind,time:now,afterPos:cursor()[1]});
      h.size+=before.body.length;
      while ((h.undo.length>120 || h.size>5000000) && h.undo.length>1) h.size-=h.undo.shift().body.length;
    }
    h.redo.length=0;
  }
  function changed(d) {
    d.rev=(d.rev||0)+1; d.failure='';
    markDirty(d,d.body!==d.baseline || !!d.writing);
    if (!state.dirty[d.id]) clearSnapshotIf(d);
    else { scheduleSnapshot(); scheduleAutosave(); }
    refreshControls();
  }
  function afterEdit(kind) {
    const d=currentDoc();
    if (!d || d.kind!=='text') return;
    if (state.editing) {
      d.body=editorText(d);
      updateEditorCount(); autoGrowEditor();
    } else {
      if (!wysiwygActive()) return;
      d.paperPending=true; syncFromPaper(d);
    }
    remember(d,kind); changed(d);
    if (kind!=='gloss') watchShortcut();
  }
  function replaceSource(start,end,text,selection,kind='format') {
    beforeEdit();
    editorArea.setRangeText(text,start,end,'end');
    if (selection) editorArea.setSelectionRange(...selection);
    afterEdit(kind);
  }
  function restoreEdit(d,entry) {
    d.body=entry.body; d.paperPending=false;
    const y=window.scrollY;
    if (entry.source) enterEditor(d);
    else renderDoc();
    setCursor(entry.range);
    window.scrollTo(0,y);
    changed(d);
  }
  function travel(redo) {
    const d=currentDoc();
    if (!d || d.kind!=='text') return;
    const h=historyFor(d), from=redo?h.redo:h.undo, to=redo?h.undo:h.redo;
    const entry=from.pop();
    if (!entry) return;
    to.push({body:d.body,range:cursor(),source:state.editing,kind:'history'});
    h.size+=redo?d.body.length:-entry.body.length;
    if (h.undo.length) h.undo.at(-1).time=0;
    hideShortcut();
    restoreEdit(d,entry);
  }
  function refreshControls() {
    const d=currentDoc();
    if (!d || d.kind!=='text') return;
    const h=historyFor(d);
    $('qUndo').disabled=!h.undo.length;
    $('qRedo').disabled=!h.redo.length;
    const label=$('qSaved');
    label.textContent=d.failure?L('تعذّر الحفظ','Save failed'):d.writing?L('جارٍ الحفظ…','Saving…'):
      state.dirty[d.id]?L('غير محفوظ','Unsaved'):FS.virtual&&!d.fileHandle?L('محفوظ محليًا','Stored locally'):L('محفوظ','Saved');
    label.title=d.failure || L('سجل النسخ','Version history');
    label.classList.toggle('has-error',!!d.failure);
  }
  function iconButton(id,paths) {
    $(id).innerHTML='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths+'"/></svg>';
  }
  function labelButton(id,label) {
    const b=$(id); b.title=label;b.setAttribute('aria-label',label);
  }
  function refreshLabels() {
    labelButton('qCopy',L('نسخ الملف كاملًا بصيغته الأصلية','Copy entire source')+' · Ctrl+Shift+C');
    labelButton('qUndo',L('تراجع','Undo')+' · Ctrl+Z');
    labelButton('qRedo',L('إعادة','Redo')+' · Ctrl+Shift+Z');
    labelButton('qFormat',L('تنسيق ماركداون','Markdown formatting'));
    labelButton('qWords',L('معاني الكلمات','Vocabulary')+' · Ctrl+Shift+L');
    labelButton('qVersions',L('سجل النسخ','Version history'));
    labelButton('qRoot',L('مجلد جديد','New folder'));
    labelButton('qCollapse',L('طيّ الكل','Collapse all'));
    labelButton('qSort',L('ترتيب الملفات','Sort files'));
    labelButton('qLocate',L('إظهار الملف الحالي','Reveal active file'));
    $('qFilter').placeholder=L('ابحث عن ملف…','Find a file…');
    $('qFilter').setAttribute('aria-label',$('qFilter').placeholder);
    labelButton('qFilter',L('فتح سريع','Quick open')+' · Ctrl+P');
    refreshControls();
  }
  function panel(title,small=false) {
    const box=document.createElement('dialog');
    box.className='q-panel'+(small?' q-small':'');
    const head=document.createElement('header');
    const h=document.createElement('strong'); h.textContent=title; h.dir='auto';
    box.setAttribute('aria-label',title);
    const close=document.createElement('button');
    close.type='button';close.textContent='×';close.className='q-close';
    close.setAttribute('aria-label',L('إغلاق','Close')); close.onclick=()=>box.close();
    head.append(h,close); box.append(head); document.body.append(box);
    box.onclose=()=>box.remove();
    box.onclick=e=>{if(e.target===box && !inside(e,box.getBoundingClientRect())) box.close();};
    return box;
  }
  function inside(e,r) {return e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;}
  function action(label,fn,cls='') {
    const b=document.createElement('button');
    b.type='button'; b.className='q-action '+cls; b.textContent=label;b.onclick=fn;
    return b;
  }
  function note(s) {const p=document.createElement('p');p.textContent=s;return p;}
  async function showVersions() {
    const d=currentDoc();
    if (!d) return;
    const box=panel(L('سجل النسخ','Version history'));
    box.append(note(d.title));
    box.showModal();
    try {
      const list=await versions(d);
      if (!list.length) box.append(note(L('تظهر هنا آخر ١٢ نسخة سابقة بعد حفظ التعديلات على الملفات العادية.','Up to 12 past versions appear here after saving changes to regular files.')));
      list.forEach(item=>{
        const details=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');
        summary.textContent=new Date(item.ts).toLocaleString(state.lang)+' · '+fmtCount(item.body.length)+' '+L('حرف','chars');
        pre.textContent=item.body;pre.dir='auto';
        details.append(summary,pre,action(L('استعادة هذه النسخة','Restore this version'),()=>{
          if (d!==currentDoc()) return box.close();
          beforeEdit(); d.body=item.body; remember(d,'version');
          box.close();restoreEdit(d,{body:item.body,source:true,range:[0,0]});
        },'primary'));
        box.append(details);
      });
    } catch (_) {box.append(note(storageError()));}
  }
  function formatSource(kind) {
    const a=editorArea,s=a.selectionStart,e=a.selectionEnd,val=a.value;
    const text=val.slice(s,e);
    if (['bold','italic','strike','code','link','fence'].includes(kind)) {
      const mark={bold:'**',italic:'*',strike:'~~',code:'`',link:'[',fence:'```\n'}[kind];
      const tail=kind==='link'?'](https://)':kind==='fence'?'\n```':mark;
      if (s>=mark.length && val.slice(s-mark.length,s)===mark && val.slice(e,e+tail.length)===tail) {
        return replaceSource(s-mark.length,e+tail.length,text,[s-mark.length,e-mark.length]);
      }
      const inner=text || L('نص','text');
      return replaceSource(s,e,mark+inner+tail,[s+mark.length,s+mark.length+inner.length]);
    }
    if (kind==='table') return replaceSource(s,e,'\n\n| Deutsch | '+L('العربية','Meaning')+' |\n| --- | --- |\n| '+(text || 'das Wort')+' | '+L('الكلمة','word')+' |\n\n');
    const from=val.lastIndexOf('\n',s-1)+1;
    const br=val.indexOf('\n',Math.max(e-1,s)),to=br<0?val.length:br;
    const lines=val.slice(from,to).split('\n');
    const leader={h1:'# ',h2:'## ',h3:'### ',quote:'> ',list:'- ',task:'- [ ] ',number:'1. '}[kind];
    if (!leader) return;
    const remove=lines.every(l=>l.startsWith(leader));
    const out=lines.map((l,i)=>remove?l.slice(leader.length):(kind==='number'?(i+1)+'. ':leader)+l).join('\n');
    replaceSource(from,to,out,[from+out.length,from+out.length]);
  }
  function format(kind) {
    if (state.editing) return formatSource(kind);
    if (!wysiwygActive()) return;
    paper.focus({preventScroll:true});
    const cmd={bold:'bold',italic:'italic',strike:'strikeThrough',list:'insertUnorderedList',number:'insertOrderedList'}[kind];
    beforeEdit();
    if (cmd) document.execCommand(cmd);
    else if (['h1','h2','h3','quote'].includes(kind)) document.execCommand('formatBlock',false,kind==='quote'?'blockquote':kind);
    else if (kind==='code') document.execCommand('insertHTML',false,'<code>'+escapeHtml(getSelection().toString()||'code')+'</code>');
    if (currentDoc()?.before) afterEdit('format');
  }
  function showFormat() {
    const saved=cursor(), box=panel(L('تنسيق النص','Formatting'),true);
    const items=[
      ['bold',L('عريض','Bold')+'   Ctrl+B'],['italic',L('مائل','Italic')+'   Ctrl+I'],
      ['strike',L('مشطوب','Strikethrough')],['h1',L('عنوان رئيسي','Heading 1')],['h2',L('عنوان فرعي','Heading 2')],
      ['list',L('قائمة','List')],['number',L('ترقيم','Numbered list')],['quote',L('اقتباس','Quote')],['code',L('كود','Inline code')]
    ];
    if (state.editing) items.push(['task',L('مهمة','Task')],['table',L('جدول','Table')],['link',L('رابط','Link')],['fence',L('كتلة كود','Code block')]);
    for (const [k,v] of items) box.append(action(v,()=>{box.close();setCursor(saved);format(k);}));
    if (state.editing) {
      const field=document.createElement('input');field.type='color';field.value=preferred;
      field.setAttribute('aria-label',L('اللون','Colour'));
      box.append(field);
      const styled=(value)=>{
        box.close();setCursor(saved);
        const [s,e]=saved;
        const text=editorArea.value.slice(s,e)||L('نص','text');
        replaceSource(s,e,'['+text+']{'+value+'}',[s+1,s+1+text.length]);
      };
      box.append(action(L('لون النص','Text colour'),()=>styled(field.value)),action(L('لون الخلفية','Background'),()=>styled('bg:'+field.value)),
        action('RTL',()=>styled('rtl')),action('LTR',()=>styled('ltr')));
    }
    if (!state.editing) box.append(action(L('تحرير المصدر للجداول والروابط…','Edit source for tables and links…'),()=>{box.close();toggleEditor();}));
    box.showModal();
  }
  function sourceKeys(e) {
    const a=editorArea,s=a.selectionStart,end=a.selectionEnd,v=a.value;
    if (e.key==='Tab') {
      e.preventDefault();
      if (s===end && !e.shiftKey) {replaceSource(s,end,'  ');return;}
      const start=v.lastIndexOf('\n',s-1)+1;
      const lines=v.slice(start,end).split('\n').map(l=>e.shiftKey?l.replace(/^(  ?|\t)/,''):'  '+l);
      const result=lines.join('\n');
      return replaceSource(start,end,result,[start,start+result.length]);
    }
    if (e.key!=='Enter' || e.shiftKey || s!==end) return;
    const line=v.slice(v.lastIndexOf('\n',s-1)+1,s);
    const m=line.match(/^(\s*)([-+*]|\d+[.)]|>)\s+(\[[ xX]\]\s+)?(.*)$/);
    if (!m || inFence(v.slice(0,s))) return;
    e.preventDefault();
    if (!m[4].trim()) return replaceSource(s-line.length,s,'');
    const leader=m[2].replace(/^\d+/,n=>String(Number(n)+1));
    replaceSource(s,s,'\n'+m[1]+leader+' '+(m[3]? '[ ] ':''));
  }
  for (const area of [editorArea,paper]) {
    area.addEventListener('beforeinput',e=>{
      if (/^history(Undo|Redo)$/.test(e.inputType) && e.cancelable) {
        e.preventDefault();travel(e.inputType==='historyRedo');return;
      }
      beforeEdit();
    });
    area.addEventListener('input',e=>afterEdit(e.inputType||'edit'));
  }
  document.addEventListener('keydown',e=>{
    if (e.isComposing || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    const mod=(e.ctrlKey||e.metaKey) && !e.altKey;
    const key=e.key.toLowerCase(),d=currentDoc();
    const inEditor=e.target===editorArea || paper.contains(e.target);
    if (mod && key==='p') { e.preventDefault();quickFind();return; }
    if (!d || d.kind!=='text' || (!inEditor && e.target.matches('input,textarea,[contenteditable=true]'))) return;
    if (mod && (key==='z'||key==='y'||(key.charCodeAt(0)>127 && ['KeyZ','KeyY'].includes(e.code)))) {
      e.preventDefault();travel(e.shiftKey||key==='y'||(key.charCodeAt(0)>127 && e.code==='KeyY'));return;
    }
    if (mod && e.shiftKey && key==='c') {e.preventDefault();$('qCopy').click();return;}
    if (mod && e.shiftKey && key==='l') {e.preventDefault();addSelectedWord();return;}
    if (!inEditor) return;
    if (e.target.closest('.md-check,.q-word,button')) return;
    if (mod && ['b','i','k'].includes(key)) {
      if (key==='k' && !state.editing) return;
      e.preventDefault();format({b:'bold',i:'italic',k:'link'}[key]);return;
    }
    if (e.key==='Enter' && !e.shiftKey && captureMeaning()) {e.preventDefault();return;}
    if (e.key==='Escape' && !$('qCue').hidden) {hideShortcut();e.preventDefault();return;}
    if (state.editing) sourceKeys(e);
  },true);
  $('qUndo').onclick=()=>travel(false);
  $('qRedo').onclick=()=>travel(true);
  $('qFormat').onclick=showFormat;
  $('qVersions').onclick=$('qSaved').onclick=showVersions;
  $('quietTools').onmousedown=e=>e.preventDefault();
  iconButton('qUndo','M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2');
  iconButton('qRedo','m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2');
  iconButton('qVersions','M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2');
  iconButton('qWords','M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14');


  $('qCopy').onclick=()=>{
    const d=currentDoc();
    if (d?.kind==='text') {pullEditorInto(d);copyText(d.body);}
  };
  function applyTask(cb) {
    const d=currentDoc(), n=Number(cb.dataset.line);
    const lines=normalLF(d.body).split('\n');
    const line=lines[n]||'';
    const re=/^((?:\s*>\s*)*\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s)/;
    if(!re.test(line) || d.taskSource!==d.body) return false;
    beforeEdit();
    lines[n]=line.replace(re,(_,a,b,c)=>a+(b===' '?'x':' ')+c);
    d.body=lines.join(d.crlf?'\r\n':'\n');
    remember(d,'task');changed(d);
    const y=scrollY;renderDoc();window.scrollTo(0,y);
    return true;
  }
  paper.addEventListener('keydown',e=>{
    if(e.target.matches('.md-check') && (e.key===' '||e.key==='Enter')){e.preventDefault();e.target.click();}
  });

  // Table editing stays out of the reading area. Every operation is a single undo step.
  function tableMenu(cell) {
    const table=cell.closest('table'), row=cell.parentElement, col=cell.cellIndex;
    const rows=[...table.rows], head=table.rows[0];
    const box=panel(L('تحرير الجدول','Edit table'),true);
    function run(cb) {
      box.close();
      if (!table.isConnected || !wysiwygActive())return;
      beforeEdit();
      const dest=cb();
      applyPerBlockDir(table.parentElement);
      afterEdit('table');
      if (dest?.isConnected) {
        const range=document.createRange();range.selectNodeContents(dest);range.collapse(false);
        paper.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(range);
      }
    }
    function add(label,fn,cls) {box.append(action(label,()=>run(fn),cls));}
    add(L('إضافة صف أسفل هذا الصف','Insert row below'),()=>{
      const body=table.tBodies[0]||table.createTBody();
      const r=body.insertRow(row===head?0:row.sectionRowIndex+1);
      for(const h of head.cells) {
        const td=r.insertCell();td.style.textAlign=h.style.textAlign;
      }
      return r.cells[col];
    });
    function column(offset) {
      const idx=col+offset;
      for(const r of rows) {
        const td=document.createElement(r===head?'th':'td');
        r.insertBefore(td,r.cells[idx]||null);
      }
      return row.cells[idx];
    }
    add(L('إضافة عمود قبل هذا العمود','Insert column before'),()=>column(0));
    add(L('إضافة عمود بعد هذا العمود','Insert column after'),()=>column(1));
    for (const [align,ar,en] of [['left','محاذاة لليسار','Align left'],['center','توسيط العمود','Centre column'],['right','محاذاة لليمين','Align right'],['','اتجاه تلقائي','Automatic']]) {
      add(L(ar,en),()=>{for(const r of rows) r.cells[col].style.textAlign=align;return cell;});
    }
    if(row!==head) add(L('حذف الصف','Remove row'),()=>{row.remove();return head.cells[col];},'q-danger');
    if(head.cells.length>1) add(L('حذف العمود','Remove column'),()=>{for(const r of rows)r.deleteCell(col);return row.cells[0];},'q-danger');
    box.showModal();
  }
  paper.addEventListener('contextmenu',e=>{
    const cell=e.target.closest('td,th');
    if(cell && wysiwygActive() && getSelection().isCollapsed) {e.preventDefault();tableMenu(cell);}
  });
  paper.addEventListener('keydown',e=>{
    if(e.key!=='Tab' || !wysiwygActive())return;
    const node=getSelection().anchorNode;
    const cell=(node?.nodeType===1?node:node?.parentElement)?.closest('td,th');
    if(!cell)return;
    const cells=[...cell.closest('table').querySelectorAll('td,th')];
    const next=cells[cells.indexOf(cell)+(e.shiftKey?-1:1)];
    if (!next)return;
    e.preventDefault();const range=document.createRange();range.selectNodeContents(next);
    const s=getSelection();s.removeAllRanges();s.addRange(range);
  });

