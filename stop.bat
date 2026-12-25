@echo off
rem Stop Big Stage Darts on Windows, for when its window is gone or stuck.
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Nothing running.
    exit /b 0
)
".venv\Scripts\python.exe" scripts\start_windows.py --stop
