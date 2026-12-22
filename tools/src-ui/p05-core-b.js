
  /* =====================================================
     SIDEBAR
     ===================================================== */
  function applySidebar(animate) {
    bodyEl.setAttribute('data-sidebar', state.side);
    bodyEl.classList.toggle('sidebar-open', state.sidebarOpen);
    sidebarToggle.setAttribute('aria-expanded', state.sidebarOpen ? 'true' : 'false');
    applySideWidth();
    applyThumbsSide();
    if (animate === false) {
      [sidebar, scrim].forEach((el) => { el.style.transition = 'none'; });
      requestAnimationFrame(() => {
        [sidebar, scrim].forEach((el) => { el.style.transition = ''; });
      });
    }
  }

  /* =====================================================
     سحب حافة القائمة الجانبية لتكبير/تصغير عرضها — يُحفظ في التفضيلات
     ===================================================== */
  const SIDE_W_MIN = 240, SIDE_W_MAX = 560;
  function applySideWidth() {
    const w = Math.min(SIDE_W_MAX, Math.max(SIDE_W_MIN, state.sideW || 300));
    state.sideW = w;
    document.documentElement.style.setProperty('--side-w', w + 'px');
    if (typeof sideResizer !== 'undefined' && sideResizer) sideResizer.hidden = !state.sidebarOpen;
  }
  function wireSideResizer() {
    if (!sideResizer) return;
    let dragging = false, startX = 0, startW = 300;
    sideResizer.addEventListener('pointerdown', (e) => {
      dragging = true; startX = e.clientX; startW = state.sideW || 300;
      sideResizer.classList.add('is-dragging');
      try { sideResizer.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    sideResizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      /* القائمة يسارًا: السحب يمينًا يوسعها — يمينًا: السحب يسارًا يوسعها */
      const next = (state.side === 'left') ? startW + dx : startW - dx;
      state.sideW = Math.min(SIDE_W_MAX, Math.max(SIDE_W_MIN, next));
      applySideWidth();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      sideResizer.classList.remove('is-dragging');
      savePrefs();
    };
    sideResizer.addEventListener('pointerup', end);
    sideResizer.addEventListener('pointercancel', end);
    sideResizer.addEventListener('dblclick', () => { state.sideW = 300; applySideWidth(); savePrefs(); });
  }
  function toggleSidebar() {
    state.sidebarOpen = !state.sidebarOpen;
    applySidebar(true);
  }
  function switchSide() {
    state.sideAuto = false;
    state.side = state.side === 'left' ? 'right' : 'left';
    applySidebar(true);
    savePrefs();
  }

  /* لوحة مصغرات PDF في الجهة المقابلة لقائمة المكتبة دائمًا */
  function applyThumbsSide() {
    bodyEl.setAttribute('data-thumbs-side', state.side === 'left' ? 'right' : 'left');
  }
  function closeLibrarySidebar() {
    if (!state.sidebarOpen) return;
    state.sidebarOpen = false;
    applySidebar(true);
  }

  /* =====================================================
     تبويبات الشريط الجانبي — الملفات / المكتبة / المحفوظة
     (التصميم الجديد: مؤشر منزلق + ذاكرة تمرير لكل تبويب)
     ===================================================== */
  const SEG_IDS = { files: 'panelFiles', library: 'panelLibrary', saved: 'panelSaved' };
  const tabScrollMem = { files: 0, library: 0, saved: 0 };

  function moveSegIndicator() {
    const seg = $('segTabs');
    const ind = seg ? seg.querySelector('.segmented__ind') : null;
    const active = seg ? seg.querySelector('.segmented__btn.is-active') : null;
    if (!seg || !ind || !active) return;
    const r = active.getBoundingClientRect();
    const pr = seg.getBoundingClientRect();
    if (!pr.width) return;
    ind.style.width = r.width + 'px';
    ind.style.transform = 'translateX(' + (r.left - pr.left) + 'px)';
  }

  function setSideTab(tab, persist) {
    if (!SEG_IDS[tab]) tab = 'files';
    if (sideScrollEl && state.sideTab !== tab) tabScrollMem[state.sideTab] = sideScrollEl.scrollTop;
    state.sideTab = tab;
    const seg = $('segTabs');
    if (seg) {
      seg.querySelectorAll('.segmented__btn').forEach((b) => {
        const on = b.getAttribute('data-tab') === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    for (const key in SEG_IDS) {
      const panel = $(SEG_IDS[key]);
      if (panel) panel.classList.toggle('is-active', key === tab);
    }
    if (tab === 'library') renderFileList();
    if (tab === 'saved') renderSavedPagesUI();
    if (persist !== false) savePrefsDebounced();
    requestAnimationFrame(() => {
      moveSegIndicator();
      if (sideScrollEl) sideScrollEl.scrollTop = tabScrollMem[tab] || 0;
    });
  }

  function initSideTabs() {
    const seg = $('segTabs');
    if (seg) {
      seg.addEventListener('click', (e) => {
        const btn = e.target.closest('.segmented__btn');
        if (btn) setSideTab(btn.getAttribute('data-tab'));
      });
      seg.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const btns = Array.from(seg.querySelectorAll('.segmented__btn'));
        const idx = btns.findIndex((b) => b.classList.contains('is-active'));
        const next = e.key === 'ArrowLeft' ? idx + 1 : idx - 1;
        const target = btns[(next + btns.length) % btns.length];
        setSideTab(target.getAttribute('data-tab'));
        target.focus();
      });
    }
    window.addEventListener('resize', moveSegIndicator);
    setSideTab(state.sideTab, false);
  }

  /* =====================================================
     FOCUS MODE
     ===================================================== */
  function setFocus(enabled) {
    state.focus = !!enabled;
    bodyEl.classList.toggle('focus-mode', state.focus);
    focusToggle.setAttribute('aria-pressed', state.focus ? 'true' : 'false');
    if (state.focus) {
      closeSearch();
      closeSettings();
      closeTOC();
    }
  }
  function toggleFocus() { setFocus(!state.focus); }

  /* =====================================================
     SCROLL / PROGRESS / HEADER AUTO-HIDE
     ===================================================== */
  let lastScrollY = 0;
  let headerHidden = false;
  let ticking = false;

  function updateProgress() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.width = (pct * 100).toFixed(2) + '%';
  }
  function setHeaderHidden(hidden) {
    if (state.focus) hidden = true;
    if (headerHidden === hidden) return;
    headerHidden = hidden;
    topbar.classList.toggle('is-hidden', hidden);
  }

  /* =====================================================
     READING POSITION MEMORY
     ===================================================== */
  function saveCurrentPosition() {
    /* أثناء نافذة استعادة الموضع: احفظ لاحقًا — لا تدمّر القيمة المحفوظة الآن */
    if (Date.now() < restoreHoldUntil) return;
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.savePosition(); return; }
    if (!state.activeId) return;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const percent = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    state.positions[state.activeId] = percent;
    savePrefsDebounced();
  }
  const schedulePositionSave = debounce(saveCurrentPosition, 500);
  /* نافذة كبح: أثناء استعادة الموضع لا يُسمح لأي حفظ موضع أن يدمّر القيمة
     المحفوظة (استعادة على مستند بلا قياسات → تمرير أعلى → حدث تمرير →
     حفظ 0 فوق الموضع الصحيح) */
  let restoreHoldUntil = 0;

  function restorePosition(docId) {
    const percent = state.positions[docId];
    if (typeof percent !== 'number' || percent <= 0.002) {
      window.scrollTo(0, 0);
      return;
    }
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    /* من كان يقرأ عند النهاية (>=0.998) تُستعاد قراءته عند النهاية لا عند البداية */
    window.scrollTo(0, percent >= 0.998 ? max : Math.round(max * percent));
  }

  /* استعادة موضع القراءة بعد استقرار قياسات العرض — المستند قد يكون بلا ارتفاع
     فعلي في الإطار الأول (المحتوى لم يُنسق بعد) فننتظر ثبات القياس قبل القفز،
     ثم إعادة ضبط واحدة إن تغيّرت القياسات لاحقًا (الخطوط/نمو المحرر).
     كل تمريرة تتحقق أن الملف ما زال هو النشط: تمريرة متأخرة لملف مغادر
     يجب ألا تقتلع تمرير الملف المعروض حاليًا */
  function restorePositionSoon(docId) {
    let tries = 0;
    let lastMax = -1;
    restoreHoldUntil = Date.now() + 600;
    const attempt = () => {
      if (state.activeId !== docId) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      /* انتظر حتى تستقر القياسات (إطاران متتاليان بنفس الارتفاع) — بحد 14 إطارًا */
      if (max !== lastMax && tries < 14) { tries++; lastMax = max; requestAnimationFrame(attempt); return; }
      restorePosition(docId);
      lastScrollY = window.scrollY;
      setHeaderHidden(false);
      updateProgress();
      restoreHoldUntil = Date.now() + 600;
      const applied = window.scrollY;
      setTimeout(() => {
        if (state.activeId !== docId) return; /* الملف تغير — التمرير للنشط فقط */
        if (Math.abs(window.scrollY - applied) >= 4) return; /* المستخدم تحرك — نحترم */
        restorePosition(docId);
        lastScrollY = window.scrollY;
        updateProgress();
      }, 200);
    };
    requestAnimationFrame(attempt);
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = window.scrollY;
      const moved = Math.abs(y - lastScrollY);
      if (moved > 8) {
        if (settingsPopover.classList.contains('is-open')) closeSettings();
        if (tocPanel.classList.contains('is-open')) closeTOC();
      }
      updateProgress();
      if (searchState.isOpen) {
        setHeaderHidden(false);
      } else if (typeof PDF !== 'undefined' && PDF.active) {
        /* في وضع PDF يبقى الشريط العلوي وشريط أدوات PDF ظاهرين دائمًا */
        setHeaderHidden(false);
      } else if (!state.focus) {
        const dy = y - lastScrollY;
        if (y <= 32) setHeaderHidden(false);
        else if (dy > 6 && y > 80) setHeaderHidden(true);
        else if (dy < -6) setHeaderHidden(false);
      }
      lastScrollY = y;
      schedulePositionSave();
    });
  }

  /* =====================================================
     ENCODING / BINARY / DIRECTION UTILITIES
     ===================================================== */
  function looksBinary(u8) {
    const n = Math.min(u8.length, 8000);
    if (!n) return false;
    let ctrl = 0;
    for (let i = 0; i < n; i++) {
      const b = u8[i];
      if (b === 0) return true;
      if (b < 7 || (b > 13 && b < 27)) ctrl++;
    }
    return (ctrl / n) > 0.06;
  }

  function decodeBytes(buf) {
    const u8 = new Uint8Array(buf);
    if (!u8.length) return { text: '', encoding: 'utf-8' };
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) {
      return { text: new TextDecoder('utf-8').decode(u8), encoding: 'utf-8' };
    }
    if (u8[0] === 0xFF && u8[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(u8), encoding: 'utf-16le' };
    }
    if (u8[0] === 0xFE && u8[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(u8), encoding: 'utf-16be' };
    }
    if (looksBinary(u8)) return null;
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(u8), encoding: 'utf-8' };
    } catch (e) { /* ليس UTF-8 — جرّب الترميزات القديمة */ }
    let high = 0;
    const n = Math.min(u8.length, 4096);
    for (let k = 0; k < n; k++) { const b = u8[k]; if (b >= 0xC0 && b <= 0xFF) high++; }
    const enc = (high / n) > 0.12 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(enc).decode(u8), encoding: enc };
  }

  const RTL_CHAR = /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  const LTR_CHAR = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;

  function detectDir(text) {
    const s = String(text || '').slice(0, 4000);
    for (let i = 0; i < s.length; i++) {
      const ch = s.charAt(i);
      if (RTL_CHAR.test(ch)) return 'rtl';
      if (LTR_CHAR.test(ch)) return 'ltr';
    }
    return null;
  }

  function detectLang(dir, text) {
    if (dir === 'rtl') {
      const s = String(text || '').slice(0, 4000);
      return /[\u0590-\u05FF]/.test(s) ? 'he' : 'ar';
    }
    return 'en';
  }

  /* توحيد عربي للبحث (يُجرد التشكيل ويوحّد الألف والهاء والياء) */
  function buildNorm(s) {
    let norm = '';
    const map = [];
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if ((code >= 0x64B && code <= 0x65F) || code === 0x670) continue;
      let c = s.charAt(i).toLowerCase();
      if ('أإآٱ'.indexOf(c) !== -1) c = 'ا';
      else if (c === 'ة') c = 'ه';
      else if (c === 'ى') c = 'ي';
      else if (c === 'ئ' || c === 'ؤ') c = 'ء';
      norm += c;
      map.push(i);
    }
    return { norm: norm, map: map };
  }

  /* اتجاه المحتوى داخل الورقة فقط — اتجاه الواجهة تديره لغة البرنامج */
  function applyDirection(doc) {
    const detected = doc ? detectDir(doc.body) : null;
    const dir = detected || state.uiDir;
    paper.setAttribute('dir', dir);
    paper.setAttribute('lang', detectLang(dir, doc ? doc.body : ''));
  }

  /* =====================================================
     DOCUMENTS / LIBRARY
     ===================================================== */
  let docCounter = 0;

  function collectDocsFromDOM() {
    const nodes = document.querySelectorAll('script[type="text/markdown"]');
    const docs = [];
    nodes.forEach((node) => {
      let id = node.getAttribute('data-doc-id');
      if (!id) { id = 'doc-' + (++docCounter); node.setAttribute('data-doc-id', id); }
      const title = node.getAttribute('data-doc-title') || 'Untitled';
      /* نماذج مدمجة: توقيت ثابت 0 كي لا تقفز فوق ملفات المستخدم في كل إقلاع —
         وترتفع في الترتيب بمجرد قراءتها (openedAt) */
      docs.push({ id: id, title: title, body: node.textContent || '', path: '', md: true, renderMode: '', kind: 'text', addedAt: 0, savedAt: 0 });
    });
    return docs;
  }

  function upsertDocFromRecord(rec) {
    const candidate='p-'+hashPath(rec.path);
    const id=state.docs.some(x=>x.id===candidate && x.path!==rec.path)?freshId('p-'):candidate;
    let doc = state.docs.find((d) => d.path === rec.path && d.kind === 'text');
    if (doc && (state.dirty[doc.id] || doc.writing || doc.id === state.activeId)) {
      state.lastAddedId = doc.id;
      return doc;
    }
    if (doc) {
      if (doc.body !== rec.text) histories.delete(doc);
      doc.title = rec.name || doc.title;
      doc.body = rec.text;
      doc.md = !!rec.md;
      doc.path = rec.path;
      doc.renderMode = '';
    } else {
      doc = { id: id, title: rec.name || 'Untitled', body: rec.text, path: rec.path, md: !!rec.md, renderMode: '', kind: 'text' };
      doc.addedAt = Date.now();
      state.docs.push(doc);
    }
    doc.baseline = rec.text;
    state.lastAddedId = doc.id;
    return doc;
  }

  function addBrowserDoc(name, text) {
    docCounter++;
    const doc = { id: freshId('doc-user-'), title: name || 'Untitled', body: text, path: '', md: isMarkdownName(name), renderMode: '', kind: 'text' };
    doc.addedAt = Date.now();
    doc.savedAt = doc.addedAt;
    doc.baseline = text;
    doc.title = uniqueVirtualName('', doc.title);
    state.docs.push(doc);
    state.lastAddedId = doc.id;
    return doc;
  }

  function readingMinutes(words) {
    return Math.max(1, Math.round(words / 200));
  }

  /* --- آخر الملفات (3 في الواجهة + القائمة الكاملة) --- */
  let recentsCache = [];

  function pushRecentName(doc) {
    if (!doc.title || doc.ephemeral) return;
    recentsCache = recentsCache.filter((r) => r.title !== doc.title);
    recentsCache.unshift({ title: doc.title, id: doc.id, path: doc.path || '', ts: Date.now() });
    recentsCache = recentsCache.slice(0, RECENTS_MAX);
  }

  /* وقت نسبي مختصر: الآن / قبل ٥ د / أمس */
  function fmtRel(ts) {
    if (!ts) return '';
    const d = Date.now() - ts;
    if (d < 60000) return t('time.now');
    if (d < 3600000) return t('time.min', { n: Math.max(1, Math.floor(d / 60000)) });
    if (d < 86400000) return t('time.hour', { n: Math.max(1, Math.floor(d / 3600000)) });
    if (d < 172800000) return t('time.day');
    return t('time.days', { n: Math.floor(d / 86400000) });
  }

  /* «آخر الملفات» تُعرض في شاشة البداية فقط — بلا قسم في القائمة الجانبية.
     recentsCache يغذي شاشة البداية، والدالة تبقى no-op لكل مستدعياتها القديمة */
  function renderRecentsUI() {
  }

  /* «آخر الملفات» تُعرض الآن في شاشة البداية فقط — بلا قسم منسدل في القائمة */

  async function reopenRecentPath(path) {
    /* كتب PDF: تُفتح عبر مسار محلي مباشر (قراءة الملف كنص لا تنطبق عليها) */
    if (isPdfName(path) && Bridge.kind !== 'browser') { await openLocalPath(path); return; }
    const recs = await Bridge.readPaths([path]);
    const rec = recs && recs[0];
    if (rec && rec.ok) {
      const doc = upsertDocFromRecord(rec);
      renderFileList();
      openDoc(doc.id);
    } else {
      toast(t('toast.nothingToSave'));
    }
  }

  function fmtSavedDate(ts) {
    if (!ts) return '';
    try {
      return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar' : 'en',
        { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ts));
    } catch (e) { return ''; }
  }

  /* عدّاد كلمات مخزّن — لا يُعاد حسابه مع كل رسم للقائمة */
  function docWords(doc) {
    const len = doc.body ? doc.body.length : 0;
    if (typeof doc._words === 'number' && doc._wordsLen === len) return doc._words;
    doc._wordsLen = len;
    doc._words = wordCount(doc.body || '');
    return doc._words;
  }

  /* آخر نشاط للملف: آخر إضافة أو آخر حفظ أو آخر قراءة — الأحدث في الأعلى دائمًا */
  function docActivity(doc) {
    return Math.max(doc.savedAt || 0, doc.addedAt || 0, state.openedAt[doc.id] || 0);
  }

  /* بطاقة كتاب — التصميم الجديد: غلاف بلون مشتق من العنوان + شريط تقدم + عدد الصفحات */
  function bookHue(title) {
    const s = String(title || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h % 360;
  }

  function buildBookCard(doc) {
    const th = state.thumbs[doc.id] || null;
    const pages = th && th.pages ? th.pages : 0;
    const lastPage = th && th.lastPage ? th.lastPage : (state.positions[doc.id] && state.positions[doc.id].page) || 0;
    const pct = pages && lastPage ? Math.max(0, Math.min(100, Math.round((lastPage / pages) * 100))) : 0;

    const item = document.createElement('article');
    item.className = 'book-card' + (doc.id === state.activeId ? ' is-active' : '');
    item.setAttribute('data-id', doc.id);
    item.setAttribute('dir', 'auto');
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.title = doc.title;
    if (doc.id === state.activeId) item.setAttribute('aria-current', 'true');

    /* الغلاف: صورة الغلاف المصغرة إن وُجدت وإلا حرف العنوان بلون مشتق */
    const cover = document.createElement('span');
    cover.className = 'book-cover';
    cover.style.setProperty('--h', String(bookHue(doc.title)));
    if (th && th.cover) {
      const img = document.createElement('img');
      img.src = th.cover;
      img.alt = '';
      img.loading = 'lazy';
      cover.appendChild(img);
    } else {
      const letter = document.createElement('span');
      letter.textContent = String(doc.title || '').trim().charAt(0) || '•';
      cover.appendChild(letter);
    }
    item.appendChild(cover);

    const body = document.createElement('div');
    body.className = 'book-body';
    const title = document.createElement('h3');
    title.className = 'book-title';
    title.setAttribute('dir', 'auto');
    title.textContent = doc.title;
    body.appendChild(title);
    const author = document.createElement('p');
    author.className = 'book-author';
    author.setAttribute('dir', 'auto');
    author.textContent = doc.size ? t('lib.author') + ' · ' + fmtBytes(doc.size) : t('lib.author');
    body.appendChild(author);
    const meta = document.createElement('div');
    meta.className = 'book-meta';
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.title = t('book.progress', { n: pct });
    const fill = document.createElement('i');
    fill.style.width = pct + '%';
    bar.appendChild(fill);
    meta.appendChild(bar);
    const pagesEl = document.createElement('span');
    pagesEl.className = 'book-pages';
    pagesEl.textContent = lastPage && pages ? (lastPage + ' / ' + fmtCount(pages)) : (pages ? '0 / ' + fmtCount(pages) : 'PDF');
    if (lastPage) pagesEl.title = t('book.page', { n: lastPage });
    meta.appendChild(pagesEl);
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'mini-btn';
    del.setAttribute('data-action', 'delete');
    del.setAttribute('aria-label', t('aria.delete', { t: doc.title }));
    del.setAttribute('title', t('aria.deleteTitle'));
    del.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-trash"></use></svg>';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteDocUI(doc);
    });
    meta.appendChild(del);
    body.appendChild(meta);
    item.appendChild(body);

    item.addEventListener('click', () => openDoc(doc.id));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDoc(doc.id); }
    });
    return item;
  }

  function renderFileList() {
    if (!fileList) return;
    fileList.replaceChildren();
    /* المكتبة = الكتب فقط (PDF) — الملفات النصية تعيش داخل شجرة الملفات */
    const visible = state.docs.filter((d) => d.kind === 'pdf' && !d.ephemeral);
    const sorted = visible.slice().sort((a, b) => docActivity(b) - docActivity(a));
    if (fileCount) fileCount.textContent = String(sorted.length);
    if (!sorted.length) {
      fileList.innerHTML = '<div class="empty">' +
        '<div class="empty__ico"><svg class="ico" aria-hidden="true"><use href="#i-book"></use></svg></div>' +
        '<div class="empty__title">' + escapeHtml(t('empty.libTitle')) + '</div>' +
        '<p class="empty__text">' + escapeHtml(t('empty.libText')) + '</p>' +
        '</div>';
      return;
    }
    sorted.forEach((doc) => {
      fileList.appendChild(buildBookCard(doc));
    });
  }

  /* شاشة البداية: نص الترحيب + آخر 3 ملفات + أزرار */
  function buildHomeHTML() {
    let cards = '';
    recentsCache.slice(0, RECENTS_HOME).forEach((r) => {
      cards += '<button type="button" class="home-card" data-recent-id="' + r.id + '" data-recent-path="' + String(r.path).replace(/"/g, '&quot;') + '">' +
        '<svg class="home-card__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"></path><path d="M13 5v4h4"></path></svg>' +
        '<span class="home-card__name" dir="auto">' + escapeHtml(r.title) + '</span></button>';
    });
    const cardsBlock = cards
      ? '<div class="home-cards"><span class="home-cards__label">' + escapeHtml(t('home.recent')) + '</span>' + cards + '</div>'
      : '';
    return '<div class="paper-empty" dir="auto">' + escapeHtml(t('home.empty')) + '</div>' +
      cardsBlock +
      '<div class="home-actions">' +
      '<button type="button" class="home-btn home-btn--primary" id="homeOpenBtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4"></path><path d="m7.5 8.5 4.5-4.5 4.5 4.5"></path><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"></path></svg>' + escapeHtml(t('home.open')) + '</button>' +
      '<button type="button" class="home-btn" id="homeNewBtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>' + escapeHtml(t('home.new')) + '</button>' +
      '</div>';
  }

  function wireHomeEvents() {
    const openBtn = $('homeOpenBtn');
    const newBtnH = $('homeNewBtn');
    if (openBtn) openBtn.addEventListener('click', openViaInput);
    if (newBtnH) newBtnH.addEventListener('click', () => openNewFileModal());
    paper.querySelectorAll('[data-recent-id]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-recent-id');
        const path = el.getAttribute('data-recent-path') || '';
        if (state.docs.find((d) => d.id === id)) openDoc(id);
        else if (path) reopenRecentPath(path);
      });
    });
  }

  /* =====================================================
     الصفحات المحفوظة — مصنّفة حسب عنوان الكتاب، الأحدث في الأعلى
     ===================================================== */
  function recordSavedPage(book, page, docId) {
    const name = String(book || '').replace(/\.pdf$/i, '').trim() || 'PDF';
    /* نفس الصفحة من نفس الكتاب: تُحدَّث في الأعلى بدل التكرار */
    state.savedPages = state.savedPages.filter((p) => !(p.book === name && p.page === page && p.docId === docId));
    state.savedPages.unshift({ book: name, page: page, ts: Date.now(), docId: docId || '' });
    if (state.savedPages.length > 300) state.savedPages.length = 300;
    savePrefsDebounced();
    renderSavedPagesUI();
  }

  /* إزالة صفحة محفوظة من التخزين الفعلي (التفضيلات) ثم إعادة الرسم */
  function deleteSavedPage(p) {
    state.savedPages = state.savedPages.filter((x) => !(x.book === p.book && x.page === p.page && x.docId === p.docId));
    savePrefsDebounced();
    renderSavedPagesUI();
    toast(t('toast.removed'));
  }

  function renderSavedPagesUI() {
    const list = $('pagesList');
    if (!list) return;
    list.replaceChildren();
    if (!state.savedPages.length) {
      list.innerHTML = '<div class="empty">' +
        '<div class="empty__ico"><svg class="ico" aria-hidden="true"><use href="#i-bookmark"></use></svg></div>' +
        '<div class="empty__title">' + escapeHtml(t('empty.savedTitle')) + '</div>' +
        '<p class="empty__text">' + escapeHtml(t('empty.savedText')) + '</p>' +
        '</div>';
      return;
    }
    /* مجموعة لكل كتاب — المجموعة الأحدث حفظًا تظهر أولًا */
    const groups = new Map();
    state.savedPages.forEach((p) => {
      const key = p.docId || ('book:' + p.book);
      if (!groups.has(key)) groups.set(key, { book: p.book, docId: p.docId, items: [], ts: 0 });
      const g = groups.get(key);
      g.items.push(p);
      g.ts = Math.max(g.ts, p.ts || 0);
    });
    Array.from(groups.values())
      .sort((a, b) => b.ts - a.ts)
      .forEach((g) => {
        g.items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
        const group = document.createElement('div');
        group.className = 'saved-group';
        const head = document.createElement('div');
        head.className = 'saved-head';
        head.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-book"></use></svg>';
        const bookName = document.createElement('span');
        bookName.className = 'saved-book';
        bookName.setAttribute('dir', 'auto');
        bookName.textContent = g.book;
        bookName.title = g.book;
        head.appendChild(bookName);
        const count = document.createElement('span');
        count.className = 'saved-count';
        count.textContent = String(g.items.length);
        count.title = g.items.length + ' × ' + t('pages.pageN', { n: 1 }).replace('1', '');
        head.appendChild(count);
        group.appendChild(head);
        const ul = document.createElement('ul');
        ul.className = 'saved-list';
        g.items.forEach((p) => {
          const li = document.createElement('li');
          li.className = 'saved-item';
          const pg = document.createElement('span');
          pg.className = 'saved-page';
          pg.textContent = String(p.page);
          pg.title = t('pages.pageN', { n: p.page });
          li.appendChild(pg);
          const bodyEl = document.createElement('div');
          bodyEl.className = 'saved-body';
          const txt = document.createElement('p');
          txt.className = 'saved-text';
          txt.setAttribute('dir', 'auto');
          txt.textContent = t('pages.pageN', { n: p.page });
          bodyEl.appendChild(txt);
          const when = document.createElement('span');
          when.className = 'saved-date';
          when.textContent = fmtSavedDate(p.ts);
          bodyEl.appendChild(when);
          li.appendChild(bodyEl);
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'mini-btn';
          del.setAttribute('data-action', 'delete');
          del.setAttribute('aria-label', t('saved.remove'));
          del.setAttribute('title', t('saved.remove'));
          del.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-x"></use></svg>';
          del.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteSavedPage(p);
          });
          li.appendChild(del);
          li.addEventListener('click', () => openSavedPage(p));
          ul.appendChild(li);
        });
        group.appendChild(ul);
        list.appendChild(group);
      });
  }

  function openSavedPage(p) {
    let doc = p.docId ? state.docs.find((d) => d.id === p.docId) : null;
    if (!doc && Bridge.kind !== 'browser' && state.saveDir) {
      /* في سطح المكتب: جرّب إعادة فتح الكتاب الأصلي من مجلد الحفظ */
      const path = treeJoin(state.saveDir, p.book + '.pdf');
      doc = state.docs.find((d) => d.path === path);
      if (!doc) {
        doc = { id: 'p-' + hashPath(path), title: p.book + '.pdf', path: path, kind: 'pdf', size: 0 };
        state.docs.push(doc);
        renderFileList();
      }
    }
    if (!doc) { toast(t('pages.missing')); return; }
    if (window.innerWidth < 900 && state.sidebarOpen) {
      state.sidebarOpen = false;
      applySidebar(true);
    }
    PDF.setPendingGoto(p.page);
    if (state.activeId !== doc.id) openDoc(doc.id);
    else PDF.gotoPage(p.page);
  }

  /* =====================================================
     الصور المصغرة للكتب — غلاف + آخر صفحة وصلت إليها
     (تُخزَّن صغيرة حتى يبقى الحجم خفيفًا)
     ===================================================== */
  const renderFileListDebounced = debounce(renderFileList, 400);

  function recordThumb(id, patch) {
    if (!id) return;
    const prev = state.thumbs[id] || {};
    state.thumbs[id] = Object.assign({}, prev, patch, { ts: Date.now() });
    /* إبقاء المخزن خفيفًا: 40 كتابًا كحد أقصى */
    const keys = Object.keys(state.thumbs);
    if (keys.length > 40) {
      keys.sort((a, b) => (state.thumbs[a].ts || 0) - (state.thumbs[b].ts || 0));
      keys.slice(0, keys.length - 40).forEach((k) => { delete state.thumbs[k]; });
    }
    savePrefsDebounced();
    renderFileListDebounced();
  }

  /* =====================================================
     سؤال: إضافة الكتاب المُدرج إلى المكتبة؟ أو قراءة فقط
     ===================================================== */
  let askDocId = '';
  const pendingAskIds = [];

  function askAddToLibraryQueue(ids) {
    pendingAskIds.push.apply(pendingAskIds, ids);
    askNextPending();
  }

  function askNextPending() {
    const id = pendingAskIds.shift();
    if (!id) { closeLibAsk(); return; }
    const doc = state.docs.find((d) => d.id === id);
    if (!doc) { askNextPending(); return; }
    askDocId = doc.id;
    const bar = $('libAsk');
    const txt = $('libAskText');
    if (txt) txt.textContent = t('ask.text', { name: doc.title });
    if (bar) bar.classList.add('is-open');
  }

  function askAddToLibrary(doc) {
    if (doc) askAddToLibraryQueue([doc.id]);
  }

  function closeLibAsk() {
    const bar = $('libAsk');
    if (bar) bar.classList.remove('is-open');
    askDocId = '';
  }

  (function wireLibAsk() {
    const add = $('libAskAdd');
    const no = $('libAskNo');
    if (add) add.addEventListener('click', () => {
      const doc = state.docs.find((d) => d.id === askDocId);
      if (doc) {
        doc.ephemeral = false;
        if (Bridge.kind === 'browser') bsStoreDoc(doc);
        else if (typeof roUnmark === 'function') roUnmark(doc.path);
        toast(t('toast.addedLib'));
      }
      askNextPending();
      renderFileList();
    });
    if (no) no.addEventListener('click', () => {
      const doc = state.docs.find((d) => d.id === askDocId);
      if (doc) {
        doc.ephemeral = true;
        recentsCache = recentsCache.filter((r) => r.id !== doc.id);
        if (Bridge.kind === 'browser') bsStoreDoc(doc);
        else if (typeof roMark === 'function') roMark(doc.path);
        renderRecentsUI();
        toast(t('toast.readOnly'));
      }
      askNextPending();
      renderFileList();
    });
  })();

  /* =====================================================
     لوحة «ملف جديد / حفظ» — الاسم + المسار من شجرة المجلدات
     ===================================================== */
  const nfState = { mode: 'create', doc: null, dir: '', folders: [] };

  function nfRootPath() { return FS.virtual ? '' : (state.saveDir || ''); }
  function nfRootLabel() { return FS.virtual ? t('side.myFolder') : (baseName(state.saveDir) || t('nf.root')); }

  /* كل المجلدات من الجذر حتى أعمق فرع — للمتصفح والسطح المكتب */
  async function listAllFolders() {
    const rootPath = nfRootPath();
    const rootLabel = nfRootLabel();
    const out = [{ path: rootPath, label: rootLabel }];
    async function walk(path, label, depth) {
      if (depth > 12 || out.length>=500) return;
      let entries = [];
      try { entries = await FS.listDir(path); } catch (e) { entries = []; }
      for (const en of entries) {
        if (!en.isDir || en.name.startsWith('.')) continue;
        const p = treeJoin(path, en.name);
        const l = label + ' / ' + en.name;
        out.push({ path: p, label: l });
        await walk(p, l, depth + 1);
      }
    }
    await walk(rootPath, rootLabel, 1);
    return out;
  }

  function nfFindFolder(path) {
    if (path === nfRootPath()) return { path: path, label: nfRootLabel() };
    return nfState.folders.find((f) => f.path === path) || null;
  }

  function setNfPath(path) {
    nfState.dir = path || '';
    const f = nfFindFolder(nfState.dir);
    const nameEl = $('nfPathName');
    if (nameEl) nameEl.textContent = f ? f.label : (nfState.dir || nfRootLabel());
    /* تظليل العنصر النشط حسب المسار المخزّن */
    const list = $('nfPathList');
    if (list) list.querySelectorAll('.nf-path-item').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-path') === nfState.dir);
    });
  }

  async function renderNfPathList() {
    const list = $('nfPathList');
    if (!list) return;
    const folders = await listAllFolders();
    nfState.folders = folders;
    list.replaceChildren();
    folders.forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'nf-path-item' + (f.path === nfState.dir ? ' is-active' : '');
      b.setAttribute('data-path', f.path);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h3.5a2 2 0 0 1 1.4.6L11.5 7H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>';
      const s = document.createElement('span');
      s.textContent = f.label;
      s.setAttribute('dir', 'auto');
      b.appendChild(s);
      b.addEventListener('click', () => {
        setNfPath(f.path);
        list.hidden = true;
        const btn = $('nfPathBtn');
        if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
      });
      list.appendChild(b);
    });
    /* إنشاء مجلد جديد من داخل قائمة المسار — مثل شجرة الملفات */
    const add = document.createElement('div');
    add.className = 'nf-path-add';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'nf-path-add__btn';
    addBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg><span></span>';
    addBtn.querySelector('span').textContent = t('nf.newDir');
    add.appendChild(addBtn);
    addBtn.addEventListener('click', () => {
      add.replaceChildren();
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'nf-path-add__input';
      inp.placeholder = t('modal.newFolderTitle');
      inp.setAttribute('dir', 'auto');
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'nf-path-add__ok';
      ok.textContent = '✓';
      add.appendChild(inp);
      add.appendChild(ok);
      inp.focus();
      const doCreate = async () => {
        const nm = inp.value.trim();
        if (!nm) { renderNfPathList(); return; }
        if (!validLeaf(nm)) {toast(L('اسم غير صالح','Invalid name'));return;}
        const np = treeJoin(nfState.dir || nfRootPath(), nm);
        if (!await FS.createDir(np)) {toast(t('toast.cannotOpen'));return;}
        renderFolderTree();
        nfState.folders.push({ path: np, label: nfRootLabel() + ' / ' + nm });
        await renderNfPathList();
        setNfPath(np);
      };
      ok.addEventListener('click', doCreate);
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); doCreate(); }
        if (e.key === 'Escape') { e.preventDefault(); renderNfPathList(); }
      });
    });
    list.appendChild(add);
  }

  function toggleNfPathList() {
    const list = $('nfPathList');
    const btn = $('nfPathBtn');
    if (!list || !btn) return;
    const show = list.hidden;
    if (show) renderNfPathList();
    list.hidden = !show;
    btn.classList.toggle('open', show);
    btn.setAttribute('aria-expanded', show ? 'true' : 'false');
  }

  function openNewFileSheet(targetDir) {
    const w = $('nfWrapper');
    if (!w) return;
    /* اللوحة تعيش داخل تبويب «الملفات» — افتح التبويب أولًا */
    if (typeof setSideTab === 'function') setSideTab('files', false);
    resetFilter();
    nfState.mode = 'create';
    nfState.doc = null;
    /* المسار المحدد في الشجرة أولوية أولى، ثم المطلوب، ثم الجذر */
    nfState.dir = targetDir || (typeof treeSelectedPath === 'string' && treeSelectedPath ? treeSelectedPath : nfRootPath());
    const title = $('nfTitle');
    if (title) title.textContent = t('nf.titleNew');
    /* سطح المكتب بلا مجلد رئيسي: اطلب إنشائه أولًا قبل أي ملف */
    const needsRoot = !FS.virtual && !state.saveDir;
    const noRoot = $('nfNoRoot');
    if (noRoot) noRoot.hidden = !needsRoot;
    const form = $('nfForm');
    if (form) form.hidden = needsRoot;
    if (state.focus) setFocus(false);
    if (!state.sidebarOpen) toggleSidebar();
    w.classList.add('is-open');
    if (needsRoot) return;
    const name = $('nfName');
    if (name) name.value = '';
    const typeField = $('nfTypeField');
    if (typeField) typeField.hidden = false;
    const confirm = $('nfConfirm');
    if (confirm) confirm.textContent = t('nf.create');
    setNfPath(nfState.dir);
    w.classList.add('is-open');
    setTimeout(() => { const n = $('nfName'); if (n && nfIsOpen()) n.focus(); }, 40);
  }

  function openSaveSheet(doc) {
    if (!doc) return;
    const w = $('nfWrapper');
    if (!w) return;
    nfState.mode = 'save';
    nfState.doc = doc;
    nfState.dir = doc.targetDir || nfRootPath();
    const title = $('nfTitle');
    if (title) title.textContent = t('nf.titleSave');
    const name = $('nfName');
    if (name) name.value = doc.title || '';
    const typeField = $('nfTypeField');
    if (typeField) typeField.hidden = true;
    const confirm = $('nfConfirm');
    if (confirm) confirm.textContent = t('nf.saveHere');
    setNfPath(nfState.dir);
    w.classList.add('is-open');
    setTimeout(() => { const n = $('nfName'); if (n && nfIsOpen()) { n.focus(); n.select(); } }, 40);
  }

  function closeNfSheet() {
    const w = $('nfWrapper');
    if (w) w.classList.remove('is-open');
    const l = $('nfPathList');
    if (l) l.hidden = true;
    const b = $('nfPathBtn');
    if (b) { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }
    nfState.doc = null;
  }

  function nfIsOpen() {
    const w = $('nfWrapper');
    return !!(w && w.classList.contains('is-open'));
  }

  async function confirmNfSheet() {
    if (nfState.mode === 'save' && nfState.doc) {
      const doc = nfState.doc;
      let name = (($('nfName') && $('nfName').value) || '').trim() || doc.title || 'untitled';
      if (!/\.[a-z0-9]{1,6}$/i.test(name)) name += (doc.ext || '.md');
      const copy = makeCopy(doc, name, nfState.dir || '');
      closeNfSheet();
      await saveTextDoc(copy);
      openDoc(copy.id);
      return;
    }
    /* إنشاء ملف جديد في المسار المختار */
    let name = (($('nfName') && $('nfName').value) || '').trim() || 'untitled';
    const seg = $('nfType') ? $('nfType').querySelector('button.is-active') : null;
    const ext = seg ? seg.getAttribute('data-ext') : '.md';
    if (!/\.(md|txt)$/i.test(name)) name += ext;
    if (!validLeaf(name)) {toast(L('اسم غير صالح','Invalid name'));return;}
    await createNewFileIn(nfState.dir || '', name, isMarkdownName(name)?'.md':'.txt');
    closeNfSheet();
  }

  (function wireNfSheet() {
    const w = $('nfWrapper');
    if (!w) return;
    const close = $('nfClose');
    if (close) close.addEventListener('click', closeNfSheet);
    const cancel = $('nfCancel');
    if (cancel) cancel.addEventListener('click', closeNfSheet);
    const confirm = $('nfConfirm');
    if (confirm) confirm.addEventListener('click', confirmNfSheet);
    const pathBtn = $('nfPathBtn');
    if (pathBtn) pathBtn.addEventListener('click', toggleNfPathList);
    const seg = $('nfType');
    if (seg) seg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-ext]');
      if (!b) return;
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('is-active', x === b));
    });
    const name = $('nfName');
    if (name) name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmNfSheet(); }
    });
    const createRoot = $('nfCreateRoot');
    if (createRoot) createRoot.addEventListener('click', async () => {
      await chooseSaveDir();
      if (state.saveDir || FS.virtual) openNewFileSheet(nfState.dir);
    });
  })();

  /* =====================================================
     RENDER DOC
     ===================================================== */
  function renderDoc() {
    const doc = currentDoc();
    const tools = $('quietTools');
    hideShortcut();
    if (tools) tools.hidden = !doc || doc.kind !== 'text';
    updateStatusBar(doc?.body);
    if (doc && doc.kind === 'text') prepareDoc(doc);
    refreshControls();
    updateEditButtons();

    if (!doc) {
      state.editing=false;
      PDF.closeIfActive(true);
      bodyEl.setAttribute('data-mode', 'text');
      editorWrap.hidden = true;
      paper.hidden = false;
      paper.innerHTML = buildHomeHTML();
      wireHomeEvents();
      paper.setAttribute('data-doc-id', '');
      disablePaperEditing();
      $('sbCounts').textContent = '';
      docTitleText.textContent = '—';
      docTitleText.removeAttribute('title');
      tocToggle.hidden = true;
      document.title = t('app.name');
      return;
    }

    if (doc.kind === 'pdf') {
      disablePaperEditing();
      /* PDF — يديره محرك PDF (معرف مسبقًا في نطاق واحد) */
      PDF.open(doc);
      return;
    }

    bodyEl.setAttribute('data-mode', 'text');
    PDF.closeIfActive();
    updateEditButtons();

    let mode = currentMode(doc);
    const huge = doc.body.length > BIG_FILE;
    if (huge && mode === 'markdown') {
      mode = 'plain';
      toast(t('toast.bigFile'));
    }

    paper.hidden = false;
    editorWrap.hidden = true;
    state.editing = false;
    updateEditButtons();

    paper.setAttribute('data-doc-id', doc.id);
    const hugeMode = doc.body.length > HUGE_FILE;
    paper.innerHTML = hugeMode ? renderHugePreview(doc.body)
      : (mode === 'markdown') ? renderMarkdown(doc.body) : renderPlain(doc.body);
    docTitleText.textContent = doc.title;
    docTitleText.setAttribute('title', doc.title);
    document.title = doc.title + ' — Quiet';
    applyDirection(doc);
    applyPerBlockDir(paper);
    /* القراءة هي التعديل: الورقة المنسّقة نفسها تُكتب فيها مباشرة (الضخم قراءة فقط) */
    enablePaperEditing();
    /* شريط العدّ يظهر فور فتح أي ملف نصي — في القراءة قبل التعديل، دون حاجة لحفظ */
    updateStatusBar(doc.body);
    if (!hugeMode) buildTOC(); else tocToggle.hidden = true;

    if (state.desktop) {
      Bridge.setTitle(doc.title);
      if (doc.path) Bridge.noteOpen(doc.path);
    }
    pushRecentName(doc);
    renderRecentsUI();
  }

  /* القراءة هي التعديل: أي ملف نصي يفتح قابلًا للكتابة مباشرة في أي مكان — مثل برامج تحرير النصوص.
     زر القلم يعرض/يخفي المعاينة المنسّقة فقط */
  function openDoc(id) {
    if (id === state.activeId) {
      /* نفس الملف: إن كان في المعاينة أعِد وضع الكتابة فورًا — القراءة هي التعديل.
         بلا قفزة للأعلى: موضع القراءة الحالي يبقى كما هو */
      const d0 = currentDoc();
      if (d0 && d0.kind === 'text' && !state.editing) {
        syncFromPaper(d0); enterEditor(d0);
      }
      return;
    }
    saveCurrentPosition();
    /* حالة التبويب المغادر + تصريف محتواه فورًا: مزامنة المحرر + كاش الطوارئ
       + حفظ مباشر في مساره الأصلي إن كان متسخًا — لا تعديلات تضيع أو تختلط بين ملفين */
    persistOutgoing(currentDoc());
    exitEditorIfActive({ silent: true });
    if (searchState.isOpen) closeSearch();
    closeSettings();
    closeTOC();

    state.activeId = id;
    const doc = currentDoc();
    /* تسجيل آخر قراءة — يرفع الملف إلى أعلى المكتبة */
    if (doc) {
      doc.lastOpenedAt = Date.now();
      state.openedAt[id] = doc.lastOpenedAt;
      savePrefsDebounced();
    }

    renderFileList();
    renderDoc();
    syncActiveTreeRow();
    /* افتح سلسلة مجلدات الملف المفتوح في الشجرة وتميّز فرعها — تعرف أين أنت فورًا */
    if (doc && expandChainToDoc(doc)) renderFolderTree();

    if (doc && doc.kind !== 'pdf') {
      requestAnimationFrame(() => {
        /* الضخم يُفتح للمعاينة الجزئية السريعة (عرض سطر عربي مفرد بميغابايتات يشكّل
           النص لعشرات الثواني) — زر القلم يدخل المحرر عند طلب التحرير الكامل.
           الماركداون يفتح في القارئ المنسق: المحرر الخام كان يظهر المصدر غير منسقًا
           ويوحي بأن التنسيق «ملخبط» — زر القلم يحرر كما هو */
        if (currentDoc() !== doc) return;
        /* استعادة موضع القراءة المحفوظ لهذا الملف (أو البداية إن لم يُحفظ بعد) */
        restorePositionSoon(id);
      });
    }

    if (window.innerWidth < 900 && state.sidebarOpen) {
      state.sidebarOpen = false;
      applySidebar(true);
    }
  }

  function removeDoc(id) {
    const idx = state.docs.findIndex((d) => d.id === id);
    if (idx === -1) return;
    const wasActive = (id === state.activeId);
    const doc = state.docs[idx];
    if (doc && doc.kind === 'pdf') PDF.closeIfActive(true);
    state.docs.splice(idx, 1);
    delete state.positions[id];
    delete state.modes[id];
    delete state.openedAt[id];
    delete state.thumbs[id];
    recentsCache = recentsCache.filter((r) => r.id !== id);
    savePrefs();
    renderRecentsUI();
    toast(t('toast.removed'));
    if (wasActive) {
      state.activeId = '';
      const next = state.docs[Math.min(idx, state.docs.length - 1)];
      if (next) {
        openDoc(next.id);
      } else {
        renderFileList();
        renderDoc();
        window.scrollTo(0, 0);
        updateProgress();
      }
    } else {
      renderFileList();
    }
  }

  /* =====================================================
     تصريف الملف المغادر — عند الانتقال بين الملفات أو إغلاق العرض:
     مزامنة المحرر مع المستند + كاش الطوارئ + حفظ مباشر في مساره
     الأصلي إن كان متسخًا وله مسار قرصي — بلا حوارات ولا فقدان
     ===================================================== */
  function persistOutgoing(doc) {
    if (!doc || doc.kind !== 'text') return;
    pullEditorInto(doc);
    clearAutoTimers();
    if (!state.dirty[doc.id]) return;
    snapshotNow(doc);
    saveTextDoc(doc, {auto:true});
  }
