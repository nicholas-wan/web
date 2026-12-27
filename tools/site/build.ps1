param(
    [string]$Output = "dist",
    [switch]$Clean
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
. (Join-Path $PSScriptRoot 'common.ps1')
$out = [IO.Path]::GetFullPath((Join-Path $root $Output)).TrimEnd('\', '/')
# -Clean empties this directory, so accept only a dist* folder directly inside
# the repository. An allow-list: the old block-list let '.\' (the root plus a
# trailing separator) and every unlisted top-level folder or file through.
if ((Split-Path -Parent $out) -ne $root -or (Split-Path -Leaf $out) -notmatch '^dist[\w.-]*$' -or
        (Test-Path -LiteralPath $out -PathType Leaf)) {
    throw "Refusing to build into '$Output': the output must be a dist* folder directly inside the repository."
}
Add-Type -AssemblyName System.Drawing
$navigationPartialPath = Join-Path $root "partials\site-navigation.html"
if (-not (Test-Path -LiteralPath $navigationPartialPath)) { throw "Missing shared navigation partial: $navigationPartialPath" }
$navigationTemplate = Read-SourceText $navigationPartialPath
$footerTemplate = (Read-SourceText (Join-Path $root 'partials\site-footer.html')).TrimEnd()
$travelJournalPartialPath = Join-Path $root "partials\travel-journal.html"
if (-not (Test-Path -LiteralPath $travelJournalPartialPath)) { throw "Missing shared travel journal partial: $travelJournalPartialPath" }
$travelJournalTemplate = Read-SourceText $travelJournalPartialPath
$imageDimensionCachePath = Join-Path $root '.cache\site-image-dimensions.json'
$imageDimensionCache = @{}
$imageDimensionCacheDirty = $false
$sourceImageIndex = @{}
foreach ($imageSourceRoot in @((Join-Path $root 'images'), (Join-Path $root 'images-webp'))) {
    if (Test-Path -LiteralPath $imageSourceRoot) {
        foreach ($imageFile in Get-ChildItem -LiteralPath $imageSourceRoot -Recurse -File) {
            $sourceImageIndex[$imageFile.FullName.ToLowerInvariant()] = $imageFile
        }
    }
}
if (Test-Path -LiteralPath $imageDimensionCachePath) {
    try {
        # Assign before iterating: Windows PowerShell 5.1 emits a parsed JSON
        # array as one pipeline object, so @(... | ConvertFrom-Json) would wrap
        # the whole list as a single entry and every lookup would miss.
        $cachedEntries = Get-Content -LiteralPath $imageDimensionCachePath -Raw -Encoding UTF8 | ConvertFrom-Json
        foreach ($entry in $cachedEntries) {
            if ($entry.Path -is [string]) { $imageDimensionCache[$entry.Path] = $entry }
        }
    } catch {
        Write-Warning "Ignoring invalid image dimension cache: $imageDimensionCachePath"
    }
}

function Write-Utf8([string]$Path, [string]$Content) {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8)
}

function Get-WebpDimensions([string]$Path) {
    # System.Drawing cannot decode WebP, so it returns nothing for these files.
    # That silently cost every .webp image its intrinsic width/height (layout
    # shift) and its srcset (full-size images to phones). The dimensions live in
    # the RIFF header, so read them directly. Verified against Pillow on all 114
    # webp files in the repo. Covers VP8X (extended), VP8 (lossy), VP8L
    # (lossless); anything else returns $null and falls back to the old path.
    try {
        $bytes = New-Object byte[] 40
        $stream = [System.IO.File]::OpenRead($Path)
        try { $read = $stream.Read($bytes, 0, 40) } finally { $stream.Dispose() }
        if ($read -lt 30) { return $null }
        $ascii = [System.Text.Encoding]::ASCII
        if ($ascii.GetString($bytes, 0, 4) -ne 'RIFF' -or $ascii.GetString($bytes, 8, 4) -ne 'WEBP') { return $null }
        # Every shift casts to [int] first: PowerShell's -shl returns the type of
        # its LEFT operand, so [byte]4 -shl 8 wraps to 0 and silently drops the
        # high byte, yielding 176x64 for a 1200x1600 image.
        $format = $ascii.GetString($bytes, 12, 4)
        if ($format -eq 'VP8X') {
            $w = ([int]$bytes[24] -bor ([int]$bytes[25] -shl 8) -bor ([int]$bytes[26] -shl 16)) + 1
            $h = ([int]$bytes[27] -bor ([int]$bytes[28] -shl 8) -bor ([int]$bytes[29] -shl 16)) + 1
            return @{ Width = $w; Height = $h }
        }
        if ($format -eq 'VP8 ') {
            if ($bytes[23] -ne 0x9D -or $bytes[24] -ne 0x01 -or $bytes[25] -ne 0x2A) { return $null }
            $w = (([int]$bytes[26] -bor ([int]$bytes[27] -shl 8)) -band 0x3FFF)
            $h = (([int]$bytes[28] -bor ([int]$bytes[29] -shl 8)) -band 0x3FFF)
            return @{ Width = $w; Height = $h }
        }
        if ($format -eq 'VP8L') {
            if ($bytes[20] -ne 0x2F) { return $null }
            $n = [int]$bytes[21] -bor ([int]$bytes[22] -shl 8) -bor ([int]$bytes[23] -shl 16) -bor ([int]$bytes[24] -shl 24)
            return @{ Width = ($n -band 0x3FFF) + 1; Height = (($n -shr 14) -band 0x3FFF) + 1 }
        }
        return $null
    } catch { return $null }
}

function Get-SourceImageInfo([string]$Path, [hashtable]$Index) {
    if (-not $Path) { return $null }
    return $Index[[IO.Path]::GetFullPath($Path).ToLowerInvariant()]
}

# The -480/-800 tiers of a JPEG original are WebP when make-responsive-variants.py
# --webp-tiers found them a tenth smaller at the JPEG tiers' SSIM (5 Nov 2026,
# owner-approved; the original stays JPEG). It switches a photo's tiers together,
# so one suffix covers both, and photo-search.js can swap -480. for -800.
function Get-TileVariantSuffix([string]$Path, [hashtable]$Index) {
    if ($Path -match '\.webp$') { return '.webp' }
    $stem = [IO.Path]::Combine([IO.Path]::GetDirectoryName($Path), [IO.Path]::GetFileNameWithoutExtension($Path))
    if ((Get-SourceImageInfo ($stem + '-480.webp') $Index) -or (Get-SourceImageInfo ($stem + '-800.webp') $Index)) { return '.webp' }
    return '.jpg'
}

# The catalog and markup use the same source snapshot. Validate each disk
# cache entry only once per build, even for photos shared by several pages.
$script:resolvedDimensions = @{}
function Get-CachedImageDimensions([string]$Path, [hashtable]$SourceIndex) {
    if ($script:resolvedDimensions.ContainsKey($Path)) { return $script:resolvedDimensions[$Path] }
    $info = Get-SourceImageInfo $Path $SourceIndex
    if (-not $info) { return $null }
    $key = $info.FullName.ToLowerInvariant()
    $cached = $script:imageDimensionCache[$key]
    # A hand-edited or corrupted entry must fall through to a fresh read, not
    # throw on the [int] cast or emit width="0".
    if ($cached -and $cached.Length -eq $info.Length -and $cached.LastWriteTicks -eq $info.LastWriteTimeUtc.Ticks -and
            "$($cached.Width)" -match '^[1-9]\d*$' -and "$($cached.Height)" -match '^[1-9]\d*$') {
        $dimensions = @{ Width = [int]$cached.Width; Height = [int]$cached.Height }
        $script:resolvedDimensions[$Path] = $dimensions
        return $dimensions
    }

    try {
        if ($Path -match '\.webp$') {
            $dimensions = Get-WebpDimensions $Path
        } else {
            # Read the header only; FromFile decodes every pixel, which made a
            # cold (CI) build spend most of its image time here.
            $stream = [IO.File]::OpenRead($Path)
            try {
                $loadedImage = [System.Drawing.Image]::FromStream($stream, $false, $false)
                try { $dimensions = @{ Width = $loadedImage.Width; Height = $loadedImage.Height } }
                finally { $loadedImage.Dispose() }
            }
            finally { $stream.Dispose() }
        }
        if ($dimensions) {
            $script:resolvedDimensions[$Path] = $dimensions
            $script:imageDimensionCache[$key] = [pscustomobject]@{
                Path = $key
                Length = $info.Length
                LastWriteTicks = $info.LastWriteTimeUtc.Ticks
                Width = $dimensions.Width
                Height = $dimensions.Height
            }
            $script:imageDimensionCacheDirty = $true
        }
        return $dimensions
    } catch {
        return $null
    }
}

$journalTileSizes = '(max-width: 736px) 160px, (max-width: 1179px) 20vw, (max-width: 1365px) 224px, (max-width: 1680px) 240px, 325px'
$wideJournalTileSizes = '(max-width: 736px) 160px, 20vw'
# A day's lead photo (img data-lead, tools/images/pick-lead-photos.py) spans two columns and two
# rows from 981px: 40vw plus the gap to 1179px, then 464, 504 and 666px; tablets keep the tile's
# 20vw and phones its 160px (27 Nov 2026). The photo covers that 4:3 box, so one wider than 4:3
# is drawn wider than the box: the desktop slots grow by its aspect over 4:3 (a 16:9 lead 1.33x),
# or a 1x screen took the -480 file for a 462px box and stretched it.
function Get-LeadJournalTileSizes($Dimensions) {
    $f = 1.0
    if ($Dimensions -and $Dimensions.Height -gt 0) { $f = [math]::Max(1.0, ($Dimensions.Width / $Dimensions.Height) / (4.0 / 3.0)) }
    $px = { param($v) [string][int][math]::Ceiling($v * $f) }
    $vw = [string]([math]::Round(40 * $f, 1))
    $gap = & $px 16
    return '(max-width: 736px) 160px, (max-width: 980px) 20vw, (max-width: 1179px) calc(' + $vw + 'vw + ' + $gap + 'px), (max-width: 1365px) ' + (& $px 464) + 'px, (max-width: 1680px) ' + (& $px 504) + 'px, ' + (& $px 666) + 'px'
}
# Gives images in two-up (mason2) journal galleries their wider slot before
# Add-ImagePerformanceAttributes, which keeps any sizes already present.
function Set-WideJournalTileSizes([string]$Markup) {
    $parts = [regex]::Split($Markup, '(?=<div class="[^"]*\bmasonry\b)|(?=<section\b)')
    return -join @(foreach ($part in $parts) {
        if ($part -match '^<div class="[^"]*\bmason2\b') {
            [regex]::Replace($part, '<img\b(?![^>]*\bsizes=)[^>]*?(?=\s*/?>)',{ param($m) $m.Value + ' sizes="' + $script:wideJournalTileSizes + '"' })
        } else { $part }
    })
}
function Add-ImagePerformanceAttributes([string]$Markup, [string]$ImageRoot, [hashtable]$SourceIndex, [bool]$JournalGallery = $false) {
    $state = @{ Counter = 0 }
    # String joins, not Join-Path/Split-Path, for each of ~2,900 images (26 Nov 2026).
    $imageBase = $ImageRoot.TrimEnd('\') + '\'
    $webpBase = [IO.Path]::GetDirectoryName($ImageRoot.TrimEnd('\')) + '\images-webp\'
    return [regex]::Replace($Markup, '<img\b[^>]*>', {
        param($match)
        $tag = $match.Value
        $isJournalBanner = $tag -match 'class="[^"]*\bjournal-banner\b'
        $srcMatch = [regex]::Match($tag, 'src="([^"]+)"')
        if (-not $srcMatch.Success -or $srcMatch.Groups[1].Value -match '^(https?:|data:)') { return $tag }
        $relative = $srcMatch.Groups[1].Value.Replace('/', '\')
        $bare = ($relative -replace '^images\\', '').TrimStart('\')
        $path = $imageBase + $bare
        if (-not $SourceIndex[[IO.Path]::GetFullPath($path).ToLowerInvariant()]) {
            if ($relative -match '\.webp$') {
                $path = $webpBase + $bare
            } elseif ($relative -match '\.(jpg|jpeg)$') {
                # The markup still names the .jpg, but the original was removed once a
                # webp replacement existed (see $webpMap). Without this fallback the
                # build finds no file, so those images ship with no intrinsic
                # width/height and no srcset -- the house gallery lost both that way.
                $path = $webpBase + [IO.Path]::ChangeExtension($bare, '.webp')
            }
        }
        $dimensions = Get-CachedImageDimensions $path $SourceIndex
        # Collect missing attributes and rewrite each image tag once.
        $attributes = [System.Collections.Generic.List[string]]::new()
        if ($dimensions) {
            # Emit intrinsic width/height on every image, including masonry
            # bricks. With CSS `.content-image { width: 100% }` and height auto,
            # the attributes only supply an aspect ratio, so the browser reserves
            # each image's space before it loads. Without this the banner jumps
            # ~500px on load, masonry columns rebalance as lazy images arrive,
            # and anchor jumps drift on long journals.
            if ($tag -notmatch '\bwidth=') { $attributes.Add('width="{0}"' -f $dimensions.Width) }
            if ($tag -notmatch '\bheight=') { $attributes.Add('height="{0}"' -f $dimensions.Height) }
            if ($relative -match '\.(jpg|jpeg|webp)$' -and $tag -notmatch '\bsrcset=') {
                # Follow the RESOLVED file, not the reference: a .jpg ref that fell
                # back to a webp replacement must look for -480.webp, not -480.jpg.
                # .jpeg sources keep the historical -480.jpg naming.
                $tileSuffix = Get-TileVariantSuffix $path $SourceIndex
                $originalSource = "$($srcMatch.Groups[1].Value) $($dimensions.Width)w"
                $sources = @()
                $stem = [IO.Path]::Combine([IO.Path]::GetDirectoryName($path), [IO.Path]::GetFileNameWithoutExtension($path))
                $has480 = $dimensions.Width -gt 480 -and [bool](Get-SourceImageInfo ($stem + '-480' + $tileSuffix) $SourceIndex)
                $has800 = $dimensions.Width -gt 800 -and [bool](Get-SourceImageInfo ($stem + '-800' + $tileSuffix) $SourceIndex)
                # Journal banners carry a -1200 tier: their truthful 100vw phone
                # slot needs ~1170 device px on a DPR-3 phone, which skipped -800
                # and fetched the full 1470-1920 px original (make-responsive-variants.py).
                # --webp-tiers switches a banner's -1200 with its other tiers (6 Nov 2026).
                $has1200 = $has800 -and $dimensions.Width -gt 1200 -and [bool](Get-SourceImageInfo ($stem + '-1200' + $tileSuffix) $SourceIndex)
                if ($has480) {
                    $sources += "$($srcMatch.Groups[1].Value -replace '\.(jpg|jpeg|webp)$', ('-480' + $tileSuffix)) 480w"
                }
                if (-not $has480) { $sources += $originalSource }
                if ($has800) {
                    $sources += "$($srcMatch.Groups[1].Value -replace '\.(jpg|jpeg|webp)$', ('-800' + $tileSuffix)) 800w"
                }
                if ($has1200) {
                    $sources += "$($srcMatch.Groups[1].Value -replace '\.(jpg|jpeg|webp)$', ('-1200' + $tileSuffix)) 1200w"
                }
                if ($has480) { $sources += $originalSource }
                if ($sources.Count -gt 1) {
                    $attributes.Add('srcset="{0}"' -f ($sources -join ', '))
                    if ($tag -notmatch '\bsizes=') {
                        # Every journal now spans the viewport. Match the desktop preload
                        # and image to the new cover, preserving the phone bandwidth cap.
                        # Nov 2026 (owner decision): DPR-3 phones (2.5dppx and up)
                        # say 266px, so they take -800 at about 2.2x instead of
                        # -1200 (Seoul and Guangzhou, with no -1200, take -800 instead
                        # of the original); the softening was weighed against phone LCP
                        # of 1.1-1.3 s instead of 2.6-3.6 s on Slow 4G (README, "Banner
                        # sizes"). Japan's phone crop <source> keeps 100vw.
                        #
                        # Journal gallery tiles are five-up on desktop and were
                        # measured at 129px (737px viewport), 197px (1024px),
                        # 244px (1440px) and 325px (1920px): 17-19vw, never
                        # 800px. The old 800px slot made 1x desktops fetch -800
                        # and 2x desktops the full ~1536px original for a
                        # ~220px tile. A 20vw slot selects -480 on 1x and -800
                        # on 2x screens up to 1920px wide (Sep 2026).
                        # Nov 2026: four-up tiles step with the column, 224px to
                        # 1365px, 244px to 1680px, 325px above. 20vw overstated
                        # them by up to a fifth, so 2x laptops took -800 (3.3x).
                        # The slot says 240px, not 244px: a 1.6% upscale nobody
                        # sees, and Chrome then takes -480 at 2x up to 1680px.
                        # Two-up sparse days have 328px tiles and keep 20vw
                        # (Set-WideJournalTileSizes).
                        # Oct 2026 phone-scroll profiling: 800w WebP tiles reached
                        # 100-200 KB and competed on slow mobile links. Use existing
                        # 480w previews for the ~264 CSS px horizontal tiles, via a
                        # 160px density-capped slot at DPR <= 3. The lightbox selects
                        # its own fitted source; zoom still uses the original.
                        $sizes = if ($isJournalBanner) { '(max-width: 736px) and (min-resolution: 2.5dppx) 266px, 100vw' } elseif ($JournalGallery -and $tag -match '\bdata-lead\b') { Get-LeadJournalTileSizes $dimensions } elseif ($JournalGallery) { $journalTileSizes } else { '(max-width: 736px) 250px, 800px' }
                        $attributes.Add('sizes="{0}"' -f $sizes)
                    }
                }
            }
        }
        if ($tag -notmatch '\bdecoding=') { $attributes.Add('decoding="async"') }
        if ($tag -notmatch '\bloading=') {
            if ($isJournalBanner -or $state.Counter -eq 0) { $attributes.Add('loading="eager" fetchpriority="high"') }
            else { $attributes.Add('loading="lazy"') }
        }
        if ($attributes.Count) { $tag = ($tag -replace '\s*/?>$', '') + ' ' + ($attributes -join ' ') + ' />' }
        $state.Counter++
        if ($isJournalBanner -and $dimensions -and $tag -notmatch '--banner-w') {
            # The desktop cover never draws the photo wider than its own pixels
            # (custom.css, "--banner-w"; 17 Dec 2026): past that it fades into the paper.
            $bannerWidth = '--banner-w: {0}px;' -f $dimensions.Width
            $tag = if ($tag -match '\bstyle="') { $tag -replace '\bstyle="', ('style="' + $bannerWidth + ' ') } else { ($tag -replace '\s*/?>$', '') + ' style="' + $bannerWidth + '" />' }
        }
        if ($isJournalBanner -and $dimensions) { $tag = Add-PhoneBannerSource $tag $path $srcMatch.Groups[1].Value $SourceIndex }
        return $tag
    })
}

# Use the original width ladder and mirror the first source in Get-BannerPreloadLink.
# Japan's crop is phone-only. Uncropped AVIF sets retain the full frame at every width.
function Add-PhoneBannerSource([string]$Tag, [string]$Path, [string]$Src, [hashtable]$SourceIndex) {
    $srcsetMatch = [regex]::Match($Tag, '\ssrcset="([^"]+)"')
    if (-not $srcsetMatch.Success) { return $Tag }
    $directory = [IO.Path]::GetDirectoryName($Path)
    $stem = [IO.Path]::GetFileNameWithoutExtension($Path)
    $srcBase = $Src -replace '\.(jpg|jpeg|webp)$', ''
    $widths = @([regex]::Matches($srcsetMatch.Groups[1].Value, ' (\d+)w') | ForEach-Object { [int]$_.Groups[1].Value })
    $sizes = [regex]::Match($Tag, '\ssizes="([^"]+)"').Groups[1].Value
    $dimensions = ''
    $sources = ''
    # A complete WebP set defines a distinct crop. AVIF follows its geometry
    # when present, otherwise it uses the original img's framing and sizes.
    foreach ($format in @('webp', 'avif')) {
        $candidates = @()
        foreach ($width in $widths) {
            $file = Join-Path $directory "$stem-phone-$width.$format"
            if (Get-SourceImageInfo $file $SourceIndex) {
                $candidates += "$srcBase-phone-$width.$format $($width)w"
            }
        }
        if (-not $candidates.Count) { continue }
        if ($candidates.Count -ne $widths.Count) { throw "Incomplete $format phone banner set for $Src." }
        if ($format -eq 'webp') {
            $largestWidth = ($widths | Measure-Object -Maximum).Maximum
            $largestFile = Join-Path $directory "$stem-phone-$largestWidth.webp"
            $crop = Get-CachedImageDimensions $largestFile $SourceIndex
            if (-not $crop -or $crop.Width -ne $largestWidth) { throw "Phone banner crop $largestFile must be $largestWidth px wide." }
            $sizes = '100vw'
            $dimensions = ' width="{0}" height="{1}"' -f $crop.Width, $crop.Height
        }
        $media = if ($dimensions) { ' media="(max-width: 736px)"' } else { '' }
        $source = '<source{0} type="image/{1}" srcset="{2}" sizes="{3}"{4} />' -f $media, $format, ($candidates -join ', '), $sizes, $dimensions
        $sources = $source + $sources
    }
    if (-not $sources) { return $Tag }
    return '<picture>' + $sources + $Tag + '</picture>'
}

function Normalize-MissingJpegReferences([string]$Markup, [string]$ImageRoot) {
    return [regex]::Replace($Markup, 'src="(images/[^"?]+)\.jpeg"', {
        param($match)
        $relative = $match.Groups[1].Value + '.jpeg'
        $path = Join-Path $ImageRoot ($relative -replace '^images/', '')
        $jpgPath = [IO.Path]::ChangeExtension($path, '.jpg')
        if (-not (Test-Path -LiteralPath $path) -and (Test-Path -LiteralPath $jpgPath)) {
            return 'src="' + $match.Groups[1].Value + '.jpg"'
        }
        return $match.Value
    })
}

if ($Clean -and (Test-Path -LiteralPath $out)) {
    # Keep the output directory itself so a local preview process with that
    # directory open cannot prevent an otherwise clean rebuild.
    # .NET deletes first (Remove-Item took about 0.4 s over ~3,000 files, 26 Nov
    # 2026); Remove-Item -Force stays the fallback for anything they refuse, such
    # as a read-only file. Deleting a hard link leaves its source image alone.
    foreach ($entry in [IO.Directory]::GetFileSystemEntries($out)) {
        try {
            if ([IO.Directory]::Exists($entry)) { [IO.Directory]::Delete($entry, $true) } else { [IO.File]::Delete($entry) }
        } catch {
            Remove-Item -LiteralPath $entry -Recurse -Force
        }
    }
}
New-Item -ItemType Directory -Path $out -Force | Out-Null

function Sync-Directory([string]$Source, [string]$Destination) {
    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    if ($Clean) {
        Get-ChildItem -LiteralPath $Source -Force | Copy-Item -Destination $Destination -Recurse -Force
    } else {
        # /MIR also purges files the source no longer has (a moved font or a
        # retired icon), which /E left behind in an incremental dist.
        & robocopy $Source $Destination /MIR /XO /FFT /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -gt 7) { throw "Failed to sync $Source to $Destination (robocopy exit $LASTEXITCODE)." }
        # robocopy reports copies (1) and purges (2) as non-zero successes; left
        # in place, that code would become the script's exit status.
        $global:LASTEXITCODE = 0
    }
}

function Copy-ReferencedImages([string]$OutputRoot, [string]$ImageRoot, [string]$WebpRoot, [hashtable]$SourceIndex) {
    $references = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    # .json covers the photo search index, so every src and thumb it names is
    # published even when no generated page happens to reference that file.
    $scanExtensions = @('.html', '.css', '.js', '.webmanifest', '.json')
    $publishedImageIndex = @{}
    $patterns = @(
        '(?i)(?:src|href|content)=["''][^"'']*(images/[^"''?#]+)["'']',
        '(?i)url\(["'']?[^\)"'']*(images/[^\)"''?#]+)',
        '(?i)["''][^"'']*(images/[^"''?#]+)["'']',
        '(?i)(images/[^"''\s\),?#]+)'
    )

    # The extension test runs before unescaping (no page percent-encodes an image
    # extension), so the ~8,000 matches that are not images skip it (26 Nov 2026).
    # Index published images here to avoid walking 2,900 files twice on rebuilds.
    foreach ($file in Get-ChildItem -LiteralPath $OutputRoot -Recurse -File) {
        if ($file.Extension -notin $scanExtensions) {
            $publishedImageIndex[$file.FullName] = $file
            continue
        }
        $content = [IO.File]::ReadAllText($file.FullName)
        foreach ($pattern in $patterns) {
            foreach ($match in [regex]::Matches($content, $pattern)) {
                $value = $match.Groups[1].Value
                if ($value -match '(?i)\.(?:avif|gif|jpe?g|mp4|png|svg|webm|webp)$') { [void]$references.Add(([Uri]::UnescapeDataString($value)).Replace('\', '/')) }
            }
        }
    }

    $destinationRoot = Join-Path $OutputRoot 'images'
    New-Item -ItemType Directory -Path $destinationRoot -Force | Out-Null
    if (-not ('SiteBuild.HardLink' -as [type])) {
        Add-Type -Namespace SiteBuild -Name HardLink -MemberDefinition '[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CreateHardLink(string lpFileName, string lpExistingFileName, IntPtr lpSecurityAttributes);'
    }
    $createdDirectories = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    $copied = 0
    $missing = [System.Collections.Generic.List[string]]::new()

    # String joins, not Join-Path: three cmdlet calls per image cost about a second (Nov 2026).
    $webpBase = if ($WebpRoot) { $WebpRoot.TrimEnd('\') + '\' } else { $null }
    $imageBase = $ImageRoot.TrimEnd('\') + '\'
    $outputBase = $OutputRoot.TrimEnd('\') + '\'
    foreach ($reference in ($references | Sort-Object)) {
        $relative = $reference.Substring('images/'.Length).Replace('/', '\')
        $source = $null
        $webpCandidate = if ($webpBase) { $webpBase + $relative } else { $null }
        $imageCandidate = $imageBase + $relative
        # Direct index lookups, not Get-SourceImageInfo: a function call per image
        # adds up over ~2,900 of them (26 Nov 2026).
        $sourceInfo = if ($webpCandidate) { $SourceIndex[[IO.Path]::GetFullPath($webpCandidate).ToLowerInvariant()] } else { $null }
        if ($sourceInfo) { $source = $webpCandidate }
        else {
            $sourceInfo = $SourceIndex[[IO.Path]::GetFullPath($imageCandidate).ToLowerInvariant()]
            if ($sourceInfo) { $source = $imageCandidate }
        }
        if (-not $source) {
            $missing.Add($reference)
            continue
        }

        $destination = [IO.Path]::GetFullPath($outputBase + $reference)
        $destinationInfo = $publishedImageIndex[$destination]
        $copyRequired = -not $destinationInfo
        if (-not $copyRequired) {
            $copyRequired = $sourceInfo.Length -ne $destinationInfo.Length -or
                $sourceInfo.LastWriteTimeUtc -gt $destinationInfo.LastWriteTimeUtc
        }
        if ($copyRequired) {
            # A hard link, not a copy: the bytes and LastWriteTime are the source's,
            # and a new copy of each of ~2,900 images made antivirus scan it again when
            # verify first read it (about 4 s of a 17 s check, Nov 2026). Delete first:
            # writing over an existing link would write into the source image.
            # File.Copy (which keeps LastWriteTime) stays the fallback off this volume
            # or whenever the link path fails. A stale destination is never a link to
            # this source (it would match its length and time), so clearing its
            # read-only flag, which Delete needs, leaves the source alone.
            $directory = [IO.Path]::GetDirectoryName($destination)
            if ($createdDirectories.Add($directory)) { [void][IO.Directory]::CreateDirectory($directory) }
            $linked = $false
            try {
                if ($destinationInfo -and [IO.File]::Exists($destination)) {
                    $attributes = [IO.File]::GetAttributes($destination)
                    if ($attributes -band [IO.FileAttributes]::ReadOnly) { [IO.File]::SetAttributes($destination, $attributes -band -bnot [IO.FileAttributes]::ReadOnly) }
                    [IO.File]::Delete($destination)
                }
                $linked = [SiteBuild.HardLink]::CreateHardLink($destination, $source, [IntPtr]::Zero)
            } catch { $linked = $false }
            if (-not $linked) {
                # Delete again rather than copy over: a leftover link would carry the
                # copy into whatever file it shares. A delete that still fails throws.
                if ([IO.File]::Exists($destination)) {
                    [IO.File]::SetAttributes($destination, [IO.FileAttributes]::Normal)
                    [IO.File]::Delete($destination)
                }
                [IO.File]::Copy($source, $destination)
            }
            $copied++
        }
    }
    # This scan is the only check that sees CSS url(), script strings and
    # data-poster; verify.ps1 checks HTML attributes alone. A missing image here
    # would otherwise ship as a production 404 behind a green build.
    if ($missing.Count -gt 0) {
        throw "Generated output references missing images (use -Clean if a removed page left stale output):`n  $($missing -join "`n  ")"
    }
    Write-Output "Published $($references.Count) referenced images ($copied copied)."
}

$journalManifestPath = Join-Path $root "journals\manifest.json"
if (-not (Test-Path -LiteralPath $journalManifestPath)) { throw "Missing travel journal manifest: $journalManifestPath" }
$journalManifestData = Read-SourceText $journalManifestPath | ConvertFrom-Json
$journalManifest = @($journalManifestData | Sort-Object order)
if ($journalManifest.Count -eq 0) { throw "Travel journal manifest is empty." }
$tripOrder = @($journalManifest | ForEach-Object { $_.slug })
$journalBySlug = @{}
$tripLabels = @{}
# Per-page share/preview image; pages not listed fall back to the hero.
$defaultOgImage = "images/travel/2025_japan/day8_amanohashidate/kyoto4-800.jpg"
$albumCards = @{
    house = @{
        Title = 'The Wan Residence'
        Description = 'Our home just after the renovation, from the curved shelves to the kitchen.'
    }
    prewed = @{
        Title = 'Nicholas &amp; Yingxian &#183; Pre-wedding'
        Description = 'Our pre-wedding album, photographed on 26 February 2024.'
    }
}
$ogImages = @{ "travel" = "images/travel/2026_guangzhou/day5/canton-tower-couple.webp"; "projects" = "images/projects/share.jpg"; "squash" = "images/squash/share.jpg" }
foreach ($album in $albumCards.Keys) { $ogImages[$album] = "images/personal/$album/share-1200.jpg" }
foreach ($journal in $journalManifest) {
    if ($journalBySlug.ContainsKey($journal.slug)) { throw "Duplicate travel journal slug: $($journal.slug)" }
    $journalBySlug[$journal.slug] = $journal
    $tripLabels[$journal.slug] = $journal.label
    if ($journal.ogImage) { $ogImages[$journal.slug] = $journal.ogImage }
}

# Keep each arrow with its nearest word when a long destination wraps.
function New-PagerLink([string]$Direction, [string]$Href, [string]$Label, [string]$Title) {
    $text = [System.Net.WebUtility]::HtmlEncode($Title)
    $destination = if ($Direction -eq 'previous') { '&#8592;&nbsp;' + $text } else { $text + '&nbsp;&#8594;' }
    return '<a class="site-pager__link site-pager__link--' + $Direction + '" href="' + $Href + '"><span>' + $Label + '</span><strong>' + $destination + '</strong></a>'
}

function Add-TravelNavigation([string]$Markup, [string]$Slug) {
    if ($tripOrder -notcontains $Slug) { return $Markup }

    $headings = [regex]::Matches($Markup, '(?is)<h2\b[^>]*>(.*?)</h2>')
    $sections = @()
    foreach ($heading in $headings) {
        $label = [regex]::Replace($heading.Groups[1].Value, '<[^>]+>', '')
        $label = [System.Net.WebUtility]::HtmlDecode(($label -replace '\s+', ' ').Trim())
        $fullLabel = $label
        $day = if ($label -match '(?i)^Day\s+(\d+)\b') { $Matches[1] } else { '' }
        $shortMatch = [regex]::Match($heading.Value, 'data-nav-label="([^"]+)"')
        $shortLabel = if ($shortMatch.Success) { [System.Net.WebUtility]::HtmlDecode($shortMatch.Groups[1].Value) } else { '' }
        $label = $label -replace '(?i)^Day\s+\d+\s*[^\w\s]\s*', ''
        $label = $label -replace '^#\d+\s*-\s*', ''
        # Pill labels come from data-nav-label; only the Australia journal's
        # Melbourne and Sydney days still take an emoji here.
        if ($label -eq 'Melbourne') { $label = '&#x1F998; Melbourne' }
        if ($label -eq 'Sydney') { $label = '&#x1F998; Sydney' }
        $label = ($label -replace '\s+', ' ').Trim()
        $sections += @{ Id = "trip-section-$($sections.Count + 1)"; Label = $label; Day = $day; Short = $shortLabel; Full = $fullLabel }
    }

    # Numbered days are individually reachable, including departures. Legacy
    # destination-only sections still collapse adjacent duplicate place names.
    $dedupedSections = @()
    $previousPlainLabel = ""
    foreach ($section in $sections) {
        $plainLabel = [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($section.Label, '&#x[0-9A-Fa-f]+;', '') -replace '\s+', ' ').Trim())
        if (-not $section.Day -and ($plainLabel -eq 'Departure' -or $plainLabel -eq $previousPlainLabel)) { continue }
        $dedupedSections += $section
        $previousPlainLabel = $plainLabel
    }
    $sections = $dedupedSections

    $sectionState = @{ Count = 0 }
    $updated = [regex]::Replace($Markup, '(?is)<h2\b([^>]*)>(.*?)</h2>', {
        param($match)
        $id = "trip-section-$($sectionState.Count + 1)"
        $sectionState.Count++
        return ('<h2 id="' + $id + '"' + $match.Groups[1].Value + '>' + $match.Groups[2].Value + '</h2>')
    })

    $groups = [ordered]@{}
    foreach ($section in $sections) {
        $group = $tripLabels[$Slug]
        if ($Slug -eq 'travel_2024_australia') {
            $sectionNumber = [int]($section.Id -replace '\D', '')
            $group = if ($sectionNumber -le 5) { 'Melbourne' } else { 'Sydney' }
        }
        elseif ($section.Label -match 'Melbourne') { $group = 'Melbourne' }
        elseif ($section.Label -match 'Sydney') { $group = 'Sydney' }
        # Europe's day pills are city labels ("To Paris", "Brussels", "Cologne"),
        # so the former country grouping matched only "Netherlands" and split D4
        # into a trailing second group, out of chronological order. All eight
        # days sit in the single trip group like Guangzhou and Japan (Oct 2026).
        if (-not $groups.Contains($group)) { $groups[$group] = @() }
        $groups[$group] += $section
    }
    $jumpGroups = foreach ($group in $groups.Keys) {
        $groupItems = $groups[$group]
        $firstItem = $groupItems[0]
        $firstPlainLabel = [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($firstItem.Label, '&#x[0-9A-Fa-f]+;', '') -replace '\s+', ' ').Trim())
        $headingLabel = if ($firstPlainLabel -eq $group) { $firstItem.Label } else { $group }
        $headingLabel = [regex]::Replace($headingLabel, '(&#x1F[0-9A-Fa-f]+;|&#x2708;)(&#xFE0F;)?', '<span class="travel-emoji">$1$2</span>')
        $groupHeading = ""
        if ($groups.Keys.Count -gt 1) {
            $groupHeading = '<span class="travel-jump-group__label">' + $headingLabel + '</span>'
            if ($firstPlainLabel -eq $group) {
                $groupHeading = '<a class="travel-jump-group__label" href="#' + $firstItem.Id + '">' + $headingLabel + '</a>'
            }
        }
        $links = ($groupItems | ForEach-Object {
            if ($groups.Keys.Count -gt 1 -and $firstPlainLabel -eq $group -and $_.Id -eq $firstItem.Id) { return }
            $displayLabel = $_.Label
            $plainLabel = [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($displayLabel, '&#x[0-9A-Fa-f]+;', '') -replace '\s+', ' ').Trim())
            if ($plainLabel.Contains('&middot;') -or $plainLabel.Contains([char]0xB7)) { return }
            if ($plainLabel -match '^(Melbourne|Sydney)\s*[\u00B7]\s*(.+)$') { $displayLabel = $Matches[2] }
            elseif ($plainLabel -eq $group) { $displayLabel = 'Overview' }
            # Labels are decoded text plus emoji entities: drop the emoji, then
            # escape the text (an "Osaka & Nara" heading needs its &amp;).
            $displayLabel = ([regex]::Replace($displayLabel, '&#x[0-9A-Fa-f]+;', '') -replace '^\s+|\s+$', '').Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')
            if ($_.Short) { $displayLabel = [System.Net.WebUtility]::HtmlEncode($_.Short) }
            if ($_.Day -ne '') { $displayLabel = 'D' + $_.Day + ' &middot; ' + $displayLabel }
            '<a href="#' + $_.Id + '" aria-label="' + [System.Net.WebUtility]::HtmlEncode($_.Full) + '">' + $displayLabel + '</a>'
        }) -join ""
        '<div class="travel-jump-group">' + $groupHeading + '<div>' + $links + '</div></div>'
    }
    $currentIndex = [array]::IndexOf($tripOrder, $Slug)
    $previous = if ($currentIndex -gt 0) { $tripOrder[$currentIndex - 1] } else { $null }
    $next = if ($currentIndex -lt ($tripOrder.Count - 1)) { $tripOrder[$currentIndex + 1] } else { $null }
    # The first and last journals use the spare slot for a way back to Travel.
    $previousLink = if ($previous) { New-PagerLink 'previous' $previous 'Previous journal' $tripLabels[$previous] }
                    else { New-PagerLink 'previous' 'travel' 'Travel' 'All journals' }
    $nextLink = if ($next) { New-PagerLink 'next' $next 'Next journal' $tripLabels[$next] }
                else { New-PagerLink 'next' 'travel' 'Travel' 'All journals' }
    # The breadcrumb leads the strip (17 Nov 2026; it replaced the boxed Travel journals masthead
    # and the "Trip sections" label): "Travel / Japan" pinned at the left on desktop, only the
    # "Travel" link on phones and tablets, where the journal's title sits right under the rail.
    $crumb = '<p class="journal-crumb"><a class="journal-crumb__up" href="travel">Travel</a><span class="journal-crumb__sep" aria-hidden="true">/</span><span class="journal-crumb__here" aria-current="page">' + [System.Net.WebUtility]::HtmlEncode($tripLabels[$Slug]) + '</span></p>'
    $navigation = '<nav class="travel-section-nav" aria-label="Trip sections"><div class="travel-jump-groups">' + $crumb + ($jumpGroups -join '') + '</div></nav>'
    $pagination = '<nav class="travel-pagination" aria-label="Trip navigation">' + $previousLink + $nextLink + '</nav>'
    $mainMatch = [regex]::Match($updated, '(?is)^\s*<div id="main"(?<attributes>[^>]*)>(?<content>.*)</div>\s*(?:<!--.*?-->\s*)*$')
    if (-not $mainMatch.Success) { throw "Could not render $Slug through the shared travel journal template." }
    $rendered = $travelJournalTemplate.Replace('{{MAIN_ATTRIBUTES}}', $mainMatch.Groups['attributes'].Value)
    $rendered = $rendered.Replace('{{TRIP_NAVIGATION}}', $navigation)
    $rendered = $rendered.Replace('{{JOURNAL_CONTENT}}', $mainMatch.Groups['content'].Value.Trim())
    return $rendered.Replace('{{TRIP_PAGINATION}}', $pagination)
}

function Add-PageNavigation([string]$Markup, [string]$Slug) {
    $sectionOrder = @('index', 'work', 'projects', 'personal', 'travel')
    $sectionLabels = @{
        'index' = 'About'
        'work' = 'Work'
        'projects' = 'Projects'
        'personal' = 'Personal'
        'travel' = 'Travel'
    }
    $links = @()
    if ($Slug -eq 'index') { return $Markup } # Home already ends with its section links.
    if ($sectionOrder -contains $Slug) {
        $current = [array]::IndexOf($sectionOrder, $Slug)
        if ($current -gt 0) {
            $previous = $sectionOrder[$current - 1]
            $previousHref = if ($previous -eq 'index') { '/#about-me' } else { $previous }
            $links += New-PagerLink 'previous' $previousHref 'Previous section' $sectionLabels[$previous]
        }
        if ($current -lt ($sectionOrder.Count - 1)) {
            $next = $sectionOrder[$current + 1]
            $links += New-PagerLink 'next' $next 'Next section' $sectionLabels[$next]
        }
    }
    # House and Pre-wedding end with their own Personal timeline link (album pages, 20 and 21 Dec 2026).
    if ($links.Count -eq 0) { return $Markup }
    $modifier = if ($links.Count -eq 1) { ' site-pager--single' } else { '' }
    $navigation = '<nav class="site-pager' + $modifier + '" aria-label="Page navigation">' + ($links -join '') + '</nav>'
    $closingIndex = $Markup.LastIndexOf('</div>')
    if ($closingIndex -lt 0) { return $Markup }
    return $Markup.Insert($closingIndex, "$navigation`n")
}

function New-SectionPicker([string]$Class, [string]$Label, [string]$Links) {
    return '<details class="section-picker ' + $Class + '"><summary>' + $Label + '</summary><ul>' + $Links + '</ul></details>'
}

function Add-SectionIntro([string]$Markup, [string]$Slug) {
    $intro = switch ($Slug) {
        'work' { '<div id="selected-work" class="portfolio-headline"><span class="page-opening-eyebrow">Experience</span><h1 id="portfolio-title">Selected work</h1></div>' }
        # Projects (8 Nov 2026) opens like Work, with a one-line lede under its title.
        'projects' {
            # Discard source indentation while preserving whitespace between inline elements.
            $Markup = $Markup -replace '(?m)^[ \t]+', ''
            # The first demo is already in view. Link to the remaining apps in one row.
            $projects = foreach ($tab in [regex]::Matches($Markup, '(?s)<button class="app-rail__tab"[^>]*data-shortcut="(?<label>[^"]+)"[^>]*aria-controls="(?<id>[^"]+)"[^>]*><svg [^>]*>.*?</svg><span><b>(?<title>[^<]+)</b>')) {
                '<li><a href="#' + $tab.Groups['id'].Value + '" aria-label="' + $tab.Groups['title'].Value + '"><span>' + $tab.Groups['label'].Value + '</span></a></li>'
            }
            if (-not $projects) { throw 'Projects picker has no app tabs.' }
            $picker = '<nav class="projects-picker" aria-label="Projects"><ul class="pj-go">' + ($projects -join '') + '</ul></nav>'
            '<div id="side-projects" class="portfolio-headline"><span class="page-opening-eyebrow projects-intro">Live demos with sample data</span><h1 id="portfolio-title">Side projects</h1>' + $picker + '</div>'
        }
        default { $null }
    }
    if (-not $intro) { return $Markup }
    return [regex]::Replace($Markup, '<div id="main"[^>]*>', { param($match) $match.Value + $intro }, 1)
}

function Add-GalleryPageHeading([string]$Markup, [string]$Slug) {
    # House and Pre-wedding carry their own visible titles (album pages, 20 and 21 Dec 2026).
    $label = if ($tripOrder -contains $Slug) {
        [System.Net.WebUtility]::HtmlEncode($tripLabels[$Slug]) + ' travel journal'
    } else {
        $null
    }
    if (-not $label) { return $Markup }
    return [regex]::Replace($Markup, '<div id="main"[^>]*>', { param($match) $match.Value + "<h1 class=`"sr-only`">$label</h1>" }, 1)
}

function Add-GalleryAltText([string]$Markup, [string]$Slug) {
    if ($tripOrder -notcontains $Slug) { return $Markup }
    $label = [System.Net.WebUtility]::HtmlEncode($tripLabels[$Slug])
    $state = @{ Counter = 0 }
    return [regex]::Replace($Markup, '<img\b[^>]*\balt=""[^>]*>', {
        param($match)
        $state.Counter++
        return $match.Value.Replace('alt=""', "alt=`"$label travel photograph $($state.Counter)`"")
    })
}

# Phones show each route as "first stop -> last stop" plus "View all N stops". travel-nav.js used to
# build that after load, so the full list painted first and then folded (Perth CLS 0.061, Oct 2026),
# and its bold stop names pulled in Merriweather 700. The build now emits the summary and button;
# custom.css hides the list on phones until it is expanded, and noscript.css shows it without JS.
function Add-RouteSummaries([string]$Markup, [string]$Slug) {
    if ($tripOrder -notcontains $Slug) { return $Markup }
    $state = @{ Index = 0 }
    $groups = [regex]::Matches($Markup, 'class="[^"]*\bguangzhou-day__route\b').Count
    $place = {
        param($stop)
        $name = ([regex]::Replace($stop.Groups['name'].Value, '<[^>]+>', '')).Trim()
        $small = ([regex]::Replace($stop.Groups['small'].Value, '<[^>]+>', '')).Trim()
        # The folded summary names a stop alone (owner, 18 Nov 2026, mockup K7: "Panda Valley ->
        # Summer Island Apartment" instead of three wrapped lines); the opened list keeps the
        # subtitles. A Chinese, Japanese or Korean name keeps its English or pinyin, so Japan and
        # Guangzhou still read in Latin letters.
        if ($small -and $name -match '[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]') { return "$name <span class=`"travel-route-summary__sub`"><span class=`"travel-route-summary__dot`">&middot;</span>$small</span>" } else { return $name }
    }
    # Each stop is one inline-block (polish round, 18 Nov 2026): a line no longer ends on a lone
    # dot or arrow; a stop wider than the line still wraps inside itself, and the arrow leads the next.
    $wrap = { param($text) "<span class=`"travel-route-summary__stop`">$text</span>" }
    $result = [regex]::Replace($Markup, '(?s)(?<open><div class="[^"]*\bguangzhou-day__route\b[^"]*">\s*<strong>[^<]*</strong>\s*)<div class="(?<routeClass>[^"]*\bguangzhou-route\b[^"]*)">(?<stops>(?:(?!</div>).)*?)</div>(?<gap>\s*)(?<total>(?:<p class="travel-route__(?:total|tour)">(?:(?!</p>).)*</p>\s*)*)(?:<button class="(?<buttonClass>[^"]*\bguangzhou-route__more\b[^"]*)"[^>]*>.*?</button>\s*)?</div>', {
        param($match)
        $id = "journal-route-$($state.Index)"
        $state.Index++
        $stops = [regex]::Matches($match.Groups['stops'].Value, '(?s)<span class="[^"]*\bguangzhou-route__stop\b[^"]*"[^>]*>\s*<span(?: lang="[^"]+")?>(?<name>.*?)</span>\s*(?:<small(?: lang="[^"]+")?>(?<small>.*?)</small>)?')
        if ($stops.Count -eq 0) { throw "A route on $Slug has no stops." }
        $summary = & $place $stops[0]
        if ($stops.Count -gt 1) {
            # A round trip ("Perth -> Perth") names the last stop that differs from the first (15 Nov 2026).
            $endIndex = $stops.Count - 1
            while ($endIndex -gt 1 -and (& $place $stops[$endIndex]) -ceq $summary) { $endIndex-- }
            $summary = (& $wrap $summary) + ' ' + (& $wrap ('&rarr;&nbsp;' + (& $place $stops[$endIndex])))
        } else { $summary = & $wrap $summary }
        $label = if ($stops.Count -eq 1) { 'View all 1 stop' } else { "View all $($stops.Count) stops" }
        $buttonClass = if ($match.Groups['buttonClass'].Success) { $match.Groups['buttonClass'].Value } else { 'travel-route__more guangzhou-route__more' }
        # Every journal's button wears the teal day-strip chip (Nov 2026), including
        # sources that still name only the older guangzhou-route__more class.
        if ($buttonClass -notmatch '\btravel-route__more\b') { $buttonClass = "travel-route__more $buttonClass" }
        # One or two stops are all in the summary already, so phones hide the button (14 Nov 2026).
        if ($stops.Count -le 2) { $buttonClass += ' travel-route__more--all' }
        return $match.Groups['open'].Value + "<p class=`"travel-route-summary`">$summary</p>`n    " +
            "<div class=`"$($match.Groups['routeClass'].Value)`" id=`"$id`">$($match.Groups['stops'].Value)</div>$($match.Groups['gap'].Value)$($match.Groups['total'].Value)" +
            "<button class=`"$buttonClass`" type=`"button`" aria-expanded=`"false`" aria-controls=`"$id`">$label</button>`n  </div>"
    })
    if ($state.Index -ne $groups) { throw "Folded $($state.Index) of $groups routes on $Slug; check the route markup." }
    return $result
}

# The trip at a glance (18 Nov 2026, journal UX mockups page 7): one quiet line in the hero of
# every journal (owner, 18 Nov 2026: Chengdu's changes on all of them), counted here from the
# source, never in the browser. Days: the hero's own dates, first to last day, so journals in
# chapters (Japan's cities, Australia's places) count them too; a range in months only (Silicon
# Valley) counts months. Stops: route stops, a stop repeated within one day counted once (its photos
# stay with the first, too); the same place on two days counts on each. Photos: gallery tiles,
# animations included. No money: a sum of ticket prices without flights, stays and
# food read as the trip's cost (owner, 18 Nov 2026: "misleading to put"); day totals stay, each
# saying what it counts. It follows the banner rather than the lede: above it, the phone banner
# fell to about 250px from the top, past the ~220px in docs/contracts/journals.md.
function Add-TripStats([string]$Markup, [string]$Slug) {
    if ($tripOrder -notcontains $Slug) { return $Markup }
    $days = 0; $months = 0; $stops = 0
    $culture = [Globalization.CultureInfo]::InvariantCulture
    $range = [regex]::Match($Markup, '<span class="date">\s*(?<from>(?:\d{1,2} )?[A-Za-z]+ \d{4})\s*&ndash;\s*(?<to>(?:\d{1,2} )?[A-Za-z]+ \d{4})\s*</span>')
    if ($range.Success -and $range.Groups['from'].Value -match '^\d') {
        $from = [datetime]::ParseExact($range.Groups['from'].Value, 'd MMMM yyyy', $culture)
        $to = [datetime]::ParseExact($range.Groups['to'].Value, 'd MMMM yyyy', $culture)
        $days = ($to - $from).Days + 1
    }
    elseif ($range.Success) {
        # A range in months only (Silicon Valley, August 2019 - April 2020) counts months instead.
        $from = [datetime]::ParseExact($range.Groups['from'].Value, 'MMMM yyyy', $culture)
        $to = [datetime]::ParseExact($range.Groups['to'].Value, 'MMMM yyyy', $culture)
        $months = ($to.Year - $from.Year) * 12 + $to.Month - $from.Month + 1
    }
    # Keep the full range in the source and tooltip. One short line leaves the
    # cover illustration clear even on a narrow phone.
    if ($range.Success) {
        $startFormat = if ($months) { 'MMM' } elseif ($from.Month -eq $to.Month -and $from.Year -eq $to.Year) { '%d' } else { 'd MMM' }
        if ($from.Year -ne $to.Year) { $startFormat += ' yyyy' }
        $endFormat = if ($months) { 'MMM yyyy' } else { 'd MMM yyyy' }
        $date = '<span class="date" title="{0} &ndash; {1}">{2} &ndash; {3}</span>' -f $range.Groups['from'].Value, $range.Groups['to'].Value, $from.ToString($startFormat, $culture), $to.ToString($endFormat, $culture)
        $Markup = $Markup.Replace($range.Value, $date)
    }
    # Older journals (Japan, Guangzhou) carry only the guangzhou-* compatibility classes.
    foreach ($day in [regex]::Matches($Markup, '(?s)<section class="(?:[^"]*\s)?(?:travel-journal__day|guangzhou-day)(?=[\s"])[^"]*"[^>]*>(?<body>.*?)</section>')) {
        $body = $day.Groups['body'].Value
        if ($body -notmatch '<h2\b') { continue }
        $seen = New-Object 'System.Collections.Generic.HashSet[string]'
        foreach ($stop in [regex]::Matches($body, '(?s)<span class="(?:[^"]*\s)?(?:travel|guangzhou)-route__stop(?=[\s"])[^"]*"[^>]*>\s*<span\b[^>]*>(?<name>.*?)</span>')) {
            $name = [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($stop.Groups['name'].Value, '<[^>]+>', '') -replace '\s+', ' ').Trim()).ToLowerInvariant()
            if ($seen.Add($name)) { $stops++ }
        }
    }
    # Count gallery bricks only.
    # Tiles inside HTML comments are not on the page (Japan keeps five), so they are not counted.
    $visibleMarkup = [regex]::Replace($Markup, '(?s)<!--.*?-->', '')
    $photos = [regex]::Matches($visibleMarkup, 'class="(?![^"]*hero-image)(?:[^"]*\s)?brick(?=[\s"])').Count
    $stats = New-Object 'System.Collections.Generic.List[string]'
    foreach ($part in @(@($days, 'day'), @($months, 'month'), @($stops, 'stop'), @($photos, 'photo'))) {
        if ($part[0] -gt 0) { $stats.Add("<b>$($part[0])</b> $($part[1])" + $(if ($part[0] -eq 1) { '' } else { 's' })) }
    }
    if ($stats.Count -eq 0) { return $Markup }
    # Each stat after the first carries its middle dot in the list's left gutter, which the line
    # clips, so a stat that starts a wrapped row shows no stray dot (custom.css).
    $items = for ($i = 0; $i -lt $stats.Count; $i++) {
        $dot = if ($i -gt 0) { '<span class="travel-journal__stats-dot">&middot;</span> ' } else { '' }
        "<span class=`"travel-journal__stat`">$dot$($stats[$i])</span>"
    }
    $line = "`n    <p class=`"travel-journal__stats`"><span class=`"travel-journal__stats-list`">" + ($items -join ' ') + '</span></p>'
    $nav = [regex]::Match($Markup, '(?s)<nav class="travel-section-nav".*?</nav>').Value
    $sectionLinks = [regex]::Matches($nav, '(?s)<a[^>]*href="(?<href>#trip-section-\d+)"([^>]*)>(?<label>.*?)</a>')
    if ($sectionLinks.Count -gt 1) {
        $chapters = foreach ($link in $sectionLinks) {
            '<li><a href="' + $link.Groups['href'].Value + '">' + $link.Groups['label'].Value + '</a></li>'
        }
        $picker = New-SectionPicker 'chapter-picker' 'Chapters' ($chapters -join '')
        $line = '<div class="travel-journal__quick-nav">' + $line + $picker + '</div>'
    }
    # Keep the destination and its label in the journal. Add the shared decorative pin and arrow once.
    $Markup = $Markup -replace '(<a class="story-scene" href="#trip-section-\d+"(?: data-scene-photo="[^"]+")?>)([^<]+)</a>', '$1<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/></svg> <span>$2</span> <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 2v12m-5-5 5 5 5-5"/></svg></a>'
    # Place the stats below the photo and its scene link.
    $banner = [regex]::Match($Markup, '(?s)<div class="[^"]*\b(?:travel|guangzhou)-journal__hero-image\b[^"]*">.*?</header>')
    if (-not $banner.Success) { throw "Add-TripStats found no hero banner on $Slug." }
    $Markup = $Markup.Insert($banner.Index + $banner.Length - '</header>'.Length, $line)
    # Let the stats hairline serve as the first chapter divider.
    $evaluator = [System.Text.RegularExpressions.MatchEvaluator] { param($m) '<article class="' + ($m.Groups[1].Value + ' has-trip-stats').Trim() + '"' }
    return ([regex]'<article\b(?: class="([^"]*)")?').Replace($Markup, $evaluator, 1)
}

function Convert-MainLandmark([string]$Markup) {
    $updated = [regex]::Replace($Markup, '<div id="main"([^>]*)>', '<main id="main"$1>', 1)
    $closingIndex = $updated.LastIndexOf('</div>')
    if ($closingIndex -lt 0) { return $updated }
    return $updated.Remove($closingIndex, 6).Insert($closingIndex, '</main>')
}

# The Travel overview opens on a photo grid too. Preload only its primary image.
# House preloads its cover per screen shape instead (Get-AlbumPreloads, 20 Dec 2026).
$leadPhotoPages = @('personal', 'prewed', 'travel')
function Get-BannerPreloadLink([string]$Markup, [string]$Slug) {
    # The journal banner is the LCP element on every travel journal. The image
    # already carries loading="eager" fetchpriority="high", but the browser
    # cannot start fetching it until it parses the <img> in the body. A
    # responsive <head> preload begins that download during head parsing, which
    # is the LCP lever the prior work never took. Mirror the img's own resolved
    # src/srcset/sizes so the preload matches the resource the browser selects
    # (imagesrcset/imagesizes are the responsive-preload equivalents).
    # Personal, House and Pre-wedding open on a photo too (14 Dec 2026). With the
    # styles inline their body fonts are found as early as that photo, deep in
    # the markup, and on a slow phone the fonts took the line first: arriving
    # from Projects, Personal's photo landed at 1.40 s instead of 0.68 s. The
    # preload asks for the photo during head parsing, ahead of the fonts.
    $leadPhoto = $leadPhotoPages -contains $Slug
    if ($tripOrder -notcontains $Slug -and -not $leadPhoto) { return '' }
    $bannerPattern = if ($leadPhoto) { '<img\b[^>]*\bfetchpriority="high"[^>]*>' } else { '<img\b[^>]*\bclass="[^"]*\bjournal-banner\b[^"]*"[^>]*>' }
    $bannerMatch = [regex]::Match($Markup, $bannerPattern)
    if (-not $bannerMatch.Success) { return '' }
    $tag = $bannerMatch.Value
    $srcMatch = [regex]::Match($tag, '\ssrc="([^"]+)"')
    if (-not $srcMatch.Success) { return '' }
    $attributes = @('rel="preload"', 'as="image"', ('href="{0}"' -f $srcMatch.Groups[1].Value))
    $srcsetMatch = [regex]::Match($tag, '\ssrcset="([^"]+)"')
    if ($srcsetMatch.Success) { $attributes += ('imagesrcset="{0}"' -f $srcsetMatch.Groups[1].Value) }
    $sizesMatch = [regex]::Match($tag, '\ssizes="([^"]+)"')
    if ($sizesMatch.Success) { $attributes += ('imagesizes="{0}"' -f $sizesMatch.Groups[1].Value) }
    # Only preload the first format. Split by width only for a distinct phone crop.
    $preferred = [regex]::Match($Markup, '<picture(?: class="ph cover-photo"[^>]*)?><source(?<media> media="\(max-width: 736px\)")? type="image/(?<format>avif|webp)" srcset="(?<set>[^"]+)" sizes="(?<sizes>[^"]+)"[^>]*>(?:<source [^>]+>)*' + [regex]::Escape($tag))
    if (-not $preferred.Success) {
        $attributes += 'fetchpriority="high"'
        return '    <link ' + ($attributes -join ' ') + ' />'
    }
    $srcset = $preferred.Groups['set'].Value
    $href = ($srcset -split ',\s*')[-1] -replace '\s+\d+w$', ''
    $media = $preferred.Groups['media'].Value
    $link = '    <link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="{2}" type="image/{3}"{4} fetchpriority="high" />' -f $href, $srcset, $preferred.Groups['sizes'].Value, $preferred.Groups['format'].Value, $media
    if (-not $media) { return $link }
    $attributes += @('media="(min-width: 737px)"', 'fetchpriority="high"')
    return '    <link ' + ($attributes -join ' ') + ' />' + "`n" + $link
}

# House (20 Dec 2026) opens on a full-screen cover with a distinct crop per screen shape. Preload
# the AVIF file for the two shapes most visitors have, phones in portrait and 16:9 screens, each
# under its own media query, so a screen fetches one cover. Other shapes find theirs in the markup.
function Get-AlbumPreloads([string]$Markup) {
    $links = foreach ($media in @('(max-width:1440px) and (max-aspect-ratio:1/1)', '(min-aspect-ratio:16/9)')) {
        $source = [regex]::Match($Markup, '<source media="' + [regex]::Escape($media) + '" type="image/avif" srcset="(?<set>[^"]+)" sizes="(?<sizes>[^"]+)"')
        if (-not $source.Success) { throw "House is missing its AVIF cover source for $media." }
        '<link rel="preload" as="image" type="image/avif" fetchpriority="high" media="{0}" imagesrcset="{1}" imagesizes="{2}" />' -f $media, $source.Groups['set'].Value, $source.Groups['sizes'].Value
    }
    $links += '<link rel="preload" href="assets/fonts/libre-caslon-400-house.woff2" as="font" type="font/woff2" crossorigin />'
    return '    ' + ($links -join "`n    ")
}

$webpMap = @{}
$webpSource = Join-Path $root "images-webp"
if (Test-Path -LiteralPath $webpSource) {
    Get-ChildItem -LiteralPath $webpSource -Recurse -File -Filter *.webp | ForEach-Object {
        $relativeWebp = $_.FullName.Substring($webpSource.Length + 1).Replace('\', '/')
        $base = [IO.Path]::ChangeExtension($relativeWebp, '.jpg')
        $jpegBase = [IO.Path]::ChangeExtension($relativeWebp, '.jpeg')
        # Keep both legacy extensions mapped so converted originals can be removed.
        $webpMap["images/$base"] = "images/$relativeWebp"
        $webpMap["images/$jpegBase"] = "images/$relativeWebp"
    }
}

# Cache versions are derived from content, never hand-maintained. Hand-kept
# integers drifted twice in one week: travel-map-page.css sat at v6 across 68
# lines of new atlas CSS while its JavaScript was correctly bumped, so returning
# visitors ran new behaviour against stale styling, and a pure-CSS timeline fix
# shipped under an unchanged key, reaching nobody. verify.ps1 could not catch
# either, because it asserted the same stale number the build emitted.
# Get-ContentVersion and Remove-CssComments live in common.ps1.
# A marker or attribute the page's source must hold. A plain .Replace() did nothing when one
# went missing, so the page shipped without that block or with an unversioned URL (26 Nov 2026).
function Replace-Marker([string]$Text, [string]$Marker, [string]$Value, [string]$Page) {
    if ($Text.IndexOf($Marker, [StringComparison]::Ordinal) -lt 0) { throw "Build marker missing from ${Page}: $Marker" }
    return $Text.Replace($Marker, $Value)
}

# Render independent copies where an icon has its own animation. The static
# footer can reference the contact paths directly, even on no-script pages.
function Get-NavigationArt([string]$Name) {
    $art = [regex]::Match($navigationTemplate, '(?s)<svg [^>]*data-icon="' + $Name + '"[^>]*>.*?</svg>')
    if (-not $art.Success) { throw "Missing navigation artwork for $Name." }
    return $art.Value
}

$navigationTemplate = Replace-Marker $navigationTemplate '<!-- SITE_MARK -->' (Get-NavigationArt 'brand') 'site-navigation'
$contacts = [regex]::Match($navigationTemplate, '(?s)<ul class="icons">(.*?)</ul>').Groups[1].Value.Trim()
$footerContacts = $contacts -replace '(?s)<g id="(contact-[a-z]+)">.*?</g>', '<use href="#$1"/>'
$footerTemplate = Replace-Marker $footerTemplate '<!-- CONTACT_LINKS -->' $footerContacts 'site-footer'

function Get-FileContentVersion([string]$Path) {
    return Get-ContentVersion (Read-SourceText $Path)
}

# Computed here, ahead of page generation, because the pages must reference the
# exact bytes that get written later. The write-out below reuses these values.
$customCssSource = Read-SourceText (Join-Path $root 'assets\css\custom.css')
$cssSegments = @(
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-about' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-actions' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-links' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-phone' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-narrow' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-entrance' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-dock' },
    [pscustomobject]@{ Bundle = 'home.css'; Name = 'home-masthead' },
    [pscustomobject]@{ Bundle = 'travel-navigation.css'; Name = 'travel-navigation' },
    [pscustomobject]@{ Bundle = 'travel-map-page.css'; Name = 'travel-map' },
    [pscustomobject]@{ Bundle = 'travel-journal.css'; Name = 'journal-guangzhou' },
    [pscustomobject]@{ Bundle = 'experience-page.css'; Name = 'experience-base' },
    [pscustomobject]@{ Bundle = 'experience-page.css'; Name = 'experience-layout' },
    [pscustomobject]@{ Bundle = 'experience-page.css'; Name = 'experience-responsive' },
    [pscustomobject]@{ Bundle = 'experience-page.css'; Name = 'experience-internships' },
    [pscustomobject]@{ Bundle = 'travel-journal.css'; Name = 'journal-nav' },
    [pscustomobject]@{ Bundle = 'personal-page.css'; Name = 'personal-base' },
    [pscustomobject]@{ Bundle = 'travel-journal.css'; Name = 'journal-polish' },
    [pscustomobject]@{ Bundle = 'travel-journal.css'; Name = 'journal-cover' },
    [pscustomobject]@{ Bundle = 'journal-paper.css'; Name = 'journal-paper' },
    [pscustomobject]@{ Bundle = 'place-tag.css'; Name = 'place-tag' },
    [pscustomobject]@{ Bundle = 'residence.css'; Name = 'album-residence' },
    [pscustomobject]@{ Bundle = 'prewed.css'; Name = 'album-prewed' },
    [pscustomobject]@{ Bundle = 'personal-page.css'; Name = 'personal-responsive' },
    [pscustomobject]@{ Bundle = 'travel-search.css'; Name = 'travel-search' },
    # Masonry tiles, the lightbox and the event pages' context bar: only the
    # pages that load gallery.js (house, prewed and the journals) need them.
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'journal-progress' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'gallery-masonry' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'gallery-tiles' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'prewed-layout' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'event-context-bar' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'gallery-bricks' },
    [pscustomobject]@{ Bundle = 'gallery.css'; Name = 'gallery-lightbox' }
)
# Each block is bounded by explicit /* Route bundle: <name>:start */ and
# /* Route bundle: <name>:end */ comments, never by ordinary headings, so
# rewording a heading cannot move rules between bundles.
$resolvedCssSegments = foreach ($segment in $cssSegments) {
    $startMarker = "/* Route bundle: $($segment.Name):start */"
    $endMarker = "/* Route bundle: $($segment.Name):end */"
    $start = $customCssSource.IndexOf($startMarker)
    $endMarkerStart = $customCssSource.IndexOf($endMarker, [Math]::Max($start, 0) + $startMarker.Length)
    if ($start -lt 0 -or $endMarkerStart -le $start) {
        throw "Could not locate CSS bundle boundaries for $($segment.Bundle): $startMarker"
    }
    $end = $endMarkerStart + $endMarker.Length
    [pscustomobject]@{ Bundle = $segment.Bundle; Start = $start; End = $end }
}
$resolvedCssSegments = @($resolvedCssSegments | Sort-Object Start)
$sharedCssParts = [System.Collections.Generic.List[string]]::new()
$routeCssParts = @{}
$cssCursor = 0
foreach ($segment in $resolvedCssSegments) {
    if ($segment.Start -lt $cssCursor) { throw "CSS bundle boundaries overlap near $($segment.Bundle)." }
    if ($segment.Start -gt $cssCursor) {
        $sharedCssParts.Add($customCssSource.Substring($cssCursor, $segment.Start - $cssCursor))
    }
    if (-not $routeCssParts.ContainsKey($segment.Bundle)) {
        $routeCssParts[$segment.Bundle] = [System.Collections.Generic.List[string]]::new()
    }
    $routeCssParts[$segment.Bundle].Add($customCssSource.Substring($segment.Start, $segment.End - $segment.Start).Trim())
    $cssCursor = $segment.End
}
if ($cssCursor -lt $customCssSource.Length) {
    $sharedCssParts.Add($customCssSource.Substring($cssCursor))
}
$sharedCustomCss = Remove-CssComments ($sharedCssParts -join '')
$routeCssBundles = @{}
foreach ($bundle in $routeCssParts.Keys) {
    $routeCssBundles[$bundle] = Remove-CssComments ($routeCssParts[$bundle] -join "`n`n")
}
$runtimeCssText = @{}
foreach ($file in @('icons.css', 'main.css', 'noscript.css', 'internship-peek.css', 'work-hunt.css', 'projects.css', 'projects-packing.css', 'journal-map.css', 'squash.css')) {
    $runtimeCssText[$file] = Remove-CssComments (Read-SourceText (Join-Path $root "assets\css\$file"))
}

$mainJsSource = Read-SourceText (Join-Path $root 'assets\js\main.js')
$canvasStartMarker = '/*Canvas*/'
$canvasEndMarker = '/*Canvas end*/'
$canvasStart = $mainJsSource.IndexOf($canvasStartMarker)
$canvasEnd = $mainJsSource.IndexOf($canvasEndMarker)
if ($canvasStart -lt 0 -or $canvasEnd -le $canvasStart) { throw 'Could not locate the homepage canvas JavaScript boundaries.' }
$canvasJs = Remove-JsCommentLines ($mainJsSource.Substring($canvasStart, $canvasEnd - $canvasStart).Trim() + "`n")
$sharedMainJs = Remove-JsCommentLines ($mainJsSource.Substring(0, $canvasStart).TrimEnd() + "`n`n" + $mainJsSource.Substring($canvasEnd + $canvasEndMarker.Length).TrimStart())

$assetVersions = @{}
foreach ($file in $runtimeCssText.Keys) {
    $assetVersions["assets/css/$file"] = Get-ContentVersion $runtimeCssText[$file]
}
# Bind pagereveal and reserve lazy photos before the body is parsed.
# Inline the small script so it needs no separate network round trip.
$pageTransitionsJs = Remove-JsCommentLines (Read-SourceText (Join-Path $root 'assets\js\page-transitions.js'))
if ($pageTransitionsJs -match '</script') { throw 'Unsafe inline page transition script.' }
# Publish only runtime assets used by the generated Pages site; each ships
# without its whole-line comments (Remove-JsCommentLines, common.ps1).
$runtimeJs = @('game.js', 'listing-effects.js', 'journal-progress.js', 'gallery.js', 'gallery-viewer.js', 'travel-nav.js', 'travel-map.js', 'travel-discovery.js', 'personal-timeline.js', 'scramble-reveal.js', 'photo-search.js', 'anomaly-peek.js', 'internship-peek.js', 'work-hunt.js', 'travel-shortcuts.js', 'travel-rail.js', 'travel-effects.js', 'travel-chronology.js', 'projects.js', 'projects-packing.js', 'projects-finance.js', 'projects-laptop.js', 'projects-companions.js', 'place-card.js', 'place-tag.js')
$runtimeJs += 'nav-shortcuts.js', 'projects-clear.js', 'projects-shots.js'
# The pinned journal map (16 Dec 2026), fetched after load by travel-nav.js on journals with route data.
$runtimeJs += 'journal-map.js'
# The homepage's hidden pictures (22 Dec 2026), fetched after load by canvas-background.js.
$runtimeJs += 'hero-finds.js'
# With a mouse, hero-finds.js fetches three pictures' own files at their first hover.
$runtimeJs += 'hero-work.js', 'hero-travel.js', 'hero-personal.js'
# The squash page (25 Dec 2026): squash.js fetches the match, hero-projects.js, which no other page loads.
# squash-duo.js, the match for two, is generated by tools/squash-duo/make.mjs and fetched only when somebody hosts or joins.
$runtimeJs += 'squash.js', 'hero-projects.js', 'squash-duo.js'
# How to play (25 Dec 2026): squash-tutorial.js and its lessons are fetched only when the tutorial is opened.
$runtimeJs += 'squash-tutorial.js'
# The match by touch (26 Dec 2026): squash-touch.js is fetched on a touch screen only.
$runtimeJs += 'squash-touch.js'
$squashLessonsJson = (Read-SourceText (Join-Path $root 'assets\data\squash-lessons.json')).Trim()
$assetVersions['assets/data/squash-lessons.json'] = Get-ContentVersion $squashLessonsJson
# The warm-up's music (26 Dec 2026): versioned the way verify.ps1 reads it back from dist, as the file's text.
$assetVersions['assets/audio/music/signal-pursuit.mp3'] = Get-ContentVersion (Get-Content -LiteralPath (Join-Path $root 'assets\audio\music\signal-pursuit.mp3') -Raw -Encoding UTF8)
# Pre-wedding leans in to its book instead of opening the photo viewer (22 Dec 2026).
$runtimeJs += 'prewed-lean.js'
$runtimeJsText = @{}
foreach ($file in $runtimeJs) {
    $runtimeJsText[$file] = Remove-JsCommentLines (Read-SourceText (Join-Path $root "assets\js\$file"))
    $assetVersions["assets/js/$file"] = Get-ContentVersion $runtimeJsText[$file]
}
# The squash home screen can check for a newer match without fetching the game again.
$squashVersion = [regex]::Match($runtimeJsText['hero-projects.js'], "(?m)^window\.heroPictures\.version = '(\d+\.\d+(?:\.\d+)?)';\r?$").Groups[1].Value
if (-not $squashVersion) { throw 'The built squash match must declare its version.' }
# One content-addressed import for instant replays and clip export after play starts.
$replayParts = foreach ($part in 'camera', 'film', 'evidence', 'paint', 'save', 'match', 'controls') {
    Remove-JsCommentLines (Read-SourceText (Join-Path $root "assets\js\squash-replay\$part.js"))
}
$runtimeJs += 'squash-replay.js'
$runtimeJsText['squash-replay.js'] = $replayParts -join "`n"
$assetVersions['assets/js/squash-replay.js'] = Get-ContentVersion $runtimeJsText['squash-replay.js']
# The opening uses the replay projection without downloading the replay controls or encoder.
$openingParts = foreach ($part in 'squash-replay/camera', 'squash-opening/surface', 'squash-opening/stadium', 'squash-opening/rig', 'squash-opening/opening') {
    Remove-JsCommentLines (Read-SourceText (Join-Path $root "assets/js/$part.js"))
}
$runtimeJs += 'squash-opening.js'
$runtimeJsText['squash-opening.js'] = $openingParts -join "`n"
$assetVersions['assets/js/squash-opening.js'] = Get-ContentVersion $runtimeJsText['squash-opening.js']
$assetVersions['assets/css/custom.css'] = Get-ContentVersion $sharedCustomCss
foreach ($bundle in $routeCssBundles.Keys) {
    $assetVersions["assets/css/$bundle"] = Get-ContentVersion $routeCssBundles[$bundle]
}
$sharedMainJs = $sharedMainJs.Replace('SHORTCUT_VERSION', $assetVersions['assets/js/nav-shortcuts.js'])
$assetVersions['assets/js/main.js'] = Get-ContentVersion $sharedMainJs
$assetVersions['assets/js/canvas-background.js'] = Get-ContentVersion $canvasJs
# The published text of every stylesheet, by its site path, for the inline
# <style> copies the pages carry (ConvertTo-InlineCss, common.ps1).
$publishedCss = @{ 'assets/css/custom.css' = $sharedCustomCss }
foreach ($file in $runtimeCssText.Keys) { $publishedCss["assets/css/$file"] = $runtimeCssText[$file] }
foreach ($bundle in $routeCssBundles.Keys) { $publishedCss["assets/css/$bundle"] = $routeCssBundles[$bundle] }
$inlineStyleCache = @{}
$stylesheetLinkPattern = [regex]::new('(?<!<noscript>)<link rel="stylesheet" href="/?(assets/css/[^"?]+)\?v=[0-9a-f]+" />')
function Get-InlineStyle([string]$Path, [string]$Prefix) {
    $key = $Prefix + $Path
    if (-not $script:inlineStyleCache.ContainsKey($key)) {
        if (-not $script:publishedCss.ContainsKey($Path)) { throw "No published stylesheet text for $Path" }
        $script:inlineStyleCache[$key] = "<style data-href=`"$Prefix$(Get-AssetRef $Path)`">" + (ConvertTo-InlineCss $script:publishedCss[$Path] $Prefix) + '</style>'
    }
    return $script:inlineStyleCache[$key]
}
# Pinned journal maps: journals/maps/<slug>.json holds a journal's stops and routed legs. Published
# as written (already compact), under a content hash. MapLibre GL is vendored, never a CDN.
$mapLibraryVersion = '5.6.0'
$journalMapData = @{}
foreach ($journal in $journalManifest) {
    $mapSource = Join-Path $root "journals\maps\$($journal.slug).json"
    if (-not (Test-Path -LiteralPath $mapSource)) { continue }
    $journalMapData[$journal.slug] = Read-SourceText $mapSource
    $assetVersions["assets/data/maps/$($journal.slug).json"] = Get-ContentVersion $journalMapData[$journal.slug]
}
function Get-AssetRef([string]$Path) {
    if (-not $script:assetVersions.ContainsKey($Path)) { throw "No content version computed for $Path" }
    return "$Path`?v=$($script:assetVersions[$Path])"
}

# Travel photo search index. Built from the journal fragments ahead of page
# generation so the travel page can carry its content hash. Tile ids and the
# tile scan match tools/photos/seed_photo_tags.py; section ids must match the h2
# ids Add-TravelNavigation assigns, which verify.ps1 checks against the pages.
# Built once: PowerShell 5.1 turns a scriptblock into a regex callback on every
# call, and the photo index makes about 10,000 calls (6 s of a 13 s build, Nov 2026).
# Almost no string has a control character, so only those pay for the callback.
$jsonControlChars = [regex]::new('[\x00-\x1f]')
$jsonControlEscape = [System.Text.RegularExpressions.MatchEvaluator] { param($m) '\u{0:x4}' -f [int][char]$m.Value }
function ConvertTo-JsonString([string]$Value) {
    $escaped = $Value.Replace('\', '\\').Replace('"', '\"')
    if ($jsonControlChars.IsMatch($escaped)) { $escaped = $jsonControlChars.Replace($escaped, $jsonControlEscape) }
    return '"' + $escaped + '"'
}

function ConvertTo-PlainText([string]$Markup) {
    $text = [regex]::Replace($Markup, '<[^>]+>', '')
    return [System.Net.WebUtility]::HtmlDecode(($text -replace '\s+', ' ').Trim())
}

# String joins and a direct index lookup: four Join-Path calls a reference cost
# about 0.6 s over the photo index's ~3,000 lookups (26 Nov 2026).
$sourceImageRoots = @(($root.TrimEnd('\') + '\images\'), ($root.TrimEnd('\') + '\images-webp\'))
function Resolve-SourceImagePath([string]$Reference) {
    $bare = (($Reference -replace '^images/', '') -replace '/', '\').TrimStart('\')
    foreach ($imageSourceRoot in $script:sourceImageRoots) {
        $candidate = $imageSourceRoot + $bare
        if ($script:sourceImageIndex[[IO.Path]::GetFullPath($candidate).ToLowerInvariant()]) { return $candidate }
    }
    return $null
}

function Get-PhotoIndexId([string]$Source) {
    # Images drop their extension so an id survives a JPEG -> WebP swap; videos
    # keep .mp4 because some share a base name with a still (SF_sutro.jpg/.mp4).
    $path = $Source -replace '^images/(travel/)?', ''
    if ($path -match '(?i)\.mp4$') { return $path }
    return $path -replace '\.[A-Za-z0-9]+$', ''
}

function Get-PublishedImageReference([string]$Reference) {
    # Mirrors Normalize-MissingJpegReferences and the $webpMap rewrite, so src
    # and thumb name the files the generated pages actually reference.
    if ($Reference -match '\.jpeg$') {
        $jpegPath = Join-Path $root ($Reference -replace '/', '\')
        $jpgPath = [IO.Path]::ChangeExtension($jpegPath, '.jpg')
        if (-not (Test-Path -LiteralPath $jpegPath) -and (Test-Path -LiteralPath $jpgPath)) { $Reference = $Reference -replace '\.jpeg$', '.jpg' }
    }
    if ($script:webpMap.ContainsKey($Reference)) { return $script:webpMap[$Reference] }
    return $Reference
}

function Get-JournalPhotoEntries([string]$Markup, $Journal, [hashtable]$PhotoTags) {
    # Comments are blanked rather than removed so offsets still line up with the
    # h2 positions; the build numbers h2s even inside comments, so headings are
    # read from the raw markup.
    $blanked = [regex]::Replace($Markup, '(?s)<!--.*?-->', { param($m) ' ' * $m.Length })
    $headings = @()
    $isFirstHeading = $true
    $sectionCount = 0
    foreach ($heading in [regex]::Matches($Markup, '(?is)<h2\b[^>]*>(.*?)</h2>')) {
        $title = ConvertTo-PlainText $heading.Groups[1].Value
        $id = ''
        if (-not ($isFirstHeading -and $title -match '(?i)(trip$|silicon valley$)')) {
            $sectionCount++
            $id = "trip-section-$sectionCount"
        }
        $isFirstHeading = $false
        $headings += [pscustomobject]@{ Index = $heading.Index; Id = $id; Title = $title }
    }
    $media = @([regex]::Matches($blanked, '(?i)<(img|video)\b[^>]*>') | Where-Object {
        $classes = @([regex]::Match($_.Value, '\sclass="([^"]*)"').Groups[1].Value -split '\s+')
        # Australia's banner also carries content-image; banners are not tiles.
        $classes -contains 'content-image' -and $classes -notcontains 'journal-banner'
    })
    $entries = [System.Collections.Generic.List[object]]::new()
    for ($i = 0; $i -lt $media.Count; $i++) {
        $match = $media[$i]
        $segmentStart = $match.Index + $match.Length
        $segmentEnd = if ($i + 1 -lt $media.Count) { $media[$i + 1].Index } else { $blanked.Length }
        $segment = $blanked.Substring($segmentStart, $segmentEnd - $segmentStart)
        $isVideo = $match.Groups[1].Value -eq 'video'
        if ($isVideo) {
            $videoEnd = $segment.IndexOf('</video>')
            $videoBody = if ($videoEnd -ge 0) { $segment.Substring(0, $videoEnd) } else { $segment }
            $source = [regex]::Match($videoBody, '<source\b[^>]*\ssrc="([^"]+)"').Groups[1].Value
            $poster = Get-PublishedImageReference ([regex]::Match($match.Value, '\s(?:data-)?poster="([^"]+)"').Groups[1].Value)
            $alt = [regex]::Match($match.Value, '\saria-label="([^"]*)"').Groups[1].Value
        } else {
            $source = [regex]::Match($match.Value, '\ssrc="([^"]+)"').Groups[1].Value
            $alt = [regex]::Match($match.Value, '\salt="([^"]*)"').Groups[1].Value
        }
        $focusXMatch = [regex]::Match($match.Value, '--focus-x:\s*([0-9]+(?:\.[0-9]+)?)%')
        $focusYMatch = [regex]::Match($match.Value, '--focus-y:\s*([0-9]+(?:\.[0-9]+)?)%')
        $searchFocusXMatch = [regex]::Match($match.Value, '\sdata-search-focus-x="([0-9]+(?:\.[0-9]+)?)"')
        $searchFocusYMatch = [regex]::Match($match.Value, '\sdata-search-focus-y="([0-9]+(?:\.[0-9]+)?)"')
        $focusX = if ($searchFocusXMatch.Success) { [double]$searchFocusXMatch.Groups[1].Value } elseif ($focusXMatch.Success) { [double]$focusXMatch.Groups[1].Value } else { 50.0 }
        $focusY = if ($searchFocusYMatch.Success) { [double]$searchFocusYMatch.Groups[1].Value } elseif ($focusYMatch.Success) { [double]$focusYMatch.Groups[1].Value } else { 50.0 }
        $searchThumb = Get-PublishedImageReference ([regex]::Match($match.Value, '\sdata-search-thumb="([^"]+)"').Groups[1].Value)
        if ($source -notmatch '^images/') { throw "Photo index: $($Journal.slug) has a gallery tile without a local source: $($match.Value)" }
        $id = Get-PhotoIndexId $source
        $src = Get-PublishedImageReference $source
        if ($searchThumb) {
            $thumb = $searchThumb
            $dimensionSource = $searchThumb
        } elseif ($isVideo) {
            if (-not $poster) { throw "Photo index: $id has no poster." }
            $thumb = $poster
            $dimensionSource = $poster
        } else {
            $thumb = $src
            # A JPEG's -480 tier is WebP where --webp-tiers replaced it (Get-TileVariantSuffix).
            $variantSuffixes = if ($src -match '\.webp$') { @('.webp') } else { @('.webp', '.jpg') }
            foreach ($variantSuffix in $variantSuffixes) {
                $variant480 = ($src -replace '\.[A-Za-z0-9]+$', '') + '-480' + $variantSuffix
                if (Resolve-SourceImagePath $variant480) { $thumb = $variant480; break }
            }
            $dimensionSource = $src
        }
        $dimensionPath = Resolve-SourceImagePath $dimensionSource
        $dimensions = if ($dimensionPath) { Get-CachedImageDimensions $dimensionPath $script:sourceImageIndex } else { $null }
        if (-not $dimensions) { throw "Photo index: could not read the dimensions of $dimensionSource ($id)." }
        $entryTags = @()
        if ($PhotoTags.ContainsKey($id)) { $entryTags = @($PhotoTags[$id]) }
        $section = ''
        $sectionTitle = ''
        foreach ($heading in $headings) {
            if ($heading.Index -lt $match.Index) {
                $section = $heading.Id
                $sectionTitle = $heading.Title
            }
        }
        $entries.Add([pscustomobject]@{
            Id = $id
            Src = $src
            Thumb = $thumb
            Width = [int]$dimensions.Width
            Height = [int]$dimensions.Height
            Trip = $Journal.slug
            Section = $section
            SectionTitle = $sectionTitle
            Place = ConvertTo-PlainText ([regex]::Match($segment, '(?is)<(\w+)\b[^>]*\bclass="[^"]*\bcontent-title\b[^"]*"[^>]*>(.*?)</\1>').Groups[2].Value)
            Caption = ConvertTo-PlainText ([regex]::Match($segment, '(?is)<(\w+)\b[^>]*\bclass="[^"]*\bcontent-text\b[^"]*"[^>]*>(.*?)</\1>').Groups[2].Value)
            Alt = [System.Net.WebUtility]::HtmlDecode($alt).Trim()
            Tags = $entryTags
            Video = $isVideo
            FocusX = $focusX
            FocusY = $focusY
        })
    }
    return $entries
}

$tagVocabulary = Read-SourceText (Join-Path $root 'journals\tag-vocabulary.json') | ConvertFrom-Json
$photoTagsData = Read-SourceText (Join-Path $root 'journals\photo-tags.json') | ConvertFrom-Json
$photoTags = @{}
foreach ($property in $photoTagsData.PSObject.Properties) { $photoTags[$property.Name] = @($property.Value) }
$photoEntries = [System.Collections.Generic.List[object]]::new()
foreach ($journal in $journalManifest) {
    $journalFragment = Read-SourceText (Join-Path $root $journal.source)
    foreach ($entry in (Get-JournalPhotoEntries $journalFragment $journal $photoTags)) { $photoEntries.Add($entry) }
}
$photoTagCounts = @{}
foreach ($entry in $photoEntries) {
    foreach ($tag in $entry.Tags) { $photoTagCounts[$tag] = 1 + [int]$photoTagCounts[$tag] }
    # One digit per photo advertises verified sibling choices without repeating
    # paths in the index: 0 = keep thumb, 1 = 480 + original, 2 = add 800.
    # Custom search crops and video posters never switch to a different image.
    $variants = 0
    $srcset = ''
    # .jpeg photos (tiers named -480.jpg) never matched the old same-extension test
    # and keep their single thumb; a JPEG's -480 may be WebP (Get-TileVariantSuffix).
    if (-not $entry.Video -and $entry.Width -gt 480 -and $entry.Src -cmatch '\.(?:jpg|webp)$' -and $entry.Thumb -cmatch '-480\.(?:jpg|webp)$' -and ($entry.Thumb -creplace '\.[^.]+$', '') -ceq (($entry.Src -creplace '\.[^.]+$', '') + '-480')) {
        $thumbDimensions = Get-CachedImageDimensions (Resolve-SourceImagePath $entry.Thumb) $script:sourceImageIndex
        if ($thumbDimensions.Width -eq 480) {
            $variants = 1
            $srcset = $entry.Thumb + ' 480w, ' + $entry.Src + ' ' + $entry.Width + 'w'
            $medium = $entry.Thumb -replace '-480\.', '-800.'
            $mediumPath = Resolve-SourceImagePath $medium
            if ($entry.Width -gt 800 -and $mediumPath -and (Get-CachedImageDimensions $mediumPath $script:sourceImageIndex).Width -eq 800) {
                $variants = 2
                $srcset += ', ' + $medium + ' 800w'
            }
        }
    }
    $entry.PSObject.Properties.Add([psnoteproperty]::new('Variants', $variants))
    $entry.PSObject.Properties.Add([psnoteproperty]::new('Srcset', $srcset))
}
# Search tags include contextual subjects that may be outside a thumbnail crop.
# Discovery is stricter: only manually reviewed image/topic/crop pairs qualify.
# Assign before iterating: Windows PowerShell 5.1 emits a root JSON array as a
# single pipeline object; wrapping the pipeline in @() nests the whole list.
$exploreReviews = Read-SourceText (Join-Path $root 'journals\explore-covers.json') | ConvertFrom-Json
$exploreCoverPhotos = [System.Collections.Generic.List[object]]::new()
$exploreIds = @{}
# Index photo ids once (case-sensitive, like the old -ceq scan) rather than
# scanning every photo for each reviewed cover.
$photoPositions = New-Object System.Collections.Hashtable ([System.StringComparer]::Ordinal)
for ($i = 0; $i -lt $photoEntries.Count; $i++) { if (-not $photoPositions.ContainsKey($photoEntries[$i].Id)) { $photoPositions[$photoEntries[$i].Id] = $i } }
foreach ($review in $exploreReviews) {
    $photo = if ($photoPositions.ContainsKey([string]$review.id)) { $photoEntries[$photoPositions[[string]$review.id]] } else { $null }
    if (-not $photo -or $photo.Video -or $exploreIds[$review.id]) { throw "Invalid or duplicate reviewed postcard: $($review.id)" }
    $exploreIds[$review.id] = $true
    $source = Resolve-SourceImagePath $photo.Thumb
    if ($review.thumb -cne $photo.Thumb -or -not $source -or (Get-FileSha256 $source) -ine $review.sha256) {
        throw "Postcard image changed; visually review its crop before updating explore-covers.json: $($review.id)"
    }
    if ($null -eq $review.fx -or $null -eq $review.fy -or $review.fx -lt 0 -or $review.fx -gt 100 -or $review.fy -lt 0 -or $review.fy -gt 100 -or -not @($review.tags).Count) {
        throw "Invalid reviewed postcard crop or topics: $($review.id)"
    }
    foreach ($tag in $review.tags) {
        if ($photo.Tags -cnotcontains $tag) { throw "Reviewed postcard topic no longer matches the photo index: $($review.id) / $tag" }
    }
    $cover = $photo.PSObject.Copy()
    $cover.Tags = @($review.tags)
    $cover.FocusX = [double]$review.fx
    $cover.FocusY = [double]$review.fy
    $exploreCoverPhotos.Add($cover)
}
# Compact tuples: [photo index, positions in that photo's tags, optional fx, fy].
# All references are generated together; the source review retains stable ids,
# thumbnail hashes and explicit crops. Missing coordinates mean 50% / 50%.
$photoIndexCovers = foreach ($cover in $exploreCoverPhotos) {
    $position = $photoPositions[$cover.Id]
    $photo = $photoEntries[$position]
    $coverTags = @(foreach ($tag in $cover.Tags) { [Array]::IndexOf($photo.Tags, $tag) }) -join ','
    $focus = if ($cover.FocusX -ne 50 -or $cover.FocusY -ne 50) { ',' + $cover.FocusX.ToString([System.Globalization.CultureInfo]::InvariantCulture) + ',' + $cover.FocusY.ToString([System.Globalization.CultureInfo]::InvariantCulture) } else { '' }
    '[' + $position + ',[' + $coverTags + ']' + $focus + ']'
}
$photoIndexTrips = foreach ($journal in $journalManifest) {
    $year = if ($journal.slug -match '_(\d{4})_') { $Matches[1] } else { '0' }
    '{"slug":' + (ConvertTo-JsonString $journal.slug) + ',"label":' + (ConvertTo-JsonString $journal.label) + ',"order":' + [int]$journal.order + ',"year":' + $year + '}'
}
$photoIndexTags = foreach ($property in $tagVocabulary.PSObject.Properties) {
    $synonyms = @(foreach ($synonym in $property.Value.synonyms) { ConvertTo-JsonString $synonym }) -join ','
    '{"tag":' + (ConvertTo-JsonString $property.Name) + ',"facet":' + (ConvertTo-JsonString $property.Value.facet) + ',"count":' + [int]$photoTagCounts[$property.Name] + ',"synonyms":[' + $synonyms + ']}'
}
# Each tag is escaped once: about 8,600 tag uses share about 800 tags (26 Nov 2026).
$jsonTagCache = New-Object System.Collections.Hashtable ([System.StringComparer]::Ordinal)
$photoIndexPhotos = foreach ($entry in $photoEntries) {
    $tags = @(foreach ($tag in $entry.Tags) {
        $jsonTag = $jsonTagCache[$tag]
        if ($null -eq $jsonTag) { $jsonTag = ConvertTo-JsonString $tag; $jsonTagCache[$tag] = $jsonTag }
        $jsonTag
    }) -join ','
    $video = if ($entry.Video) { 'true' } else { 'false' }
    $focus = if ($entry.FocusX -ne 50 -or $entry.FocusY -ne 50) { ',"fx":' + $entry.FocusX.ToString([System.Globalization.CultureInfo]::InvariantCulture) + ',"fy":' + $entry.FocusY.ToString([System.Globalization.CultureInfo]::InvariantCulture) } else { '' }
    '{"id":' + (ConvertTo-JsonString $entry.Id) + ',"src":' + (ConvertTo-JsonString $entry.Src) + ',"thumb":' + (ConvertTo-JsonString $entry.Thumb) +
        ',"w":' + $entry.Width + ',"h":' + $entry.Height + ',"trip":' + (ConvertTo-JsonString $entry.Trip) + ',"section":' + (ConvertTo-JsonString $entry.Section) +
        ',"sectionTitle":' + (ConvertTo-JsonString $entry.SectionTitle) + ',"place":' + (ConvertTo-JsonString $entry.Place) + ',"caption":' + (ConvertTo-JsonString $entry.Caption) +
        ',"alt":' + (ConvertTo-JsonString $entry.Alt) + ',"tags":[' + $tags + '],"video":' + $video + $focus + '}'
}
$photoIndexJson = '{"version":2,"variants":"' + (@(foreach ($photoEntry in $photoEntries) { $photoEntry.Variants }) -join '') + '","trips":[' + ($photoIndexTrips -join ',') + '],"tags":[' + ($photoIndexTags -join ',') + '],"photos":[' + ($photoIndexPhotos -join ',') + '],"covers":[' + ($photoIndexCovers -join ',') + "]}`n"
$assetVersions['assets/data/photo-index.json'] = Get-ContentVersion $photoIndexJson

# Timeline scenes (8 Nov 2026): the partial stays the source of truth, but the ten
# scene SVGs (about 60 KB of the page's 75 KB gzipped) ship as one cached file that
# travel-chronology.js fetches into the empty fixed-size slots, so the phone's first
# screen no longer shares the slow link with artwork that sits below the fold.
$travelChronologyHtml = (Read-SourceText (Join-Path $root 'partials/travel-chronology.html')).Trim()
$travelSceneSvgs = New-Object System.Collections.Generic.List[string]
$travelChronologyHtml = [regex]::Replace($travelChronologyHtml, '(<span aria-hidden="true" class="authored-scene[^"]*"[^>]*>)(<svg\b[\s\S]*?</svg>)(?=</span>)', {
    param($m)
    $travelSceneSvgs.Add($m.Groups[2].Value)
    return $m.Groups[1].Value
})
if ($travelSceneSvgs.Count -ne 10 -or $travelChronologyHtml -match '<svg\b' -or @($travelSceneSvgs | Where-Object { [regex]::Matches($_, '<svg\b').Count -ne 1 }).Count) {
    throw "partials/travel-chronology.html must hold exactly ten un-nested scene SVGs, one directly inside each .authored-scene."
}
$travelScenesSvg = '<svg xmlns="http://www.w3.org/2000/svg">' + ($travelSceneSvgs -join "`n") + "</svg>`n"
$assetVersions['assets/data/travel-scenes.svg'] = Get-ContentVersion $travelScenesSvg

# Small, inert postcard seeds make discovery available without fetching the
# full index. The browser only attaches four thumbnails; the rest stay inert.
$exploreThemes = Read-SourceText (Join-Path $root 'journals\explore-themes.json') | ConvertFrom-Json
$exploreUsedPhotos = @{}
$exploreTripCounts = @{}
$exploreFallback = [System.Collections.Generic.List[string]]::new()
$exploreCards = @(foreach ($theme in $exploreThemes.PSObject.Properties) {
    $tag = $theme.Name
    if (-not $photoTagCounts[$tag]) { throw "Explore theme has no photos: $tag" }
    $photo = $exploreCoverPhotos | Where-Object { $_.Tags -contains $tag -and -not $exploreUsedPhotos[$_.Id] } |
        Sort-Object @{ Expression = { [int]$exploreTripCounts[$_.Trip] } }, @{ Expression = { if ($_.Width -ge $_.Height) { 0 } else { 1 } } } | Select-Object -First 1
    if (-not $photo) { throw "Explore theme needs a distinct visually reviewed cover: $tag" }
    $exploreUsedPhotos[$photo.Id] = $true
    $exploreTripCounts[$photo.Trip] = 1 + [int]$exploreTripCounts[$photo.Trip]
    $name = [System.Net.WebUtility]::HtmlEncode($tag)
    $title = [System.Net.WebUtility]::HtmlEncode($theme.Value)
    $alt = [System.Net.WebUtility]::HtmlEncode($photo.Alt)
    $photoYear = if ($photo.Trip -match '_(\d{4})_') { $Matches[1] } else { '' }
    # As exploreMarkup in photo-search.js: no place that repeats the title, and the trip name for one with no Latin letters.
    $photoPlace = if ($photo.Place -match '[A-Za-z]') { $photo.Place } else { $tripLabels[$photo.Trip] }
    $photoContext = [System.Net.WebUtility]::HtmlEncode($(if ($photoPlace -ieq $theme.Value) { '' } else { $photoPlace + ' ' + [char]0xB7 + ' ' }) + $photoYear)
    $focus = $photo.FocusX.ToString([System.Globalization.CultureInfo]::InvariantCulture) + '% ' + $photo.FocusY.ToString([System.Globalization.CultureInfo]::InvariantCulture) + '%'
    $responsive = if ($photo.Srcset) { ' srcset="' + $photo.Srcset + '" sizes="(max-width: 980px) 45vw, 25vw"' } else { '' }
    $card = '<a class="photo-explore__card" data-cover-id="' + [System.Net.WebUtility]::HtmlEncode($photo.Id) + '" data-explore-action="tag" data-tag="' + $name + '" data-title="' + $title + '" href="travel?q=' + [uri]::EscapeDataString($tag) + '">' +
        '<img src="' + $photo.Thumb + '"' + $responsive + ' alt="' + $alt + '" width="' + $photo.Width + '" height="' + $photo.Height + '" loading="lazy" decoding="async" style="object-position:' + $focus + '">' +
        '<span class="photo-explore__caption"><strong>' + $title + '</strong><span><span>' + $photoContext + '</span></span></span></a>'
    $exploreFallback.Add(($card -replace 'href="[^"]+"', ('href="' + $photo.Trip + '#' + $photo.Section + '"')))
    $card
})

$eventPages = @('house', 'prewed')
$modularJournalSlugs = @($journalManifest | Where-Object { $_.contentOnly } | ForEach-Object { $_.slug })
$pages = @(
    Get-ChildItem -LiteralPath $root -Filter *.html |
        Where-Object { $modularJournalSlugs -notcontains $_.BaseName } |
        ForEach-Object {
            [pscustomobject]@{ Name = $_.Name; FullName = $_.FullName; IsJournalFragment = $false; Journal = $null }
        }
)
foreach ($journal in $journalManifest) {
    $journalSource = Join-Path $root $journal.source
    if (-not (Test-Path -LiteralPath $journalSource)) { throw "Missing journal source for $($journal.slug): $journalSource" }
    if ($journal.contentOnly) {
        $pages += [pscustomobject]@{
            Name = "$($journal.slug).html"
            FullName = $journalSource
            IsJournalFragment = $true
            Journal = $journal
        }
    }
}

foreach ($page in $pages) {
    $html = Read-SourceText $page.FullName
    $slug = if ($page.IsJournalFragment) { $page.Journal.slug } else { [IO.Path]::GetFileNameWithoutExtension($page.Name) }
    if ($page.IsJournalFragment) {
        $title = $page.Journal.title
        $description = $page.Journal.description
        # Modular journals default to the complete compact journal contract.
        # Manifest classes may extend it, but cannot accidentally omit the
        # hero, masonry, mobile caption, or horizontal-gallery scopes.
        $requiredJournalClasses = @('homepage', 'travel-journal', 'travel-journal--compact', 'guangzhou-journal')
        $manifestJournalClasses = if ($page.Journal.mainClass) { @($page.Journal.mainClass -split '\s+' | Where-Object { $_ }) } else { @() }
        $journalClasses = @($requiredJournalClasses + $manifestJournalClasses | Select-Object -Unique)
        $mainClass = ' class="' + ($journalClasses -join ' ') + '"'
        $main = '<div id="main"' + $mainClass + '>' + $html.Trim() + '</div>'
    } else {
        $titleMatch = [regex]::Match($html, '(?is)<title>(.*?)</title>')
        $descriptionMatch = [regex]::Match($html, '(?is)<meta\s+name="description"\s+content="(.*?)"')
        $title = if ($titleMatch.Success) { [System.Net.WebUtility]::HtmlDecode($titleMatch.Groups[1].Value.Trim()) } else { "Nicholas Wan" }
        $description = if ($descriptionMatch.Success) { $descriptionMatch.Groups[1].Value.Trim() } else { "Nicholas Wan's personal website." }

        $mainStart = $html.IndexOf('<div id="main"')
        $footerStart = $html.IndexOf('<footer id="footer">')
        if ($mainStart -lt 0 -or $footerStart -lt 0) {
            Write-Warning "Skipping $($page.Name): could not find main/footer boundaries."
            continue
        }
        $main = $html.Substring($mainStart, $footerStart - $mainStart).Trim()
    }
    if ($slug -eq 'projects') {
        $main = Replace-Marker $main 'data-module="./assets/js/projects-finance.js"' ("data-module=`"$(Get-AssetRef 'assets/js/projects-finance.js')`"") $slug
        $main = Replace-Marker $main 'data-module="./assets/js/projects-clear.js"' ("data-module=`"$(Get-AssetRef 'assets/js/projects-clear.js')`"") $slug
        $main = Replace-Marker $main 'data-module="./assets/js/projects-shots.js"' ("data-module=`"$(Get-AssetRef 'assets/js/projects-shots.js')`"") $slug
        $main = Replace-Marker $main 'data-module="./assets/js/projects-packing.js"' ("data-module=`"$(Get-AssetRef 'assets/js/projects-packing.js')`"") $slug
        $main = Replace-Marker $main 'data-style="./assets/css/projects-packing.css"' ("data-style=`"$(Get-AssetRef 'assets/css/projects-packing.css')`"") $slug
        # Travel Packing's laptop script is not a <script src>: the page sits at its 80 KB
        # JavaScript ceiling and only wide screens show the laptop. projects.js injects it
        # from this attribute's versioned URL.
        $main = Replace-Marker $main 'data-script="assets/js/projects-laptop.js"' ("data-script=`"$(Get-AssetRef 'assets/js/projects-laptop.js')`"") $slug
        # The companion devices (Finance's laptop, the bots' lock screens) load the same way.
        $main = Replace-Marker $main 'data-script="assets/js/projects-companions.js"' ("data-script=`"$(Get-AssetRef 'assets/js/projects-companions.js')`"") $slug
    }
    if ($slug -eq 'squash') { $main = Replace-Marker $main 'data-game="assets/js/hero-projects.js"' ("data-game=`"$(Get-AssetRef 'assets/js/hero-projects.js')`"") $slug
        $main = Replace-Marker $main 'data-duo="assets/js/squash-duo.js"' ("data-duo=`"$(Get-AssetRef 'assets/js/squash-duo.js')`"") $slug
        $main = Replace-Marker $main 'data-touch="assets/js/squash-touch.js"' ("data-touch=`"$(Get-AssetRef 'assets/js/squash-touch.js')`"") $slug
        $main = Replace-Marker $main 'data-replay="assets/js/squash-replay.js"' ("data-replay=`"$(Get-AssetRef 'assets/js/squash-replay.js')`"") $slug
        $main = Replace-Marker $main 'data-opening="assets/js/squash-opening.js"' ("data-opening=`"$(Get-AssetRef 'assets/js/squash-opening.js')`"") $slug
        $main = Replace-Marker $main 'data-how="assets/js/squash-tutorial.js"' ("data-how=`"$(Get-AssetRef 'assets/js/squash-tutorial.js')`"") $slug
        $main = Replace-Marker $main 'data-warmup="assets/audio/music/signal-pursuit.mp3"' ("data-warmup=`"$(Get-AssetRef 'assets/audio/music/signal-pursuit.mp3')`"") $slug
        $main = Replace-Marker $main 'data-lessons="assets/data/squash-lessons.json"' ("data-lessons=`"$(Get-AssetRef 'assets/data/squash-lessons.json')`"") $slug }
    if ($slug -eq 'travel') {
        $main = Replace-Marker $main '<!-- TRAVEL_SHORTCUTS -->' ((Read-SourceText (Join-Path $root 'partials/travel-shortcuts.html')).Trim()) $slug
        $main = Replace-Marker $main '<!-- TRAVEL_CHRONOLOGY -->' (Replace-Marker $travelChronologyHtml 'data-scenes="assets/data/travel-scenes.svg"' ("data-scenes=`"$(Get-AssetRef 'assets/data/travel-scenes.svg')`"") 'partials/travel-chronology.html') $slug
        # The photo search script is not a <script src> on the travel page: that
        # page sits at its 80 KB JavaScript ceiling, and the search is only
        # needed once a visitor focuses the field. An inline loader reads the
        # versioned URL from this attribute and injects the script on demand.
        $main = Replace-Marker $main 'data-search-script="assets/js/photo-search.js"' ("data-search-script=`"$(Get-AssetRef 'assets/js/photo-search.js')`"") $slug
        $main = Replace-Marker $main 'data-search-index="assets/data/photo-index.json"' ("data-search-index=`"$(Get-AssetRef 'assets/data/photo-index.json')`"") $slug
        $main = Replace-Marker $main 'data-map-script="assets/js/travel-map.js"' ("data-map-script=`"$(Get-AssetRef 'assets/js/travel-map.js')`"") $slug
        $main = Replace-Marker $main '<!-- PHOTO_EXPLORE_SEEDS -->' (($exploreCards -join "`n")) $slug
        $main = Replace-Marker $main '<!-- TRAVEL_SEED_BOOTSTRAP -->' ('<script>' + (Read-SourceText (Join-Path $root 'assets/js/travel-seeds.js')).Trim() + '</script>') $slug
        $main = Replace-Marker $main '<!-- PHOTO_EXPLORE_FALLBACK -->' ((($exploreFallback | Select-Object -First 4) -join "`n")) $slug
    }
    if ($journalBySlug.ContainsKey($slug)) {
        $title = $journalBySlug[$slug].title
        $description = $journalBySlug[$slug].description
    }

    $intro = ""
    if ($slug -eq "index") {
        $introStart = $html.IndexOf('<div id="intro">')
        $introEnd = $html.IndexOf('<a href="javascript:" id="return-to-top">')
        if ($introStart -ge 0 -and $introEnd -gt $introStart) {
            $intro = $html.Substring($introStart, $introEnd - $introStart).Trim()
        }
    }

    $main = Add-TravelNavigation $main $slug
    $main = Add-SectionIntro $main $slug
    $main = Add-GalleryPageHeading $main $slug
    $main = Add-PageNavigation $main $slug
    $main = Normalize-MissingJpegReferences $main (Join-Path $root "images")
    $intro = Normalize-MissingJpegReferences $intro (Join-Path $root "images")
    # Resolve the controlled WebP overlay before image inspection so responsive
    # variants follow the asset that the browser will actually receive.
    foreach ($mapping in $webpMap.GetEnumerator()) {
        $main = $main.Replace($mapping.Key, $mapping.Value)
        $intro = $intro.Replace($mapping.Key, $mapping.Value)
    }
    if ($tripOrder -contains $slug) { $main = Set-WideJournalTileSizes $main }
    $main = Add-ImagePerformanceAttributes $main (Join-Path $root "images") $sourceImageIndex ($tripOrder -contains $slug)
    $main = Add-GalleryAltText $main $slug
    # The place card loads on demand from this versioned URL (gallery.js), outside the 80 KB ceiling,
    # written on every journal's hero article, with or without a class (Japan, Australia).
    if ($tripOrder -contains $slug) { $main = ([regex]'<article\b[^>]*').Replace($main, "`$0 data-place-card=`"$(Get-AssetRef 'assets/js/place-card.js')`"", 1) }
    if ($slug -eq 'travel_2025_japan') { $main = ([regex]'<article\b[^>]*').Replace($main, "`$0 data-place-tags=`"$(Get-AssetRef 'assets/js/place-tag.js')`"", 1) }
    # Pinned map (16 Dec 2026): a journal with route data in journals/maps/ names the map script for
    # travel-nav.js, and the files that script fetches in turn: data | MapLibre script | MapLibre styles | map styles.
    if ($journalMapData.ContainsKey($slug)) {
        $mapFiles = @((Get-AssetRef "assets/data/maps/$slug.json"), "assets/vendor/maplibre-gl/maplibre-gl.js?v=$mapLibraryVersion", "assets/vendor/maplibre-gl/maplibre-gl.css?v=$mapLibraryVersion", (Get-AssetRef 'assets/css/journal-map.css')) -join '|'
        $main = ([regex]'<article\b[^>]*').Replace($main, "`$0 data-journal-map=`"$(Get-AssetRef 'assets/js/journal-map.js')`" data-map-files=`"$mapFiles`"", 1)
    }
    $main = Add-TripStats $main $slug
    $main = Add-RouteSummaries $main $slug
    if ($slug -eq 'travel') {
        # Native lazy loading may fetch every rail photo on slow connections.
        # Keep responsive sources inert until the visible presentation approaches.
        $main = [regex]::Replace($main, '<img\b[^>]*class="citc"[^>]*>', {
            param($m)
            $deferred = $m.Value -replace '\ssrc=', ' data-journal-src=' -replace '\ssrcset=', ' data-journal-srcset='
            return $deferred + '<noscript><style>img[data-journal-src]{display:none}</style>' + $m.Value + '</noscript>'
        })
    }

    $intro = Add-ImagePerformanceAttributes $intro (Join-Path $root "images") $sourceImageIndex
    # The autoplay attribute makes the browser download every animation at page
    # load even under preload="metadata". Rename it to data-autoplay so
    # gallery.js can start playback only near the viewport, and drop the
    # metadata preload: every animation carries a poster and explicit
    # dimensions, so nothing needs the file before playback begins.
    $main = [regex]::Replace($main, '(<video\b[^>]*?)\sautoplay\b', '$1 data-autoplay')
    $main = [regex]::Replace($main, '(<video\b[^>]*\bdata-autoplay\b[^>]*?)preload="metadata"', '$1preload="none"')
    # A poster attribute is fetched at page load regardless of preload="none",
    # so a long journal paid for every animation's still before the visitor
    # scrolled (USA/Canada: 37 posters, ~1.5 MB, over half its first load).
    # Move it to data-poster; gallery.js attaches the poster as each animation
    # nears the viewport, and travel-map.js reads either attribute.
    $main = [regex]::Replace($main, '<video\b[^>]*>', { param($m) if ($m.Value -match '\bdata-autoplay\b') { $m.Value -replace '\sposter="', ' data-poster="' } else { $m.Value } })
    # A <source src> still costs: WebKit froze the main thread 2-3 s after
    # load on USA/Canada's 37 animations, even under preload="none". Write it
    # as data-src; gallery.js attaches it with the poster (Nov 2026).
    $main = [regex]::Replace($main, '(?s)(<video\b[^>]*\bdata-autoplay\b[^>]*>)(.*?</video>)', { param($m) $m.Groups[1].Value + ($m.Groups[2].Value -replace '<source src="', '<source data-src="') })

    $bannerPreload = Get-BannerPreloadLink $main $slug
    # House and Pre-wedding are album pages (20 and 21 Dec 2026): their own menu, footer and scripts, no shared bar or main.js.
    $albumPage = @('house', 'prewed') -contains $slug

    $main = Convert-MainLandmark $main

    $navigation = $navigationTemplate
    $activePage = if ($eventPages -contains $slug) { 'personal' } elseif ($tripOrder -contains $slug) { 'travel' } elseif ($slug -eq 'squash') { 'projects' } else { $slug }
    $activeMarker = 'data-page="' + $activePage + '"'
    if ($navigation.Contains($activeMarker)) {
        # The empty mark after the active link carries the tab highlight, so a
        # page change can glide it to the new tab (custom.css "Page changes").
        # aria-current is "page" on the tab's own page, "true" on a journal or
        # event page inside that section (Nov 2026).
        $currentValue = if ($activePage -eq $slug) { 'page' } else { 'true' }
        $markedNavigation = [regex]::Replace($navigation, '(<li ' + [regex]::Escape($activeMarker) + ')>(<a\b)(.*?</a>)</li>', '$1 class="active">$2 aria-current="' + $currentValue + '"$3<span class="nav-active-mark" aria-hidden="true"></span></li>')
        if ($markedNavigation -eq $navigation) { throw "Could not add the nav-active-mark to the $activePage tab; check partials/site-navigation.html." }
        $navigation = $markedNavigation
    }
    $navigation = [regex]::Replace($navigation, '\sdata-page="[^"]+"', '')
    # The footer band's tab row (phones and tablets) marks the same tab the
    # same way, so its full-ink current tab needs no script (17 Nov 2026).
    $footer = $footerTemplate
    if ($footer.Contains($activeMarker)) {
        $footer = $footer.Replace($activeMarker, 'aria-current="' + $currentValue + '"')
    }
    $footer = [regex]::Replace($footer, '\sdata-page="[^"]+"', '')
    if ($tripOrder -contains $slug) {
        # Journals have no header above the bar: the strip's breadcrumb links back to Travel.
        $navigation = [regex]::Replace($navigation, '(?s)^\s*<header id="header">.*?</header>\s*', '')
    }
    if ($albumPage) {
        $navigation = ''
        $footer = ''
    } elseif ($eventPages -contains $slug) {
        $navigation = [regex]::Replace($navigation, '(?s)^\s*<header id="header">.*?</header>\s*', '')
        $navigation = '<div class="mobile-context-bar" aria-label="Event navigation"><a class="mobile-context-bar__back" href="personal#personal-year-2024">&#8592; Personal timeline</a></div>' + "`n" + $navigation
    }
    if ($slug -eq 'index') {
        $navigation = [regex]::Replace($navigation, '(?s)^\s*<header id="header">.*?</header>\s*', '')
    }

    $galleryPages = @("house", "prewed") + $tripOrder
    # gallery.js fetches its viewer from data-viewer after load (18 Dec 2026), outside the 80 KB ceiling.
    # Pre-wedding has its own close view in that place (22 Dec 2026).
    $viewerJs = if ($slug -eq 'prewed') { 'assets/js/prewed-lean.js' } else { 'assets/js/gallery-viewer.js' }
    $galleryScript = if ($galleryPages -contains $slug) { "<script src=`"$(Get-AssetRef 'assets/js/gallery.js')`" data-viewer=`"$(Get-AssetRef $viewerJs)`"></script>" } else { "" }
    # The closed book can show its cover and prepare the first spread before the
    # viewer competes for the connection. Keep the versioned script in one place.
    if ($slug -eq 'prewed') { $galleryScript = '<template id="album-gallery">' + $galleryScript + '</template>' }
    $travelNavScript = if ($tripOrder -contains $slug) { "<script src=`"$(Get-AssetRef 'assets/js/travel-nav.js')`"></script>" } else { "" }
    $travelDiscoveryScript = if ($slug -eq 'travel') { "<script src=`"$(Get-AssetRef 'assets/js/travel-discovery.js')`"></script>" } else { "" }
    $personalTimelineScript = if ($slug -eq 'personal') { "<script src=`"$(Get-AssetRef 'assets/js/personal-timeline.js')`"></script>" } else { "" }
    $scrambleRevealScript = if ($slug -eq 'index') { "<script src=`"$(Get-AssetRef 'assets/js/scramble-reveal.js')`"></script>" } else { "" }
    $projectsScript = if ($slug -eq 'projects') { "<script src=`"$(Get-AssetRef 'assets/js/projects.js')`"></script>" } else { "" }
    $anomalyPeekScript = if ($slug -eq 'work') { "<script src=`"$(Get-AssetRef 'assets/js/anomaly-peek.js')`"></script><script src=`"$(Get-AssetRef 'assets/js/internship-peek.js')`"></script><script src=`"$(Get-AssetRef 'assets/js/work-hunt.js')`"></script>" } else { "" }
    $gameScript = if ($slug -eq 'index') { "<script src=`"$(Get-AssetRef 'assets/js/game.js')`"></script>" } else { "" }
    $listingEffectsScript = if ($slug -eq 'travel') { "<script src=`"$(Get-AssetRef 'assets/js/listing-effects.js')`"></script>" } else { "" }
    $journalProgressScript = if ($tripOrder -contains $slug) { "<script src=`"$(Get-AssetRef 'assets/js/journal-progress.js')`"></script>" } else { "" }
    $canvasScript = if ($slug -eq 'index') { "<script src=`"$(Get-AssetRef 'assets/js/canvas-background.js')`" data-finds=`"$(Get-AssetRef 'assets/js/hero-finds.js')`" data-work=`"$(Get-AssetRef 'assets/js/hero-work.js')`" data-travel=`"$(Get-AssetRef 'assets/js/hero-travel.js')`" data-personal=`"$(Get-AssetRef 'assets/js/hero-personal.js')`"></script>" } else { "" }
    $travelNavigationScripts = if ($slug -eq 'travel') { "<script src=`"$(Get-AssetRef 'assets/js/travel-shortcuts.js')`"></script>`n    <script src=`"$(Get-AssetRef 'assets/js/travel-rail.js')`"></script>`n    <script data-effects=`"$(Get-AssetRef 'assets/js/travel-effects.js')`" src=`"$(Get-AssetRef 'assets/js/travel-chronology.js')`"></script>" } else { "" }
    $squashScript = if ($slug -eq 'squash') { "<script src=`"$(Get-AssetRef 'assets/js/squash.js')`"></script>" } else { "" }
    $optionalScripts = (@($gameScript, $listingEffectsScript, $journalProgressScript, $canvasScript, $galleryScript, $travelNavScript, $travelDiscoveryScript, $travelNavigationScripts, $personalTimelineScript, $scrambleRevealScript, $anomalyPeekScript, $projectsScript, $squashScript) | Where-Object { $_ }) -join "`n    "
    $bodyClass = if ($slug -eq 'prewed') { 'page-personal page-event album-prewed' } elseif ($albumPage) { 'page-personal page-event album-residence' } elseif ($slug -eq 'index') { 'is-preload page-home' } elseif ($eventPages -contains $slug) { 'is-preload page-personal page-event' } elseif ($tripOrder -contains $slug) { 'page-travel-journal' } elseif ($slug -eq 'squash') { 'page-squash' } elseif ($slug -eq 'projects') { 'is-preload page-experience page-projects' } elseif ($slug -eq 'work') { 'is-preload page-experience' } elseif ($activePage -eq 'personal') { 'is-preload page-personal' } else { 'is-preload' }
    $routeStylesheets = @()
    if ($slug -eq 'index') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/home.css')`" />" }
    if ($slug -eq 'travel') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/travel-map-page.css')`" />" }
    if ($slug -eq 'travel') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/travel-search.css')`" />"; $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/travel-navigation.css')`" />" }
    # gallery.css first: its rules came before every journal rule in custom.css.
    if ($galleryPages -contains $slug) { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/gallery.css')`" />" }
    if ($tripOrder -contains $slug) { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/travel-journal.css')`" />" }
    if ($slug -eq 'travel_2025_japan') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/place-tag.css')`" />" }
    # The tinted page and day seals: only the journals whose theme asks for either.
    if ($page.IsJournalFragment -and ($page.Journal.theme.surface -or $page.Journal.theme.seal)) { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/journal-paper.css')`" />" }
    if ($slug -eq 'work') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/experience-page.css')`" /><link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/internship-peek.css')`" /><link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/work-hunt.css')`" />" }
    # Projects speaks the Work page's case-study cards, so it takes Work's bundle and adds its own.
    if ($slug -eq 'projects') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/projects.css')`" />" }
    if ($slug -eq 'squash') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/squash.css')`" />" }
    if ($slug -eq 'personal') { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/personal-page.css')`" />" }
    if ($albumPage) { $routeStylesheets += "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef $(if ($slug -eq 'prewed') { 'assets/css/prewed.css' } else { 'assets/css/residence.css' }))`" />" }
    $routeStylesheetMarkup = $routeStylesheets -join "`n"
    # House carries its own small base at the top of the album-residence bundle (20 Dec 2026): of the 81 KB in the
    # three shared sheets it used about 7 KB, and they were 15 of its 33 KB of gzipped HTML on a cold phone load.
    $sharedStylesheetMarkup = if ($albumPage) { '' } else { @("    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/icons.css')`" />", "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/main.css')`" />", "    <link rel=`"stylesheet`" href=`"$(Get-AssetRef 'assets/css/custom.css')`" />") -join "`n" }
    # Wider screens show the timeline at the first screen's edge, so they fetch its scenes
    # beside the CSS, as when they were inline; phones fetch them later (travel-chronology.js).
    # An inline fetch the script reuses, not a preload: WebKit never matched the as=fetch
    # preload to the script's fetch and downloaded the file twice (15 Nov 2026). The catch is a side branch: the
    # stored promise still rejects for the script, but an early failure is not reported as unhandled.
    if ($slug -eq 'travel') { $routeStylesheetMarkup += "`n    <script>matchMedia('(min-width: 737px)').matches&&(self.scenes=fetch('$(Get-AssetRef 'assets/data/travel-scenes.svg')',{priority:'low'})).catch(()=>{})</script>" }
    # The professional pages opt out of a share-preview image (owner decision,
    # Jul 2026): scrapers show a text-only card rather than the travel default.
    # Projects has its own picture of the four demos instead (owner, 14 Nov 2026: "Yes, add it").
    $shareImageMeta = if ($slug -eq 'work') { '' } else { "    <meta property=`"og:image`" content=`"__OGIMAGE__`" />`n    <meta name=`"twitter:card`" content=`"summary_large_image`" />" }
    $cardTitle = if ($albumCards[$slug]) { $albumCards[$slug].Title } else { $title }
    $cardDescription = if ($albumCards[$slug]) { $albumCards[$slug].Description } else { $description }
    $introLine = if ($intro) { "    $intro" } else { "" }
    $canvasMarkup = if ($slug -eq 'index') { '    <canvas id="nokey" width="800" height="800" aria-hidden="true"></canvas>' } else { '' }
    $bodyFontPreloadPages = @('work', '404')
    # The trip strip, dates and stats use 700. Let desktop hover captions
    # request Raleway through CSS so phones don't download it unnecessarily.
    $displayWeight = if ($page.IsJournalFragment) { '700' } else { '900' }
    $preloadMarkup = '    <link rel="preload" href="assets/fonts/source-sans-pro-{0}-latin.woff2" as="font" type="font/woff2" crossorigin />' -f $displayWeight
    # Nov 2026: only pages whose first screen is body text preload Merriweather.
    # On the homepage it starts ~1400px down; on the photo-led pages (journals,
    # Travel, Personal, House, Prewed) the 44 KB font shared the slow link with
    # the CSS and banner, and dropping it cut phone LCP by 0.2-0.4 s on slow 4G.
    # Swapping in later rewrapped the Silicon Valley lede and pushed its banner
    # 25px down (CLS 0.056); the size-adjusted "Merriweather Fallback" in
    # main.css keeps the pre-swap lines in step.
    if ($bodyFontPreloadPages -contains $slug) { $preloadMarkup += "`n" + '    <link rel="preload" href="assets/fonts/merriweather-300-latin.woff2" as="font" type="font/woff2" crossorigin />' }
    if ($bannerPreload) { $preloadMarkup += "`n" + $bannerPreload }
    # House sets its title in Libre Caslon and needs no Source Sans 900 on the first screen.
    if ($albumPage) { $preloadMarkup = if ($slug -eq 'prewed') { $bannerPreload } else { Get-AlbumPreloads $main } }
    # The compact menu should be ready with the first screen. Reuse the footer script.
    if ($slug -eq 'travel') { $preloadMarkup += "`n    <link rel=`"preload`" as=`"script`" href=`"$(Get-AssetRef 'assets/js/main.js')`" media=`"(max-width: 980px)`" />" }
    # Apply approved Travel geometry before first paint, not after its runtime downloads.
    $travelLayoutBootstrap = if ($slug -eq 'travel') { "    <script>document.documentElement.classList.add('travel-timeline','travel-phone-rail');</script>" } else { '' }
    # Speculation Rules (15 Nov 2026): Chromium fetches a site page's HTML on hover
    # (about 200 ms before the click) or pointerdown, so the click skips the
    # document round trip; slow-4G phones paint about 0.1-0.18 s sooner. Pages only:
    # paths with a dot (images, assets, .html, the manifest), downloads and new tabs
    # are left out. Inline JSON, so it costs no per-page JavaScript budget.
    # Last in <body>, not in <head>: in the head, WebKit crashed on click-navigating
    # into Travel (with its parse-time photo-seeds script) and grew a Personal
    # card by 32px (15 Nov 2026).
    # Opening the mobile menu signals interest in the other four tabs. Only
    # fetch their HTML while the sheet is open. The rest stay moderate.
    $speculationRules = '    <script type="speculationrules">{"prefetch":[{"where":{"selector_matches":"body.is-navPanel-visible #navPanel .links a:not([aria-current])"},"eagerness":"eager"},{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/*.*"}},{"not":{"selector_matches":"[download],[target=_blank]"}}]},"eagerness":"moderate"}]}</script>'
    # Long journals paint sooner when parsing waits for their grid CSS.
    # Other pages can parse the body while styles are still downloading.
    $earlyScript = $lateScript = ''
    if ($tripOrder -contains $slug) { $lateScript = "    <script>$pageTransitionsJs</script>" }
    else { $earlyScript = "    <script>$pageTransitionsJs</script>" }
    # The game lived on the homepage until 25 Dec 2026. Shared links to it (/#squash, /index#squash) go to its page.
    if ($slug -eq 'index') { $earlyScript = "    <script>if(location.hash==='#squash'){document.documentElement.style.visibility='hidden';location.replace('squash')}</script>`n" + $earlyScript }
    # Work carries the dark band's state from the top study (15 Dec 2026) on <html>, read by work-hunt.css.
    # data-r4 and data-head="title" (15 Dec 2026, round 12): the job title as the headline, the result under it.
    # data-r5 (15 Dec 2026, research round): the project label, findings under each step, the second card's result under its name.
    $htmlAttributes = if ($slug -eq 'work') { ' data-top="band" data-t2 data-r2 data-r3 data-r4 data-r5 data-head="title"' } else { '' }
    $themeColor = '#11807d'
    # House is a dark page since 20 Dec 2026 (direction F): the phone browser bar takes its warm black, not the site teal.
    if ($albumPage) { $themeColor = '#1b140e' }
    # Pre-wedding (21 Dec 2026, the turning book): the table's warm grey.
    if ($slug -eq 'prewed') { $themeColor = '#e7e3dc' }
    # Squash (25 Dec 2026): the near-black of its page.
    if ($slug -eq 'squash') { $themeColor = '#020912' }
    # Played on a phone, it uses the whole screen and keeps clear of the notch itself (squash.css, squash-touch.js).
    $viewportFit = if ($slug -eq 'squash') { ', viewport-fit=cover' } else { '' }
    if ($page.IsJournalFragment) {
        $theme = $page.Journal.theme
        if ($theme.scene -cnotmatch '^[a-z][a-z0-9-]+$' -or $theme.tone -cnotin @('light','dark') -or $theme.lettering -cnotin @('serif','book','italic','sans')) {
            throw "Set the scene, tone and lettering for $slug in journals/manifest.json."
        }
        foreach ($color in @($theme.paper, $theme.ink, $theme.accent, $theme.light)) {
            if ($color -notmatch '^#[a-f0-9]{6}$') { throw "Invalid journal colour for $slug." }
        }
        $themeColor = $theme.accent
        $htmlAttributes = ' data-scene="{0}" data-tone="{1}" data-lettering="{2}" style="--paper:{3};--ink:{4};--accent:{5};--light:{6}"' -f $theme.scene, $theme.tone, $theme.lettering, $theme.paper, $theme.ink, $theme.accent, $theme.light
        # Optional (16 Dec 2026, Chengdu & Zhangjiajie): "surface" tints the reading page (white otherwise)
        # and "seal" stamps each day's date with its number in that script (zh only).
        if ($theme.surface) {
            if ($theme.surface -notmatch '^#[a-f0-9]{6}$') { throw "Invalid journal surface colour for $slug." }
            $htmlAttributes = $htmlAttributes.Replace(' style="', ' data-surface style="--surface:' + $theme.surface + ';')
        }
        if ($theme.seal) {
            if ($theme.seal -cne 'zh') { throw "Unknown day seal for $slug (only zh)." }
            $htmlAttributes = $htmlAttributes.Replace(' style="', ' data-seal="zh" style="')
        }
    }
    # The album page keeps British spelling for hyphenation, its own return-to-top drawing and no fade-in or main.js.
    $htmlLang = if ($slug -eq 'house') { 'en-GB' } else { 'en' }
    # The book's page ends with its own way back and "Back to top" (no floating button).
    $returnToTop = if ($slug -eq 'prewed') { '' } elseif ($albumPage) { '    <a href="#top" id="return-to-top" aria-label="Back to top"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10.5 8 5.5l5 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></a>' } else { '    <a href="#" id="return-to-top" aria-label="Return to top"><i class="icon fa-chevron-up"></i></a>' }
    $wrapperClass = if ($albumPage) { '' } else { ' class="fade-in"' }
    $mainScript = if ($albumPage) { '' } else { "    <script src=`"$(Get-AssetRef 'assets/js/main.js')`"></script>" }
    $template = @"
<!DOCTYPE HTML>
<html lang="$htmlLang"$htmlAttributes>
<head>
    <title>$title</title>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0$viewportFit" />
$travelLayoutBootstrap
$earlyScript
    <meta name="description" content="$description" />
    <meta name="theme-color" content="$themeColor" />
    <link rel="canonical" href="__CANONICAL__" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="$cardTitle" />
    <meta property="og:description" content="$cardDescription" />
    <meta property="og:url" content="__CANONICAL__" />
$shareImageMeta
$preloadMarkup
$sharedStylesheetMarkup
$routeStylesheetMarkup
    <noscript><link rel="stylesheet" href="$(Get-AssetRef 'assets/css/noscript.css')" /></noscript>
    <link rel="shortcut icon" type="image/png" href="images/favicon.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="images/apple-touch-icon.png" />
    <link rel="manifest" href="site.webmanifest" />
$lateScript
</head>
<body class="$bodyClass">
$canvasMarkup
$introLine
$returnToTop
    <div id="wrapper"$wrapperClass>
$navigation
        $main
$footer
    </div>
$mainScript
$optionalScripts
$speculationRules
</body>
</html>
"@

    $canonical = if ($slug -eq "index") { "https://nicholaswan.me/" } else { "https://nicholaswan.me/$slug" }
    $template = $template.Replace('__CANONICAL__', $canonical)
    $ogImage = if ($ogImages.ContainsKey($slug)) { $ogImages[$slug] } else { $defaultOgImage }
    $template = $template.Replace('__OGIMAGE__', "https://nicholaswan.me/$ogImage")
    # A custom 404 is served at the missing URL, including nested paths.
    # Keep fragment links local, but resolve assets and recovery links at root.
    if ($slug -eq '404') {
        $template = [regex]::Replace($template, '(\b(?:src|href)=")(?![a-zA-Z][a-zA-Z0-9+.-]*:|/|#)([^"]+)', '$1/$2')
    }
    # Inline every stylesheet (14 Dec 2026): a cold phone visit painted a round
    # trip sooner (Home 1012 to 644 ms, Work 1228 to 708 ms in the 13 Dec trial),
    # and a prefetched page now arrives with its styles. The .css files still
    # ship: noscript.css stays a link, projects-packing.css loads on demand, and
    # verify.ps1 checks each inline copy against its file. Done after the 404
    # rewrite so that only touches real attributes.
    $cssPrefix = if ($slug -eq '404') { '/' } else { '' }
    foreach ($styleLink in $stylesheetLinkPattern.Matches($template)) {
        $template = $template.Replace($styleLink.Value, (Get-InlineStyle $styleLink.Groups[1].Value $cssPrefix))
    }
    if ($template -match '(?<!<noscript>)<link rel="stylesheet"') { throw "$($page.Name) kept a render-blocking stylesheet link." }
    Write-Utf8 (Join-Path $out $page.Name) $template
}

if ($imageDimensionCacheDirty) {
    New-Item -ItemType Directory -Path (Split-Path $imageDimensionCachePath -Parent) -Force | Out-Null
    $cacheJson = @($imageDimensionCache.Values | Sort-Object Path) | ConvertTo-Json -Depth 3
    Write-Utf8 $imageDimensionCachePath $cacheJson
}

New-Item -ItemType Directory -Path (Join-Path $out "assets\css") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $out "assets\js") -Force | Out-Null
foreach ($file in $runtimeCssText.Keys) {
    Write-Utf8 (Join-Path $out "assets\css\$file") $runtimeCssText[$file]
}
# Bundle contents were computed before page generation so the pages could
# reference their content hashes; write those exact strings out here.
Write-Utf8 (Join-Path $out 'assets\css\custom.css') $sharedCustomCss
foreach ($bundle in $routeCssBundles.Keys) {
    Write-Utf8 (Join-Path $out "assets\css\$bundle") $routeCssBundles[$bundle]
}
Write-Utf8 (Join-Path $out 'assets\js\main.js') $sharedMainJs
Write-Utf8 (Join-Path $out 'assets\js\canvas-background.js') $canvasJs
foreach ($file in $runtimeJs) {
    Write-Utf8 (Join-Path $out "assets\js\$file") $runtimeJsText[$file]
}
Write-Utf8 (Join-Path $out 'version.json') (ConvertTo-Json -InputObject @{ version = $squashVersion } -Compress)
New-Item -ItemType Directory -Path (Join-Path $out "assets\data") -Force | Out-Null
Write-Utf8 (Join-Path $out 'assets\data\photo-index.json') $photoIndexJson
Write-Utf8 (Join-Path $out 'assets\data\travel-scenes.svg') $travelScenesSvg
Write-Utf8 (Join-Path $out 'assets\data\squash-lessons.json') $squashLessonsJson
if ($journalMapData.Count) {
    New-Item -ItemType Directory -Path (Join-Path $out 'assets\data\maps') -Force | Out-Null
    foreach ($mapSlug in $journalMapData.Keys) { Write-Utf8 (Join-Path $out "assets\data\maps\$mapSlug.json") $journalMapData[$mapSlug] }
    New-Item -ItemType Directory -Path (Join-Path $out 'assets\vendor\maplibre-gl') -Force | Out-Null
    foreach ($file in @('maplibre-gl.js', 'maplibre-gl.css', 'LICENSE.txt')) {
        Copy-Item -LiteralPath (Join-Path $root "vendor\maplibre-gl\$file") -Destination (Join-Path $out "assets\vendor\maplibre-gl\$file") -Force
    }
}
Sync-Directory (Join-Path $root "assets\fonts") (Join-Path $out "assets\fonts")
Sync-Directory (Join-Path $root "assets\icons") (Join-Path $out "assets\icons")
# The squash marker's clips (25 Dec 2026), fetched one by one by hero-projects.js in a match with the sound on.
Sync-Directory (Join-Path $root "assets\audio") (Join-Path $out "assets\audio")
# Copied before the image scan so the manifest's icon references get published.
Write-Utf8 (Join-Path $out "site.webmanifest") (Read-SourceText (Join-Path $root "site.webmanifest"))
Copy-ReferencedImages $out (Join-Path $root "images") $(if (Test-Path -LiteralPath $webpSource) { $webpSource } else { $null }) $sourceImageIndex
Write-Utf8 (Join-Path $out "CNAME") (Read-SourceText (Join-Path $root "CNAME"))
Write-Utf8 (Join-Path $out "robots.txt") (Read-SourceText (Join-Path $root "robots.txt"))
# Retain existing Work bookmarks, including links to individual case studies.
Write-Utf8 (Join-Path $out "experience.html") (Read-SourceText (Join-Path $root "partials/experience-redirect.html"))
# Preserve both /skills and /skills.html without publishing the archived page.
Write-Utf8 (Join-Path $out "skills.html") (Read-SourceText (Join-Path $root "partials/skills-redirect.html"))
Write-Utf8 (Join-Path $out "sitemap.xml") (Read-SourceText (Join-Path $root "sitemap.xml"))
# Chromium requests /favicon.ico on every page regardless of the declared PNG icon.
Copy-Item -LiteralPath (Join-Path $root "favicon.ico") -Destination (Join-Path $out "favicon.ico")

# The game catalog reads the published journals, index and image variants.
& (Join-Path $PSScriptRoot 'photo-detective.ps1') -Root $root -Destination $out
Write-Output "Built $($pages.Count) pages and Photo Detective into $out"
