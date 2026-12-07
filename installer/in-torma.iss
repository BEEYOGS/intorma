#define AppName "in.torma"
#define AppVersion "1.0.3"
#define AppPublisher "in.torma"
#define AppExeName "in.torma.exe"

[Setup]
AppId=com.intorma.app
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://in-torma.vercel.app
AppSupportURL=https://in-torma.vercel.app
AppUpdatesURL=https://github.com/BEEYOGS/intorma/releases
DefaultDirName={autopf}\in.torma
DefaultGroupName=in.torma
DisableProgramGroupPage=yes
LicenseFile=LICENSE.txt
InfoBeforeFile=LICENSE.txt
OutputDir=..\dist
OutputBaseFilename=in.torma-Setup
SetupIconFile=assets\app-icon.ico
UninstallDisplayIcon={app}\{#AppExeName}
WizardStyle=modern
WizardImageFile=assets\installer-sidebar.bmp
WizardSmallImageFile=assets\installer-header.bmp
PrivilegesRequired=admin
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
MinVersion=10.0
CloseApplications=yes
RestartApplications=no
Compression=lzma2
SolidCompression=yes
VersionInfoVersion=1.0.3.0
VersionInfoCompany={#AppPublisher}
VersionInfoDescription=in.torma Desktop Setup
VersionInfoProductName=in.torma
VersionInfoProductVersion={#AppVersion}
Uninstallable=yes

[Languages]
Name: "indonesian"; MessagesFile: "compiler:Languages\Indonesian.isl"

[Messages]
WelcomeLabel1=Welcome to in.torma Setup
WelcomeLabel2=Install in.torma Desktop untuk mengakses studio desain & cetak dengan lebih mudah.%n%nAplikasi ini terhubung langsung ke website dan backend resmi in.torma.%n%nVersion {#AppVersion}
FinishedHeadingLabel=in.torma has been successfully installed!
FinishedLabel=Klik Finish untuk menutup Setup. in.torma dapat dibuka dari Desktop atau Start Menu.
SelectDirLabel3=Setup akan memasang in.torma ke folder berikut.

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional tasks:"
Name: "startmenuicon"; Description: "Create a Start Menu shortcut"; GroupDescription: "Additional tasks:"; Flags: checkedonce

[Files]
Source: "..\src-tauri\target\release\app.exe"; DestDir: "{app}"; DestName: "{#AppExeName}"; Flags: ignoreversion
Source: "assets\runtime\MicrosoftEdgeWebView2Setup.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall

[Icons]
Name: "{autodesktop}\in.torma"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon
Name: "{group}\in.torma"; Filename: "{app}\{#AppExeName}"; Tasks: startmenuicon
Name: "{group}\Uninstall in.torma"; Filename: "{uninstallexe}"; Tasks: startmenuicon

[Run]
Filename: "{tmp}\MicrosoftEdgeWebView2Setup.exe"; Parameters: "/silent /install"; StatusMsg: "Memastikan Microsoft Edge WebView2 Runtime tersedia..."; Flags: runhidden waituntilterminated
Filename: "{app}\{#AppExeName}"; Description: "Launch in.torma"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: files; Name: "{app}\*.old"
