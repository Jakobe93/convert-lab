# Fills app/helpers with every tool the installed app runs besides Electron itself:
#   cwhelper/  self-contained .NET build of cwhelper (CodeWalker.Core)
#   ffmpeg/    ffmpeg + ffprobe, BtbN's GPL build of the newest release line (x264, x265, libvpx, SVT-AV1, opus, lame...)
#   magick/    ImageMagick portable Q16-HDRI x64
#   pandoc/    pandoc
#   7zip/      7z.exe + 7z.dll, copied from the 7-Zip install on the machine (GitHub's Windows runners have it)
#   texconv/   Microsoft's texconv (DirectXTex), for BC7 and DXT textures in a .ytd
#   yt-dlp/    yt-dlp.exe for the Download tab (the app keeps its own updated copy after that)
# Each tool keeps its licence file beside it. Run from the repo root on Windows, with the .NET 8 SDK,
# the GitHub CLI (gh, signed in or GH_TOKEN set) and 7-Zip installed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$helpers = Join-Path $root 'app\helpers'
$tmp = Join-Path ([IO.Path]::GetTempPath()) 'convertlab-bundle'
$sevenZip = 'C:\Program Files\7-Zip\7z.exe'

Remove-Item -Recurse -Force $helpers, $tmp -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $helpers, $tmp | Out-Null

function Unpack($archive, $to) {
  & $sevenZip x $archive "-o$to" -y | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "7-Zip could not unpack $archive" }
}

# The folder an archive unpacked into, when it holds a single top folder.
function Inner($dir) {
  $items = @(Get-ChildItem $dir)
  if ($items.Count -eq 1 -and $items[0].PSIsContainer) { return $items[0].FullName }
  return $dir
}

# ---- cwhelper -------------------------------------------------------------------------------
dotnet publish (Join-Path $root 'cwhelper') -c Release -r win-x64 --self-contained true -o (Join-Path $helpers 'cwhelper')
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed' }

# ---- ffmpeg ---------------------------------------------------------------------------------
# "latest" holds one build per release line (ffmpeg-n7.1-latest-win64-gpl-7.1.zip and so on): take the newest line.
$assets = (gh release view latest -R BtbN/FFmpeg-Builds --json assets | ConvertFrom-Json).assets.name
$ffmpegZip = $assets | Where-Object { $_ -match '^ffmpeg-n(\d+)\.(\d+)-latest-win64-gpl-\d+\.\d+\.zip$' } |
  Sort-Object { [version]($_ -replace '^ffmpeg-n(\d+\.\d+).*$', '$1') } | Select-Object -Last 1
if (-not $ffmpegZip) { throw 'No ffmpeg release build found in BtbN/FFmpeg-Builds latest' }
Write-Host "ffmpeg: $ffmpegZip"
gh release download latest -R BtbN/FFmpeg-Builds -p $ffmpegZip -D $tmp
Unpack (Join-Path $tmp $ffmpegZip) (Join-Path $tmp 'ffmpeg')
$ff = Inner (Join-Path $tmp 'ffmpeg')
New-Item -ItemType Directory -Path (Join-Path $helpers 'ffmpeg') | Out-Null
Copy-Item (Join-Path $ff 'bin\ffmpeg.exe'), (Join-Path $ff 'bin\ffprobe.exe'), (Join-Path $ff 'LICENSE.txt') (Join-Path $helpers 'ffmpeg')

# ---- ImageMagick ----------------------------------------------------------------------------
$im = (gh release view -R ImageMagick/ImageMagick --json assets | ConvertFrom-Json).assets.name |
  Where-Object { $_ -match '-portable-Q16-HDRI-x64\.(7z|zip)$' } | Select-Object -First 1
if (-not $im) { throw 'No portable ImageMagick build in the latest ImageMagick release' }
Write-Host "ImageMagick: $im"
gh release download -R ImageMagick/ImageMagick -p $im -D $tmp
Unpack (Join-Path $tmp $im) (Join-Path $tmp 'magick')
Copy-Item -Recurse (Inner (Join-Path $tmp 'magick')) (Join-Path $helpers 'magick')
if (-not (Test-Path (Join-Path $helpers 'magick\magick.exe'))) { throw 'magick.exe is not in the portable build' }

# ---- pandoc ---------------------------------------------------------------------------------
$pd = (gh release view -R jgm/pandoc --json assets | ConvertFrom-Json).assets.name |
  Where-Object { $_ -match '^pandoc-[\d.]+-windows-x86_64\.zip$' } | Select-Object -First 1
if (-not $pd) { throw 'No Windows pandoc build in the latest pandoc release' }
Write-Host "pandoc: $pd"
gh release download -R jgm/pandoc -p $pd -D $tmp
Unpack (Join-Path $tmp $pd) (Join-Path $tmp 'pandoc')
Copy-Item -Recurse (Inner (Join-Path $tmp 'pandoc')) (Join-Path $helpers 'pandoc')

# ---- 7-Zip ----------------------------------------------------------------------------------
New-Item -ItemType Directory -Path (Join-Path $helpers '7zip') | Out-Null
Copy-Item 'C:\Program Files\7-Zip\7z.exe', 'C:\Program Files\7-Zip\7z.dll', 'C:\Program Files\7-Zip\License.txt' (Join-Path $helpers '7zip')

# ---- texconv --------------------------------------------------------------------------------
$tc = Join-Path $helpers 'texconv'
New-Item -ItemType Directory -Path $tc | Out-Null
gh release download -R microsoft/DirectXTex -p 'texconv.exe' -D $tc
if (-not (Test-Path (Join-Path $tc 'texconv.exe'))) { throw 'No texconv.exe in the latest DirectXTex release' }
gh api -H 'Accept: application/vnd.github.raw' repos/microsoft/DirectXTex/contents/LICENSE | Set-Content -Encoding utf8 (Join-Path $tc 'LICENSE.txt')
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the DirectXTex licence' }

# ---- yt-dlp ---------------------------------------------------------------------------------
$yd = Join-Path $helpers 'yt-dlp'
New-Item -ItemType Directory -Path $yd | Out-Null
gh release download -R yt-dlp/yt-dlp -p 'yt-dlp.exe' -D $yd
if (-not (Test-Path (Join-Path $yd 'yt-dlp.exe'))) { throw 'No yt-dlp.exe in the latest yt-dlp release' }
gh api -H 'Accept: application/vnd.github.raw' repos/yt-dlp/yt-dlp/contents/LICENSE | Set-Content -Encoding utf8 (Join-Path $yd 'LICENSE.txt')
if ($LASTEXITCODE -ne 0) { throw 'Could not fetch the yt-dlp licence' }

Remove-Item -Recurse -Force $tmp
Get-ChildItem $helpers | ForEach-Object { Write-Host ("{0,-10} {1,8:N1} MB" -f $_.Name, ((Get-ChildItem $_.FullName -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)) }
