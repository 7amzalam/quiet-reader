#!/usr/bin/env bash
# تشغيل Quiet Reader على لينكس (غلاف pywebview)
set -e
cd "$(dirname "$0")"

if [ ! -d .venv ]; then
  python3 -m venv --system-site-packages .venv
fi
.venv/bin/pip install --quiet -r requirements.txt
exec .venv/bin/python app.py "$@"
