# Generates crisp, properly scaled Android Adaptive, Android Legacy/Round, iOS AppIcon (1024x1024 opaque),
# and Web/PWA icons from public/brand/orbit-icon.png with zero clipping or launcher zoom (< 1s via LockBits).
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$helperCode = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class OrbitIconHelper {
    public static Bitmap ExtractTightKnot(string srcPath) {
        using (var src = new Bitmap(srcPath)) {
            int w = src.Width;
            int h = src.Height;
            using (var argb = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                using (var g = Graphics.FromImage(argb)) {
                    g.DrawImage(src, 0, 0, w, h);
                }
                var rect = new Rectangle(0, 0, w, h);
                var data = argb.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                int bytes = Math.Abs(data.Stride) * h;
                byte[] buf = new byte[bytes];
                Marshal.Copy(data.Scan0, buf, 0, bytes);

                int minX = w, minY = h, maxX = 0, maxY = 0;
                for (int y = 0; y < h; y++) {
                    int row = y * data.Stride;
                    for (int x = 0; x < w; x++) {
                        int idx = row + x * 4;
                        byte b = buf[idx];
                        byte gC = buf[idx + 1];
                        byte r = buf[idx + 2];
                        byte a = buf[idx + 3];
                        int minChan = Math.Min(r, Math.Min(gC, b));
                        int maxChan = Math.Max(r, Math.Max(gC, b));
                        int sat = maxChan - minChan;

                        if (a < 10 || (minChan > 246 && sat < 12)) {
                            buf[idx] = 0; buf[idx + 1] = 0; buf[idx + 2] = 0; buf[idx + 3] = 0;
                        } else if (minChan > 210 && sat < 55) {
                            double factor = Math.Max(0.0, Math.Min(1.0, (246.0 - minChan) / 36.0));
                            byte newA = (byte)Math.Round(a * factor);
                            buf[idx + 3] = newA;
                            if (newA > 20) {
                                if (x < minX) minX = x;
                                if (y < minY) minY = y;
                                if (x > maxX) maxX = x;
                                if (y > maxY) maxY = y;
                            }
                        } else {
                            if (x < minX) minX = x;
                            if (y < minY) minY = y;
                            if (x > maxX) maxX = x;
                            if (y > maxY) maxY = y;
                        }
                    }
                }
                Marshal.Copy(buf, 0, data.Scan0, bytes);
                argb.UnlockBits(data);

                int cropW = Math.Max(1, maxX - minX + 1);
                int cropH = Math.Max(1, maxY - minY + 1);
                int side = Math.Max(cropW, cropH);
                var knot = new Bitmap(side, side, PixelFormat.Format32bppArgb);
                using (var gK = Graphics.FromImage(knot)) {
                    gK.Clear(Color.Transparent);
                    gK.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    gK.SmoothingMode = SmoothingMode.HighQuality;
                    gK.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    int dx = (side - cropW) / 2;
                    int dy = (side - cropH) / 2;
                    gK.DrawImage(argb, new Rectangle(dx, dy, cropW, cropH), new Rectangle(minX, minY, cropW, cropH), GraphicsUnit.Pixel);
                }
                return knot;
            }
        }
    }
}
"@

Add-Type -TypeDefinition $helperCode -ReferencedAssemblies System.Drawing

$repoRoot = Split-Path -Parent $PSScriptRoot
$srcPath = Join-Path $repoRoot 'public\brand\orbit-icon.png'
if (-not (Test-Path $srcPath)) {
  throw "Source logo not found: $srcPath"
}

$bgColor = [System.Drawing.Color]::FromArgb(255, 247, 246, 243) # #F7F6F3 Orbit warm ivory paper
$knotBmp = [OrbitIconHelper]::ExtractTightKnot($srcPath)
Write-Host "Extracted tight Orbit knot: $($knotBmp.Width)x$($knotBmp.Height)"

