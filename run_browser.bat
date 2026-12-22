@echo off
chcp 65001 >nul
rem تشغيل الواجهة في المتصفح عبر خادم محلي (كل الميزات بما فيها PDF تعمل)
cd /d "%~dp0\ui"
if "%1"=="" (set PORT=8770) else (set PORT=%1)
echo Quiet Reader يعمل على: http://localhost:%PORT%
set PYTHON=python
where python >nul 2>nul
if errorlevel 1 ( set PYTHON=py )
start "" "http://localhost:%PORT%"
%PYTHON% -m http.server --bind 127.0.0.1 %PORT%
