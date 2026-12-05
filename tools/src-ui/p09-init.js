
  /* =====================================================
     KEYBOARD
     ===================================================== */
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    const tag = el && el.tagName ? el.tagName.toLowerCase() : '';
    const isInField = tag === 'input' || tag === 'textarea' || (el && el.isContentEditable);
    const mod = e.ctrlKey || e.metaKey;
    const pdfMode = typeof PDF !== 'undefined' && PDF.active;

    if (e.key === 'Escape') {
      if (modalScrim.classList.contains('is-open')) { e.preventDefault(); closeModal(); return; }
      if (nfIsOpen()) { e.preventDefault(); closeNfSheet(); return; }
      if (searchState.isOpen) { e.preventDefault(); closeSearch(); return; }
      if (settingsPopover.classList.contains('is-open')) { e.preventDefault(); closeSettings(); return; }
      if (tocPanel.classList.contains('is-open')) { e.preventDefault(); closeTOC(); return; }
      if (pdfMode) { if (bodyEl.classList.contains('thumbs-open')) { PDF.toggleThumbs(false); return; } }
      if (state.focus) { e.preventDefault(); setFocus(false); return; }
      if (state.sidebarOpen && window.innerWidth < 900) {
        e.preventDefault();
        state.sidebarOpen = false;
        applySidebar(true);
        return;
      }
    }

    if (mod && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openViaInput(); return; }
    if (mod && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); openNewFileModal(); return; }
    if (mod && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      if (e.shiftKey) saveActiveAs(); else saveActive();
      return;
    }
    if (mod && (e.key === 'e' || e.key === 'E')) {
      if (!pdfMode) { e.preventDefault(); toggleEditor(); }
      return;
    }
    if (mod && (e.key === 'm' || e.key === 'M')) {
      if (pdfMode) { e.preventDefault(); PDF.toggleThumbs(); }
      return;
    }
    if (mod && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      if (searchState.isOpen) {
        searchInput.focus();
        searchInput.select();
      } else openSearch();
      return;
    }
    if (mod && (e.key === 'g' || e.key === 'G')) {
      e.preventDefault();
      toggleTOC();
      return;
    }
    if (mod && (e.key === '+' || e.key === '=')) {
      if (pdfMode) { e.preventDefault(); PDF.zoomBy(1.15); }
      return;
    }
    if (mod && (e.key === '-' || e.key === '_')) {
      if (pdfMode) { e.preventDefault(); PDF.zoomBy(1 / 1.15); }
      return;
    }

    if (isInField) return;

    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFocus(); return; }
    if (searchState.isOpen && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); nextMatch(); return; }
    if (searchState.isOpen && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); prevMatch(); return; }
  });

  /* =====================================================
     INIT
     ===================================================== */
  async function init() {
    loadPrefs();

    applyTheme(state.theme, false);
    applyLanguage();
    applyFontFamily();
    applyLineHeight();
    applyTextWidth();
    applyFontSize(false);
    updateSaveDirUI();

    /* تبويبات القائمة الجانبية بعد تحميل التفضيلات المحفوظة */
    initSideTabs();
    wireSideResizer(); /* سحب حافة القائمة الجانبية لتغيير عرضها */
    renderSavedPagesUI();

    /* النماذج المدمجة تُزرع مرة واحدة فقط: بعد حذفها من المستخدم لا تعود
       عند الإقلاع — ومن أبقاها تُحفَظ فورًا كي لا تضيع بين الجلسات */
    const seeded = (() => { try { return localStorage.getItem('quiet-reader:samples-seeded') === '1'; } catch (e) { return false; } })();
    if (!seeded) {
      state.docs = collectDocsFromDOM();
      if (state.docs.length) state.docs.forEach((d) => { try { bsStoreDoc(d); } catch (e) {} });
      try { localStorage.setItem('quiet-reader:samples-seeded', '1'); } catch (e) {}
    }
    state.activeId = state.docs.length ? state.docs[0].id : '';

    state.sidebarOpen = window.innerWidth >= 900;
    applySidebar(false);

    const first = currentDoc();
    if (first && first.kind !== 'pdf') applyDirection(first);

    /* استرجاع الملفات المحفوظة محليًا في المتصفح (تبقى بعد تحديث الصفحة) */
    if (Bridge.kind === 'browser') {
      try { await bsLoadAll(); } catch (e) {}
      /* كاش الطوارئ: تعديلات لم تُحفظ قبل إعادة التحميل/الغلق — تُستعاد وتُعلَّم متسخة */
      try { await restoreSnapshot(); } catch (e) {}
    }

    /* تنظيف الكتب المكررة في المكتبة: نفس الكتاب دخل من أكثر من مسار —
       تبقى النسخة الأدق (ذات المسار القرصي أو الأحدث) وتُحذف البقية */
    (() => {
      const seen = new Map();
      const dupIds = [];
      state.docs.filter((d) => d.kind === 'pdf' && !d.ephemeral).forEach((d) => {
        const key = (d.title || '') + '|' + (d.size || 0);
        const prev = seen.get(key);
        if (!prev) { seen.set(key, d); return; }
        /* الأفضل: النسخة ذات المسار القرصي (تبقى بعد الإقلاع)؛ ثم الأحدث */
        const pScore = (prev.path ? 1 : 0), dScore = (d.path ? 1 : 0);
        const keepPrev = pScore > dScore || (pScore === dScore && (prev.savedAt || 0) >= (d.savedAt || 0));
        const drop = keepPrev ? d : prev;
        seen.set(key, keepPrev ? prev : d);
        dupIds.push(drop.id);
      });
      if (dupIds.length) { purgeDocsByIds(dupIds); renderFileList(); }
    })();

    renderFileList();
    renderRecentsUI();
    restoreTreeState(); /* آخر وضعية للشجرة (مفتوح/مغلق) كما تركتها */
    if (first) expandChainToDoc(first); /* الشجرة تفتح عند موقع الملف البادئ */
    renderFolderTree();
    renderDoc();

    requestAnimationFrame(() => {
      if (state.activeId && currentDoc() && currentDoc().kind !== 'pdf') restorePositionSoon(state.activeId);
      lastScrollY = window.scrollY;
      updateProgress();
    });

    /* تاوري جاهز فورًا إن وُجد */
    if (Bridge.kind === 'tauri') bootNative();
  }

  init();

  window.addEventListener('pywebviewready', () => {
    if (Bridge.kind === 'browser') bootNative();
  });

  /* small debug/test surface */
  window.__quiet = {
    renderMarkdown: renderMarkdown,
    renderPlain: renderPlain,
    paperToMarkdown: paperToMarkdown,
    syncFromPaper: syncFromPaper,
    detectDir: detectDir,
    decodeBytes: decodeBytes,
    loadFiles: loadFiles,
    openDoc: openDoc,
    performSearch: performSearch,
    openNewFileModal: openNewFileModal,
    createNewFile: createNewFile,
    openNewFileSheet: openNewFileSheet,
    openSaveSheet: openSaveSheet,
    closeNfSheet: closeNfSheet,
    nfIsOpen: nfIsOpen,
    nfRootPath: nfRootPath,
    saveBrowserDownload: saveBrowserDownload,
    recordThumb: recordThumb,
    askAddToLibraryQueue: askAddToLibraryQueue,
    listAllFolders: listAllFolders,
    renderFolderTree: renderFolderTree,
    openLocalPath: openLocalPath,
    setSideTab: setSideTab,
    setLang: setLang,
    toggleEditor: toggleEditor,
    saveActive: saveActive,
    saveActiveAs: saveActiveAs,
    autoSaveActive: autoSaveActive,
    flushEditorNow: flushEditorNow,
    snapshotNow: snapshotNow,
    restoreSnapshot: restoreSnapshot,
    scheduleAutosave: scheduleAutosave,
    persistOutgoing: persistOutgoing,
    recordSavedPage: recordSavedPage,
    renderSavedPagesUI: renderSavedPagesUI,
    openSavedPage: openSavedPage,
    quickCreateFolder: quickCreateFolder,
    syncActiveTreeRow: syncActiveTreeRow,
    FS: FS,
    PDF: PDF,
    state: state,
    bridge: Bridge,
    t: t,
    toast: toast
  };
})();
