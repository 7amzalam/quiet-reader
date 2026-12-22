
  /* =====================================================
     DRAG & DROP
     ===================================================== */
  let dragDepth = 0;
  function hasFiles(e) {
    if (!e.dataTransfer) return false;
    const types = e.dataTransfer.types;
    if (!types) return false;
    for (let i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
    return false;
  }

  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth++;
    if (dragDepth === 1) {
      dropOverlay.classList.add('is-visible');
      dropOverlay.setAttribute('aria-hidden', 'false');
    }
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      dropOverlay.classList.remove('is-visible');
      dropOverlay.setAttribute('aria-hidden', 'true');
    }
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('is-visible');
    dropOverlay.setAttribute('aria-hidden', 'true');
    if (e.dataTransfer && e.dataTransfer.files) loadFiles(e.dataTransfer.files);
  });

  /* =====================================================
     WIRING — الواجهة
     ===================================================== */
  sidebarToggle.addEventListener('click', toggleSidebar);
  scrim.addEventListener('click', () => {
    if (state.sidebarOpen && window.innerWidth < 900) {
      state.sidebarOpen = false;
      applySidebar(true);
    }
  });
  sideSwitch.addEventListener('click', switchSide);
  focusToggle.addEventListener('click', toggleFocus);
  fontUp.addEventListener('click', () => stepFontSize(1));
  fontDown.addEventListener('click', () => stepFontSize(-1));

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => setTheme(btn.getAttribute('data-theme-set')));
  });

  /* القائمة الجانبية (التصميم الجديد) — أزرار أعلى + تبويبات
     التبويبات تُفعَّل داخل init() بعد تحميل التفضيلات المحفوظة */
  const sideOpenBtn = $('sideOpenBtn');
  const sideNewBtn  = $('sideNewBtn');
  if (sideOpenBtn) sideOpenBtn.addEventListener('click', openViaInput);
  if (sideNewBtn) sideNewBtn.addEventListener('click', () => openNewFileModal());
  /* تغيير المجلد الرئيسي: زر أيقونة بجانب «ملف جديد» — على سطح المكتب فقط
     (في المتصفح لا توجد مسارات حقيقية، فالزر يخفى ويبقى الجذر الافتراضي) */
  const rootPickBtn = $('rootPickBtn');
  if (rootPickBtn) {
    rootPickBtn.hidden = Bridge.kind === 'browser';
    rootPickBtn.addEventListener('click', chooseSaveDir);
  }

  /* زر الاختصارات: إظهار/إخفاء التلميحات أسفل القائمة */
  if (footKeysBtn && shortcutsFoot) footKeysBtn.addEventListener('click', () => {
    const nowHidden = shortcutsFoot.classList.toggle('is-hidden');
    footKeysBtn.setAttribute('aria-expanded', nowHidden ? 'false' : 'true');
  });

  /* دليل المارك داون — نسخ الأوامر بنقرة — عينات بلغة الواجهة الحالية */
  const MD_ITEMS = [
    { key: 'h1', ar: '# عنوان رئيسي', en: '# Main heading' },
    { key: 'h2', ar: '## عنوان فرعي', en: '## Sub heading' },
    { key: 'bold', ar: '**نص عريض**', en: '**Bold text**' },
    { key: 'italic', ar: '*نص مائل*', en: '*Italic text*' },
    { key: 'code', ar: '`كود مضمّن`', en: '`inline code`' },
    { key: 'list', ar: '- عنصر قائمة', en: '- List item' },
    { key: 'ordered', ar: '1. عنصر مرقّم', en: '1. Numbered item' },
    { key: 'task', ar: '- [ ] مهمة', en: '- [ ] Task' },
    { key: 'quote', ar: '> اقتباس', en: '> Quote' },
    { key: 'link', ar: '[نص الرابط](https://example.com)', en: '[Link text](https://example.com)' },
    { key: 'table', ar: '| عمود | عمود |\n|---|---|\n| خلية | خلية |', en: '| Column | Column |\n|---|---|\n| Cell | Cell |' },
    { key: 'fence', ar: '```js\nالكود هنا\n```', en: '```js\ncode here\n```' },
    { key: 'hr', ar: '---', en: '---' }
  ];
  function mdSample(item) { return state.lang === 'en' ? (item.en || item.ar) : item.ar; }
  const MD_DESCS = {
    ar: { h1: 'عنوان رئيسي', h2: 'عنوان فرعي', bold: 'عريض', italic: 'مائل', code: 'كود مضمّن', list: 'قائمة نقطية', ordered: 'قائمة مرقّمة', task: 'مهمة — أنجزها بنقر الصندوق', quote: 'اقتباس', link: 'رابط', table: 'جدول', fence: 'كتلة كود', hr: 'فاصل أفقي' },
    en: { h1: 'Main heading', h2: 'Sub heading', bold: 'Bold', italic: 'Italic', code: 'Inline code', list: 'Bullet list', ordered: 'Numbered list', task: 'Task — click the box to complete', quote: 'Quote', link: 'Link', table: 'Table', fence: 'Code block', hr: 'Divider' }
  };
  const extraSyntax = [
    ['تدرّج العناوين','Heading levels','### الفصل\n#### الدرس\n##### الموضوع\n###### المثال','### Chapter\n#### Lesson\n##### Topic\n###### Example'],
    ['شطب','Strikethrough','~~نص~~','~~text~~'],
    ['تمييز','Highlight','==نص مهم==','==important=='],
    ['لون النص','Text colour','[الكلمة]{#258d77}','[word]{#258d77}'],
    ['لون الخلفية','Background','[مثال]{bg:#e6c887}','[example]{bg:#e6c887}'],
    ['الاتجاه','Direction','[Ich warte.]{ltr} · [أنا أنتظر.]{rtl}'],
    ['المعنى المخفي ثم Enter','Hidden meaning then Enter','warten==ينتظر','warten==to wait'],
    ['قائمة متداخلة','Nested list','- درس\n  - مثال','- Lesson\n  - Example'],
    ['زر الفأرة الأيمن على خلية لإدارة الجدول','Right-click a cell for table tools','| Verb | المعنى |\n| --- | --- |\n| warten | ينتظر |'],
    ['محاذاة الأعمدة','Column alignment','| Links | Mitte | Rechts |\n| :--- | :---: | ---: |\n| A | B | C |'],
    ['خط عمودي داخل خلية','Escaped pipe','A \\| B'],
    ['تعريف','Definition','das Haus\n: المنزل','das Haus\n: house'],
    ['اختصار','Abbreviation','*[B1]: Mittelstufe\n\nB1'],
    ['حاشية','Footnote','مثال[^1]\n\n[^1]: ملاحظة','Example[^1]\n\n[^1]: A note'],
    ['مرجع رابط','Reference link','[Deutsch][de]\n\n[de]: https://www.dw.com'],
    ['صورة محلية في مجلد الواجهة','Local image in UI directory','![Quiet](icons/favicon-180.png)'],
    ['رابط تلقائي','Autolink','<https://www.dw.com>'],
    ['كتابة علوية وسفلية','Superscript and subscript','x^2^ · H~2~O'],
    ['معادلة داخل النص','Inline math','$x^2 + y^2 = z^2$'],
    ['معادلة مستقلة','Display math','$$\n\\frac{a}{b} + \\sqrt{x}\n$$'],
    ['سطر جديد بمسافتين','Hard line break','Guten Tag!  \nمرحبًا!','Guten Tag!  \nHello!'],
    ['رموز حرفية','Literal characters','\\*abc\\*'],
    ['كود ملوّن','Highlighted code','```python\nprint("Hallo!")\n```'],
    ['اقتباس متداخل','Nested quote','> Guten Tag\n> > Hallo!']
  ];
  extraSyntax.forEach(([ar,en,sample,english],i)=>{
    const key='plus'+i;
    MD_ITEMS.push({key,ar:sample,en:english||sample});
    MD_DESCS.ar[key]=ar;MD_DESCS.en[key]=en;
  });
  function renderMdGuide() {
    if (!mdGuideList) return;
    const lang = state.lang === 'en' ? 'en' : 'ar';
    const descs = MD_DESCS[lang];
    mdGuideList.replaceChildren();
    MD_ITEMS.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'md-guide__row';
      const box = document.createElement('div');
      box.className = 'md-guide__sample';
      box.textContent = mdSample(item);box.dir='auto';
      const desc = document.createElement('div');
      desc.className = 'md-guide__desc';
      desc.textContent = descs[item.key] || item.key;
      box.appendChild(desc);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'md-guide__copy';
      btn.setAttribute('title', t('toast.copied'));
      btn.setAttribute('aria-label', t('toast.copied'));
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"></rect><path d="M15.5 5.5h-9a2 2 0 0 0-2 2v9"></path></svg>';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyText(mdSample(item));
      });
      row.appendChild(box);
      row.appendChild(btn);
      mdGuideList.appendChild(row);
    });
  }
  function closeMdGuide() {
    if (!mdGuideEl) return;
    mdGuideEl.classList.remove('is-open');
    mdGuideEl.setAttribute('aria-hidden', 'true');
    if (footMdBtn) footMdBtn.setAttribute('aria-expanded', 'false');
  }
  if (footMdBtn && mdGuideEl) footMdBtn.addEventListener('click', () => {
    if (mdGuideEl.classList.contains('is-open')) { closeMdGuide(); return; }
    /* أظهر اللوحة أولًا ثم قِس وضعها — القياس وهي مخفية كان يجعلها تفتح خارج الشاشة */
    mdGuideEl.classList.add('is-open');
    mdGuideEl.setAttribute('aria-hidden', 'false');
    renderMdGuide();
    positionPanel(mdGuideEl, footMdBtn);
    footMdBtn.setAttribute('aria-expanded', 'true');
  });

  /* نسخ الدليل كاملًا: كل الأمثلة بلغة الواجهة الحالية، متتالية كنص ماركداون جاهز للصق */
  const mdCopyAllBtn = $('mdCopyAll');
  if (mdCopyAllBtn) mdCopyAllBtn.addEventListener('click', () => {
    copyText(MD_ITEMS.map((item) => mdSample(item)).join('\n\n'));
  });

  async function copyText(txt) {
    try { await navigator.clipboard.writeText(txt); toast(t('toast.copied')); return; } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok=document.execCommand('copy');
      ta.remove();
      if(!ok) throw Error('copy');
      toast(t('toast.copied'));
    } catch (e) { toast(t('toast.cannotOpen')); }
  }

  searchToggle.addEventListener('click', () => {
    if (searchState.isOpen) closeSearch();
    else openSearch();
  });
  searchClose.addEventListener('click', closeSearch);
  searchNext.addEventListener('click', () => {
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.nextSearchHit(); return; }
    nextMatch();
  });
  searchPrev.addEventListener('click', () => {
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.prevSearchHit(); return; }
    prevMatch();
  });

  tocToggle.addEventListener('click', toggleTOC);

  settingsToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSettings();
  });

  settingsPopover.addEventListener('click', (e) => {
    e.stopPropagation();
    const btn = e.target.closest('.settings-opt');
    if (btn) {
      const group = btn.closest('[data-group]');
      if (group) {
        const name = group.getAttribute('data-group');
        const value = btn.getAttribute('data-value');
        if (name === 'lang') {
          setLang(value);
          return;
        } else if (name === 'font') {
          state.fontFamily = value === 'serif' ? 'serif' : 'sans';
          applyFontFamily();
          savePrefs();
          return;
        } else if (name === 'lineHeight') {
          state.lineHeight = parseFloat(value);
          applyLineHeight();
          savePrefs();
          return;
        } else if (name === 'textWidth') {
          state.textWidth = parseInt(value, 10);
          applyTextWidth();
          savePrefs();
          return;
        } else if (name === 'fontAr') {
          state.fontAr = AR_FONTS.some((f) => f.id === value) ? value : state.fontAr;
          applyFontFamily();
          savePrefs();
          return;
        } else if (name === 'fontLat') {
          state.fontLat = LAT_FONTS.some((f) => f.id === value) ? value : state.fontLat;
          applyFontFamily();
          savePrefs();
          return;
        } else if (name === 'renderMode') {
          const doc = currentDoc();
          if (!doc) return;
          pullEditorInto(doc);
          doc.renderMode = (value === 'markdown') ? 'markdown' : 'plain';
          state.modes[doc.id] = doc.renderMode;
          savePrefs();
          updateSettingsUI();
          saveCurrentPosition();
          const y = window.scrollY;
          renderDoc();
          requestAnimationFrame(() => { window.scrollTo(0, y); updateProgress(); });
          return;
        }
      }
    }
    if (e.target.closest('#pickSaveDir')) {
      chooseSaveDir();
    }
  });

  tocPanel.addEventListener('click', (e) => e.stopPropagation());

  const searchInputDebounced = debounce(() => performSearch(searchInput.value), 150);
  searchInput.addEventListener('input', searchInputDebounced);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (typeof PDF !== 'undefined' && PDF.active) { if (e.shiftKey) PDF.prevSearchHit(); else PDF.nextSearchHit(); return; }
      if (e.shiftKey) prevMatch(); else nextMatch();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    }
  });

  document.addEventListener('click', (e) => {
    const inSettings = settingsPopover.contains(e.target) || settingsToggle.contains(e.target);
    const inTOC = tocPanel.contains(e.target) || tocToggle.contains(e.target);
    const inSidebar = sidebar.contains(e.target);
    const inMdGuide = (mdGuideEl && mdGuideEl.contains(e.target)) ||
      (footMdBtn && footMdBtn.contains(e.target));
    if (!inSettings && settingsPopover.classList.contains('is-open')) closeSettings();
    if (!inTOC && tocPanel.classList.contains('is-open')) closeTOC();
    if (!inMdGuide && mdGuideEl && mdGuideEl.classList.contains('is-open')) closeMdGuide();
  });

  window.addEventListener('resize', () => {
    if (settingsPopover.classList.contains('is-open')) positionPanel(settingsPopover, settingsToggle);
    if (tocPanel.classList.contains('is-open')) positionPanel(tocPanel, tocToggle);
    if (mdGuideEl && mdGuideEl.classList.contains('is-open') && footMdBtn) positionPanel(mdGuideEl, footMdBtn);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length) {
      loadFiles(e.target.files);
      e.target.value = '';
    }
  });

  /* زر «استيراد كتب» في المكتبة: اختيار عدة كتب PDF مرة واحدة —
     المتصفح: إدخال ملفات؛ سطح المكتب: حوار النظام متعدد الاختيار.
     التكرار يُمنع: نفس المسار أو نفس العنوان يعيد استخدام النسخة الموجودة */
  const libImportBtn = $('libImportBtn');
  const libImportInput = $('libImportInput');
  if (libImportBtn && libImportInput) {
    libImportBtn.addEventListener('click', async () => {
      if (state.desktop) {
        const paths = await Bridge.openDialog();
        if (!Array.isArray(paths) || !paths.length) return;
        let n = 0;
        for (const p of paths) {

          const path = typeof p === 'string' ? p : p.path;
          if (!path || !isPdfName(path)) continue;
          untombstonePath(path);
          const id = 'p-' + hashPath(path);
          let doc = state.docs.find(d => d.path === path);
          if (!doc) {
            doc = {id, title:baseName(path), path, kind:'pdf', size:p.size || 0, addedAt:Date.now()};
            state.docs.push(doc);
          }
          doc.ephemeral = false;
          Bridge.noteOpen(path);
          n++;
        }
        if (n) { toast(t('lib.importDone', { n: String(n) })); renderFileList(); setSideTab('library', false); }
        else toast(t('toast.cannotOpen'));
      } else {
        libImportInput.click();
      }
    });
    libImportInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length) {
        loadFiles(e.target.files);
        e.target.value = '';
        setSideTab('library', false);
      }
    });
  }

  /* زر «حذف الجميع»: تفريغ المكتبة من كل الكتب بتأكيد — الحذف نهائي
     (شواهد الحذف تمنع إحياء المسارات من قائمة الأحدث عند الإقلاع) */
  const libClearBtn = $('libClearBtn');
  if (libClearBtn) {
    libClearBtn.addEventListener('click', () => {
      const books = state.docs.filter((d) => d.kind === 'pdf' && !d.ephemeral);
      if (!books.length) { toast(t('lib.clearEmpty')); return; }
      openModal('confirm', '', {
        type: 'confirm',
        msg: t('lib.clearMsg', { n: String(books.length) }),
        yes: async () => {
          const ids = books.map((b) => b.id);
          books.forEach((b) => { if (b.path) tombstonePath(b.path); });
          await purgeDocsByIds(ids);
          renderFileList();
          toast(t('toast.deleted'));
        }
      });
    });
  }

  /* أزرار الشريط العلوي الجديدة */
  newBtn.addEventListener('click', () => openNewFileModal());
  editBtn.addEventListener('click', toggleEditor);
  saveBtn.addEventListener('click', saveActive);
  saveAsBtn.addEventListener('click', saveActiveAs);

  /* المحرر */
  paper.addEventListener('paste', (e) => {
    if (!wysiwygActive()) return;
    e.preventDefault();
    const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
    try { document.execCommand('insertText', false, txt); } catch (err) {}
  });
  /* مربعات المهام في المعاينة المنسقة: النقر يبدّلها ويكتب [ ]/[x] في مصدر
     الماركداون مباشرةً ويحفظ. العنصر مرسوم (.md-check) لأن حقول الإدخال
     الأصلية يعيدها Chrome إلى حالتها داخل contenteditable */
  paper.addEventListener('click', (e) => {
    const cb = e.target.closest('.md-check');
    if (!cb || !paper.contains(cb)) return;
    e.preventDefault();
    e.stopPropagation();
    if (applyTask(cb)) return;
    if (!wysiwygActive()) return;
    beforeEdit();
    cb.setAttribute('aria-checked', cb.getAttribute('aria-checked') === 'true' ? 'false' : 'true');
    const doc = currentDoc();
    if (doc) afterEdit('task');
  });
  window.addEventListener('resize', autoGrowEditor);

  /* النافذة المنبثقة (ملف جديد / إعادة تسمية / مجلد جديد) */
  const modalOkHandler = debounce(async () => {
    const kind = modalScrim.getAttribute('data-kind');
    const name = modalName.value.trim();
    if (modalAction) {
      if (modalAction.type === 'confirm') {
        await handleModalAction('');
        closeModal();
        return;
      }
      if (!name) { toast(t('toast.nameRequired')); return; }
      const handled = await handleModalAction(name);
      if (handled) closeModal();
      return;
    }
    if (kind === 'new') createNewFile();
  }, 120);
  modalOk.addEventListener('click', modalOkHandler);
  modalCancel.addEventListener('click', closeModal);
  modalScrim.addEventListener('click', (e) => { if (e.target === modalScrim) closeModal(); });
  modalTypeField.addEventListener('click', (e) => {
    const btn = e.target.closest('.settings-opt');
    if (!btn) return;
    modalTypeField.querySelectorAll('.settings-opt').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
  });
  modalName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); modalOk.click(); }
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
  });

  /* Ctrl + عجلة الفأرة: تكبير الخط (نصوص) أو التكبير (PDF) */
  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (typeof PDF !== 'undefined' && PDF.active) {
        PDF.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
      } else {
        stepFontSize(e.deltaY < 0 ? 1 : -1);
      }
    }
  }, { passive: false });

  window.addEventListener('scroll', onScroll, { passive: true });

  /* الإخفاء/الإغلاق/إعادة التحميل: زامن المحرر واكتب الكاش المتزامن فورًا
     حتى لو لم يكتمل الحفظ القرصي — لا تعديلات تضيع بين الجلسات */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { saveCurrentPosition(); flushEditorNow(); }
  });
  window.addEventListener('beforeunload', () => { flushEditorNow(); saveCurrentPosition(); PDF.closeIfActive && PDF.closeIfActive(true); });
  window.addEventListener('pagehide', () => { flushEditorNow(); saveCurrentPosition(); });
