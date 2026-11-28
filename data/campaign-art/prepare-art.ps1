# Builds the Campaign's shipped art from the Kingdom Reborn concept images.
# Source images live outside the repo (see docs/licensing/campaign-art-license.md).
# Usage (Windows PowerShell 5.1):
#   powershell -ExecutionPolicy Bypass -File data/campaign-art/prepare-art.ps1 [-Source <dir>]
param(
  [string]$Source = 'C:\Projects\kingdom_reborn_design\images'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$repo = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$out = Join-Path $repo 'apps\app\assets\campaign'
New-Item -ItemType Directory -Force $out | Out-Null

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]92)

# Crops a rectangle (in source pixels) from $file and writes it $width pixels wide.
# Never upscales: a $width of 0, or one wider than the crop, keeps the native pixels.
function Save-Crop([string]$file, [int]$x, [int]$y, [int]$w, [int]$h, [int]$width, [string]$name) {
  $src = [System.Drawing.Image]::FromFile((Join-Path $Source $file))
  try {
    if ($w -le 0) { $w = $src.Width - $x }
    if ($h -le 0) { $h = $src.Height - $y }
    if ($width -le 0 -or $width -gt $w) { $width = $w }
    $height = [int][Math]::Round($h * $width / $w)
    $bmp = New-Object System.Drawing.Bitmap $width, $height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($src, (New-Object System.Drawing.Rectangle 0, 0, $width, $height), (New-Object System.Drawing.Rectangle $x, $y, $w, $h), [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $bmp.Save((Join-Path $out $name), $jpeg, $params)
    $bmp.Dispose()
  } finally {
    $src.Dispose()
  }
  Write-Output ("{0,-24} {1}x{2}  {3:N0} KB" -f $name, $width, $height, ((Get-Item (Join-Path $out $name)).Length / 1KB))
}

# Full scenes, at native resolution (the sources are 1672 px wide at most).
Save-Crop 'kingdom-overview.png' 0 0 0 0 0 'kingdom.jpg'
Save-Crop 'boss-battle.png' 0 0 0 0 0 'arena.jpg'
Save-Crop 'four-realms.png' 0 0 0 0 0 'realms-map.jpg'

# Realm blocks, all 1.7:1 at native resolution. Emberforge and Titanhold use their
# own images (trimmed only slightly); Skyreach and Everbloom are cut from the
# right-hand quadrants of four-realms.png, so they are only 562 px wide.
Save-Crop 'Emberforge.jpg' 25 0 949 558 0 'realm-emberforge.jpg'
Save-Crop 'four-realms.png' 560 30 562 330 0 'realm-skyreach.jpg'
Save-Crop 'Titan.jpg' 0 10 1102 648 0 'realm-titanhold.jpg'
Save-Crop 'four-realms.png' 560 620 562 330 0 'realm-everbloom.jpg'
