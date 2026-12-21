# Renders the brand images from tools/brand/brand.html with headless Chrome,
# then regenerates the README badges.
#
#   .\tools\brand\render.ps1
#
# Output (committed):
#   docs/assets/brand/banner.png   2560 x 640  (1280 x 320 at 2x), README header
#   docs/assets/brand/social.png   1280 x 640, upload in Settings > General > Social preview
#   docs/assets/brand/badges/*.svg
#   docs/assets/brand/icon.png           256 x 256, app and site icon
#   docs/phone/icon-192.png, icon-512.png  the phone loader's install icons
#   docs/phone/icon-maskable-512.png       Android's adaptive icon (the ground to the edges)
#   docs/phone/apple-touch-icon.png        180 x 180, for iPhones, also to the edges
#
#   .\tools\brand\render.ps1 -PhoneIcons   only the four phone icons

param([switch] $PhoneIcons)

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$src = Join-Path $PSScriptRoot 'brand.html'
$out = Join-Path $repo 'docs\assets\brand'
New-Item -ItemType Directory -Force $out | Out-Null

$chrome = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome or Edge not found.' }

$url = 'file:///' + ($src -replace '\\', '/')
$profileDir = Join-Path $env:TEMP 'edgemobile-brand-chrome'

function Render($query, $file, $width, $height, $scale) {
    $target = Join-Path $out $file
    if (Test-Path $target) { Remove-Item $target }
    # Chrome logs harmless errors to stderr. Windows PowerShell 5.1 would treat them as fatal under 'Stop'.
    $ErrorActionPreference = 'Continue'
    # The virtual time budget gives the web fonts time to load before the screenshot.
    & $chrome --headless=new --disable-gpu --hide-scrollbars --no-first-run "--user-data-dir=$profileDir" `
        "--window-size=$width,$height" "--force-device-scale-factor=$scale" `
        --virtual-time-budget=8000 "--screenshot=$target" "$url`?$query" 2>$null | Out-Null
    if (-not (Test-Path $target)) { throw "Render failed: $file" }
    Write-Output "Rendered $target"
}

$iconUrl = 'file:///' + ((Join-Path $PSScriptRoot 'icon.html') -replace '\\', '/')

if (-not $PhoneIcons) {
    Render 'banner' 'banner.png' 1280 320 2
    Render 'social' 'social.png' 1280 640 1

    # Square icon, 256 x 256 with transparent cut corners.
    $icon = Join-Path $repo 'docs\assets\brand\icon.png'
    New-Item -ItemType Directory -Force (Split-Path $icon) | Out-Null
    if (Test-Path $icon) { Remove-Item $icon }
    $ErrorActionPreference = 'Continue'
    & $chrome --headless=new --disable-gpu --hide-scrollbars --no-first-run "--user-data-dir=$profileDir" `
        --window-size=256,256 --default-background-color=00000000 --virtual-time-budget=8000 `
        "--screenshot=$icon" $iconUrl 2>$null | Out-Null
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path $icon)) { throw 'Render failed: icon.png' }
    Write-Output "Rendered $icon"
}

# The phone loader's install icons, from the same source: the cut-corner icon at 192 and 512 px, and
# the version to the edges for Android's adaptive icon (512) and iPhones (180).
foreach ($icon in @(
        @{ File = 'icon-192.png'; Size = 192; Query = '' },
        @{ File = 'icon-512.png'; Size = 512; Query = '' },
        @{ File = 'icon-maskable-512.png'; Size = 512; Query = '?maskable' },
        @{ File = 'apple-touch-icon.png'; Size = 180; Query = '?maskable' })) {
    $target = Join-Path $repo "docs\phone\$($icon.File)"
    if (Test-Path $target) { Remove-Item $target }
    $ErrorActionPreference = 'Continue'
    & $chrome --headless=new --disable-gpu --hide-scrollbars --no-first-run "--user-data-dir=$profileDir" `
        --window-size=256,256 "--force-device-scale-factor=$($icon.Size / 256)" --default-background-color=00000000 `
        --virtual-time-budget=8000 "--screenshot=$target" "$iconUrl$($icon.Query)" 2>$null | Out-Null
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path $target)) { throw "Render failed: $($icon.File)" }
    Write-Output "Rendered $target"
}

if (-not $PhoneIcons) { python -I (Join-Path $PSScriptRoot 'badges.py') (Join-Path $out 'badges') }
