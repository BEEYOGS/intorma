$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$runtimeSource = $env:WEBVIEW2_BOOTSTRAPPER
if (!$runtimeSource -or !(Test-Path $runtimeSource)) {
  throw "Atur WEBVIEW2_BOOTSTRAPPER ke path MicrosoftEdgeWebView2Setup.exe resmi."
}

$signature = Get-AuthenticodeSignature -FilePath $runtimeSource
if ($signature.Status -ne "Valid" -or $signature.SignerCertificate.Subject -notmatch "Microsoft") {
  throw "Bootstrapper WebView2 harus memiliki tanda tangan Authenticode Microsoft yang valid."
}

$runtimeDir = Join-Path $root "installer\assets\runtime"
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
Copy-Item -LiteralPath $runtimeSource -Destination (Join-Path $runtimeDir "MicrosoftEdgeWebView2Setup.exe") -Force

Push-Location $root
try {
  npm run desktop:assets
  if ($LASTEXITCODE -ne 0) { throw "Pembuatan aset desktop gagal." }
  npm run desktop:build
  if ($LASTEXITCODE -ne 0) { throw "Build Tauri production gagal." }
  $application = Join-Path $root "src-tauri\target\release\app.exe"
  if (!(Test-Path $application)) { throw "Executable Tauri production tidak ditemukan: $application" }

  $compiler = $env:INNO_SETUP_COMPILER
  if (!$compiler) { $compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
  if (!(Test-Path $compiler)) { throw "ISCC.exe tidak ditemukan. Pasang Inno Setup 6." }
  New-Item -ItemType Directory -Force -Path (Join-Path $root "dist") | Out-Null
  & $compiler "installer\in-torma.iss"
  if ($LASTEXITCODE -ne 0) { throw "Kompilasi Inno Setup gagal." }
} finally {
  Pop-Location
}
