(function () {
  'use strict';

  /* =====================================================
     i18n — الترجمة (عربي / English)
     ===================================================== */
  const I18N = {
    ar: {
      'app.name': 'Quiet — قارئ هادئ',
      'top.sidebar': 'إخفاء/إظهار القائمة', 'top.new': 'ملف جديد (Ctrl+N)', 'top.edit': 'وضع التعديل (Ctrl+E)',
      'top.save': 'حفظ (Ctrl+S)', 'top.saveAs': 'حفظ باسم (Ctrl+Shift+S)', 'top.search': 'بحث (Ctrl+F)',
      'top.toc': 'الفهرس (Ctrl+G)', 'top.settings': 'الإعدادات', 'top.side': 'تغيير جهة القائمة', 'top.focus': 'وضع التركيز (F)',
      'font.down': 'تصغير الخط', 'font.up': 'تكبير الخط', 'themes': 'السمة',
      'sidebar.lib': 'المكتبة', 'sidebar.recent': 'آخر الملفات', 'open.title': 'افتح ملفًا',
      'open.hint': 'أو أفلت ملفًا نصيًا أو PDF هنا', 'newfile': 'ملف جديد',
      'sc.open': 'فتح ملف', 'sc.new': 'ملف جديد', 'sc.save': 'حفظ', 'sc.saveAs': 'حفظ باسم',
      'sc.edit': 'وضع التعديل', 'sc.search': 'بحث', 'sc.toc': 'الفهرس', 'sc.focus': 'وضع التركيز', 'sc.close': 'إغلاق',
      'editor.hint': 'Ctrl+S للحفظ', 'editor.words': '{n} كلمة · {c} حرف',
      'pdf.thumbs': 'مصغرات الصفحات (Ctrl+M)', 'pdf.prev': 'الصفحة السابقة', 'pdf.next': 'الصفحة التالية',
      'pdf.pageNum': 'رقم الصفحة', 'pdf.zoomOut': 'تصغير', 'pdf.zoomIn': 'تكبير', 'pdf.fit': 'ملاءمة العرض',
      'pdf.toolNote': 'ملاحظة نصية (انقر على الصفحة)', 'pdf.toolErase': 'محو تعليق (انقر عليه)',
      'pdf.ctxCopy': 'نسخ الصفحة كصورة', 'pdf.ctxSave': 'حفظ الصفحة كصورة',
      'pdf.ctxSaveDir': 'حفظ في مجلد الحفظ المفضل', 'pdf.fitPage': 'صفحة كاملة',
      'pdf.fitWidth': 'ملاءمة العرض',
      'pdf.pagesTitle': 'الصفحات', 'pdf.closeThumbs': 'إغلاق المصغرات',
      'search.ph': 'بحث في النص…', 'search.phPdf': 'بحث في الملف…', 'search.prev': 'السابق (Shift+Enter)',
      'search.next': 'التالي (Enter)', 'search.close': 'إغلاق (Esc)',
      'set.language': 'لغة الواجهة', 'set.font': 'الخط', 'set.fontAr': 'خط عربي', 'set.fontLat': 'خط لاتيني', 'set.lineHeight': 'تباعد الأسطر', 'set.width': 'عرض النص',
      'set.renderMode': 'طريقة العرض', 'set.plain': 'نص عادي',
      'set.saveDir': 'مجلد الحفظ الافتراضي', 'set.pickDir': 'اختيار مجلد…',
      'set.saveDirHint': 'تُحفظ الملفات الجديدة والمعدَّلة (md/txt) هنا تلقائيًا في تطبيق سطح المكتب.',
      'toc.title': 'الفهرس',
      'modal.name': 'اسم الملف', 'modal.type': 'نوع الملف', 'modal.md': 'Markdown', 'modal.txt': 'نص عادي', 'modal.cancel': 'إلغاء', 'modal.ok': 'إنشاء', 'modal.done': 'تم',
      'modal.newTitle': 'ملف جديد', 'modal.saveAsTitle': 'حفظ باسم',
      'drop.title': 'أفلت للقراءة', 'drop.hint': 'أي ملف نصي — .txt أو .md أو .pdf أو غيره',
      'home.empty': 'اختر ملفًا من القائمة، أو أفلت ملفًا نصيًا أو PDF هنا لتبدأ القراءة.',
      'home.recent': 'آخر الملفات المفتوحة', 'home.open': 'فتح ملف', 'home.new': 'ملف جديد',
      'meta.stats': '{n} كلمة · {m} د',
      'aria.remove': 'إزالة {t} من القائمة', 'aria.removeTitle': 'إزالة من القائمة',
      'pdf.thumbAria': 'الصفحة {n}', 'pdf.opening': 'جارٍ فتح: {name}…',
      'pdf.notePlaceholder': 'اكتب الملاحظة…', 'pdf.noteDone': 'تم', 'pdf.noteDelete': 'حذف',
      'pdf.ctxCopyText': 'نسخ النص المحدد', 'pdf.ctxFav': 'إضافة الصفحة الحالية إلى المفضلة',
      'toast.removed': 'تمت الإزالة من القائمة',
      'toast.loaded1': 'تم تحميل الملف', 'toast.loadedN': 'تم تحميل {n} ملفات',
      'toast.binary1': 'تم تخطي ملف ثنائي غير قابل للقراءة كنص', 'toast.binaryN': 'تم تخطي {n} ملفات ثنائية',
      'toast.pdfSkip': 'لا يمكن قراءة {name} كنص (ثنائي)',
      'toast.saved': 'تم الحفظ', 'toast.savedTo': 'تم الحفظ في: {p}', 'toast.savedDownload': 'تم الحفظ — نُزِّل الملف',
      'toast.autosaved': 'حُفظ تلقائيًا', 'toast.restored': 'استُعيدت تعديلات لم تُحفظ من الجلسة السابقة',
      'toast.nothingToSave': 'لا يوجد ملف مفتوح للحفظ', 'toast.saveFail': 'تعذّر الحفظ: {e}',
      'toast.dirSaved': 'مجلد الحفظ: {p}', 'toast.dirBrowser': 'في المتصفح تُحفظ الملفات بالتنزيل (المتصفح لا يتيح المسارات).',
      'toast.created': 'أُنشئ ملف جديد — أضف المحتوى ثم احفظ بـ Ctrl+S',
      'toast.pdfOpened': 'تم فتح الملف', 'toast.pdfFail': 'تعذّر فتح PDF: {e}',
      'toast.pdfNeedsServer': 'قراءة PDF تتطلب التطبيق المكتبي أو تشغيل خادم محلي (run_browser).',
      'toast.pdfEncrypted': 'الملف محمي بكلمة مرور أو تالف',
      'toast.exporting': 'جارٍ التصدير…', 'toast.exported': 'تم تصدير PDF مع التعليقات', 'toast.exportFail': 'تعذّر التصدير: {e}',
      'toast.pageCopied': 'نُسخت الصفحة كصورة — الصقها في أي برنامج',
      'toast.pageCopiedFail': 'النسخ غير مدعوم هنا — استخدم «حفظ الصفحة كصورة»',
      'toast.pageSaved': 'حُفظت الصفحة كصورة',
      'toast.pageSavedTo': 'حُفظت في مجلد الحفظ: {p}',
      'toast.pageSaveFail': 'فشل حفظ الصفحة',
      'toast.pageFav': 'أُضيفت الصفحة {n} إلى المفضلة — تجدها في «الصفحات المحفوظة»',
      'toast.noSelection': 'لا يوجد نص محدد', 'toast.copiedSelection': 'نُسخ النص المحدد ({n} حرفًا)',
      'toast.copyFail': 'تعذّر نسخ النص',
      'toast.pdfReadOnly': 'ملفات PDF للقراءة فقط',
      'toast.exportNothing': 'لا توجد تعليقات — سيُصدَّر الملف كما هو',
      'toast.pageRange': 'رقم الصفحة بين 1 و {n}',
      'toast.searchNoResults': 'لا نتائج',
      'toast.focusOn': 'وضع التركيز — Esc للخروج',
      'toast.bigFile': 'ملف كبير — عُرض كنص عادي للحفاظ على السلاسة',
      'side.open': 'فتح ملف', 'side.recent': 'آخر الملفات',
      'side.myFolder': 'مجلدي', 'side.newFolder': 'مجلد جديد', 'side.refresh': 'تحديث',
      'side.folders': 'المجلدات', 'side.pages': 'الصفحات المحفوظة',
      'lib.title': 'المكتبة', 'lib.import': 'استيراد كتب',
      'lib.importDone': 'تم استيراد {n} كتاب',
      'lib.clear': 'حذف الجميع', 'lib.clearTitle': 'حذف جميع الكتب',
      'lib.clearMsg': 'سيتم حذف جميع الكتب ({n}) من المكتبة نهائيًا — الحذف يبقى حتى بعد الخروج من البرنامج. هل تريد المتابعة؟',
      'lib.clearEmpty': 'المكتبة فارغة بالفعل',
      'side.pin': 'تثبيت القسم مفتوحًا', 'side.unpin': 'إلغاء تثبيت القسم',
      'side.emptyRecent': 'لا ملفات حديثة بعد',
      'side.emptyFolder': 'المجلد فارغ — أنشئ مجلدًا أو ملفًا جديدًا',
      'side.noFolder': 'لم تُختر مجلد الحفظ بعد — اختر مجلدًا ليظهر هنا بكل مجلداته وملفاته',
      'side.noFolderShort': 'اختر مجلد الحفظ لتبدأ شجرة ملفاتك',
      'side.emptyLib': 'لا كتب في المكتبة بعد — أدرج كتابًا PDF من زر «فتح ملف»',
      'side.rootNeeded': 'أنشئ المجلد الرئيسي أولًا لتصبح ملفاتك داخل شجرة المجلدات',
      'side.createRoot': 'إنشاء المجلد الرئيسي',
      'nf.newDir': 'مجلد جديد…',
      'side.browserNote': 'مجلدات افتراضية محفوظة داخل المتصفح — في تطبيق سطح المكتب تُدار مجلدات القرص الحقيقية.',
      'pages.pageN': 'صفحة {n}', 'pages.group': '{book}',
      'pages.empty': 'لا صفحات محفوظة بعد — زر يمين على صفحة PDF ثم «حفظ الصفحة كصورة»',
      'pages.missing': 'الكتاب الأصلي غير موجود في المكتبة',
      'nf.name': 'اسم الملف', 'nf.path': 'مسار الحفظ', 'nf.type': 'نوع الملف',
      'nf.create': 'إنشاء', 'nf.saveHere': 'حفظ هنا', 'nf.root': 'المجلد الرئيسي',
      'nf.titleNew': 'ملف جديد', 'nf.titleSave': 'حفظ الملف',
      'ask.add': 'إضافة إلى المكتبة', 'ask.readonly': 'قراءة فقط',
      'ask.text': 'هل تريد إضافة «{name}» إلى المكتبة؟',
      'toast.addedLib': 'أُضيف الكتاب إلى المكتبة', 'toast.readOnly': 'قراءة فقط — لن يظهر في المكتبة',
      'book.page': 'ص {n}', 'book.pages': '{n} صفحة', 'book.progress': 'تقدم القراءة {n}%',
      'time.now': 'الآن', 'time.min': 'قبل {n} د', 'time.hour': 'قبل {n} س',
      'time.day': 'أمس', 'time.days': 'قبل {n} أيام',
      'modal.renameTitle': 'إعادة تسمية', 'modal.newFolderTitle': 'مجلد جديد',
      'toast.renamed': 'تمت إعادة التسمية', 'toast.folderCreated': 'أُنشئ المجلد',
      'toast.cannotOpen': 'تعذّر فتح الملف', 'toast.nameRequired': 'اكتب اسمًا أولًا',
      'toast.deleteConfirm': 'هل تريد حذف {name}؟ الحذف لا يمكن التراجع عنه.',
      'toast.deleted': 'تم الحذف',
      'side.keys': 'اختصارات', 'side.mdGuide': 'دليل المارك داون',
      'side.changeDir': 'تغيير المجلد الرئيسي', 'side.addBooks': 'إضافة كتب PDF',
      'sb.save': 'حفظ',
      'editor.unwrappedNote': 'الملف يحتوي أسطرًا طويلة جدًا (فوق 100 ألف حرف) — تُعرض بلا لفّ لتفادي تجميد المتصفح، ويوجد تمرير أفقي داخل المحرر فقط',
      'toast.hugePreview': 'ملف ضخم ({mb} ميجابايت) — تُعرض المعاينة لأول جزء فقط، وافتح الملف (زر القلم) للتمرير والتحرير الكامل',
      'md.title': 'دليل المارك داون — اضغط زر النسخ',
      'md.copyAll': 'نسخ الدليل كاملًا',
      'toast.copied': 'تم النسخ', 'modal.confirmDelete': 'تأكيد الحذف',
      'modal.deleteYes': 'حذف',
      'toast.deleteDisk': 'سيُحذف «{name}» نهائيًا من القرص ومن القائمة.',
      'toast.deleteMem': 'سيُزال «{name}» من القائمة والمحفوظات.',
      'toast.delFail': 'تعذّر حذف «{name}» — تحقق من الصلاحيات أو أغلقه إن كان مفتوحًا في برنامج آخر.',
      'confirm.delFolder': 'سيُحذف المجلد «{name}» بكل محتوياته (مجلدات وملفات) نهائيًا.',
      'tab.files': 'الملفات', 'tab.library': 'المكتبة', 'tab.saved': 'المحفوظة',
      'tree.newFolderIn': 'إنشاء مجلد داخل «{name}»',
      'tree.newFileIn': 'إنشاء ملف داخل «{name}»',
      'tree.rename': 'إعادة تسمية «{name}»',
      'tree.delete': 'حذف «{name}»',
      'tree.kindMd': 'ملف Markdown', 'tree.kindTxt': 'ملف نصي', 'tree.kindPdf': 'ملف PDF', 'tree.kindFolder': 'مجلد',
      'lib.author': 'مستند PDF',
      'saved.remove': 'إزالة الصفحة المحفوظة',
      'empty.filesTitle': 'لا توجد ملفات بعد',
      'empty.filesText': 'اختر مجلدًا رئيسيًا أو أنشئ ملفك الأول ليظهر في الشجرة.',
      'empty.libTitle': 'المكتبة فارغة',
      'empty.libText': 'أضف كتب PDF من زر «فتح ملف» لتظهر هنا كبطاقات مرتبة.',
      'empty.savedTitle': 'لا توجد صفحات محفوظة بعد',
      'empty.savedText': 'أثناء القراءة، احفظ أي صفحة PDF لتظهر هنا مصنّفة حسب الكتاب.',
      'aria.delete': 'حذف {t}', 'aria.deleteTitle': 'حذف الملف'
    },
    en: {
      'app.name': 'Quiet — Calm Reader',
      'top.sidebar': 'Toggle library', 'top.new': 'New file (Ctrl+N)', 'top.edit': 'Edit mode (Ctrl+E)',
      'top.save': 'Save (Ctrl+S)', 'top.saveAs': 'Save as (Ctrl+Shift+S)', 'top.search': 'Search (Ctrl+F)',
      'top.toc': 'Contents (Ctrl+G)', 'top.settings': 'Settings', 'top.side': 'Switch library side', 'top.focus': 'Focus mode (F)',
      'font.down': 'Smaller text', 'font.up': 'Larger text', 'themes': 'Theme',
      'sidebar.lib': 'Library', 'sidebar.recent': 'Recent', 'open.title': 'Open a file',
      'open.hint': 'or drop any text or PDF file here', 'newfile': 'New file',
      'sc.open': 'Open file', 'sc.new': 'New file', 'sc.save': 'Save', 'sc.saveAs': 'Save as',
      'sc.edit': 'Edit mode', 'sc.search': 'Search', 'sc.toc': 'Contents', 'sc.focus': 'Focus mode', 'sc.close': 'Close',
      'editor.hint': 'Ctrl+S to save', 'editor.words': '{n} words · {c} chars',
      'pdf.thumbs': 'Page thumbnails (Ctrl+M)', 'pdf.prev': 'Previous page', 'pdf.next': 'Next page',
      'pdf.pageNum': 'Page number', 'pdf.zoomOut': 'Zoom out', 'pdf.zoomIn': 'Zoom in', 'pdf.fit': 'Fit width',
      'pdf.toolNote': 'Text note (click a page)', 'pdf.toolErase': 'Erase annotation (click it)',
      'pdf.ctxCopy': 'Copy page as image', 'pdf.ctxSave': 'Save page as image',
      'pdf.ctxSaveDir': 'Save to my save folder', 'pdf.fitPage': 'Fit whole page',
      'pdf.fitWidth': 'Fit width',
      'pdf.pagesTitle': 'Pages', 'pdf.closeThumbs': 'Close thumbnails',
      'search.ph': 'Search in text…', 'search.phPdf': 'Search in document…', 'search.prev': 'Previous (Shift+Enter)',
      'search.next': 'Next (Enter)', 'search.close': 'Close (Esc)',
      'set.language': 'Interface language', 'set.font': 'Font', 'set.lineHeight': 'Line height', 'set.width': 'Text width',
      'set.renderMode': 'Render mode', 'set.plain': 'Plain',
      'set.saveDir': 'Default save folder', 'set.pickDir': 'Choose folder…',
      'set.saveDirHint': 'New and edited text files (md/txt) will be saved here by default in the desktop app.',
      'toc.title': 'Contents',
      'modal.name': 'File name', 'modal.type': 'File type', 'modal.md': 'Markdown', 'modal.txt': 'Plain text', 'modal.cancel': 'Cancel', 'modal.ok': 'Create', 'modal.done': 'Done',
      'modal.newTitle': 'New file', 'modal.saveAsTitle': 'Save as',
      'drop.title': 'Drop to read', 'drop.hint': 'any text file — .txt, .md, .pdf or others',
      'home.empty': 'Pick a file from the library, or drop a text or PDF file here to start reading.',
      'home.recent': 'Recently opened', 'home.open': 'Open file', 'home.new': 'New file',
      'meta.stats': '{n} words · {m} min',
      'aria.remove': 'Remove {t} from the list', 'aria.removeTitle': 'Remove from list',
      'pdf.thumbAria': 'Page {n}', 'pdf.opening': 'Opening: {name}…',
      'pdf.notePlaceholder': 'Write a note…', 'pdf.noteDone': 'Done', 'pdf.noteDelete': 'Delete',
      'pdf.ctxCopyText': 'Copy selected text', 'pdf.ctxFav': 'Add current page to favorites',
      'toast.removed': 'Removed from the list',
      'toast.loaded1': 'File loaded', 'toast.loadedN': '{n} files loaded',
      'toast.binary1': 'Skipped a binary file that cannot be read as text', 'toast.binaryN': 'Skipped {n} binary files',
      'toast.pdfSkip': 'Cannot read {name} as text (binary)',
      'toast.saved': 'Saved', 'toast.savedTo': 'Saved to: {p}', 'toast.savedDownload': 'Saved — file downloaded',
      'toast.autosaved': 'Auto-saved', 'toast.restored': 'Unsaved edits from the previous session were restored',
      'toast.nothingToSave': 'No open file to save', 'toast.saveFail': 'Could not save: {e}',
      'toast.dirSaved': 'Save folder: {p}', 'toast.dirBrowser': 'In the browser, files are saved via download (no paths available).',
      'toast.created': 'New file created — add content and press Ctrl+S to save',
      'toast.pdfOpened': 'Document opened', 'toast.pdfFail': 'Failed to open PDF: {e}',
      'toast.pdfNeedsServer': 'Reading PDFs requires the desktop app or a local server (run_browser).',
      'toast.pdfEncrypted': 'The file is password-protected or damaged',
      'toast.exporting': 'Exporting…', 'toast.exported': 'Exported a PDF with annotations', 'toast.exportFail': 'Export failed: {e}',
      'toast.pageCopied': 'Page copied as image — paste it anywhere',
      'toast.pageCopiedFail': 'Copy not supported here — use Save page as image',
      'toast.pageSaved': 'Page saved as image',
      'toast.pageSavedTo': 'Saved to your folder: {p}',
      'toast.pageSaveFail': 'Failed to save the page',
      'toast.pageFav': 'Page {n} added to favorites — see it under Saved pages',
      'toast.noSelection': 'No text selected', 'toast.copiedSelection': 'Selection copied ({n} chars)',
      'toast.copyFail': 'Could not copy the text',
      'toast.pdfReadOnly': 'PDF files are read-only',
      'toast.exportNothing': 'No annotations — the file will be exported as is',
      'toast.pageRange': 'Page number is between 1 and {n}',
      'toast.searchNoResults': 'No matches',
      'toast.focusOn': 'Focus mode — Esc to exit',
      'toast.bigFile': 'Large file — rendered as plain text for smoothness',
      'side.open': 'Open', 'side.recent': 'Recent files',
      'side.myFolder': 'My folder', 'side.newFolder': 'New folder', 'side.refresh': 'Refresh',
      'side.folders': 'Folders', 'side.pages': 'Saved pages',
      'lib.title': 'Library', 'lib.import': 'Import books',
      'lib.importDone': 'Imported {n} book(s)',
      'lib.clear': 'Clear all', 'lib.clearTitle': 'Clear the library',
      'lib.clearMsg': 'All {n} book(s) will be permanently removed from the library — deletion persists after closing the app. Continue?',
      'lib.clearEmpty': 'The library is already empty',
      'side.pin': 'Keep this section open', 'side.unpin': 'Unpin section',
      'side.emptyRecent': 'No recent files yet',
      'side.emptyFolder': 'Folder is empty — create a folder or a file',
      'side.noFolder': 'No save folder chosen yet — pick one and its folders and files will appear here',
      'side.noFolderShort': 'Pick a save folder to start your file tree',
      'side.emptyLib': 'No books in the library yet — add a PDF book via "Open file"',
      'side.rootNeeded': 'Create the main folder first so your files live inside the folder tree',
      'side.createRoot': 'Create main folder',
      'nf.newDir': 'New folder…',
      'side.browserNote': 'Virtual folders stored in the browser — the desktop app manages real disk folders.',
      'pages.pageN': 'Page {n}', 'pages.group': '{book}',
      'pages.empty': 'No saved pages yet — right-click a PDF page and choose "Save page as image"',
      'pages.missing': 'The original book is no longer in the library',
      'nf.name': 'File name', 'nf.path': 'Save path', 'nf.type': 'File type',
      'nf.create': 'Create', 'nf.saveHere': 'Save here', 'nf.root': 'Main folder',
      'nf.titleNew': 'New file', 'nf.titleSave': 'Save file',
      'ask.add': 'Add to library', 'ask.readonly': 'Read only',
      'ask.text': 'Add "{name}" to the library?',
      'toast.addedLib': 'Book added to the library', 'toast.readOnly': 'Read only — it will not appear in the library',
      'book.page': 'p. {n}', 'book.pages': '{n} pages', 'book.progress': 'Reading progress {n}%',
      'time.now': 'Just now', 'time.min': '{n}m ago', 'time.hour': '{n}h ago',
      'time.day': 'Yesterday', 'time.days': '{n}d ago',
      'modal.renameTitle': 'Rename', 'modal.newFolderTitle': 'New folder',
      'toast.renamed': 'Renamed', 'toast.folderCreated': 'Folder created',
      'toast.cannotOpen': 'Could not open the file', 'toast.nameRequired': 'Type a name first',
      'toast.deleteConfirm': 'Delete {name}? This cannot be undone.',
      'toast.deleted': 'Deleted',
      'side.keys': 'Shortcuts', 'side.mdGuide': 'Markdown guide',
      'side.changeDir': 'Change root folder', 'side.addBooks': 'Add PDF books',
      'sb.save': 'Save',
      'editor.unwrappedNote': 'This file has extremely long lines (100k+ characters) — shown unwrapped to avoid freezing the browser; horizontal scrolling stays inside the editor',
      'toast.hugePreview': 'Huge file ({mb} MB) — preview shows the first part only; open it (pencil button) for full scrolling and editing',
      'md.title': 'Markdown guide — click the copy button',
      'md.copyAll': 'Copy the whole guide',
      'toast.copied': 'Copied', 'modal.confirmDelete': 'Confirm delete',
      'modal.deleteYes': 'Delete',
      'toast.deleteDisk': '"{name}" will be permanently deleted from disk and lists.',
      'toast.deleteMem': '"{name}" will be removed from the library and storage.',
      'toast.delFail': 'Could not delete "{name}" — check permissions or close it if open elsewhere.',
      'confirm.delFolder': 'Folder "{name}" and all its contents (folders and files) will be permanently deleted.',
      'tab.files': 'Files', 'tab.library': 'Library', 'tab.saved': 'Saved',
      'tree.newFolderIn': 'New folder inside "{name}"',
      'tree.newFileIn': 'New file inside "{name}"',
      'tree.rename': 'Rename "{name}"',
      'tree.delete': 'Delete "{name}"',
      'tree.kindMd': 'Markdown file', 'tree.kindTxt': 'Text file', 'tree.kindPdf': 'PDF file', 'tree.kindFolder': 'Folder',
      'lib.author': 'PDF document',
      'saved.remove': 'Remove saved page',
      'empty.filesTitle': 'No files yet',
      'empty.filesText': 'Pick a root folder or create your first file to see it in the tree.',
      'empty.libTitle': 'The library is empty',
      'empty.libText': 'Add PDF books via "Open file" and they appear here as cards.',
      'empty.savedTitle': 'No saved pages yet',
      'empty.savedText': 'While reading, save any PDF page and it appears here grouped by book.',
      'aria.delete': 'Delete {t}', 'aria.deleteTitle': 'Delete file'
    }
  };

  function t(key, vars) {
    const dict = I18N[state.lang] || I18N.ar;
    let s = dict[key] || I18N.ar[key] || key;
    if (vars) {
      for (const k in vars) s = s.replace('{' + k + '}', String(vars[k]));
    }
    return s;
  }

  /* تطبيق مفاتيح الترجمة على العناصر الثابتة */
  function applyI18nDOM() {
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
    document.querySelectorAll('[data-i18n-arialabel]').forEach((el) => { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-arialabel'))); });
    document.title = t('app.name');
  }

  /* =====================================================
     DOM REFERENCES
     ===================================================== */
  const $ = (id) => document.getElementById(id);

  const bodyEl       = document.body;
  const paper        = $('paper');
  const topbar       = $('topbar');
  const docTitleText = $('docTitleText');
  const dirtyDot     = $('dirtyDot');
  const fileList     = $('fileList');
  const fileCount    = $('fileCount');
  const fileInput    = $('fileInput');
  const dropzone     = null; /* حُذفت منطقة الإفلات القديمة — الإفلات يعمل على النافذة كاملة */
  const sidebar      = $('sidebar');
  const sideResizer  = $('sideResizer');
  const sidebarToggle = $('sidebarToggle');
  const scrim        = $('scrim');
  const fontUp       = $('fontUp');
  const fontDown     = $('fontDown');
  const fontStepper  = $('fontStepper');
  const fontSizeValue = $('fontSizeValue');
  const focusToggle  = $('focusToggle');
  const sideSwitch   = $('sideSwitch');
  const progressBar  = $('progressBar');
  const toastEl      = $('toast');
  const dropOverlay  = $('dropOverlay');

  const newBtn      = $('newBtn');
  const editBtn     = $('editBtn');
  const saveBtn     = $('saveBtn');
  const saveAsBtn   = $('saveAsBtn');
  const editorWrap  = $('editorWrap');
  const editorArea  = $('editorArea');
  const editorCount = $('editorCount');

  const recentsMenuEl  = $('recentsMenu');
  const recentCountEl  = $('recentCount');
  const folderTreeEl   = $('folderTree');
  const sideScrollEl   = $('sideScroll');

  const modalMsg       = $('modalMsg');
  const modalNameField = $('modalNameField');
  const footKeysBtn    = $('footKeysBtn');
  const footMdBtn      = $('footMdBtn');
  const mdGuideEl      = $('mdGuide');
  const mdGuideList    = $('mdGuideList');
  const shortcutsFoot  = $('shortcutsFoot');

  const searchToggle = $('searchToggle');
  const searchBar    = $('searchBar');
  const searchInput  = $('searchInput');
  const searchCount  = $('searchCount');
  const searchPrev   = $('searchPrev');
  const searchNext   = $('searchNext');
  const searchClose  = $('searchClose');

  const tocToggle    = $('tocToggle');
  const tocPanel     = $('tocPanel');
  const tocList      = $('tocList');

  const settingsToggle  = $('settingsToggle');
  const settingsPopover = $('settingsPopover');
  const saveDirPath  = $('saveDirPath');
  const pickSaveDir  = $('pickSaveDir');

  const modalScrim = $('modalScrim');
  const modalTitle = $('modalTitle');
  const modalName  = $('modalName');
  const modalTypeField = $('modalTypeField');
  const modalOk    = $('modalOk');
  const modalCancel = $('modalCancel');

  /* =====================================================
     STATE
     ===================================================== */
  const STORE_KEY = 'quiet-reader:v5';
  const FONT_STEPS = [16, 17, 18, 19, 20, 22, 24, 26, 28, 30, 34, 38];
  const BIG_FILE = 1000000;
  /* فوق هذا الحجم: سقف ارتفاع للمحرر (تمرير داخلي) + معاينة للقراءة فقط —
     الارتفاع اللانهائي كان يصل لملايين البكسل ويجمّد المشروع كله */
  const HUGE_FILE = 400000;
  const RECENTS_MAX = 30;
  const RECENTS_HOME = 3;

  const state = {
    theme: 'ivory',
    fontSize: 20,
    side: 'right',
    sidebarOpen: true,
    sideW: 300, /* عرض القائمة الجانبية — قابل للسحب ويُحفظ */
    focus: false,
    fontFamily: 'sans',
    lineHeight: 1.8,
    textWidth: 60,
    positions: {},
    modes: {},
    docs: [],
    activeId: '',
    uiDir: 'rtl',
    sideAuto: true,
    lang: 'ar',
    saveDir: '',
    dirHandle: null,
    newFileTargetDir: '',
    fontAr: 'readex',
    fontLat: 'inter',
    dirty: {},
    editing: false,
    desktop: false,
    /* أقسام الشريط الجانبي: الفتح/الطي + التثبيت */
    sections: { recent: false, folders: true, library: true, pages: false },
    pins: { folders: false, library: false, pages: false },
    /* تبويب القائمة الجانبية النشط (التصميم الجديد): files / library / saved */
    sideTab: 'files',
    /* الصفحات المحفوظة من PDF: {book, page, ts, docId} */
    savedPages: [],
    /* نشاط القراءة: docId -> آخر فتح (لترتيب المكتبة) */
    openedAt: {},
    /* صور مصغرة للكتب: docId -> {cover, last, lastPage, pages, ts} */
    thumbs: {}
  };

  const searchState = { isOpen: false, query: '', matches: [], current: -1 };

  /* =====================================================
     HELPERS
     ===================================================== */
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2600);
  }

  function fmtCount(n) {
    try { return new Intl.NumberFormat('en').format(n); }
    catch (e) { return String(n); }
  }

  /* عدّ سريع بمسح واحد — نسخة regex الثلاثية كانت تجمد الملفات الضخمة (4.4MB) */
  function wordCountFast(s) {
    let count = 0, inWord = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      if (ch === 32 || ch === 10 || ch === 13 || ch === 9) inWord = false;
      else if (!inWord) { count++; inWord = true; }
    }
    return count;
  }
  function wordCount(md) {    const text = String(md)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      .replace(/[#>*_`~\-|]/g, ' ');
    try {
      if (window.Intl && Intl.Segmenter) {
        const seg = new Intl.Segmenter(undefined, { granularity: 'word' });
        let count = 0;
        for (const s of seg.segment(text)) if (s.isWordLike) count++;
        return count;
      }
    } catch (e) {}
    const m = text.match(/[\p{L}\p{N}]+/gu);
    return m ? m.length : 0;
  }

  function debounce(fn, wait) {
    let timer;
    return function () {
      const ctx = this, args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(ctx, args), wait);
    };
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v >= 1024 * 1024) return (v / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
    if (v >= 1024) return Math.round(v / 1024) + ' KB';
    return v + ' B';
  }

  function hashPath(p) {
    const s = String(p || '');
    let h = 5381;
    for (let i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; }
    return h.toString(36);
  }

  function isMarkdownName(name) {
    return /\.(md|markdown|mdx|mkd|mdown)$/i.test(String(name || ''));
  }

  function isPdfName(name) {
    return /\.pdf$/i.test(String(name || ''));
  }

  /* الامتدادات النصية/البرمجية القابلة للتعديل — تظهر فقط في شجرة المجلدات
     (تُستبعد الصور والثنائية والمضغوطة وكل ما لا يمكن قراءته أو تحريره) */
  const TREE_TEXT_EXT = new Set([
    'md', 'markdown', 'mdx', 'mkd', 'mdown',
    'txt', 'text', 'log', 'csv', 'tsv',
    'json', 'xml', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf',
    'rst', 'adoc', 'tex',
    'py', 'js', 'ts', 'css', 'html', 'htm', 'sh', 'bat', 'ps1',
    'c', 'h', 'cpp', 'hpp', 'java', 'kt', 'rs', 'go', 'rb', 'php', 'sql',
    'srt', 'vtt', 'lrc'
  ]);
  function isEditableName(name) {
    const s = String(name || '');
    const dot = s.lastIndexOf('.');
    if (dot <= 0) return false;
    return TREE_TEXT_EXT.has(s.slice(dot + 1).toLowerCase());
  }

  function baseName(p) {
    return String(p || '').replace(/\\/g, '/').split('/').pop();
  }

  /* =====================================================
     BRIDGE — موحّد: Tauri / pywebview / المتصفح
     ===================================================== */
  const Bridge = {
    kind: 'browser',
    tauriInvoke: null,

    detect() {
      try {
        if (window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === 'function') {
          this.kind = 'tauri';
          this.tauriInvoke = window.__TAURI__.core.invoke.bind(window.__TAURI__.core);
          state.desktop = true;
        }
      } catch (e) { /* keep browser */ }
      return this.kind;
    },

    async pwApi() {
      if (this.kind === 'tauri') return null;
      if (window.pywebview && window.pywebview.api) return window.pywebview.api;
      return new Promise((resolve) => {
        let done = false;
        const check = () => {
          if (window.pywebview && window.pywebview.api) { done = true; state.desktop = true; resolve(window.pywebview.api); }
        };
        window.addEventListener('pywebviewready', check);
        check();
        setTimeout(() => { if (!done) resolve(null); }, 4000);
      });
    },

    async invokeTauri(cmd, args) {
      if (!this.tauriInvoke) return null;
      try { return await this.tauriInvoke(cmd, args || {}); }
      catch (e) { console.warn('tauri cmd failed', cmd, e); return null; }
    },

    /* --- حوارات الملفات --- */
    async openDialog() {
      if (this.kind === 'tauri') {
        const recs = await this.invokeTauri('open_dialog', { mode: 'any' });
        return Array.isArray(recs) ? recs : null;
      }
      const api = await this.pwApi();
      if (api && api.open_dialog) {
        try { return await api.open_dialog(); } catch (e) { return null; }
      }
      return null;
    },

    async readPaths(paths) {
      if (this.kind === 'tauri') {
        const recs = await this.invokeTauri('read_paths', { paths });
        return Array.isArray(recs) ? recs : [];
      }
      const api = await this.pwApi();
      if (api && api.read_paths) {
        try { return await api.read_paths(paths); } catch (e) { return []; }
      }
      return [];
    },

    async saveDialog(suggestedName, ext) {
      const filters = ext === '.pdf'
        ? [{ name: 'PDF', extensions: ['pdf'] }]
        : [{ name: ext === '.txt' ? 'Text' : 'Markdown', extensions: [String(ext || '.md').replace('.', '')] }];
      if (this.kind === 'tauri') {
        return await this.invokeTauri('save_dialog', { suggestedName: suggestedName || 'untitled.md', ext });
      }
      const api = await this.pwApi();
      if (api && api.save_dialog) {
        try { return await api.save_dialog(suggestedName, ext); } catch (e) { return null; }
      }
      return null;
    },

    async pickFolder() {
      if (this.kind === 'tauri') return await this.invokeTauri('pick_folder', {});
      const api = await this.pwApi();
      if (api && api.pick_folder) {
        try { return await api.pick_folder(); } catch (e) { return null; }
      }
      return null;
    },

    async writeChecked(path, content, expected) {
      if (this.kind === 'tauri') return !!(await this.invokeTauri('write_checked', {path, content, expected}));
      const api = await this.pwApi();
      return !!(api && await api.write_checked(path, content, expected));
    },
    async writeFile(path, text) {
      if (this.kind === 'tauri') return !!(await this.invokeTauri('write_file', { path, content: text }));
      const api = await this.pwApi();
      if (api && api.write_file) {
        try { return !!(await api.write_file(path, text)); } catch (e) { return false; }
      }
      return false;
    },

    async writeBytesBase64(path, b64) {
      /* ملاحظة: تاوري يطلب مفاتيح camelCase — base64Data تقابل base64_data في راست */
      if (this.kind === 'tauri') return !!(await this.invokeTauri('write_bytes', { path, base64Data: b64 }));
      const api = await this.pwApi();
      if (api && api.write_bytes) {
        try { return !!(await api.write_bytes(path, b64)); } catch (e) { return false; }
      }
      return false;
    },

    async readBase64(path) {
      if (this.kind === 'tauri') return await this.invokeTauri('read_file_base64', { path });
      const api = await this.pwApi();
      if (api && api.read_file_base64) {
        try { return await api.read_file_base64(path); } catch (e) { return null; }
      }
      return null;
    },

    fileUrl(path) {
      if (this.kind === 'tauri' && window.__TAURI__.core && window.__TAURI__.core.convertFileSrc) {
        try { return window.__TAURI__.core.convertFileSrc(path, 'quietfile'); } catch (e) { return null; }
      }
      return null;
    },

    /* --- المفتاح/القيمة على القرص (تعليقات PDF وما شابه) --- */
    async dataGet(key) {
      if (this.kind === 'tauri') return await this.invokeTauri('data_get', { key });
      const api = await this.pwApi();
      if (api && api.get_data) {
        try { return await api.get_data(key); } catch (e) { return null; }
      }
      try { const v = localStorage.getItem('qr-data:' + key); return v === null ? null : v; }
      catch (e) { return null; }
    },

    async dataSet(key, value) {
      if (this.kind === 'tauri') return !!(await this.invokeTauri('data_set', { key, value: String(value) }));
      const api = await this.pwApi();
      if (api && api.set_data) {
        try { return !!(await api.set_data(key, String(value))); } catch (e) { return false; }
      }
      try { localStorage.setItem('qr-data:' + key, String(value)); return true; }
      catch (e) { return false; }
    },

    /* --- إدارة المجلدات (متاحة في التطبيق المكتبي فقط) --- */
    async listDir(path) {
      if (this.kind === 'tauri') {
        const r = await this.invokeTauri('list_dir', { path });
        return Array.isArray(r) ? r : null;
      }
      const api = await this.pwApi();
      if (api && api.list_dir) {
        try { return await api.list_dir(path); } catch (e) { return null; }
      }
      return null;
    },

    async createDir(path) {
      if (this.kind === 'tauri') return !!(await this.invokeTauri('create_dir', { path }));
      const api = await this.pwApi();
      if (api && api.create_dir) {
        try { return !!(await api.create_dir(path)); } catch (e) { return false; }
      }
      return false;
    },

    async renamePath(oldPath, newPath) {
      if (this.kind === 'tauri') return !!(await this.invokeTauri('rename_path', { oldPath, newPath }));
      const api = await this.pwApi();
      if (api && api.rename_path) {
        try { return !!(await api.rename_path(oldPath, newPath)); } catch (e) { return false; }
      }
      return false;
    },

    async deletePath(path, recursive) {
      if (this.kind === 'tauri') {
        if (recursive) return !!(await this.invokeTauri('delete_tree', { path }));
        return !!(await this.invokeTauri('delete_path', { path }));
      }
      const api = await this.pwApi();
      if (api) {
        if (recursive && typeof api.delete_tree === 'function') {
          try { return !!(await api.delete_tree(path)); } catch (e) { return false; }
        }
        if (typeof api.delete_path === 'function') {
          try { return !!(await api.delete_path(path)); } catch (e) { return false; }
        }
      }
      return false;
    },

    /* --- الأحدث --- */
    async getRecents() {
      if (this.kind === 'tauri') {
        const r = await this.invokeTauri('get_recents', {});
        return Array.isArray(r) ? r : [];
      }
      const api = await this.pwApi();
      if (api && api.get_recents) {
        try { return await api.get_recents(); } catch (e) { return []; }
      }
      return [];
    },

    async noteOpen(path) {
      if (this.kind === 'tauri') { await this.invokeTauri('note_open', { path }); return; }
      const api = await this.pwApi();
      if (api && api.note_open) { try { await api.note_open(path); } catch (e) {} }
    },

    async setTitle(title) {
      if (this.kind === 'tauri') { await this.invokeTauri('set_title', { title }); return; }
      const api = await this.pwApi();
      if (api && api.set_title) { try { await api.set_title(title); } catch (e) {} }
    },

    /* --- رسالة آخر فشل كتابة من الطبقة الخلفية (خطأ واضح بدل «فشل الحفظ» الصامت) --- */
    async lastError() {
      if (this.kind === 'tauri') return await this.invokeTauri('last_error', {});
      const api = await this.pwApi();
      if (api && api.get_last_error) { try { return await api.get_last_error(); } catch (e) { return null; } }
      return null;
    },

    /* --- ملفات النظام: مسارات الإقلاع (سطر الأوامر) + الفتح الخارجي أثناء التشغيل ---
       النسخة الثانية (نقرة مدير الملفات على ملف والبرنامج يعمل) تسلّم مساراتها
       للنسخة الأولى عبر مقبس محلي ثم تخرج؛ الأولى تمررها إلى الواجهة عبر الجسر */
    async takeLaunchFiles() {
      if (this.kind === 'tauri') {
        const r = await this.invokeTauri('take_launch_files', {});
        return Array.isArray(r) ? r : [];
      }
      const api = await this.pwApi();
      if (api && api.take_launch_files) {
        try { const r = await api.take_launch_files(); return Array.isArray(r) ? r : []; }
        catch (e) { return []; }
      }
      return [];
    },

    async takeExternalFiles() {
      if (this.kind === 'tauri') {
        const r = await this.invokeTauri('take_external_files', {});
        return Array.isArray(r) ? r : [];
      }
      const api = await this.pwApi();
      if (api && api.take_external_files) {
        try { const r = await api.take_external_files(); return Array.isArray(r) ? r : []; }
        catch (e) { return []; }
      }
      return [];
    }
  };
  Bridge.detect();

  /* رابط تحميل بايتات ملف لأي مصدر (تاوري/بايوبفيفيو/متصفح) */
  async function getDocBytes(doc) {
    if (doc.bytes) return doc.bytes;
    /* مسار احتياطي مشترك: قراءة base64 عبر الجسر — لا يفشل لو تعطل بروتوكول الأصول */
    const readViaBridge = async () => {
      if (doc.path && Bridge.kind !== 'browser') {
        const b64 = await Bridge.readBase64(doc.path);
        if (b64) {
          const bin = atob(b64);
          const u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          doc.bytes = u8.buffer;
          return doc.bytes;
        }
      }
      return null;
    };
    if (Bridge.kind === 'tauri' && doc.path) {
      try {
        const url = Bridge.fileUrl(doc.path);
        if (url) {
          const res = await fetch(url);
          if (res.ok) {
            const buf = await res.arrayBuffer();
            doc.bytes = buf;
            return buf;
          }
        }
      } catch (e) { /* بروتوكول الأصول تعطل — المسار الاحتياطي أدناه */ }
      const viaBridge = await readViaBridge();
      if (viaBridge) return viaBridge;
      throw new Error('fetch failed');
    }
    const viaBridge = await readViaBridge();
    if (viaBridge) return viaBridge;
    throw new Error('no source');
  }

  /* =====================================================
     PERSISTENCE
     ===================================================== */
  function savePrefs() {
    /* أوضاع ملفات المتصفح المؤقتة (doc-user-N) لا تُحفظ: المعرفات تُعاد
       استخدامها في كل جلسة — حفظها كان يلتصق وضع ملف قديم بملف جديد */
    const modesPersisted = {};
    for (const k of Object.keys(state.modes)) if (!/^doc-user-\d+$/.test(k)) modesPersisted[k] = state.modes[k];
    const jsonStr = JSON.stringify({
      theme: state.theme,
      fontSize: state.fontSize,
      side: state.side,
      sideAuto: state.sideAuto,
      sideW: state.sideW,
      fontFamily: state.fontFamily,
      lineHeight: state.lineHeight,
      textWidth: state.textWidth,
      positions: state.positions,
      modes: modesPersisted,
      lang: state.lang,
      saveDir: state.saveDir,
      fontAr: state.fontAr,
      fontLat: state.fontLat,
      sections: state.sections,
      pins: state.pins,
      sideTab: state.sideTab,
      savedPages: state.savedPages.slice(0, 300),
      openedAt: state.openedAt,
      thumbs: state.thumbs
    });
    try { localStorage.setItem(STORE_KEY, jsonStr); } catch (e) {}
    if (state.desktop) {
      if (Bridge.kind === 'tauri') Bridge.invokeTauri('save_state', { raw: jsonStr });
      else {
        Bridge.pwApi().then((api) => { if (api) { try { api.save_state(jsonStr); } catch (e) {} } });
      }
    }
  }

  function applySaved(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (['ivory', 'sand', 'night'].indexOf(saved.theme) !== -1) state.theme = saved.theme;
    if (typeof saved.fontSize === 'number' && saved.fontSize >= 16 && saved.fontSize <= 38) state.fontSize = saved.fontSize;
    if (saved.side === 'left' || saved.side === 'right') state.side = saved.side;
    if (typeof saved.sideAuto === 'boolean') state.sideAuto = saved.sideAuto;
    if (typeof saved.sideW === 'number' && saved.sideW >= 240 && saved.sideW <= 560) state.sideW = saved.sideW;
    if (saved.fontFamily === 'sans' || saved.fontFamily === 'serif') state.fontFamily = saved.fontFamily;
    if ([1.6, 1.8, 2.0].indexOf(saved.lineHeight) !== -1) state.lineHeight = saved.lineHeight;
    /* ترحيل القيم القديمة بالوحدات (ch) إلى النظام الجديد بنسبة الشاشة */
    const twMap = { 68: 60, 76: 70 };
    if (twMap[saved.textWidth]) state.textWidth = twMap[saved.textWidth];
    else if ([50, 60, 70, 80, 90, 100].indexOf(saved.textWidth) !== -1) state.textWidth = saved.textWidth;
    if (saved.positions && typeof saved.positions === 'object') state.positions = saved.positions;
    if (saved.modes && typeof saved.modes === 'object') {
      /* البقايا القديمة (doc-user-N) تُرمى عند الإقلاع — معرفات تُعاد استخدامها */
      const cleanModes = {};
      for (const k of Object.keys(saved.modes)) if (!/^doc-user-\d+$/.test(k)) cleanModes[k] = saved.modes[k];
      state.modes = cleanModes;
    }
    if (saved.lang === 'ar' || saved.lang === 'en') state.lang = saved.lang;
    if (typeof saved.saveDir === 'string') state.saveDir = saved.saveDir;
    if (AR_FONTS.some((f) => f.id === saved.fontAr)) state.fontAr = saved.fontAr;
    if (LAT_FONTS.some((f) => f.id === saved.fontLat)) state.fontLat = saved.fontLat;
    /* الأقسام والتثبيت */
    if (saved.sections && typeof saved.sections === 'object') {
      ['recent', 'folders', 'library', 'pages'].forEach((k) => {
        if (typeof saved.sections[k] === 'boolean') state.sections[k] = saved.sections[k];
      });
    }
    if (saved.pins && typeof saved.pins === 'object') {
      ['folders', 'library', 'pages'].forEach((k) => {
        if (typeof saved.pins[k] === 'boolean') state.pins[k] = saved.pins[k];
      });
    }
    /* تبويب القائمة النشط (التصميم الجديد) */
    if (saved.sideTab === 'files' || saved.sideTab === 'library' || saved.sideTab === 'saved') {
      state.sideTab = saved.sideTab;
    }
    /* الصفحات المحفوظة + نشاط القراءة */
    if (Array.isArray(saved.savedPages)) {
      state.savedPages = saved.savedPages
        .filter((p) => p && typeof p.book === 'string' && typeof p.page === 'number')
        .slice(0, 300)
        .map((p) => ({ book: p.book, page: p.page, ts: p.ts || 0, docId: p.docId || '' }));
    }
    if (saved.openedAt && typeof saved.openedAt === 'object') state.openedAt = saved.openedAt;
    if (saved.thumbs && typeof saved.thumbs === 'object') state.thumbs = saved.thumbs;
  }

  function loadPrefs() {
    let saved = null;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (e) { saved = null; }
    applySaved(saved);
  }

  const savePrefsDebounced = debounce(savePrefs, 300);

  /* =====================================================
     LANGUAGE / UI DIRECTION
     ===================================================== */
  function applyLanguage() {
    const lang = state.lang;
    document.documentElement.setAttribute('lang', lang === 'en' ? 'en' : 'ar');
    state.uiDir = (lang === 'en') ? 'ltr' : 'rtl';
    document.documentElement.setAttribute('dir', state.uiDir);
    applyI18nDOM();
    if (state.sideAuto) {
      state.side = (state.uiDir === 'rtl') ? 'right' : 'left';
      applySidebar(false);
    }
    updateSettingsUI();
    updateSaveDirUI();
  }

  function setLang(lang) {
    pullEditorInto(currentDoc());
    state.lang = (lang === 'en') ? 'en' : 'ar';
    state.sideAuto = true;
    applyLanguage();
    savePrefs();
    renderFileList();
    refreshLabels(); renderFolderTree();
    paper.querySelectorAll('.q-code-copy').forEach(b=>b.textContent=L('نسخ','Copy'));
    if(currentDoc())document.title=currentDoc().title+' — Quiet';
    if (!currentDoc()) renderDoc();
    /* لو دليل المارك داون مفتوح: أعِد بناءه بلغة الواجهة الجديدة */
    renderMdGuide();
    if (typeof PDF !== 'undefined' && PDF.active) PDF.refreshChrome();
  }

  /* =====================================================
     THEME
     ===================================================== */
  function applyTheme(theme, animate) {
    if (animate === false) bodyEl.style.transition = 'none';
    bodyEl.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-set]').forEach((btn) => {
      const active = btn.getAttribute('data-theme-set') === theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (animate === false) {
      requestAnimationFrame(() => { bodyEl.style.transition = ''; });
    }
  }
  function setTheme(theme) {
    state.theme = theme;
    applyTheme(theme, true);
    savePrefs();
  }

  /* =====================================================
     FONT SIZE
     ===================================================== */
  function applyFontSize(animate) {
    if (animate === false) paper.style.transition = 'none';
    document.documentElement.style.setProperty('--reading-size', state.fontSize + 'px');
    fontSizeValue.textContent = state.fontSize + 'px';
    if (typeof autoGrowEditor === 'function') autoGrowEditor();
    if (animate === false) {
      requestAnimationFrame(() => { paper.style.transition = ''; });
    }
  }

  function stepFontSize(delta) {
    const current = state.fontSize;
    let idx = FONT_STEPS.indexOf(current);
    if (idx === -1) {
      idx = 0;
      for (let k = 0; k < FONT_STEPS.length; k++) {
        if (FONT_STEPS[k] <= current) idx = k;
      }
    }
    let next = idx + delta;
    if (next < 0) next = 0;
    if (next >= FONT_STEPS.length) next = FONT_STEPS.length - 1;
    state.fontSize = FONT_STEPS[next];
    applyFontSize(true);
    savePrefs();
  }

  /* =====================================================
     TYPOGRAPHY
     ===================================================== */
  /* خطوط عربية + لاتينية مفصولة تلقائيًا عبر unicode-range في fonts.css */
  const AR_FONTS = [
    { id: 'readex', css: "'Readex Pro'", label: 'Readex Pro' },
    { id: 'plexar', css: "'IBM Plex Sans Arabic'", label: 'IBM Plex Sans Arabic' },
    { id: 'naskh', css: "'Noto Naskh Arabic'", label: 'Noto Naskh Arabic' },
    { id: 'sysar', css: "'Noto Sans Arabic','Segoe UI','Tahoma'", label: 'System' }
  ];
  const LAT_FONTS = [
    { id: 'inter', css: "'Inter'", label: 'Inter' },
    { id: 'lora', css: "'Lora'", label: 'Lora (serif)' },
    { id: 'syslat', css: "'Georgia','Times New Roman'", label: 'System serif' }
  ];
  function fontById(list, id) { return list.find((f) => f.id === id) || list[0]; }

  function applyFontFamily() {
    bodyEl.setAttribute('data-font', state.fontFamily);
    const ar = fontById(AR_FONTS, state.fontAr);
    const lat = fontById(LAT_FONTS, state.fontLat);
    const stack = ar.css + ', ' + lat.css + ', sans-serif';
    bodyEl.style.setProperty('--reading-font', stack);
    document.documentElement.style.setProperty('--reading-font', stack);
    if (typeof autoGrowEditor === 'function') autoGrowEditor();
    updateSettingsUI();
  }
  function applyLineHeight() {
    document.documentElement.style.setProperty('--line-height', String(state.lineHeight));
    updateSettingsUI();
  }
  function applyTextWidth() {
    bodyEl.setAttribute('data-width', String(state.textWidth));
    updateSettingsUI();
  }

  function currentDoc() {
    return state.docs.find((d) => d.id === state.activeId) || null;
  }
  function currentMode(doc) {
    const d = doc || currentDoc();
    if (!d) return '';
    if (d.renderMode) return d.renderMode;
    /* ملف نصي عادي كُتب بماركداون يُعرض منسقًا تلقائيًا — لا «لا شيء يطبق» بعد اليوم */
    return state.modes[d.id] || ((d.md || (typeof looksLikeMarkdown === 'function' && looksLikeMarkdown(d.body))) ? 'markdown' : 'plain');
  }

  function updateSettingsUI() {
    const doc = currentDoc();
    const isPdf = !!(typeof PDF !== 'undefined' && PDF.active);
    settingsPopover.querySelectorAll('[data-text-only]').forEach((row) => { row.hidden = isPdf; });
    settingsPopover.querySelectorAll('[data-group]').forEach((group) => {
      const name = group.getAttribute('data-group');
      group.querySelectorAll('.settings-opt').forEach((btn) => {
        let active = false;
        const v = btn.getAttribute('data-value');
        if (name === 'lang') active = v === state.lang;
        else if (name === 'font') active = v === state.fontFamily;
        else if (name === 'fontAr') active = v === state.fontAr;
        else if (name === 'fontLat') active = v === state.fontLat;
        else if (name === 'lineHeight') active = parseFloat(v) === state.lineHeight;
        else if (name === 'textWidth') active = parseInt(v, 10) === state.textWidth;
        else if (name === 'renderMode') active = !!doc && v === currentMode(doc);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  }

  function updateSaveDirUI() {
    if (!saveDirPath) return;
    if (state.saveDir) {
      saveDirPath.textContent = state.saveDir;
      saveDirPath.classList.remove('is-empty');
    } else {
      saveDirPath.textContent = Bridge.kind === 'browser' ? t('toast.dirBrowser') : t('set.pickDir');
      saveDirPath.classList.add('is-empty');
    }
  }
