; Inno Setup script for the GMO Accounting one-click installer.
; Compiled by scripts/build-installer.ts via ISCC.exe. Required defines (passed
; with ISCC /D...):
;   SourceDir  - absolute path to the staged bundle (dist/gmo-accounting, with
;                node\node.exe and app.ico already added by build-installer.ts)
;   AppVer     - version string, e.g. 2026-06-04
;   OutputDir  - where to emit the Setup.exe (e.g. the repo dist/ folder)
;   IconFile   - absolute path to app.ico for the installer + shortcut icon
;
; Per-user install (no admin). Creates Desktop + Start-Menu shortcuts that run
; the bundled Node against launcher.js, and an uninstaller (Add/Remove Programs).

#ifndef SourceDir
  #error "SourceDir must be defined (ISCC /DSourceDir=...)"
#endif
#ifndef AppVer
  #define AppVer "0.0.0"
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif

[Setup]
AppId={{B6F3C2E1-9A4D-4C7B-8E2F-1A2B3C4D5E6F}
AppName=GMO Accounting
AppVersion={#AppVer}
AppPublisher=GMO Accounting
DefaultDirName={localappdata}\GMO Accounting
DefaultGroupName=GMO Accounting
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename=GMO-Accounting-Setup-{#AppVer}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
#ifdef IconFile
SetupIconFile={#IconFile}
UninstallDisplayIcon={app}\app.ico
#endif

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{group}\GMO Accounting"; Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher.js"""; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"
Name: "{userdesktop}\GMO Accounting"; Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher.js"""; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"
Name: "{group}\Uninstall GMO Accounting"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher.js"""; WorkingDir: "{app}"; Description: "Launch GMO Accounting now"; Flags: nowait postinstall skipifsilent
