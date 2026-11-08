@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
title Installer 1-Klik Kasir Toko POS
color 0B
cls

echo ====================================================================
echo             INSTALLER 1-KLIK KASIR TOKO POS (WINDOWS)
echo ====================================================================
echo  Aplikasi POS Kelontong & Ritel - Client-Side, Offline & Bebas Terminal
echo ====================================================================
echo.

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

:: Baca file konfigurasi jika ada
set "MODE=pwa"
set "PWA_URL=https://pos-system-six-theta.vercel.app"
set "NAMA_APLIKASI=Kasir Toko"

if exist "%SCRIPT_DIR%\installer\config.txt" (
    for /f "usebackq tokens=1,2 delims==" %%A in ("%SCRIPT_DIR%\installer\config.txt") do (
        set "KEY=%%A"
        set "VAL=%%B"
        for /f "tokens=* delims= " %%X in ("!KEY!") do set "KEY=%%X"
        for /f "tokens=* delims= " %%Y in ("!VAL!") do set "VAL=%%Y"
        if /i "!KEY!"=="MODE" set "MODE=!VAL!"
        if /i "!KEY!"=="PWA_URL" set "PWA_URL=!VAL!"
        if /i "!KEY!"=="NAMA_APLIKASI" set "NAMA_APLIKASI=!VAL!"
    )
)

if /i "%MODE%"=="pwa" (
    set "DEFAULT_MODE=2"
) else (
    set "DEFAULT_MODE=1"
)

echo Pilih Mode Instalasi:
echo  [1] Mode Offline Lokal (Tanpa Internet, file disalin ke PC)
echo  [2] Mode PWA Online (Rekomendasi - Link Vercel, Auto-Update)
echo.
set /p "PILIHAN_MODE=Ketik pilihan [1 atau 2] (Default !DEFAULT_MODE!): "
if "!PILIHAN_MODE!"=="" set "PILIHAN_MODE=!DEFAULT_MODE!"

if "!PILIHAN_MODE!"=="2" (
    set "MODE=pwa"
) else (
    set "MODE=offline"
)

echo.
if /i "%MODE%"=="pwa" (
    echo [INFO] Mode PWA Online dipilih.
    echo URL saat ini: %PWA_URL%
    set /p "CUSTOM_URL=Masukkan URL PWA jika berbeda (Tekan Enter untuk gunakan di atas): "
    if not "!CUSTOM_URL!"=="" set "PWA_URL=!CUSTOM_URL!"
    echo URL yang akan dipasang: !PWA_URL!
) else (
    echo [INFO] Mode Offline Lokal dipilih. File program akan disalin ke komputer ini.
)

echo.
echo [1/4] Mendeteksi browser Chromium bawaan Windows...
set "BROWSER_PATH="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_PATH=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_PATH=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" (
    set "BROWSER_PATH=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
) else if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_PATH=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
) else if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_PATH=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
) else if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
    set "BROWSER_PATH=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
)

if "%BROWSER_PATH%"=="" (
    echo [ERROR] Tidak ditemukan Microsoft Edge maupun Google Chrome di PC ini.
    echo Silakan install Microsoft Edge atau Chrome terlebih dahulu.
    pause
    exit /b 1
)
echo [OK] Browser ditemukan: %BROWSER_PATH%

echo.
echo [2/4] Menyiapkan ruang penyimpanan terisolasi & cadangan...
set "APP_DIR=%LOCALAPPDATA%\KasirToko"
set "PROFILE_DIR=%APP_DIR%\Profile"
set "BACKUP_DIR=%APP_DIR%\Backup"
set "ICON_DEST=%APP_DIR%\app-icon.ico"

if not exist "%APP_DIR%" mkdir "%APP_DIR%"
if not exist "%PROFILE_DIR%" mkdir "%PROFILE_DIR%"
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

:: Salin icon
if exist "%SCRIPT_DIR%\installer\app-icon.ico" (
    copy /y "%SCRIPT_DIR%\installer\app-icon.ico" "%ICON_DEST%" >nul
) else if exist "%SCRIPT_DIR%\public\app-icon.ico" (
    copy /y "%SCRIPT_DIR%\public\app-icon.ico" "%ICON_DEST%" >nul
)

:: Salin uninstaller
if exist "%SCRIPT_DIR%\installer\uninstall.bat" (
    copy /y "%SCRIPT_DIR%\installer\uninstall.bat" "%APP_DIR%\Uninstall.bat" >nul
)

