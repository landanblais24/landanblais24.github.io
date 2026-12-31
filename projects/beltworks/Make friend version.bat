@echo off
rem Makes "Beltworks for friends.zip" again from the current game. Run this after changing the game.
setlocal
cd /d "%~dp0"
set "GODOT=%USERPROFILE%\Godot"
set "WORK=%TEMP%\beltworks_build\Beltworks"
if not exist "%WORK%" mkdir "%WORK%"
"%GODOT%\Godot_v4.8-stable_win64_console.exe" --headless --path "%~dp0game" --export-pack "Windows" "%WORK%\Beltworks.pck" || goto bad
copy /y "%GODOT%\Godot_v4.8-stable_win64.exe" "%WORK%\Beltworks.exe" >nul || goto bad
copy /y "%~dp0friend files\*" "%WORK%\" >nul || goto bad
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; Compress-Archive -Path $env:WORK -DestinationPath 'Beltworks for friends.zip' -Force" || goto bad
echo.
echo Done: "Beltworks for friends.zip"
if not "%1"=="nopause" pause
exit /b 0
:bad
echo.
echo Something went wrong. The zip was not updated.
if not "%1"=="nopause" pause
exit /b 1
