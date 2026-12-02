
  /* =====================================================
     SIDEBAR
     ===================================================== */
  function applySidebar(animate) {
    bodyEl.setAttribute('data-sidebar', state.side);
    bodyEl.classList.toggle('sidebar-open', state.sidebarOpen);
    sidebarToggle.setAttribute('aria-expanded', state.sidebarOpen ? 'true' : 'false');
    applyThumbsSide();
    if (animate === false) {
      [sidebar, scrim].forEach((el) => { el.style.transition = 'none'; });
      requestAnimationFrame(() => {
        [sidebar, scrim].forEach((el) => { el.style.transition = ''; });
      });
    }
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
     أقسام الشريط الجانبي — فتح/طي + تثبيت (pin)
     recent / folders / library / pages
     ===================================================== */
  const SECTION_IDS = { recent: 'secRecent', folders: 'secFolders', library: 'secLibrary', pages: 'secPages' };
  const PIN_IDS = { folders: 'pinFolders', library: 'pinLibrary', pages: 'pinPages' };

  function applySectionsUI() {
    for (const key in SECTION_IDS) {
      const sec = $(SECTION_IDS[key]);
      if (!sec) continue;
      const open = !!state.sections[key];
      sec.classList.toggle('is-collapsed', !open);
      const head = sec.querySelector('.side-section__main');
      if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    for (const key in PIN_IDS) {
      const btn = $(PIN_IDS[key]);
      if (!btn) continue;
      const pinned = !!state.pins[key];
      btn.classList.toggle('is-pinned', pinned);
      btn.setAttribute('aria-pressed', pinned ? 'true' : 'false');
      btn.setAttribute('title', pinned ? t('side.unpin') : t('side.pin'));
      btn.setAttribute('aria-label', btn.getAttribute('title'));
    }
  }

  function setSectionOpen(key, open) {
    state.sections[key] = !!open;
    applySectionsUI();
    savePrefsDebounced();
  }

  function toggleSection(key) {
    /* القسم المثبَّت يبقى مفتوحًا دائمًا — الطي لا يعمل عليه */
    if (state.pins[key]) { setSectionOpen(key, true); return; }
    setSectionOpen(key, !state.sections[key]);
  }

  function setPin(key, pinned) {
    state.pins[key] = !!pinned;
    if (pinned) state.sections[key] = true;
    applySectionsUI();
    savePrefsDebounced();
  }

  function initSideSections() {
    for (const key in SECTION_IDS) {
      const sec = $(SECTION_IDS[key]);
      if (!sec) continue;
      const main = sec.querySelector('.side-section__main');
      if (main) main.addEventListener('click', () => toggleSection(key));
    }
    for (const key in PIN_IDS) {
      const el = $(PIN_IDS[key]);
      if (el) el.addEventListener('click', (e) => {
        e.stopPropagation();
        setPin(key, !state.pins[key]);
      });
    }
    applySectionsUI();
  }

  /* =====================================================
     تبويبات القائمة الجانبية (من التصميم الجديد):
     الملفات / المكتبة / المحفوظة — مع حفظ التبويب النشط
     ===================================================== */
  const TAB_PANES = { files: 'tabPaneFiles', library: 'tabPaneLibrary', saved: 'tabPaneSaved' };

  function applySideTab() {
    const tab = TAB_PANES[state.activeTab] ? state.activeTab : 'files';
    for (const key in TAB_PANES) {
      const pane = $(TAB_PANES[key]);
      if (pane) pane.classList.toggle('is-active', key === tab);
      const btn = $('tabBtn' + key.charAt(0).toUpperCase() + key.slice(1));
      if (btn) {
        btn.classList.toggle('is-active', key === tab);
        btn.setAttribute('aria-selected', key === tab ? 'true' : 'false');
      }
    }
  }

  function setSideTab(tab) {
    if (!TAB_PANES[tab]) return;
    state.activeTab = tab;
    applySideTab();
    savePrefsDebounced();
  }

  function initSideTabs() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => setSideTab(btn.getAttribute('data-tab')));
    });
    applySideTab();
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
    if (typeof PDF !== 'undefined' && PDF.active) { PDF.savePosition(); return; }
    if (!state.activeId) return;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const percent = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    state.positions[state.activeId] = percent;
    savePrefsDebounced();
  }
  const schedulePositionSave = debounce(saveCurrentPosition, 500);

  function restorePosition(docId) {
    const percent = state.positions[docId];
    if (typeof percent !== 'number' || percent <= 0.002 || percent >= 0.998) {
      window.scrollTo(0, 0);
      return;
    }
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(max * percent));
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

  /* توحيد عربي للبحث (يُجرد التشكيل ويوحّد الألف والهاء والياء)
     + طيّ «أشكال العرض» (Presentation Forms FB50–FDFF / FE70–FEFF) إلى حروفها الأساسية:
     كثير من مولّدات PDF تخزّن النص العربي مشكّلًا كأشكال عرض، والبحث كان يفشل عليها رغم
     أن النص هو نفسه — NFKC لكل حرف يعيده إلى حرفه الأساسي ويحفظ خريطة المواضع للتحديد */
  function buildNorm(s) {
    let norm = '';
    const map = [];
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      let piece = s.charAt(i);
      if ((code >= 0xFB50 && code <= 0xFDFF) || (code >= 0xFE70 && code <= 0xFEFF)) {
        try { piece = piece.normalize('NFKC'); } catch (e) {}
      }
      for (let k = 0; k < piece.length; k++) {
        const code2 = piece.charCodeAt(k);
        if ((code2 >= 0x64B && code2 <= 0x65F) || code2 === 0x670 || code2 === 0x640) continue;
        let c = piece.charAt(k).toLowerCase();
        if ('أإآٱ'.indexOf(c) !== -1) c = 'ا';
        else if (c === 'ة') c = 'ه';
        else if (c === 'ى') c = 'ي';
        else if (c === 'ئ' || c === 'ؤ') c = 'ء';
        norm += c;
        map.push(i);
      }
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
    const id = 'p-' + hashPath(rec.path);
    let doc = state.docs.find((d) => d.id === id);
    if (doc) {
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
    state.lastAddedId = id;
    return doc;
  }

  function addBrowserDoc(name, text) {
    docCounter++;
    const doc = { id: 'doc-user-' + docCounter, title: name || 'Untitled', body: text, path: '', md: isMarkdownName(name), renderMode: '', kind: 'text' };
    doc.addedAt = Date.now();
    doc.savedAt = doc.addedAt;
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

  function renderRecentsUI() {
    /* قائمة منسدلة تُظهر حتى 30 ملفًا */
    if (!recentsMenuEl) return;
    if (recentCountEl) recentCountEl.textContent = String(recentsCache.length);
    recentsMenuEl.replaceChildren();
    const items = recentsCache.slice(0, RECENTS_MAX);
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'folder-empty';
      empty.textContent = t('side.emptyRecent');
      recentsMenuEl.appendChild(empty);
      return;
    }
    const ICON_DOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"></path><path d="M13 5v4h4"></path></svg>';
    const ICON_BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"></path><path d="M4 19.5V20a2 2 0 0 0 2 2h14v-5"></path></svg>';
    items.forEach((r) => {
      const doc = state.docs.find((d) => d.id === r.id);
      const kind = doc ? doc.kind : (isPdfName(r.title) ? 'pdf' : isMarkdownName(r.title) ? 'md' : 'txt');
      const row = document.createElement('div');
      row.className = 'recent-row';
      row.setAttribute('dir', 'auto');
      row.title = r.title;
      const chip = document.createElement('span');
      chip.className = 'recent-row__chip' + (kind === 'txt' ? ' recent-row__chip--plain' : '');
      chip.innerHTML = kind === 'pdf' ? ICON_BOOK : ICON_DOC;
      row.appendChild(chip);
      const meta = document.createElement('span');
      meta.className = 'recent-row__meta';
      const name = document.createElement('button');
      name.type = 'button';
      name.className = 'recent-row__name';
      name.textContent = r.title;
      name.addEventListener('click', () => {
        closeRecentsMenu();
        if (state.docs.find((d) => d.id === r.id)) openDoc(r.id);
        else if (r.path) reopenRecentPath(r.path);
      });
      meta.appendChild(name);
      const sub = document.createElement('span');
      sub.className = 'recent-row__sub';
      sub.textContent = (kind === 'pdf' ? 'PDF · ' : '') + fmtRel(r.ts);
      meta.appendChild(sub);
      row.appendChild(meta);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'recent-row__del';
      del.setAttribute('aria-label', t('aria.delete', { t: r.title }));
      del.setAttribute('title', t('aria.deleteTitle'));
      del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteRecentEntry(r);
      });
      row.appendChild(del);
      recentsMenuEl.appendChild(row);
    });
  }

  /* القائمة داخل قسم منسدل — الفتح/الإغلاق عبر حالة القسم نفسها */
  function openRecentsMenu() {
    renderRecentsUI();
    setSectionOpen('recent', true);
  }
  function closeRecentsMenu() {
    setSectionOpen('recent', false);
  }
  function toggleRecentsMenu() {
    if (state.sections.recent) closeRecentsMenu();
    else openRecentsMenu();
  }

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

  /* بطاقة كتاب: غلاف مصغّر + آخر صفحة وصلت إليها + شريط تقدّم */
  function buildBookCard(doc) {
    const th = state.thumbs[doc.id] || null;
    const pages = th && th.pages ? th.pages : 0;
    const lastPage = th && th.lastPage ? th.lastPage : (state.positions[doc.id] && state.positions[doc.id].page) || 0;
    const pct = pages && lastPage ? Math.min(100, Math.round((lastPage / pages) * 100)) : 0;

    const item = document.createElement('div');
    item.className = 'book-card' + (doc.id === state.activeId ? ' is-active' : '');
    item.setAttribute('data-id', doc.id);
    item.setAttribute('dir', 'auto');
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    if (doc.id === state.activeId) item.setAttribute('aria-current', 'true');

    const cover = document.createElement('span');
    cover.className = 'book-cover' + (th && th.cover ? '' : ' book-cover--empty');
    if (th && th.cover) {
      const img = document.createElement('img');
      img.src = th.cover;
      img.alt = '';
      img.loading = 'lazy';
      cover.appendChild(img);
    } else {
      cover.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5z"></path><path d="M4 19.5V20a2 2 0 0 0 2 2h14v-5"></path></svg>';
    }
    item.appendChild(cover);

    const info = document.createElement('span');
    info.className = 'book-info';
    const title = document.createElement('span');
    title.className = 'book-title';
    title.textContent = doc.title;
    info.appendChild(title);
    const meta = document.createElement('span');
    meta.className = 'book-meta';
    if (pages) meta.textContent = t('book.pages', { n: fmtCount(pages) }) + (lastPage ? ' · ' + t('book.page', { n: lastPage }) + ' · ' + pct + '%' : '');
    else meta.textContent = doc.size ? 'PDF · ' + fmtBytes(doc.size) : 'PDF';
    info.appendChild(meta);
    if (th && th.last) {
      const lt = document.createElement('img');
      lt.className = 'book-lastthumb';
      lt.src = th.last;
      lt.alt = '';
      lt.loading = 'lazy';
      lt.title = lastPage ? t('book.page', { n: lastPage }) : '';
      info.appendChild(lt);
    }
    const prog = document.createElement('span');
    prog.className = 'book-progress';
    const fill = document.createElement('span');
    fill.className = 'book-progress-fill';
    fill.style.width = pct + '%';
    prog.appendChild(fill);
    info.appendChild(prog);
    item.appendChild(info);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'file-item__del';
    del.setAttribute('aria-label', t('aria.delete', { t: doc.title }));
    del.setAttribute('title', t('aria.deleteTitle'));
    del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteDocUI(doc);
    });
    item.appendChild(del);

    item.addEventListener('click', () => openDoc(doc.id));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDoc(doc.id); }
    });
    return item;
  }

  function renderFileList() {
    fileList.replaceChildren();
    /* المكتبة = الكتب فقط (PDF) — الملفات النصية تعيش داخل شجرة المجلدات */
    const visible = state.docs.filter((d) => d.kind === 'pdf' && !d.ephemeral);
    const sorted = visible.slice().sort((a, b) => docActivity(b) - docActivity(a));
    fileCount.textContent = String(sorted.length);
    if (!sorted.length) {
      const empty = document.createElement('div');
      empty.className = 'folder-empty';
      empty.textContent = t('side.emptyLib');
      fileList.appendChild(empty);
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
    /* من التصميم الجديد: انتقل لتبويب «المحفوظة» ليراها المستخدم فورًا —
       مع فتح قسم الصفحات إن كان مطويًا وإلا ظل الرأس وحده ظاهرًا */
    setSectionOpen('pages', true);
    setSideTab('saved');
  }

  function renderSavedPagesUI() {
    const list = $('pagesList');
    const countEl = $('pagesCount');
    if (!list) return;
    if (countEl) countEl.textContent = String(state.savedPages.length);
    list.replaceChildren();
    if (!state.savedPages.length) {
      const empty = document.createElement('div');
      empty.className = 'folder-empty';
      empty.textContent = t('pages.empty');
      list.appendChild(empty);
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
        const title = document.createElement('div');
        title.className = 'pages-group__title';
        title.setAttribute('dir', 'auto');
        title.textContent = g.book;
        title.title = g.book;
        /* زر حذف المجموعة كاملة: كل الصفحات المحفوظة من هذا الكتاب */
        const gdel = document.createElement('button');
        gdel.type = 'button';
        gdel.className = 'file-item__del page-row__del page-group__del';
        gdel.setAttribute('aria-label', t('pages.delAll'));
        gdel.setAttribute('title', t('pages.delAll'));
        gdel.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>';
        gdel.addEventListener('click', (e) => {
          e.stopPropagation();
          state.savedPages = state.savedPages.filter((x) => (x.docId || ('book:' + x.book)) !== (g.docId || ('book:' + g.book)));
          savePrefsDebounced();
          renderSavedPagesUI();
          toast(t('toast.deleted'));
        });
        title.appendChild(gdel);
        list.appendChild(title);
        g.items.forEach((p) => {
          /* صف من div مع role=button — لا يُعشّش زرًا داخل زر (حذف داخل صف) */
          const row = document.createElement('div');
          row.className = 'page-row';
          row.setAttribute('dir', 'auto');
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          row.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2"></rect><path d="M9 8h6M9 11.5h6"></path></svg>';
          const pg = document.createElement('span');
          pg.className = 'page-row__page';
          pg.textContent = t('pages.pageN', { n: p.page });
          row.appendChild(pg);
          const when = document.createElement('span');
          when.className = 'page-row__when';
          when.textContent = fmtSavedDate(p.ts);
          row.appendChild(when);
          /* زر حذف الصفحة المفردة */
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'file-item__del page-row__del';
          del.setAttribute('aria-label', t('pages.delOne'));
          del.setAttribute('title', t('pages.delOne'));
          del.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15"></path><path d="M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7"></path><path d="M6.5 7l1 12a2 2 0 0 0 2 1.8h5a2 2 0 0 0 2-1.8l1-12"></path><path d="M10 11v5M14 11v5"></path></svg>';
          del.addEventListener('click', (e) => {
            e.stopPropagation();
            state.savedPages = state.savedPages.filter((x) => !(x.book === p.book && x.page === p.page && (x.docId || '') === (p.docId || '') && (x.ts || 0) === (p.ts || 0)));
            savePrefsDebounced();
            renderSavedPagesUI();
            toast(t('toast.deleted'));
          });
          row.appendChild(del);
          row.addEventListener('click', () => openSavedPage(p));
          row.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSavedPage(p); }
          });
          list.appendChild(row);
        });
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
      if (depth > 6) return;
      let entries = [];
      try { entries = await FS.listDir(path); } catch (e) { entries = []; }
      for (const en of entries) {
        if (!en.isDir) continue;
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
        const np = treeJoin(nfState.dir || nfRootPath(), nm);
        try { await FS.createDir(np); } catch (e) { /* موجود أو فشل */ }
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
    nfState.mode = 'create';
    nfState.doc = null;
    nfState.dir = targetDir || nfRootPath();
    const title = $('nfTitle');
    if (title) title.textContent = t('nf.titleNew');
    /* سطح المكتب بلا مجلد رئيسي: اطلب إنشائه أولًا قبل أي ملف */
    const needsRoot = !FS.virtual && !state.saveDir;
    const noRoot = $('nfNoRoot');
    if (noRoot) noRoot.hidden = !needsRoot;
    const form = $('nfForm');
    if (form) form.hidden = needsRoot;
    if (needsRoot) return;
    const name = $('nfName');
    if (name) name.value = '';
    const typeField = $('nfTypeField');
    if (typeField) typeField.hidden = false;
    const confirm = $('nfConfirm');
    if (confirm) confirm.textContent = t('nf.create');
    setNfPath(nfState.dir);
    w.classList.add('is-open');
    renderNfPathList();
    setTimeout(() => { const n = $('nfName'); if (n) n.focus(); }, 240);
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
    renderNfPathList();
    setTimeout(() => { const n = $('nfName'); if (n) { n.focus(); n.select(); } }, 240);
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
      doc.title = name;
      doc.targetDir = nfState.dir || '';
      closeNfSheet();
      await saveBrowserDownload(doc);
      return;
    }
    /* إنشاء ملف جديد في المسار المختار */
    let name = (($('nfName') && $('nfName').value) || '').trim() || 'untitled';
    const seg = $('nfType') ? $('nfType').querySelector('button.is-active') : null;
    const ext = seg ? seg.getAttribute('data-ext') : '.md';
    if (!/\.(md|txt)$/i.test(name)) name += ext;
    createNewFileIn(nfState.dir || '', name, ext);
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
  /* الملء التدريجي جارٍ — تُجمَّد مزامنة المصدر حتى يكتمل (لا تُسلسل ورقة ناقصة) */
  let paperFilling = false;

  function renderDoc() {
    const doc = currentDoc();
    updateEditButtons();

    if (!doc) {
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
      /* PDF — يديره محرك PDF (معرف مسبقًا في نطاق واحد) */
      PDF.open(doc);
      return;
    }

    bodyEl.setAttribute('data-mode', 'text');
    PDF.closeIfActive();

    let mode = currentMode(doc);
    const huge = doc.body.length > BIG_FILE;
    if (huge && mode === 'markdown') {
      mode = 'plain';
      toast(t('toast.bigFile'));
    }

    paper.hidden = false;
    editorWrap.hidden = true;
    state.editing = false;

    paper.setAttribute('data-doc-id', doc.id);
    wcCtxDoc = doc.id;
    const hugeMode = doc.body.length > HUGE_FILE;
    /* الملفات الكبيرة (>60 ألف حرف): رسم تجزيدي — أول مقطع فورًا والبقية في
       أقواس زمنية قصيرة (24ms لكل إطار) فلا يتجمد التمرير ولا الكتابة */
    paperFilling = false;
    if (hugeMode) {
      paper.innerHTML = renderHugePreview(doc.body);
    } else if (doc.body.length > 60000) {
      const chunks = splitDocChunks(doc.body, mode === 'markdown');
      const isMd = mode === 'markdown';
      paper.innerHTML = isMd ? renderMarkdown(chunks[0]) : renderPlain(chunks[0]);
      let ci = 1;
      paperFilling = true;
      const step = () => {
        if (state.activeId !== doc.id || !paperFilling) { paperFilling = false; return; }
        const t0 = performance.now();
        while (ci < chunks.length && performance.now() - t0 < 24) {
          paper.insertAdjacentHTML('beforeend', isMd ? renderMarkdown(chunks[ci]) : renderPlain(chunks[ci]));
          ci++;
        }
        if (ci < chunks.length) requestAnimationFrame(step);
        else {
          paperFilling = false;
          applyPerBlockDir(paper);
          buildTOC();
        }
      };
      requestAnimationFrame(step);
    } else {
      paper.innerHTML = (mode === 'markdown') ? renderMarkdown(doc.body) : renderPlain(doc.body);
    }
    docTitleText.textContent = doc.title;
    docTitleText.setAttribute('title', doc.title);
    document.title = doc.title + ' — Quiet';
    applyDirection(doc);
    applyPerBlockDir(paper);
    /* القراءة هي التعديل: الورقة المنسّقة نفسها تُكتب فيها مباشرة (الضخم قراءة فقط) */
    enablePaperEditing();
    /* شريط العدّ يظهر فور فتح أي ملف نصي — في القراءة قبل التعديل، دون حاجة لحفظ */
    updateStatusBar(doc.body);
    if (!hugeMode && !paperFilling) buildTOC(); else tocToggle.hidden = true;

    if (state.desktop) {
      Bridge.setTitle(doc.title);
      if (doc.path) Bridge.noteOpen(doc.path);
    }
    pushRecentName(doc);
    renderRecentsUI();
  }

  /* أي ملف نصي يُفتح في وضع القراءة المنسّقة مباشرة — والورقة نفسها قابلة للكتابة
     (القراءة هي التعديل WYSIWYG). زر القلم يبدّل إلى المحرر الخام عند طلب ذلك فقط */
  function openDoc(id) {
    if (id === state.activeId) {
      /* نفس الملف: تمرير لأعلى فقط — لا دخول قسري إلى المحرر */
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    /* صفِّ مزامنة WYSIWYG المعلّقة قبل التبديل — كتابة سريعة ثم فتح ملف
       آخر لا تفقد آخر ما كتبه المستخدم */
    if (typeof wysiwygTimer !== 'undefined' && wysiwygTimer) {
      clearTimeout(wysiwygTimer);
      wysiwygTimer = null;
      const prevDoc = currentDoc();
      if (prevDoc && wysiwygActive()) { try { syncFromPaper(prevDoc); } catch (e) {} }
    }
    saveCurrentPosition();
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
    markTreeActive();
    renderDoc();

    if (doc && doc.kind !== 'pdf') {
      requestAnimationFrame(() => {
        window.scrollTo(0, 0);
        lastScrollY = window.scrollY;
        setHeaderHidden(false);
        updateProgress();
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
