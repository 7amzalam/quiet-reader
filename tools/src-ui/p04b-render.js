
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
  function indentOf(line) {
    const m = line.match(/^\s*/);
    return m ? m[0].length : 0;
  }
  function isFenceClose(line, ch) {
    const t2 = line.trim();
    if (t2.length < 3) return false;
    for (let k = 0; k < t2.length; k++) if (t2.charAt(k) !== ch) return false;
    return true;
  }

  function splitRow(line) {
    let s = line.trim();
    if (s.charAt(s.length - 1) === '\\') s += ' ';
    const cells = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      const c = s.charAt(i);
      if (c === '\\' && s.charAt(i + 1) === '|') { cur += '|'; i++; continue; }
      if (c === '|') { cells.push(cur); cur = ''; continue; }
      cur += c;
    }
    cells.push(cur);
    if (cells.length && cells[0].trim() === '' ) cells.shift();
    if (cells.length && cells[cells.length - 1].trim() === '') cells.pop();
    return cells.map(c => c.trim());
  }

  function safeHref(url) {
    const t2 = String(url || '').trim();
    if (!t2) return '';
    if (/^(https?:|mailto:)/i.test(t2)) return t2;
    if (/^[a-zA-Z][a-zA-Z0-9+.\-]*:/i.test(t2)) return '';
    if (t2.charAt(0) === '#' || t2.charAt(0) === '/') return t2;
    return t2;
  }

  function trimUrlTail(u) {
    let s = u;
    let changed = true;
    while (changed && s.length) {
      changed = false;
      const last = s.charAt(s.length - 1);
      if ('.,;:!?\'' .indexOf(last) !== -1 || last === '&quot;'.charAt(0)) { s = s.slice(0, -1); changed = true; continue; }
      if (last === ')') {
        const opens = (s.match(/\(/g) || []).length;
        const closes = (s.match(/\)/g) || []).length;
        if (closes > opens) { s = s.slice(0, -1); changed = true; continue; }
      }
    }
    return s;
  }

  function renderInline(src) {
    if (!src) return '';
    let text = escapeHtml(src);
    const codeSpans = [];
    text = text.replace(/`([^`]+)`/g, (_, code) => {
      codeSpans.push(code);
      return '\u0000C' + (codeSpans.length - 1) + '\u0000';
    });

    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, url) => {
      const href = safeHref(url);
      if (!href) return alt;
      return '<img src="' + href + '" alt="' + alt + '" loading="lazy">';
    });

    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const href = safeHref(url);
      if (!href) return label;
      return '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });

    text = text.replace(/(^|[\s(])((?:https?:\/\/)[^\s<>\u0000]+)/g, (m, pre, raw) => {
      const url = trimUrlTail(raw);
      const tail = raw.slice(url.length);
      if (safeHref(url) !== url) return m;
      return pre + '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>' + tail;
    });

    text = text.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    text = text.replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, '$1<em>$2</em>');
    text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    /* بطاقات الكلمات: كلمة==المعنى → الكلمة بخط ملون والمعنى مخفي خلفها.
       تُطبَّق بعد حماية الشيفرة والروابط حتى لا تتأثر المسارات والأكواد */
    text = wcardifyInline(text);

    text = text.replace(/\u0000C(\d+)\u0000/g, (_, idx) => '<code>' + codeSpans[+idx] + '</code>');
    return text;
  }

  /* مستند البطاقات الحالي — يضبطه renderDoc قبل رسم الملف */
  let wcCtxDoc = '';

  /* نمط البطاقة على نص مُهرَّب: كلمة (بلا مسافات أو =) ثم == ثم المعنى لبقية السطر.
     المعنى يتوقف عند أول وسم HTML (<) نتج عن روابط/صور سابقة */
  const WCARD_RE = /(^|[\s(«"'،؛:.!؟—–>])([^\s=<>«»"'()[\]{}\u0000][^\s=<>\u0000]{0,80})==([^<\n]{1,400})/g;

  function wcardCardHtml(word, meaning, level) {
    return '<span class="wcard" data-w="' + word + '" data-m="' + meaning + '" data-l="' + level + '">' + word + '</span>';
  }

  /* البطاقة تعود إلى صيغتها في مصدر المارك داون */
  function wcardToSource(node) {
    const w = node.getAttribute('data-w') || node.textContent || '';
    const mn = node.getAttribute('data-m') || '';
    return w + '==' + mn;
  }

  function wcardifyInline(text) {
    return text.replace(WCARD_RE, (m, pre, word, meaning) => {
      const mean = meaning.trim();
      if (!mean) return m;
      const card = ((state.wordCards || {})[wcCtxDoc] || {})[word] || null;
      const lvl = card && card.l ? card.l : 'mid';
      return pre + wcardCardHtml(word, mean, lvl);
    });
  }

  function isBlockStart(lines, i) {
    const line = lines[i];
    if (RE.fence.test(line)) return true;
    if (RE.heading.test(line)) return true;
    if (RE.hr.test(line)) return true;
    if (RE.quote.test(line)) return true;
    if (RE.list.test(line)) return true;
    if (line.indexOf('|') !== -1 && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) return true;
    return false;
  }

  function parseList(lines, start) {
    const baseIndent = indentOf(lines[start]);
    const ordered = /^\s*\d{1,9}[.)]\s+/.test(lines[start]);
    const items = [];
    let i = start;

    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) {
        let j = i + 1;
        while (j < lines.length && /^\s*$/.test(lines[j])) j++;
        if (j < lines.length && RE.listAny.test(lines[j]) && indentOf(lines[j]) >= baseIndent) {
          i = j; continue;
        }
        break;
      }
      const m = line.match(RE.listAnyMatch);
      if (!m) break;
      const indent = m[1].length;
      if (indent < baseIndent) break;
      if (indent > baseIndent) {
        const nested = parseList(lines, i);
        if (items.length) items[items.length - 1].nested += nested.html;
        i = nested.next; continue;
      }
      const marker = m[2];
      const isOrdered = /^\d/.test(marker);
      if (isOrdered !== ordered) break;
      let content = m[3];
      let task = null;
      const tm = content.match(/^\[([ xX])\]\s+(.*)$/);
      if (tm) { task = tm[1].toLowerCase() === 'x'; content = tm[2]; }
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (/^\s*$/.test(l)) break;
        if (RE.heading.test(l) || RE.fence.test(l) || RE.hr.test(l) || RE.quote.test(l)) break;
        const ind = indentOf(l);
        if (RE.listAny.test(l)) break;
        if (ind > indent) { content += ' ' + l.trim(); i++; continue; }
        break;
      }
      items.push({ content: content, task: task, nested: '' });
    }

    const tag = ordered ? 'ol' : 'ul';
    let html = '<' + tag + ' class="md-list" dir="auto">';
    for (const it of items) {
      if (it.task !== null) {
        html += '<li class="md-task" dir="auto"><label><input type="checkbox" disabled' +
          (it.task ? ' checked' : '') + '><span>' + renderInline(it.content) + '</span></label>' +
          it.nested + '</li>';
      } else {
        html += '<li dir="auto">' + renderInline(it.content) + it.nested + '</li>';
      }
    }
    html += '</' + tag + '>';
    return { html: html, next: i };
  }

  function renderMarkdown(markdown) {
    const source = String(markdown || '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ');
    const lines = source.split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }

      const fence = line.match(RE.fence);
      if (fence) {
        const ch = fence[1].charAt(0);
        const lang = fence[2] || '';
        const buf = [];
        i++;
        while (i < lines.length && !isFenceClose(lines[i], ch)) { buf.push(lines[i]); i++; }
        i++;
        const cls = lang ? ' class="language-' + escapeHtml(lang) + '"' : '';
        out.push('<pre dir="ltr"><code' + cls + '>' + escapeHtml(buf.join('\n')) + '</code></pre>');
        continue;
      }

      const head = line.match(RE.heading);
      if (head) {
        const lvl = head[1].length;
        out.push('<h' + lvl + ' dir="auto">' + renderInline(head[2]) + '</h' + lvl + '>');
        i++; continue;
      }

      if (RE.hr.test(line)) { out.push('<hr>'); i++; continue; }

      if (RE.quote.test(line)) {
        const qbuf = [];
        while (i < lines.length && RE.quote.test(lines[i])) {
          qbuf.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
          i++;
        }
        out.push('<blockquote dir="auto">' + renderMarkdown(qbuf.join('\n')) + '</blockquote>');
        continue;
      }

      if (line.indexOf('|') !== -1 && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
        const header = splitRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].indexOf('|') !== -1 && !/^\s*$/.test(lines[i])) {
          rows.push(splitRow(lines[i])); i++;
        }
        let thtml = '<div class="md-table-wrap"><table class="md-table" dir="auto"><thead><tr>';
        for (const c of header) thtml += '<th>' + renderInline(c) + '</th>';
        thtml += '</tr></thead><tbody>';
        for (const row of rows) {
          thtml += '<tr>';
          for (let k = 0; k < header.length; k++) {
            thtml += '<td>' + renderInline(row[k] || '') + '</td>';
          }
          thtml += '</tr>';
        }
        thtml += '</tbody></table></div>';
        out.push(thtml);
        continue;
      }

      if (RE.list.test(line)) {
        const parsed = parseList(lines, i);
        out.push(parsed.html);
        i = parsed.next;
        continue;
      }

      const pbuf = [line];
      i++;
      let closed = false;
      while (i < lines.length) {
        const l = lines[i];
        if (/^\s*$/.test(l)) break;
        if (RE.setext1.test(l) && !RE.hr.test(l)) {
          const lvl = 1;
          out.push('<h' + lvl + ' dir="auto">' + renderInline(pbuf.join(' ').trim()) + '</h' + lvl + '>');
          i++; closed = true;
          break;
        }
        if (RE.setext2.test(l) && !RE.hr.test(l)) {
          const lvl = 2;
          out.push('<h' + lvl + ' dir="auto">' + renderInline(pbuf.join(' ').trim()) + '</h' + lvl + '>');
          i++; closed = true;
          break;
        }
        if (isBlockStart(lines, i)) break;
        pbuf.push(l);
        i++;
      }
      if (!closed) {
        out.push('<p dir="auto">' + renderInline(pbuf.join(' ').trim()) + '</p>');
      }
    }

    return out.join('\n');
  }

  /* =====================================================
     PLAIN-TEXT RENDERER (preserves lines exactly)
     ===================================================== */
  function renderPlain(text) {
    const source = String(text || '').replace(/\r\n?/g, '\n');
    /* النص الخام: بطاقات الكلمات تعمل هنا أيضًا — سطر بسطر (المعنى لبقية السطر) */
    const lines = source.split('\n').map((ln) => wcardifyInline(escapeHtml(ln)));
    return '<div class="md-plain" dir="auto">' + lines.join('\n') + '</div>';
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
     تقسيم الملف الكبير إلى مقاطع تُرسم تِباعًا دون تجميد:
     القطع عند سطر فارغ مزدوج فقط — خارج شيفرة ``` حتى لا
     ينكسر أي كود، والمسافة المزدوجة تضمن عدم قطع قائمة
     متباعدة أو جدول أو اقتباس متعدد الأسطر
     ===================================================== */
  function splitDocChunks(src, isMd) {
    if (!isMd) {
      /* نص خام: مقاطع عند حدود الأسطر كل ~40 ألف حرف */
      const lines = src.split('\n');
      const out = [];
      let buf = [], len = 0;
      for (const ln of lines) {
        buf.push(ln); len += ln.length + 1;
        if (len >= 40000) { out.push(buf.join('\n')); buf = []; len = 0; }
      }
      if (buf.length) out.push(buf.join('\n'));
      return out.length ? out : [''];
    }
    const lines = src.split('\n');
    const chunks = [];
    let buf = [], len = 0, fence = null, blankStreak = 0;
    for (const ln of lines) {
      if (fence) {
        if (isFenceClose(ln, fence)) fence = null;
      } else {
        const f = ln.match(/^\s*(```+|~~~+)/);
        if (f) fence = f[1].charAt(0);
      }
      buf.push(ln); len += ln.length + 1;
      const blank = /^\s*$/.test(ln);
      blankStreak = blank ? blankStreak + 1 : 0;
      /* قطع آمن: مقياس الحجم + سطر فارغ مزدوج + لسنا داخل شيفرة */
      if (len >= 40000 && !fence && blankStreak >= 2) {
        chunks.push(buf.join('\n'));
        buf = []; len = 0;
      }
    }
    if (buf.length) chunks.push(buf.join('\n'));
    return chunks.length ? chunks : [''];
  }

  /* =====================================================
     WYSIWYG — تحويل الورقة المرسومة (HTML) إلى ماركداون
     يجعل وضع القراءة نفسه قابلًا للتحرير: ما تكتبه في
     المعاينة يُزامَن إلى مصدر الماركداون تلقائيًا
     ===================================================== */
  function cleanInline(s) {
    return String(s || '').replace(/[ \t]{2,}/g, ' ').trim();
  }
  function serializeInlineNode(node) {
    if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, ' ');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'strong' || tag === 'b') { const s = innerInline(node); return s ? '**' + s + '**' : ''; }
    if (tag === 'em' || tag === 'i') { const s = innerInline(node); return s ? '*' + s + '*' : ''; }
    if (tag === 'del' || tag === 's') { const s = innerInline(node); return s ? '~~' + s + '~~' : ''; }
    if (tag === 'code') return '`' + node.textContent + '`';
    /* بطاقة كلمة: تعود إلى صيغتها في المصدر كلمة==المعنى */
    if (tag === 'span' && node.classList.contains('wcard')) return wcardToSource(node);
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
    let n = 1;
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
        const cb = li.querySelector('input[type="checkbox"]');
        marker += (cb && cb.checked) ? '[x] ' : '[ ] ';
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
      if (cells.length) rows.push(cells.map((c) => cleanInline(innerInline(c))));
    });
    if (!rows.length) return [];
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r) => r.concat(Array(width).fill('')).slice(0, width);
    const out = ['| ' + pad(rows[0]).join(' | ') + ' |'];
    out.push('|' + Array(width).fill('---').join('|') + '|');
    for (let r = 1; r < rows.length; r++) out.push('| ' + pad(rows[r]).join(' | ') + ' |');
    return out;
  }
  function serializePaperBlock(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    /* بطاقة كلمة عارية في سطح الورقة (ورقة كانت فارغة): سطر واحد */
    if (el.classList && el.classList.contains('wcard')) return [wcardToSource(el)];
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
    for (const el of root.childNodes) {
      /* عقدة نصية عارية مباشرة تحت الورقة (كتابة في ورقة فارغة): فقرة */
      if (el.nodeType === 3) {
        const t = el.nodeValue.replace(/\s+/g, ' ').trim();
        if (t) blocks.push(t);
        continue;
      }
      if (el.nodeType !== 1) continue;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (tag === 'br' || tag === 'script' || tag === 'style') continue;
      const lines = serializePaperBlock(el);
      /* الكتل تُفصل بسطر فارغ — كالمصدر تمامًا، وإلا اندمجت فقرتان متتاليتان */
      if (lines.length) blocks.push(lines.join('\n'));
    }
    return blocks.join('\n\n');
  }
