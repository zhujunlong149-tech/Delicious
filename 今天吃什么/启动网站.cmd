@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv || goto error
  ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto error
)
if not exist "backend\.env" (
  python backend\setup_mysql.py || goto error
)
".venv\Scripts\python.exe" start.py
if not errorlevel 1 exit /b 0
:error
pause
