#!/usr/bin/env bash
# تشغيل الواجهة في المتصفح عبر خادم محلي (كل الميزات بما فيها PDF تعمل)
set -e
cd "$(dirname "$0")/ui"
PORT="${1:-8770}"
echo "Quiet Reader يعمل على: http://localhost:$PORT"
( sleep 1; xdg-open "http://localhost:$PORT" 2>/dev/null || open "http://localhost:$PORT" 2>/dev/null || true ) &
python3 -m http.server --bind 127.0.0.1 "$PORT"
