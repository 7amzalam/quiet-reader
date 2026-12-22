
  /* =====================================================
     PDF MODULE — قراءة فقط: عرض، تكبير، بحث، مصغرات
     + زر يمين: نسخ/حفظ الصفحة كصورة
     ===================================================== */
  const PDF = (function () {
    const P = {
      active: false,
      doc: null,
      pdf: null,
      pageCount: 0,
      scale: 1,
      fitMode: 'width', /* width | page | none */
      currentPage: 1,
      textCache: new Map(),
      pages: new Map(),
      pageDims: null,
      searchMatches: [],
      searchCurrent: -1,
      searchQuery: '',
      searching: false,
      thumbsBuilt: false,
      thumbObserver: null,
      pageObserver: null,
      renderTasks: new Set(),
      lib: null,
      libPromise: null,
      ctxPage: 0,
      pendingGoto: 0
    };

    const pdfShell   = $('pdfShell');
    const topbarPdf  = $('topbarPdf');
    const pdfPagesEl = $('pdfPages');
    const pdfLoading = $('pdfLoading');
    const pdfLoadingText = $('pdfLoadingText');
    const thumbsList = $('thumbsList');
    const pdfThumbs  = $('pdfThumbs');
    const thumbsToggle = $('thumbsToggle');
    const thumbsClose  = $('thumbsClose');
    const pdfPageInput = $('pdfPageInput');
    const pdfPageTotal = $('pdfPageTotal');
    const pdfZoomValue = $('pdfZoomValue');
    const pdfFitBtn    = $('pdfFit');
    const pdfCtx       = $('pdfCtx');

    /* ---------- تحميل مكتبة pdf.js محليًا (بدون إنترنت) ---------- */
    async function ensureLib() {
      if (P.lib) return P.lib;
      if (!P.libPromise) {
        P.libPromise = new Promise((resolve, reject) => {
          const base = new URL('vendor/pdf3/', document.baseURI).href;
          if (window.pdfjsLib) { resolve(window.pdfjsLib); return; }
          const s = document.createElement('script');
          s.src = base + 'pdf.min.js';
          s.onload = () => {
            try {
              const lib = window.pdfjsLib;
              lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
              lib.GlobalWorkerOptions.cMapUrl = base + 'cmaps/';
              lib.GlobalWorkerOptions.cMapPacked = true;
              lib.GlobalWorkerOptions.standardFontDataUrl = base + 'standard_fonts/';
              resolve(lib);
            } catch (e) { reject(e); }
          };
          s.onerror = () => reject(new Error('pdf.js load failed'));
          document.head.appendChild(s);
        });
      }
      P.lib = await P.libPromise;
      return P.lib;
    }

    /* ---------- أدوات ---------- */
    function containerWidth() {
      const w = pdfPagesEl.clientWidth || (window.innerWidth - 64);
      return Math.max(220, w - 32);
    }

    function containerHeight() {
      return Math.max(320, window.innerHeight - 120);
    }

    function clampScale(s) {
      return Math.min(6, Math.max(0.25, s));
    }

    function computeFitWidth() {
      if (!P.pageDims) return 1;
      return clampScale(containerWidth() / P.pageDims.w);
    }

    function computeFitPage() {
      if (!P.pageDims) return 1;
      return clampScale(Math.min(containerWidth() / P.pageDims.w, containerHeight() / P.pageDims.h));
    }

    function currentScale() {
      if (P.fitMode === 'width') return computeFitWidth();
      if (P.fitMode === 'page') return computeFitPage();
      return P.scale;
    }

    function updateZoomUI() {
      pdfZoomValue.textContent = Math.round(currentScale() * 100) + '%';
      if (pdfFitBtn) pdfFitBtn.setAttribute('data-fit', P.fitMode === 'page' ? 'page' : 'width');
    }

    /* ---------- بناء الصفحات ---------- */
    function buildPlaceholders() {
      Ink.end();
      cancelAllRenders();
      if (P.curObserver) P.curObserver.disconnect();
      pdfPagesEl.replaceChildren();
      P.pages.clear();
      for (let n = 1; n <= P.pageCount; n++) {
        const wrap = document.createElement('div');
        wrap.className = 'pdf-page';
        wrap.setAttribute('data-page', String(n));

        const canvas = document.createElement('canvas');
        wrap.appendChild(canvas);

        const textLayer = document.createElement('div');
        textLayer.className = 'textLayer';
        wrap.appendChild(textLayer);

        const overlay = document.createElement('div');
        overlay.className = 'pdf-overlay';
        wrap.appendChild(overlay);

        const num = document.createElement('span');
        num.className = 'pdf-page__num';
        num.textContent = String(n);
        wrap.appendChild(num);

        if (P.pageDims) {
          wrap.style.width = Math.round(P.pageDims.w * currentScale()) + 'px';
          wrap.style.height = Math.round(P.pageDims.h * currentScale()) + 'px';
        }

        pdfPagesEl.appendChild(wrap);
        P.pages.set(n, { wrap, canvas, textLayer, overlay, rendered: false, rendering: false, renderedScale: 0, task: null, tlTask: null });
      }
      observePages();
    }

    function observePages() {
      if (P.pageObserver) P.pageObserver.disconnect();
      P.pageObserver = new IntersectionObserver((entries) => {
        for (const en of entries) {
          const n = parseInt(en.target.getAttribute('data-page'), 10);
          const entry=P.pages.get(n);
          if (!entry || en.target!==entry.wrap) continue;
          entry.near=en.isIntersecting;
          if (entry.near) renderPage(n);
          else {
            if(entry.task && entry.rendering) {entry.retry=true;entry.task.cancel();}
            releasePage(entry);
          }
        }
      }, { rootMargin: '700px 0px' });

      P.pages.forEach(entry=>P.pageObserver.observe(entry.wrap));
    }
    function releasePage(entry) {
      if(entry.tlTask?.cancel) entry.tlTask.cancel();
      entry.canvas.width=entry.canvas.height=0;
      entry.textLayer.replaceChildren();entry.overlay.replaceChildren();
      entry.rendered=false;
    }
    let scrollFrame;
    window.addEventListener('scroll',()=>{
      if (!P.active || scrollFrame) return;
      scrollFrame=requestAnimationFrame(()=>{
        scrollFrame=0;
        if(!P.active||!P.pages.size)return;
        let lo=1, hi=P.pageCount;
        while(lo<hi) {
          const mid=(lo+hi)>>1;
          if(P.pages.get(mid).wrap.getBoundingClientRect().bottom<innerHeight*0.42)lo=mid+1;
          else hi=mid;
        }
        if(lo!==P.currentPage && document.activeElement!==pdfPageInput)setCurrentPage(lo,false);
      });
    },{passive:true});

    function cancelAllRenders() {
      P.renderTasks.forEach((task) => {
        try { task.cancel(); } catch (e) {}
      });
      P.renderTasks.clear();
    }

    async function renderPage(n) {
      const entry = P.pages.get(n);
      if (!entry || entry.rendering || (entry.rendered && entry.renderedScale === currentScale())) return;
      entry.rendering = true;
      try {
        const page = await P.pdf.getPage(n);
        if (P.pages.get(n)!==entry || entry.near===false) return;
        const scale = currentScale();
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(9000000/(viewport.width*viewport.height)), 8192/Math.max(viewport.width,viewport.height));

        entry.wrap.style.width = Math.round(viewport.width) + 'px';
        entry.wrap.style.height = Math.round(viewport.height) + 'px';

        const canvas = entry.canvas;
        canvas.width = Math.round(viewport.width * dpr);
        canvas.height = Math.round(viewport.height * dpr);
        canvas.style.width = Math.round(viewport.width) + 'px';
        canvas.style.height = Math.round(viewport.height) + 'px';
        entry.viewport = viewport;

        entry.textLayer.style.setProperty('--scale-factor', String(scale));
        entry.textLayer.style.setProperty('--total-scale-factor', String(scale));

        /* نرسم على كانفس خارج الشجرة ثم ننسخه — يتجاوز خلل رسم canvas
           المرفق بالـ DOM في بعض محركات العرض (WebKitGTK/WebView) */
        const off = document.createElement('canvas');
        off.width = canvas.width;
        off.height = canvas.height;
        const ctx = off.getContext('2d', { alpha: false });

        const renderCtx = {
          canvasContext: ctx,
          viewport: viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
        };
        const task = page.render(renderCtx);
        entry.task = task;
        P.renderTasks.add(task);
        try {await task.promise;} finally {P.renderTasks.delete(task); entry.task=null;}
        if (P.pages.get(n)!==entry || entry.near===false) return;
        /* نسخ النتيجة إلى الكانفس المعروض */
        canvas.getContext('2d').drawImage(off, 0, 0);
        off.width=off.height=0;
        Ink.page(entry.wrap,n);
        entry.rendered = true;
        entry.renderedScale = scale;

        await renderTextLayer(n, page, viewport);
        renderPageOverlays(n);
      } catch (err) {
        const msg = String((err && err.name) || err || '');
        if (msg !== 'RenderingCancelledException' && msg !== 'AbortException') {
          console.warn('pdf render page', n, err);
        }
      } finally {
        entry.rendering = false;
        if(entry.near===false)releasePage(entry);
        else if(entry.retry && P.pages.get(n)===entry) {entry.retry=false;renderPage(n);}
      }
    }

    async function renderTextLayer(n, page, viewport) {
      const entry = P.pages.get(n);
      if (!entry) return;
      try {
        if (entry.tlTask && entry.tlTask.cancel) { try { entry.tlTask.cancel(); } catch (e) {} }
        entry.textLayer.replaceChildren();
        const content = await page.getTextContent();
        if (P.pages.get(n)!==entry || entry.near===false)return;
        cachePageText(n, content);
        let task;
        if (typeof P.lib.TextLayer === 'function') {
          const tl = new P.lib.TextLayer({
            textContentSource: content,
            container: entry.textLayer,
            viewport: viewport
          });
          task = tl.render();
        } else if (typeof P.lib.renderTextLayer === 'function') {
          task = P.lib.renderTextLayer({
            textContentSource: content,
            textContent: content,
            container: entry.textLayer,
            viewport: viewport
          });
        } else {
          return;
        }
        entry.tlTask = task;
        await task.promise;
      } catch (e) { /* طبقة النص اختيارية */ }
    }

    /* تخزين نص الصفحة للبحث */
    function cachePageText(n, content) {
      const items = [];
      for (const it of content.items) {
        if (typeof it.str === 'string' && it.str.length) items.push(it);
      }
      let joined = '';
      const map = []; /* idx → {item, char} */
      let prevY = null;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const y = it.transform[5];
        const h = it.height || Math.abs(it.transform[3]) || 10;
        if (prevY !== null && Math.abs(y - prevY) > h * 0.6) joined += '\n';
        prevY = y;
        for (let c = 0; c < it.str.length; c++) {
          map.push({ item: i, char: c });
          joined += it.str.charAt(c);
        }
      }
      P.textCache.set(n, { items, joined, map });
    }

    /* ---------- طبقة نتائج البحث ---------- */
    function renderPageOverlays(n) {
      const entry = P.pages.get(n);
      if (!entry) return;
      const layer = entry.overlay;
      layer.replaceChildren();

      if (P.searchQuery) {
        for (const m of P.searchMatches) {
          if (m.page !== n) continue;
          for (const r of m.rects) {
            const div = document.createElement('div');
            div.className = 'pdf-search-hit' + (P.searchMatches[P.searchCurrent] === m ? ' is-current' : '');
            div.style.left = (r.x * 100) + '%';
            div.style.top = (r.y * 100) + '%';
            div.style.width = (r.w * 100) + '%';
            div.style.height = (r.h * 100) + '%';
            layer.appendChild(div);
          }
        }
      }
    }

    function renderAllOverlays() {
      P.pages.forEach((entry,n)=>{if(entry.rendered)renderPageOverlays(n);});
    }

    /* ---------- البحث داخل PDF ---------- */
    let searchNo=0;
    async function search(query) {
      const call=++searchNo, source=P.pdf;
      P.searchQuery = query;
      P.searching=false;
      P.searchMatches = [];
      P.searchCurrent = -1;
      if (!query) { renderAllOverlays(); updateSearchUIExternal(); return; }
      if (!P.pdf) return;
      P.searching = true;
      try {
        const q = buildNorm(query).norm;
        if(!q){renderAllOverlays();updateSearchUIExternal();return;}
        for (let n = 1; n <= P.pageCount && P.searchQuery === query; n++) {
          if (source!==P.pdf || call!==searchNo || P.searchMatches.length>=600) break;
          if (n%12===0) await new Promise(resolve=>setTimeout(resolve,0));
          if (source!==P.pdf || call!==searchNo) return;
          let pageText = P.textCache.get(n);
          if (!pageText) {
            const page = await P.pdf.getPage(n);
            const content = await page.getTextContent();
            if(source!==P.pdf||call!==searchNo)return;
            cachePageText(n, content);
            pageText = P.textCache.get(n);
          }
          if (!pageText) continue;
          const norm = buildNorm(pageText.joined);
          const hay = norm.norm;
          let from = 0;
          for (;;) {
            if (P.searchMatches.length > 600) break;
            const idx = hay.indexOf(q, from);
            if (idx === -1) break;
            const end = idx + q.length - 1;
            const segs = segsForRange(pageText, norm, idx, end);
            if (segs.length) P.searchMatches.push({ page: n, segs, rects: [] });
            from = idx + Math.max(1, q.length);
          }
        }
        if (source!==P.pdf || call!==searchNo)return;
        await computeSearchRects();
        if (source===P.pdf && call===searchNo && P.searchQuery === query) {
          if (P.searchMatches.length) focusSearchHit(0);
          else { toast(t('toast.searchNoResults')); updateSearchUIExternal(); }
          renderAllOverlays();
        }
      } finally {
        if(call===searchNo) P.searching = false;
      }
    }

    function segsForRange(pageText, norm, s, e) {
      const segs = [];
      let cur = null;
      for (let i = s; i <= e && i < norm.map.length; i++) {
        const orig = norm.map[i];
        const m = orig !== undefined ? pageText.map[orig] : null;
        if (!m) continue;
        if (!cur || cur.item !== m.item || cur.char + 1 !== m.char) {
          cur = { item: m.item, char: m.char, len: 1 };
          segs.push(cur);
        } else {
          cur.len++;
        }
      }
      return segs;
    }

    function utilTransform(m1, m2) {
      return [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
      ];
    }

    async function computeSearchRects() {
      for (const m of P.searchMatches) {
        let vp = null;
        const entry = P.pages.get(m.page);
        if (entry && entry.viewport) vp = entry.viewport;
        else if (P.pdf) {
          try {
            const page = await P.pdf.getPage(m.page);
            vp = page.getViewport({ scale: currentScale() });
          } catch (e) { vp = null; }
        }
        m.rects = rectsForSegs(m.page, m.segs, vp);
      }
    }

    function rectsForSegs(pageNum, segs, vp) {
      const pageText = P.textCache.get(pageNum);
      if (!pageText || !vp) return [];
      const w = vp.width || 1;
      const h = vp.height || 1;
      const rects = [];
      for (const seg of segs) {
        const it = pageText.items[seg.item];
        if (!it || !it.width) continue;
        const str = it.str || '';
        if (!str.length) continue;
        const m2 = utilTransform(vp.transform, it.transform);
        const fontH = Math.hypot(m2[2], m2[3]) || 10;
        const charW = (it.width * vp.scale) / str.length;
        const x0 = m2[4] + seg.char * charW;
        const top = m2[5] - fontH * 0.92;
        rects.push({
          x: x0 / w,
          y: Math.max(0, top) / h,
          w: Math.min(1, Math.max(0.001, (charW * seg.len) / w)),
          h: Math.min(1, (fontH * 1.25) / h)
        });
      }
      return rects;
    }

    function focusSearchHit(i) {
      P.searchCurrent = i;
      const m = P.searchMatches[i];
      if (m) gotoPage(m.page);
      renderAllOverlays();
      updateSearchUIExternal();
    }
    function nextSearchHit() {
      if (!P.searchMatches.length) return;
      focusSearchHit((P.searchCurrent + 1) % P.searchMatches.length);
    }
    function prevSearchHit() {
      if (!P.searchMatches.length) return;
      focusSearchHit((P.searchCurrent - 1 + P.searchMatches.length) % P.searchMatches.length);
    }
    function clearSearchUI() {
      searchNo++;P.searching=false;
      P.searchQuery = '';
      P.searchMatches = [];
      P.searchCurrent = -1;
      renderAllOverlays();
    }
    function updateSearchUIExternal() {
      if (typeof searchCount !== 'undefined' && searchCount) {
        const total = P.searchMatches.length;
        if (!P.searchQuery) searchCount.textContent = '';
        else if (!total) searchCount.textContent = '0/0';
        else searchCount.textContent = (P.searchCurrent + 1) + '/' + total;
      }
    }

    /* ---------- التنقل والتكبير ---------- */
    function setCurrentPage(n, scroll) {
      P.currentPage = Math.min(P.pageCount, Math.max(1, n));
      pdfPageInput.value = String(P.currentPage);
      highlightThumb(P.currentPage);
      if (scroll) gotoPage(P.currentPage);
    }

    function gotoPage(n) {
      const target = Math.min(P.pageCount, Math.max(1, n));
      const entry = P.pages.get(target);
      setCurrentPage(target, false);
      if (!entry) return;
      const y = entry.wrap.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
      renderPage(target);
      savePosition(); /* كل قفزة صفحة تسجل موضع القراءة فورًا */
    }

    function zoomBy(factor) {
      /* القاعدة تُقرأ قبل تصفير الملاءمة: كنا نبدأ من P.scale القديم (لا من
         الملاءمة المعروضة) فقفز التصغير من 150% إلى الحد الأدنى بضغطة واحدة */
      const base = currentScale();
      P.fitMode = 'none';
      P.scale = clampScale(base * factor);
      rebuildForScale();
    }

    /* زر الملاءمة: يبدّل بين «ملء العرض» و«صفحة كاملة داخل الشاشة» */
    function cycleFit() {
      P.fitMode = (P.fitMode === 'page') ? 'width' : 'page';
      rebuildForScale();
    }

    function rebuildForScale() {
      updateZoomUI();
      if (!P.active) return;
      if (!P.pdf || !P.pages.size) return;
      const keep = P.currentPage;
      const prior=P.pages.get(keep)?.wrap.getBoundingClientRect();
      const pct=prior?(innerHeight/2-prior.top)/prior.height:0;
      const old=P.pdf;
      buildPlaceholders();
      renderAllOverlays();
      updateZoomUI();
      if (P.searchQuery && P.searchMatches.length) {
        computeSearchRects().then(() => renderAllOverlays());
      }
      requestAnimationFrame(() => {
        if (old!==P.pdf)return;
        const r=P.pages.get(keep)?.wrap.getBoundingClientRect();
        if (r)window.scrollBy(0,r.top+r.height*pct-innerHeight/2);
        renderPage(keep);
      });
    }

    /* ---------- المصغرات ---------- */
    function toggleThumbs(force) {
      const open = typeof force === 'boolean' ? force : !bodyEl.classList.contains('thumbs-open');
      bodyEl.classList.toggle('thumbs-open', open);
      thumbsToggle.classList.toggle('is-on', open);
      if (open) {
        bodyEl.classList.remove('sidebar-open');
        applySidebar(false);
        buildThumbs();
      }
    }

    function buildThumbs() {
      if (P.thumbsBuilt) return;
      thumbsList.replaceChildren();
      for (let n = 1; n <= P.pageCount; n++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pdf-thumb';
        btn.setAttribute('data-page', String(n));
        btn.setAttribute('aria-label', t('pdf.thumbAria', { n }));
        btn.appendChild(document.createElement('div')).className = 'pdf-thumb__placeholder';
        const num = document.createElement('span');
        num.className = 'pdf-thumb__num';
        num.textContent = String(n);
        btn.appendChild(num);
        btn.addEventListener('click', () => gotoPage(n));
        thumbsList.appendChild(btn);
      }
      if (P.thumbObserver) P.thumbObserver.disconnect();
      P.thumbObserver = new IntersectionObserver((entries) => {
        for (const en of entries) {
          if (en.isIntersecting) renderThumb(parseInt(en.target.getAttribute('data-page'), 10));
        }
      }, { rootMargin: '400px 0px' });
      thumbsList.querySelectorAll('.pdf-thumb').forEach((el) => P.thumbObserver.observe(el));
      highlightThumb(P.currentPage);
      P.thumbsBuilt = true;
    }

    async function renderThumb(n) {
      const btn = thumbsList.querySelector('.pdf-thumb[data-page="' + n + '"]');
      if (!btn || btn.getAttribute('data-rendered')) return;
      btn.setAttribute('data-rendered', '1');
      try {
        const page = await P.pdf.getPage(n);
        const baseVp = page.getViewport({ scale: 1 });
        const targetW = 150;
        const vp = page.getViewport({ scale: targetW / baseVp.width });
        const off = document.createElement('canvas');
        off.width = Math.round(vp.width);
        off.height = Math.round(vp.height);
        await page.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
        const canvas = document.createElement('canvas');
        canvas.width = off.width;
        canvas.height = off.height;
        canvas.getContext('2d').drawImage(off, 0, 0);
        btn.replaceChildren(canvas);
        const num = document.createElement('span');
        num.className = 'pdf-thumb__num';
        num.textContent = String(n);
        btn.appendChild(num);
      } catch (e) { /* تجاهل */ }
    }

    function highlightThumb(n) {
      thumbsList.querySelectorAll('.pdf-thumb').forEach((el) => {
        el.classList.toggle('is-current', parseInt(el.getAttribute('data-page'), 10) === n);
      });
    }

    /* ---------- فتح وإغلاق ---------- */
    let openSeq=0;
    async function open(doc) {
      if (P.active && P.doc && P.doc.id === doc.id) return;
      closeIfActive(true);
      const call=++openSeq;
      P.active = true;
      P.doc = doc;
      bodyEl.setAttribute('data-mode', 'pdf');
      closeLibrarySidebar();
      applyThumbsSide();
      editorWrap.hidden = true;
      paper.hidden = true;
      pdfShell.hidden = false;
      if (topbarPdf) topbarPdf.hidden = false;
      if (thumbsToggle) thumbsToggle.hidden = false;
      pdfLoading.hidden = false;
      pdfLoadingText.textContent = t('pdf.opening', { name: doc.title });
      docTitleText.textContent = doc.title;
      docTitleText.setAttribute('title', doc.title);
      document.title = doc.title + ' — Quiet';
      tocToggle.hidden = true;
      updateEditButtons();

      try {
        const lib = await ensureLib();
        if (call!==openSeq)return;
        P.lib = lib;
        const bytes = await getDocBytes(doc);
        if (call!==openSeq)return;
        const task = lib.getDocument({
          data: new Uint8Array(bytes).slice(),
          cMapUrl: new URL('vendor/pdf3/cmaps/', document.baseURI).href,
          cMapPacked: true,
          standardFontDataUrl: new URL('vendor/pdf3/standard_fonts/', document.baseURI).href,
          isEvalSupported: false
        });
        const pdfDoc = await task.promise;
        if(call!==openSeq){pdfDoc.destroy();return;}
        P.pdf = pdfDoc;
        Ink.open(pdfDoc);$('pdfTone').hidden=false;
        labelButton('pdfTone',L('لون الصفحة','Page colour'));
        P.pageCount = pdfDoc.numPages;

        const page1 = await pdfDoc.getPage(1);
        if(call!==openSeq)return;
        const vp1 = page1.getViewport({ scale: 1 });
        P.pageDims = { w: vp1.width, h: vp1.height };
        const text1=await page1.getTextContent();
        if(call!==openSeq)return;
        cachePageText(1,text1);

        P.searchQuery = '';
        P.searchMatches = [];
        P.searchCurrent = -1;
        P.thumbsBuilt = false;

        pdfPageTotal.textContent = '/ ' + P.pageCount;
        buildPlaceholders();
        updateZoomUI();

        const pos = state.positions[doc.id];
        let startPage = 1;
        if (pos && typeof pos === 'object' && pos.page) startPage = pos.page;
        /* نسبة التمرير على كامل المستند — لاستعادة الموضع الدقيق داخل صفحة البدء */
        const savedPct = (!P.pendingGoto && pos && typeof pos === 'object' && typeof pos.pct === 'number' && pos.pct > 0.002) ? pos.pct : 0;
        /* قفزة مرتلمة من قسم «الصفحات المحفوظة» تتخطى موضع القراءة الأخير */
        if (P.pendingGoto && P.pendingGoto >= 1 && P.pendingGoto <= P.pageCount) startPage = P.pendingGoto;
        P.pendingGoto = 0;
        setCurrentPage(startPage, false);
        pdfLoading.hidden = true;
        requestAnimationFrame(() => {
          if(call!==openSeq)return;
          gotoPage(startPage);
          if (savedPct > 0) {
            /* استعادة الموضع الدقيق (نسبة كامل المستند) بعد نزول الصفحة في مكانها —
               قفزة «المحفوظة» تتخطى هذا ولا تُطبَّق عليها النسبة */
            setTimeout(() => {
              if (!P.active || !P.doc || P.doc.id !== doc.id) return;
              const docEl = document.documentElement;
              const max = docEl.scrollHeight - window.innerHeight;
              if (max > 0) window.scrollTo(0, Math.round(max * Math.min(savedPct, 0.999)));
              lastScrollY = window.scrollY;
            }, 240);
          }
        });
        pushRecentName(doc);
        renderRecentsUI();
        /* صورة الغلاف المصغرة للمكتبة */
        makeThumb(1).then((url) => {
          if (call===openSeq && url && P.doc) recordThumb(P.doc.id, { cover: url, lastPage: P.currentPage, pages: P.pageCount });
        });
        if (state.desktop && doc.path) Bridge.noteOpen(doc.path);
        toast(t('toast.pdfOpened'));
        if (bodyEl.classList.contains('thumbs-open')) buildThumbs();
      } catch (err) {
        if(call!==openSeq)return;
        Ink.close(); $('pdfTone').hidden=true;
        pdfLoading.hidden = true;
        const errStr = String((err && err.message) || err);
        pdfPagesEl.innerHTML = '<div class="pdf-error">' + escapeHtml(t('toast.pdfFail', { e: errStr })) + '</div>';
        toast(t('toast.pdfFail', { e: String((err && err.name) || err) }));
        if (String((err && err.name) || '') === 'PasswordException') toast(t('toast.pdfEncrypted'));
        if (location.protocol === 'file:' || /fetch/i.test(errStr)) toast(t('toast.pdfNeedsServer'));
        P.active = false;
        if (topbarPdf) topbarPdf.hidden = true;
        if (thumbsToggle) thumbsToggle.hidden = true;
        bodyEl.setAttribute('data-mode', 'text');
      }
    }

    function closeIfActive(silent) {
      if (!P.active) return;
      openSeq++;searchNo++;
      Ink.close();$('pdfTone').hidden=true;
      savePosition();
      flushLastThumb();
      if(P.doc?.path && !FS.virtual) delete P.doc.bytes;
      cancelAllRenders();
      if (P.pageObserver) { P.pageObserver.disconnect(); P.pageObserver = null; }
      if (P.curObserver) { P.curObserver.disconnect(); P.curObserver = null; }
      if (P.thumbObserver) { P.thumbObserver.disconnect(); P.thumbObserver = null; }
      if (P.pdf) { try { P.pdf.destroy(); } catch (e) {} P.pdf = null; }
      P.pages.clear();
      P.textCache.clear();
      thumbsList.replaceChildren();
      P.thumbsBuilt = false;
      P.active = false;
      P.doc = null;
      P.searchMatches = [];
      P.searchQuery = '';
      pdfShell.hidden = true;
      if (topbarPdf) topbarPdf.hidden = true;
      if (thumbsToggle) thumbsToggle.hidden = true;
      closePageCtx();
      bodyEl.classList.remove('thumbs-open');
    }

    function savePosition() {
      if (!P.active || !P.doc) return;
      const docEl = document.documentElement;
      const max = docEl.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      state.positions[P.doc.id] = { page: P.currentPage, pct: pct };
      /* موضع القراءة يتحدث فورًا (لشريط تقدم الكتاب) والصورة المصغرة بعدها */
      recordThumb(P.doc.id, { lastPage: P.currentPage, pages: P.pageCount });
      scheduleLastThumb();
      savePrefsDebounced();
    }

    function refreshChrome() {
      updateZoomUI();
      if (P.active) {
        pdfPageInput.value = String(P.currentPage);
        pdfPageTotal.textContent = '/ ' + P.pageCount;
        pdfLoadingText.textContent = t('pdf.opening', { name: P.doc ? P.doc.title : '' });
      }
    }

    /* ---------- الصفحة كصورة: نسخ / حفظ ---------- */
    async function renderPageCanvas(n, scale) {
      const page = await P.pdf.getPage(n);
      const vp = page.getViewport({ scale });
      const off = document.createElement('canvas');
      off.width = Math.round(vp.width);
      off.height = Math.round(vp.height);
      const task = page.render({ canvasContext: off.getContext('2d', { alpha: false }), viewport: vp });
      await task.promise;
      if(scale===2)Ink.burn(off,n);
      return off;
    }

    function canvasToBlob(canvas, type, q) {
      return new Promise((resolve, reject) => {
        canvas.toBlob((b) => { if (b) resolve(b); else reject(new Error('toBlob')); }, type, q);
      });
    }

    /* ---------- صور مصغرة صغيرة للكتاب (غلاف + آخر موضع قراءة) ---------- */
    async function makeThumb(n) {
      if (!P.active || !P.pdf || !n || n < 1 || n > P.pageCount) return null;
      try {
        const scale = Math.max(0.05, 96 / (P.pageDims ? P.pageDims.w : 600));
        const canvas = await renderPageCanvas(n, scale);
        const url = canvas.toDataURL('image/jpeg', 0.62);
        canvas.width = 0;
        return url;
      } catch (e) { return null; }
    }

    let lastThumbTimer = null;
    function scheduleLastThumb() {
      if (!P.active || !P.doc) return;
      if (lastThumbTimer) clearTimeout(lastThumbTimer);
      lastThumbTimer = setTimeout(async () => {
        lastThumbTimer = null;
        if (!P.active || !P.doc) return;
        const prior=P.doc;
        const url = await makeThumb(P.currentPage);
        if (url && P.doc===prior) recordThumb(P.doc.id, { last: url, lastPage: P.currentPage, pages: P.pageCount });
      }, 3000);
    }

    /* قبل إغلاق الكتاب: حاول التقاط آخر صفحة فورًا */
    function flushLastThumb() {
      if (lastThumbTimer) { clearTimeout(lastThumbTimer); lastThumbTimer = null; }
      if (!P.doc || !P.pdf || !P.pageDims) return;
      const pdfRef = P.pdf;
      const docId = P.doc.id;
      const pageN = P.currentPage;
      const dims = P.pageDims;
      const pages = P.pageCount;
      (async () => {
        try {
          const scale = Math.max(0.05, 96 / dims.w);
          const page = await pdfRef.getPage(pageN);
          const vp = page.getViewport({ scale });
          const off = document.createElement('canvas');
          off.width = Math.round(vp.width);
          off.height = Math.round(vp.height);
          await page.render({ canvasContext: off.getContext('2d', { alpha: false }), viewport: vp }).promise;
          const url = off.toDataURL('image/jpeg', 0.62);
          off.width = 0;
          recordThumb(docId, { last: url, lastPage: pageN, pages: pages });
        } catch (e) { /* أُغلق المحرك قبل الاكتمال — لا مشكلة */ }
      })();
    }

    function blobToBytes(blob) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(new Uint8Array(fr.result));
        fr.onerror = reject;
        fr.readAsArrayBuffer(blob);
      });
    }

    async function copyPageAsImage(n) {
      if (!P.active || !P.pdf || !n) return;
      toast(t('toast.exporting'));
      try {
        const canvas = await renderPageCanvas(n, 2);
        const blob = await canvasToBlob(canvas, 'image/png');
        canvas.width = 0;
        if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
          throw new Error('clipboard unsupported');
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        toast(t('toast.pageCopied'));
      } catch (err) {
        toast(t('toast.pageCopiedFail'));
      }
    }

    async function savePageAsImage(n) {
      if (!P.active || !P.pdf || !n) return;
      toast(t('toast.exporting'));
      try {
        const canvas = await renderPageCanvas(n, 2);
        const blob = await canvasToBlob(canvas, 'image/png');
        canvas.width = 0;
        const base = ((P.doc && P.doc.title) || 'document').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_');
        const fname = base + '-p' + n + '.png';
        if (Bridge.kind === 'browser') {
          downloadBlob(fname, blob);
          recordSavedPage((P.doc && P.doc.title) || 'document', n, P.doc && P.doc.id);
          toast(t('toast.pageSaved'));
          return;
        }
        const path = await Bridge.saveDialog(fname, '.png');
        if (!path) return;
        const bytes = await blobToBytes(blob);
        let b64 = '';
        const CH = 0x8000;
        for (let i = 0; i < bytes.length; i += CH) {
          b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        }
        const ok = await Bridge.writeBytesBase64(path, btoa(b64));
        if (ok) recordSavedPage((P.doc && P.doc.title) || 'document', n, P.doc && P.doc.id);
        toast(ok ? t('toast.pageSaved') : t('toast.pageSaveFail'));
      } catch (err) {
        toast(t('toast.pageSaveFail'));
      }
    }

    async function savePageToDir(n) {
      if (!P.active || !P.pdf || !n || !state.saveDir) return;
      toast(t('toast.exporting'));
      try {
        const canvas = await renderPageCanvas(n, 2);
        const blob = await canvasToBlob(canvas, 'image/png');
        canvas.width = 0;
        const base = ((P.doc && P.doc.title) || 'document').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '_');
        const fname = base + '-p' + n + '.png';
        const sep = state.saveDir.includes('\\') ? '\\' : '/';
        const path = state.saveDir.replace(/[\\/]+$/, '') + sep + fname;
        const bytes = await blobToBytes(blob);
        let b64 = '';
        const CH = 0x8000;
        for (let i = 0; i < bytes.length; i += CH) {
          b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        }
        const ok = await Bridge.writeBytesBase64(path, btoa(b64));
        if (ok) recordSavedPage((P.doc && P.doc.title) || 'document', n, P.doc && P.doc.id);
        toast(ok ? t('toast.pageSavedTo', { p: fname }) : t('toast.pageSaveFail'));
        renderFolderTree();
      } catch (err) {
        toast(t('toast.pageSaveFail'));
      }
    }

    /* ---------- نسخ النص المحدد + مفضلة الصفحة ---------- */
    async function copySelectedPdfText(text) {
      const s = String(text || '').trim();
      if (!s) { toast(t('toast.noSelection')); return; }
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(s);
          ok = true;
        }
      } catch (e) { ok = false; }
      if (!ok) {
        /* مسار احتياطي يعمل داخل WebView بلا صلاحيات الحافظة */
        try {
          const ta = document.createElement('textarea');
          ta.value = s;
          ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ok = document.execCommand('copy');
          ta.remove();
        } catch (e2) { ok = false; }
      }
      toast(ok ? t('toast.copiedSelection', { n: s.length }) : t('toast.copyFail'));
    }

    function favoriteCurrentPage(n) {
      const doc = P.doc;
      if (!doc || !P.active) { toast(t('pages.missing')); return; }
      /* نفس مخزن «الصفحات المحفوظة»: تظهر في القسم وينفتح كتابها وصفحتها عند النقر */
      recordSavedPage(doc.title || 'PDF', n, doc.id);
      toast(t('toast.pageFav', { n: n }));
    }

    /* ---------- قائمة السياق (زر يمين) ---------- */
    function closePageCtx() {
      if (!pdfCtx) return;
      pdfCtx.classList.remove('is-open');
      pdfCtx.setAttribute('aria-hidden', 'true');
    }

    if (pdfPagesEl && pdfCtx) {
      pdfPagesEl.addEventListener('contextmenu', (e) => {
        const wrap = e.target.closest('.pdf-page');
        if (!wrap) return;
        /* العارض فقط: لا قائمة سياق لصفحات PDF مخفية (تبويب نصي نشط الآن) */
        if (!P.active) return;
        e.preventDefault();
        P.ctxPage = parseInt(wrap.getAttribute('data-page'), 10);
        const saveDirBtn = $('pdfCtxSaveDir');
        if (saveDirBtn) saveDirBtn.hidden = !(state.desktop && state.saveDir);
        /* «نسخ النص المحدد» يظهر فقط عند وجود تحديد فعلي في طبقة النص.
           يُلتقط التحديد الآن (لحظة زر اليمين) — النقر على بند القائمة لاحقًا
           يمحو تحديد الصفحة، فلا يُقرأ وقت النقر */
        P.ctxSelection = String(window.getSelection() || '');
        const copyTextBtn = $('pdfCtxCopyText');
        if (copyTextBtn) copyTextBtn.hidden = !P.ctxSelection.trim();
        pdfCtx.classList.add('is-open');
        pdfCtx.setAttribute('aria-hidden', 'false');
        /* الموضع بعد القياس الفعلي للقائمة — لا تخرج عن حواف النافذة */
        const mx = Math.max(8, Math.min(e.clientX, window.innerWidth - pdfCtx.offsetWidth - 8));
        const my = Math.max(8, Math.min(e.clientY, window.innerHeight - pdfCtx.offsetHeight - 8));
        pdfCtx.style.left = mx + 'px';
        pdfCtx.style.top = my + 'px';
      });
      document.addEventListener('click', (e) => {
        if (pdfCtx.classList.contains('is-open') && !pdfCtx.contains(e.target)) closePageCtx();
      });
      window.addEventListener('scroll', () => { if (pdfCtx.classList.contains('is-open')) closePageCtx(); }, { passive: true });
      window.addEventListener('resize', () => { if (pdfCtx.classList.contains('is-open')) closePageCtx(); });
      let fitResizeTimer;
      window.addEventListener('resize', () => {
        if (!P.active || P.fitMode === 'none') return;
        clearTimeout(fitResizeTimer);
        fitResizeTimer = setTimeout(rebuildForScale, 180);
      });
      $('pdfCtxCopy').addEventListener('click', () => { const pg = P.ctxPage; closePageCtx(); copyPageAsImage(pg); });
      $('pdfCtxSave').addEventListener('click', () => { const pg = P.ctxPage; closePageCtx(); savePageAsImage(pg); });
      const dirBtn = $('pdfCtxSaveDir');
      if (dirBtn) dirBtn.addEventListener('click', () => { const pg = P.ctxPage; closePageCtx(); savePageToDir(pg); });
      /* نسخ النص المحدد من طبقة النص في PDF — النص الملتقط لحظة فتح القائمة */
      const copyTextBtn = $('pdfCtxCopyText');
      if (copyTextBtn) copyTextBtn.addEventListener('click', () => {
        const txt = P.ctxSelection || '';
        closePageCtx();
        copySelectedPdfText(txt);
      });
      /* إضافة الصفحة الحالية إلى المفضلة — نفس مخزن «الصفحات المحفوظة» */
      const favBtn = $('pdfCtxFav');
      if (favBtn) favBtn.addEventListener('click', () => {
        const pg = P.ctxPage || P.currentPage || 1;
        closePageCtx();
        favoriteCurrentPage(pg);
      });
    }

    /* ---------- توصيلات الوحدة ---------- */
    if (thumbsToggle) thumbsToggle.addEventListener('click', () => toggleThumbs());
    if (thumbsClose) thumbsClose.addEventListener('click', () => toggleThumbs(false));
    $('pdfPrev').addEventListener('click', () => gotoPage(P.currentPage - 1));
    $('pdfNext').addEventListener('click', () => gotoPage(P.currentPage + 1));
    $('pdfZoomOut').addEventListener('click', () => zoomBy(1 / 1.15));
    $('pdfZoomIn').addEventListener('click', () => zoomBy(1.15));
    if (pdfFitBtn) pdfFitBtn.addEventListener('click', cycleFit);
    pdfPageInput.addEventListener('change', () => {
      const n = parseInt(pdfPageInput.value, 10);
      if (isNaN(n) || n < 1 || n > P.pageCount) {
        toast(t('toast.pageRange', { n: P.pageCount }));
        pdfPageInput.value = String(P.currentPage);
        return;
      }
      gotoPage(n);
    });
    pdfPageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); pdfPageInput.dispatchEvent(new Event('change')); }
      e.stopPropagation();
    });

    return {
      get active() { return P.active; },
      open, closeIfActive, savePosition,
      search, nextSearchHit, prevSearchHit, clearSearchUI,
      zoomBy, cycleFit,
      toggleThumbs,
      refreshChrome,
      gotoPage,
      setPendingGoto(n) { P.pendingGoto = Math.max(1, parseInt(n, 10) || 1); },
      _renderAllOverlays: renderAllOverlays,
      _P: P
    };
  })();
