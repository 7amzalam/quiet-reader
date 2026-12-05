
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

  async function chooseSaveDir() {
    /* المتصفح الحديث: مربع حوار مجلد حقيقي (بدون مسار) */
    if (Bridge.kind === 'browser') {
      if (typeof window.showDirectoryPicker !== 'function') {
        toast(t('toast.dirBrowser'));
        return;
      }
      try {
        const handle = await window.showDirectoryPicker();
        state.dirHandle = handle;
        state.saveDir = handle.name;
        savePrefs();
        updateSaveDirUI();
        renderFolderTree();
        toast(t('toast.dirSaved', { p: handle.name }));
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
    /* preventScroll: لا يُسحب التمرير إلى أعلى عند دخول المحرر — حفاظًا على موضع القراءة */
    setTimeout(() => { autoGrowEditor(); editorArea.focus({ preventScroll: true }); }, 30);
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
    /* height:auto ينكشف المستند لحظة واحدة فيحشر التمرير إلى أعلى —
       احفظ موضع القراءة وأعده بعد ضبط الارتفاع النهائي */
    const keepY = window.scrollY;
    editorArea.style.height = 'auto';
    editorArea.style.height = (editorArea.scrollHeight + 2) + 'px';
    if (Math.abs(window.scrollY - keepY) > 1) window.scrollTo(0, keepY);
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
    /* توحيد منطق دمج المسارات — التنفيذ الوحيد في treeJoin */
    return treeJoin(dir, name);
  }

  function downloadBlob(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }

  async function saveTextDoc(doc, opts) {
    const auto = !!(opts && opts.auto);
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
        clearSnapshotIf(doc);
        pushRecentName(doc);
        renderFileList();
        renderRecentsUI();
        bsStoreDoc(doc);
        vfsRegisterDoc(doc);
        if (!auto) toast(t('toast.saved'));
        return;
      } catch (e) { /* سقط إلى الطرق الأخرى */ }
    }

    if (Bridge.kind === 'browser') {
      downloadBlob(suggestFileName(doc, doc.ext || '.md'), new Blob([doc.body], { type: 'text/plain;charset=utf-8' }));
      markDirty(doc, false);
      doc.savedAt = Date.now();
      clearSnapshotIf(doc);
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
      clearSnapshotIf(doc);
      pushRecentName(doc);
      renderFileList();
      renderRecentsUI();
      /* تحديث فوري للشجرة: الملف الجديد على القرص يظهر تحت مجلده دون إعادة تشغيل */
      if (treeParent(doc.path)) {
        openTreeDirs.add(treeParent(doc.path));
        renderFolderTree();
      }
      toast(auto ? t('toast.autosaved') : t('toast.savedTo', { p: doc.path }));
    } else {
      /* رسالة فشل واضحة: السبب الفعلي من الطبقة الخلفية إن وُجد */
      const why = await Bridge.lastError();
      toast(t('toast.saveFail', { e: why || doc.path }));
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
        clearSnapshotIf(doc);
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

    if (Bridge.kind !== 'browser') {
      const startDir = doc.targetDir || state.saveDir;
      const startName = startDir ? joinDir(startDir, suggested) : suggested;
      const path = await Bridge.saveDialog(startName, ext);
      if (!path) return;
      const ok = await Bridge.writeFile(path, doc.body);
      if (!ok) {
        /* سبب الفشل الفعلي من الطبقة الخلفية بدل رسالة عامة */
        const why = await Bridge.lastError();
        toast(t('toast.saveFail', { e: why || path }));
        return;
      }
      doc.path = path;
      doc.title = baseName(path);
      doc.savedAt = Date.now();
      clearSnapshotIf(doc);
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
    clearSnapshotIf(doc);
    pushRecentName(doc);
    renderFileList();
    renderRecentsUI();
    bsStoreDoc(doc);
    vfsRegisterDoc(doc);
    docTitleText.textContent = doc.title;
    toast(t('toast.savedDownload'));
  }

  /* =====================================================
     الحفظ التلقائي المؤجل + كاش الطوارئ المتزامن
     - scheduleAutosave: من مستمعي الكتابة — بعد سكون ~2.2 ثانية يزامن المحرر
       (إضافة/تعديل/حذف) مع المستند الفعلي ويحفظ في مكانه بلا حوارات ولا تنزيل.
     - snapshotNow: كاش متزامن في localStorage يُكتب بعد كل تعديل وفورًا عند
       الإخفاء/الإغلاق — لو ماتت العملية قبل إتمام الكتابة لا يضيع شيء.
     - restoreSnapshot: عند الإقلاع، إن كان الكاش أحدث من القرص يُستعاد ويُعلَّم متسخًا.
     ===================================================== */
  const AUTO_SAVE_DELAY = 2200;
  const SNAP_KEY = 'quiet-reader:autosnap';
  const SNAP_MAX_CHARS = 3000000; /* فوق ذلك يستبعد الكاش الملف الضخم (حارس الحجم) */
  let autoSaveTimer = null;
  let snapTimer = null;

  /* المزامنة الدقيقة من كل واجهات الكتابة إلى المستند الفعلي */
  function pullEditorInto(doc) {
    if (!doc || doc.kind === 'pdf') return doc;
    /* وضع المعاينة القابلة للتحرير: زامن الورقة إلى ماركداون المصدر أولًا */
    syncFromPaper(doc);
    /* وضع المحرر النصي: اسحب النص الحالي كما هو — إضافة/تعديل/حذف كلها قيمة واحدة */
    if (state.editing && doc.id === state.activeId && editorArea.value !== doc.body) {
      doc.body = editorArea.value;
      markDirty(doc, true);
    }
    return doc;
  }

  function clearAutoTimers() {
    if (autoSaveTimer) { clearTimeout(autoSaveTimer); autoSaveTimer = null; }
    if (snapTimer) { clearTimeout(snapTimer); snapTimer = null; }
  }

  function scheduleAutosave() {
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => { autoSaveTimer = null; autoSaveActive(); }, AUTO_SAVE_DELAY);
  }

  function scheduleSnapshot() {
    if (snapTimer) clearTimeout(snapTimer);
    snapTimer = setTimeout(() => { snapTimer = null; snapshotNow(); }, 400);
  }

  /* كاش الطوارئ — متزامن (localStorage) يعمل حتى لحظة إغلاق النافذة */
  function snapshotNow(doc) {
    try {
      const d = doc || currentDoc();
      if (!d || d.kind !== 'text') return;
      /* في المحرر النصي قد يتقدم editorArea على doc.body — خذ الأحدث */
      const body = (state.editing && d.id === state.activeId) ? editorArea.value : (d.body || '');
      if (body.length > SNAP_MAX_CHARS) return;
      localStorage.setItem(SNAP_KEY, JSON.stringify({
        id: d.id, path: d.path || '', title: d.title || '', ext: d.ext || '', body, ts: Date.now()
      }));
    } catch (e) { /* localStorage ممتلئ أو محجوب — الكاش أفضل جهد */ }
  }

  function clearSnapshotIf(doc) {
    try {
      const raw = localStorage.getItem(SNAP_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s && (s.id === doc.id || (s.path && doc.path && s.path === doc.path))) localStorage.removeItem(SNAP_KEY);
    } catch (e) { try { localStorage.removeItem(SNAP_KEY); } catch (_e) {} }
  }

  async function autoSaveActive() {
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') return;
    if (typeof PDF !== 'undefined' && PDF.active) return;
    pullEditorInto(doc);
    if (!doc.path && Bridge.kind !== 'browser') {
      /* سطح المكتب بلا مسار: لا نفتح حوارًا تلقائيًا — الكاش المتزامن يغطي التعديلات */
      snapshotNow(doc);
      return;
    }
    if (Bridge.kind === 'browser' && !doc.fileHandle) {
      /* المتصفح بلا مقبض: «القرص» هنا IndexedDB — ثبّت المحتوى بلا تنزيل ولا حوار */
      try {
        await bsStoreDoc(doc);
        markDirty(doc, false);
        doc.savedAt = Date.now();
        clearSnapshotIf(doc); /* التثبيت نجح — لا حاجة للكاش */
      } catch (e) { /* فشل التثبيت — يبقى الكاش المتزامن حاجزًا */ }
      return;
    }
    await saveTextDoc(doc, { auto: true });
  }

  async function restoreSnapshot() {
    let s = null;
    try {
      const raw = localStorage.getItem(SNAP_KEY);
      if (!raw) return;
      s = JSON.parse(raw);
      if (!s || typeof s.body !== 'string') throw new Error('bad snap');
    } catch (e) { try { localStorage.removeItem(SNAP_KEY); } catch (_e) {} return; }
    const consume = () => { try { localStorage.removeItem(SNAP_KEY); } catch (_e) {} };
    if (s.body.length > HUGE_FILE) { consume(); return; }
    const d = state.docs.find((x) => x.id === s.id || (s.path && x.path === s.path) ||
      (!s.path && !x.path && (x.title || '') === s.title));
    if (!d || d.kind !== 'text') return; /* مستندُه لم يُحمَّل بعد — يبقى الكاش للإقلاع القادم */
    if ((d.savedAt || 0) >= s.ts || s.body === d.body) { consume(); return; }
    d.body = s.body;
    d.savedAt = s.ts;
    markDirty(d, true);
    if (state.activeId === d.id && !state.editing) {
      const mode = currentMode(d);
      const hugeMode = d.body.length > HUGE_FILE;
      paper.innerHTML = hugeMode ? renderHugePreview(d.body)
        : (mode === 'markdown') ? renderMarkdown(d.body) : renderPlain(d.body);
      applyDirection(d);
      if (!hugeMode) buildTOC();
    } else if (state.editing && state.activeId === d.id) {
      editorArea.value = d.body;
      updateEditorCount();
    }
    consume();
    toast(t('toast.restored'));
  }

  /* تصريف فوري عند الإخفاء/الإغلاق: زامن المحرر + اكتب الكاش المتزامن
     + اطلب حفظًا فوريًا (أفضل جهد — الكاش يضمن عدم الضياع حتى لو لم يكتمل) */
  function flushEditorNow() {
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') return;
    clearAutoTimers();
    pullEditorInto(doc);
    snapshotNow(doc);
    if (Bridge.kind === 'browser' && !doc.fileHandle) {
      try { bsStoreDoc(doc); markDirty(doc, false); doc.savedAt = Date.now(); } catch (e) {}
      return;
    }
    if (doc.path || doc.fileHandle) saveTextDoc(doc, { auto: true }); /* دون انتظار */
  }

  async function saveActive() {
    if (typeof PDF !== 'undefined' && PDF.active) { toast(t('toast.pdfReadOnly')); return; }
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') { toast(t('toast.nothingToSave')); return; }
    /* الحفظ المباشر: زامن كل واجهات الكتابة (محرر/ورقة) مع المستند الفعلي أولًا */
    pullEditorInto(doc);
    await saveTextDoc(doc);
  }

  async function saveActiveAs() {
    const doc = currentDoc();
    if (!doc || doc.kind !== 'text') { toast(t('toast.nothingToSave')); return; }
    pullEditorInto(doc);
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

  async function createNewFileIn(targetDir, name, ext) {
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
    if (!FS.virtual) {
      /* سطح المكتب: يُكتب الملف فورًا في المسار المختار عند الإنشاء — يظهر في الشجرة
         مباشرة، وكل حفظ لاحق يذهب إلى مساره تلقائيًا بلا حوار متكرر */
      const dir = targetDir || state.saveDir || '';
      if (dir) {
        /* لا تدمج ملفًا موجودًا: اسم فريد تلقائيًا (مثل «ملاحظات (2).md») */
        let entries = [];
        try { entries = (await FS.listDir(dir)) || []; } catch (e) { entries = []; }
        const taken = new Set(entries.map((x) => x.name));
        let finalName = name;
        let n = 2;
        while (taken.has(finalName)) {
          const dot = name.lastIndexOf('.');
          finalName = dot > 0 ? name.slice(0, dot) + ' (' + n + ')' + name.slice(dot) : name + ' (' + n + ')';
          n++;
        }
        doc.title = finalName;
        const full = treeJoin(dir, finalName);
        let ok = false;
        try { ok = await Bridge.writeFile(full, ''); } catch (e) { ok = false; }
        if (ok) {
          doc.path = full;
          doc.targetDir = dir;
          doc.savedAt = Date.now();
        } else {
          const why = await Bridge.lastError();
          toast(t('toast.saveFail', { e: why || full }));
        }
      }
    } else {
      /* في المتصفح يظهر الملف داخل شجرة المجلدات فور إنشائه (المكتبة للكتب فقط) */
      if (doc.targetDir) {
        const parts = String(doc.targetDir).split('/').filter(Boolean);
        let acc = '';
        parts.forEach((p) => { acc = acc ? acc + '/' + p : p; openTreeDirs.add(acc); });
      } else {
        openTreeDirs.add('');
      }
      vfsRegisterDoc(doc);
    }
    state.docs.push(doc);
    state.lastAddedId = doc.id;
    renderFileList();
    if (doc.path) {
      openTreeDirs.add(treeParent(doc.path));
      await renderFolderTree();
    }
    openDoc(doc.id);
    toast(t('toast.created'));
    pushRecentName(doc);
    renderRecentsUI();
    enterEditor(doc);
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
    /* متصفح حديث: مقبض ملف قابل للكتابة (يُفعّل الحفظ في المكان) */
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const handles = await window.showOpenFilePicker({ multiple: true });
        let loaded = 0;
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
            if (!dec) continue;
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
        targetDir: doc.targetDir || '', ephemeral: !!doc.ephemeral,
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
        targetDir: r.targetDir || '', ephemeral: !!r.ephemeral,
        savedAt: r.savedAt, addedAt: r.savedAt, size: r.size || 0,
        body: r.body || ''
      };
      if (r.bytes) doc.bytes = r.bytes;
      state.docs.push(doc);
      /* «قراءة فقط» والمؤقتة لا تدخل آخر الملفات — ويُحترم اختيار المستخدم بعد التحديث */
      if (!doc.ephemeral) recentsCache.push({ title: doc.title, id: doc.id, path: doc.path || '' });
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
  /* هل المسار مختفي من القرص فعلًا؟ مدخلات قديمة حُذف ملفها خارج التطبيق
     تُنظَّف من القوائم بلا رسالة «صلاحيات» زائفة */
  async function pathGone(path) {
    if (!path) return true;
    try {
      const entries = (await Bridge.listDir(treeParent(path))) || [];
      return !entries.some((x) => x.name === baseName(path));
    } catch (e) { return false; }
  }

  function deleteDocUI(doc) {
    if (!doc) return;
    const onDisk = !!(doc.path && Bridge.kind !== 'browser');
    openModal('confirm', '', {
      type: 'confirm',
      msg: t(onDisk ? 'toast.deleteDisk' : 'toast.deleteMem', { name: doc.title }),
      yes: async () => {
        let ok = true;
        if (onDisk) {
          try { ok = await Bridge.deletePath(doc.path, true); } catch (e) { ok = false; }
          if (!ok) ok = await pathGone(doc.path); /* غير موجود أصلًا — نظّف المدخل */
          if (!ok) toast(t('toast.delFail', { name: doc.title }));
          renderFolderTree();
        }
        await purgeDocsByIds([doc.id]);
        /* شاهد الحذف: هذا المسار لا يُعاد بناؤه من قائمة الأحدث عند الإقلاع */
        if (doc.path) tombstonePath(doc.path);
        /* تحديث فوري لكل الواجهات: المكتبة تختفي منها لحظيًا بلا تبديل تبويب */
        renderFileList();
        renderRecentsUI();
        /* كان الكتاب المحذوف مفتوحًا؟ ارجع للبداية */
        if (state.activeId === doc.id) { state.activeId = ''; renderDoc(); }
        toast(ok ? t('toast.deleted') : t('toast.delFail', { name: doc.title }));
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
        let ok = true;
        if (onDisk) {
          try { ok = await Bridge.deletePath(r.path, true); } catch (e) { ok = false; }
          if (!ok) ok = await pathGone(r.path);
          if (!ok) toast(t('toast.delFail', { name: r.title }));
          renderFolderTree();
        }
        recentsCache = recentsCache.filter((x) => !(x.id === r.id && x.path === r.path));
        if (r.path) tombstonePath(r.path);
        renderFileList();
        renderRecentsUI();
        toast(ok ? t('toast.deleted') : t('toast.delFail', { name: r.title }));
      }
    });
  }

  /* =====================================================
     MY FOLDER — شجرة مجلد الحفظ (سطح المكتب)
     إنشاء مجلدات، إعادة تسمية، إنشاء ملفات داخل مجلد،
     والنقر على أي ملف يفتحه في الواجهة مباشرة.
     ===================================================== */
  const openTreeDirs = new Set(); /* المجلدات الموسعة حاليًا */
  /* حالة الشجرة (المجلدات المفتوحة/المغلقة) تُحفَظ وتُستعاد — آخر وضعية تبقى
     حتى بعد الخروج من البرنامج والعودة */
  function persistTreeState() {
    try { localStorage.setItem('quiet-reader:tree-open', JSON.stringify(Array.from(openTreeDirs).slice(0, 600))); } catch (e) {}
  }
  function restoreTreeState() {
    try {
      const raw = localStorage.getItem('quiet-reader:tree-open');
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) arr.forEach((p) => { if (typeof p === 'string') openTreeDirs.add(p); });
    } catch (e) {}
  }

  /* =====================================================
     شواهد الحذف النهائي: المسارات التي حذفها المستخدم من المكتبة.
     قائمة «الأحدث» الأصلية (recents.json على سطح المكتب) تحتفظ بكل مسار
     مفتوح سابقًا — وكان الإقلاع يعيد بناء الكتاب من مساره حتى بعد حذفه.
     الشاهد يمنع الإحياء نهائيًا، والفتح المقصود لنفس المسار يرفعه.
     ===================================================== */
  let deletedPaths = (() => {
    try {
      const arr = JSON.parse(localStorage.getItem('quiet-reader:deleted-paths') || '[]');
      return new Set(Array.isArray(arr) ? arr.filter((p) => typeof p === 'string') : []);
    } catch (e) { return new Set(); }
  })();
  function saveTombstones() {
    try { localStorage.setItem('quiet-reader:deleted-paths', JSON.stringify(Array.from(deletedPaths).slice(-600))); } catch (e) {}
  }
  function tombstonePath(p) { if (!p) return; deletedPaths.add(p); saveTombstones(); }
  function untombstonePath(p) { if (p && deletedPaths.delete(p)) saveTombstones(); }
  let treeSelectedPath = '';      /* المجلد المحدد — وجهة الإنشاء الجديد السريع */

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

  /* =====================================================
     أدوات الأيقونات والأزرار — التصميم الجديد (sprite)
     ===================================================== */
  function sideIco(id, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }

  function miniBtn(action, titleKey, iconId) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mini-btn';
    b.setAttribute('data-action', action);
    const title = t(titleKey);
    b.setAttribute('title', title);
    b.setAttribute('aria-label', title);
    b.innerHTML = sideIco(iconId);
    return b;
  }

  function treeKindOf(name) {
    if (isPdfName(name)) return 'pdf';
    if (isMarkdownName(name)) return 'md';
    return 'txt';
  }

  function treeFileVisible(name) {
    const s = String(name || '');
    if (!s || s.charAt(0) === '.') return false;   /* بلا ملفات مخفية */
    return isEditableName(s) || isPdfName(s) || s.indexOf('.') === -1;
  }

  /* =====================================================
     منع الملفات اليتيمة بعد الحذف
     ===================================================== */
  /* إزالة مجموعة مستندات من الذاكرة والتخزين مع انتقال نظيف للملف التالي */
  async function purgeDocsByIds(ids) {
    let wasActive = false;
    for (const id of ids) {
      const idx = state.docs.findIndex((d) => d.id === id);
      if (idx === -1) continue;
      const doc = state.docs[idx];
      if (doc && doc.kind === 'pdf' && id === state.activeId) PDF.closeIfActive(true);
      if (id === state.activeId) wasActive = true;
      state.docs.splice(idx, 1);
      delete state.positions[id];
      delete state.modes[id];
      delete state.openedAt[id];
      delete state.thumbs[id];
      recentsCache = recentsCache.filter((r) => r.id !== id);
      if (Bridge.kind === 'browser') { try { await bsDel(id); } catch (e) {} }
    }
    if (wasActive) {
      state.activeId = '';
      const next = state.docs[0];
      if (next) openDoc(next.id);
      else { renderDoc(); window.scrollTo(0, 0); updateProgress(); }
    }
    savePrefs();
  }

  /* كل مستندات المجلد (المسار الكامل تحت الجذر) — مجلد أو ملف */
  function docIdsUnderPath(path) {
    const norm = String(path || '').replace(/[\\/]+$/, '');
    if (!norm) return state.docs.map((d) => d.id);
    const win = norm.includes('\\') || /^[A-Za-z]:/.test(norm);
    const prefix = norm + (win ? '\\' : '/');
    return state.docs
      .filter((d) => d.path && (d.path === norm || d.path.startsWith(prefix)))
      .map((d) => d.id);
  }

  /* =====================================================
     «قراءة فقط» لكتب PDF على سطح المكتب — خريطة مسارات محفوظة على القرص
     ===================================================== */
  const PDF_RO_KEY = 'pdf_readonly';

  async function roMapLoad() {
    try {
      const raw = await Bridge.dataGet(PDF_RO_KEY);
      if (!raw) return {};
      const v = JSON.parse(raw);
      return (v && typeof v === 'object') ? v : {};
    } catch (e) { return {}; }
  }

  async function roMark(path) {
    if (!path) return;
    try {
      const m = await roMapLoad();
      m[path] = 1;
      await Bridge.dataSet(PDF_RO_KEY, JSON.stringify(m));
    } catch (e) { /* لا شيء */ }
  }

  async function roUnmark(path) {
    if (!path) return;
    try {
      const m = await roMapLoad();
      delete m[path];
      await Bridge.dataSet(PDF_RO_KEY, JSON.stringify(m));
    } catch (e) { /* لا شيء */ }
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
          if (d.startsWith(prefix)) return newPath + d.slice(prefix.length);
          return d;
        });
        const moved = {};
        for (const p in this.files) {
          if (p === oldPath) moved[newPath] = this.files[p];
          else if (p.startsWith(prefix)) moved[newPath + p.slice(prefix.length)] = this.files[p];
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

    async deletePath(path, recursive) {
      if (!this.virtual) return await Bridge.deletePath(path, recursive === true);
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
      /* مجلدات المسار الأصلية تُنشأ تلقائيًا — الملف لا يظهر يتيمًا خارج شجرته */
      const parts = String(path).split('/').filter(Boolean);
      parts.pop();
      let acc = '';
      let changed = false;
      for (const part of parts) {
        acc = acc ? acc + '/' + part : part;
        if (this.dirs.indexOf(acc) === -1) { this.dirs.push(acc); changed = true; }
      }
      this.files[path] = { name: baseName(path), docId: docId || '', size: size || 0, ts: Date.now() };
      this.save();
    }
  };

  function openVfsFile(entry) {
    const doc = entry && entry.docId ? state.docs.find((d) => d.id === entry.docId) : null;
    if (!doc) { toast(t('toast.cannotOpen')); return; }
    openDoc(doc.id);
  }

  /* تحديد مجلد — الوجهة الافتراضية للإنشاء السريع */
  function selectTreeFolder(path) {
    treeSelectedPath = path;
    if (!folderTreeEl) return;
    folderTreeEl.querySelectorAll('.tree-row[data-kind="dir"]').forEach((r) => {
      r.classList.toggle('is-selected', r.getAttribute('data-path') === path);
    });
  }

  /* مسار الملف في الشجرة (القرص أو المجلد الافتراضي) — لفتح سلسلة مجلداته وتمييز فرعها */
  function pathOfDoc(doc) {
    if (!doc) return '';
    if (doc.path) return doc.path;
    if (FS.virtual && doc.id) {
      for (const p in FS.files) {
        if (FS.files[p] && FS.files[p].docId === doc.id) return p;
      }
    }
    return '';
  }

  /* افتح سلسلة مجلدات الملف المفتوح حتى يظهر موقعه في الشجرة فورًا — يُرجع true إن تغيّر شيء */
  function expandChainToDoc(doc) {
    const ap = pathOfDoc(doc);
    if (!ap) return false;
    let changed = false;
    let parent = treeParent(ap);
    const seen = new Set();
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      if (!openTreeDirs.has(parent)) { openTreeDirs.add(parent); changed = true; }
      parent = treeParent(parent);
    }
    if (!openTreeDirs.has('')) { openTreeDirs.add(''); changed = true; }
    if (changed) persistTreeState();
    return changed;
  }

  /* تمييز الملف المفتوح حاليًا داخل الشجرة + فروع مجلداته الحاوية (تعرف أين أنت دائمًا) */
  function syncActiveTreeRow() {
    if (!folderTreeEl) return;
    const cur = currentDoc();
    const activeId = cur ? cur.id : '';
    folderTreeEl.querySelectorAll('.tree-row.is-active').forEach((r) => r.classList.remove('is-active'));
    folderTreeEl.querySelectorAll('.tree-row.is-branch').forEach((r) => r.classList.remove('is-branch'));
    const ap = pathOfDoc(cur);
    if (ap) {
      let parent = treeParent(ap);
      const seen = new Set();
      while (parent && !seen.has(parent)) {
        seen.add(parent);
        folderTreeEl.querySelectorAll('.tree-row[data-kind="dir"]').forEach((r) => {
          if (r.getAttribute('data-path') === parent) r.classList.add('is-branch');
        });
        parent = treeParent(parent);
      }
    }
    if (!activeId) return;
    folderTreeEl.querySelectorAll('.tree-row[data-doc-id]').forEach((r) => {
      if (r.getAttribute('data-doc-id') === activeId) r.classList.add('is-active');
    });
  }

  function buildDirRow(path, entry) {
    const wrap = document.createElement('div');
    wrap.className = 'tree-item tree-folder' + (openTreeDirs.has(path) ? '' : ' is-collapsed');

    const row = document.createElement('div');
    row.className = 'tree-row' + (treeSelectedPath === path ? ' is-selected' : '');
    row.setAttribute('role', 'treeitem');
    row.setAttribute('tabindex', '0');
    row.setAttribute('data-kind', 'dir');
    row.setAttribute('data-path', path);
    row.setAttribute('data-name', entry.name);
    row.setAttribute('aria-expanded', openTreeDirs.has(path) ? 'true' : 'false');
    row.setAttribute('dir', 'auto');
    row.title = entry.name;

    const chev = document.createElement('span');
    chev.className = 'tree-chev';
    chev.setAttribute('aria-hidden', 'true');
    chev.innerHTML = sideIco('i-chev');
    row.appendChild(chev);

    const ico = document.createElement('span');
    ico.className = 'tree-ico tree-ico--folder';
    ico.title = t('tree.kindFolder');
    ico.innerHTML = sideIco('i-folder', 'ico-folder') + sideIco('i-folder-open', 'ico-folder-open');
    row.appendChild(ico);

    const name = document.createElement('span');
    name.className = 'tree-name';
    name.setAttribute('dir', 'auto');
    name.textContent = entry.name;
    row.appendChild(name);

    const actions = document.createElement('span');
    actions.className = 'tree-actions';
    const bNewDir = miniBtn('new-folder', 'tree.newFolderIn', 'i-folder-plus');
    bNewDir.title = t('tree.newFolderIn', { name: entry.name });
    bNewDir.setAttribute('aria-label', bNewDir.title);
    const bNewFile = miniBtn('new-file', 'tree.newFileIn', 'i-file-plus');
    bNewFile.title = t('tree.newFileIn', { name: entry.name });
    bNewFile.setAttribute('aria-label', bNewFile.title);
    const bRename = miniBtn('rename', 'tree.rename', 'i-pencil');
    bRename.title = t('tree.rename', { name: entry.name });
    bRename.setAttribute('aria-label', bRename.title);
    const bDelete = miniBtn('delete', 'tree.delete', 'i-trash');
    bDelete.title = t('tree.delete', { name: entry.name });
    bDelete.setAttribute('aria-label', bDelete.title);
    actions.appendChild(bNewDir);
    actions.appendChild(bNewFile);
    actions.appendChild(bRename);
    actions.appendChild(bDelete);
    row.appendChild(actions);

    const children = document.createElement('div');
    children.className = 'tree-children';
    if (openTreeDirs.has(path)) {
      children.dataset.loaded = '1';
      fillTreeChildren(children, path);
    }

    wireTreeRow(row, { isDir: true, path: path, name: entry.name, children: children });
    wrap.appendChild(row);
    wrap.appendChild(children);
    return wrap;
  }

  function buildFileRow(path, entry) {
    const kind = treeKindOf(entry.name);
    const docId = entry.docId || (!FS.virtual ? 'p-' + hashPath(path) : '');
    const item = document.createElement('div');
    item.className = 'tree-item tree-file';

    const row = document.createElement('div');
    row.className = 'tree-row';
    row.setAttribute('role', 'treeitem');
    row.setAttribute('tabindex', '0');
    row.setAttribute('data-kind', 'file');
    row.setAttribute('data-path', path);
    row.setAttribute('data-name', entry.name);
    if (docId) row.setAttribute('data-doc-id', docId);
    row.setAttribute('dir', 'auto');
    row.title = entry.name;

    const chev = document.createElement('span');
    chev.className = 'tree-chev';
    chev.setAttribute('aria-hidden', 'true');
    row.appendChild(chev);

    const ico = document.createElement('span');
    ico.className = 'tree-ico tree-ico--' + kind;
    ico.title = t(kind === 'pdf' ? 'tree.kindPdf' : (kind === 'md' ? 'tree.kindMd' : 'tree.kindTxt'));
    ico.innerHTML = sideIco('i-file');
    row.appendChild(ico);

    const name = document.createElement('span');
    name.className = 'tree-name';
    name.setAttribute('dir', 'auto');
    name.textContent = entry.name;
    row.appendChild(name);

    if (kind === 'pdf') {
      const tag = document.createElement('span');
      tag.className = 'tag-pdf';
      tag.textContent = 'PDF';
      tag.title = t('tree.kindPdf');
      row.appendChild(tag);
    }

    const actions = document.createElement('span');
    actions.className = 'tree-actions';
    const bRename = miniBtn('rename', 'tree.rename', 'i-pencil');
    bRename.title = t('tree.rename', { name: entry.name });
    bRename.setAttribute('aria-label', bRename.title);
    const bDelete = miniBtn('delete', 'tree.delete', 'i-trash');
    bDelete.title = t('tree.delete', { name: entry.name });
    bDelete.setAttribute('aria-label', bDelete.title);
    actions.appendChild(bRename);
    actions.appendChild(bDelete);
    row.appendChild(actions);

    wireTreeRow(row, { isDir: false, path: path, name: entry.name, docId: docId });
    item.appendChild(row);
    return item;
  }

  /* ربط موحد لصفوف الشجرة: النقر + لوحة المفاتيح (Enter/Space/F2/Delete) + أزرار الصف */
  function wireTreeRow(row, meta) {
    const isDir = !!meta.isDir;
    const path = meta.path;
    const name = meta.name;

    const runAction = (a) => {
      if (a === 'new-folder') quickCreateFolder(path);
      else if (a === 'new-file') openNewFileModal(path);
      else if (a === 'rename') startInlineRename(row, meta);
      else if (a === 'delete') deleteTreePath(path, name, { isDir: isDir, docId: meta.docId || '' });
    };

    row.addEventListener('click', async (e) => {
      if (row.classList.contains('is-renaming')) return;
      const act = e.target.closest('[data-action]');
      if (act) {
        e.stopPropagation();
        runAction(act.getAttribute('data-action'));
        return;
      }
      if (isDir) {
        /* الطي/الفتح: الصنف is-collapsed يعيش على الغلاف .tree-folder (مفتاح CSS
           لإخفاء الأبناء وتدوير السهم) — بدّله هناك لا على الصف */
        const wrapEl = row.closest('.tree-folder');
        const expanded = !openTreeDirs.has(path);
        if (expanded) {
          openTreeDirs.add(path);
          row.setAttribute('aria-expanded', 'true');
          if (wrapEl) wrapEl.classList.remove('is-collapsed');
          if (!meta.children.dataset.loaded) {
            meta.children.dataset.loaded = '1';
            await fillTreeChildren(meta.children, path);
          }
        } else {
          openTreeDirs.delete(path);
          row.setAttribute('aria-expanded', 'false');
          if (wrapEl) wrapEl.classList.add('is-collapsed');
        }
        persistTreeState();
        selectTreeFolder(path);
      } else if (meta.docId && FS.virtual) {
        openVfsFile({ docId: meta.docId });
      } else {
        openLocalPath(path);
      }
    });

    row.addEventListener('keydown', (e) => {
      if (row.classList.contains('is-renaming')) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); return; }
      if (e.key === 'F2') { e.preventDefault(); startInlineRename(row, meta); return; }
      if (e.key === 'Delete') { e.preventDefault(); deleteTreePath(path, name, { isDir: isDir, docId: meta.docId || '' }); }
    });
  }

  /* إعادة تسمية سطرية داخل الصف — Enter يثبت، Esc يلغي، blur يثبت */
  function startInlineRename(row, meta, opts) {
    if (!row || !meta) return;
    const nameEl = row.querySelector('.tree-name');
    if (!nameEl) return;
    const current = meta.name;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'tree-rename';
    input.value = current;
    input.setAttribute('dir', 'auto');
    input.title = t('modal.renameTitle');
    nameEl.replaceWith(input);
    row.classList.add('is-renaming');
    input.focus();
    const dot = input.value.lastIndexOf('.');
    input.setSelectionRange(0, dot > 0 ? dot : input.value.length);

    let done = false;
    const finish = async (commit) => {
      if (done) return;
      done = true;
      input.removeEventListener('keydown', onKey);
      row.classList.remove('is-renaming');
      const newName = input.value.trim();
      input.replaceWith(nameEl);
      /* Esc على عنصر أُنشئ للتو: يُحذف ما أُنشئ بلا اسم */
      if (!commit) {
        if (opts && opts.created) {
          try { await FS.deletePath(meta.path, true); } catch (e) {}
          if (treeSelectedPath === meta.path) treeSelectedPath = '';
          renderFolderTree();
        }
        return;
      }
      if (!newName || newName === current) return;
      const np = treeJoin(treeParent(meta.path), newName);
      let ok = false;
      try { ok = await FS.renamePath(meta.path, np); } catch (e) { ok = false; }
      toast(ok ? t('toast.renamed') : t('toast.delFail', { name: current }));
      if (ok) {
        const doc = meta.docId ? state.docs.find((d) => d.id === meta.docId) : null;
        if (doc) doc.title = newName;
        if (!FS.virtual && doc) doc.path = np;
        if (FS.virtual && doc) bsStoreDoc(doc);
        if (treeSelectedPath === meta.path) treeSelectedPath = np;
        openTreeDirs.delete(meta.path);
        if (np) openTreeDirs.add(treeParent(np));
        renderFolderTree();
        renderFileList();
      }
    };
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    };
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', () => finish(true));
  }

  /* إنشاء مجلد فوري باسم فريد داخل أي مجلد — ثم إعادة تسمية سطرية (Esc يحذفه) */
  async function quickCreateFolder(parentDir) {
    const root = (parentDir !== undefined && parentDir !== null) ? parentDir : (FS.virtual ? '' : state.saveDir);
    if (!FS.virtual && !root) { toast(t('side.noFolder')); return; }
    let entries = [];
    try { entries = (await FS.listDir(root)) || []; } catch (e) { entries = []; }
    const names = new Set(entries.map((x) => x.name));
    const base = t('side.newFolder');
    let name = base;
    let n = 2;
    while (names.has(name)) { name = base + ' (' + n + ')'; n++; }
    const np = treeJoin(root, name);
    let ok = false;
    try { ok = await FS.createDir(np); } catch (e) { ok = false; }
    if (!ok) { toast(t('toast.delFail', { name: name })); return; }
    openTreeDirs.add(root);
    treeSelectedPath = np;
    await renderFolderTree();
    let row = null;
    folderTreeEl.querySelectorAll('.tree-row[data-kind="dir"]').forEach((r) => {
      if (r.getAttribute('data-path') === np) row = r;
    });
    if (row) startInlineRename(row, { isDir: true, path: np, name: name }, { created: true });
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
    /* كل المجلدات + كل الملفات المقروءة (نصية/ماركداون/PDF/بلا امتداد) — بلا مخفيّات */
    const dirs = entries.filter((x) => x.isDir).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter((x) => !x.isDir && treeFileVisible(x.name)).sort((a, b) => a.name.localeCompare(b.name));
    dirs.forEach((d) => {
      const p = treeJoin(dirPath, d.name);
      container.appendChild(buildDirRow(p, d));
    });
    files.forEach((f) => {
      const p = treeJoin(dirPath, f.name);
      container.appendChild(buildFileRow(p, f));
    });
    syncActiveTreeRow();
  }

  /* حذف من الشجرة — تأكيد صريح + حذف متكرر للمجلدات + إزالة الأيتام من الذاكرة والتخزين */
  function deleteTreePath(path, name, opts) {
    const isDir = !!(opts && opts.isDir);
    const docId = (opts && opts.docId) || '';
    const msg = isDir
      ? t('confirm.delFolder', { name: name })
      : t(FS.virtual ? 'toast.deleteMem' : 'toast.deleteDisk', { name: name });
    openModal('confirm', '', {
      type: 'confirm',
      msg: msg,
      yes: async () => {
        /* الأيتام: كل مستندات المجلد/الملف تُزال من state.docs ومن IndexedDB */
        const orphans = isDir ? docIdsUnderPath(path) : (docId ? [docId] : docIdsUnderPath(path));
        let ok = false;
        try { ok = await FS.deletePath(path, true); } catch (e) { ok = false; }
        if (!ok && !FS.virtual) ok = await pathGone(path); /* حُذف خارج التطبيق — نظّف */
        await purgeDocsByIds(orphans);
        if (treeSelectedPath === path || (isDir && treeSelectedPath.indexOf(path) === 0)) treeSelectedPath = '';
        openTreeDirs.delete(path);
        toast(ok ? t('toast.deleted') : t('toast.delFail', { name: name }));
        renderFolderTree();
        renderFileList();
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
    if (!FS.virtual && !state.saveDir) {
      /* لا مجلد رئيسي بعد: حالة فارغة قصيرة مع زر اختيار */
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

    /* أبناء الجذر مباشرة — كما في التصميم، بلا شريط جذر ولا عقدة جذر */
    let rootEntries = null;
    try { rootEntries = await FS.listDir(rootPath); } catch (e) { rootEntries = null; }
    /* بدأ رندر أحدث أثناء الانتظار — لا تضف شيئًا (كان يكرر المجلد الجذري أسفل الشجرة) */
    if (seq !== treeRenderSeq) return;
    const children = document.createElement('div');
    folderTreeEl.appendChild(children);
    await fillTreeChildren(children, rootPath, rootEntries);
    if (seq !== treeRenderSeq) return;
    syncActiveTreeRow();
  }

  async function openLocalPath(path) {
    try {
      untombstonePath(path); /* فتح مقصود لنفس المسار — يرفع شاهد الحذف */
      if (isPdfName(path)) {
        const id = 'p-' + hashPath(path);
        let doc = state.docs.find((d) => d.id === id);
        if (!doc) {
          /* الكتاب نفسه وُصل من مسار آخر: أعد استخدام نسخته — لا تكرار في المكتبة */
          const dup = state.docs.find((d) => d.kind === 'pdf' && d.title === baseName(path));
          if (dup) { doc = dup; doc.path = path; }
        }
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

    /* ملفات مرّرت من نظام التشغيل عند الإقلاع (argv / «فتح باستخدام») —
       أولويتها على استرجاع الأحدث: ما أرسله النظام هو ما يطلب المستخدم رؤيته */
    let launchedSomething = false;
    try {
      const lf = await Bridge.takeLaunchFiles();
      if (Array.isArray(lf)) {
        for (const p of lf) {
          if (!p) continue;
          await openLocalPath(p);
          launchedSomething = true;
        }
      }
    } catch (e) { /* الجسر لم يجهز — لا شيء مطلوب أيضًا */ }

    /* مراقب الفتح الخارجي أثناء التشغيل: نسخة ثانية أطلقها النظام سلمت مساراتها
       عبر المقبس المحلي للنسخة الأولى — تُفتح هنا مباشرة (استطلاع خفيف كل 1.5 ثانية) */
    if (!window.__quietExtPoll) {
      window.__quietExtPoll = setInterval(async () => {
        try {
          const ext = await Bridge.takeExternalFiles();
          if (Array.isArray(ext)) for (const p of ext) { if (p) await openLocalPath(p); }
        } catch (e) { /* الجسر غير متاح الآن */ }
      }, 1500);
    }

    try {
      const recents = await Bridge.getRecents();
      if (Array.isArray(recents) && recents.length) {
        const items = await Bridge.readPaths(recents.map((r) => r.path));
        /* خريطة «قراءة فقط» المحفوظة — تُحترم اختيارات المستخدم بعد إعادة التشغيل */
        const roMap = await roMapLoad();
        let firstPath = '';
        let restoredPdf = false;
        for (const it of items) {
          if (!it || !it.path) continue;
          /* مسار حذفه المستخدم نهائيًا: لا يُحيى من قائمة الأحدث مهما كان نوعه —
             قرار الحذف يبقى بعد الخروج والعودة وتثبيت نسخ جديدة */
          if (deletedPaths.has(it.path)) continue;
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
            const d0 = state.docs.find((x) => x.id === id);
            if (d0 && roMap[it.path]) d0.ephemeral = true;
            restoredPdf = true;
          }
        }
        if (restoredPdf) renderFileList();
        /* «آخر الملفات» نفسها تُنقّى من الشواهد — المحذوف لا يظهر فيها أيضًا */
        recentsCache = recents.filter((r) => r && r.path && !deletedPaths.has(r.path))
          .slice(0, RECENTS_MAX).map((r) => ({ title: r.name || baseName(r.path), id: 'p-' + hashPath(r.path), path: r.path }));
        renderRecentsUI();
        renderFileList();
        if (firstPath && !launchedSomething) {
          const d = state.docs.find((x) => x.path === firstPath);
          /* الملف الضخم لا يُفتح تلقائيًا عند الإقلاع — كان يجمد التطبيق في كل تشغيل */
          if (d && (d.body || '').length <= HUGE_FILE) openDoc(d.id);
        }
      }
    } catch (e) { /* لا جسر — تبقى النماذج */ }

    /* كاش الطوارئ على سطح المكتب: بعد تحميل المستندات من القرص، ما إن كان
       الكاش أحدث من الملفات يُستعاد ويُعلَّم متسخًا */
    try { await restoreSnapshot(); } catch (e) {}
  }
