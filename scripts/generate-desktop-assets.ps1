$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "public\icons\icon-512.png"
$installerAssets = Join-Path $root "installer\assets"

if (!(Test-Path $source)) {
  throw "Ikon resmi tidak ditemukan: $source"
}

New-Item -ItemType Directory -Force -Path $installerAssets | Out-Null
Add-Type -AssemblyName System.Drawing
$sourceImage = [System.Drawing.Image]::FromFile($source)
$iconBitmap = [System.Drawing.Bitmap]::new(256, 256, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$iconGraphics = [System.Drawing.Graphics]::FromImage($iconBitmap)
$iconGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$iconGraphics.DrawImage($sourceImage, 0, 0, 256, 256)
$iconStream = [System.IO.MemoryStream]::new()
$iconBitmap.Save($iconStream, [System.Drawing.Imaging.ImageFormat]::Png)
$iconBytes = $iconStream.ToArray()
$iconStream.Dispose()
$iconGraphics.Dispose()
$iconBitmap.Dispose()
$sourceImage.Dispose()
[System.IO.File]::Copy($source, (Join-Path $installerAssets "app.png"), $true)

$icoPath = Join-Path $installerAssets "app-icon.ico"
$stream = [System.IO.File]::Create($icoPath)
$writer = [System.IO.BinaryWriter]::new($stream)
$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]1)
$writer.Write([Byte]0)
$writer.Write([Byte]0)
$writer.Write([Byte]0)
$writer.Write([Byte]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]32)
$writer.Write([UInt32]$iconBytes.Length)
$writer.Write([UInt32]22)
$writer.Write($iconBytes)
$writer.Dispose()
$stream.Dispose()
$fontTitle = [System.Drawing.Font]::new("Segoe UI", 18, [System.Drawing.FontStyle]::Bold)
$fontText = [System.Drawing.Font]::new("Segoe UI", 9, [System.Drawing.FontStyle]::Regular)
$white = [System.Drawing.Brushes]::White
$muted = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(190, 198, 200, 202))
$image = [System.Drawing.Image]::FromFile($source)

function New-BrandBitmap([string]$Path, [int]$Width, [int]$Height, [string]$Heading, [string]$Caption) {
  $bitmap = [System.Drawing.Bitmap]::new($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.Clear([System.Drawing.Color]::FromArgb(7, 8, 9))
  $logoSize = [Math]::Min([Math]::Min($Width - 36, 140), [Math]::Max(48, [int]($Height * 0.32)))
  $logoX = [int](($Width - $logoSize) / 2)
  $logoY = [int]($Height * 0.18)
  $graphics.DrawImage($image, $logoX, $logoY, $logoSize, $logoSize)
  $headingFont = if ($Width -lt 200) { $fontText } else { $fontTitle }
  $captionFont = $fontText
  $headingFormat = [System.Drawing.StringFormat]::new()
  $headingFormat.Alignment = [System.Drawing.StringAlignment]::Center
  $headingRect = [System.Drawing.RectangleF]::new(8, $logoY + $logoSize + 14, $Width - 16, 44)
  $graphics.DrawString($Heading, $headingFont, $white, $headingRect, $headingFormat)
  if ($Caption) {
    $captionRect = [System.Drawing.RectangleF]::new(12, $headingRect.Bottom + 8, $Width - 24, 54)
    $graphics.DrawString($Caption, $captionFont, $muted, $captionRect, $headingFormat)
  }
  $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Bmp)
  $headingFormat.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}

New-BrandBitmap (Join-Path $installerAssets "installer-sidebar.bmp") 164 314 "in.torma" "CREATIVE WITHOUT IDEA."
New-BrandBitmap (Join-Path $installerAssets "installer-header.bmp") 55 55 "in.torma" ""
New-BrandBitmap (Join-Path $installerAssets "welcome.bmp") 480 240 "in.torma" "Studio desain & cetak independen"
New-BrandBitmap (Join-Path $installerAssets "finish.bmp") 480 240 "in.torma" "CREATIVE WITHOUT IDEA."

$image.Dispose()
$fontTitle.Dispose()
$fontText.Dispose()
$muted.Dispose()
Write-Host "Ikon aplikasi dan aset installer resmi berhasil dibuat."
