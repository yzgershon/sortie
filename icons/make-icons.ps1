# Package the same course emblem used in the Home header. Run with Windows PowerShell.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$here = $PSScriptRoot

function New-SortieIcon {
    param([int]$Size, [string]$File, [double]$Scale = 0.86)
    $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#0A1628'))
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
        $pad = [int][Math]::Round($Size * (1 - $Scale) / 2)
        $side = $Size - 2 * $pad
        $g.DrawImage($emblem, [int]$pad, [int]$pad, [int]$side, [int]$side)
        $bmp.Save((Join-Path $here $File), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $g.Dispose()
        $bmp.Dispose()
    }
}

$emblem = [System.Drawing.Image]::FromFile((Join-Path $here '../assets/badge.png'))
try {
    New-SortieIcon 180 'apple-touch-icon.png'
    New-SortieIcon 192 'icon-192.png'
    New-SortieIcon 512 'icon-512.png'
    # Keep the entire circular red rim inside the maskable safe circle.
    New-SortieIcon 512 'icon-maskable-512.png' 0.76
} finally { $emblem.Dispose() }

# The separate monochrome status-bar glyph must have a transparent background.
function New-NotificationBadge {
    $Size = 96
    $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    # Android masks the notification badge. Leave the background transparent.
    $teal = $tealDim = [System.Drawing.Color]::White

    $k = $Size / 512.0 * (0.9 / 0.64)
    $cx = $Size / 2.0
    $cy = $Size / 2.0

    # horizon
    $penH = New-Object System.Drawing.Pen($tealDim, [single](14 * $k))
    $penH.Width = 7
    $penH.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penH.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $hy = $cy + 66 * $k
    $g.DrawLine($penH, [single]($cx - 150 * $k), [single]$hy, [single]($cx + 150 * $k), [single]$hy)

    # climb chevron
    $penC = New-Object System.Drawing.Pen($teal, [single](30 * $k))
    $penC.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penC.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penC.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $pts = @(
        (New-Object System.Drawing.PointF([single]($cx - 96 * $k), [single]($cy + 12 * $k))),
        (New-Object System.Drawing.PointF([single]$cx,             [single]($cy - 70 * $k))),
        (New-Object System.Drawing.PointF([single]($cx + 96 * $k), [single]($cy + 12 * $k)))
    )
    $g.DrawLines($penC, $pts)

    $penH.Dispose()
    $penC.Dispose()
    $g.Dispose()
    $bmp.Save((Join-Path $here 'notification-badge.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}
New-NotificationBadge