function Render-Icon {
  param(
    [string]$OutPath,
    [int]$Size,
    [double]$Scale,
    [bool]$TransparentBg = $false,
    [bool]$Opaque24Bit = $false,
    [bool]$RoundMask = $false
  )
  $fmt = if ($Opaque24Bit) {
    [System.Drawing.Imaging.PixelFormat]::Format24bppRgb
  } else {
    [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
  }
  $bmp = [System.Drawing.Bitmap]::new($Size, $Size, $fmt)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  if ($RoundMask) {
    $g.Clear([System.Drawing.Color]::Transparent)
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddEllipse(0, 0, $Size, $Size)
    $g.SetClip($path)
    $g.Clear($bgColor)
    $path.Dispose()
  } elseif ($TransparentBg) {
    $g.Clear([System.Drawing.Color]::Transparent)
  } else {
    $g.Clear($bgColor)
  }

  $logoSize = [int][Math]::Round($Size * $Scale)
  $offset = [int][Math]::Round(($Size - $logoSize) / 2.0)
  $g.DrawImage($knotBmp, $offset, $offset, $logoSize, $logoSize)
  $g.Dispose()

  $dir = Split-Path -Parent $OutPath
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

function Render-SolidBg {
  param([string]$OutPath, [int]$Size)
  $bmp = [System.Drawing.Bitmap]::new($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear($bgColor)
  $g.Dispose()
  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

# Android mipmaps (all 6 densities)
# Adaptive foreground uses 50% scale inside the 108dp canvas (~54dp inside Android's 66dp safe zone = crisp breathing room on every launcher!)
$androidDensities = @(
  @{ dir = 'mipmap-ldpi';    adaptive = 81;  legacy = 36 },
  @{ dir = 'mipmap-mdpi';    adaptive = 108; legacy = 48 },
  @{ dir = 'mipmap-hdpi';    adaptive = 162; legacy = 72 },
  @{ dir = 'mipmap-xhdpi';   adaptive = 216; legacy = 96 },
  @{ dir = 'mipmap-xxhdpi';  adaptive = 324; legacy = 144 },
  @{ dir = 'mipmap-xxxhdpi'; adaptive = 432; legacy = 192 }
)

$resDir = Join-Path $repoRoot 'android\app\src\main\res'
foreach ($d in $androidDensities) {
  $mDir = Join-Path $resDir $d.dir
  Render-Icon -OutPath (Join-Path $mDir 'ic_launcher_foreground.png') -Size $d.adaptive -Scale 0.50 -TransparentBg $true
  Render-SolidBg -OutPath (Join-Path $mDir 'ic_launcher_background.png') -Size $d.adaptive
  Render-Icon -OutPath (Join-Path $mDir 'ic_launcher.png') -Size $d.legacy -Scale 0.66 -TransparentBg $false
  Render-Icon -OutPath (Join-Path $mDir 'ic_launcher_round.png') -Size $d.legacy -Scale 0.66 -RoundMask $true
}

# iOS AppIcon (1024x1024 opaque 24-bit PNG, Apple App Store compliant, zero alpha channel)
$iosIcon = Join-Path $repoRoot 'ios\App\App\Assets.xcassets\AppIcon.appiconset\AppIcon-512@2x.png'
Render-Icon -OutPath $iosIcon -Size 1024 -Scale 0.66 -Opaque24Bit $true

# Web / PWA icons
$pubIcons = Join-Path $repoRoot 'public\icons'
Render-Icon -OutPath (Join-Path $pubIcons 'icon-512.png') -Size 512 -Scale 0.66
Render-Icon -OutPath (Join-Path $pubIcons 'icon-192.png') -Size 192 -Scale 0.66
Render-Icon -OutPath (Join-Path $pubIcons 'apple-touch-icon.png') -Size 180 -Scale 0.66 -Opaque24Bit $true
Render-Icon -OutPath (Join-Path $pubIcons 'favicon-32.png') -Size 32 -Scale 0.78
Render-Icon -OutPath (Join-Path $pubIcons 'favicon-16.png') -Size 16 -Scale 0.82

$knotBmp.Dispose()
Write-Host "Successfully regenerated all Android (6 densities), iOS (1024x1024), and Web/PWA icons!"
