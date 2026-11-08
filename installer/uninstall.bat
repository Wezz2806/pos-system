@echo off
chcp 65001 >nul
title Uninstaller Kasir Toko
cls

echo ====================================================================
echo                   UNINSTALLER KASIR TOKO
echo ====================================================================
echo.
echo Menghapus shortcut dari Desktop dan Start Menu...

set "DESKTOP_LNK=%USERPROFILE%\Desktop\Kasir Toko.lnk"
set "START_LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Kasir Toko.lnk"
set "APP_DIR=%LOCALAPPDATA%\KasirToko"

if exist "%DESKTOP_LNK%" del /f /q "%DESKTOP_LNK%" >nul 2>&1
if exist "%START_LNK%" del /f /q "%START_LNK%" >nul 2>&1

echo [OK] Shortcut Desktop & Start Menu telah dihapus.
echo.
echo --------------------------------------------------------------------
echo PERINGATAN DATA TRANSAKSI:
echo Database dan profil toko saat ini berada di:
echo %APP_DIR%
echo --------------------------------------------------------------------
set /p "HAPUS_DATA=Apakah Anda ingin MENGHAPUS database transaksi juga? (Y/T): "

if /i "%HAPUS_DATA%"=="Y" (
    taskkill /f /im msedge.exe >nul 2>&1
    rd /s /q "%APP_DIR%" >nul 2>&1
    echo [OK] Seluruh data aplikasi dan database telah dibersihkan.
) else (
    echo [AMAN] Database transaksi tetap disimpan di folder lokal untuk cadangan.
)

echo.
echo ====================================================================
echo Uninstalasi selesai. Terima kasih!
echo ====================================================================
pause