echo.
echo [3/4] Menyiapkan berkas aplikasi...

if /i "%MODE%"=="offline" (
    if not exist "%SCRIPT_DIR%\dist" (
        echo [PERINGATAN] Folder "dist" belum ditemukan.
        echo Jalankan perintah "npm run build" terlebih dahulu sebelum menjalankan installer offline.
        pause
        exit /b 1
    )
    echo Menyalin file web build ke folder sistem...
    if not exist "%APP_DIR%\dist" mkdir "%APP_DIR%\dist"
    xcopy "%SCRIPT_DIR%\dist" "%APP_DIR%\dist" /E /I /Y /Q >nul
    copy /y "%SCRIPT_DIR%\installer\serve-offline.ps1" "%APP_DIR%\serve-offline.ps1" >nul
    copy /y "%SCRIPT_DIR%\installer\launcher-offline.vbs" "%APP_DIR%\launcher.vbs" >nul
    echo [OK] Berkas offline lokal berhasil disiapkan.
) else (
    echo [OK] Menggunakan mode PWA terhubung ke: %PWA_URL%
)

echo.
echo [4/4] Membuat Shortcut Desktop & Start Menu...

set "DESKTOP_PATH=%USERPROFILE%\Desktop\%NAMA_APLIKASI%.lnk"
set "STARTMENU_PATH=%APPDATA%\Microsoft\Windows\Start Menu\Programs\%NAMA_APLIKASI%.lnk"

if /i "%MODE%"=="offline" (
    set "TARGET_EXE=wscript.exe"
    set "TARGET_ARGS=\"%APP_DIR%\launcher.vbs\""
) else (
    set "TARGET_EXE=%BROWSER_PATH%"
    set "TARGET_ARGS=--app=\"%PWA_URL%\" --user-data-dir=\"%PROFILE_DIR%\" --kiosk-printing --no-first-run --no-default-browser-check"
)

:: Buat shortcut Desktop via PowerShell
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ws = New-Object -ComObject WScript.Shell; " ^
    "$s = $ws.CreateShortcut('%DESKTOP_PATH%'); " ^
    "$s.TargetPath = '%TARGET_EXE%'; " ^
    "$s.Arguments = '%TARGET_ARGS%'; " ^
    "$s.IconLocation = '%ICON_DEST%'; " ^
    "$s.WorkingDirectory = '%APP_DIR%'; " ^
    "$s.Description = 'Aplikasi Kasir Toko POS'; " ^
    "$s.Save()"

:: Buat shortcut Start Menu via PowerShell
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ws = New-Object -ComObject WScript.Shell; " ^
    "$s = $ws.CreateShortcut('%STARTMENU_PATH%'); " ^
    "$s.TargetPath = '%TARGET_EXE%'; " ^
    "$s.Arguments = '%TARGET_ARGS%'; " ^
    "$s.IconLocation = '%ICON_DEST%'; " ^
    "$s.WorkingDirectory = '%APP_DIR%'; " ^
    "$s.Description = 'Aplikasi Kasir Toko POS'; " ^
    "$s.Save()"

echo [OK] Shortcut "%NAMA_APLIKASI%" berhasil dibuat di Desktop dan Start Menu!

color 0A
echo.
echo ====================================================================
echo             INSTALASI KASIR TOKO SELESAI DENGAN SUKSES!
echo ====================================================================
echo  - Ikon Desktop    : %NAMA_APLIKASI% (Tinggal klik 2x untuk membuka)
echo  - Jendela Khusus  : Mandiri (Tanpa Tab dan Tanpa Address Bar)
echo  - Keamanan Data   : Profil Terisolasi di %%LOCALAPPDATA%%\KasirToko
echo  - Anti-Terhapus   : Data aman dari "Clear Browsing Data" Chrome/Edge
echo  - Silent Printing : Otomatis aktif (Cetak struk tanpa pop-up dialog)
echo ====================================================================
echo.

set /p "BUKA_SEKARANG=Apakah ingin langsung membuka Kasir Toko sekarang? (Y/T): "
if /i "%BUKA_SEKARANG%"=="Y" (
    start "" "%DESKTOP_PATH%"
)

echo.
echo Terima kasih! Tekan sembarang tombol untuk menutup installer...
pause >nul
exit /b 0

