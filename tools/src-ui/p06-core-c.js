
  /* =====================================================
     SEARCH — نصوص: يتجاوز التنسيق، وموحّد عربيًا
     ===================================================== */
  function buildTextMap() {
    const walker = document.createTreeWalker(
      paper, NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const p = node.parentElement;
          if (!p) return NodeFilter.FILTER_REJECT;
          if (p.closest('pre, code, script, style')) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    const items = [];
    let full = '';
    let n, idx = 0;
    while ((n = walker.nextNode())) {
      items.push({ node: n, start: full.length, idx: idx++ });
      full += n.nodeValue;
    }
    return { items: items, full: full };
  }

  function clearSearchHighlights() {
    const marks = paper.querySelectorAll('mark.search-hit');
    marks.forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(mark.textContent), mark);
      parent.normalize();
    });
  }

  function performSearch(query) {
    /* في وضع PDF يدير البحث محرك PDF */
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.search(query); return; }

    clearSearchHighlights();
    searchState.matches = [];
    searchState.current = -1;
    searchState.query = query;

    if (!query || !query.length) { updateSearchUI(); return; }

    const { items, full } = buildTextMap();
    const q = buildNorm(query).norm;
    if (!q || !items.length) { updateSearchUI(); return; }

    const normDoc = buildNorm(full);
    const hay = normDoc.norm;
    const map = normDoc.map;

    const ranges = [];
    let from = 0;
    for (;;) {
      const idx = hay.indexOf(q, from);
      if (idx === -1) break;
      const sOrig = map[idx];
      const eOrig = map[idx + q.length - 1] + 1;
      if (typeof sOrig === 'number' && typeof eOrig === 'number') ranges.push([sOrig, eOrig]);
      from = idx + q.length;
      if (ranges.length > 4000) break;
    }

    const spans = [];
    for (const r of ranges) {
      for (const it of items) {
        const nodeLen = it.node.nodeValue.length;
        const s = it.start, e = it.start + nodeLen;
        if (r[1] <= s || r[0] >= e) continue;
        spans.push({ node: it.node, s: r[0] - s, e: Math.min(r[1], e) - s, idx: it.idx });
      }
    }

    spans.sort((a, b) => (b.idx - a.idx) || (b.s - a.s));
    const marks = [];
    for (const sp of spans) {
      const len = sp.node.nodeValue.length;
      if (sp.s < 0 || sp.e > len || sp.s >= sp.e) continue;
      const rng = document.createRange();
      try {
        rng.setStart(sp.node, sp.s);
        rng.setEnd(sp.node, sp.e);
        const mark = document.createElement('mark');
        mark.className = 'search-hit';
        rng.surroundContents(mark);
        marks.push(mark);
      } catch (err) { /* نطاق غير قابل للالتفاف */ }
    }
    marks.reverse();
    searchState.matches = marks;

    if (marks.length > 0) focusMatch(0);
    updateSearchUI();
  }

  function focusMatch(index) {
    const prev = searchState.matches[searchState.current];
    if (prev) prev.classList.remove('is-current');
    searchState.current = index;
    const mark = searchState.matches[index];
    if (mark) {
      mark.classList.add('is-current');
      const r = mark.getBoundingClientRect();
      const top = window.scrollY + r.top - (window.innerHeight / 2) + (r.height / 2);
      window.scrollTo({ top: top, behavior: 'smooth' });
    }
    updateSearchUI();
  }

  function nextMatch() {
    const total = searchState.matches.length;
    if (!total) return;
    focusMatch((searchState.current + 1) % total);
  }
  function prevMatch() {
    const total = searchState.matches.length;
    if (!total) return;
    focusMatch((searchState.current - 1 + total) % total);
  }

  function updateSearchUI() {
    const total = searchState.matches.length;
    const current = searchState.current >= 0 ? searchState.current + 1 : 0;
    if (!searchState.query) searchCount.textContent = '';
    else if (!total) searchCount.textContent = '0/0';
    else searchCount.textContent = current + '/' + total;
    searchPrev.disabled = total === 0;
    searchNext.disabled = total === 0;
  }

  function openSearch() {
    if (!searchState.isOpen) {
      searchState.isOpen = true;
      searchBar.classList.add('is-open');
    }
    setHeaderHidden(false);
    lastScrollY = window.scrollY;
    closeSettings();
    closeTOC();
    searchInput.focus();
    searchInput.select();
    if (searchState.query) performSearch(searchState.query);
  }

  function closeSearch() {
    if (!searchState.isOpen) return;
    searchState.isOpen = false;
    searchBar.classList.remove('is-open');
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.clearSearchUI(); }
    clearSearchHighlights();
    searchState.matches = [];
    searchState.current = -1;
    searchState.query = '';
    searchInput.value = '';
    updateSearchUI();
  }

  /* =====================================================
     TOC
     ===================================================== */
  function buildTOC() {
    tocList.replaceChildren();
    const headings = paper.querySelectorAll('h1, h2, h3, h4, h5, h6');
    if (!headings.length) { tocToggle.hidden = true; return; }
    tocToggle.hidden = false;
    headings.forEach((h, idx) => {
      if (!h.id) h.id = 'h-' + state.activeId + '-' + idx;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toc-item toc-item--' + h.tagName.toLowerCase();
      btn.textContent = h.textContent;
      btn.setAttribute('dir', 'auto');
      btn.setAttribute('title', h.textContent);
      btn.addEventListener('click', () => {
        const r = h.getBoundingClientRect();
        const top = window.scrollY + r.top - 76;
        window.scrollTo({ top: top, behavior: 'smooth' });
        closeTOC();
      });
      tocList.appendChild(btn);
    });
  }

  function positionPanel(panel, anchor) {
    if (!panel || !anchor) return;
    /* القياس يتم واللوحة ظاهرة (is-open) — القياس وهي مخفية (display:none)
       يعطي أبعادًا صفرية فتُوضع اللوحة خارج الشاشة ولا تظهر أبدًا */
    const r = anchor.getBoundingClientRect();
    const pw = panel.offsetWidth || 0;
    const ph = panel.offsetHeight || 0;
    const M = 10;
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - M) {
      /* لا متسع أسفل — افتح اللوحة فوق الزر إن كان هناك متسع */
      const above = r.top - 8 - ph;
      top = (above >= M) ? above : Math.max(M, window.innerHeight - ph - M);
    }
    panel.style.top = Math.round(top) + 'px';
    let right = window.innerWidth - r.right;
    if (right + pw > window.innerWidth - M) right = window.innerWidth - pw - M;
    if (right < M) right = M;
    panel.style.right = Math.round(right) + 'px';
    panel.style.left = 'auto';
  }

  function openTOC() {
    if (tocToggle.hidden) return;
    buildTOC();
    if (!tocList.children.length) return;
    closeSettings();
    tocPanel.classList.add('is-open');
    tocPanel.setAttribute('aria-hidden', 'false');
    positionPanel(tocPanel, tocToggle);
  }
  function closeTOC() {
    tocPanel.classList.remove('is-open');
    tocPanel.setAttribute('aria-hidden', 'true');
  }
  function toggleTOC() {
    if (tocPanel.classList.contains('is-open')) closeTOC();
    else openTOC();
  }

  /* =====================================================
     SETTINGS
     ===================================================== */
  function openSettings() {
    closeTOC();
    settingsPopover.classList.add('is-open');
    settingsPopover.setAttribute('aria-hidden', 'false');
    positionPanel(settingsPopover, settingsToggle);
    updateSettingsUI();
    updateSaveDirUI();
  }
  function closeSettings() {
    settingsPopover.classList.remove('is-open');
    settingsPopover.setAttribute('aria-hidden', 'true');
  }
  function toggleSettings() {
    if (settingsPopover.classList.contains('is-open')) closeSettings();
    else openSettings();
  }

  /* استيراد مجلد حقيقي إلى الشجرة الافتراضية (متصفح): كل الملفات النصية القابلة للتحرير
     داخل المجلد ومجلداته الفرعية تُنسخ إلى الشجرة — PDF لا يدخلها (مكانه المكتبة) */
  async function importDirIntoVfs(handle) {
    FS.load();
    let files = 0, dirs = 0, skipped = 0;
    const walk = async (dh, prefix) => {
      for await (const entry of dh.values()) {
        try {
          if (entry.kind === 'directory') {
            const np = prefix ? prefix + '/' + entry.name : entry.name;
            await FS.createDir(np);
            dirs++;
            await walk(entry, np);
          } else if (isEditableName(entry.name)) {
            const f = await entry.getFile();
            if (f.size > 2 * 1024 * 1024) { skipped++; continue; }
            const buf = await f.arrayBuffer();
            const dec = decodeBytes(buf);
            if (!dec) { skipped++; continue; }
            const np = prefix ? prefix + '/' + entry.name : entry.name;
            if (FS.files[np]) { skipped++; continue; }
            const doc = addBrowserDoc(entry.name, dec.text);
            doc.savedAt = Date.now();
            FS.registerFile(np, doc.id, f.size);
            bsStoreDoc(doc);
            files++;
          } else {
            skipped++;
          }
        } catch (e) { skipped++; }
      }
    };
    await walk(handle, '');
    return { files: files, dirs: dirs, skipped: skipped };
  }

  async function chooseSaveDir() {
    /* المتصفح الحديث: مربع حوار مجلد حقيقي — يُستورد محتواه إلى شجرة المجلدات */
    if (Bridge.kind === 'browser') {
      if (typeof window.showDirectoryPicker !== 'function') {
        toast(t('toast.dirBrowser'));
        return;
      }
      try {
        const handle = await window.showDirectoryPicker();
        state.dirHandle = handle;
        state.saveDir = handle.name;
        state.vfsRootLabel = handle.name;
        const res = await importDirIntoVfs(handle);
        state.lastAddedId = '';
        savePrefs();
        updateSaveDirUI();
        renderFileList();
        renderRecentsUI();
        renderFolderTree();
        if (res.files || res.dirs) toast(t('toast.imported', { n: res.files, d: res.dirs, p: handle.name }));
        else toast(t('toast.dirSaved', { p: handle.name }));
      } catch (e) { /* إلغاء المستخدم */ }
      return;
    }
    const dir = await Bridge.pickFolder();
    if (dir) {
      state.saveDir = dir;
      savePrefs();
      updateSaveDirUI();
      renderFolderTree();
      toast(t('toast.dirSaved', { p: dir }));
    }
  }

  /* =====================================================
     EDITOR — وضع التعديل + حفظ/حفظ باسم + ملف جديد
     ===================================================== */
  function markDirty(doc, dirty) {
    if (!doc) return;
    if (dirty) state.dirty[doc.id] = true;
    else delete state.dirty[doc.id];
    dirtyDot.classList.toggle('is-visible', !!dirty && doc.id === state.activeId);
    updateEditButtons();
  }

  function updateEditButtons() {
    const doc = currentDoc();
    const isPdf = !!(typeof PDF !== 'undefined' && PDF.active);
    const isHome = !doc;
    const showText = !isHome && !isPdf && doc.kind === 'text';
    newBtn.hidden = false;
    editBtn.hidden = !showText;
    saveAsBtn.hidden = !showText;
    saveBtn.hidden = !(isPdf || (showText && (state.editing || state.dirty[doc.id])));
    editBtn.classList.toggle('is-on', state.editing);
    dirtyDot.classList.toggle('is-visible', !!(doc && !isPdf && state.dirty[doc.id]));
  }

  function enterEditor(doc) {
    if (!doc || doc.kind === 'pdf') return;
    disablePaperEditing();
    state.editing = true;
    bodyEl.setAttribute('data-mode', 'text');
    paper.hidden = true;
    editorWrap.hidden = false;
    /* ضبط الالتفاف قبل تعيين النص — لفّ سطر ضخم بعد التعيين كان يكلف عشرات الثواني */
    const body = doc.body || '';
    const unwrapped = body.length > HUGE_FILE && longestLineLength(body) > UNWRAP_LINE;
    editorArea.setAttribute('wrap', unwrapped ? 'off' : 'soft');
    editorArea.classList.toggle('no-wrap', unwrapped);
    editorArea.classList.toggle('is-capped', body.length > HUGE_FILE);
    const note = $('editorNote');
    if (note) note.hidden = !unwrapped;
    editorArea.value = body;
    editorArea.setAttribute('dir', detectDir(doc.body) || state.uiDir);
    updateEditorCount();
    editBtn.classList.add('is-on');
    updateEditButtons();
    if (searchState.isOpen) closeSearch();
    setTimeout(() => { autoGrowEditor(); editorArea.focus(); }, 30);
  }

  /* أطول سطر في النص — مسح واحد سريع (يحدد هل الالتفاف ممكن أداءً) */
  function longestLineLength(s) {
    let max = 0, cur = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      if (ch === 10 || ch === 13) { if (cur > max) max = cur; cur = 0; }
      else cur++;
    }
    return cur > max ? cur : max;
  }
  /* سطر فوق ~100 ألف حرف: لفّه quadratic في المتصفح (19 ثانية لسطر 4MB) — يُعرض بلا لفّ */
  const UNWRAP_LINE = 100000;

  /* المحرر يظهر كملف لا نهائي: الارتفاع يكبر لكل النص والنافذة تتمرر كوضع القراءة */
  function autoGrowEditor() {
    if (!state.editing || editorWrap.hidden) return;
    /* الملفات الضخمة: سقف ارتفاع مع تمرير داخلي — الارتفاع اللانهائي كان يجمّد المشروع كله */
    if (editorArea.value.length > HUGE_FILE) {
      editorArea.classList.add('is-capped');
      editorArea.style.height = '';
      const unwrapped = longestLineLength(editorArea.value) > UNWRAP_LINE;
      editorArea.setAttribute('wrap', unwrapped ? 'off' : 'soft');
      editorArea.classList.toggle('no-wrap', unwrapped);
      const note = $('editorNote');
      if (note) note.hidden = !unwrapped;
      return;
    }
    editorArea.classList.remove('is-capped', 'no-wrap');
    editorArea.removeAttribute('wrap');
    const note = $('editorNote');
    if (note) note.hidden = true;
    editorArea.style.height = 'auto';
    editorArea.style.height = (editorArea.scrollHeight + 2) + 'px';
  }

  function exitEditor({ apply = true, silent = false } = {}) {
    if (!state.editing) return;
    const doc = currentDoc();
    if (doc && apply) {
      if (editorArea.value !== doc.body) {
        doc.body = editorArea.value;
        markDirty(doc, true);
      }
    }
    state.editing = false;
    editorWrap.hidden = true;
    paper.hidden = false;
    if (doc) {
      const mode = currentMode(doc);
      const hugeMode = (doc.body || '').length > HUGE_FILE;
      paper.innerHTML = hugeMode ? renderHugePreview(doc.body)
        : (mode === 'markdown') ? renderMarkdown(doc.body) : renderPlain(doc.body);
      applyDirection(doc);
      applyPerBlockDir(paper);
      if (!hugeMode) buildTOC(); else tocToggle.hidden = true;
    }
    updateEditButtons();
    updateEditorCount();
    enablePaperEditing();
    if (!silent) toast(t('editor.hint'));
  }

  function exitEditorIfActive(opts) { if (state.editing) exitEditor(opts); }

  function toggleEditor() {
    const doc = currentDoc();
    if (!doc || doc.kind === 'pdf') return;
    if (state.editing) exitEditor({ silent: true });
    else { syncFromPaper(doc); enterEditor(doc); }
  }

  let sbTimer = null;
  function updateEditorCount() {
    const v = editorArea.value;
    if (v.length > HUGE_FILE) {
      /* الملفات الضخمة: عدّ الكلمات مُؤجَّل — فحص regex لكل حرف كان يجمد الكتابة */
      if (sbTimer) return;
      sbTimer = setTimeout(() => { sbTimer = null; updateStatusBar(editorArea.value); }, 500);
      return;
    }
    updateStatusBar(v);
  }

  /* شريط سفلي دائم: عدد الكلمات والحروف لكل ملف نصي — في القراءة والتعديل معًا */
  function updateStatusBar(text) {
    const bar = $('statusBar');
    if (!bar) return;
    const doc = currentDoc();
    const show = !!(doc && doc.kind === 'text');
    bar.hidden = !show;
    bodyEl.classList.toggle('status-on', show);
    if (!show) return;
    const v = text || '';
    const w = v.length > HUGE_FILE ? wordCountFast(v) : wordCount(v);
    $('sbCounts').textContent = t('editor.words', { n: fmtCount(w), c: fmtCount(v.length) });
    const hint = $('sbHint');
    if (hint) hint.hidden = !state.editing;
  }

  /* ===== المعاينة القابلة للتحرير (WYSIWYG): القراءة والتعديل في نفس الوقت =====
     ورقة القراءة المنسّقة نفسها تُكتب فيها مباشرة، وكل ما تكتبه يُزامَن إلى
     مصدر الماركداون تلقائيًا — بلا حاجة لزر القلم ولا مربع نص خام */
  let wysiwygTimer = null;
  function wysiwygActive() {
    return paper.contentEditable === 'true' && paper.classList.contains('is-wysiwyg');
  }
  function disablePaperEditing() {
    clearWysiwygTimer();
    if (paper.contentEditable) paper.contentEditable = 'false';
    paper.classList.remove('is-wysiwyg');
  }
  function enablePaperEditing() {
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text' || state.editing || paper.hidden) { if (!doc || doc.kind !== 'text') disablePaperEditing(); return; }
    /* الملفات الضخمة: معاينة للقراءة فقط — الكتابة داخل DOM ضخم تجمد الصفحة */
    if ((doc.body || '').length > HUGE_FILE) { disablePaperEditing(); return; }
    paper.contentEditable = 'true';
    paper.classList.add('is-wysiwyg');
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
  }
  function clearWysiwygTimer() {
    if (wysiwygTimer) { clearTimeout(wysiwygTimer); wysiwygTimer = null; }
  }
  function syncFromPaper(doc) {
    clearWysiwygTimer();
    const d = doc || currentDoc();
    if (!d || !wysiwygActive()) return;
    if (paper.getAttribute('data-doc-id') !== d.id) return; /* ملف آخر ظهر — لا تفسد الملف السابق */
    d.body = paperToMarkdown(paper);
    markDirty(d, true);
    updateStatusBar(d.body);
  }

  /* أول حرف قوي يحدد الاتجاه: عربي/عبري → rtl، لاتيني → ltr، لا شيء → null */
  function firstStrongDir(text) {
    const s = String(text || '');
    if (/[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s)) return 'rtl';
    if (/[A-Za-z\u00C0-\u024F]/.test(s)) return 'ltr';
    return null;
  }

  /* اتجاه تلقائي لكل كتلة على حدة: العربية تبدأ من اليمين حتى داخل الجداول والقوائم،
     واللاتينية تبقى يسارًا — بلا تدخل يدوي */
  function applyPerBlockDir(root) {
    if (!root) return;
    root.querySelectorAll('p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote,dt,dd,figcaption')
      .forEach((el) => {
        if (el.closest('pre')) return;
        el.setAttribute('dir', 'auto');
      });
    /* القوائم والجداول: dir=auto لا يرى نص الأبناء — احسب الاتجاه من المحتوى كاملًا */
    root.querySelectorAll('ol,ul,table').forEach((el) => {
      if (el.closest('pre')) return;
      const d = firstStrongDir(el.textContent);
      if (d) el.setAttribute('dir', d);
    });
  }

  /* --- الحفظ --- */
  function suggestFileName(doc, ext) {
    let base = (doc && doc.title ? doc.title : 'untitled').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'untitled';
    if (ext && !base.toLowerCase().endsWith(ext)) base += ext;
    return base;
  }

  function joinDir(dir, name) {
    if (!dir) return name;
    const sep = dir.includes('\\') || /^[A-Za-z]:/.test(dir) ? '\\' : '/';
    return dir.replace(/[\\/]+$/, '') + sep + name;
  }

  function downloadBlob(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  async function saveTextDoc(doc) {
    if (!doc || doc.kind === 'pdf') return;
    if (!doc.path) {
      /* الحفظ التلقائي لملف بلا مسار: في المتصفح يذهب دائمًا إلى المجلد الرئيسي */
      if (Bridge.kind === 'browser') {
        if (!doc.targetDir) doc.targetDir = nfRootPath();
        await saveBrowserDownload(doc);
        return;
      }
      await saveTextDocAs(doc);
      return;
    }

    /* متصفح حديث: مقبض ملف حقيقي إن وُجد */
    if (Bridge.kind === 'browser' && doc.fileHandle) {
      try {
        const w = await doc.fileHandle.createWritable();
        await w.write(new Blob([doc.body], { type: 'text/plain;charset=utf-8' }));
        await w.close();
        markDirty(doc, false);
        doc.savedAt = Date.now();
        pushRecentName(doc);
        renderFileList();
        renderRecentsUI();
        bsStoreDoc(doc);
        vfsRegisterDoc(doc);
        toast(t('toast.saved'));
        return;
      } catch (e) { /* سقط إلى الطرق الأخرى */ }
    }

    /* بايوبفيفيو: ملف مفتوح من القرص بمسار معروف → اكتب في نفس المكان عبر الجسر
       (لا تنزيل ملف — المستخدم على سطح المكتب يتوقع الحفظ في مكانه) */
    if (doc.path && typeof window !== 'undefined' && window.pywebview
        && window.pywebview.api && typeof window.pywebview.api.write_file === 'function') {
      const ok = await Bridge.writeFile(doc.path, doc.body);
      if (ok) {
        markDirty(doc, false);
        doc.savedAt = Date.now();
        pushRecentName(doc);
        renderFileList();
        renderRecentsUI();
        toast(t('toast.savedTo', { p: doc.path }));
      } else {
        toast(t('toast.saveFail', { e: doc.path }));
      }
      return;
    }

    if (Bridge.kind === 'browser') {
      downloadBlob(suggestFileName(doc, doc.ext || '.md'), new Blob([doc.body], { type: 'text/plain;charset=utf-8' }));
      markDirty(doc, false);
      doc.savedAt = Date.now();
      pushRecentName(doc);
      renderFileList();
      renderRecentsUI();
      bsStoreDoc(doc);
      vfsRegisterDoc(doc);
      toast(t('toast.savedDownload'));
      return;
    }

    const ok = await Bridge.writeFile(doc.path, doc.body);
    if (ok) {
      markDirty(doc, false);
      doc.savedAt = Date.now();
      pushRecentName(doc);
      renderFileList();
      renderRecentsUI();
      toast(t('toast.savedTo', { p: doc.path }));
    } else {
      toast(t('toast.saveFail', { e: doc.path }));
    }
  }

  /* تسجيل ملف نصي محفوظ داخل مجلد افتراضي (المتصفح) ثم تحديث الشجرة */
  function vfsRegisterDoc(doc) {
    if (Bridge.kind !== 'browser' || !doc) return;
    /* المسار الفارغ '' هو المجلد الرئيسي — يُسجَّل في الجذر */
    const name = doc.title || suggestFileName(doc, doc.ext || '.md');
    FS.registerFile(treeJoin(doc.targetDir || '', name), doc.id,
      doc.kind === 'text' ? (doc.body || '').length : (doc.size || 0));
    renderFolderTree();
  }

  async function saveTextDocAs(doc) {
    if (!doc || doc.kind === 'pdf') return;
    const ext = doc.ext || (isMarkdownName(doc.title) ? '.md' : '.txt');
    const suggested = suggestFileName(doc, ext);

    /* متصفح حديث: مربع حوار حفظ حقيقي — يبدأ من مجلد الحفظ المختار إن وُجد */
    if (Bridge.kind === 'browser' && typeof window.showSaveFilePicker === 'function') {
      try {
        const opts = {
          suggestedName: suggested,
          types: [{ description: ext === '.txt' ? 'Text' : 'Markdown', accept: { 'text/plain': [ext] } }]
        };
        if (state.dirHandle) opts.startIn = state.dirHandle;
        const handle = await window.showSaveFilePicker(opts);
        const w = await handle.createWritable();
        await w.write(new Blob([doc.body], { type: 'text/plain;charset=utf-8' }));
        await w.close();
        doc.fileHandle = handle;
        doc.path = handle.name;
        doc.title = handle.name;
        markDirty(doc, false);
        doc.savedAt = Date.now();
        pushRecentName(doc);
        renderRecentsUI();
        renderFileList();
        bsStoreDoc(doc);
        vfsRegisterDoc(doc);
        docTitleText.textContent = doc.title;
        toast(t('toast.savedTo', { p: handle.name }));
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        /* سقط إلى التنزيل */
      }
    }

    /* سطح المكتب (تاوري أو بايوبفيفيو): مربع حوار الحفظ الأصلي ثم كتابة عبر الجسر */
    const pwReady = typeof window !== 'undefined' && window.pywebview && window.pywebview.api;
    if (Bridge.kind !== 'browser' || pwReady) {
      const startDir = doc.targetDir || state.saveDir;
      const startName = startDir ? joinDir(startDir, suggested) : suggested;
      const path = await Bridge.saveDialog(startName, ext);
      if (!path) return;
      const ok = await Bridge.writeFile(path, doc.body);
      if (!ok) { toast(t('toast.saveFail', { e: path })); return; }
      doc.path = path;
      doc.title = baseName(path);
      doc.savedAt = Date.now();
      markDirty(doc, false);
      renderFileList();
      renderFolderTree();
      docTitleText.textContent = doc.title;
      document.title = doc.title + ' — Quiet';
      if (state.desktop) { Bridge.noteOpen(path); Bridge.setTitle(doc.title); }
      pushRecentName(doc);
      renderRecentsUI();
      toast(t('toast.savedTo', { p: path }));
      return;
    }

    /* حفظ باسم: تظهر لوحة الحفظ لاختيار المسار من شجرة المجلدات */
    openSaveSheet(doc);
  }

  /* التنزيل + التسجيل في المجلد الافتراضي المختار (المتصفح) */
  function saveBrowserDownload(doc) {
    const suggested = suggestFileName(doc, doc.ext || '.md');
    downloadBlob(suggested, new Blob([doc.body], { type: 'text/plain;charset=utf-8' }));
    markDirty(doc, false);
    doc.savedAt = Date.now();
    pushRecentName(doc);
    renderFileList();
    renderRecentsUI();
    bsStoreDoc(doc);
    vfsRegisterDoc(doc);
    docTitleText.textContent = doc.title;
    toast(t('toast.savedDownload'));
  }

  async function saveActive() {
    if (typeof PDF !== 'undefined' && PDF.active) { toast(t('toast.pdfReadOnly')); return; }
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') { toast(t('toast.nothingToSave')); return; }
    /* المعاينة القابلة للتحرير: زامن ما كُتب في الورقة إلى المصدر قبل الحفظ */
    syncFromPaper(doc);
    /* الحفظ من داخل المحرر يبقى في المكان نفسه — بلا خروج ولا قفز لملف آخر */
    if (state.editing && editorArea.value !== doc.body) {
      doc.body = editorArea.value;
      markDirty(doc, true);
    }
    await saveTextDoc(doc);
  }

  async function saveActiveAs() {
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') { toast(t('toast.nothingToSave')); return; }
    syncFromPaper(doc);
    if (state.editing && editorArea.value !== doc.body) {
      doc.body = editorArea.value;
      markDirty(doc, true);
    }
    await saveTextDocAs(doc);
  }

  /* --- ملف جديد / إعادة تسمية / مجلد جديد --- */
  let modalAction = null; /* {type:'rename', oldPath, isDir} | {type:'newfolder', parentDir} | {type:'newfile', targetDir} */

  function openModal(kind, preset, action) {
    modalScrim.classList.add('is-open');
    const isConfirm = kind === 'confirm';
    modalTypeField.hidden = kind !== 'new';
    modalNameField.hidden = isConfirm;
    modalMsg.hidden = !(isConfirm && action && action.msg);
    if (isConfirm && action) modalMsg.textContent = action.msg;
    modalTitle.textContent = isConfirm ? t('modal.confirmDelete')
      : kind === 'new' ? t('modal.newTitle')
      : kind === 'rename' ? t('modal.renameTitle')
      : kind === 'newfolder' ? t('modal.newFolderTitle')
      : t('modal.saveAsTitle');
    modalOk.textContent = isConfirm ? t('modal.deleteYes')
      : kind === 'new' ? t('modal.ok') : t('modal.done');
    modalName.value = preset || '';
    modalName.setAttribute('dir', 'auto');
    modalScrim.setAttribute('data-kind', kind);
    modalAction = action || null;
    setTimeout(() => { if (!isConfirm) { modalName.focus(); modalName.select(); } }, 40);
  }
  function closeModal() {
    modalScrim.classList.remove('is-open');
    modalAction = null;
  }

  function modalChosenExt() {
    const active = modalTypeField.querySelector('.settings-opt.is-active');
    return active ? active.getAttribute('data-ext') : '.md';
  }

  function openNewFileModal(targetDir) {
    /* لوحة الإنشاء مع اختيار المسار من شجرة المجلدات */
    openNewFileSheet(targetDir);
  }

  function createNewFileIn(targetDir, name, ext) {
    docCounter++;
    const doc = {
      id: 'doc-new-' + docCounter,
      title: name,
      body: '',
      path: '',
      md: ext === '.md',
      ext: ext,
      targetDir: targetDir || '',
      renderMode: '',
      kind: 'text'
    };
    state.docs.push(doc);
    state.lastAddedId = doc.id;
    /* في المتصفح يظهر الملف داخل شجرة المجلدات فور إنشائه (المكتبة للكتب فقط) */
    if (FS.virtual) {
      vfsRegisterDoc(doc);
      /* وسّع سلسلة مجلدات المسار حتى يُرى الملف الجديد فورًا دون فتح يدوي */
      let d = targetDir || '';
      while (d) { openTreeDirs.add(d); d = treeParent(d); }
      renderFolderTree();
    }
    renderFileList();
    openDoc(doc.id);
    toast(t('toast.created'));
    pushRecentName(doc);
    renderRecentsUI();
  }

  /* متوافق مع الاستدعاءات القديمة — يؤكد اللوحة الحالية */
  function createNewFile() { confirmNfSheet(); }

  /* =====================================================
     FILE LOADING — المتصفح (أي ملف نصي + PDF)
     ===================================================== */
  function fileArrayBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error('read failed'));
      r.readAsArrayBuffer(file);
    });
  }

  async function loadFiles(files) {
    if (!files || !files.length) return;
    const list = Array.from(files);
    let loaded = 0, binary = 0, pdfs = 0;

    for (const file of list) {
      try {
        if (isPdfName(file.name) || (file.type === 'application/pdf')) {
          /* نفس الملف مفتوحًا مسبقًا (بعد تحديث الصفحة) — نستخدم نسخته بدل التكرار */
          const same = state.docs.find((d) => d.kind === 'pdf'
            && d.title === (file.name || 'document.pdf') && d.size === file.size);
          if (same) {
            same.bytes = await fileArrayBuffer(file);
            same.savedAt = Date.now();
            state.lastAddedId = same.id;
            pushRecentName(same);
            bsStoreDoc(same);
            pdfs++;
            continue;
          }
          docCounter++;
          const doc = {
            id: 'pdf-' + docCounter,
            title: file.name || 'document.pdf',
            path: '',
            kind: 'pdf',
            bytes: await fileArrayBuffer(file),
            size: file.size
          };
          doc.addedAt = Date.now();
          doc.savedAt = doc.addedAt;
          /* تُضاف الكتب إلى المكتبة وآخر الملفات تلقائيًا — بلا حوار سؤال */
          state.docs.push(doc);
          state.lastAddedId = doc.id;
          pushRecentName(doc);
          bsStoreDoc(doc);
          pdfs++;
          continue;
        }
        const buf = await fileArrayBuffer(file);
        const dec = decodeBytes(buf);
        if (!dec) { binary++; continue; }
        const nd = addBrowserDoc(file.name || 'Untitled', dec.text);
        pushRecentName(nd);
        bsStoreDoc(nd);
        /* ملف نصي = داخل شجرة المجلدات (الجذر) لا المكتبة */
        vfsRegisterDoc(nd);
        loaded++;
      } catch (e) {
        toast(t('toast.saveFail', { e: (file && file.name) || '?' }));
      }
    }

    const total = loaded + pdfs;
    if (total > 0) {
      renderFileList();
      renderRecentsUI();
      const last = state.lastAddedId ? state.docs.find((d) => d.id === state.lastAddedId) : null;
      if (last) openDoc(last.id);
      if (total === 1) toast(t('toast.loaded1'));
      else toast(t('toast.loadedN', { n: total }));
    }
    if (binary > 0) {
      toast(binary === 1 ? t('toast.binary1') : t('toast.binaryN', { n: binary }));
    }
  }

  /* --- سطح المكتب: مربع حوار النظام --- */
  async function openViaDesktop() {
    const recs = await Bridge.openDialog();
    if (recs === null) return false;
    if (!recs || !recs.length) return true;

    let loaded = 0, lastPdf = null;
    for (const r of recs) {
      if (!r) continue;
      if (r.error) { toast(r.error); continue; }
      /* تاوري يعيد isPdf (camelCase) و pywebview يعيد is_pdf — نقبل الاثنين */
      const rIsPdf = !!(r.is_pdf || r.isPdf);
      if (rIsPdf) {
        docCounter++;
        const doc = {
          id: 'p-' + hashPath(r.path),
          title: r.name || baseName(r.path),
          path: r.path,
          kind: 'pdf',
          size: r.size || 0
        };
        const existing = state.docs.find((d) => d.id === doc.id);
        if (existing) {
          Object.assign(existing, doc);
          delete existing.ephemeral;
          state.lastAddedId = existing.id;
        } else {
          state.docs.push(doc);
          state.lastAddedId = doc.id;
        }
        /* تُضاف الكتب إلى المكتبة وآخر الملفات تلقائيًا — بلا حوار سؤال */
        pushRecentName(doc);
        lastPdf = doc;
        loaded++;
      } else if (r.ok) {
        upsertDocFromRecord(r);
        loaded++;
      }
    }
    if (loaded > 0) {
      renderFileList();
      renderRecentsUI();
      const last = state.lastAddedId ? state.docs.find((d) => d.id === state.lastAddedId) : null;
      if (last) openDoc(last.id);
      toast(loaded === 1 ? t('toast.loaded1') : t('toast.loadedN', { n: loaded }));
    }
    return true;
  }

  async function openViaInput() {
    if (Bridge.kind !== 'browser') {
      const handled = await openViaDesktop();
      if (handled) return;
      fileInput.click();
      return;
    }
    /* بايوبفيفيو: الجسر جاهز → مربع حوار النظام الأصلي عبر open_dialog (أكثر موثوقية
       من File System Access API على أصول file:// التي يرفضها كروميوم) */
    if (window.pywebview && window.pywebview.api
        && typeof window.pywebview.api.open_dialog === 'function') {
      const handled = await openViaDesktop();
      if (handled) return;
      fileInput.click();
      return;
    }
    /* متصفح حديث: مقبض ملف قابل للكتابة (يُفعّل الحفظ في المكان) */
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        let loaded = 0, binary = 0;
        for (const handle of handles) {
          const file = await handle.getFile();
          if (isPdfName(file.name) || file.type === 'application/pdf') {
            docCounter++;
            const doc = {
              id: 'pdf-' + docCounter, title: file.name, path: '', kind: 'pdf',
              bytes: await fileArrayBuffer(file), size: file.size, fileHandle: handle
            };
            doc.addedAt = Date.now();
            doc.savedAt = doc.addedAt;
            /* تُضاف الكتب إلى المكتبة وآخر الملفات تلقائيًا — بلا حوار سؤال */
            state.docs.push(doc);
            state.lastAddedId = doc.id;
            pushRecentName(doc);
            bsStoreDoc(doc);
          } else {
            const buf = await fileArrayBuffer(file);
            const dec = decodeBytes(buf);
            if (!dec) { binary++; continue; }
            const doc = addBrowserDoc(file.name, dec.text);
            doc.fileHandle = handle;
            /* ملف نصي = ملف داخل شجرة المجلدات (الجذر) لا المكتبة */
            vfsRegisterDoc(doc);
          }
          loaded++;
        }
        if (loaded) {
          renderFileList();
          renderRecentsUI();
          const last = state.lastAddedId ? state.docs.find((d) => d.id === state.lastAddedId) : null;
          if (last) openDoc(last.id);
          toast(loaded === 1 ? t('toast.loaded1') : t('toast.loadedN', { n: loaded }));
        }
        if (binary > 0) {
          toast(binary === 1 ? t('toast.binary1') : t('toast.binaryN', { n: binary }));
        }
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        /* سقط إلى input العادي */
      }
    }
    fileInput.click();
  }

  /* زر «إضافة كتب» في رأس المكتبة: يفتح كتب PDF ويضيفها للمكتبة وآخر الملفات تلقائيًا */
  function pdfFilesInput() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = true;
    inp.accept = '.pdf,application/pdf';
    inp.hidden = true;
    inp.addEventListener('change', () => loadFiles(inp.files));
    return inp;
  }
  async function addBooksViaInput() {
    if (Bridge.kind !== 'browser') {
      const handled = await openViaDesktop();
      if (handled) return;
      pdfFilesInput().click();
      return;
    }
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types: [{ description: 'PDF books', accept: { 'application/pdf': ['.pdf'] } }]
        });
        let loaded = 0, lastId = '';
        for (const handle of handles) {
          const file = await handle.getFile();
          if (!isPdfName(file.name) && file.type !== 'application/pdf') continue;
          docCounter++;
          const doc = {
            id: 'pdf-' + docCounter, title: file.name, path: '', kind: 'pdf',
            bytes: await fileArrayBuffer(file), size: file.size, fileHandle: handle
          };
          doc.addedAt = Date.now();
          doc.savedAt = doc.addedAt;
          state.docs.push(doc);
          state.lastAddedId = doc.id;
          lastId = doc.id;
          pushRecentName(doc);
          bsStoreDoc(doc);
          loaded++;
        }
        if (loaded) {
          renderFileList();
          renderRecentsUI();
          toast(t('toast.addedLib'));
          if (lastId) openDoc(lastId);
        }
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    pdfFilesInput().click();
  }

  /* =====================================================
     BROWSER STORE — حفظ دائم في المتصفح (IndexedDB)
     يبقي آخر الملفات والمكتبة بعد تحديث الصفحة
     ===================================================== */
  let bsDb = null;
  const BS_MAX = 25 * 1024 * 1024; /* 25MB لكل ملف */

  async function bsOpen() {
    if (bsDb) return bsDb;
    if (Bridge.kind !== 'browser' || !window.indexedDB) return null;
    bsDb = await new Promise((res) => {
      let rq;
      try { rq = indexedDB.open('quiet-reader', 1); }
      catch (e) { res(null); return; }
      rq.onupgradeneeded = () => {
        try { rq.result.createObjectStore('files', { keyPath: 'id' }); } catch (e) {}
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    });
    return bsDb;
  }

  async function bsPut(rec) {
    const db = await bsOpen();
    if (!db) return;
    try {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(rec);
    } catch (e) { /* التخزين ممتلئ أو مقفل */ }
  }

  async function bsDel(id) {
    const db = await bsOpen();
    if (!db) return;
    try {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').delete(id);
    } catch (e) {}
  }

  async function bsAll() {
    const db = await bsOpen();
    if (!db) return [];
    return new Promise((res) => {
      try {
        const rq = db.transaction('files').objectStore('files').getAll();
        rq.onsuccess = () => res(rq.result || []);
        rq.onerror = () => res([]);
      } catch (e) { res([]); }
    });
  }

  async function bsStoreDoc(doc) {
    if (Bridge.kind !== 'browser' || !doc) return;
    try {
      const rec = {
        id: doc.id, title: doc.title, kind: doc.kind,
        ext: doc.ext || '', md: !!doc.md, path: doc.path || '',
        savedAt: doc.savedAt || Date.now(), size: doc.size || 0
      };
      if (doc.kind === 'text') {
        rec.body = doc.body || '';
        await bsPut(rec);
      } else {
        let bytes = null;
        try { bytes = await getDocBytes(doc); } catch (e) { bytes = null; }
        if (!bytes || bytes.byteLength > BS_MAX) return;
        rec.bytes = bytes;
        await bsPut(rec);
      }
    } catch (e) { /* لا شيء */ }
  }

  async function bsLoadAll() {
    const recs = await bsAll();
    if (!recs.length) return;
    recs.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    for (const r of recs) {
      if (state.docs.find((d) => d.id === r.id)) continue;
      const doc = {
        id: r.id, title: r.title, kind: r.kind || 'text',
        ext: r.ext, md: !!r.md, path: r.path || '',
        savedAt: r.savedAt, addedAt: r.savedAt, size: r.size || 0,
        body: r.body || ''
      };
      if (r.bytes) doc.bytes = r.bytes;
      state.docs.push(doc);
      recentsCache.push({ title: doc.title, id: doc.id, path: doc.path || '' });
    }
    docCounter = Math.max(docCounter, state.docs.length);
    state.lastAddedId = recs[0] && recs[0].id;
    /* ترحيل: الملفات النصية القديمة تُسجَّل في شجرة المجلدات (المكتبة للكتب فقط) */
    let migrated = false;
    state.docs.forEach((d) => {
      const p = treeJoin(d.targetDir || '', d.title || suggestFileName(d, d.ext || '.md'));
      if (d.kind !== 'pdf' && FS.virtual && !FS.files[p]) {
        FS.registerFile(p, d.id, (d.body || '').length);
        migrated = true;
      }
    });
    if (migrated) renderFolderTree();
  }

  /* =====================================================
     الحذف الفعلي — من القائمة ومن القرص/التخزين
     ===================================================== */
  function deleteDocUI(doc) {
    if (!doc) return;
    const onDisk = !!(doc.path && Bridge.kind !== 'browser');
    openModal('confirm', '', {
      type: 'confirm',
      msg: t(onDisk ? 'toast.deleteDisk' : 'toast.deleteMem', { name: doc.title }),
      yes: async () => {
        if (onDisk) {
          const ok = await Bridge.deletePath(doc.path);
          if (!ok) toast(t('toast.cannotOpen'));
          renderFolderTree();
        }
        if (Bridge.kind === 'browser') await bsDel(doc.id);
        recentsCache = recentsCache.filter((r) => r.id !== doc.id);
        removeDoc(doc.id);
        renderRecentsUI();
        toast(t('toast.deleted'));
      }
    });
  }

  function deleteRecentEntry(r) {
    const doc = state.docs.find((d) => d.id === r.id);
    if (doc) { deleteDocUI(doc); return; }
    const onDisk = !!(r.path && Bridge.kind !== 'browser');
    openModal('confirm', '', {
      type: 'confirm',
      msg: t(onDisk ? 'toast.deleteDisk' : 'toast.deleteMem', { name: r.title }),
      yes: async () => {
        if (onDisk) {
          const ok = await Bridge.deletePath(r.path);
          if (!ok) toast(t('toast.cannotOpen'));
          renderFolderTree();
        }
        recentsCache = recentsCache.filter((x) => !(x.id === r.id && x.path === r.path));
        renderRecentsUI();
        toast(t('toast.deleted'));
      }
    });
  }

  /* =====================================================
     MY FOLDER — شجرة مجلد الحفظ (سطح المكتب)
     إنشاء مجلدات، إعادة تسمية، إنشاء ملفات داخل مجلد،
     والنقر على أي ملف يفتحه في الواجهة مباشرة.
     ===================================================== */
  const openTreeDirs = new Set(); /* المجلدات الموسعة حاليًا — تُحفظ وتُستعاد من التفضيلات */

  /* استعادة المجلدات المفتوحة من التفضيلات عند بدء التشغيل */
  function restoreTreeOpen(arr) {
    if (!Array.isArray(arr)) return;
    arr.forEach((p) => { if (typeof p === 'string' && p) openTreeDirs.add(p); });
  }

  function treeJoin(dir, name) {
    if (!dir) return name;
    const sep = dir.includes('\\') || /^[A-Za-z]:/.test(dir) ? '\\' : '/';
    return dir.replace(/[\\/]+$/, '') + sep + name;
  }

  function treeParent(path) {
    const norm = path.replace(/[\\/]+$/, '');
    const idx = Math.max(norm.lastIndexOf('/'), norm.lastIndexOf('\\'));
    return idx > 0 ? norm.slice(0, idx) : '';
  }

  function treeIcon(kind) {
    if (kind === 'pdf') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9l-6-6z"></path><path d="M13 3v6h6"></path><path d="M9.5 15.5h5"></path></svg>';
    if (kind === 'md') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9l-6-6z"></path><path d="M13 3v6h6"></path><path d="m7.5 15 2 2 4-4"></path></svg>';
    if (kind === 'dir') return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v7A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"></path></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9l-6-6z"></path><path d="M13 3v6h6"></path><path d="M9.5 14h5M9.5 17h3"></path></svg>';
  }

  function buildRowBtn(cls, titleKey, svg) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn icon-btn--xs ' + cls;
    b.setAttribute('title', t(titleKey));
    b.setAttribute('aria-label', t(titleKey));
    b.innerHTML = svg;
    return b;
  }

  /* =====================================================
     FS — طبقة موحّدة للملفات:
     سطح المكتب → مجلدات القرص الحقيقية عبر Bridge
     المتصفح → مجلدات افتراضية محفوظة في localStorage (تبقى بعد التحديث)
     ===================================================== */
  const FS = {
    get virtual() { return Bridge.kind === 'browser'; },
    dirs: [''],   /* مسارات المجلدات الافتراضية — '' هو الجذر */
    files: {},    /* path -> {name, docId, size, ts} */
    loaded: false,

    load() {
      if (!this.virtual || this.loaded) return;
      this.loaded = true;
      try {
        const raw = localStorage.getItem('quiet-reader:vfs');
        if (raw) {
          const d = JSON.parse(raw);
          if (Array.isArray(d.dirs)) this.dirs = d.dirs.filter((x) => typeof x === 'string' && x !== '');
          if (d.files && typeof d.files === 'object') this.files = d.files;
        }
      } catch (e) { /* تالف — ابدأ من جديد */ }
      if (this.dirs.indexOf('') === -1) this.dirs.unshift('');
    },
    save() {
      if (!this.virtual) return;
      try { localStorage.setItem('quiet-reader:vfs', JSON.stringify({ dirs: this.dirs, files: this.files })); } catch (e) {}
    },

    listDir(path) {
      this.load();
      if (!this.virtual) return Bridge.listDir(path);
      const out = [];
      const prefix = path ? path + '/' : '';
      const seen = new Set();
      for (const d of this.dirs) {
        if (!d || d === path) continue;
        if (prefix && !d.startsWith(prefix)) continue;
        const name = d.slice(prefix.length).split('/')[0];
        if (!name) continue;
        const full = prefix + name;
        if (!seen.has(full)) { seen.add(full); out.push({ name: name, isDir: true, size: null }); }
      }
      for (const p in this.files) {
        if (prefix && !p.startsWith(prefix)) continue;
        const rest = p.slice(prefix.length);
        if (!rest || rest.indexOf('/') !== -1) continue;
        const f = this.files[p] || {};
        out.push({ name: f.name || rest, isDir: false, size: f.size || 0, docId: f.docId || '' });
      }
      out.sort((a, b) => a.name.localeCompare(b.name));
      return out;
    },

    async createDir(path) {
      if (!this.virtual) return await Bridge.createDir(path);
      this.load();
      const parts = String(path).split('/').filter(Boolean);
      if (!parts.length) return false;
      let cur = '';
      let changed = false;
      for (const part of parts) {
        cur = cur ? cur + '/' + part : part;
        if (this.dirs.indexOf(cur) === -1) { this.dirs.push(cur); changed = true; }
      }
      if (changed) this.save();
      return true;
    },

    async renamePath(oldPath, newPath) {
      if (!this.virtual) return await Bridge.renamePath(oldPath, newPath);
      this.load();
      if (!oldPath || !newPath || oldPath === newPath) return false;
      if (this.dirs.indexOf(oldPath) !== -1) {
        if (this.dirs.indexOf(newPath) !== -1) return false;
        const prefix = oldPath + '/';
        this.dirs = this.dirs.map((d) => {
          if (d === oldPath) return newPath;
          if (d.startsWith(prefix)) return newPath + '/' + d.slice(prefix.length);
          return d;
        });
        const moved = {};
        for (const p in this.files) {
          if (p === oldPath) moved[newPath] = this.files[p];
          else if (p.startsWith(prefix)) moved[newPath + '/' + p.slice(prefix.length)] = this.files[p];
          else moved[p] = this.files[p];
        }
        this.files = moved;
        this.save();
        return true;
      }
      if (this.files[oldPath] && !this.files[newPath]) {
        this.files[newPath] = this.files[oldPath];
        this.files[newPath].name = baseName(newPath);
        delete this.files[oldPath];
        this.save();
        return true;
      }
      return false;
    },

    async deletePath(path) {
      if (!this.virtual) return await Bridge.deletePath(path);
      this.load();
      const prefix = path + '/';
      let changed = false;
      const before = this.dirs.length;
      this.dirs = this.dirs.filter((d) => d !== path && !d.startsWith(prefix));
      if (before !== this.dirs.length) changed = true;
      for (const p in this.files) {
        if (p === path || p.startsWith(prefix)) {
          const f = this.files[p];
          if (f && f.docId) { try { await bsDel(f.docId); } catch (e) {} }
          delete this.files[p];
          changed = true;
        }
      }
      if (changed) this.save();
      return changed;
    },

    registerFile(path, docId, size) {
      if (!this.virtual || !path) return;
      this.load();
      this.files[path] = { name: baseName(path), docId: docId || '', size: size || 0, ts: Date.now() };
      this.save();
    }
  };

  function openVfsFile(entry) {
    const doc = entry && entry.docId ? state.docs.find((d) => d.id === entry.docId) : null;
    if (!doc) { toast(t('toast.cannotOpen')); return; }
    openDoc(doc.id);
  }

  function buildDirRow(path, entry) {
    const row = document.createElement('div');
    row.className = 'tree-row is-dir' + (openTreeDirs.has(path) ? ' is-open' : '');
    row.setAttribute('dir', 'auto');
    row.setAttribute('data-path', path);
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-expanded', openTreeDirs.has(path) ? 'true' : 'false');
    /* سهم الفتح قبل أيقونة المجلد — يدور عند التوسيع */
    row.innerHTML = '<svg class="tree-row__chev" viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 6 15 12 9 18"></polyline></svg>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' + treeIconInner('dir') + '</svg>';
    const name = document.createElement('span');
    name.className = 'tree-row__name';
    name.textContent = entry.name;
    row.appendChild(name);
    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.className = 'tree-row__rename';
    row.appendChild(renameInput);

    /* أزرار تظهر عند المرور: تسمية + ملف جديد + مجلد جديد داخل هذا المجلد + حذف */
    const btnRename = buildRowBtn('row-rename', 'modal.renameTitle', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 1.2-4.2L16.7 4.3a2 2 0 0 1 2.9 2.9L8.2 18.8 4 20z"></path></svg>');
    const btnNewFile = buildRowBtn('row-newfile', 'newfile', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5z"></path><path d="M13.5 4V9.5H19"></path><path d="M12 12.5v5M9.5 15h5"></path></svg>');
    const btnNewDir = buildRowBtn('row-newdir', 'side.newFolder', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v7A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"></path><path d="M12 10.5v5M9.5 13h5"></path></svg>');
    row.appendChild(btnRename);
    row.appendChild(btnNewFile);
    row.appendChild(btnNewDir);
    const btnDelete = buildRowBtn('row-delete', 'aria.deleteTitle', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>');
    row.appendChild(btnDelete);
    btnDelete.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTreePath(path, entry.name);
    });
    btnNewDir.addEventListener('click', (e) => {
      e.stopPropagation();
      openNewFolderModal(path);
    });
    btnNewFile.addEventListener('click', (e) => {
      e.stopPropagation();
      openNewFileModal(path);
    });

    const children = document.createElement('div');
    children.className = 'tree-children' + (openTreeDirs.has(path) ? ' is-open' : '');

    row.addEventListener('click', async (e) => {
      if (e.target.closest('.icon-btn') || e.target.closest('.tree-row__rename') || row.classList.contains('renaming')) return;
      const expanded = children.classList.toggle('is-open');
      row.classList.toggle('is-open', expanded);
      row.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      if (expanded) {
        if (!children.dataset.loaded) {
          children.dataset.loaded = '1';
          await fillTreeChildren(children, path);
        }
        openTreeDirs.add(path);
      } else {
        openTreeDirs.delete(path);
      }
      /* حالة الفتح/الغلق تُحفظ — تبقى عبر التنقل وبعد إعادة تشغيل البرنامج */
      savePrefsDebounced();
    });

    btnRename.addEventListener('click', (e) => {
      e.stopPropagation();
      startInlineRename(row, () => entry.name, async (newName) => {
        const np = treeJoin(treeParent(path), newName);
        const ok = await FS.renamePath(path, np);
        toast(ok ? t('toast.renamed') : t('toast.cannotOpen'));
        if (ok) {
          /* انقل حالة الفتح المفتوح إلى المسار الجديد (المجلد وكل أبنائه) */
          const prefix = path + '/';
          const remapped = new Set();
          openTreeDirs.forEach((d) => {
            if (d === path) remapped.add(np);
            else if (d.startsWith(prefix)) remapped.add(np + d.slice(prefix.length));
            else remapped.add(d);
          });
          openTreeDirs.clear();
          remapped.forEach((d) => openTreeDirs.add(d));
          renderFolderTree();
        }
      });
    });

    const wrap = document.createElement('div');
    wrap.appendChild(row);
    wrap.appendChild(children);
    /* المجلد كان مفتوحًا في الرندر السابق: حمّل أبناءه فورًا — وإلا بدا فارغًا
       بعد إنشاء مجلد/ملف داخله (العقدة مفتوحة والمحتوى غير محمّل) */
    if (openTreeDirs.has(path) && !children.dataset.loaded) {
      children.dataset.loaded = '1';
      fillTreeChildren(children, path);
    }
    return wrap;
  }

  function treeIconInner(kind) {
    if (kind === 'pdf' || kind === 'md' || kind === 'txt') {
      return '<path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9l-6-6z"></path><path d="M13 3v6h6"></path>';
    }
    return '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v7A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"></path>';
  }

  function buildFileRow(path, entry) {
    const kind = isMarkdownName(entry.name) ? 'md' : isPdfName(entry.name) ? 'pdf' : 'txt';
    const docId = entry.docId || (!FS.virtual ? 'p-' + hashPath(path) : '');
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'tree-row' + (docId && docId === state.activeId ? ' is-active' : '');
    row.setAttribute('dir', 'auto');
    row.setAttribute('data-path', path);
    row.setAttribute('dir', 'auto');
    row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + treeIconInner(kind) + '</svg>';
    const name = document.createElement('span');
    name.className = 'tree-row__name';
    name.textContent = entry.name;
    row.appendChild(name);
    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.className = 'tree-row__rename';
    row.appendChild(renameInput);
    const meta = document.createElement('span');
    meta.className = 'tree-row__meta';
    if (entry.size) meta.textContent = fmtCount(Math.max(1, Math.round(entry.size / 1024))) + 'K';
    row.appendChild(meta);

    /* زر التعديل (أزرق) ثم زر الحذف (أحمر) — ظاهران دائمًا */
    const btnRename = buildRowBtn('row-rename', 'modal.renameTitle', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 1.2-4.2L16.7 4.3a2 2 0 0 1 2.9 2.9L8.2 18.8 4 20z"></path></svg>');
    row.appendChild(btnRename);
    const btnDelete = buildRowBtn('row-delete', 'aria.deleteTitle', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>');
    row.appendChild(btnDelete);

    row.addEventListener('click', (e) => {
      if (e.target.closest('.icon-btn') || e.target.closest('.tree-row__rename') || row.classList.contains('renaming')) return;
      if (FS.virtual) openVfsFile(entry);
      else openLocalPath(path);
    });
    btnDelete.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTreePath(path, entry.name, docId);
    });
    btnRename.addEventListener('click', (e) => {
      e.stopPropagation();
      startInlineRename(row, () => entry.name, async (newName) => {
        const np = treeJoin(treeParent(path), newName);
        const ok = await FS.renamePath(path, np);
        toast(ok ? t('toast.renamed') : t('toast.cannotOpen'));
        if (ok && FS.virtual && docId) {
          const doc = state.docs.find((d) => d.id === docId);
          if (doc) {
            doc.title = newName;
            bsStoreDoc(doc);
            renderFileList();
          }
        }
        if (ok) renderFolderTree();
      });
    });
    return row;
  }

  function startInlineRename(row, getName, onDone) {
    const nameEl = row.querySelector('.tree-row__name');
    const current = getName();
    const input = row.querySelector('.tree-row__rename');
    if (!input) return;
    row.classList.add('renaming');
    input.value = current;
    input.setAttribute('dir', 'auto');
    setTimeout(() => { input.focus(); input.select(); }, 20);
    const finish = async (commit) => {
      row.classList.remove('renaming');
      input.removeEventListener('keydown', onKey);
      if (!commit) return;
      const newName = input.value.trim();
      if (!newName || newName === current) return;
      await onDone(newName);
    };
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    };
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', () => finish(true));
  }

  async function fillTreeChildren(container, dirPath, preloaded) {
    let entries = preloaded || null;
    if (!entries) {
      try { entries = await FS.listDir(dirPath); } catch (e) { entries = null; }
    }
    container.replaceChildren();
    if (!entries || !entries.length) {
      const e = document.createElement('div');
      e.className = 'folder-empty';
      e.textContent = t('side.emptyFolder');
      container.appendChild(e);
      return;
    }
    /* نصية وبرمجية فقط: استبعاد الصور والثنائية وكل ما لا يمكن تحريره */
    const dirs = entries.filter((x) => x.isDir).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter((x) => !x.isDir && isEditableName(x.name)).sort((a, b) => a.name.localeCompare(b.name));
    dirs.forEach((d) => {
      const p = treeJoin(dirPath, d.name);
      container.appendChild(buildDirRow(p, d));
    });
    files.forEach((f) => {
      const p = treeJoin(dirPath, f.name);
      container.appendChild(buildFileRow(p, f));
    });
  }

  function deleteTreePath(path, name, docId) {
    openModal('confirm', '', {
      type: 'confirm',
      msg: t(FS.virtual ? 'toast.deleteMem' : 'toast.deleteDisk', { name: name }),
      yes: async () => {
        const ok = await FS.deletePath(path);
        if (ok && docId) {
          /* أزل الملف المحذوف أيضًا من المكتبة وآخر الملفات */
          const doc = state.docs.find((d) => d.id === docId);
          if (doc) {
            recentsCache = recentsCache.filter((r) => r.id !== docId);
            removeDoc(docId);
          }
        }
        toast(ok ? t('toast.deleted') : t('toast.cannotOpen'));
        renderFolderTree();
        renderRecentsUI();
      }
    });
  }

  /* حارس سباق الرندر: كان الاستدعاءان المتتاليان يضيفان الجذر مرتين (تكرار المجلد الرئيسي) */
  let treeRenderSeq = 0;
  async function renderFolderTree() {
    const seq = ++treeRenderSeq;
    if (!folderTreeEl) return;
    folderTreeEl.replaceChildren();
    FS.load();

    const rootPath = FS.virtual ? '' : state.saveDir;
    const folderCountEl = $('folderCount');
    if (!FS.virtual && !state.saveDir) {
      /* لا مجلد رئيسي بعد: حالة فارغة قصيرة مع زر اختيار */
      if (folderCountEl) folderCountEl.textContent = '0';
      const empty = document.createElement('div');
      empty.className = 'tree-empty';
      const msg = document.createElement('span');
      msg.textContent = t('side.noFolderShort');
      empty.appendChild(msg);
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'nf-btn-primary tree-empty__btn';
      pick.textContent = t('set.pickDir');
      pick.addEventListener('click', () => chooseSaveDir());
      empty.appendChild(pick);
      folderTreeEl.appendChild(empty);
      return;
    }

    /* قائمة الجذر مرة واحدة — للعرض وللعدّاد */
    let rootEntries = null;
    try { rootEntries = await FS.listDir(rootPath); } catch (e) { rootEntries = null; }
    /* بدأ رندر أحدث أثناء الانتظار — لا تضف شيئًا (كان يكرر المجلد الجذري أسفل الشجرة) */
    if (seq !== treeRenderSeq) return;
    if (folderCountEl) folderCountEl.textContent = String(rootEntries ? rootEntries.filter((x) => x.isDir || isEditableName(x.name)).length : 0);

    /* عقدة الجذر أولًا: المجلد الرئيسي وتحته المجلدات ثم الملفات */
    const root = document.createElement('div');
    root.className = 'tree-root';
    root.setAttribute('dir', 'auto');
    root.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v7A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"></path><path d="M3.5 10h17"></path></svg>';
    const rootName = document.createElement('span');
    rootName.className = 'tree-root__name';
    rootName.textContent = FS.virtual
      ? (state.vfsRootLabel || t('side.myFolder'))
      : (baseName(state.saveDir) || state.saveDir);
    root.appendChild(rootName);
    /* أزرار احترافية بأيقونات مميزة: مجلد جديد (+ داخل مجلد) وملف جديد (ورقة+) */
    root.appendChild(buildRowBtn('row-newdir', 'side.newFolder', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8A1.5 1.5 0 0 1 20.5 10v7A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"></path><path d="M12 10.5v5M9.5 13h5"></path></svg>')).addEventListener('click', (e) => {
      e.stopPropagation();
      openNewFolderModal(rootPath);
    });
    root.appendChild(buildRowBtn('row-newfile', 'newfile', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9.5z"></path><path d="M13.5 4V9.5H19"></path><path d="M12 12.5v5M9.5 15h5"></path></svg>')).addEventListener('click', (e) => {
      e.stopPropagation();
      openNewFileModal(rootPath);
    });
    const children = document.createElement('div');
    children.className = 'tree-children-root';
    folderTreeEl.appendChild(root);
    folderTreeEl.appendChild(children);
    await fillTreeChildren(children, rootPath, rootEntries);
    markTreeActive();
  }

  /* تمييز صف الملف المفتوح حاليًا داخل الشجرة (مثل .tree-node.active في التصميم المعتمد) */
  function markTreeActive() {
    if (!folderTreeEl) return;
    folderTreeEl.querySelectorAll('.tree-row.is-active').forEach((r) => r.classList.remove('is-active'));
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') return;
    let path = doc.path || '';
    if (!path && FS.virtual) {
      for (const p in FS.files) {
        if (FS.files[p] && FS.files[p].docId === doc.id) { path = p; break; }
      }
    }
    if (!path) return;
    folderTreeEl.querySelectorAll('.tree-row[data-path]').forEach((r) => {
      if (r.getAttribute('data-path') === path) r.classList.add('is-active');
    });
  }

  async function openLocalPath(path) {
    try {
      if (isPdfName(path)) {
        const id = 'p-' + hashPath(path);
        let doc = state.docs.find((d) => d.id === id);
        if (!doc) {
          doc = { id: id, title: baseName(path), path: path, kind: 'pdf', size: 0 };
          state.docs.push(doc);
        } else {
          doc.path = path;
        }
        doc.addedAt = Date.now();
        doc.savedAt = doc.addedAt;
        state.lastAddedId = doc.id;
        pushRecentName(doc);
        renderFileList();
        openDoc(doc.id);
        if (state.desktop) Bridge.noteOpen(path);
        return;
      }
      const recs = await Bridge.readPaths([path]);
      const rec = recs && recs[0];
      if (rec && rec.ok) {
        const d = upsertDocFromRecord(rec);
        d.savedAt = Date.now();
        pushRecentName(d);
        renderFileList();
        openDoc(d.id);
        if (state.desktop) Bridge.noteOpen(path);
      } else {
        toast(t('toast.cannotOpen'));
      }
    } catch (e) {
      toast(t('toast.cannotOpen'));
    }
  }

  function openNewFolderModal(parentDir) {
    /* يعمل في المتصفح (مجلدات افتراضية) وفي سطح المكتب (قرص حقيقي) */
    if (!FS.virtual && !parentDir) { toast(t('side.noFolder')); return; }
    openModal('newfolder', '', { type: 'newfolder', parentDir: parentDir || '' });
  }

  async function handleModalAction(name) {
    const act = modalAction;
    if (!act) return false;
    if (act.type === 'newfolder') {
      if (!name) return false;
      const np = treeJoin(act.parentDir, name);
      const ok = await FS.createDir(np);
      toast(ok ? t('toast.folderCreated') : t('toast.cannotOpen'));
      if (ok) {
        openTreeDirs.add(act.parentDir);
        renderFolderTree();
      }
      return true;
    }
    if (act.type === 'confirm') {
      if (typeof act.yes === 'function') await act.yes();
      return true;
    }
    if (act.type === 'rename') {
      const np = treeJoin(treeParent(act.oldPath), name);
      const ok = await FS.renamePath(act.oldPath, np);
      toast(ok ? t('toast.renamed') : t('toast.cannotOpen'));
      if (ok) renderFolderTree();
      return true;
    }
    return false;
  }

  /* استرجاع أحدث الملفات عند الإقلاع في سطح المكتب */
  async function bootNative() {
    state.desktop = true;
    try {
      const raw = Bridge.kind === 'tauri'
        ? await Bridge.invokeTauri('get_state', {})
        : await (async () => { const api = await Bridge.pwApi(); return api ? await api.get_state() : ''; })();
      if (raw) {
        let saved = null;
        try { saved = JSON.parse(raw); } catch (e) { saved = null; }
        applySaved(saved);
        applyLanguage();
        applyTheme(state.theme, false);
        applyFontFamily();
        applyLineHeight();
        applyTextWidth();
        applyFontSize(false);
        applySidebar(false);
        updateSaveDirUI();
        renderFolderTree();
        const cur = currentDoc();
        if (cur && cur.kind !== 'pdf') applyDirection(cur);
        renderFileList();
        renderDoc();
      }
    } catch (e) { /* الإعدادات الافتراضية */ }
    renderFolderTree();

    try {
      const recents = await Bridge.getRecents();
      if (Array.isArray(recents) && recents.length) {
        const items = await Bridge.readPaths(recents.map((r) => r.path));
        let firstPath = '';
        let restoredPdf = false;
        for (const it of items) {
          if (!it || !it.path) continue;
          if (it.ok) {
            upsertDocFromRecord(it);
            if (!firstPath) firstPath = it.path;
          } else if ((it.is_pdf || it.isPdf) && isPdfName(it.path)) {
            /* كتب PDF لا تُقرأ كنص: تُعاد إلى المكتبة من مسارها مباشرة */
            const id = 'p-' + hashPath(it.path);
            if (!state.docs.find((d) => d.id === id)) {
              state.docs.push({
                id: id, title: baseName(it.path), path: it.path,
                kind: 'pdf', size: it.size || 0
              });
            }
            restoredPdf = true;
          }
        }
        if (restoredPdf) renderFileList();
        recentsCache = recents.slice(0, RECENTS_MAX).map((r) => ({ title: r.name || baseName(r.path), id: 'p-' + hashPath(r.path), path: r.path }));
        renderRecentsUI();
        renderFileList();
        if (firstPath) {
          const d = state.docs.find((x) => x.path === firstPath);
          /* الملف الضخم لا يُفتح تلقائيًا عند الإقلاع — كان يجمد التطبيق في كل تشغيل */
          if (d && (d.body || '').length <= HUGE_FILE) openDoc(d.id);
        }
      }
    } catch (e) { /* لا جسر — تبقى النماذج */ }
  }
