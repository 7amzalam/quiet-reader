#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Quiet — قارئ هادئ (سطح المكتب)
------------------------------------
غلاف pywebview يعمل على Linux و Windows فوق نفس الواجهة (ui/index.html).
يدعم الآن: النصوص + PDF + التعديل + الحفظ + مجلد حفظ افتراضي + تعليقات PDF.

التشغيل:      python app.py
المتطلبات:    pip install -r requirements.txt
  - على Linux يحتاج WebKit2GTK:  sudo apt install python3-gi gir1.2-webkit2-4.1
  - على Windows يستخدم WebView2 المدمج في Windows 10/11 تلقائيًا.
"""

import base64
import codecs
import errno
import itertools
import json
import os
import re
import shutil
import socket
import sys
import threading

APP_NAME = "Quiet Reader"
RECENTS_MAX = 30
TEXT_MD_EXT = {'.md', '.markdown', '.mdx', '.mkd', '.mdown'}
TEXT_OPEN_EXT = {
    '.txt', '.text', '.log', '.md', '.markdown', '.mdx', '.mkd', '.mdown',
    '.csv', '.tsv', '.json', '.xml', '.yaml', '.yml', '.ini', '.cfg', '.conf',
    '.rst', '.adoc', '.tex', '.py', '.js', '.ts', '.css', '.html', '.htm',
    '.srt', '.vtt', '.lrc',
}
OPENABLE_EXTS = TEXT_OPEN_EXT | TEXT_MD_EXT | {'.pdf'}

# ------------------------------------------------------------------
# فتح الملفات من نظام التشغيل (مدير الملفات / «فتح باستخدام»)
# - الإقلاع: مسارات سطر الأوامر (argv) تُجمع وتُسلَّم للواجهة عبر take_launch_files
# - أثناء التشغيل: النسخة الثانية (نقرة على ملف والبرنامج يعمل) تسلّم مساراتها
#   للنسخة الأولى عبر مقبس محلي ثم تخرج؛ الأولى تضعها في طابور يقرؤه
#   take_external_files من الواجهة بانتظام
# ------------------------------------------------------------------
_HANDOFF_PORT = int(os.environ.get('QUIET_OPEN_PORT') or 51745)
_external_queue = []
_external_lock = threading.Lock()


def is_openable_file(path):
    """مسار ملف موجود فعلًا وبامتداد يدعمه البرنامج (نص/ماركداون/PDF)."""
    try:
        p = os.path.abspath(str(path or ''))
    except OSError:
        return False
    if not os.path.isfile(p):
        return False
    return os.path.splitext(p)[1].lower() in OPENABLE_EXTS


def collect_launch_files(argv):
    """المسارات القابلة للفتح من سطر الأوامر — تجاهل الخيارات والمكرر."""
    out, seen = [], set()
    for a in argv:
        if not a or a.startswith('-'):
            continue
        try:
            p = os.path.abspath(a)
        except OSError:
            continue
        if is_openable_file(p) and p not in seen:
            seen.add(p)
            out.append(p)
    return out


def handoff_send(paths):
    """نسخة ثانية: أرسل مساراتها للنسخة العاملة موجدًا عبر المقبس المحلي."""
    try:
        payload = json.dumps(list(paths), ensure_ascii=False).encode('utf-8')
        with socket.create_connection(('127.0.0.1', _HANDOFF_PORT), timeout=1.2) as s:
            s.sendall(payload)
        return True
    except (OSError, ValueError):
        return False


def _try_bind_handoff():
    """النسخة الأولى: امتلك منفذ التسليم — الفشل يعني برنامجًا آخر على المنفذ."""
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        srv.bind(('127.0.0.1', _HANDOFF_PORT))
        srv.listen(4)
        return srv
    except OSError:
        try:
            srv.close()
        except OSError:
            pass
        return None


def _handoff_accept_loop(srv):
    """استقبال مسارات النسخ الثانية وتوريدها إلى طابور الفتح الخارجي."""
    while True:
        try:
            conn, _addr = srv.accept()
        except OSError:
            continue
        try:
            conn.settimeout(2.0)
            chunks = []
            total = 0
            while total <= 65536:
                b = conn.recv(4096)
                if not b:
                    break
                chunks.append(b)
                total += len(b)
            raw = b''.join(chunks).decode('utf-8', errors='replace').strip()
            paths = json.loads(raw) if raw else []
            if isinstance(paths, list):
                with _external_lock:
                    for p in paths:
                        if isinstance(p, str) and is_openable_file(p):
                            _external_queue.append(p)
        except (OSError, ValueError):
            pass
        finally:
            try:
                conn.close()
            except OSError:
                pass


# ------------------------------------------------------------------
# paths
# ------------------------------------------------------------------
def resource_path(name):
    """Find a bundled file (works under PyInstaller too)."""
    candidates = []
    meipass = getattr(sys, '_MEIPASS', None)
    if meipass:
        candidates.append(os.path.join(meipass, name))
    here = os.path.dirname(os.path.abspath(__file__))
    candidates.append(os.path.join(here, name))
    candidates.append(os.path.join(here, 'ui', name))
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def user_dir():
    """Persistent per-user config directory."""
    if os.name == 'nt':
        root = os.environ.get('APPDATA') or os.path.expanduser('~')
        d = os.path.join(root, 'QuietReader')
    else:
        root = os.environ.get('XDG_CONFIG_HOME') or os.path.join(os.path.expanduser('~'), '.config')
        d = os.path.join(root, 'quiet-reader')
    try:
        os.makedirs(d, exist_ok=True)
    except OSError:
        d = os.path.dirname(os.path.abspath(__file__))
    return d


def data_path(key):
    """مسار ملف بيانات مرتبط بمفتاح (تعليقات PDF مثلًا)."""
    safe = re.sub(r'[^A-Za-z0-9_\-.]', '_', str(key))[:120] or 'key'
    d = os.path.join(user_dir(), 'data')
    try:
        os.makedirs(d, exist_ok=True)
    except OSError:
        pass
    return os.path.join(d, safe + '.json')


# ------------------------------------------------------------------
# دمج المسارات + الكتابة الذرية
# ------------------------------------------------------------------
def join_path(base, name):
    """دمج المسارات الموحّد: الاسم المطلق يُعتمد كما هو، والنسبية تلحق بالقاعدة،
    مع تسوية الفواصل المزدوجة — التنفيذ الوحيد المستخدم في كل الملف."""
    name = str(name or '')
    if not base:
        return os.path.normpath(name)
    if os.path.isabs(name):
        return os.path.normpath(name)
    return os.path.normpath(os.path.join(str(base), name))


_write_error = {'msg': ''}
_tmp_seq = itertools.count()


def friendly_os_error(e):
    """سبب فشل الكتابة بلغة واضحة — يظهر في رسالة الحفظ بالواجهة."""
    code = getattr(e, 'errno', None)
    if code in (errno.EACCES, errno.EPERM):
        return 'صلاحية الكتابة مرفوضة (Permission denied)'
    if code == errno.ENOSPC:
        return 'لا توجد مساحة كافية على القرص (No space left on device)'
    if code == errno.EROFS:
        return 'نظام ملفات للقراءة فقط (Read-only filesystem)'
    if code == errno.ENOENT:
        return 'المسار غير موجود (No such file or directory)'
    if code == errno.ENOTDIR:
        return 'المسار الأب ليس مجلدًا (Not a directory)'
    if code == errno.EEXIST:
        return 'المسار مشغول بعنصر آخر (File exists)'
    if code == errno.EINVAL:
        return 'مسار غير صالح (Invalid argument)'
    return str(e) or type(e).__name__


def atomic_write_bytes(path, data):
    """الكتابة الذرية الموحّدة للنص والثنائي:
    ملف مؤقت بنفس المجلد ← كتابة كاملة + fsync ← استبدال ذري (os.replace
    ذري على POSIX وعلى Windows عبر MoveFileEx) ← fsync للمجلد على POSIX
    لتثبيت الاستبدال نفسه. أي فشل لا يترك ملفًا مقطوعًا ولا مؤقتًا عالقًا،
    ويُسجَّل سبب واضح في _write_error للواجهة."""
    _write_error['msg'] = ''
    tmp = None
    try:
        path = os.path.abspath(path)
        parent = os.path.dirname(path) or '.'
        if not os.path.isdir(parent):
            os.makedirs(parent, exist_ok=True)
        tmp = os.path.join(parent, '.{}.qr-{}-{}.tmp'.format(
            os.path.basename(path), os.getpid(), next(_tmp_seq)))
        with open(tmp, 'xb') as f:
            if os.name == 'posix' and os.path.exists(path):
                os.fchmod(f.fileno(), os.stat(path).st_mode & 0o777)
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
        tmp = None  # استُبدل بنجاح — لا شيء للتنظيف
        if os.name != 'nt':
            try:
                dfd = os.open(parent, os.O_RDONLY)
                try:
                    os.fsync(dfd)
                finally:
                    os.close(dfd)
            except OSError:
                pass
        return True
    except OSError as e:
        _write_error['msg'] = friendly_os_error(e)
        return False
    finally:
        if tmp:
            try:
                os.remove(tmp)
            except OSError:
                pass


# ------------------------------------------------------------------
# text decoding — all text, no exceptions
# ------------------------------------------------------------------
def looks_binary(b):
    n = min(len(b), 8000)
    if not n:
        return False
    ctrl = 0
    for x in b[:n]:
        if x == 0:
            return True
        if x < 7 or (13 < x < 27):
            ctrl += 1
    return (ctrl / n) > 0.06


def decode_bytes(b):
    """bytes -> (text, encoding) أو None إذا كان الملف ثنائيًا."""
    if not b:
        return ('', 'utf-8')
    if b.startswith(codecs.BOM_UTF8):
        return b.decode('utf-8-sig'), 'utf-8'
    if b.startswith(codecs.BOM_UTF16_LE) or b.startswith(codecs.BOM_UTF16_BE):
        return b.decode('utf-16'), 'utf-16'
    if looks_binary(b):
        return None
    try:
        return b.decode('utf-8'), 'utf-8'
    except UnicodeDecodeError:
        pass
    n = min(len(b), 4096)
    high = sum(1 for x in b[:n] if 0xC0 <= x <= 0xFF)
    enc = 'cp1256' if (high / n) > 0.12 else 'cp1252'
    return b.decode(enc, errors='replace'), enc


def read_record(path):
    try:
        path = os.path.abspath(path)
        with open(path, 'rb') as f:
            b = f.read()
        name = os.path.basename(path)
        ext = os.path.splitext(path)[1].lower()
        if ext == '.pdf':
            return {'ok': False, 'is_pdf': True, 'path': path, 'name': name, 'size': len(b)}
        dec = decode_bytes(b)
        if dec is None:
            return {'ok': False, 'path': path, 'name': name,
                    'error': 'ملف ثنائي غير قابل للقراءة كنص'}
        text, enc = dec
        md = ext in TEXT_MD_EXT
        return {'ok': True, 'path': path, 'name': name, 'text': text,
                'md': md, 'size': len(b), 'encoding': enc, 'is_pdf': False}
    except OSError as e:
        return {'ok': False, 'path': str(path), 'error': 'تعذّر قراءة الملف: ' + str(e)}


def write_text_file(path, text):
    """كتابة نص UTF-8 ذرية (ملف مؤقت + fsync + استبدال) عبر atomic_write_bytes."""
    try:
        data = str(text or '').encode('utf-8')
    except (ValueError, TypeError) as e:
        _write_error['msg'] = friendly_os_error(e)
        return False
    return atomic_write_bytes(path, data)


def write_bytes_file(path, b64):
    try:
        data = base64.b64decode(str(b64))
    except (ValueError, TypeError) as e:
        _write_error['msg'] = friendly_os_error(e)
        return False
    return atomic_write_bytes(path, data)


# ------------------------------------------------------------------
# JSON helpers
# ------------------------------------------------------------------
def _load_json(path):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _save_json(path, data):
    try:
        raw = json.dumps(data, ensure_ascii=False).encode('utf-8')
    except (ValueError, TypeError):
        return False
    return atomic_write_bytes(path, raw)


def _dialog_filters():
    """أنواع الملفات المدعومة في مربع حوار الفتح."""
    exts = sorted(TEXT_OPEN_EXT | TEXT_MD_EXT | {'.pdf'})
    pattern = ';'.join('*' + e for e in exts)
    return (
        'Text & PDF files (' + pattern + ')',
        'All files (*.*)',
    )


# ------------------------------------------------------------------
# JS API bridge
# ------------------------------------------------------------------
class Api:
    def __init__(self):
        self.state_path = os.path.join(user_dir(), 'state.json')
        self.recents_path = os.path.join(user_dir(), 'recents.json')
        self.launch_files = []  # يملؤها main() من سطر الأوامر

    # --- native open dialog (نصوص + PDF) ---
    def open_dialog(self):
        import webview
        win = webview.windows[0]
        try:
            result = win.create_file_dialog(
                webview.FileDialog.OPEN, allow_multiple=True,
                file_types=_dialog_filters())
        except Exception:
            return []
        if not result:
            return []
        return [read_record(p) for p in result]

    # --- re-read files from disk (recents restore) ---
    def read_paths(self, paths):
        return [read_record(p) for p in (paths or [])]

    # --- native save dialog ---
    def save_dialog(self, suggested_name='', ext='.md'):
        import webview
        win = webview.windows[0]
        name = str(suggested_name or ('untitled' + (ext or '.md')))
        ext_l = (ext or '').lower()
        if ext_l == '.pdf':
            types = ('PDF (*.pdf)',)
        elif ext_l == '.txt':
            types = ('Text (*.txt)',)
        else:
            types = ('Markdown (*.md;*.markdown)', 'Text (*.txt)')
        try:
            result = win.create_file_dialog(
                webview.FileDialog.SAVE, save_filename=name, file_types=types)
        except Exception:
            return None
        if not result:
            return None
        if isinstance(result, (list, tuple)):
            return result[0] if result else None
        return str(result)

    # --- native folder picker (مجلد الحفظ الافتراضي) ---
    def pick_folder(self):
        import webview
        win = webview.windows[0]
        try:
            result = win.create_file_dialog(webview.FileDialog.FOLDER)
        except Exception:
            return None
        if not result:
            return None
        if isinstance(result, (list, tuple)):
            return result[0] if result else None
        return str(result)

    # --- writing files ---
    def write_checked(self, path, content, expected):
        try:
            if expected is None:
                with open(path, 'xb'):
                    return True
            with open(path, 'rb') as f:
                raw = f.read()
            decoded = decode_bytes(raw)
            if os.path.islink(path) or not decoded or decoded[0] != expected:
                _write_error['msg'] = 'QR_CONFLICT'
                return False
            if raw[:2] in (bytes([255,254]), bytes([254,255])):
                data = raw[:2] + content.encode('utf-16-le' if raw[0] == 255 else 'utf-16-be')
            else:
                data = content.encode('utf-8-sig' if raw.startswith(bytes([239,187,191])) else decoded[1])
            return atomic_write_bytes(path, data)
        except UnicodeError:
            _write_error['msg'] = 'QR_ENCODING'
            return False
        except OSError as exc:
            _write_error['msg'] = friendly_os_error(exc)
            return False

    def write_file(self, path, content):
        return write_text_file(path, content)

    def write_bytes(self, path, base64_data):
        return write_bytes_file(path, base64_data)

    def read_file_base64(self, path):
        """قراءة ملف ثنائي (PDF) كـ base64 للعرض في الواجهة."""
        try:
            with open(os.path.abspath(path), 'rb') as f:
                return base64.b64encode(f.read()).decode('ascii')
        except OSError:
            return None

    # --- recents ---
    def get_recents(self):
        return _load_json(self.recents_path).get('items', [])

    def note_open(self, path):
        try:
            path = os.path.abspath(path)
        except OSError:
            return False
        items = _load_json(self.recents_path).get('items', [])
        items = [i for i in items if i.get('path') != path]
        items.insert(0, {'path': path, 'name': os.path.basename(path)})
        _save_json(self.recents_path, {'items': items[:RECENTS_MAX]})
        return True

    # --- UI preferences / reading positions (persistent shell storage) ---
    def save_state(self, raw):
        _save_json(self.state_path, {'raw': str(raw or '')})
        return True

    def get_state(self):
        return _load_json(self.state_path).get('raw', '')

    # --- key/value data (PDF annotations and other per-file data) ---
    def get_data(self, key):
        return _load_json(data_path(key)).get('value')

    def set_data(self, key, value):
        return _save_json(data_path(key), {'value': value})

    # --- ملفات النظام: إقلاع + فتح خارجي أثناء التشغيل + آخر خطأ كتابة ---
    def take_launch_files(self):
        """مسارات سطر الأوامر عند الإقلاع — تُسحب مرة واحدة ثم تُفرَّغ."""
        out = list(self.launch_files)
        self.launch_files = []
        return out

    def take_external_files(self):
        """مسارات سُلِّمت من نسخة ثانية أثناء التشغيل — تُسحب مرة واحدة."""
        with _external_lock:
            out = list(_external_queue)
            del _external_queue[:]
        return out

    def get_last_error(self):
        """سبب آخر فشل كتابة (رسالة واضحة) — تستدعيه الواجهة عند فشل الحفظ."""
        return _write_error['msg'] or ''

    # --- إدارة المجلدات (شجرة المجلدات في القائمة الجانبية) ---
    def list_dir(self, path):
        out = []
        try:
            names = sorted(os.listdir(path), key=str.lower)
            for name in names:
                p = join_path(path, name)  # الدمج الموحّد بلا فواصل مزدوجة
                if os.path.isdir(p):
                    out.append({'name': name, 'isDir': True, 'size': None})
                else:
                    try:
                        size = os.path.getsize(p)
                    except OSError:
                        size = 0
                    out.append({'name': name, 'isDir': False, 'size': size})
        except OSError:
            pass
        return out

    def create_dir(self, path):
        try:
            os.makedirs(path, exist_ok=True)
            return True
        except OSError:
            return False

    def rename_path(self, old_path, new_path):
        try:
            if os.path.exists(new_path):
                return False
            os.rename(old_path, new_path)
            return True
        except OSError:
            return False

    def delete_path(self, path):
        try:
            if os.path.isdir(path):
                os.rmdir(path)
            else:
                os.remove(path)
            return True
        except OSError:
            return False

    def delete_tree(self, path):
        """حذف متكرر: مجلد بكل محتوياته أو ملف مفرد."""
        try:
            p = str(path)
            if os.path.isdir(p):
                shutil.rmtree(p)
            elif os.path.isfile(p):
                os.remove(p)
            else:
                return False
            return True
        except OSError:
            return False

    # --- window title follows the document ---
    def set_title(self, title):
        try:
            import webview
            webview.windows[0].set_title(str(title or APP_NAME) + ' — Quiet')
        except Exception:
            pass
        return True


# ------------------------------------------------------------------
# main
# ------------------------------------------------------------------
def main():
    try:
        sys.stdout.reconfigure(errors='replace')
        sys.stderr.reconfigure(errors='replace')
    except Exception:
        pass

    try:
        import webview
    except ImportError:
        print("pywebview غير مثبّت. شغّل:\n"
              "  pip install -r requirements.txt\n"
              "على Linux ثبّت أيضًا:\n"
              "  sudo apt install python3-gi gir1.2-webkit2-4.1\n"
              "أو شغّل خادمًا محليًا للواجهة: ./run_browser.sh")
        return 1

    index = resource_path('index.html')
    if not index:
        print('لم يتم العثور على ui/index.html')
        return 1

    # ملفات النظام: إما تسليمها للنسخة العاملة موجدًا ثم خروج، أو نحن الأول فنستقبل
    launch = collect_launch_files(sys.argv[1:])
    if launch and handoff_send(launch):
        print('فُتحت الملفات في النسخة العاملة موجدًا: ' + ', '.join(launch))
        return 0

    api = Api()
    api.launch_files = launch

    srv = _try_bind_handoff()
    if srv:
        threading.Thread(target=_handoff_accept_loop, args=(srv,), daemon=True).start()

    webview.create_window(
        'Quiet — قارئ هادئ',
        index,
        js_api=api,
        width=1100,
        height=760,
        min_size=(420, 320),
        background_color='#F5F3EE',
    )
    webview.start(
        private_mode=False,
        storage_path=user_dir(),
        debug=('--debug' in sys.argv),
    )
    return 0


if __name__ == '__main__':
    sys.exit(main())
