@echo off
set "GODOT=%USERPROFILE%\Godot\Godot_v4.8-stable_win64.exe"
if not exist "%GODOT%" (
  echo Could not find Godot at "%GODOT%".
  echo Edit this file and change the GODOT line to where Godot is.
  pause
  exit /b 1
)
if not exist "%~dp0godot\.godot\imported" (
  echo First start: getting the models ready, one moment...
  "%GODOT%" --headless --path "%~dp0godot" --import
)
start "" "%GODOT%" --path "%~dp0godot"
