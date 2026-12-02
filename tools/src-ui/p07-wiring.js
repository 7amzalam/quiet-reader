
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

  /* القائمة الجانبية — أقسام + أزرار أعلى */
  const sideOpenBtn = $('sideOpenBtn');
  const sideNewBtn  = $('sideNewBtn');
  if (sideOpenBtn) sideOpenBtn.addEventListener('click', openViaInput);
  if (sideNewBtn) sideNewBtn.addEventListener('click', () => openNewFileModal());
  const folderPickBtn = $('folderPickBtn');
  const folderNewBtn  = $('folderNewBtn');
  const folderNewFileBtn = $('folderNewFileBtn');
  const folderRefreshBtn = $('folderRefreshBtn');
  if (folderPickBtn) folderPickBtn.addEventListener('click', chooseSaveDir);
  if (folderNewBtn) folderNewBtn.addEventListener('click', () => openNewFolderModal(FS.virtual ? '' : state.saveDir));
  if (folderNewFileBtn) folderNewFileBtn.addEventListener('click', () => openNewFileModal(FS.virtual ? '' : state.saveDir));
  if (folderRefreshBtn) folderRefreshBtn.addEventListener('click', renderFolderTree);

  /* تمديد القائمة الجانبية بالسحب — العرض يُحفظ في التفضيلات ويعود بعد التحديث */
  const sideResize = $('sideResize');
  if (sideResize) {
    let resizing = false;
    sideResize.addEventListener('pointerdown', (e) => {
      if (window.innerWidth < 900) return;
      resizing = true;
      try { sideResize.setPointerCapture(e.pointerId); } catch (err) {}
      document.body.classList.add('is-resizing');
      e.preventDefault();
    });
    sideResize.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      const rtl = document.documentElement.getAttribute('dir') !== 'ltr';
      /* القائمة مثبتة على أحد الحافتين: العرض = المسافة من تلك الحافة */
      const w = Math.max(240, Math.min(520, rtl ? (window.innerWidth - e.clientX) : e.clientX));
      document.documentElement.style.setProperty('--side-w', w + 'px');
      state.sidebarW = w;
      savePrefsDebounced();
    });
    const endResize = (e) => {
      if (!resizing) return;
      resizing = false;
      document.body.classList.remove('is-resizing');
      savePrefs();
      if (e) e.preventDefault();
    };
    sideResize.addEventListener('pointerup', endResize);
    sideResize.addEventListener('pointercancel', endResize);
    /* العرض المحفوظ من جلسة سابقة */
    if (state.sidebarW >= 240) document.documentElement.style.setProperty('--side-w', state.sidebarW + 'px');
  }
  const libAddBooksBtn = $('libAddBooksBtn');
  if (libAddBooksBtn) libAddBooksBtn.addEventListener('click', addBooksViaInput);
  /* تفعيل أقسام القائمة الجانبية (فتح/طي + تثبيت) */
  initSideSections();
  /* تبويبات القائمة الجانبية الثلاثة (من التصميم الجديد) */
  initSideTabs();
  /* زر اللغة السريع في الشريط العلوي: تبديل فوري بين العربية وEnglish */
  const langQuickBtn = $('langQuick');
  if (langQuickBtn) langQuickBtn.addEventListener('click', () => {
    setLang(state.lang === 'ar' ? 'en' : 'ar');
  });
  renderSavedPagesUI();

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
    ar: { h1: 'عنوان رئيسي', h2: 'عنوان فرعي', bold: 'عريض', italic: 'مائل', code: 'كود مضمّن', list: 'قائمة نقطية', ordered: 'قائمة مرقّمة', task: 'مهمة (صندوق اختيار)', quote: 'اقتباس', link: 'رابط', table: 'جدول', fence: 'كتلة كود', hr: 'فاصل أفقي' },
    en: { h1: 'Main heading', h2: 'Sub heading', bold: 'Bold', italic: 'Italic', code: 'Inline code', list: 'Bullet list', ordered: 'Numbered list', task: 'Task checkbox', quote: 'Quote', link: 'Link', table: 'Table', fence: 'Code block', hr: 'Divider' }
  };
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
      box.textContent = mdSample(item);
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
      document.execCommand('copy');
      ta.remove();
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
    /* النقر خارج القائمة الجانبية يغلق قسم آخر الملفات المنسدل */
    if (!inSidebar && state.sections.recent) closeRecentsMenu();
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

  /* أزرار الشريط العلوي الجديدة */
  newBtn.addEventListener('click', () => openNewFileModal());
  editBtn.addEventListener('click', toggleEditor);
  saveBtn.addEventListener('click', saveActive);
  saveAsBtn.addEventListener('click', saveActiveAs);

  /* المحرر */
  editorArea.addEventListener('input', () => {
    updateEditorCount();
    autoGrowEditor();
    const doc = currentDoc();
    if (doc) markDirty(doc, true);
  });

  /* المعاينة القابلة للتحرير: كل كتابة في الورقة تُزامَن إلى ماركداون المصدر
     (مؤجلة ~600ms للحفاظ على مكان المؤشر)، واللصق نص عادي فقط */
  paper.addEventListener('input', () => {
    if (!wysiwygActive()) return;
    /* أثناء الملء التدريجي للملفات الكبيرة لا تُزامن ورقة ناقصة */
    if (paperFilling) return;
    const doc = currentDoc();
    if (!doc) return;
    if (wysiwygTimer) clearTimeout(wysiwygTimer);
    wysiwygTimer = setTimeout(() => { wysiwygTimer = null; syncFromPaper(doc); }, 600);
  });
  paper.addEventListener('paste', (e) => {
    if (!wysiwygActive()) return;
    e.preventDefault();
    const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
    try { document.execCommand('insertText', false, txt); } catch (err) {}
  });

  /* =====================================================
     بطاقات الكلمات (كلمة==المعنى) — خط أسفل الكلمة بلون مستوى
     التذكّر والمعنى مخفي خلف بطاقة منبثقة (فكرة شبيهة بـ Anki
     بلا تكرار متباعد): اكتب كلمة ثم == ثم المعنى ثم Enter
     ===================================================== */
  const WC_LEVELS = [['easy', 'wcard.easy'], ['mid', 'wcard.mid'], ['hard', 'wcard.hard']];

  function wcMap(docId) {
    if (!state.wordCards[docId]) state.wordCards[docId] = {};
    return state.wordCards[docId];
  }
  function getCard(docId, word) {
    return (state.wordCards[docId] || {})[word] || null;
  }
  function setCard(docId, word, meaning, level) {
    wcMap(docId)[word] = { m: meaning, l: level || 'mid' };
    savePrefsDebounced();
  }
  function wcSafeSel(s) {
    return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&');
  }

  let wcPop = null;
  function wcOutside(e) {
    if (wcPop && !wcPop.contains(e.target) && !e.target.closest('.wcard')) closeWcardPopover();
  }
  function closeWcardPopover() {
    if (!wcPop) return;
    wcPop.remove();
    wcPop = null;
    document.removeEventListener('pointerdown', wcOutside, true);
  }
  function showWcardPopover(span) {
    closeWcardPopover();
    const doc = currentDoc();
    if (!doc) return;
    const word = span.getAttribute('data-w') || span.textContent || '';
    const stored = getCard(doc.id, word);
    const meaning = span.getAttribute('data-m') || (stored && stored.m) || '';
    const pop = document.createElement('div');
    pop.className = 'wcard-pop';
    pop.setAttribute('dir', 'auto');
    const wEl = document.createElement('div');
    wEl.className = 'wcard-pop__word';
    wEl.textContent = word;
    const lbl = document.createElement('div');
    lbl.className = 'wcard-pop__label';
    lbl.textContent = t('wcard.meaning');
    const mEl = document.createElement('div');
    mEl.className = 'wcard-pop__meaning';
    mEl.textContent = meaning;
    const dots = document.createElement('div');
    dots.className = 'wcard-pop__dots';
    const cur = (stored && stored.l) || span.getAttribute('data-l') || 'mid';
    WC_LEVELS.forEach(([lv, key]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wcard-dot wcard-dot--' + lv + (lv === cur ? ' is-on' : '');
      b.title = t(key);
      b.setAttribute('aria-label', t(key));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        setCard(doc.id, word, meaning, lv);
        span.setAttribute('data-l', lv);
        paper.querySelectorAll('.wcard[data-w="' + wcSafeSel(word) + '"]').forEach((s) => s.setAttribute('data-l', lv));
        dots.querySelectorAll('.wcard-dot').forEach((d) => d.classList.remove('is-on'));
        b.classList.add('is-on');
      });
      dots.appendChild(b);
    });
    const hint = document.createElement('div');
    hint.className = 'wcard-pop__hint';
    hint.textContent = t('wcard.hint');
    pop.appendChild(wEl);
    pop.appendChild(lbl);
    pop.appendChild(mEl);
    pop.appendChild(dots);
    pop.appendChild(hint);
    document.body.appendChild(pop);
    /* تحت الكلمة مع تثبيت داخل حدود الشاشة */
    const r = span.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    let x = r.left + r.width / 2 - pr.width / 2;
    x = Math.max(8, Math.min(window.innerWidth - pr.width - 8, x));
    let y = r.bottom + 8;
    if (y + pr.height > window.innerHeight - 8) y = r.top - pr.height - 8;
    pop.style.left = x + 'px';
    pop.style.top = Math.max(8, y) + 'px';
    wcPop = pop;
    setTimeout(() => document.addEventListener('pointerdown', wcOutside, true), 0);
  }

  /* نقر كلمة مُبطّقة → بطاقة المعنى + تغيير اللون */
  paper.addEventListener('click', (e) => {
    const w = e.target.closest('.wcard');
    if (!w || !paper.contains(w)) return;
    e.preventDefault();
    showWcardPopover(w);
  });

  /* Enter بعد «كلمة==معنى» في الورقة → تحويل فوري إلى بطاقة واختيار اللون */
  paper.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey) return;
    if (!wysiwygActive()) return;
    if (typeof PDF !== 'undefined' && PDF.active) return;
    const sel = window.getSelection();
    if (!sel.rangeCount) return;
    const rng = sel.getRangeAt(0);
    if (!rng.collapsed) return;
    const node = rng.startContainer;
    if (node.nodeType !== 3) return;
    /* التقاط إزاحة المؤشر قبل أي نقل — نقل العقدة يعيد ضبط المدى الحي */
    const caretOffset = rng.startOffset;
    /* نص عاري مباشرة داخل الورقة (ورقة كانت فارغة): ادفعه داخل فقرة أولًا
       حتى تبقى البطاقة داخل كتلة قابلة للتسلسل */
    if (node.parentNode === paper) {
      const p = document.createElement('p');
      paper.insertBefore(p, node);
      p.appendChild(node);
    }
    const upto = node.textContent.slice(0, caretOffset);
    const m = upto.match(/([^\s=\n]+)==([^\n=]+)$/);
    if (!m) return;
    e.preventDefault();
    const doc = currentDoc();
    if (!doc) return;
    const word = m[1];
    const meaning = m[2].trim();
    if (!meaning) return;
    const r2 = document.createRange();
    r2.setStart(node, caretOffset - m[0].length);
    r2.setEnd(node, caretOffset);
    r2.deleteContents();
    const existing = getCard(doc.id, word);
    const lvl = existing && existing.l ? existing.l : 'mid';
    const span = document.createElement('span');
    span.className = 'wcard';
    span.setAttribute('data-w', word);
    span.setAttribute('data-m', meaning);
    span.setAttribute('data-l', lvl);
    span.textContent = word;
    r2.insertNode(span);
    r2.setEndAfter(span);
    r2.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r2);
    setCard(doc.id, word, meaning, lvl);
    paper.dispatchEvent(new Event('input', { bubbles: true }));
    showWcardPopover(span);
  });

  /* =====================================================
     رسالة الترحيب — أولًا اختيار اللغة (الخطوة 0) ثم ثلاث
     خطوات تعريفية، مرة واحدة في أول تشغيل على أي جهاز
     ===================================================== */
  const welcomeEl = $('welcomeOverlay');
  let welcomeStep = 0;
  let welcomeLangChosen = false;
  function setWelcomeSlide(n) {
    welcomeStep = n;
    if (!welcomeEl) return;
    welcomeEl.querySelectorAll('.welcome__slide').forEach((s) => s.classList.toggle('is-active', s.getAttribute('data-slide') === String(n)));
    welcomeEl.querySelectorAll('.welcome__dot').forEach((d) => d.classList.toggle('is-on', d.getAttribute('data-dot') === String(n)));
    /* خطوة اللغة: بلا نقاط تقدم ولا تخطٍّ ولا تالٍ — الاختيار هو الزر */
    welcomeEl.classList.toggle('is-lang', n === 0);
    const next = $('welcomeNext');
    if (next) next.textContent = t(n >= 3 ? 'welcome.start' : 'welcome.next');
  }
  function showWelcome() {
    if (!welcomeEl) return;
    welcomeEl.hidden = false;
    requestAnimationFrame(() => welcomeEl.classList.add('is-open'));
    /* لغة الواجهة أولًا — ثم خطوات التعريف */
    setWelcomeSlide(welcomeLangChosen ? 1 : 0);
  }
  function closeWelcome() {
    state.onboarded = true;
    savePrefs();
    if (!welcomeEl) return;
    welcomeEl.classList.remove('is-open');
    setTimeout(() => { welcomeEl.hidden = true; }, 260);
  }
  if (welcomeEl) {
    const nextBtn = $('welcomeNext');
    const skipBtn = $('welcomeSkip');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      if (welcomeStep >= 3) closeWelcome();
      else if (welcomeStep >= 1) setWelcomeSlide(welcomeStep + 1);
    });
    if (skipBtn) skipBtn.addEventListener('click', () => {
      welcomeLangChosen = true; /* التخطي يبقي اللغة الحالية */
      closeWelcome();
    });
    welcomeEl.querySelectorAll('.welcome__lang').forEach((b) => {
      b.addEventListener('click', () => {
        const lang = b.getAttribute('data-lang') === 'en' ? 'en' : 'ar';
        setLang(lang);
        applyLanguage();
        welcomeLangChosen = true;
        savePrefsDebounced();
        setWelcomeSlide(1);
      });
    });
  }
  editorArea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = editorArea.selectionStart, epos = editorArea.selectionEnd;
      editorArea.value = editorArea.value.slice(0, s) + '  ' + editorArea.value.slice(epos);
      editorArea.selectionStart = editorArea.selectionEnd = s + 2;
      autoGrowEditor();
    }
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

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveCurrentPosition();
  });
  window.addEventListener('beforeunload', () => { saveCurrentPosition(); PDF.closeIfActive && PDF.closeIfActive(true); });
  window.addEventListener('pagehide', saveCurrentPosition);
