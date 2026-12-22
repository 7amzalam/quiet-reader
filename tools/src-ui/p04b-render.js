
  /* =====================================================
     MARKDOWN RENDERER
     ===================================================== */
  const RE = {
    heading: /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    fence: /^\s*(```+|~~~+)\s*([\w+#.\-]*)\s*$/,
    hr: /^\s{0,3}([-*_])\s*(?:\1\s*){2,}$/,
    quote: /^\s{0,3}>/,
    list: /^\s{0,3}([-*+]|\d{1,9}[.)])\s+/,
    listAny: /^\s*([-*+]|\d{1,9}[.)])\s+/,
    listAnyMatch: /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/,
    setext1: /^\s{0,3}=+\s*$/,
    setext2: /^\s{0,3}-+\s*$/
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* كشف ذكي: نص عادي كُتب بماركداون يُعرض منسقًا فورًا دون أي إعداد —
     المشكلة الأصلية: المستخدم يكتب # وعناوين وجداول في ملف نصي عادي
     فلا يطبّق شيء أبدًا لأن الوضع يبقى plain. النقاط: البنى القوية
     (عنوان/جدول/سطر كود/مهمة) وزنان، والبنى الطبيعية نقطة واحدة —
     العتبة 4 تفلتر الملاحظات العادية (قائمة شرطات واحدة لا تقلب الملف).
     الاختيار اليدوي في الإعدادات يبقى الأعلى: ما دبّسه المستخدم يُحترم */
  function looksLikeMarkdown(text) {
    const s = String(text || '');
    if (s.length < 24) return false;
    let score = 0;
    const lines = s.split('\n').slice(0, 300);
    for (const line of lines) {
      if (RE.heading.test(line) || RE.fence.test(line) || RE.tableSep.test(line)) score += 2;
      else if (/\s{0,3}[-*+]\s+\[[ xX]\]\s/.test(line)) score += 2;
      else if (RE.quote.test(line) || RE.hr.test(line) || RE.list.test(line)) score += 1;
      if (score >= 4) return true;
    }
    if (/\*\*[^*\n]+\*\*/.test(s)) score += 2;
    return score >= 4;
  }
  let lastBlocks = [], lockedPaper = false;
  function renderMarkdown(markdown) {
    try {
      const result = window.QuietMarkdown(String(markdown||''));
      lastBlocks = result.blocks;
      lockedPaper = result.locked;
      return result.html;
    } catch (e) {
      console.warn('Markdown preview unavailable',e);
      lastBlocks = [];lockedPaper = true;
      return renderPlain(markdown);
    }
  }

  /* =====================================================
     PLAIN-TEXT RENDERER (preserves lines exactly)
     ===================================================== */
  function renderPlain(text) {
    const source = String(text || '').replace(/\r\n?/g, '\n');
    return '<div class="md-plain" dir="auto">' + escapeHtml(source) + '</div>';
  }

  /* الملفات الضخمة: معاينة جزئية — عرض النص كاملًا كان يصنع صفحة بملايين البكسل
     ويجمّد المشروع (18 ثانية رندر + تمرير متشنج). المحرر المُسقّف يعرض الملف كاملًا */
  const HUGE_PREVIEW_CHARS = 40000;
  function renderHugePreview(body) {
    const mb = (body.length / 1048576).toFixed(1);
    const note = document.createElement('div');
    note.className = 'huge-note';
    note.setAttribute('dir', 'auto');
    note.textContent = t('toast.hugePreview', { mb: mb });
    return note.outerHTML + renderPlain(body.slice(0, HUGE_PREVIEW_CHARS));
  }

  /* =====================================================
     WYSIWYG — تحويل الورقة المرسومة (HTML) إلى ماركداون
     يجعل وضع القراءة نفسه قابلًا للتحرير: ما تكتبه في
     المعاينة يُزامَن إلى مصدر الماركداون تلقائيًا
     ===================================================== */
  function cleanInline(s) {
    return String(s || '').trim();
  }
  function serializeInlineNode(node) {
    if (node.nodeType === 3) return node.nodeValue.replace(/\u00a0/g,' ');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (node.hasAttribute('data-equation')) return '$'+node.dataset.equation+'$';
    if (node.hasAttribute('data-quiet-style')) return '['+node.textContent+']{'+node.dataset.quietStyle+'}';
    if (tag === 'sup' || tag === 'sub' || (tag==='mark' && !node.classList.contains('search-hit'))) {
      const marker=tag==='sup'?'^':tag==='sub'?'~':'==';
      return marker+innerInline(node)+marker;
    }
    if (node.hasAttribute('data-remote-image')) return '!['+node.textContent+']('+node.getAttribute('href')+')';
    if (tag === 'br') return '  \n';
    if (tag === 'strong' || tag === 'b') { const s = innerInline(node); return s ? '**' + s + '**' : ''; }
    if (tag === 'em' || tag === 'i') { const s = innerInline(node); return s ? '*' + s + '*' : ''; }
    if (tag === 'del' || tag === 's' || tag === 'strike') { const s = innerInline(node); return s ? '~~' + s + '~~' : ''; }
    if (tag === 'code') return '`' + node.textContent + '`';
    if (tag === 'a') { const href = node.getAttribute('href') || ''; const s = innerInline(node); return s ? '[' + s + '](' + href + ')' : ''; }
    if (tag === 'img') { const src = node.getAttribute('src') || ''; const alt = node.getAttribute('alt') || ''; return '![' + alt + '](' + src + ')'; }
    if (tag === 'input' || tag === 'button') return '';
    return innerInline(node);
  }
  function innerInline(el) {
    let s = '';
    for (const c of el.childNodes) s += serializeInlineNode(c);
    return s;
  }
  function serializeList(listEl, depth) {
    const lines = [];
    const ordered = listEl.tagName.toLowerCase() === 'ol';
    const indent = '  '.repeat(depth);
    let n = ordered ? listEl.start : 1;
    for (const li of listEl.children) {
      if (!li.tagName || li.tagName.toLowerCase() !== 'li') continue;
      let marker = ordered ? (n + '. ') : '- ';
      n++;
      let head = '';
      const nestedEls = [];
      for (const c of li.childNodes) {
        if (c.nodeType === 1) {
          const t = c.tagName.toLowerCase();
          if (t === 'ul' || t === 'ol') { nestedEls.push(c); continue; }
          if (t === 'label') { head += innerInline(c); continue; }
        }
        head += serializeInlineNode(c);
      }
      if (li.classList.contains('md-task')) {
        const cb = li.querySelector('.md-check');
        marker += (cb && cb.getAttribute('aria-checked') === 'true') ? '[x] ' : '[ ] ';
      }
      lines.push(indent + marker + cleanInline(head));
      for (const nl of nestedEls) lines.push(...serializeList(nl, depth + 1));
    }
    return lines;
  }
  function serializeTable(table) {
    if (!table) return [];
    const rows = [];
    table.querySelectorAll('tr').forEach((tr) => {
      const cells = Array.from(tr.children).filter((c) => /^(td|th)$/i.test(c.tagName));
      if (cells.length) rows.push(cells.map((c) => cleanInline(innerInline(c)).replace(/\|/g,'\\|').replace(/\n/g,' ')));
    });
    if (!rows.length) return [];
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r) => r.concat(Array(width).fill('')).slice(0, width);
    const out = ['| ' + pad(rows[0]).join(' | ') + ' |'];
    out.push('|' + Array.from({length:width},(_,i)=>({left:':---',center:':---:',right:'---:'})[table.rows[0].cells[i]?.style.textAlign]||'---').join('|') + '|');
    for (let r = 1; r < rows.length; r++) out.push('| ' + pad(rows[r]).join(' | ') + ' |');
    return out;
  }
  function serializePaperBlock(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (el.hasAttribute('data-equation')) return ['$$',el.dataset.equation.trim(),'$$'];
    if (tag === 'dl') return Array.from(el.children).map(c=>(c.tagName==='DT'?'':': ')+innerInline(c));
    if (tag === 'p') return [cleanInline(innerInline(el))];
    if (/^h[1-6]$/.test(tag)) return ['#'.repeat(+tag.slice(1)) + ' ' + cleanInline(innerInline(el))];
    if (tag === 'hr') return ['---'];
    if (tag === 'pre') {
      const code = el.querySelector('code') || el;
      const m = (code.className || '').match(/language-([\w+-]+)/);
      const body = code.textContent.replace(/\n$/, '');
      return ['```' + (m ? m[1] : '')].concat(body.split('\n')).concat(['```']);
    }
    if (tag === 'blockquote') {
      const inner = paperToMarkdown(el);
      return inner.length ? inner.split('\n').map((l) => '> ' + l) : ['>'];
    }
    if (tag === 'ul' || tag === 'ol') return serializeList(el, 0);
    if (tag === 'table') return serializeTable(el);
    if (tag === 'div' && el.classList.contains('md-table-wrap')) return serializeTable(el.querySelector('table'));
    if (tag === 'div' && el.classList.contains('md-plain')) return el.textContent.replace(/\r/g, '').split('\n');
    return [cleanInline(innerInline(el))];
  }
  function paperToMarkdown(root) {
    if (!root) return '';
    const blocks = [];
    for (const el of root.children) {
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (tag === 'br' || tag === 'script' || tag === 'style') continue;
      const lines = serializePaperBlock(el);
      /* الكتل تُفصل بسطر فارغ — كالمصدر تمامًا، وإلا اندمجت فقرتان متتاليتان */
      if (lines.length) blocks.push(lines.join('\n'));
    }
    return blocks.join('\n\n');
  }
