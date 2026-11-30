@echo off
chcp 65001 >nul
rem تشغيل Quiet Reader على ويندوز (غلاف pywebview)
cd /d "%~dp0"

set PYTHON=python
where python >nul 2>nul
if errorlevel 1 (
  set PYTHON=py
  where py >nul 2>nul
  if errorlevel 1 (
    echo لم يتم العثور على Python. ثبّته من python.org مع تفعيل "Add python.exe to PATH".
    pause
    exit /b 1
  )
)

if not exist .venv (
  %PYTHON% -m venv .venv
)
.venv\Scripts\pip install --quiet -r requirements.txt
.venv\Scripts\python app.py %*
