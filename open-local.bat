@echo off
chcp 65001 >nul
cd /d "%~dp0"

if not exist "docs\index.html" (
  echo [OpenAnato] docs\index.html 파일이 없습니다. 먼저 "npm run build:pages"를 실행해 주세요.
  pause
  exit /b 1
)

where node >nul 2>nul
if %errorlevel%==0 (
  echo [OpenAnato] 빌드 없이 정적 HTML 서버를 시작합니다...
  node scripts\serve-static.mjs
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo [OpenAnato] Python 정적 HTML 서버를 시작합니다: http://127.0.0.1:4173
  start "" "http://127.0.0.1:4173/"
  python -m http.server 4173 --bind 127.0.0.1 --directory docs
  goto :eof
)

echo [OpenAnato] Node.js 또는 Python이 필요합니다.
pause
