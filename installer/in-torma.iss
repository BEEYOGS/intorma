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
WelcomeLabel1=Selamat datang di pemasang in.torma
WelcomeLabel2=Pasang in.torma Desktop untuk mengakses studio desain & cetak dengan lebih mudah.%n%nAplikasi ini terhubung langsung ke website dan backend resmi in.torma.%n%nVersi {#AppVersion}
FinishedHeadingLabel=in.torma berhasil dipasang!
FinishedLabel=Klik Selesai untuk menutup pemasang. in.torma dapat dibuka dari Desktop atau menu Start.
SelectDirLabel3=Pemasang akan memasang in.torma ke folder berikut.
SelectDirBrowseLabel=Untuk memilih folder lain, klik Jelajahi.
DiskSpaceMBLabel=Membutuhkan minimal [mb] MB ruang disk kosong.
ConfirmUninstall=Anda yakin ingin menghapus in.torma beserta semua komponennya?
UninstallDisplayName=in.torma Desktop
ClickFinish=Klik Selesai untuk menutup pemasang.
BeveledLabel=in.torma - Studio Desain & Cetak

[Tasks]
Name: "desktopicon"; Description: "Buat pintasan di Desktop"; GroupDescription: "Tugas tambahan:"
Name: "startmenuicon"; Description: "Buat pintasan di menu Start"; GroupDescription: "Tugas tambahan:"; Flags: checkedonce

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
