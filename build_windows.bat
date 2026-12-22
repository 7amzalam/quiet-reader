@echo off
chcp 65001 >nul
rem بناء مثبتات ويندوز من مشروع Tauri (NSIS + MSI)
rem المتطلبات: Rust (rustup) + Microsoft C++ Build Tools + Node.js
cd /d "%~dp0"

where cargo >nul 2>nul
if errorlevel 1 (
  echo Rust غير مثبت. ثبته اولا:
  echo   https://rustup.rs  ثم:  winget install Rustlang.Rustup
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js غير مثبت. ثبته اولا: https://nodejs.org
  pause
  exit /b 1
)

echo ==^> البناء (اول مرة يستغرق عدة دقائق)
rem إصدار مثبت داخل السلسلة 2.x بدل latest تفاديًا لكسر مفاجئ
call npx --yes @tauri-apps/cli@2 build %*

echo.
echo ==^> النواتج:
dir /b src-tauri\target\release\bundle\nsis\*.exe 2>nul
dir /b src-tauri\target\release\bundle\msi\*.msi 2>nul
pause
