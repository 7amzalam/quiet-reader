#!/usr/bin/env bash
# بناء مثبتات لينكس من مشروع Tauri (deb + AppImage + rpm)
# المتطلبات المسبقة: https://tauri.app/start/prerequisites/
set -e
cd "$(dirname "$0")"

echo "==> فحص المتطلبات"
if ! command -v cargo >/dev/null 2>&1; then
  echo "Rust غير مثبّت. ثبّته أولًا:"
  echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
  exit 1
fi

if ! pkg-config --exists webkit2gtk-4.1 2>/dev/null && ! pkg-config --exists webkit2gtk-4.0 2>/dev/null; then
  echo "مكتبات WebKitGTK للتطوير غير موجودة. على أوبنتو/ديبيان:"
  echo "  sudo apt update && sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \\"
  echo "       libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev libgtk-3-dev patchelf"
  exit 1
fi

echo "==> البناء (أول مرة يستغرق عدة دقائق)"
npx --yes @tauri-apps/cli@latest build "$@"

echo ""
echo "==> النواتج:"
ls -1 src-tauri/target/release/bundle/deb/*.deb 2>/dev/null || true
ls -1 src-tauri/target/release/bundle/appimage/*.AppImage 2>/dev/null || true
ls -1 src-tauri/target/release/bundle/rpm/*.rpm 2>/dev/null || true
