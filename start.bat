@echo off
rem Start Big Stage Darts on Windows: double-click this file, or run it in a
rem terminal. The first time, it sets up everything it needs. The work itself is
rem in scripts\start_windows.py; this file only finds Python.
rem   --production   serve an optimised build of the screen
rem   --no-browser   don't open the page
setlocal
title Big Stage Darts
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "VENV=.venv\Scripts\python.exe"

rem A .venv stops working when its Python is removed or replaced, so try it.
if not exist "%VENV%" goto find
"%VENV%" -c "import pip" >nul 2>nul && goto run

:find
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=py -3"
if defined PY goto make
python -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul && set "PY=python"
if defined PY goto make
echo.
echo Python 3.11 or newer is needed. Get it from https://www.python.org/downloads/
echo then close this window and start again.
goto failed

:make
echo Setting up Python for the first time...
%PY% -m venv --clear .venv || goto failed

:run
"%VENV%" scripts\start_windows.py %*
if errorlevel 1 goto failed
exit /b 0

:failed
echo.
pause
exit /b 1
