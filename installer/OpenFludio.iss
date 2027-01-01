#ifdef Lite
  #define Product "OpenFludio Lite"
  #define ProgramFile "OpenFludioLite.exe"
  #define Id "OpenFludio.Lite"
  #define Payload "..\build\lite"
  #define Artifact "OpenFludio-Lite"
#else
  #define Product "OpenFludio"
  #define ProgramFile "OpenFludio.exe"
  #define Id "OpenFludio.Desktop"
  #define Payload "..\build\full"
  #define Artifact "OpenFludio"
#endif
[Setup]
AppId={#Id}
AppName={#Product}
AppVersion=5.0.0
AppPublisher=OpenFludio contributors
DefaultDirName={localappdata}\Programs\{#Product}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
WizardStyle=modern
SetupIconFile=..\src\forma.ico
UninstallDisplayIcon={app}\{#ProgramFile}
DisableProgramGroupPage=yes
DisableWelcomePage=no
OutputDir=..\dist
OutputBaseFilename={#Artifact}-5.0.0-Setup-x64
Compression=lzma2/fast
SolidCompression=yes
LicenseFile=..\LICENSE
CloseApplications=yes
RestartApplications=no
[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts"
[Files]
Source: "{#Payload}\{#ProgramFile}"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#Payload}\OpenFludio32.exe"; DestDir: "{app}"; Flags: ignoreversion
#ifndef Lite
Source: "..\Library\*"; DestDir: "{app}\Library"; Flags: ignoreversion recursesubdirs createallsubdirs
#endif
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\ASSETS.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\Third-party notices.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\runtime-notices\*"; DestDir: "{app}\runtime-notices"; Flags: ignoreversion recursesubdirs
[Icons]
Name: "{autoprograms}\{#Product}"; Filename: "{app}\{#ProgramFile}"; WorkingDir: "{app}"
Name: "{autodesktop}\{#Product}"; Filename: "{app}\{#ProgramFile}"; WorkingDir: "{app}"; Tasks: desktopicon
[Run]
Filename: "{app}\{#ProgramFile}"; Description: "Launch {#Product}"; Flags: postinstall nowait skipifsilent
