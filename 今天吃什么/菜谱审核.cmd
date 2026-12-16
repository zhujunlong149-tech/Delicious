@echo off
cd /d "%~dp0"
".venv\Scripts\python.exe" backend\review.py
if errorlevel 1 pause
