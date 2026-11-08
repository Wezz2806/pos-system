' Launcher Kasir Toko (Mode Offline Tanpa Terminal)
Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

appDir = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%\KasirToko")
psScript = appDir & "\serve-offline.ps1"
distDir = appDir & "\dist"

' Jalankan server static lokal di background tanpa menampilkan jendela terminal (0 = hidden)
cmdServer = "powershell -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & psScript & """ -Root """ & distDir & """ -Port 4567"
WshShell.Run cmdServer, 0, False

' Beri jeda 200ms agar server siap menerima koneksi
WScript.Sleep 200

' Cari browser Microsoft Edge atau Google Chrome
edgePath = ""
programFilesX86 = WshShell.ExpandEnvironmentStrings("%ProgramFiles(x86)%")
programFiles = WshShell.ExpandEnvironmentStrings("%ProgramFiles%")
localAppData = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%")

If fso.FileExists(programFilesX86 & "\Microsoft\Edge\Application\msedge.exe") Then
    edgePath = programFilesX86 & "\Microsoft\Edge\Application\msedge.exe"
ElseIf fso.FileExists(programFiles & "\Microsoft\Edge\Application\msedge.exe") Then
    edgePath = programFiles & "\Microsoft\Edge\Application\msedge.exe"
ElseIf fso.FileExists(localAppData & "\Microsoft\Edge\Application\msedge.exe") Then
    edgePath = localAppData & "\Microsoft\Edge\Application\msedge.exe"
ElseIf fso.FileExists(programFiles & "\Google\Chrome\Application\chrome.exe") Then
    edgePath = programFiles & "\Google\Chrome\Application\chrome.exe"
ElseIf fso.FileExists(programFilesX86 & "\Google\Chrome\Application\chrome.exe") Then
    edgePath = programFilesX86 & "\Google\Chrome\Application\chrome.exe"
ElseIf fso.FileExists(localAppData & "\Google\Chrome\Application\chrome.exe") Then
    edgePath = localAppData & "\Google\Chrome\Application\chrome.exe"
End If

If edgePath <> "" Then
    profileDir = appDir & "\Profile"
    cmdApp = """" & edgePath & """ --app=http://localhost:4567 --user-data-dir=""" & profileDir & """ --kiosk-printing --no-first-run --no-default-browser-check"
    WshShell.Run cmdApp, 1, False
Else
    ' Fallback jika tidak ditemukan browser Chromium
    WshShell.Run "http://localhost:4567", 1, False
End If

