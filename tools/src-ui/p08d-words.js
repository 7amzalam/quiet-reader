
  // Personal glossary. No translation or hidden markers are written into the user's documents.
  const palette=['#b4864b','#258d77','#487eb8','#9a68b7','#c55d58'];
  const words=new Map();
  const validColor=c=>/^#[\da-f]{6}$/i.test(c||'');
  function parseWords(raw) {
    const items=JSON.parse(raw);
    if (!Array.isArray(items)) throw Error('format');
    return items.filter(v=>typeof v?.word==='string' && v.word.trim() && v.word.length<=120 &&
      typeof v.meaning==='string' && v.meaning.trim() && v.meaning.length<=3000 && validColor(v.color));
  }
  try { for (const v of parseWords(quietGet('words')||'[]')) words.set(v.word,v); } catch (_) {}
  let preferred=quietGet('pen');
  if (!validColor(preferred)) preferred=palette[0];
  function commitWords(next) {
    if (!quietSet('words',JSON.stringify([...next.values()]))) {toast(storageError());return false;}
    words.clear(); next.forEach((v,k)=>words.set(k,v));return true;
  }
  function paintWords() {
    for (const old of paper.querySelectorAll('.q-word')) old.replaceWith(document.createTextNode(old.textContent));
    paper.normalize();
    if (!words.size) return;
    const nodes=[], w=document.createTreeWalker(paper,NodeFilter.SHOW_TEXT);
    let node;
    while ((node=w.nextNode())) if (!node.parentElement.closest('pre,code,a,button,mark,[data-equation],.katex') && node.data.trim()) nodes.push(node);
    const candidates=new Map();
    for (const key of words.keys()) {
      if (!candidates.has(key[0])) candidates.set(key[0],[]);
      candidates.get(key[0]).push(key);
    }
    for (const group of candidates.values()) group.sort((a,b)=>b.length-a.length);
    const letter=/[\p{L}\p{M}\p{N}_]/u;
    for (const n of nodes) {
      const text=n.data, frag=document.createDocumentFragment();
      let from=0;
      for (let i=0;i<text.length;i++) {
        const choices=candidates.get(text[i]);
        if (!choices || (i && letter.test(text[i-1]))) continue;
        const key=choices.find(k=>text.startsWith(k,i) && !letter.test(text[i+k.length]||''));
        if (!key) continue;
        const span=document.createElement('span');
        span.className='q-word'; span.textContent=key;
        span.dataset.term=key; span.style.setProperty('--pen',words.get(key).color);
        span.tabIndex=0; span.setAttribute('role','button');
        span.setAttribute('aria-label',key+' · '+L('عرض المعنى','Reveal meaning'));
        frag.append(text.slice(from,i),span);
        from=i+key.length; i=from-1;
      }
      if (from) {frag.append(text.slice(from));n.replaceWith(frag);}
    }
  }
  function paintKeepingCursor() {
    if (state.editing || paper.hidden) return;
    const c=cursor();paintWords();setCursor(c,false);
  }
  function colors(parent,selected,onchange) {
    const group=document.createElement('div');group.className='q-colors';
    const custom=document.createElement('input');custom.type='color'; custom.value=selected;
    custom.setAttribute('aria-label',L('لون مخصص','Custom colour'));
    const choose=c=>{
      custom.value=c;onchange(c);
      for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b.dataset.color===c));
    };
    for (const color of palette) {
      const b=action('',()=>choose(color)); b.dataset.color=color;b.style.background=color;
      b.setAttribute('aria-label',color);group.append(b);
    }
    custom.oninput=()=>choose(custom.value);
    group.append(custom);parent.append(group);choose(selected);
  }
  function inFence(before) {
    let ch='';
    for (const line of before.split('\n')) {
      const m=line.match(/^\s*(`{3,}|~{3,})/);
      if (m) ch=!ch?m[1][0]:ch===m[1][0]?'':ch;
    }
    return !!ch;
  }
  function shortcut() {
    const d=currentDoc();
    if (!d || d.kind!=='text' || d.body.length>HUGE_FILE || (!state.editing&&!wysiwygActive())) return;
    let prefix,range;
    if (state.editing) {
      if (editorArea.selectionStart!==editorArea.selectionEnd) return;
      prefix=editorArea.value.slice(0,editorArea.selectionStart);
    } else {
      const s=getSelection();
      if (!s.isCollapsed || !s.rangeCount || !paper.contains(s.anchorNode) || s.anchorNode.parentElement?.closest('pre,code,a')) return;
      range=s.getRangeAt(0).cloneRange();
      const p=range.endContainer.parentElement?.closest('p,h1,h2,h3,h4,h5,h6,li,td,th,div.md-plain') || paper;
      range.setStart(p,0);prefix=range.toString();
    }
    const line=prefix.slice(prefix.lastIndexOf('\n')+1);
    if (!line.includes('==') || /==[^=]+==/.test(line)) return;
    const m=line.match(/([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_'’-]{0,119})([ \t]*==([^=\n]{0,3000}))$/u);
    if (!m || (state.editing && (inFence(prefix) || line.split('`').length%2===0))) return;
    if (range) {
      let left=prefix.length-m[2].length;
      const w=document.createTreeWalker(range.startContainer,NodeFilter.SHOW_TEXT);
      let n,found=false;
      while ((n=w.nextNode())) {
        if (left<=n.length) {range.setStart(n,left);found=true;break;}
        left-=n.length;
      }
      if (!found || range.toString()!==m[2]) return;
    }
    return {word:m[1],meaning:m[3].trim(),range,start:prefix.length-m[2].length,end:prefix.length};
  }
  let pendingWord='', pen=preferred;
  function hideShortcut() {$('qCue').hidden=true;pendingWord='';}
  function watchShortcut() {
    const v=shortcut();
    if (!v) {hideShortcut();return;}
    if (v.word===pendingWord) return;
    pendingWord=v.word;
    const bar=$('qCue');bar.hidden=false;bar.replaceChildren();
    bar.append(note(v.word+'  ·  '+L('اكتب المعنى ثم اضغط Enter','Type the meaning and press Enter')));
    colors(bar,words.get(v.word)?.color||preferred,c=>{pen=c;});
  }
  $('qCue').onmousedown=e=>{if(e.target.tagName!=='INPUT') e.preventDefault();};
  function captureMeaning() {
    const v=shortcut();
    if (!v?.meaning) return false;
    const color=pendingWord===v.word?pen:preferred;
    const next=new Map(words); next.set(v.word,{word:v.word,meaning:v.meaning,color});
    if (!commitWords(next)) return true;
    preferred=color;quietSet('pen',color);
    const src=state.editing;
    if (src) {
      replaceSource(v.start,v.end,'',null,'gloss');
      exitEditor({silent:true});
    } else {
      beforeEdit(); v.range.deleteContents();afterEdit('gloss');
      paintWords();
    }
    hideShortcut();
    const matches=Array.from(paper.querySelectorAll('.q-word')).filter(n=>n.dataset.term===v.word);
    const before=src ? normalLF(currentDoc().body).slice(0,v.start) : '';
    const target=src ? matches[Math.max(0,before.split(v.word).length-2)]||matches.at(-1):matches.at(-1);
    if (target) {
      const r=document.createRange();r.setStartAfter(target);r.collapse(true);
      paper.focus({preventScroll:true});getSelection().removeAllRanges();getSelection().addRange(r);
      target.scrollIntoView({block:'nearest'});
    }
    return true;
  }
  function editWord(term='') {
    const prior=words.get(term);
    const box=panel(L('معنى كلمة أو عبارة','Word or phrase'),true);
    const form=document.createElement('form'),word=document.createElement('input'),meaning=document.createElement('input');
    for (const el of [word,meaning]) {el.dir='auto';el.required=true;el.className='q-input';}
    word.placeholder=L('الكلمة','Word');meaning.placeholder=L('المعنى','Meaning');
    word.maxLength=120;meaning.maxLength=3000;
    word.value=term;meaning.value=prior?.meaning||'';
    form.append(word,meaning);
    let color;
    colors(form,prior?.color||preferred,c=>color=c);
    const submit=action(L('حفظ','Save'),null,'primary');submit.type='submit';form.append(submit);
    if (prior) form.append(action(L('إزالة المعنى','Remove meaning'),()=>{
      const next=new Map(words); next.delete(term);
      if (commitWords(next)) {box.close();paintKeepingCursor();}
    }));
    form.onsubmit=e=>{
      e.preventDefault();
      const k=word.value.trim(),v=meaning.value.trim();if(!k||!v)return;
      const next=new Map(words);if(prior) next.delete(term);
      next.set(k,{word:k,meaning:v,color});
      if(commitWords(next)) {
        preferred=color;quietSet('pen',color);
        box.close(); if (state.editing) exitEditor({silent:true}); else paintKeepingCursor();
      }
    };
    box.append(form);box.showModal();(term?meaning:word).focus();
  }
  function addSelectedWord() {
    const s=state.editing?editorArea.value.slice(editorArea.selectionStart,editorArea.selectionEnd):getSelection().toString();
    editWord(s.trim().slice(0,120));
  }
  function revealWord(span) {
    const v=words.get(span.dataset.term);if(!v)return;
    const box=panel(v.word,true);box.classList.add('q-definition');
    const p=note(v.meaning);p.dir='auto';p.style.borderInlineStart='3px solid '+v.color;
    box.append(p,action(L('تعديل المعنى واللون','Edit meaning and colour'),()=>{box.close();editWord(v.word);}));
    box.showModal();
    const r=span.getBoundingClientRect();
    box.style.left=Math.max(10,Math.min(innerWidth-box.offsetWidth-10,r.left+r.width/2-box.offsetWidth/2))+'px';
    box.style.top=Math.max(10,Math.min(innerHeight-box.offsetHeight-10,r.bottom+10+box.offsetHeight<innerHeight?r.bottom+10:r.top-box.offsetHeight-10))+'px';
  }
  paper.addEventListener('click',e=>{
    const span=e.target.closest('.q-word');
    if(span && getSelection().isCollapsed) {e.preventDefault();revealWord(span);}
  });
  paper.addEventListener('keydown',e=>{
    if (e.target.matches('.q-word') && ['Enter',' '].includes(e.key)) {e.preventDefault();revealWord(e.target);}
  });
  function wordBook() {
    const box=panel(L('مفرداتي','My vocabulary'));
    box.append(note(L('اكتب warten==ينتظر ثم اضغط Enter. أو حدّد عبارة واضغط Ctrl+Shift+L.','Type warten==to wait and press Enter. Or select a phrase and press Ctrl+Shift+L.')));
    const field=document.createElement('input');field.className='q-input';field.type='search';field.dir='auto';
    field.placeholder=L('ابحث في المفردات','Find a word');
    const list=document.createElement('div');list.className='q-list';
    function draw() {
      list.replaceChildren();
      for (const v of [...words.values()].reverse()) {
        if (!(v.word+' '+v.meaning).toLocaleLowerCase().includes(field.value.toLocaleLowerCase())) continue;
        const el=document.createElement('details'),s=document.createElement('summary');
        s.textContent=v.word;s.dir='auto';s.style.setProperty('--pen',v.color);
        const info=note(v.meaning);info.dir='auto';
        el.append(s,info,action(L('تعديل','Edit'),()=>{box.close();editWord(v.word);}));list.append(el);
      }
    }
    field.oninput=draw;draw();
    const imp=document.createElement('input');imp.type='file';imp.accept='.json';imp.hidden=true;
    imp.onchange=async()=>{
      try {
        const items=parseWords(await imp.files[0].text());
        const next=new Map(words);for(const v of items) if (!next.has(v.word)) next.set(v.word,v);
        if(commitWords(next)) {draw();paintKeepingCursor();}
      } catch(_) {box.append(note(L('ملف غير صالح','Invalid vocabulary file')));}
    };
    box.append(field,list,action(L('إضافة كلمة','Add word'),()=>{box.close();editWord();},'primary'),
      action(L('تصدير','Export'),()=>downloadBlob('Quiet-Words.json',new Blob([JSON.stringify([...words.values()],null,2)],{type:'application/json'}))),
      action(L('استيراد','Import'),()=>imp.click()),imp);
    box.showModal();field.focus();
  }
  $('qWords').onclick=wordBook;

