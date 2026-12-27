$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
. (Join-Path $PSScriptRoot 'common.ps1')
$dist = Join-Path $root "dist"

# CSS string continuations and licence comments can contain significant leading spaces.
$cssLiteral = '/*! keep */ .example { content: "one\
  two /* literal */"; }'
if ((Remove-CssComments ("  /* omit */" + $cssLiteral)).Trim() -cne $cssLiteral) {
    throw 'Published CSS must preserve licence comments and quoted values across line breaks.'
}

$journalManifestPath = Join-Path $root 'journals\manifest.json'
$journalPartialPath = Join-Path $root 'partials\travel-journal.html'
$journalStarterPath = Join-Path $root 'journals\_template.html'

# Most checks join several pins with -or and throw one sentence for all of them, so a
# failure did not say which pin broke. This trap finds the failing if statement in this
# file's syntax tree, re-runs each of its -or clauses and names the ones that failed, with
# the line (26 Nov 2026). It runs only after a failure, so passing runs cost nothing.
# Clauses read script-scope variables (loop variables keep the failing iteration's value);
# one that reads a function's locals may report as failed when it did not.
function Get-FailedPins([int]$Line) {
    $tokens = $null
    $parseErrors = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseFile($PSCommandPath, [ref]$tokens, [ref]$parseErrors)
    $best = $null
    foreach ($node in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.IfStatementAst] }, $true)) {
        if ($node.Extent.StartLineNumber -gt $Line -or $node.Extent.EndLineNumber -lt $Line) { continue }
        if (-not $best -or $node.Extent.Text.Length -lt $best.Extent.Text.Length) { $best = $node }
    }
    if (-not $best) { return '' }
    $clause = $null
    foreach ($pair in $best.Clauses) {
        if ($pair.Item2.Extent.StartLineNumber -le $Line -and $pair.Item2.Extent.EndLineNumber -ge $Line) { $clause = $pair }
    }
    if (-not $clause) { return '' }
    $expr = $clause.Item1
    if ($expr -is [System.Management.Automation.Language.PipelineAst] -and $expr.PipelineElements.Count -eq 1 -and $expr.PipelineElements[0] -is [System.Management.Automation.Language.CommandExpressionAst]) {
        $expr = $expr.PipelineElements[0].Expression
    }
    $parts = New-Object System.Collections.ArrayList
    $pending = New-Object System.Collections.Stack
    $pending.Push($expr)
    while ($pending.Count) {
        $part = $pending.Pop()
        if ($part -is [System.Management.Automation.Language.BinaryExpressionAst] -and $part.Operator -eq [System.Management.Automation.Language.TokenKind]::Or) {
            $pending.Push($part.Right)
            $pending.Push($part.Left)
        } else { [void]$parts.Add($part.Extent.Text) }
    }
    if ($parts.Count -lt 2) { return "line $Line" }
    $failed = New-Object System.Collections.ArrayList
    foreach ($text in $parts) {
        $hit = $true
        try { $hit = [bool](& ([scriptblock]::Create($text))) } catch { $hit = $true }
        if ($hit) { [void]$failed.Add($(if ($text.Length -gt 240) { $text.Substring(0, 240) + '...' } else { $text })) }
    }
    if (-not $failed.Count) { return "line $Line" }
    return "line $Line, failed: " + ($failed -join ' | ')
}
trap {
    $failure = $_
    if ($failure.InvocationInfo -and $failure.InvocationInfo.ScriptName -eq $PSCommandPath -and $failure.Exception -is [System.Management.Automation.RuntimeException]) {
        $where = ''
        try { $where = Get-FailedPins $failure.InvocationInfo.ScriptLineNumber } catch { $where = '' }
        if ($where) { throw ($failure.Exception.Message + " (verify.ps1 $where)") }
    }
    break
}

# Cache versions are content hashes, so verification recomputes them from the
# shipped bytes rather than restating a number. A hand-kept literal here could
# only ever agree with whatever the build emitted, which is exactly why the
# previous stale-bundle drift passed verification.
# Memoised: pages ask for the same few assets about 150 times, and dist does not
# change while verify runs (26 Nov 2026).
$script:distAssetRefs = @{}
function Get-DistAssetRef([string]$RelativePath) {
    $cached = $script:distAssetRefs[$RelativePath]
    if ($cached) { return $cached }
    $path = Join-Path $dist ($RelativePath -replace '/', '\')
    if (-not (Test-Path -LiteralPath $path)) { throw "Versioned asset is missing from dist: $RelativePath" }
    $ref = "$RelativePath`?v=$(Get-ContentVersion (Get-Content -LiteralPath $path -Raw -Encoding UTF8))"
    $script:distAssetRefs[$RelativePath] = $ref
    return $ref
}

# Per-photo existence checks without Join-Path/Test-Path, which cost about 0.8 s
# over the ~2,500 photo-index checks (26 Nov 2026). Like Test-Path, a folder counts.
$distPrefix = $dist.TrimEnd('\') + '\'
function Test-DistPath([string]$RelativePath) {
    $target = $distPrefix + $RelativePath.TrimStart('\')
    return [IO.File]::Exists($target) -or [IO.Directory]::Exists($target)
}

# The atlas checks read the same ten journal pages about 140 times.
$script:distPageText = @{}
function Read-DistPage([string]$Path) {
    $text = $script:distPageText[$Path]
    if ($null -eq $text) {
        $text = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
        $script:distPageText[$Path] = $text
    }
    return $text
}

# Recomputing hashes from dist made the standalone verify task self-consistent
# with a STALE dist: markup and asset drift together, so a forgotten rebuild
# passed. For the byte-copied runtime assets, source is the truth verify can
# check against -- dist differing from source means dist predates the change.
function Assert-DistMatchesSource([string]$RelativePath) {
    $distPath = Join-Path $dist ($RelativePath -replace '/', '\')
    $sourcePath = Join-Path $root ($RelativePath -replace '/', '\')
    if (-not (Test-Path -LiteralPath $distPath)) { throw "Runtime asset missing from dist: $RelativePath" }
    $distContent = (Get-Content -LiteralPath $distPath -Raw -Encoding UTF8).Replace("`r`n", "`n")
    $sourceContent = (Get-Content -LiteralPath $sourcePath -Raw -Encoding UTF8).Replace("`r`n", "`n")
    if ($RelativePath -like '*.css') { $sourceContent = Remove-CssComments $sourceContent }
    if ($RelativePath -like '*.js') { $sourceContent = Remove-JsCommentLines $sourceContent }
    if ($distContent -ne $sourceContent) { throw "dist is stale: $RelativePath differs from its source. Rebuild with tools/site.ps1 build." }
}

# Non-fatal early warning. Budgets stay hard ceilings, but a file creeping toward
# one should surface in a *green* build so the pressure is visible before it
# becomes a red deploy. Writes to the warning stream (CI logs it; exit stays 0),
# so "red" only ever means an actual breach.
$script:BudgetWarnRatio = 0.9
function Warn-BudgetHeadroom([string]$Label, [long]$Size, [long]$Limit) {
    if ($Limit -le 0 -or $Size -le [long]($Limit * $script:BudgetWarnRatio)) { return }
    $pct = [math]::Round($Size / $Limit * 100, 1)
    Write-Warning "Budget headroom low: $Label at $pct% ($Size of $Limit bytes)."
}

function Assert-FileSizeBudget([string]$RelativePath, [int]$MaximumKB) {
    $path = Join-Path $dist $RelativePath
    if (-not (Test-Path -LiteralPath $path)) { throw "Performance budget target is missing: $RelativePath" }
    $size = (Get-Item -LiteralPath $path).Length
    $limit = $MaximumKB * 1KB
    if ($size -gt $limit) {
        throw "$RelativePath exceeds its $MaximumKB KB performance budget ($([math]::Round($size / 1KB, 1)) KB)."
    }
    Warn-BudgetHeadroom $RelativePath $size $limit
}

# Bytes of a JavaScript file with its comments left out, for the per-page ceiling
# only (17 Nov 2026; per-file budgets still read raw size). Line-based and
# conservative so it never strips code: it drops whole lines whose first
# non-blank text is //, and /* ... */ blocks whose /* starts a line (code after
# the closing */ on its line is kept). Trailing comments after code stay counted,
# and // inside strings, regexes or URLs is never at a line start in code. The
# one gap: a multi-line string or template literal with a line starting // or /*
# would be under-counted; the only one (17 Nov 2026) is a CSS comment in the style
# template of projects-laptop.js, which loads outside this ceiling.
$script:JsCodeBytesCache = @{}
function Get-JsCodeBytes([string]$Path) {
    if ($script:JsCodeBytesCache.ContainsKey($Path)) { return $script:JsCodeBytesCache[$Path] }
    $utf8 = New-Object System.Text.UTF8Encoding $false
    $text = [IO.File]::ReadAllText($Path, $utf8)
    $removed = 0
    $inBlock = $false
    foreach ($line in [regex]::Split($text, '(?<=\n)')) {
        if ($line.Length -eq 0) { continue }
        $trimmed = $line.TrimStart()
        if (-not $inBlock) {
            if ($trimmed.StartsWith('//')) { $removed += $utf8.GetByteCount($line); continue }
            if (-not $trimmed.StartsWith('/*')) { continue }
            $inBlock = $true
        }
        $from = 0
        if ($trimmed.StartsWith('/*')) { $from = $line.IndexOf('/*') + 2 }
        $close = $line.IndexOf('*/', $from)
        if ($close -lt 0) { $removed += $utf8.GetByteCount($line); continue }
        $inBlock = $false
        $rest = $line.Substring($close + 2)
        if ($rest.Trim().Length -eq 0) { $removed += $utf8.GetByteCount($line) }
        else { $removed += $utf8.GetByteCount($line.Substring(0, $close + 2)) }
    }
    $bytes = (Get-Item -LiteralPath $Path).Length - $removed
    $script:JsCodeBytesCache[$Path] = $bytes
    return $bytes
}

if (-not (Test-Path -LiteralPath $dist)) { throw "Missing dist directory. Run tools/site.ps1 build first." }

# PowerShell sources stay ASCII. They have no BOM, so Windows PowerShell 5.1 reads
# them in the ANSI codepage and any other character turns to mojibake (a pinned
# middle dot failed the check that way, 31 Oct 2026). Write such characters by
# code point instead: [char]0xB7.
$latin1 = [Text.Encoding]::GetEncoding(28591)
foreach ($psSource in @((Join-Path $root 'tools\site.ps1')) + @(Get-ChildItem -LiteralPath (Join-Path $root 'tools\site') -Filter '*.ps1' -File | ForEach-Object { $_.FullName })) {
    $psText = [IO.File]::ReadAllText($psSource, $latin1)
    $nonAscii = [regex]::Match($psText, '[^\x00-\x7F]')
    if ($nonAscii.Success) {
        $psLine = $psText.Substring(0, $nonAscii.Index).Split("`n").Count
        throw "$($psSource.Substring($root.Length + 1)) line $psLine holds a non-ASCII byte. Keep PowerShell sources ASCII; write other characters as [char]0x.."
    }
}

# The build reads every text source as LF (Read-SourceText), so a CRLF checkout
# no longer changes what ships, but the file still differs from what git stores.
# A warning, not a failure: the working tree is the owner's to renormalise.
# Only paths with the text attribute: a bare --eol reads all ~3,100 tracked files,
# photos included, to report on the ~220 text ones (2.4 s of a 7 s verify, 26 Nov 2026).
if (Get-Command git -ErrorAction SilentlyContinue) {
    $crSources = @(git -C $root ls-files --eol -- ':(attr:text)' | Where-Object { $_ -match '^\S+\s+w/(crlf|mixed)\s+attr/text\b' } | ForEach-Object { ($_ -split "`t", 2)[1] })
    if ($crSources.Count) { Write-Warning ("Tracked text sources hold CR line endings in this checkout (git stores LF): " + ($crSources -join ', ') + '. Convert them to LF; the build output is unaffected.') }
}
if (-not (Test-Path -LiteralPath $journalManifestPath) -or -not (Test-Path -LiteralPath $journalPartialPath) -or -not (Test-Path -LiteralPath $journalStarterPath)) { throw "Travel journal manifest, shared partial, or starter is missing." }
$journalManifestData = Get-Content -LiteralPath $journalManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$journalManifest = @($journalManifestData | Sort-Object order)
$journalPartial = Get-Content -LiteralPath $journalPartialPath -Raw -Encoding UTF8
$journalStarter = Get-Content -LiteralPath $journalStarterPath -Raw -Encoding UTF8
if ($journalManifest.Count -ne 10 -or ($journalManifest.slug | Select-Object -Unique).Count -ne $journalManifest.Count) { throw "Travel journal manifest must contain ten unique journal slugs." }
foreach ($partialToken in @('{{MAIN_ATTRIBUTES}}', '{{TRIP_NAVIGATION}}', '{{JOURNAL_CONTENT}}', '{{TRIP_PAGINATION}}')) {
    if ($journalPartial -notmatch [regex]::Escape($partialToken)) { throw "Shared travel journal partial is missing token: $partialToken" }
}
if ($journalPartial -notmatch 'data-journal-template="v2"') { throw "Shared travel journal shell must expose its versioned layout contract." }
if ($journalStarter -notmatch 'travel-journal__hero-image guangzhou-journal__hero-image' -or $journalStarter -notmatch 'travel-journal__route guangzhou-day__route guangzhou-day__route--collapsible' -or $journalStarter -notmatch 'travel-gallery travel-gallery--compact masonry mason4' -or $journalStarter -notmatch 'travel-gallery__item--tall[^\"]*guangzhou-gallery__brick--tall' -or $journalStarter -notmatch '--hero-focus-x:' -or $journalStarter -notmatch '--focus-x:') { throw "Travel journal starter must demonstrate the responsive hero, collapsible route, compact gallery, tall collage, and focal-point controls." }
$modularJournals = @($journalManifest | Where-Object { $_.contentOnly })
if ($modularJournals.Count -ne $journalManifest.Count -or $modularJournals.slug -notcontains 'travel_2026_guangzhou') { throw "Every travel journal must use the content-only build path, with Guangzhou retained as the reference implementation." }
foreach ($journal in $modularJournals) {
    if ($journal.source -notmatch '^journals/travel_[^/]+\.html$') { throw "$($journal.slug) must source its content fragment from the journals directory." }
    $journalSourcePath = Join-Path $root ($journal.source -replace '/', '\')
    if (-not (Test-Path -LiteralPath $journalSourcePath)) { throw "Missing journal content fragment: $($journal.source)" }
    $journalSource = Get-Content -LiteralPath $journalSourcePath -Raw -Encoding UTF8
    if ($journalSource -match '<(?:!DOCTYPE|html|head|body)\b|<div id="main"|<footer id="footer"') { throw "$($journal.source) must contain journal content only, without a document shell." }
}
$pages = Get-ChildItem -LiteralPath $dist -Filter *.html -File | Where-Object { $_.Name -notin @('skills.html', 'experience.html') }
$workRedirect = Get-Content -LiteralPath (Join-Path $dist 'experience.html') -Raw -Encoding UTF8
if ($workRedirect -notmatch 'location\.replace\(' -or $workRedirect -notmatch '<meta http-equiv="refresh" content="0; url=work">' -or $workRedirect -notmatch '<a href="work">') { throw 'Keep old Work bookmarks and the no-script fallback.' }
$skillsRedirect = Get-Content -LiteralPath (Join-Path $dist 'skills.html') -Raw -Encoding UTF8
if ($skillsRedirect -notmatch '<meta http-equiv="refresh" content="0; url=projects">' -or $skillsRedirect -notmatch '<a href="projects">' -or $skillsRedirect -match 'education-grid|toolkit-card|skills-page.css') { throw 'The archived Skills URL must point to Projects, with a normal fallback link.' }
if ((Get-Content -LiteralPath (Join-Path $dist 'sitemap.xml') -Raw -Encoding UTF8) -match '/skills(?:\.html)?</loc>') { throw 'The archived Skills URL is still in the sitemap.' }
if ($pages.Count -ne 19) { throw "Expected 19 generated pages, found $($pages.Count)." }
$retiredPaths = @(
    'assets\css\skills-page.css',
    'league.html',
    'experience_ndu.html',
    'assets\css\slider1.css',
    'assets\css\slider2.css',
    'assets\css\webflow.css',
    'assets\js\animate.js',
    'assets\js\slider1.js',
    'assets\js\slider2.js',
    'assets\js\jquery.min.js',
    'assets\js\jquery.scrollex.min.js',
    'assets\js\jquery.scrolly.min.js',
    'assets\js\browser.min.js',
    'assets\js\breakpoints.min.js',
    'assets\js\util.js',
    'assets\js\arrow.js'
)
foreach ($retiredPath in $retiredPaths) {
    if (Test-Path -LiteralPath (Join-Path $dist $retiredPath)) { throw "Retired page asset was published: $retiredPath" }
}
$eventPageNames = @('house.html', 'prewed.html')
$journalPageNames = @($journalManifest | ForEach-Object { "$($_.slug).html" })
$pageTransitionsJs = Remove-JsCommentLines (Read-SourceText (Join-Path $root 'assets\js\page-transitions.js'))
$transitionBytes = [Text.Encoding]::UTF8.GetByteCount($pageTransitionsJs)
$routeCssOwners = @{
    'home.css' = @('index.html')
    'travel-navigation.css' = @('travel.html')
    'travel-map-page.css' = @('travel.html')
    'travel-search.css' = @('travel.html')
    'travel-journal.css' = $journalPageNames
    'place-tag.css' = @('travel_2025_japan.html')
    'journal-paper.css' = @($journalManifest | Where-Object { $_.theme.surface -or $_.theme.seal } | ForEach-Object { "$($_.slug).html" })
    'experience-page.css' = @('work.html')
    'projects.css' = @('projects.html')
    'squash.css' = @('squash.html')
    'personal-page.css' = @('personal.html')
    'residence.css' = @('house.html')
    'prewed.css' = @('prewed.html')
    'gallery.css' = @($eventPageNames + $journalPageNames)
}
$navSignatures = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
$inlineStylePattern = [regex]::new('(?s)<style data-href="(/?)(assets/css/[^"?]+)\?v=([0-9a-f]+)">(.*?)</style>')
$expectedInlineCss = @{}
# Page checks read the markup without its inline stylesheet text (kept as an
# empty <style data-href>, so version references still show): a class name in a
# rule must never satisfy, or trip, a check on the page's own content. The page
# loop below compares each inline copy with its published file.
function Remove-InlineStyleText([string]$Html) { return $script:inlineStylePattern.Replace($Html, '<style data-href="$1$2?v=$3"></style>') }
function Read-PageMarkup([string]$Name) { return Remove-InlineStyleText (Get-Content -LiteralPath (Join-Path $dist $Name) -Raw -Encoding UTF8) }

foreach ($page in $pages) {
    $html = Get-Content -LiteralPath $page.FullName -Raw -Encoding UTF8
    # The build fills <!-- UPPER_CASE --> markers (always with an underscore, unlike Japan's
    # <!-- KYOTO --> section notes); one left over is a block that never shipped.
    $leftoverMarker = [regex]::Match($html, '<!-- [A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+ -->')
    if ($leftoverMarker.Success) { throw "$($page.Name) still holds the build marker $($leftoverMarker.Value)." }
    $scan = [regex]::Replace((Remove-InlineStyleText $html), '<!--.*?-->', '', 'Singleline')
    if ($scan -match 'href="(?:/)?experience(?:\.html)?(?:[?#][^"]*)?"') { throw "$($page.Name) should link straight to Work." }
    if ($scan -match 'href="(?:/)?skills(?:\.html)?(?:[?#][^"]*)?"') { throw "$($page.Name) still links to the archived Skills page." }
    if ($page.Name -eq '404.html') {
        if ($scan -match '\b(?:src|href)="(?![a-zA-Z][a-zA-Z0-9+.-]*:|/|#)[^"]+') {
            throw '404 assets and recovery links must resolve from the site root on nested missing URLs.'
        }
        # Compare shared navigation/assets using the same local-path form.
        $scan = $scan -replace '(\b(?:src|href)=")/(?![/"#])', '$1'
    }
    foreach ($tag in @('html', 'head', 'body')) {
        if ([regex]::Matches($scan, "<$tag\b", 'IgnoreCase').Count -ne 1) { throw "$($page.Name) must contain exactly one <$tag> tag." }
    }
    if ([regex]::Matches($scan, '<main\b', 'IgnoreCase').Count -ne 1) { throw "$($page.Name) must contain exactly one <main> landmark." }
    if ([regex]::Matches($scan, '<h1\b', 'IgnoreCase').Count -ne 1) { throw "$($page.Name) must contain exactly one <h1> heading." }
    if ($scan -notmatch '<meta name="viewport" content="width=device-width, initial-scale=1(?:\.0)?') { throw "$($page.Name) is missing the responsive viewport configuration." }
    # House and Pre-wedding are album pages (20 and 21 Dec 2026): their own menu and footer, so no main.js.
    $albumPage = @('house.html', 'prewed.html') -contains $page.Name
    $bookPage = $page.Name -eq 'prewed.html'
    # Album pages inline none of the three shared sheets: their base rules open their own bundle.
    $sharedAssets = if ($albumPage) { @('assets/css/noscript.css') } else { @('assets/css/icons.css', 'assets/css/main.css', 'assets/css/custom.css', 'assets/css/noscript.css') }
    if ($albumPage) { if ($scan -match 'assets/js/main\.js') { throw "$($page.Name) must not load main.js; its page script runs the menu." } } else { $sharedAssets += 'assets/js/main.js' }
    foreach ($sharedAsset in $sharedAssets) {
        if ($scan -notmatch [regex]::Escape((Get-DistAssetRef $sharedAsset))) { throw "$($page.Name) does not reference the current content hash for $sharedAsset." }
    }
    # Only text-first pages preload Merriweather; on the homepage and the
    # photo-led pages it competed with the banner on slow phones (Nov 2026).
    $bodyFontPreload = $scan -match '<link rel="preload" href="assets/fonts/merriweather-300-latin\.woff2" as="font" type="font/woff2" crossorigin />'
    $textFirstPage = @('work.html', '404.html') -contains $page.Name
    if (-not $textFirstPage -and $bodyFontPreload) { throw "$($page.Name) must not preload the body font." }
    if ($textFirstPage -and -not $bodyFontPreload) { throw "$($page.Name) is missing the body-font preload." }
    $journalPage = $journalPageNames -contains $page.Name
    $weight = if ($journalPage) { '700' } else { '900' }
    if ($bookPage) {
        # The book's first screen is its cover photo; its lettering swaps in (21 Dec 2026).
        if ($scan -match '<link\b[^>]*\bas="font"') { throw "Pre-wedding must not preload a font." }
    } elseif ($albumPage) {
        if (!$scan.Contains('<link rel="preload" href="assets/fonts/libre-caslon-400-house.woff2" as="font" type="font/woff2" crossorigin />') -or [regex]::Matches($scan, '<link\b[^>]*\bas="font"').Count -ne 1) { throw "House must preload only its Libre Caslon title font." }
    } elseif (!$scan.Contains(('<link rel="preload" href="assets/fonts/source-sans-pro-{0}-latin.woff2" as="font" type="font/woff2" crossorigin />' -f $weight))) { throw "$($page.Name) is missing the display-font preload." }
    if ($journalPage -and $scan -match '<link rel="preload" href="assets/fonts/(?:raleway-|source-sans-pro-900)') { throw "$($page.Name) must only preload the font used by the chapter strip." }
    if ($scan -match 'assets/js/(?:jquery(?:\.scrollex|\.scrolly)?\.min|browser\.min|breakpoints\.min|util|arrow)\.js') { throw "$($page.Name) still loads a retired shared JavaScript dependency." }
    if ($scan -match 'fontawesome\.com|font-awesome/|font-awesome\.min\.css') { throw "$($page.Name) still loads a remote or retired Font Awesome bundle." }
    $personalTab = if ($albumPage) { 'href="personal#personal-year-2024"' } else { 'href=["'']personal["'']' }
    if ($scan -notmatch $personalTab) { throw "$($page.Name) is missing the Personal navigation tab." }
    if ($eventPageNames -notcontains $page.Name -and $journalPageNames -notcontains $page.Name -and $page.Name -ne 'index.html' -and $scan -notmatch 'class="logo site-name"') { throw "$($page.Name) is missing the name that links home (it replaced the centred house box, 15 Nov 2026)." }
    if ($journalPageNames -contains $page.Name -and ($scan -notmatch '<nav class="travel-section-nav" aria-label="Trip sections"><div class="travel-jump-groups"><p class="journal-crumb"><a class="journal-crumb__up" href="travel">Travel</a><span class="journal-crumb__sep" aria-hidden="true">/</span><span class="journal-crumb__here" aria-current="page">[^<]+</span></p>' -or $scan -match '<header id="header">|class="logo site-name"')) { throw "$($page.Name) must lead its section strip with the Travel breadcrumb (link to travel, aria-current trip name) and have no header above the bar." }
    if ($page.Name -eq 'index.html' -and $scan -match 'class="logo site-name"|<header id="header">') { throw "Homepage must flow directly from its full-screen opening without a redundant home control." }
    if ($page.Name -ne 'index.html' -and ($scan -match '<canvas id="nokey"|assets/js/canvas-background\.js')) { throw "$($page.Name) must not run the homepage background canvas." }
    if ($page.Name -ne 'index.html' -and $scan -match 'assets/js/game\.js') { throw "$($page.Name) must not load the homepage interaction bundle." }
    if ($page.Name -ne 'work.html' -and $scan -match 'assets/js/anomaly-peek\.js') { throw "$($page.Name) must not load the Work page's anomaly peek." }
    foreach ($travelScript in @('travel-shortcuts.js', 'travel-rail.js', 'travel-chronology.js')) {
        $hasTravelScript = $scan -match [regex]::Escape((Get-DistAssetRef "assets/js/$travelScript"))
        if (($page.Name -eq 'travel.html') -ne $hasTravelScript) { throw "$travelScript must load only on Travel." }
    }
    if ($page.Name -eq 'travel.html') {
        if ($scan -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/listing-effects.js'))) { throw "$($page.Name) is missing its listing effects bundle." }
    } elseif ($scan -match 'assets/js/listing-effects\.js') { throw "$($page.Name) must not load the listing effects bundle." }
    if ($journalPageNames -contains $page.Name) {
        if ($scan -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/journal-progress.js'))) { throw "$($page.Name) is missing its reading-progress bundle." }
        # The banner is the LCP element; a responsive head preload must start its
        # download during head parsing rather than waiting for the body <img>.
        $bannerImg = [regex]::Match($scan, '<img\b[^>]*\bclass="[^"]*\bjournal-banner\b[^"]*"[^>]*>')
        if (-not $bannerImg.Success) { throw "$($page.Name) is missing its journal banner image." }
        $bannerSrc = [regex]::Match($bannerImg.Value, '\ssrc="([^"]+)"').Groups[1].Value
        $bannerPreload = [regex]::Match($scan, '<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*>')
        if (-not $bannerPreload.Success) { throw "$($page.Name) is missing its LCP banner preload." }
        if ($bannerPreload.Value -notmatch 'fetchpriority="high"') { throw "$($page.Name) banner preload must set fetchpriority high." }
        $headEnd = $scan.IndexOf('</head>')
        if ($headEnd -lt 0 -or $scan.IndexOf($bannerPreload.Value) -gt $headEnd) { throw "$($page.Name) banner preload must live in the document head." }
        # Uncropped AVIF files work at all widths. Only a distinct phone crop
        # needs two mutually exclusive preloads. Compare every href and tier.
        $imagePreloads = [regex]::Matches($scan.Substring(0, $headEnd), '<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*>')
        $bannerSrcset = [regex]::Match($bannerImg.Value, '\ssrcset="([^"]+)"').Groups[1].Value
        $bannerSizes = [regex]::Match($bannerImg.Value, '\ssizes="([^"]+)"').Groups[1].Value
        $avif = $page.Name -in @('travel_2023_perth.html', 'travel_2024_germany.html', 'travel_2025_japan.html')
        $crop = $page.Name -eq 'travel_2025_japan.html'
        if ($avif -or $crop) {
            $bannerBase = $bannerSrc -replace '\.(jpg|jpeg|webp)$', ''
            $phoneSizes = if ($crop) { '100vw' } else { $bannerSizes }
            $dimensions = if ($crop) { ' width="1600" height="808"' } else { '' }
            $media = if ($crop) { ' media="(max-width: 736px)"' } else { '' }
            $picture = '<picture>'
            $formats = @()
            if ($avif) { $formats += 'avif' }
            if ($crop) { $formats += 'webp' }
            foreach ($format in $formats) {
                $phoneSet = @(foreach ($candidate in ($bannerSrcset -split ',\s*')) {
                    $width = ($candidate -split '\s+')[1] -replace 'w$', ''
                    $file = '{0}-phone-{1}.{2}' -f $bannerBase, $width, $format
                    if (-not (Test-Path -LiteralPath (Join-Path $dist $file))) { throw "$file is not published." }
                    "$file $($width)w"
                }) -join ', '
                $picture += '<source{0} type="image/{1}" srcset="{2}" sizes="{3}"{4} />' -f $media, $format, $phoneSet, $phoneSizes, $dimensions
                if ($format -eq $formats[0]) {
                    $preferredPreload = '<link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="{2}" type="image/{3}"{4} fetchpriority="high" />' -f $file, $phoneSet, $phoneSizes, $format, $media
                }
            }
            if (-not $scan.Contains($picture + $bannerImg.Value + '</picture>')) { throw "$($page.Name) phone sources must preserve each tier and its framing." }
            $desktopPreload = '<link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="{2}" media="(min-width: 737px)" fetchpriority="high" />' -f $bannerSrc, $bannerSrcset, $bannerSizes
            if ($crop) {
                if ($imagePreloads.Count -ne 2 -or $imagePreloads[0].Value -ne $desktopPreload -or $imagePreloads[1].Value -ne $preferredPreload) { throw "$($page.Name) must preload the crop and the desktop image on separate media queries." }
            } elseif ($imagePreloads.Count -ne 1 -or $imagePreloads[0].Value -ne $preferredPreload) { throw "$($page.Name) needs one full-frame AVIF preload." }
        } else {
            if ($scan -match '-phone-\d+\.(webp|avif)') { throw "$($page.Name) references an unexpected phone banner." }
            if ($imagePreloads.Count -ne 1 -or $imagePreloads[0].Value -match '\smedia=') { throw "$($page.Name) must keep one unconditional banner preload." }
            $bannerPreloadMirror = '<link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="{2}" fetchpriority="high" />' -f $bannerSrc, $bannerSrcset, $bannerSizes
            if ($imagePreloads[0].Value -ne $bannerPreloadMirror) { throw "$($page.Name) banner preload must mirror the banner's src, srcset and sizes exactly." }
        }
    } elseif ($scan -match 'assets/js/journal-progress\.js') { throw "$($page.Name) must not load the journal progress bundle." }
    # These photo-led pages preload their opening image:
    # with inline styles the body fonts were requested as early as that photo
    # and delayed it on slow phones. The preload mirrors the <img> exactly.
    $pageImagePreloads = [regex]::Matches($scan, '<link\b[^>]*\brel="preload"[^>]*\bas="image"[^>]*>')
    if ($bookPage) {
        # Pre-wedding uses the same landscape photograph on the printed board at every width.
        $bookCover = [regex]::Match($scan, '<picture class="ph cover-photo"[^>]*><source type="image/avif" srcset="([^"]+)" sizes="([^"]+)"><img [^>]*loading="eager"[^>]*fetchpriority="high"')
        $bookLink = '<link rel="preload" as="image" href="images/personal/prewed/0053-1600.avif" imagesrcset="{0}" imagesizes="{1}" type="image/avif" fetchpriority="high" />' -f $bookCover.Groups[1].Value, $bookCover.Groups[2].Value
        if (-not $bookCover.Success -or $pageImagePreloads.Count -ne 1 -or $pageImagePreloads[0].Value -ne $bookLink) { throw "Pre-wedding must preload the single responsive AVIF cover using its exact sizes." }
    } elseif ($albumPage) {
        # One AVIF cover preload per common screen shape, each under the media query of its <source> (20 Dec 2026).
        foreach ($media in @('(max-width:1440px) and (max-aspect-ratio:1/1)', '(min-aspect-ratio:16/9)')) {
            $coverSource = [regex]::Match($scan, '<source media="' + [regex]::Escape($media) + '" type="image/avif" srcset="([^"]+)" sizes="([^"]+)"')
            $coverPreload = '<link rel="preload" as="image" type="image/avif" fetchpriority="high" media="{0}" imagesrcset="{1}" imagesizes="{2}" />' -f $media, $coverSource.Groups[1].Value, $coverSource.Groups[2].Value
            if (-not $coverSource.Success -or -not $scan.Contains($coverPreload)) { throw "House must preload its AVIF cover for $media, mirroring that source." }
        }
        if ($pageImagePreloads.Count -ne 2) { throw "House must preload exactly two cover files, one per media query." }
    } elseif (@('personal.html', 'travel.html') -contains $page.Name) {
        $leadPhoto = [regex]::Match($scan, '<img\b[^>]*\bfetchpriority="high"[^>]*>')
        $leadMirror = '<link rel="preload" as="image" href="{0}" imagesrcset="{1}" imagesizes="{2}" fetchpriority="high" />' -f [regex]::Match($leadPhoto.Value, '\ssrc="([^"]+)"').Groups[1].Value, [regex]::Match($leadPhoto.Value, '\ssrcset="([^"]+)"').Groups[1].Value, [regex]::Match($leadPhoto.Value, '\ssizes="([^"]+)"').Groups[1].Value
        if (-not $leadPhoto.Success -or $leadPhoto.Value -notmatch '\bloading="eager"' -or $pageImagePreloads.Count -ne 1 -or $pageImagePreloads[0].Value -ne $leadMirror) { throw "$($page.Name) must preload exactly its eager opening photo, mirroring its src, srcset and sizes." }
    } elseif ($journalPageNames -notcontains $page.Name -and $pageImagePreloads.Count -gt 0) { throw "$($page.Name) must not preload a banner image it does not render." }
    foreach ($routeCss in $routeCssOwners.Keys) {
        $hasRouteCss = $scan -match [regex]::Escape("assets/css/$routeCss")
        $expectsRouteCss = $routeCssOwners[$routeCss] -contains $page.Name
        if ($expectsRouteCss -and -not $hasRouteCss) { throw "$($page.Name) is missing its $routeCss stylesheet." }
        if (-not $expectsRouteCss -and $hasRouteCss) { throw "$($page.Name) must not load the $routeCss stylesheet." }
    }
    if ($eventPageNames -contains $page.Name -and $scan -match '<header id="header">') { throw "$($page.Name) still contains the retired event-page banner." }
    if ($scan -match 'class="row rowpad"|\bworkbutton\b') { throw "$($page.Name) still contains retired or inconsistent bottom navigation." }
    if ($albumPage) {
        # The album keeps the five sections and the Contact link in its own menu, and ends with its own footer.
        $albumNavOpen = if ($bookPage) { '<nav class="sections" id="sections" aria-label="Main navigation">' } else { '<nav id="sections" aria-label="Main navigation">' }
        $albumFooter = if ($bookPage) { '<footer class="foot">' } else { '<footer class="end-links">' }
        $albumNav = [regex]::Match($scan, '(?s)' + [regex]::Escape($albumNavOpen) + '(.*?)</nav>')
        $albumLabels = foreach ($navLink in [regex]::Matches($albumNav.Groups[1].Value, '<a\b[^>]*>(.*?)</a>')) { $navLink.Groups[1].Value }
        if (($albumLabels -join '|') -ne 'About|Work|Projects|Personal|Travel|Contact' -or $scan -match '<nav id="nav">|<footer id="footer">|id="navPanelToggle"' -or -not $scan.Contains($albumFooter)) { throw "$($page.Name) must carry its own menu (the five sections and Contact) and footer instead of the shared bar." }
    }
    if (-not $albumPage) {
    $primaryNav = [regex]::Match($scan, '(?s)<nav id="nav">.*?<ul class="links">(.*?)</ul>', 'IgnoreCase')
    if (-not $primaryNav.Success) { throw "$($page.Name) is missing the primary navigation list." }
    $navLabels = foreach ($navLink in [regex]::Matches($primaryNav.Groups[1].Value, '(?s)<a\b[^>]*>(.*?)</a>', 'IgnoreCase')) {
        [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($navLink.Groups[1].Value, '<[^>]+>', '') -replace '\s+', ' ').Trim())
    }
    if (($navLabels -join '|') -ne 'About|Work|Projects|Personal|Travel') { throw "$($page.Name) has inconsistent primary navigation labels." }
    $sharedNav = [regex]::Match($scan, '(?s)<nav id="nav">.*?</nav>', 'IgnoreCase')
    if (-not $sharedNav.Success) { throw "$($page.Name) is missing the shared navigation block." }
    # Page changes (Oct 2026): the active tab carries an empty highlight mark that
    # glides between tabs, and page-transitions.js must load in <head> so its
    # pagereveal listener exists before first paint. Since 8 Nov 2026 each tab
    # holds an icon and a label, and the active link carries aria-current.
    if ($page.Name -ne '404.html' -and [regex]::Matches($sharedNav.Value, '<li class="active"><a\b[^>]*\baria-current="(?:page|true)"[^>]*>(?:(?!</a>).)*</a><span class="nav-active-mark" aria-hidden="true"></span></li>').Count -ne 1) { throw "$($page.Name) must carry exactly one nav-active-mark and aria-current inside its active tab." }
    if ([regex]::Matches($sharedNav.Value, '<svg class="nav-icon" data-icon="(?:index|work|projects|personal|travel)"').Count -ne 5 -or $sharedNav.Value -notmatch 'class="site-mark__pulse"') { throw "$($page.Name) is missing the interactive header artwork." }
    if ([regex]::Matches($sharedNav.Value, '<li\b[^>]*><a\b[^>]*><svg class="nav-icon"[^>]*aria-hidden="true"').Count -ne 5) { throw "$($page.Name) must give every primary tab its hidden icon." }
    foreach ($contact in @('email', 'github', 'linkedin')) {
        if ([regex]::Matches($sharedNav.Value, ('id="contact-' + $contact + '"')).Count -ne 1 -or
            [regex]::Matches($scan, ('<use href="#contact-' + $contact + '"')).Count -ne 1) {
            throw "$($page.Name) must share the $contact drawing between the bar and footer."
        }
    }
    # Footer band (17 Nov 2026): five tabs, the current section's marked by the
    # build (no script), and no retired Contact strip.
    $footerTabs = [regex]::Match($scan, '(?s)<footer id="footer">\s*<div class="footer-band__inner">.*?<nav class="footer-band__tabs"[^>]*>(.*?)</nav>')
    if (-not $footerTabs.Success -or [regex]::Matches($footerTabs.Groups[1].Value, '<a\b').Count -ne 5 -or $scan -match 'class="split contact"') { throw "$($page.Name) must end with the footer band and its five tabs." }
    if ($page.Name -ne '404.html' -and [regex]::Matches($footerTabs.Groups[1].Value, '<a aria-current="(?:page|true)"').Count -ne 1) { throw "$($page.Name) must mark exactly one current tab in the footer band." }
    }
    if (!$scan.Contains('"selector_matches":"body.is-navPanel-visible #navPanel .links a:not([aria-current])"},"eagerness":"eager"')) { throw "$($page.Name) must limit eager prefetch to other sections in the open phone menu." }
    $pageHeadEnd = $scan.IndexOf('</head>')
    $transitionsScript = $scan.IndexOf("<script>$pageTransitionsJs</script>")
    $afterStyles = $transitionsScript -gt $scan.LastIndexOf('rel="stylesheet"')
    if ($transitionsScript -lt 0 -or $transitionsScript -gt $pageHeadEnd -or $afterStyles -ne ($journalPageNames -contains $page.Name) -or $scan.Contains('assets/js/page-transitions.js')) {
        throw "$($page.Name) must inline page-transitions.js in the correct head position."
    }
    if (-not $albumPage) {
    $navSignature = (((($sharedNav.Value -replace ' class="active"', '') -replace ' aria-current="(?:page|true)"', '') -replace '<span class="nav-active-mark" aria-hidden="true"></span>', '') -replace '\s+', ' ').Trim()
    [void]$navSignatures.Add($navSignature)
    }
    if ([regex]::IsMatch($scan, '<img\b(?=[^>]*\balt="")[^>]*>', 'IgnoreCase')) { throw "$($page.Name) contains an image with empty alt text." }
    # gallery.js backfills alt from captions at runtime, which leaves no-script
    # readers with nothing, so the source must carry it.
    $altlessImage = [regex]::Match($scan, '<img\b(?![^>]*\salt=)[^>]*>', 'IgnoreCase')
    if ($altlessImage.Success) { throw "$($page.Name) contains an image with no alt attribute: $($altlessImage.Value)" }
    if ([regex]::IsMatch($scan, '<a\b(?=[^>]*\bhref="#!")[^>]*>', 'IgnoreCase')) { throw "$($page.Name) contains a dead #! link." }
    $nonTopDeadLink = [regex]::Matches($scan, '<a\b(?=[^>]*\bhref="#")[^>]*>', 'IgnoreCase') | Where-Object { $_.Value -notmatch '\bid="return-to-top"' }
    if ($nonTopDeadLink.Count -gt 0) { throw "$($page.Name) contains a dead # link." }

    $references = [System.Collections.Generic.List[string]]::new()
    foreach ($match in [regex]::Matches($scan, '(?:src|href|data)="([^"#?]+)"', 'IgnoreCase')) {
        $references.Add($match.Groups[1].Value)
    }
    foreach ($match in [regex]::Matches($scan, 'srcset="([^"]+)"', 'IgnoreCase')) {
        foreach ($candidate in $match.Groups[1].Value -split ',') {
            $candidatePath = ($candidate.Trim() -split '\s+')[0]
            if ($candidatePath) { $references.Add($candidatePath) }
        }
        # JPEG photos' -480/-800 tiers (and banners' -1200, 6 Nov 2026) are WebP where
        # make-responsive-variants.py --webp-tiers made them (5 Nov 2026): never
        # mixed, never a .jpg beside its .webp.
        $tierExtensions = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
        foreach ($tier in [regex]::Matches($match.Groups[1].Value, '-(?:480|800|1200)\.(jpg|webp) (?:480|800|1200)w')) { [void]$tierExtensions.Add($tier.Groups[1].Value) }
        if ($tierExtensions.Count -gt 1) { throw "$($page.Name) mixes JPEG and WebP -480/-800/-1200 tiers in one srcset: $($match.Groups[1].Value)" }
        foreach ($jpegTier in [regex]::Matches($match.Groups[1].Value, '(images/[^\s,]+-(?:480|800|1200))\.jpg (?:480|800|1200)w')) {
            if (Test-Path -LiteralPath (Join-Path $root (($jpegTier.Groups[1].Value + '.webp') -replace '/', '\'))) { throw "$($page.Name) serves $($jpegTier.Groups[1].Value).jpg although its WebP tier exists." }
        }
    }
    # .NET checks instead of Join-Path/Test-Path: thousands of references per build (Nov 2026).
    foreach ($reference in $references) {
        if ($reference -match '^(https?:|//|mailto:|javascript:)') { continue }
        $target = $dist.TrimEnd('\') + '\' + ($reference -replace '/', '\').TrimStart('\')
        $exists = [IO.File]::Exists($target) -or [IO.Directory]::Exists($target)
        if (-not $exists -and [IO.Path]::GetExtension($reference) -eq '') {
            $target = "$target.html"
            $exists = [IO.File]::Exists($target)
        }
        if (-not $exists) { throw "$($page.Name) references missing file: $reference" }
    }
    # Count the inline head script toward the same ceiling as external scripts.
    $scriptBytes = $transitionBytes
    $scriptRawBytes = $transitionBytes
    foreach ($scriptMatch in [regex]::Matches($scan, '<script\b[^>]*\bsrc="(assets/js/[^"?]+)')) {
        $scriptPath = Join-Path $dist ($scriptMatch.Groups[1].Value -replace '/', '\')
        $scriptRawBytes += (Get-Item -LiteralPath $scriptPath).Length
        $scriptBytes += Get-JsCodeBytes $scriptPath
    }
    # The 80 KB JS ceiling is a real page-weight limit, held at point-of-need and
    # never bumped on spec -- see the "Keep travel JavaScript deferred" bullet (its
    # "80 KB initial ceiling") under "Dead ends" in README.md. Since 17 Nov 2026 it is
    # measured on comment-stripped code (Get-JsCodeBytes), so comments cost no budget;
    # visitors still download the files as written. The warning below flags that
    # headroom in green builds.
    Write-Host ("JS ceiling: {0} code {1} of {2} bytes, {3} left (raw {4})" -f $page.Name, $scriptBytes, 80KB, (80KB - $scriptBytes), $scriptRawBytes)
    if ($scriptBytes -gt 80KB) { throw "$($page.Name) exceeds the 80 KB JavaScript budget ($scriptBytes bytes of code, comments excluded)." }
    Warn-BudgetHeadroom "$($page.Name) JS" $scriptBytes 80KB
    # 225 -> 256: every journal tile now carries a descriptive alt sentence instead of
    # a copy of its caption (Oct 2026); travel_2023_usacanada.html, the largest journal
    # at 213 tiles, grew from 221 KB to 235 KB.
    # 256 -> 320 (21 Oct 2026, owner): the ten timeline scenes were redrawn to hold up
    # at 5x in the "look closer" viewer, and travel.html inlines them. SVG compresses
    # roughly 6-8x over the wire, so the transfer cost is a few KB, not the raw delta.
    # Since 8 Nov 2026 the scenes ship in assets/data/travel-scenes.svg (budget below)
    # and travel.html is about 80 KB; the 320 KB ceiling stays for the journals.
    # Inline stylesheets (14 Dec 2026): every page carries its CSS in <style
    # data-href> elements instead of render-blocking links. Each must be the
    # published file's text (so the per-file CSS budgets below still bound it),
    # under the file's current content hash, shared sheets first. The 320 KB
    # ceiling keeps measuring the markup: the inline CSS is counted apart.
    if ($html -match '(?<!<noscript>)<link rel="stylesheet"') { throw "$($page.Name) must inline its stylesheets; only noscript.css stays a link." }
    $cssPrefix = if ($page.Name -eq '404.html') { '/' } else { '' }
    $inlineStyles = $inlineStylePattern.Matches($html)
    $inlineStyleNames = @(foreach ($inlineStyle in $inlineStyles) { $inlineStyle.Groups[2].Value })
    if ($page.Name -eq 'prewed.html') {
        if (($inlineStyleNames -join '|') -ne 'assets/css/gallery.css|assets/css/prewed.css') { throw 'prewed.html must inline only gallery.css and prewed.css, in that order; prewed.css opens with its own base.' }
    } elseif ($page.Name -eq 'house.html') {
        if (($inlineStyleNames -join '|') -ne 'assets/css/gallery.css|assets/css/residence.css') { throw 'house.html must inline only gallery.css and residence.css, in that order; residence.css opens with its own base.' }
    } elseif ($inlineStyleNames.Count -lt 3 -or (($inlineStyleNames[0..2]) -join '|') -ne 'assets/css/icons.css|assets/css/main.css|assets/css/custom.css') { throw "$($page.Name) must inline icons.css, main.css and custom.css first, in that order." }
    if (@($inlineStyleNames | Sort-Object -Unique).Count -ne $inlineStyleNames.Count) { throw "$($page.Name) inlines a stylesheet twice." }
    $inlineCssBytes = 0
    foreach ($inlineStyle in $inlineStyles) {
        $cssPath = $inlineStyle.Groups[2].Value
        if ($inlineStyle.Groups[1].Value -ne $cssPrefix -or "$cssPath`?v=$($inlineStyle.Groups[3].Value)" -ne (Get-DistAssetRef $cssPath)) { throw "$($page.Name) inlines $cssPath under a stale version or the wrong root." }
        $cssKey = $cssPrefix + $cssPath
        if (-not $expectedInlineCss.ContainsKey($cssKey)) {
            $expectedInlineCss[$cssKey] = ConvertTo-InlineCss (Get-Content -LiteralPath (Join-Path $dist ($cssPath -replace '/', '\')) -Raw -Encoding UTF8) $cssPrefix
        }
        if (-not [string]::Equals($inlineStyle.Groups[4].Value, $expectedInlineCss[$cssKey], [StringComparison]::Ordinal)) { throw "$($page.Name) inline copy of $cssPath differs from the published stylesheet." }
        $inlineCssBytes += [Text.Encoding]::UTF8.GetByteCount($inlineStyle.Value)
    }
    $markupBytes = $page.Length - $inlineCssBytes
    Write-Host ("HTML: {0} markup {1} bytes, inline CSS {2} bytes" -f $page.Name, $markupBytes, $inlineCssBytes)
    if ($markupBytes -gt 320KB) { throw "$($page.Name) exceeds the 320 KB generated-HTML budget (inline CSS excluded)." }
    Warn-BudgetHeadroom "$($page.Name) HTML" $markupBytes 320KB
}

if ($navSignatures.Count -ne 1) { throw "Generated pages do not share one consistent navigation block." }

$travel = Read-PageMarkup 'travel.html'
$homeHtml = Read-PageMarkup 'index.html'
$experience = Read-PageMarkup 'work.html'
foreach ($detail in @('sp-complete', 'lg-beams', 'lgab-grid')) {
    if ([regex]::Matches($experience, 'class="' + $detail + '"').Count -ne 2) {
        throw "Missing $detail in the desktop or phone internship illustration. Run both tools/scenes apply scripts."
    }
}
$personal = Read-PageMarkup 'personal.html'
$house = Read-PageMarkup 'house.html'
$prewed = Read-PageMarkup 'prewed.html'
foreach ($card in @{ house = $house; prewed = $prewed }.GetEnumerator()) {
    $image = "images/personal/$($card.Key)/share-1200.jpg"
    if (!$card.Value.Contains('<meta property="og:image" content="https://nicholaswan.me/' + $image + '" />') -or
        !(Test-Path -LiteralPath (Join-Path $dist $image) -PathType Leaf)) {
        throw "$($card.Key) must publish its own album link preview."
    }
}
# Byte-copied runtime assets must match their sources, or dist predates the
# working tree and every self-consistent hash check below would tell us nothing.
foreach ($copiedAsset in @('assets/css/icons.css', 'assets/css/main.css', 'assets/css/noscript.css',
        'assets/js/game.js', 'assets/js/hero-finds.js', 'assets/js/hero-work.js', 'assets/js/hero-travel.js', 'assets/js/hero-personal.js', 'assets/js/hero-projects.js', 'assets/js/squash.js', 'assets/js/squash-duo.js', 'assets/js/squash-touch.js', 'assets/css/squash.css', 'assets/js/listing-effects.js', 'assets/js/journal-progress.js',
        'assets/js/gallery.js', 'assets/js/gallery-viewer.js', 'assets/js/prewed-lean.js', 'assets/js/travel-nav.js', 'assets/js/travel-map.js',
        'assets/js/personal-timeline.js', 'assets/icons/phosphor.svg', 'assets/js/scramble-reveal.js',
        'assets/js/travel-discovery.js', 'assets/js/photo-search.js',
        'assets/js/anomaly-peek.js', 'assets/js/travel-shortcuts.js', 'assets/js/travel-rail.js', 'assets/js/travel-effects.js', 'assets/js/travel-chronology.js',
        'assets/css/internship-peek.css', 'assets/js/internship-peek.js', 'assets/css/work-hunt.css', 'assets/js/work-hunt.js',
        'assets/css/projects.css', 'assets/js/projects.js', 'images/projects/picker-scenes.svg')) {
    Assert-DistMatchesSource $copiedAsset
}

$sharedCustomCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\custom.css') -Raw -Encoding UTF8
$travelMapPageCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\travel-map-page.css') -Raw -Encoding UTF8
$travelJournalCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\travel-journal.css') -Raw -Encoding UTF8
$experiencePageCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\experience-page.css') -Raw -Encoding UTF8
$personalPageCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\personal-page.css') -Raw -Encoding UTF8
$galleryCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\gallery.css') -Raw -Encoding UTF8
$iconsCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\icons.css') -Raw -Encoding UTF8
$homeCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\home.css') -Raw -Encoding UTF8
if ($sharedCustomCss.Contains('archivo-home.woff2') -or !$homeCss.Contains('archivo-home.woff2')) { throw 'Keep the masthead in home.css.' }
$customCss = @($sharedCustomCss, $homeCss, $galleryCss, $travelMapPageCss, $travelJournalCss, $experiencePageCss, $personalPageCss) -join "`n"
# Page changes (Oct 2026): content pages skip the theme's black load overlay, pages
# opt in to cross-document view transitions on the 220ms token, and reduced motion
# opts out. See "Page changes" in docs/contracts/site-wide.md.
if ($sharedCustomCss -notmatch '(?s)body:not\(\.page-home\) #wrapper\.fade-in::before\s*\{\s*display:\s*none' -or $sharedCustomCss -notmatch '(?s)@view-transition\s*\{\s*navigation:\s*auto' -or $sharedCustomCss -notmatch '(?s)prefers-reduced-motion: reduce\)\s*\{\s*@view-transition\s*\{\s*navigation:\s*none' -or $sharedCustomCss -notmatch '(?s)::view-transition-group\(\*\).*?animation-duration:\s*var\(--motion-standard\)' -or $sharedCustomCss -notmatch '(?s)#nav \.nav-active-mark\s*\{[^}]*view-transition-name:\s*nav-active-mark') { throw "Content pages must skip the black load overlay and keep the 220ms page transition with its reduced-motion opt-out and gliding tab mark." }
# Desktop tab-page titles glide too (Oct 2026), the old title gone by halfway so two
# different words never overlap, and page-transitions.js sits them out off-screen.
if ($sharedCustomCss -notmatch '(?s)@media screen and \(min-width: 981px\)\s*\{\s*#portfolio-title,\s*#personal-timeline-title,\s*#travel-atlas-title\s*\{[^}]*view-transition-name:\s*page-title' -or $sharedCustomCss -notmatch '(?s)@keyframes page-title-out\s*\{\s*50%, 100%\s*\{\s*opacity:\s*0' -or $pageTransitionsJs -notmatch "viewTransitionName === 'page-title'") { throw "Desktop tab-page titles must glide between pages without overlapping, and sit out off-screen." }
$personalTimelineJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\personal-timeline.js') -Raw -Encoding UTF8
# Map labels and previews use the route's own photo assignments, including videos.
$journalMapJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\journal-map.js') -Raw -Encoding UTF8
if ($journalMapJs -notmatch 'gallery\.placeFor\(' -or $journalMapJs -match 'data-photos|\.content-title' -or $journalMapJs -notmatch 'journal-layout') { throw 'Pinned maps must share the gallery place lookup and route layout.' }
# The viewer moved to gallery-viewer.js (18 Dec 2026); the gallery checks below read both files as one.
$galleryJs = (Get-Content -LiteralPath (Join-Path $dist 'assets\js\gallery.js') -Raw -Encoding UTF8) + "`n" + (Get-Content -LiteralPath (Join-Path $dist 'assets\js\gallery-viewer.js') -Raw -Encoding UTF8)
$galleryViewerTag = '<script src="' + (Get-DistAssetRef 'assets/js/gallery.js') + '" data-viewer="' + (Get-DistAssetRef 'assets/js/gallery-viewer.js') + '"></script>'
foreach ($viewerPage in @($eventPageNames + $journalPageNames)) {
    $viewerTag = if ($viewerPage -eq 'prewed.html') { $galleryViewerTag.Replace((Get-DistAssetRef 'assets/js/gallery-viewer.js'), (Get-DistAssetRef 'assets/js/prewed-lean.js')) } else { $galleryViewerTag }
    if (-not (Read-PageMarkup $viewerPage).Contains($viewerTag)) { throw "$viewerPage must load gallery.js with its viewer's versioned URL in data-viewer." }
}
if ($galleryJs -notmatch "document\.currentScript\.getAttribute\('data-viewer'\)" -or $galleryJs -notmatch "window\.addEventListener\('load', function \(\) \{ withViewer\(\); \}" -or $galleryJs -notmatch 'window\.galleryViewer = function \(g\)') { throw 'gallery.js must fetch gallery-viewer.js after load or at the first press on a photo.' }
$routeThumb = 'images/travel/2026_chengdu_zhangjiajie/day2/raccoon-feeding-thumb.webp'
$chengduPage = Read-PageMarkup 'travel_2026_chengdu_zhangjiajie.html'
if (-not $chengduPage.Contains('data-thumb="' + $routeThumb + '"') -or -not $galleryJs.Contains('src: first.dataset.thumb || stillOf(first)') -or -not $galleryJs.Contains('thumb.src = preview.src') -or -not $galleryJs.Contains('thumb.dataset.preview = preview.src')) {
    throw 'Route previews must use the small crop where provided and keep the first gallery still as fallback.'
}
Assert-FileSizeBudget $routeThumb 10
if ($galleryJs -notmatch 'zoomImage === image && currentSource === source && zoomLevel > 1' -or $galleryJs -notmatch 'image.decode\(\).then' -or $galleryJs -notmatch 'if \(pointerCaptured\) ignoreClickUntil') { throw "Lightbox zoom must retain its preview until decode, reject stale upgrades, and suppress held-pan release clicks." }
$travelNavJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\travel-nav.js') -Raw -Encoding UTF8
if ($galleryJs -notmatch 'placeFor:\s*function' -or $galleryJs -notmatch 'cancelPendingOpen' -or $travelNavJs -notmatch 'journal-layout') { throw 'Journal hooks must share gallery places, cancel stale opens and refresh the route layout.' }
# Photo deep links (#photo=<id>, Oct 2026): travel-nav.js lands the tile through its settle-and-stop
# loop and opens it through gallery.js's travelGallery hook so the lightbox contract stays in one place.
if ($galleryJs -notmatch 'window\.travelGallery\s*=' -or $galleryJs -notmatch 'afterClose' -or $galleryJs -notmatch "media\.tagName === 'VIDEO'" -or $travelNavJs -notmatch '#photo=' -or $travelNavJs -notmatch "classList\.add\('is-deep-linked'\)" -or $travelNavJs -notmatch 'gallery\.open\(media') { throw "Journal #photo= deep links must land through travel-nav.js and open through gallery.js's travelGallery hook." }
$travelMapJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\travel-map.js') -Raw -Encoding UTF8
$mainJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\main.js') -Raw -Encoding UTF8
$canvasJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\canvas-background.js') -Raw -Encoding UTF8
$gameJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\game.js') -Raw -Encoding UTF8
$listingEffectsJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\listing-effects.js') -Raw -Encoding UTF8
$journalProgressJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\journal-progress.js') -Raw -Encoding UTF8
$scrambleRevealJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\scramble-reveal.js') -Raw -Encoding UTF8
Assert-FileSizeBudget 'assets\css\custom.css' 56
# 26 -> 28: the hidden pictures' links and captions (22 Dec 2026).
# 28 -> 30 (23 Dec 2026): focused squash court, keyboard help and independent play and project actions.
Assert-FileSizeBudget 'assets\css\home.css' 30
# 40 -> 42: phone-overlay legibility pass (Jul 2026) added overlay-scoped type sizes.
# 42 -> 46: two-pass mobile teaser route/tap preview (Jul 2026).
# 46 -> 48: ellipse-matched mobile route tracer (Jul 2026).
# 48 -> 49: collision-safe destination list and compact 3/2-column archive (Oct 2026).
Assert-FileSizeBudget 'assets\css\travel-map-page.css' 49
# Approved Travel shortcut cards and compressed chronology (18 Oct 2026).
# 10 -> 21: ten approved, original layered destination scenes (18 Oct 2026).
# Approved layered illustrations, desktop journal previews and mobile rail (18 Oct 2026).
Assert-FileSizeBudget 'assets\css\travel-navigation.css' 80
Assert-FileSizeBudget 'assets\js\travel-shortcuts.js' 4
# Repeating scene sequence, travelling pulse and interaction/pause lifecycle.
# Includes synchronized journal previews and the mobile animated rail.
Assert-FileSizeBudget 'assets\js\travel-chronology.js' 30
# The phone rail's player (9 Nov 2026): flick hold, opening beat, movers and rest.
Assert-FileSizeBudget 'assets\js\travel-rail.js' 8
$chronologySource = Get-Content -LiteralPath (Join-Path $dist 'assets/js/travel-chronology.js') -Raw -Encoding UTF8
$travelDeferredMarkup = Read-PageMarkup 'travel.html'
if ($travelDeferredMarkup -notmatch "(?s)<head>.*?classList.add\('travel-timeline','travel-phone-rail'\).*?</head>") { throw 'Travel must apply its layout before first paint.' }
# Nov 2026: the chronology runtime moved the atlas below the journals at ~1s (desktop CLS 0.046).
$travelNavigationCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\travel-navigation.css') -Raw -Encoding UTF8
if ($travelNavigationCss -notmatch '\.journal-chronology \.chronology-track\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)') { throw 'The desktop Travel gallery must fit five illustrated journals across without horizontal scrolling.' }
if ($travelDeferredMarkup -notmatch "(?s)<section class=`"posts travel-grid`".*?</section>\s*<section class=`"photo-explore`".*?</section>\s*<script>/\*[^<]*\*/\s*\(function\(\)\{var g=document\.querySelector\('\.travel-grid'\)[^<]*s\.className='travel-atlas travel-atlas--map'[^<]*\(document\.getElementById\('photo-explore'\)\|\|g\)\.after\(s\);s\.append\(h,m\);\}\)\(\);</script>" -or $chronologySource -match 'travel-atlas--map' -or $travelNavigationCss -notmatch '\.travel-timeline \.travel-atlas:not\(\.travel-atlas--map\)>\.photo-explore__map-heading,\.travel-timeline \.travel-atlas:not\(\.travel-atlas--map\)>\.travel-atlas__layout\{display:none\}') { throw 'Travel must place the atlas below the journals inline while parsing, never from the chronology runtime, and keep it out of the opening card until then.' }

if ([regex]::Matches($travelDeferredMarkup, 'data-journal-src="').Count -ne 10 -or [regex]::Matches($travelDeferredMarkup, 'data-journal-srcset="').Count -ne 10) {
    throw 'Travel must defer all ten responsive journal covers until their visible presentation approaches.'
}

# Timeline scenes (8 Nov 2026): the ten scene SVGs were about 60 KB of the page's 75 KB
# gzipped and delayed the phone's CSS. They ship as one versioned file instead: the page
# keeps ten empty fixed-size slots, wider screens preload the file beside the CSS, phones
# fetch it at load (or when a scene comes on screen), and the phone rail still borrows
# the single desktop copy. 240 KB is the scenes' share of the old 320 KB page budget.
Assert-FileSizeBudget 'assets\data\travel-scenes.svg' 240
$travelScenes = Get-Content -LiteralPath (Join-Path $dist 'assets\data\travel-scenes.svg') -Raw -Encoding UTF8
$travelScenesRef = [regex]::Escape((Get-DistAssetRef 'assets/data/travel-scenes.svg'))
$travelChronologyMarkup = [regex]::Match($travelDeferredMarkup, '(?s)<section aria-labelledby="chronology-title".*?</section>').Value
if ($travelChronologyMarkup -notmatch ('^<section aria-labelledby="chronology-title" class="journal-chronology" data-scenes="' + $travelScenesRef + '">') -or $travelChronologyMarkup -match '<svg\b' -or [regex]::Matches($travelChronologyMarkup, '<span aria-hidden="true" class="authored-scene[^"]*"[^>]*\bdata-scene="\d"[^>]*></span>').Count -ne 10 -or $travelDeferredMarkup -notmatch ('(?s)<head>.*<script>matchMedia\(''\(min-width: 737px\)''\)\.matches&&\(self\.scenes=fetch\(''' + $travelScenesRef + ''',\{priority:''low''\}\)\)\.catch\(\(\)=>\{\}\)</script>.*</head>') -or $travelScenes -notmatch '^<svg xmlns="http://www\.w3\.org/2000/svg"><svg\b' -or [regex]::Matches($travelScenes, '<svg\b').Count -ne 11) {
    throw 'Travel must ship its ten timeline scenes in the versioned travel-scenes.svg (fetched from the head on wider screens), leaving ten empty scene slots and no inline SVG in the chronology.'
}
# Without JavaScript the artwork never arrives, so the static timeline folds its empty slots.
if ((Get-Content -LiteralPath (Join-Path $dist 'assets\css\noscript.css') -Raw -Encoding UTF8) -notmatch '\.journal-chronology \.authored-scene\{display:none\}') { throw 'Without JavaScript the travel timeline must fold its empty scene slots (noscript.css).' }
if ($chronologySource -notmatch 'pending=\(self\.scenes\|\|fetch\(source\.dataset\.scenes\)\)' -or $chronologySource -notmatch "source\.querySelectorAll\('\.chronology-trip \.authored-scene'\)\.forEach\(\(art,i\)=>svgs\[i\]&&art\.append\(svgs\[i\]\)\)" -or $chronologySource -notmatch "matchMedia\('\(min-width:737px\)'\)\.matches\)load\(\);else addEventListener\('load',load\)" -or $chronologySource -notmatch "e\.svg=e\.svg\|\|e\.home\.querySelector\('svg'\);if\(e\.svg\)\(media\.matches\?e\.art:e\.home\)\.append\(e\.svg\)" -or $chronologySource -notmatch "source\.addEventListener\('scenes-ready',share\)") {
    throw 'The chronology runtime must fetch the scenes on wider screens at once and on phones at load or on approach, fill the desktop slots, and hand each single SVG to the phone rail.'
}

# 30 -> 31: journal lede leading and the Australia hero gap and intro treatment (Oct 2026).
# 31 -> 32 (24 Oct 2026): routes folded at build time, and deep links keep each day's date in view.
# 32 -> 40 (18 Nov 2026): the route stops' place card (bottom sheet on phones, centred card on desktop), place chips that filter a day's photos, the trip-at-a-glance line (Add-TripStats) and the inline day maps (Add-RouteMaps).
# 40 -> 43 (18 Nov 2026, review fixes): day maps beside the stops on desktop, edge markers and the "Not mapped" line; the card's compact phone sheet; photo-count tags and the chips' fixed All. Every journal pays for these though only route-photo journals use them; splitting them into their own sheet is the next step if this grows.
# 43 -> 44 (18 Nov 2026, owner): the Klook tour line with its inline mark on Chengdu Days 5-6.
# 44 -> 41 (18 Nov 2026, owner): the day maps were removed ("extremely ugly"); the place card, chips, trip line and Klook line remain.
# 41 -> 42 (18 Nov 2026, owner): the place card's professional layout (eyebrow, one primary action, two map buttons with drawn pins), the place filter as text tabs, and the Klook ticket lines.
# 42 -> 43 (18 Nov 2026, owner): the phone round K1, K5 and K7 (one-photo rows, tighter day headings, name-only summaries) and the polish round's card and summary rules.
# 43 -> 44 (18 Nov 2026, owner): the Trip.com price mark and the full-bleed page's desktop strip hairline (44,083 bytes).
# 44 -> 45 (19 Nov 2026, owner: "do the recommended"): the phone caption band G (left-aligned Source Sans, 50px with names on one line, 37px for one-line galleries, Chinese top lines) and its font stack over the Raleway rules (45,302 bytes).
# 45 -> 46 (27 Nov 2026, owner-approved from lab/visual-ideas): every journal's editorial opening (Japan's rules widened to all ten) and the desktop lead photo per day.
# 46 -> 47 (12 Dec 2026): the phone chapter picker beside the trip stats.
# 47 -> 53 (15 Dec 2026): illustrated covers and coordinated controls. Only
# the current trip's colours and drawing appear in its markup.
Assert-FileSizeBudget 'assets\css\travel-journal.css' 53
Assert-FileSizeBudget 'assets\css\place-tag.css' 4
Assert-FileSizeBudget 'assets\js\place-tag.js' 4
# Photo search styles live in their own route bundle because travel-map-page.css
# sits within a few hundred bytes of its cap (Oct 2026).
# 10 -> 11: partial-match reason line, Oct 2026.
# 11 -> 16: approved photo postcards and random-moment preview (Oct 2026).
# 16 -> 19 KB (18 Oct 2026): approved borderless Surprise me layout, with uncropped responsive photos.
Assert-FileSizeBudget 'assets\css\travel-search.css' 19
# 12 -> 22: the Cloud Anomaly card's anomaly peek (two chips with mini previews and
# two small chart cards, Oct 2026) adds about 9 KB of route-only CSS.
# 22 -> 24: the third chart chip, equal-width chips with an open arrow and phone/tablet tiles (Oct 2026).
# 24 -> 48 (5 Nov 2026): the Work layouts and internship entries moved here
# from shared custom.css, which every page loads (about 17 KB).
Assert-FileSizeBudget 'assets\css\experience-page.css' 48
# The Work walkthrough (14 Dec 2026): three container layouts of one console, each scene fitted to a fixed panel.
# 54 -> 88 (15 Dec 2026): round 11 and the dark band of the top study (the navy band, the new header type and layout),
# carried over rule for rule from the approved preview (lab/port-r11); about 84 KB once stripped.
# 88 -> 96 (15 Dec 2026): round 12, the Flag step as a log search and the header with the job title first; the old hash
# comparison's rules are dropped by the port, about 94 KB once stripped.
# 96 -> 100 (15 Dec 2026): the research round (findings under each step, the Execution lead, the project label and the second
# card's result line), about 98 KB once stripped.
Assert-FileSizeBudget 'assets\css\work-hunt.css' 100
Assert-FileSizeBudget 'assets\js\work-hunt.js' 18
Assert-FileSizeBudget 'assets\css\personal-page.css' 32
# 63 -> 74 (9 Nov 2026): the dark showcase, Nag-bot's Day theme, Finance's dark theme,
# Nag-bot's board and stickers, and the More features rows.
# 74 -> 76 (9 Nov 2026): Travel Packing's demo head is the app's boarding pass, with the plane on its progress line.
# 76 -> 77 (9 Nov 2026): the demo pass's PACKED stamp and plane marker.
# 77 -> 78 (26 Nov 2026): SquashBot's chat wallpaper inlined as a data URI. It was the
# page's largest paint and only requested once projects.js drew the chat: phone LCP
# 4.2 s to 1.7 s on a priority-ordered Slow 4G server, 2.6 s to 2.1 s under DevTools.
# 78 -> 79 (12 Dec 2026): the phone project picker.
Assert-FileSizeBudget 'assets\css\projects.css' 79
# 69 -> 70 (9 Nov 2026): the loader for Travel Packing's laptop; the page stays under 80 KB.
# 70 -> 71 (17 Nov 2026): the More features page counter and arrows (owner-approved that day); the page stays under its 80 KB code ceiling.
Assert-FileSizeBudget 'assets\js\projects.js' 55
Assert-FileSizeBudget 'assets\js\projects-finance.js' 26
# The final demo loads only near its section or after selection.
Assert-FileSizeBudget 'assets\js\projects-clear.js' 18
Assert-FileSizeBudget 'assets\js\projects-shots.js' 18
Assert-FileSizeBudget 'assets\js\projects-packing.js' 13
Assert-FileSizeBudget 'assets\css\projects-packing.css' 17
# projects-laptop.js is injected on wide screens by projects.js (Travel Packing's laptop, 9 Nov 2026),
# so it is outside the per-page <script src> ceiling and carries its own budget, styles and the
# demo's sample items included.
# 14 -> 18 (9 Nov 2026): the laptop's list head is the app's boarding pass, as the phone demo's is.
Assert-FileSizeBudget 'assets\js\projects-laptop.js' 18
# projects-companions.js loads the same way (9 Nov 2026): Finance's laptop and the bots' lock screens.
Assert-FileSizeBudget 'assets\js\projects-companions.js' 12
# place-card.js (18 Nov 2026): the route stops' place card, loaded by gallery.js as the first route box with a card stop nears the screen, or on the first tap.
# 8 -> 9 (18 Nov 2026, owner): every journal gets the card, so it names Japanese stops in Japanese and
# shows Amap only for a place with a Chinese name.
Assert-FileSizeBudget 'assets\js\place-card.js' 9
# gallery-viewer.js (18 Dec 2026): the photo viewer, moved out of gallery.js so the journals keep room under
# their 80 KB ceiling; gallery.js fetches it after load or at the first press on a photo.
# 36 -> 45 (22 Dec 2026, owner: "Build all four"): photos follow a sideways finger and grow from their tiles.
Assert-FileSizeBudget 'assets\js\gallery-viewer.js' 45
# prewed-lean.js (22 Dec 2026, owner: "Build it"): Pre-wedding leans in to its book in place of that viewer.
Assert-FileSizeBudget 'assets\js\prewed-lean.js' 18
# Pinned journal map (16 Dec 2026, owner: "Build it"): journal-map.js, its stylesheet and a journal's route data are
# fetched by desktop windows after load (travel-nav.js), outside the 80 KB ceiling like place-card.js. MapLibre GL is
# vendored (about 940 KB raw, 250 KB over the wire) and fetched only when the map shows.
# 44 KB since 17 Dec 2026 (was 40): the frame-by-frame review's fixes (gaps in the draw-on, waiting for tiles, refits).
Assert-FileSizeBudget 'assets\js\journal-map.js' 44
Assert-FileSizeBudget 'assets\css\journal-map.css' 12
# The tinted page and day seals, linked only by journals whose theme sets "surface" or "seal".
Assert-FileSizeBudget 'assets\css\journal-paper.css' 3
# Masonry, lightbox and event context bar, split out of shared custom.css (5 Nov 2026).
# 15 -> 16 (18 Nov 2026, owner): the sideways-phone viewer layout (mockup K3), the place strip's reserved row and the route price rules a full review asked for.
Assert-FileSizeBudget 'assets\css\gallery.css' 16
Assert-FileSizeBudget 'assets\css\icons.css' 4
if ($iconsCss -match '@font-face|fontawesome-webfont' -or [regex]::Matches($iconsCss, '\.\bfa-[a-z0-9-]+::before').Count -ne 3) { throw 'The minimal icon stylesheet must map exactly the selected self-hosted page icons without a webfont.' }
# Only the three CSS masks and the Personal symbol sheet belong in the live icon directory.
$iconRoot = Join-Path $dist 'assets\icons'
$iconFiles = @(Get-ChildItem -LiteralPath $iconRoot -Filter '*.svg' -File -Recurse)
$iconMasks = [regex]::Matches($iconsCss, '\.\./icons/(fontawesome/[\w/-]+\.svg)')
if ($iconMasks.Count -ne 3 -or $iconFiles.Count -ne ($iconMasks.Count + 1)) { throw 'Publish only the icon masks used in icons.css and the Personal symbol sheet.' }
foreach ($mask in $iconMasks) {
    if (-not (Test-Path -LiteralPath (Join-Path $iconRoot $mask.Groups[1].Value) -PathType Leaf)) { throw "Missing icon mask: $($mask.Groups[1].Value)" }
}
if (-not (Test-Path -LiteralPath (Join-Path $iconRoot 'fontawesome\LICENSE.txt')) -or
    ($iconFiles | Where-Object DirectoryName -Like '*\fontawesome\*' | Measure-Object Length -Sum).Sum -gt 24KB) { throw 'The Font Awesome licence is missing or its SVG subset exceeds 24 KB.' }
if (Get-ChildItem -LiteralPath (Join-Path $dist 'assets\fonts') -Filter 'fontawesome*' -File) { throw 'The retired Font Awesome webfont is still published.' }
# The Merriweather files are static single-weight instances of the upstream
# variable font; a regression back to the ~95KB variable files doubles the
# body-font payload on every page. Since 15 Nov 2026 they, Raleway and both
# Source Sans cuts are also cut to the characters the site sets
# (tools/fonts/subset-latin.py); the budgets sit below the full latin files
# (43-48, 22, 15 and 14 KB) so those never ship again.
foreach ($merriweatherCut in @('merriweather-300-latin', 'merriweather-700-latin', 'merriweather-300-italic-latin', 'merriweather-700-italic-latin')) {
    Assert-FileSizeBudget "assets\fonts\$merriweatherCut.woff2" 37
}
Assert-FileSizeBudget 'assets\fonts\raleway-400-latin.woff2' 20
Assert-FileSizeBudget 'assets\fonts\source-sans-pro-900-latin.woff2' 13
# Source Sans Pro 700 is a static latin instance of the ~170 KB Source Sans 3
# variable font (README.md, "Fonts"); the variable file must never ship.
Assert-FileSizeBudget 'assets\fonts\source-sans-pro-700-latin.woff2' 14
# The Shopee peek's Figtree cuts are static, ASCII-only instances of the
# ~62 KB variable font (README.md, "Fonts"); the variable file must never ship.
foreach ($figtreeCut in @('figtree-400-ascii', 'figtree-500-ascii', 'figtree-700-ascii')) {
    Assert-FileSizeBudget "assets\fonts\$figtreeCut.woff2" 8
}
# The League peek's lettering fonts hold only the scene's glyphs (README.md, "Fonts").
foreach ($leagueCut in @('playfair-900-italic-league', 'librebaskerville-400-league', 'librebaskerville-400-italic-league', 'figtree-400-bullet')) {
    Assert-FileSizeBudget "assets\fonts\$leagueCut.woff2" 6
}
# Projects' Archivo is the variable font cut to the characters the page sets
# (tools/fonts/subset-archivo.py, README.md "Fonts"); the 88 KB latin file must never ship.
Assert-FileSizeBudget 'assets\fonts\archivo-latin.woff2' 56
# Home keeps Archivo's weight axis and uses the italic face only for Wan.
Assert-FileSizeBudget 'assets\fonts\archivo-home.woff2' 21
Assert-FileSizeBudget 'assets\fonts\about-text.woff2' 6
Assert-FileSizeBudget 'assets\fonts\about-headings.woff2' 5
Assert-FileSizeBudget 'assets\fonts\about-name.woff2' 3
Assert-FileSizeBudget 'assets\fonts\about-links.woff2' 8
Assert-FileSizeBudget 'images\projects\picker-scenes.svg' 7
Assert-FileSizeBudget 'assets\fonts\merriweather-projects.woff2' 5
# Journal banners most frequently selected on high-density phones.
Assert-FileSizeBudget 'images\travel\2023_perth\day2\porpoise_bay_02-phone-800.avif' 75
Assert-FileSizeBudget 'images\travel\2024_germany\kleve\kleve1-phone-800.avif' 79
Assert-FileSizeBudget 'images\travel\2025_japan\japan_banner_japan-phone-1200.avif' 83
Assert-FileSizeBudget 'assets\fonts\merriweather-wan.woff2' 2
# House's signature name, cut by tools/fonts/subset-house.py (20 Dec 2026).
Assert-FileSizeBudget 'assets\fonts\raleway-400-signature.woff2' 6
# Pre-wedding's names, cut by tools/fonts/subset-prewed.py (21 Dec 2026).
Assert-FileSizeBudget 'assets\fonts\merriweather-300-italic-names.woff2' 4
Assert-FileSizeBudget 'assets\fonts\libre-caslon-400-house.woff2' 8
Assert-FileSizeBudget 'assets\fonts\figtree-700-house.woff2' 2
Assert-FileSizeBudget 'assets\fonts\libre-caslon-italic-house.woff2' 4
$mainCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\main.css') -Raw -Encoding UTF8
# Nov 2026: the latin-ext faces hold only the latin-ext letters the site sets
# (pinyin tones, Japanese long vowels; README.md, "Fonts"). The full ~37 KB
# Google files were fetched at top priority beside the banner for a few
# letters. Text outside the subset would silently fall back to Georgia or
# Arial, so any latin-ext character in the built pages, scripts or data must
# be in every subset's unicode-range.
$latinExtCuts = @('merriweather-300-latin-ext', 'merriweather-700-latin-ext', 'merriweather-300-italic-latin-ext', 'merriweather-700-italic-latin-ext', 'raleway-400-latin-ext', 'source-sans-pro-900-latin-ext')
foreach ($latinExtCut in $latinExtCuts) {
    Assert-FileSizeBudget "assets\fonts\$latinExtCut-used.woff2" 6
    if (Test-Path -LiteralPath (Join-Path $dist "assets\fonts\$latinExtCut.woff2")) { throw "The full $latinExtCut.woff2 is published again; ship the -used subset (tools/fonts/subset-latin-ext.py)." }
}
function ConvertFrom-UnicodeRange([string]$Range) {
    $points = New-Object 'System.Collections.Generic.HashSet[int]'
    foreach ($part in $Range -split ',') {
        $bounds = $part.Trim() -replace '^U\+', '' -split '-'
        $low = [Convert]::ToInt32($bounds[0], 16)
        $high = if ($bounds.Count -gt 1) { [Convert]::ToInt32($bounds[1], 16) } else { $low }
        for ($cp = $low; $cp -le $high; $cp++) { [void]$points.Add($cp) }
    }
    return , $points
}
$latinExtRanges = @([regex]::Matches($mainCss, 'src:\s*url\("\.\./fonts/[a-z0-9-]+-latin-ext-used\.woff2"\)\s*format\("woff2"\);\s*unicode-range:\s*([^;]+);') | ForEach-Object { ($_.Groups[1].Value -replace '\s+', '') })
if ($latinExtRanges.Count -ne $latinExtCuts.Count -or @($latinExtRanges | Sort-Object -Unique).Count -ne 1) { throw "main.css must declare all $($latinExtCuts.Count) -latin-ext-used faces with one shared unicode-range; rerun tools/fonts/subset-latin-ext.py." }
$latinExtCovered = ConvertFrom-UnicodeRange $latinExtRanges[0]
# Google Fonts' latin-ext range minus its latin one (latin wins the overlap).
$latinExtOnly = ConvertFrom-UnicodeRange 'U+100-2BA,U+2BD-2C5,U+2C7-2CC,U+2CE-2D7,U+2DD-2FF,U+304,U+308,U+329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
$latinExtOnly.ExceptWith((ConvertFrom-UnicodeRange 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'))
$latinExtUsed = New-Object 'System.Collections.Generic.HashSet[int]'
$latinExtUncovered = @()
$latinExtClass = '[{0}-{1}{2}-{3}{4}-{5}{6}{7}-{8}{9}-{10}]' -f [char]0x100, [char]0x2FF, [char]0x1D00, [char]0x1EFF, [char]0x20A0, [char]0x20C0, [char]0x2113, [char]0x2C60, [char]0x2C7F, [char]0xA720, [char]0xA7FF
# 15 Nov 2026: the latin faces (Merriweather 300/700 and both italics, Raleway
# 400, Source Sans Pro 700 and 900) hold ASCII, U+00A0, the combining marks,
# General Punctuation and only the other latin characters the site sets
# (tools/fonts/subset-latin.py, README.md "Fonts"). A missing character would
# silently render in Georgia or Arial, so every character of Google's latin
# range in the built pages, scripts or data (escapes read too, both cases)
# must be in the faces' shared unicode-range, which the script writes.
$latinCuts = @('merriweather-300-latin', 'merriweather-700-latin', 'merriweather-300-italic-latin', 'merriweather-700-italic-latin', 'raleway-400-latin', 'source-sans-pro-700-latin', 'source-sans-pro-900-latin')
$latinRanges = @([regex]::Matches($mainCss, 'src:\s*url\("\.\./fonts/(?:' + ($latinCuts -join '|') + ')\.woff2"\)\s*format\("woff2"\);\s*unicode-range:\s*([^;]+);') | ForEach-Object { ($_.Groups[1].Value -replace '\s+', '') })
if ($latinRanges.Count -ne $latinCuts.Count -or @($latinRanges | Sort-Object -Unique).Count -ne 1) { throw "main.css must declare all $($latinCuts.Count) latin faces with one shared unicode-range; rerun tools/fonts/subset-latin.py." }
$latinCovered = ConvertFrom-UnicodeRange $latinRanges[0]
$latinRange = ConvertFrom-UnicodeRange 'U+0-FF,U+131,U+152-153,U+2BB-2BC,U+2C6,U+2DA,U+2DC,U+304,U+308,U+329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
$latinAlways = ConvertFrom-UnicodeRange 'U+0-7F,U+A0,U+300-36F,U+2000-206F'
foreach ($cp in $latinAlways) { if ($latinRange.Contains($cp) -and -not $latinCovered.Contains($cp)) { throw ('The latin faces'' unicode-range lacks U+{0:X4}, which they always keep; rerun tools/fonts/subset-latin.py.' -f $cp) } }
$latinScanPoints = New-Object 'System.Collections.Generic.HashSet[int]'
$latinScanPoints.UnionWith($latinRange)
$latinScanPoints.ExceptWith($latinAlways)
$latinClass = '[' + (-join @($latinScanPoints | Sort-Object | ForEach-Object { [char]$_ })) + ']'
$latinUsed = New-Object 'System.Collections.Generic.HashSet[int]'
$latinUncovered = @()
function Add-LatinCharacter([int]$Cp, [string]$Where) {
    $char = [char]$Cp
    foreach ($variant in @($Cp, [int][char]::ToUpperInvariant($char), [int][char]::ToLowerInvariant($char))) {
        if (-not $latinScanPoints.Contains($variant) -or -not $script:latinUsed.Add($variant)) { continue }
        if (-not $latinCovered.Contains($variant)) { $script:latinUncovered += ('U+{0:X4} ({1}) in {2}' -f $variant, [char]$variant, $Where) }
    }
}
# -Include is ignored beside -LiteralPath in Windows PowerShell 5.1, so filter by extension.
$latinExtScan = Get-ChildItem -LiteralPath $dist -Recurse -File | Where-Object { @('.html', '.js', '.json', '.css', '.svg') -contains $_.Extension -and $_.FullName.Substring($dist.Length) -notmatch '^\\(images|assets\\vendor)\\' }
foreach ($scanFile in $latinExtScan) {
    $rawText = Get-Content -LiteralPath $scanFile.FullName -Raw -Encoding UTF8
    # Scripts set entities through innerHTML (gallery.js, projects.js), so
    # pages, scripts, data and SVG are all read with their entities decoded.
    $scanText = if ($scanFile.Extension -eq '.css') { $rawText } else { [System.Net.WebUtility]::HtmlDecode($rawText) }
    $scanWhere = $scanFile.FullName.Substring($dist.Length + 1)
    $latinSeen = New-Object 'System.Collections.Generic.HashSet[int]'
    foreach ($match in [regex]::Matches($scanText, $latinClass)) { if ($latinSeen.Add([int][char]$match.Value)) { Add-LatinCharacter ([int][char]$match.Value) $scanWhere } }
    # Escapes a script, data file or stylesheet sets as text: \u00b7, \u{b7}, \b7.
    # A page's escapes are read only inside its inline <script> elements.
    $escapePattern = if ($scanFile.Extension -eq '.css') { '\\([0-9A-Fa-f]{1,6})' } elseif ($scanFile.Extension -ne '.svg') { '\\u(?:\{([0-9A-Fa-f]{1,6})\}|([0-9A-Fa-f]{4}))' } else { $null }
    $escapeText = if ($scanFile.Extension -eq '.html') { -join @([regex]::Matches($rawText, '(?is)<script\b[^>]*>(.*?)</script>') | ForEach-Object { $_.Groups[1].Value }) } else { $rawText }
    if ($escapePattern) {
        foreach ($match in [regex]::Matches($escapeText, $escapePattern)) {
            $hex = if ($match.Groups[1].Success) { $match.Groups[1].Value } else { $match.Groups[2].Value }
            $cp = [Convert]::ToInt32($hex, 16)
            if ($cp -le 0xFFFF -and $latinScanPoints.Contains($cp)) { Add-LatinCharacter $cp "$scanWhere (escaped)" }
        }
    }
    foreach ($match in [regex]::Matches($scanText, $latinExtClass)) {
        # text-transform renders the other case too ("Nagoya-jo" with a
        # macron is set in capitals on the Japan page).
        $char = [char]$match.Value
        foreach ($cp in @([int]$char, [int][char]::ToUpperInvariant($char), [int][char]::ToLowerInvariant($char))) {
            if (-not $latinExtOnly.Contains($cp) -or -not $latinExtUsed.Add($cp)) { continue }
            if (-not $latinExtCovered.Contains($cp)) { $latinExtUncovered += ('U+{0:X4} in {1}' -f $cp, $scanFile.FullName.Substring($dist.Length + 1)) }
        }
    }
}
if ($latinExtUncovered.Count) { throw "Latin-ext characters outside the font subsets: $($latinExtUncovered -join '; '). Run python -I tools/fonts/subset-latin-ext.py, then rebuild." }
$latinExtStale = @($latinExtCovered | Where-Object { -not $latinExtUsed.Contains($_) })
if ($latinExtStale.Count) { Write-Warning ("The latin-ext subsets still carry characters the site no longer uses: " + (($latinExtStale | ForEach-Object { 'U+{0:X4}' -f $_ }) -join ', ') + '. Rerun tools/fonts/subset-latin-ext.py to drop them.') }
if ($latinUncovered.Count) { throw "Characters the latin fonts must draw but their subsets lack: $($latinUncovered -join '; '). Run python -I tools/fonts/subset-latin.py, then rebuild." }
$latinStale = @($latinCovered | Where-Object { $latinScanPoints.Contains($_) -and -not $latinUsed.Contains($_) })
if ($latinStale.Count) { Write-Warning ("The latin font subsets still carry characters the site no longer uses: " + (($latinStale | ForEach-Object { 'U+{0:X4}' -f $_ }) -join ', ') + '. Rerun tools/fonts/subset-latin.py to drop them.') }
# Nov 2026: photo-led pages no longer preload Merriweather, so their first
# screen paints in the fallback; plain Georgia rewrapped Silicon Valley's lede.
if ($sharedCustomCss -notmatch '--font-body:\s*"Merriweather", "Merriweather Fallback", Georgia, serif;' -or $mainCss -notmatch '(?s)@font-face\s*\{[^}]*font-family:\s*"Merriweather Fallback";[^}]*font-weight:\s*100 500;[^}]*src:\s*local\("Georgia"\);[^}]*size-adjust:\s*10[5-6](?:\.\d)?%') { throw 'The body stack must name the size-adjusted "Merriweather Fallback" face (Nov 2026 swap reflow fix).' }
if ($sharedCustomCss -notmatch '--font-display:\s*"Source Sans Pro", "Source Sans Fallback", Helvetica, sans-serif;' -or $mainCss -notmatch '(?s)@font-face\s*\{[^}]*font-family:\s*"Source Sans Fallback";[^}]*font-weight:\s*600 900;[^}]*src:\s*local\("Arial Bold"\)[^}]*size-adjust:\s*8[0-9]%') { throw 'The display stack must name the size-adjusted "Source Sans Fallback" face (Oct 2026 cold-load reflow fix).' }
# Published CSS carries no comments, so bundle ownership is checked by a
# selector from each route-owned block instead of its heading.
foreach ($cssFile in Get-ChildItem -LiteralPath (Join-Path $dist 'assets\css') -Filter '*.css') {
    if ((Get-Content -LiteralPath $cssFile.FullName -Raw -Encoding UTF8) -match '/\*(?!!)') { throw "Published CSS still contains comments: $($cssFile.Name). Rebuild with tools/site.ps1 build." }
}
if ($iconsCss -notmatch '^/\*!(?:(?!\*/)[\s\S])*Font Awesome Free is licensed under CC BY 4\.0') { throw 'icons.css must keep the Font Awesome licence notice.' }
if ($sharedCustomCss -match '#main > \.travel-archive-heading \{|#main header\.travel-journal__hero \{|\.journal-crumb \{|#main \.travel-journal__hero \.journal-intro \{|\.page-skills \.skills-heading::before \{') { throw 'Generated shared custom.css still contains a route-owned block.' }
if ($travelMapPageCss -notmatch '\.travel-atlas \{' -or $travelMapPageCss -notmatch '#main > \.travel-archive-heading \{') { throw 'Travel index CSS bundle is missing its atlas or archive block.' }
if ($travelJournalCss -notmatch '#main header\.travel-journal__hero \{' -or $travelJournalCss -notmatch '\.journal-crumb \{' -or $travelJournalCss -notmatch '#main \.travel-journal__hero \.journal-intro \{') { throw 'Travel journal CSS bundle is missing a journal-owned block.' }
if ($experiencePageCss -notmatch '#selected-work \{' -or $experiencePageCss -match 'portfolio-headline \{' -or $sharedCustomCss -notmatch '#main > \.portfolio-headline \{' -or $personalPageCss -notmatch '\.personal-timeline-page > \.personal-timeline \{') { throw 'A page-specific CSS bundle is missing its route-owned rules.' }
Assert-FileSizeBudget 'assets\js\main.js' 18
# 14 -> 20: the hunt lens (11 Nov 2026) adds the lens mesh, hunts and touch drift.
# 20 -> 25: sonar (11 Nov 2026) adds hidden threats that stay found, the lens lean and the find waves.
Assert-FileSizeBudget 'assets\js\canvas-background.js' 25
# The hidden pictures load after the page (22 Dec 2026), outside the 80 KB ceiling. 12 KB of it is the globe's land.
# 56 -> 60 (22 Dec 2026): the mouse leads the pictures, and each picture for a mouse is fetched at its first hover.
# 60 -> 62 (23 Dec 2026): the pictures follow the reduced motion setting as it changes, and the cats share the hunt's small canvas.
# 62 -> 68 (23 Dec 2026): on a phone each further tap plays what happens next, in all four plain pictures.
# 68 -> 70 (23 Dec 2026): the globe turns under a hand. The hero's two page buttons and their styles left the page.
# 70 -> 71 (23 Dec 2026): left alone, the lines gather round a waiting light as a clue, lean in to the mouse, and a
# press that misses is answered by a ring. The faint wave it replaces left.
# 71 -> 65 (25 Dec 2026, night): the frame round the squash match moved to squash.js, on the page of its own that the
# owner asked for ("make a separate url for squash game so it doesnt clog main page and loading"). 69.9 KB built before, 62.8 KB now.
Assert-FileSizeBudget 'assets\js\hero-finds.js' 65
# work 30 -> 34 (23 Dec 2026): after the find the hunt goes on (linked entries, threads from other screens, the chain,
# the verdict), and two look-alikes can be ruled out. Fetched at the first hover, about 10 KB gzipped.
# work 34 -> 36 (23 Dec 2026): each hunt asks a question, marks what to check, can come back clean, and hands over.
# projects 30 -> 50 (23 Dec 2026): the squash match gained a choice of serve and box, held power, legs, a Club coach,
# bot errors, an end card and its own styles (3 KB moved out of home.css). Only Play game fetches it, about 16 KB gzipped.
# projects 50 -> 53 (23 Dec 2026): players and rackets redrawn from match photographs, and the floating T.
# work 36 -> 37 (23 Dec 2026): a phone's wall has its own grid of six larger screens.
# projects 53 -> 57 (23 Dec 2026): both players are right-handed. Each is a jointed body that turns to the side
# wall for a backhand or a forehand, with arms and legs solved in the court's own space. About 20 KB gzipped.
# projects 57 -> 129 (24 Dec 2026): the match the owner played all day in the lab and asked to ship ("Raise it", to
# raising this limit to fit the full build): calls and reasons on the wall, power in every shot, sound with a master
# stage and a volume slider, out balls, point and game endings, the nick, replay and player review, the keyframed
# figure. 125.8 KB built, about 44 KB gzipped, in one file that only Play game fetches.
# projects 129 -> 167 (25 Dec 2026): 125.9 KB built before, 164.2 KB now (about 56 KB gzipped). Space dives, the sound
# is built from measured recordings, spectators sit in stands, the review ends on a decision card, and the panels are
# redrawn. Still one file that only Play game fetches.
# projects 167 -> 232 (25 Dec 2026, night): 164.2 KB built before, 229.3 KB now (about 77 KB gzipped). The marker's voice
# (its clips are separate files), the level popup, the back wall boast, tight balls, a bot that dives and asks for
# reviews, doubtful pick-ups, and new poses. Limits are the built size plus 2 KB, set by the lab's ship.py.
# projects 232 -> 244 (25 Dec 2026, afternoon): 242.6 KB built (about 81 KB gzipped). A restart in the pause, serve poses, a
# follow-through, the receiver further back, the last pose held after a point, a dive that costs, safer lobs, a lit crowd and the result card.
# projects 244 -> 246 (25 Dec 2026, afternoon): 243.3 KB built (about 81 KB gzipped). Version 1.6 and 1.7: the version, a serve seldom
# swung at and missed, steering counted by time held, a truthful "Press again", and four cheers that rotate.
# projects 246 -> 252 (25 Dec 2026, evening): a court for each level (house lights, spotlights, a cameraman, boards), 2.9 KB built,
# with room for the movement fixes that follow. Owner: "maybe pro can have camera man and sponsor logo, etc?", "or spotlight?".
# projects 252 -> 258 (25 Dec 2026, late): version 2.6. The badge wipe on replays and reviews (1.5 KB), a review's reasons by
# Rule 8 (2 KB), the lofty ball that is no kill, the serve stance; with room for the power gauge that follows.
# projects 258 -> 264 (25 Dec 2026, late): version 2.9, a match of best of three or five chosen with the level (2.8 KB),
# with room for the between-games score bar that follows (about 2.5 KB). Owner: "maybe have an option for 3 or 5 games".
# projects 264 -> 268 (25 Dec 2026, night): versions 2.14 and 2.15. The Champion level (1.5 KB), How to play opened from
# the pause card and the level popup (1.4 KB) and two more Rule 8 rulings (0.9 KB).
# projects 268 -> 288 (26 Dec 2026): the polish pass the owner asked for ("review for polish and visual impressiveness").
# 2.16's fixes (1.5 KB) and 2.17's end-of-match sequence (3.9 KB), with room for the rest of the pass that follows:
# the replay camera and wipe, the live score's plate, the front wall and the light pools, a choice of colour.
# projects 288 -> 320 (26 Dec 2026): 2.20 left 3 KB. What the owner asked for next and its measured lab cost: a missed
# swing that says why and a review that judges interference (4.3 KB), the first screen as an arena preview (16 KB), a
# warm-up with music (12 KB), the show-court dressing (10 KB) and the break between games (10.6 KB), before minifying.
# projects 320 -> 352 (26 Dec 2026, 2.23): the break as a cut, the warm-up played on the match's own engine, tight
# walls with the choice of volley or bounce and the wall knock, and the mishit drive came to 7.4 KB built and left 1.3 KB.
# The room is for the court's look the owner is choosing in the lab (dressing, back glass wall, clothes, sponsor marks,
# event names and halls: about 22 KB before minifying). The match is fetched on its own page only, after Play.
# projects 352 -> 362 (26 Dec 2026, 2.26): tighter drives and length let go by, higher lobs and the way out of a dead back
# corner, and a bot that covers the front, steps aside and errs under pressure. 355.5 KB built, with 6 KB of room.
# projects 362 -> 372 (26 Dec 2026, 2.27): a crowd of people with reactions (4.5 KB), the review's original decision and
# overhead cut (2 KB), the handshake (1.3 KB), back-corner advice held, boast quality, level steps (2.6 KB).
# projects 372 -> 377 (26 Dec 2026, 2.32): one clearing rule for both players, chosen again as the other's line moves (2 KB),
# a let judged by a clear run with steering counted (0.8 KB), time and words for a review after a stroke (0.9 KB), standing
# off the side wall (1.2 KB), E named in the key list.
# projects 377 -> 379 (26 Dec 2026, 2.33): the warm-up's hint to share the ball and the walked change of sides (1.5 KB), one
# change of box a serve with time for the receiver (1 KB), a stretch that costs a front kill less and a nick only from a
# good position (0.3 KB), Low graphics, which draws the still parts of the court once (1.3 KB). 377.9 KB built.
# projects 379 -> 381 (26 Dec 2026, 2.34): the version and notes in the pause card (0.9 KB), a held drop that finds the nick and a
# lob serve that can be hit (0.5 KB), room at the side wall (0.4 KB), the nick in tiers and the back wall's bang (0.3 KB),
# Low graphics as the court alone (0.5 KB). 380.5 KB built.
# 2.38 adds the replay drawing adapter, protected frame restoration, lane checks and ordered controls.
# 386 -> 388 (27 Dec 2026): planted feet, the heel-first last stride and the cap drawn through the camera (1.5 KB, after folding the typeface).
# 388 -> 390 (27 Dec 2026): the tell of each shot in the preparation and the finish (1.4 KB, after folding the figure's always-on flags and a doubled drive finish).
# 390 -> 394 (27 Dec 2026, 2.39): the route behind the opponent and the bot's waiting side (1.6 KB), the swung volley and backhand drive (1.3 KB), both views in a saved clip and the body leaving a shot (0.6 KB). 393.5 KB built.
# 394 -> 395 (27 Dec 2026, 2.39.1): clear the receiver's run, hold the volley side, check advice and cache the Club floor. 394.9 KiB built.
$pictureBudget = @{ work = 37; travel = 30; personal = 30; projects = 395 }
foreach ($picture in @('work', 'travel', 'personal', 'projects')) {
    Assert-FileSizeBudget "assets\js\hero-$picture.js" $pictureBudget[$picture]
    if ($picture -ne 'projects' -and -not $homeHtml.Contains("data-$picture=`"" + (Get-DistAssetRef "assets/js/hero-$picture.js") + '"')) { throw "Home must name hero-$picture.js for hero-finds.js to fetch at the first hover." }
}
$heroFindsJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\hero-finds.js') -Raw -Encoding UTF8
# The squash match has its own page (25 Dec 2026). Only that page may name the match, and old links to it are sent on.
$squashHtml = Read-PageMarkup 'squash.html'
if (-not $squashHtml.Contains('data-game="' + (Get-DistAssetRef 'assets/js/hero-projects.js') + '"') -or -not $squashHtml.Contains('<script src="' + (Get-DistAssetRef 'assets/js/squash.js') + '">')) { throw 'Squash must load squash.js and name hero-projects.js for it.' }
foreach ($page in $pages) { if ($page.Name -ne 'squash.html' -and (Read-PageMarkup $page.Name) -match 'hero-projects\.js|squash(?:-duo|-touch|-opening)?\.js|audio/(?:marker|crowd|music|court)') { throw "$($page.Name) must not name the squash match or its voice." } }
if ($homeHtml -notmatch "location\.hash==='#squash'" -or $homeHtml -notmatch "location\.replace\('squash'\)" -or $heroFindsJs -notmatch "s\.play\.href = 'squash'") { throw 'Home must link to /squash and send its old #squash links there.' }
# 13 -> 14 (25 Dec 2026): the two-player row on the level popup, the match link and the way in to the second file.
# 14 -> 15 (25 Dec 2026, afternoon): the version at the foot of the first screen and the list of changes it opens.
# 15 -> 16 (25 Dec 2026, afternoon): the first screen's keys, Enter or P to play and a digit for a level.
# 16 -> 17 (25 Dec 2026, afternoon): full screen, by F or a button on the first screen and in the match.
# 17 -> 18 (25 Dec 2026, evening): How to play, its card's button, its ticks and the H key.
# 18 -> 20 (26 Dec 2026): the first screen as the arena, and the music that starts on it. About 19.3 KB built.
# 20 -> 21 (26 Dec 2026, 2.34): the list of changes opened from a pause, on the developer notes. About 20.2 KB built.
# 2.38 adds cancellable loads, failure handling, settings sync and a pause button. The replay stays separate.
# 2.39.2 checks for updates only when returning to the menu, with an explicit reload.
Assert-FileSizeBudget 'assets\js\squash.js' 31
# 2.38.1 adds the fixed camera, video encoder and swing estimates outside the initial page load.
Assert-FileSizeBudget 'assets\js\squash-replay.js' 28
if (-not $squashHtml.Contains('data-replay="' + (Get-DistAssetRef 'assets/js/squash-replay.js') + '"') -or $squashHtml -match '<(?:script|link)[^>]*squash-replay') { throw 'The optional 3D replay must be versioned and loaded only on request.' }
# A separate opening lets low graphics and reduced motion skip its download.
Assert-FileSizeBudget 'assets\js\squash-opening.js' 32
if (-not $squashHtml.Contains('data-opening="' + (Get-DistAssetRef 'assets/js/squash-opening.js') + '"') -or $squashHtml -match '<(?:script|link)[^>]*squash-opening') { throw 'The optional arena opening must be versioned and loaded only by squash.js.' }
# The match by touch (26 Dec 2026): the stick, the buttons and their styles, for a touch screen only, so that a
# keyboard never pays for them. 24.2 KB built, about 8.2 KB gzipped.
# 25 -> 27 (26 Dec 2026, 2.24): the stick's push up to volley and down to wait (0.4 KB) and the warm-up's Start match
# pill and hint (0.2 KB) took it to 25.5 KB. It is fetched on touch screens only.
# 2.38 handles cancelled slides, final frame updates and the Stats target.
Assert-FileSizeBudget 'assets\js\squash-touch.js' 30
if (-not $squashHtml.Contains('data-touch="' + (Get-DistAssetRef 'assets/js/squash-touch.js') + '"') -or $squashHtml -match '<(?:script|link)[^>]*squash-touch') { throw 'Squash must name squash-touch.js for squash.js, and never load it by itself.' }
# How to play: fetched only when opened, with its lessons.
# 18 -> 25 (25 Dec 2026, night): it opens on a grid of small replays to pick from, a step names its technique apart
# from its keys, and a step has the court's own sounds. About 24 KB built.
# 25 -> 29 (25 Dec 2026, late): the first view is a list in three groups beside one court that plays the row pointed at,
# with how much is done; a step says its group and place, is shown once and then handed over, and can be shown again.
# About 28.1 KB built.
# 2.38 verifies the downloaded lessons and resets input. 27 Dec 2026: three volley lessons in Advanced, about 31.7 KB built.
Assert-FileSizeBudget 'assets\js\squash-tutorial.js' 35
if (-not $squashHtml.Contains('data-how="' + (Get-DistAssetRef 'assets/js/squash-tutorial.js') + '"') -or -not $squashHtml.Contains('data-lessons="' + (Get-DistAssetRef 'assets/data/squash-lessons.json') + '"') -or $squashHtml -match '<(?:script|link)[^>]*squash-(?:tutorial|lessons)') { throw 'Squash must name squash-tutorial.js and its lessons for squash.js, and never load them by itself.' }
# The match for two (25 Dec 2026): the released game with a second player in place of the bot, the lobby and the
# connection. Nobody fetches it before hosting, joining or opening a match link. 303 KB built, about 95 KB gzipped.
# It follows hero-projects.js, so its limit is that file's plus 65.
# + 65 -> + 75 (26 Dec 2026, 2.23): the second player's warm-up strokes and the break for two.
# + 75 -> + 78 (26 Dec 2026, 2.31): the guest's E to volley, the warm-up side and the review tag named for each screen, the volley count.
Assert-FileSizeBudget 'assets\js\squash-duo.js' ($pictureBudget.projects + 78)
if (-not $squashHtml.Contains('data-duo="' + (Get-DistAssetRef 'assets/js/squash-duo.js') + '"') -or $squashHtml -match '<(?:script|link)[^>]*squash-duo') { throw 'Squash must name squash-duo.js for squash.js, and never load it by itself.' }
if ($squashHtml -notmatch ' data-relay="(?:wss://[a-z0-9.-]+)?"') { throw 'data-relay in squash.html is empty (no two-player option) or the wss:// address of the relay, with nothing after the host.' }
# 6 -> 7 (25 Dec 2026, afternoon): the same list's box.
# 7 -> 8 (25 Dec 2026, afternoon): the three levels by their keys under the Play button.
# 8 -> 9 (25 Dec 2026, evening): no site bar on the page, the way home, full screen and the version at the top.
# 9 -> 10 (25 Dec 2026, evening): the list of changes laid out as release notes.
# 10 -> 11 (25 Dec 2026, evening): the first screen as a game's menu (level cards, the keys of the match).
# 11 -> 12 (25 Dec 2026, evening): the list of changes with the newest release as a card.
# 12 -> 15 (25 Dec 2026, evening): the How to play card beside the court and its folded form.
# 15 -> 16 (26 Dec 2026): the layout fixes of 2.16 for windows of 820 px and narrower.
# 16 -> 18 (26 Dec 2026): the first screen as the arena, with its settings row. About 17.6 KB built.
# 18 -> 20 (26 Dec 2026, 2.29): the music level's slider on the first screen, and the dark backing of its top buttons.
# 20 -> 21 (26 Dec 2026, 2.36): How to play beside Play game on the first screen, and its line on a phone. 20,847 bytes built.
# 2.38 adds a retry button and the replay control. The dialog styles stay in the lazy module.
Assert-FileSizeBudget 'assets\css\squash.css' 33
if (-not $homeHtml.Contains('data-finds="' + (Get-DistAssetRef 'assets/js/hero-finds.js') + '"') -or $canvasJs -notmatch "getAttribute\('data-finds'\)") { throw 'Home must fetch hero-finds.js after load from the canvas script''s data-finds.' }
foreach ($find in [regex]::Matches($heroFindsJs, "sub: '[^']+', href: '([a-z]+)(?:#([a-z-]+))?'")) {
    $findPage = Join-Path $dist ($find.Groups[1].Value + '.html')
    if (-not (Test-Path -LiteralPath $findPage)) { throw "A hidden picture on Home links to a missing page: $($find.Value)" }
    if ($find.Groups[2].Success -and (Get-Content -LiteralPath $findPage -Raw -Encoding UTF8) -notmatch ('id="' + $find.Groups[2].Value + '"')) { throw "A hidden picture on Home links to a missing section: $($find.Value)" }
}
if ([regex]::Matches($heroFindsJs, "sub: '[^']+', href: '").Count -ne 4) { throw 'Home must keep its four hidden pictures.' }
Assert-FileSizeBudget 'assets\js\game.js' 15
Assert-FileSizeBudget 'assets\js\listing-effects.js' 8
Assert-FileSizeBudget 'assets\js\journal-progress.js' 4
# The three full detection charts share a single player on Work.
Assert-FileSizeBudget 'assets\js\anomaly-peek.js' 46
# photo-search.js is injected on demand by the travel page's discovery bootstrap, so
# it is outside the per-page <script src> ceiling and carries its own budget.
# 12 -> 14: quick-fill Try/Recent chips, Oct 2026.
# 14 -> 15: fuzzy matching as a fallback only, entity-safe highlights, Oct 2026.
# 15 -> 16: per-journal runs and the journal legend/filter row, Oct 2026.
# 16 -> 19: randomized Explore plus relevance, input and storage safeguards (Oct 2026).
# 19 -> 25: real photo postcards, trip-balanced Surprise me and lazy intent handoff (Oct 2026).
# 25 -> 26: retry recovery, reversible moments and responsive previews (Oct 2026).
# 26 -> 30 KB (18 Oct 2026): owner-approved decode-before-swap postcards, bounded
# loading/retry and stale-intent cancellation; search stays outside the initial-page bundle.
Assert-FileSizeBudget 'assets\js\photo-search.js' 30
if ($travel -match '<script\b[^>]*\bsrc="assets/js/photo-search\.js') { throw 'photo-search.js must stay lazily injected on the travel page, never a static <script src>.' }
if ($travel -notmatch 'data-search-script="assets/js/photo-search\.js\?v=[0-9a-f]{8}"') { throw 'The travel page must carry the versioned photo-search.js URL in data-search-script.' }
$photoSearchJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\photo-search.js') -Raw -Encoding UTF8
if ($photoSearchJs -notmatch 'function mixExplore' -or $photoSearchJs -notmatch 'img\.decode\(' -or $photoSearchJs -notmatch 'mix !== task' -or $photoSearchJs -notmatch 'prefers-reduced-motion: reduce') { throw 'Another mix must retain the old batch during decode and reject stale refreshes, with reduced-motion support.' }
# The readable bootstrap replaces the inline loader and defers the 63 KB atlas.
# 6 -> 7 KB (Oct 2026): preserve cold-submit and IME state before lazy search loads.
Assert-FileSizeBudget 'assets\js\travel-discovery.js' 7
Assert-FileSizeBudget 'assets\js\travel-map.js' 64
if ($travel -notmatch ('<script src="' + [regex]::Escape((Get-DistAssetRef 'assets/js/travel-discovery.js')) + '"') -or $travel -match '<script\b[^>]*\bsrc="assets/js/travel-map\.js' -or $travel -notmatch ('data-map-script="' + [regex]::Escape((Get-DistAssetRef 'assets/js/travel-map.js')) + '"')) { throw 'Travel must load the discovery bootstrap and defer the versioned atlas until approach or interaction.' }
if ($travel -notmatch '(?s)</template>\s*<script>/\* Inlined immediately' -or $travel -match '<!-- TRAVEL_SEED_BOOTSTRAP -->') { throw 'Travel must select its four seed postcards inline before the deferred runtime.' }
$exploreSeeds = [regex]::Match($travel, '(?s)<template id="photo-explore-seeds">(.*?)</template>').Groups[1].Value
if ([regex]::Matches($exploreSeeds, 'class="photo-explore__card"').Count -ne 24 -or [regex]::Matches($travel, 'class="photo-explore__card"').Count -ne 28 -or $travel -match '<!-- PHOTO_EXPLORE_') { throw 'Travel must ship 24 inert postcards and four no-JS fallback cards, all expanded by the build.' }
if ($travel -notmatch 'id="photo-results"[^>]*aria-labelledby="photo-results-title"' -or $travel -notmatch 'id="photo-search-status"[^>]*aria-live="polite"') { throw 'The travel page must ship the photo results landmark and its live status line before the search module loads.' }
if ($photoSearchJs -notmatch 'history\.replaceState' -or $photoSearchJs -notmatch 'data-search-index' -or $photoSearchJs -notmatch 'DEBOUNCE = 120' -or $photoSearchJs -notmatch 'object-position:' -or $photoSearchJs -notmatch 'photo\.fx') { throw 'photo-search.js must keep URL state in ?q=, read the index from data-search-index, debounce input at 120ms, and preserve authored focal points in result thumbnails.' }
$travelSearchCss = Get-Content -LiteralPath (Join-Path $dist 'assets/css/travel-search.css') -Raw -Encoding UTF8
# Surprise me was removed by owner decision on 18 Oct 2026; do not retain its hidden UI or runtime.
$travelDiscoveryJs = Get-Content -LiteralPath (Join-Path $dist 'assets/js/travel-discovery.js') -Raw -Encoding UTF8
if (($travel + $travelSearchCss + $photoSearchJs + $travelDiscoveryJs) -match 'Surprise me|photo-moment|photo-explore__surprise|photo-explore-moments|pickMoment|showMoment|seenMoments|momentHistory|data-explore-action="surprise"') { throw 'Travel must not ship the retired Surprise me viewer, controls, or moment runtime.' }
if ($travelSearchCss -notmatch '(?s)\.travel-atlas__layout\[hidden\]\s*\{[^}]*height:\s*0[^}]*visibility:\s*hidden' -or $travelSearchCss -match '(?s)\.travel-atlas__layout\[hidden\]\s*\{[^}]*display:\s*none') { throw 'A collapsed atlas must keep its width (zero height, hidden), never display: none; travel-map.js measures it on resize.' }
# The photo search index is fetched by photo-search.js on first use, never at
# page load. The full schema is 468 KB raw for 898 photos after the October
# 2026 Chengdu and Zhangjiajie journal; it remains compact when transferred.
# 480 -> 560: the index carries every tile alt because search ranks on it, and all
# 699 caption-copy alts across seven journals became descriptive sentences (Oct 2026),
# taking it from 480 KB to 520 KB; the headroom covers future journals in that style.
Assert-FileSizeBudget 'assets\data\photo-index.json' 560
if ($travel -notmatch ('data-search-index="' + [regex]::Escape((Get-DistAssetRef 'assets/data/photo-index.json')) + '"')) { throw 'The travel page must carry the versioned photo-index.json URL in data-search-index.' }
try {
    $photoIndex = Get-Content -LiteralPath (Join-Path $dist 'assets\data\photo-index.json') -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    throw "assets/data/photo-index.json does not parse: $($_.Exception.Message)"
}
if ($photoIndex.version -ne 2) { throw 'assets/data/photo-index.json must declare version 2 (compact reviewed covers).' }
if ($photoIndex.variants.Length -ne $photoIndex.photos.Count -or $photoIndex.variants -match '[^012]') { throw 'Every indexed photo must have a responsive variant flag.' }
for ($i = 0; $i -lt $photoIndex.photos.Count; $i++) {
    $photo = $photoIndex.photos[$i]
    $flag = $photoIndex.variants.Substring($i, 1)
    if ($flag -eq '0') { continue }
    # A JPEG photo's -480 thumb may be its WebP tier (5 Nov 2026); the base must still match.
    if ($photo.video -or $photo.w -le 480 -or $photo.src -cnotmatch '\.(?:jpg|webp)$' -or $photo.thumb -cnotmatch '-480\.(?:jpg|webp)$' -or ($photo.thumb -creplace '\.[^.]+$', '') -cne (($photo.src -creplace '\.[^.]+$', '') + '-480')) { throw "Unsafe responsive photo: $($photo.id)" }
    if ($photo.src -cmatch '\.webp$' -and $photo.thumb -cnotmatch '\.webp$') { throw "A WebP photo must keep a WebP -480 thumb: $($photo.id)" }
    if ($flag -eq '2' -and -not (Test-DistPath (($photo.thumb -replace '-480\.', '-800.') -replace '/', '\'))) { throw "Missing responsive sibling: $($photo.id)" }
}
$coverReviews = Get-Content -LiteralPath (Join-Path $root 'journals/explore-covers.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (@($photoIndex.covers).Count -ne $coverReviews.Count) { throw 'The photo index must include every reviewed discovery cover.' }
$publishedCovers = @{}
# Reviews by id, built once: a Where-Object scan per cover cost about 7 s (Nov 2026).
# Case-sensitive like -ceq; the first review with an id wins, like Select-Object -First 1.
$coverReviewsById = New-Object 'System.Collections.Generic.Dictionary[string,object]' ([System.StringComparer]::Ordinal)
foreach ($coverReview in $coverReviews) { $reviewId = [string]$coverReview.id; if (-not $coverReviewsById.ContainsKey($reviewId)) { $coverReviewsById[$reviewId] = $coverReview } }
foreach ($row in $photoIndex.covers) {
    if ($row.Count -notin @(2, 4) -or ($row[0] -isnot [int] -and $row[0] -isnot [long]) -or $row[0] -lt 0 -or $row[0] -ge $photoIndex.photos.Count -or @($row[1]).Count -eq 0) { throw 'Invalid compact discovery cover.' }
    $photo = $photoIndex.photos[$row[0]]
    $topics = @(foreach ($position in $row[1]) {
        if (($position -isnot [int] -and $position -isnot [long]) -or $position -lt 0 -or $position -ge $photo.tags.Count) { throw "Invalid discovery topic reference: $($photo.id)" }
        $photo.tags[$position]
    })
    $cover = [pscustomobject]@{ id = $photo.id; tags = $topics; fx = 50; fy = 50 }
    if ($row.Count -eq 4) { $cover.fx = $row[2]; $cover.fy = $row[3] }
    if ($publishedCovers.ContainsKey($cover.id)) { throw "Duplicate discovery cover: $($cover.id)" }
    $publishedCovers[$cover.id] = $cover
    $review = $null
    [void]$coverReviewsById.TryGetValue([string]$cover.id, [ref]$review)
    if (-not $review -or -not $photo -or $photo.video -or $review.thumb -cne $photo.thumb -or $cover.fx -ne $review.fx -or $cover.fy -ne $review.fy -or ($cover.tags -join '|') -cne ($review.tags -join '|')) {
        throw "Discovery cover no longer matches its visual review: $($cover.id)"
    }
    if ((Get-FileSha256 ($distPrefix + ($photo.thumb -replace '/', '\'))) -ine $review.sha256) { throw "Published discovery thumbnail changed since visual review: $($cover.id)" }
}
$coverTemplate = [regex]::Match($travel, '(?s)<template id="photo-explore-seeds">(.*?)</template>').Groups[1].Value
foreach ($card in [regex]::Matches($coverTemplate, '(?s)<a\b.*?</a>')) {
    $id = [System.Net.WebUtility]::HtmlDecode([regex]::Match($card.Value, 'data-cover-id="([^"]+)"').Groups[1].Value)
    $tag = [System.Net.WebUtility]::HtmlDecode([regex]::Match($card.Value, 'data-tag="([^"]+)"').Groups[1].Value)
    $cover = $publishedCovers[$id]
    if (-not $cover -or $cover.tags -cnotcontains $tag) { throw "Initial postcard has no visual review for its topic: $id / $tag" }
}
$tagVocabulary = Get-Content -LiteralPath (Join-Path $root 'journals\tag-vocabulary.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$vocabularyTags = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
foreach ($property in $tagVocabulary.PSObject.Properties) { [void]$vocabularyTags.Add($property.Name) }
# Count gallery tiles on the generated journal pages independently of the build,
# recording the trip-section h2 each follows, so a drift between the index and
# the pages (a missed tile, a renumbered section) fails here.
$journalTiles = [System.Collections.Generic.List[object]]::new()
foreach ($journal in $journalManifest) {
    $journalHtml = [regex]::Replace((Read-PageMarkup "$($journal.slug).html"), '<!--.*?-->', '', 'Singleline')
    $sectionId = ''
    foreach ($token in [regex]::Matches($journalHtml, '<h2\b[^>]*>|<(?:img|video)\b[^>]*>', 'IgnoreCase')) {
        if ($token.Value -match '^<h2') {
            $sectionId = [regex]::Match($token.Value, '\sid="(trip-section-\d+)"').Groups[1].Value
            continue
        }
        $classes = @([regex]::Match($token.Value, '\sclass="([^"]*)"').Groups[1].Value -split '\s+')
        if ($classes -notcontains 'content-image' -or $classes -contains 'journal-banner') { continue }
        $isVideo = $token.Value -match '^<video'
        $tileSrc = if ($isVideo) { [regex]::Match($journalHtml.Substring($token.Index), '<source\b[^>]*\s(?:data-)?src="([^"]+)"').Groups[1].Value } else { [regex]::Match($token.Value, '\ssrc="([^"]+)"').Groups[1].Value }
        $style = [regex]::Match($token.Value, '\sstyle="([^"]*)"').Groups[1].Value
        $focusXMatch = [regex]::Match($style, '--focus-x:\s*([0-9.]+)%')
        $focusYMatch = [regex]::Match($style, '--focus-y:\s*([0-9.]+)%')
        $searchFocusXMatch = [regex]::Match($token.Value, '\sdata-search-focus-x="([0-9.]+)"')
        $searchFocusYMatch = [regex]::Match($token.Value, '\sdata-search-focus-y="([0-9.]+)"')
        $focusX = if ($searchFocusXMatch.Success) { [double]$searchFocusXMatch.Groups[1].Value } elseif ($focusXMatch.Success) { [double]$focusXMatch.Groups[1].Value } else { 50 }
        $focusY = if ($searchFocusYMatch.Success) { [double]$searchFocusYMatch.Groups[1].Value } elseif ($focusYMatch.Success) { [double]$focusYMatch.Groups[1].Value } else { 50 }
        $searchThumb = [regex]::Match($token.Value, '\sdata-search-thumb="([^"]+)"').Groups[1].Value
        $journalTiles.Add([pscustomobject]@{ Trip = $journal.slug; Section = $sectionId; Src = $tileSrc; Video = $isVideo; FocusX = $focusX; FocusY = $focusY; SearchThumb = $searchThumb })
    }
}
$indexedPhotos = @($photoIndex.photos)
if ($indexedPhotos.Count -ne $journalTiles.Count) { throw "assets/data/photo-index.json lists $($indexedPhotos.Count) photos but the journal pages have $($journalTiles.Count) gallery tiles." }
$indexedTagCounts = @{}
for ($i = 0; $i -lt $indexedPhotos.Count; $i++) {
    $photo = $indexedPhotos[$i]
    $tile = $journalTiles[$i]
    if ($photo.trip -cne $tile.Trip -or $photo.src -cne $tile.Src -or $photo.section -cne $tile.Section -or [bool]$photo.video -ne $tile.Video) {
        throw "Photo index entry $($photo.id) does not match tile $($i + 1) of the journals ($($tile.Trip) $($tile.Section) $($tile.Src))."
    }
    $indexedFocusX = if ($null -ne $photo.fx) { [double]$photo.fx } else { 50 }
    $indexedFocusY = if ($null -ne $photo.fy) { [double]$photo.fy } else { 50 }
    if ($indexedFocusX -ne $tile.FocusX -or $indexedFocusY -ne $tile.FocusY) {
        throw "Photo index entry $($photo.id) does not preserve its search focal point ($($tile.FocusX)%, $($tile.FocusY)%)."
    }
    if ($tile.SearchThumb -and $photo.thumb -cne $tile.SearchThumb) { throw "Photo index entry $($photo.id) does not preserve its art-directed search thumbnail." }
    foreach ($asset in @($photo.src, $photo.thumb)) {
        if (-not $asset -or -not (Test-DistPath ($asset -replace '/', '\'))) { throw "Photo index entry $($photo.id) references a file missing from dist: $asset" }
    }
    $photoTagList = @($photo.tags)
    if ($photoTagList.Count -eq 0) { throw "Photo index entry $($photo.id) has no tags; run python -I tools/photos/seed_photo_tags.py." }
    foreach ($tag in $photoTagList) {
        if (-not $vocabularyTags.Contains($tag)) { throw "Photo index entry $($photo.id) has tag '$tag', which is not in journals/tag-vocabulary.json." }
        $indexedTagCounts[$tag] = 1 + [int]$indexedTagCounts[$tag]
    }
}
$indexedTags = @($photoIndex.tags)
if ($indexedTags.Count -ne $vocabularyTags.Count) { throw 'assets/data/photo-index.json must list every vocabulary tag exactly once.' }
foreach ($indexedTag in $indexedTags) {
    if (-not $vocabularyTags.Contains($indexedTag.tag) -or [int]$indexedTag.count -ne [int]$indexedTagCounts[$indexedTag.tag]) { throw "Photo index tag '$($indexedTag.tag)' is not in the vocabulary or has the wrong count." }
}
# Tagging is a manual pass, so the build is where a gap gets noticed: a tag with
# no photos is either untagged photos (the search cannot find them) or dead vocabulary.
$unusedTags = @($indexedTags | Where-Object { [int]$_.count -eq 0 } | ForEach-Object { $_.tag })
if ($unusedTags.Count) { Write-Warning "$($unusedTags.Count) vocabulary tags have no photos (tag them or prune them): $($unusedTags -join ', ')." }
if ($listingEffectsJs -notmatch 'prefers-reduced-motion: reduce' -or $listingEffectsJs -notmatch '\.travel-grid \.travel-card' -or $listingEffectsJs -match 'js-tilt|rotateX|rotateY') { throw 'Listing effects must preserve reduced-motion reveals for travel cards, without the 3D pointer tilt removed on 26 Nov 2026.' }
if ($listingEffectsJs -notmatch 'REVEAL_DURATION = 480' -or $listingEffectsJs -notmatch 'REVEAL_STAGGER = 60' -or $listingEffectsJs -notmatch "removeProperty\('--reveal-delay'\)" -or $listingEffectsJs -notmatch "classList\.add\('is-reveal-settled'\)") { throw 'Listing reveals must use the compact 480ms motion with a temporary 60ms stagger, then restore immediate hover feedback.' }
# 14 Dec 2026: the phone sheet leaves a tapped link to the browser (it held the
# navigation for 290 ms), and only the open menu warms pages for browsers
# without working Speculation Rules.
if ($mainJs -match 'panelDelay \+ 10|window\.location\.href = href' -or $mainJs -notmatch '!navigator\.userAgentData' -or $mainJs -match "addEventListener\('touchstart', function\(event\) \{ (?:soon|warm)") { throw 'The phone menu must follow its links at once and warm pages only when it opens.' }
if ($mainJs -match '\bjQuery\b|\$\(|\bbreakpoints\s*\(|\.scrollex\b|\bbrowser\.' -or $mainJs -notmatch "window\.matchMedia\('\(max-width: 980px\)'\)" -or $mainJs -notmatch 'new MutationObserver\(syncNavPanelState\)' -or $mainJs -notmatch "navPanelToggle\.addEventListener\('click'" -or $mainJs -notmatch "event\.key === 'Escape'" -or $mainJs -notmatch "returnToTop\.classList\.toggle\('is-visible'" -or $mainJs -notmatch "window\.scrollTo\(\{ top: 0") { throw 'Shared interactions must remain dependency-free while preserving responsive navigation, modal focus, and return-to-top behavior.' }
if ($customCss -notmatch '--motion-fast:\s*150ms' -or $customCss -notmatch '--motion-standard:\s*220ms' -or $customCss -notmatch '--motion-slow:\s*320ms' -or $customCss -notmatch '--motion-reveal:\s*480ms' -or $customCss -notmatch '--motion-spatial:\s*520ms') { throw 'Shared motion duration tokens are missing from custom.css.' }
if ($customCss -match 'transition:\s*all\b') { throw 'Custom CSS must name transition properties instead of animating all properties.' }
if ($customCss -notmatch '(?s)\[data-reveal\]\s*\{[^}]*var\(--motion-reveal\)' -or $customCss -notmatch '(?s)\.travel-section-nav\s*\{[^}]*var\(--motion-standard\)') { throw 'Listing reveals and journal navigation must use the shared motion system.' }
if ($customCss -notmatch '(?s)@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.travel-grid \.travel-card[^}]*transition:\s*none' -or $customCss -notmatch '(?s)@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.travel-section-nav[^}]*transition:\s*none') { throw 'Shared card and journal navigation motion must provide reduced-motion fallbacks.' }
if ($journalProgressJs -notmatch "bar\.className = 'read-progress'" -or $journalProgressJs -notmatch 'requestAnimationFrame\(update\)' -or $journalProgressJs -notmatch "addEventListener\('resize'") { throw 'Journal progress must remain frame-throttled and respond to layout changes.' }
if ([regex]::Matches($travel, 'class="travel-card"').Count -ne 10) { throw "Travel page must contain ten travel cards." }
if ($travel -notmatch 'class="travel-atlas"' -or $travel -notmatch 'Explore the map' -or $travel -notmatch 'Pick a destination to see the route, photos and journal entries') { throw "Travel destination atlas or visitor-facing introduction is missing." }
if ([regex]::Matches($travel, 'class="travel-map__marker travel-map__marker--').Count -ne 12) { throw "Travel atlas must contain twelve regional map pins." }
if ([regex]::Matches($travel, 'class="travel-map__marker-label"').Count -ne 12) { throw "Travel atlas must contain twelve thumbnail popovers." }
if ([regex]::Matches($travel, 'class="travel-map__journal-link"[^>]*><img [^>]*\bsizes="\(min-width: 1681px\) 91px, \(min-width: 1281px\) 68px, 62px"[^>]*\bsrcset="[^"]*-480\.(?:jpg|webp) 480w').Count -ne 12 -or $customCss -notmatch '(?s)\.travel-map__marker-label img\s*\{[^}]*display:\s*none' -or $customCss -notmatch '\.travel-map:hover \.travel-map__marker-label img,\s*\.travel-map:focus-within \.travel-map__marker-label img\s*\{[^}]*display:\s*block') { throw "Atlas popover thumbnails must stay unrendered (so undownloaded) until the map is hovered or focused, and request -480 files for their real 62-91px slot." }
if ([regex]::Matches($travel, 'class="travel-map__marker-dot" role="button" tabindex="0" aria-label="Explore ').Count -ne 12 -or $travel -match 'class="travel-map__marker travel-map__marker--[^"]*"[^>]*\btabindex=') { throw "Each atlas pin's dot must be its named keyboard button; the marker wrapper holds links and must not be one." }
if ($travelMapJs -notmatch "marker\.firstElementChild\.setAttribute\('tabindex',") { throw "Atlas trip muting must toggle the pin button's tabindex, not the marker wrapper's." }
if ([regex]::Matches($travel, 'class="travel-map__place"').Count -ne 12) { throw "Travel atlas must contain twelve persistent, non-overlapping place labels." }
if ($travel -notmatch 'class="travel-map-teaser" data-map-open' -or $travel -notmatch 'class="travel-map__close" data-map-close' -or [regex]::Matches($travel, 'data-map-region="').Count -ne 4 -or $travel -match 'travel-mobile-destination') { throw "Travel must provide the mobile map teaser, close control, and four region jump chips instead of the retired accordion." }
# The phone teaser is the only entry to the atlas, so it must read as a tappable
# poster card: a full-width map hero and an explicit call to action, not a row.
if ($travel -notmatch 'aria-label="Open the interactive travel atlas"' -or $travel -notmatch '<strong>Explore the map</strong><small>10 trips &middot; 12 regions</small>' -or $travel -notmatch 'class="travel-map-teaser__cta" aria-hidden="true"><span class="travel-map-teaser__cta-route"' -or $customCss -notmatch '(?s)\.travel-map-teaser\s*\{[^}]*flex-direction:\s*column' -or $customCss -notmatch '(?s)\.travel-map-teaser__media\s*\{[^}]*height:\s*10rem' -or $customCss -notmatch '(?s)\.travel-map-teaser__copy\s*\{[^}]*min-height:\s*5\.4rem' -or $customCss -notmatch '(?s)\.travel-map-teaser__cta\s*\{[^}]*width:\s*3\.4rem[^}]*height:\s*2\.35rem[^}]*border-radius:\s*999px' -or $customCss -notmatch '(?s)\.travel-map-teaser__cta-route::after\s*\{[^}]*border-top:\s*1\.5px solid currentColor[^}]*rotate\(45deg\)') { throw "The phone map teaser must be a full-width poster card with a compact labelled action row and restrained route cue." }
if ($travel -notmatch 'data-map-teaser-projection' -or $travel -notmatch 'class="travel-map-teaser__route-line"' -or $travel -notmatch 'class="travel-map-teaser__tracer"' -or $travel -notmatch 'data-map-teaser-start' -or $travel -notmatch 'data-map-teaser-end' -or $travelMapJs -notmatch 'projectCoordinate\(48\.8566, 2\.3522\)' -or $travelMapJs -notmatch 'projectCoordinate\(35\.6762, 139\.6503\)' -or $travelMapJs -notmatch 'Math\.atan2\(y,x\)' -or $travelMapJs -notmatch 'teaserObserver\.observe\(teaser\)' -or $customCss -notmatch '(?s)\.travel-map-teaser__projection\s*\{[^}]*top:\s*0[^}]*left:\s*-78\.8%[^}]*width:\s*188%[^}]*aspect-ratio:\s*1200 / 624[^}]*transform:\s*none' -or $customCss -notmatch '(?s)\.travel-map-teaser__route-line\s*\{[^}]*border-top:\s*3px solid #ffc278[^}]*border-radius:\s*50% 50% 0 0' -or $customCss -notmatch '(?s)\.travel-map-teaser__tracer\s*\{[^}]*background:\s*#28d7c5[^}]*box-shadow:' -or $customCss -notmatch '@keyframes travel-teaser-tracer' -or $customCss -notmatch '25%\s*\{\s*left:\s*12\.5%;\s*top:\s*34%' -or $customCss -notmatch '29%\s*\{\s*left:\s*25%;\s*top:\s*13\.4%' -or $customCss -notmatch '33%\s*\{\s*left:\s*37\.5%;\s*top:\s*3\.2%' -or $customCss -notmatch '(?s)\.travel-map-teaser__pin\s*\{[^}]*z-index:\s*3' -or $customCss -notmatch '(?s)\.travel-map-teaser__tap\s*\{[^}]*z-index:\s*2' -or $customCss -notmatch '@keyframes travel-teaser-route' -or $customCss -notmatch '@keyframes travel-teaser-tap' -or $customCss -notmatch '(?s)@media \(prefers-reduced-motion: reduce\).*?\.travel-map-teaser__route\s*\{[^}]*display:\s*none') { throw "The phone map teaser must preview a flush, centred Paris-to-Tokyo flight arc with an ellipse-matched tracer, unobstructed destination pin, two-pass tap hint, and static reduced-motion fallback." }
if ($customCss -notmatch '(?s)\.travel-map-teaser\.is-previewing \.travel-map-teaser__route-line\s*\{[^}]*linear 2' -or $customCss -notmatch '(?s)\.travel-map-teaser\.is-previewing \.travel-map-teaser__tracer\s*\{[^}]*linear 2' -or $customCss -notmatch '25%\s*\{\s*clip-path:\s*inset\(-0\.6rem 87\.5% -0\.6rem 0\)' -or $customCss -notmatch '49%\s*\{\s*clip-path:\s*inset\(-0\.6rem 12\.5% -0\.6rem 0\)' -or $travelMapJs -notmatch "event\.animationName !== 'travel-teaser-lift'" -or $travelMapJs -notmatch 'window\.setTimeout\(playTeaser, 5000\)' -or $travelMapJs -notmatch 'intersectionRatio >= 0\.55') { throw "The teaser tracer must lead a synchronized route reveal, then replay after a five-second visible rest." }
if ($travel -notmatch 'class="travel-map__trip-picker"' -or $travel -notmatch 'id="travel-map-trip" data-map-trip' -or $travel -notmatch 'id="travel-map-detail-card" class="travel-map__detail-card" data-map-detail-card' -or $travel -notmatch 'class="travel-map__detail-card-link" data-map-detail-link') { throw "Travel atlas must provide its trip selector and shared place detail card." }
foreach ($tripKey in @('chengdu-zhangjiajie', 'guangzhou', 'japan', 'australia', 'germany', 'usa-canada', 'perth', 'europe', 'silicon-valley', 'seoul')) {
    if ($travel -notmatch ('<option value="' + [regex]::Escape($tripKey) + '">')) { throw "Travel atlas trip selector is missing: $tripKey" }
}
foreach ($travelDate in @('18 &ndash; 26 December 2017', 'August 2019 &ndash; April 2020','22 October &ndash; 1 November 2022', '28 June &ndash; 8 July 2023', '10 &ndash; 28 October 2023', '2 &ndash; 14 August 2024', '6 &ndash; 28 April 2024', '23 October &ndash; 8 November 2025', '10 &ndash; 15 May 2026', '3 &ndash; 9 October 2026')) {
    if ($travel -notmatch [regex]::Escape($travelDate)) { throw "Travel map hover cards are missing trip date: $travelDate" }
}
if ([regex]::Matches($travel, 'class="travel-map__city-links"').Count -ne 12 -or $travel -notmatch 'travel_2017_seoul#trip-section-1' -or $travel -notmatch 'travel_2017_seoul#trip-section-2' -or $travel -notmatch 'travel_2017_seoul#trip-section-3' -or $travel -notmatch 'travel_2023_usacanada#trip-section-2' -or $travel -notmatch 'travel_2023_usacanada#trip-section-6' -or $travel -notmatch 'travel_2023_usacanada#trip-section-9' -or $travel -notmatch 'travel_2023_usacanada#trip-section-11' -or $travel -notmatch 'travel_2023_usacanada#trip-section-14' -or $travel -notmatch 'travel_2024_australia#trip-section-1' -or $travel -notmatch 'travel_2024_australia#trip-section-6' -or $travel -notmatch 'travel_2026_chengdu_zhangjiajie#trip-section-6') { throw "Travel map pins must target the first matching Seoul, USA, Canada, Melbourne, Sydney, Chengdu, and Zhangjiajie journal sections." }
foreach ($cityLink in [regex]::Matches($travel, 'href="(travel_[^"#]+)#(trip-section-\d+)"')) {
    $targetPage = Join-Path $dist ($cityLink.Groups[1].Value + '.html')
    if (-not (Test-Path -LiteralPath $targetPage)) { throw "Travel map city link points to a missing journal: $($cityLink.Value)" }
    $targetHtml = Read-DistPage $targetPage
    if ($targetHtml -notmatch ('id="' + [regex]::Escape($cityLink.Groups[2].Value) + '"')) { throw "Travel map city link points to a missing section: $($cityLink.Value)" }
}
if ($travel -match 'travel-atlas__destinations|travel-atlas__journal|travel-atlas__thumb') { throw "Travel atlas must not duplicate the journal archive with a destination list." }
if ($travel -match 'Photography &amp; stories|Trips, stories, and photography from 2019 to today') { throw "Travel page must not repeat a separate introductory banner above the destination atlas." }
if ($travel -notmatch '<div class="travel-archive-heading">' -or $travel -notmatch '<h2 id="travel-archive-title">All journals</h2>') { throw "Compact travel journal archive heading is missing or uses inherited header styling." }
if ($travel -notmatch '<a class="photo-search__browse" href="#photo-explore-title">' -or $travel -notmatch '<h2 id="photo-explore-title">Browse photos</h2>') { throw "The Travel photo search must link directly to the Browse photos heading." }
foreach ($archiveImage in @('2026_chengdu_zhangjiajie/day2/red-panda-family.webp', '2025_japan/day14_hakone/hakone1.jpg', '2024_australia/melbourne_12apostles/apostles3.jpg', '2024_germany/dusseldorf/dusseldorf4.jpg', '2023_usa_canada/day9/falls2.jpg', '2023_perth/day1/bathers_bay_02.jpg', '2022_europe/day7/switzerland10.jpeg')) {
    if ($travel -notmatch [regex]::Escape("images/travel/$archiveImage")) { throw "Travel archive is missing in-journal thumbnail: $archiveImage" }
}
if ($travel -notmatch 'travel_2026_guangzhou' -or $travel -notmatch '<img class="citc" src="images/travel/2026_guangzhou/day5/pearl-river-view\.webp"[^>]*srcset="[^"]*pearl-river-view-480\.webp 480w' -or $travel -match '<source[^>]*pearl-river-view' -or $travel -notmatch 'alt="Guangzhou skyline beside the Pearl River"') { throw "Guangzhou journal card must use the scenery-based Pearl River thumbnail through its responsive srcset; a <source> override would pin phones to the full image." }
$travelMapMarkup = [regex]::Match($travel, '(?s)<div class="travel-map__canvas">(.*?)<p class="travel-map__hint">').Groups[1].Value
if ([regex]::Matches($travelMapMarkup, 'class="travel-map__journal-link"').Count -ne 12 -or $travelMapMarkup -match 'class="travel-map__journal-link"[^>]*href="[^"]+#') { throw "Every travel map popup must link to the top of its journal without a section fragment." }
foreach ($mapLabel in @('US West', 'US East', 'Canada', 'Western Europe', 'Germany', 'Japan', 'South Korea', 'Guangzhou', 'Chengdu', 'Western Australia', 'Melbourne', 'Sydney')) {
    if ($travelMapMarkup -notmatch ('class="travel-map__place"[^>]*>' + [regex]::Escape($mapLabel) + '</span>')) { throw "Travel map is missing normalized place label: $mapLabel" }
}
if ($travelMapMarkup -match '<small>\s*20\d{2}' -or $travelMapMarkup -match 'class="travel-map__place"[^>]*>(?:USA|[^<]*WA|[^<]*''\d{2})</span>') { throw "Travel map labels or popup summaries still contain inconsistent regions or years." }
if ((Read-PageMarkup 'travel_2019_siliconvalley.html') -notmatch '<h2 id="trip-section-1"[^>]*>The League</h2>') { throw "The Silicon Valley map link must land on the first journal chapter without repeating the journal title." }
$guangzhou = Read-PageMarkup 'travel_2026_guangzhou.html'
$japan = Read-PageMarkup 'travel_2025_japan.html'
$australia = Read-PageMarkup 'travel_2024_australia.html'
$europe = Read-PageMarkup 'travel_2022_europe.html'
$perth = Read-PageMarkup 'travel_2023_perth.html'
$usaCanada = Read-PageMarkup 'travel_2023_usacanada.html'
$siliconValley = Read-PageMarkup 'travel_2019_siliconvalley.html'
$germany = Read-PageMarkup 'travel_2024_germany.html'
$seoul = Read-PageMarkup 'travel_2017_seoul.html'
$responsiveJournalMarkup = @($europe, $perth, $siliconValley, $germany, $guangzhou) -join "`n"
# JPEG originals' tiers are WebP since 5 Nov 2026 (banners since 6 Nov);
# dusseldorf3's WebP saved under a tenth, so it keeps JPEG tiers.
$expectedMobileTiers = [ordered]@{
    'ALCATRAZ' = 'webp'; 'MARIN_cliff' = 'webp'; 'MARIN_cliff_jump' = 'webp'; 'MONTEREY_stars' = 'webp'
    'departure3' = 'webp'; 'switzerland5' = 'webp'; 'porpoise_bay_02' = 'webp'; 'dusseldorf1' = 'webp'
    'dusseldorf3' = 'jpg'; 'dusseldorf5' = 'webp'; 'kalkarfood1' = 'webp'; 'canton-tower-frame' = 'webp'
}
foreach ($responsiveBase in $expectedMobileTiers.Keys) {
    $responsiveTier = "$responsiveBase-480.$($expectedMobileTiers[$responsiveBase])"
    if ($responsiveJournalMarkup -notmatch ([regex]::Escape($responsiveTier) + ' 480w')) { throw "Journal responsive coverage is missing $responsiveTier." }
}
if ([regex]::Matches($japan, '<img\b(?=[^>]*\ssrc="[^"]+\.webp")[^>]*\bsrcset="[^"]*-480\.webp 480w').Count -ne 10 -or [regex]::Matches($germany, '<img\b(?=[^>]*\ssrc="[^"]+\.webp")[^>]*\bsrcset="[^"]*-480\.webp 480w').Count -ne 1) { throw "Japan and Germany must retain responsive variants for their static curated WebPs." }
$journalDates = [ordered]@{
    'travel_2017_seoul.html' = '18 December 2017 &ndash; 26 December 2017'
    'travel_2019_siliconvalley.html' = 'August 2019 &ndash; April 2020'
    'travel_2022_europe.html' = '22 October 2022 &ndash; 1 November 2022'
    'travel_2023_perth.html' = '28 June 2023 &ndash; 8 July 2023'
    'travel_2023_usacanada.html' = '10 October 2023 &ndash; 28 October 2023'
    'travel_2024_australia.html' = '2 August 2024 &ndash; 14 August 2024'
    'travel_2024_germany.html' = '6 April 2024 &ndash; 28 April 2024'
    'travel_2025_japan.html' = '23 October 2025 &ndash; 8 November 2025'
    'travel_2026_guangzhou.html' = '10 May 2026 &ndash; 15 May 2026'
}
foreach ($journalDate in $journalDates.GetEnumerator()) {
    $journalDateMarkup = Get-Content -LiteralPath (Join-Path $dist $journalDate.Key) -Raw -Encoding UTF8
    if ($journalDateMarkup -notmatch ('<span class="date" title="' + [regex]::Escape($journalDate.Value) + '">[^<]+ &ndash; [^<]+</span>')) { throw "$($journalDate.Key) needs a compact cover date and its complete range." }
}
if ($guangzhou -notmatch '10 May 2026 &ndash; 15 May 2026' -or $guangzhou -notmatch 'Shamian Island' -or $guangzhou -notmatch 'Chimelong Safari Park' -or $guangzhou -notmatch 'Baiyun Mountain' -or $guangzhou -notmatch 'Canton Tower') { throw "Guangzhou journal is missing itinerary dates or core destinations." }
if ([regex]::Matches($seoul, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 3 -or [regex]::Matches($seoul, 'class="travel-gallery__item').Count -ne 11 -or $seoul -notmatch 'Yongsan-gu' -or $seoul -notmatch 'Namsan Tower' -or $seoul -notmatch 'Nami Island' -or $seoul -notmatch 'Gwacheon National Science Museum' -or $seoul -notmatch 'Elysian Gangchon Ski Resort' -or $seoul -notmatch 'Soyanggang Skywalk') { throw "Seoul must retain its three compact winter chapters, eleven photographs, and confirmed place names." }
if ($seoul -notmatch '<p class="travel-journal__title guangzhou-journal__location">Seoul</p>' -or $seoul -match 'Seoul in Winter' -or $travel -notmatch '<h2>Seoul</h2>' -or $travel -notmatch 'Visiting Yingxian during her exchange at Yonsei University\.') { throw "The Seoul journal and archive card must retain the approved title and exchange description." }
if ([regex]::Matches($guangzhou, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 2 -or $guangzhou -notmatch 'width="236" height="420" data-poster="images/travel/2026_guangzhou/day5/driving-simulator-poster\.webp"' -or $guangzhou -notmatch '<source data-src="images/travel/2026_guangzhou/day5/driving-simulator\.mp4" type="video/mp4">' -or $guangzhou -match 'driving-simulator\.(?:gif|webp)') { throw "The portrait Guangzhou driving simulator animation must use an MP4 tile and lightbox with a static WebP poster." }
Assert-FileSizeBudget 'images\travel\2026_guangzhou\day5\driving-simulator.mp4' 512
if ([regex]::Matches($guangzhou, 'class="guangzhou-day[^\"]*guangzhou-day--compact').Count -ne 6) { throw "Every Guangzhou day must use the compact gallery treatment." }
if ([regex]::Matches($guangzhou, 'class="brick container(?: travel-gallery__item--tall)?(?: guangzhou-gallery__brick--tall)?"').Count -ne 55) { throw "Guangzhou journal must retain the curated 55-item gallery after the requested removals." }
foreach ($restoredPhoto in @('day2/yongqingfang-calligraphy.webp', 'day2/guangzhou-ice-cream.webp', 'day2/opera-museum-courtyard.webp', 'day3/yuexiu-cat.webp', 'day3/chimelong-entrance.webp', 'day3/chimelong-monkey.webp', 'day3/circus-stage.webp', 'day4/massage-stop.webp', 'day5/tianhe-steak.webp', 'day5/chagee-tea.webp', 'day5/pearl-river-view.webp')) {
    if ($guangzhou -notmatch [regex]::Escape("2026_guangzhou/$restoredPhoto")) { throw "Guangzhou journal is missing restored photo: $restoredPhoto" }
}
if ($guangzhou -notmatch 'day5/canton-tower-frame\.jpg' -or $guangzhou -match 'panda-(?:lunch|bamboo)\.webp|day5/canton-tower-frame\.webp') { throw "Guangzhou image curation or rotated Canton Tower frame has regressed." }
# The circus globe was a 1.77 MB animated WebP served as an <img>, the largest
# file on the site. It now uses the same MP4 tile + deferred WebP poster as every
# other journal animation (457 KB + 20 KB, Sep 2026).
if ($guangzhou -notmatch 'width="720" height="406" data-poster="images/travel/2026_guangzhou/day3/circus-globe-poster\.webp"' -or $guangzhou -notmatch '<source data-src="images/travel/2026_guangzhou/day3/circus-globe\.mp4" type="video/mp4">' -or $guangzhou -match 'day3/circus-globe\.webp' -or $guangzhou -match 'day3/(?:circus-globe|panda-walk|white-tiger)\.gif|pet-shop-kittens\.webp') { throw "The circus animation must use an MP4 tile with a deferred WebP poster, and the requested Guangzhou removals must stay removed." }
$circusGlobePath = Join-Path $dist 'images\travel\2026_guangzhou\day3\circus-globe.mp4'
if (-not (Test-Path -LiteralPath $circusGlobePath) -or (Get-Item -LiteralPath $circusGlobePath).Length -gt 600KB -or (Test-Path -LiteralPath (Join-Path $dist 'images\travel\2026_guangzhou\day3\circus-globe.webp'))) { throw "The circus animation MP4 must be published under 600 KB and the animated WebP must not ship." }
$guangzhouMomentImages = [regex]::Matches($guangzhou, '<img\b[^>]*\bsrc="(images/travel/2026_guangzhou/moments/[^"?]+\.webp)"') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique
if ($guangzhouMomentImages.Count -ne 12 -or $guangzhou -match 'qinglong-restaurant\.webp|pet-shop-kittens\.webp') { throw "Guangzhou journal must include the 12 retained photos from the second import." }
foreach ($momentImage in $guangzhouMomentImages) {
    $momentPath = Join-Path $dist ($momentImage -replace '/', '\')
    if (-not (Test-Path -LiteralPath $momentPath)) { throw "Guangzhou moment image is missing: $momentImage" }
    if ((Get-Item -LiteralPath $momentPath).Length -gt 300KB) { throw "Guangzhou moment image is not sufficiently compressed: $momentImage" }
}
$guangzhouResponsiveWebps = [regex]::Matches($guangzhou, '<img\b[^>]*\bsrcset="[^"]*-480\.webp 480w[^"]*"')
if ($guangzhouResponsiveWebps.Count -lt 50 -or $guangzhou -match 'circus-globe-480\.webp') { throw "Guangzhou static WebPs must retain responsive variants without flattening the circus animation." }
$guangzhouNewImages = @('day1/sacred-heart-cathedral-side.webp', 'day1/qiaomei-lunch-spread.webp', 'day1/qiaomei-roast-pigeon.webp', 'day1/green-island-dinner.webp', 'day1/green-island-restaurant.webp', 'day1/puyu-hotel-room.webp', 'day1/shamian-architecture.webp', 'day2/bruce-lee-heritage.webp', 'day2/wanguo-outlet-mall.webp', 'day5/canton-tower-bubble-tram.webp')
foreach ($newImage in $guangzhouNewImages) {
    if ($guangzhou -notmatch [regex]::Escape("2026_guangzhou/$newImage")) { throw "Guangzhou journal is missing newly imported photo: $newImage" }
    $newImagePath = Join-Path $dist ("images\travel\2026_guangzhou\" + ($newImage -replace '/', '\'))
    if (-not (Test-Path -LiteralPath $newImagePath) -or (Get-Item -LiteralPath $newImagePath).Length -gt 350KB) { throw "New Guangzhou photo is missing or not sufficiently compressed: $newImage" }
}
$worldMapPath = Join-Path $dist 'images\travel\world-map.svg'
$mapGeneratorPath = Join-Path $root 'tools\maps\generate-world-map.ps1'
if ($travel -notmatch 'images/travel/world-map\.svg' -or -not (Test-Path -LiteralPath $worldMapPath) -or $travel -match 'images/travel/world-map\.png') { throw "Travel atlas must use the scalable vector world map." }
$worldMapSvg = Get-Content -LiteralPath $worldMapPath -Raw -Encoding UTF8
$mapGenerator = Get-Content -LiteralPath $mapGeneratorPath -Raw -Encoding UTF8
if ($worldMapSvg -notmatch 'Natural Earth admin-0 110m and admin-1 50m' -or $worldMapSvg -notmatch 'viewBox="0 0 1200 624"' -or $mapGenerator -notmatch 'ne_110m_admin_0_countries\.geojson' -or $mapGenerator -notmatch 'ne_50m_admin_1_states_provinces\.geojson') { throw "Travel vector map must retain its Natural Earth country and state/province geography source." }
if ($customCss -notmatch '(?s)\.travel-atlas\s*\{[^}]*border:\s*1px solid var\(--color-border\)[^}]*#ffffff' -or $customCss -notmatch '(?s)\.travel-map\s*\{[^}]*#071315' -or $customCss -notmatch '(?s)\.travel-map__marker\s*\{[^}]*position:\s*absolute' -or $customCss -notmatch '(?s)\.travel-map__viewport\s*\{[^}]*user-select:\s*none' -or $customCss -notmatch '(?s)\.travel-map__canvas > img\s*\{[^}]*-webkit-user-drag:\s*none' -or $travel -notmatch 'world-map\.svg[^>]*draggable="false"') { throw "Travel atlas shell, marker positioning, or drag-selection safeguards are missing." }
if ($customCss -match '(?s)\.travel-map\s*\{[^}]*background-size:' -or $customCss -notmatch '(?s)\.travel-map__marker-label\s*\{[^}]*opacity:\s*0[^}]*visibility:\s*hidden') { throw "Travel map must be grid-free and use hover thumbnail popovers." }
if ($customCss -notmatch '(?s)\.travel-map__city-links\s*\{[^}]*flex-wrap:\s*wrap' -or $customCss -notmatch '\.travel-map__marker:focus-within \.travel-map__marker-label') { throw "Travel map city links must remain compact and keyboard/touch accessible." }
if ($customCss -notmatch '(?s)\.travel-map__detail-layer\s*\{[^}]*pointer-events:\s*none' -or $customCss -notmatch '(?s)\[data-map-detail="area"\] \.travel-map__detail--area[^}]*opacity:\s*1' -or $customCss -notmatch '(?s)\[data-map-detail="stop"\] \.travel-map__detail--stop[^}]*visibility:\s*visible' -or $customCss -notmatch '(?s)\.travel-map__detail-label\s*\{[^}]*white-space:\s*nowrap' -or $customCss -notmatch '(?s)\.travel-map__detail-leader\s*\{[^}]*height:\s*1px[^}]*--leader-angle' -or $customCss -notmatch '(?s)\.travel-map__detail\.is-label-offscreen \.travel-map__detail-label,[^{]+\{[^}]*opacity:\s*0[^}]*visibility:\s*hidden') { throw "Progressive map detail markers must retain compact labels and thin adaptive leader lines." }
if ($customCss -notmatch '(?s)\.travel-map__journal-link::before\s*\{[^}]*inset:\s*0' -or $customCss -notmatch '(?s)\.travel-map__city-links\s*\{[^}]*z-index:\s*2') { throw "Travel map popup overview links must remain clickable without covering city links." }
if ($customCss -notmatch '(?s)\.travel-atlas__layout\s*\{[^}]*max-width:\s*64rem' -or $customCss -notmatch '(?s)\.travel-map__place\s*\{[^}]*position:\s*absolute[^}]*white-space:\s*nowrap') { throw "Travel map must fill the atlas card width and keep persistent place labels." }
if ($customCss -notmatch '(?s)\.travel-grid\s+\.travel-card\s*\{[^}]*width:\s*100%\s*!important') { throw "Travel card width safeguard is missing from custom.css." }
if ($customCss -notmatch '(?s)\.travel-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3' -or $customCss -notmatch '(?s)\.travel-grid \.travel-card\s*\{[^}]*display:\s*grid') { throw "Travel journal archive must use three desktop columns and two compact phone columns." }
if ($customCss -notmatch '(?s)\.masonry \.brick \.content-image\s*\{[^}]*display:\s*block[^}]*height:\s*auto') { throw "Shared travel masonry images must override generated height attributes and preserve their aspect ratios." }
if ($customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry\.mason3\s*\{[^}]*grid-template-columns:\s*repeat\(3' -or $customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry\.mason4\s*\{[^}]*grid-template-columns:\s*repeat\(4' -or $customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry \.content-image\s*\{[^}]*height:\s*auto[^}]*aspect-ratio:\s*4\s*/\s*3[^}]*object-position:\s*var\(--focus-x' -or $customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry(?:,|\s*\{)[\s\S]*?grid-auto-flow:\s*column[^}]*overflow-x:\s*auto' -or $customCss -notmatch '(?s)\.guangzhou-journal \.content-details\s*\{[^}]*line-height:\s*1\.35\s*!important' -or $customCss -notmatch '(?s)#main\.guangzhou-journal > article\s*\{[^}]*padding-right:\s*1\.1rem[^}]*padding-left:\s*1\.1rem') { throw "Compact travel galleries, focal crops, full-width copy, or caption spacing are missing." }
if ($customCss -notmatch '(?s)\.travel-gallery--compact,\s*\.guangzhou-day--compact \.masonry\s*\{[^}]*grid-auto-rows:\s*auto' -or $customCss -notmatch '(?s)\.travel-gallery--compact \.travel-gallery__item--tall,\s*\.guangzhou-day--compact \.masonry \.guangzhou-gallery__brick--tall\s*\{[^}]*grid-row:\s*span 2' -or $customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.travel-gallery--compact,.*?grid-auto-flow:\s*column[^}]*overflow-x:\s*auto') { throw "Generic journal classes must retain compact desktop masonry, two-row collages, and horizontal mobile galleries." }
if ($customCss -notmatch '(?s)\.travel-gallery--compact,\s*\.guangzhou-day--compact \.masonry\s*\{[^}]*grid-auto-flow:\s*row dense' -or $customCss -notmatch '(?s)\.travel-gallery--compact\.travel-gallery--sparse\s*\{[^}]*max-width:\s*42rem' -or $customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.travel-gallery--compact\.travel-gallery--sparse\s*\{[^}]*max-width:\s*none') { throw "Converted journals must retain dense desktop packing, bounded sparse galleries, and uncapped mobile scrolling." }
if ([regex]::Matches($guangzhou, 'class="guangzhou-route__stop"').Count -ne 21 -or [regex]::Matches($guangzhou, 'class="guangzhou-route__stop"(?: data-[a-z-]+="[^"]*")*><span lang="zh-Hans">[^<]+</span><small>[^<]+</small>').Count -ne 21) { throw "Guangzhou routes must retain stacked Chinese names and Hanyu Pinyin." }
if ([regex]::Matches($guangzhou, '<strong>Route</strong>').Count -ne 5) { throw "Every Guangzhou itinerary must use the English Route label." }
if ($japan -notmatch '<main id="main" class="[^"]*\bhomepage\b[^"]*\bguangzhou-journal\b[^"]*\bjapan-journal\b' -or [regex]::Matches($japan, 'class="guangzhou-day guangzhou-day--compact"').Count -ne 5 -or [regex]::Matches($japan, '<div class="masonry mason4">').Count -ne 5) { throw "Japan must use the Guangzhou compact journal and gallery treatment for all five destinations." }
if ($japan -notmatch 'class="journal-intro__eyebrow">East Asia<' -or $japan -notmatch 'class="travel-journal__title guangzhou-journal__location japan-journal__title">Japan<' -or $japan -notmatch 'class="journal-banner"[^>]+japan_banner_japan\.jpg') { throw "Japan must retain its visible editorial title block and journal banner." }
if ($travelJournalCss -notmatch '(?s)\.travel-journal__hero-image img\.journal-banner\s*\{[^}]*object-fit:\s*cover[^}]*object-position:\s*var\(--hero-focus-x[^}]*var\(--hero-focus-y' -or $travelJournalCss -notmatch '\.journal-intro \.travel-journal__title\s*\{[^}]*var\(--font-body\)' -or $japan -notmatch 'japan_banner_japan\.jpg[^>]*--hero-focus-y: 52%') { throw "Journal covers need a shared serif title, a full-width image and individual focal points." }
if ([regex]::Matches($japan, 'class="guangzhou-route__stop"').Count -ne 53 -or [regex]::Matches($japan, 'class="guangzhou-route__stop"(?: data-[a-z-]+="[^"]*")*><span lang="ja">[^<]+</span><small>[^<]+</small>').Count -ne 53 -or [regex]::Matches($japan, 'class="travel-route__more guangzhou-route__more"').Count -ne 5) { throw "Japan must retain 64 stacked Japanese and English route stops across five collapsible routes." }
if ($japan -notmatch '<span lang="ja">[^\x00-\x7F]+</span><small>Hiroshima Castle</small>' -or $japan -notmatch '<span lang="ja">[^\x00-\x7F]+</span><small>Amanohashidate</small>' -or $japan -notmatch '<span lang="ja">[^\x00-\x7F]+</span><small>Asakusa</small>') { throw "Japan itinerary endpoints or bilingual labels are missing." }
if ([regex]::Matches($europe, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 8 -or [regex]::Matches($europe, 'class="travel-journal__route guangzhou-day__route guangzhou-day__route--collapsible"').Count -ne 7 -or [regex]::Matches($europe, 'class="travel-gallery travel-gallery--compact[^\"]* masonry mason[234]"').Count -ne 8 -or [regex]::Matches($europe, 'class="travel-route__stop guangzhou-route__stop"').Count -ne 34 -or $europe -notmatch [regex]::Escape((Get-DistAssetRef 'assets/css/custom.css')) -or $europe -notmatch [regex]::Escape((Get-DistAssetRef 'assets/css/travel-journal.css'))) { throw "Europe must use eight itinerary-backed Guangzhou-style compact sections, routes, galleries, and the current journal stylesheets." }
if ([regex]::Matches($perth, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 10 -or [regex]::Matches($perth, 'class="travel-journal__route guangzhou-day__route guangzhou-day__route--collapsible"').Count -ne 9 -or [regex]::Matches($perth, 'class="travel-gallery travel-gallery--compact[^\"]* masonry mason[234]"').Count -ne 10 -or [regex]::Matches($perth, 'class="travel-route__stop guangzhou-route__stop"').Count -ne 32) { throw "Perth must use ten itinerary-backed Guangzhou-style sections." }
# Routes arrive folded from the build so phones never paint the full list and then collapse it (24 Oct 2026).
if ([regex]::Matches($perth, '<p class="travel-route-summary">').Count -ne 9 -or [regex]::Matches($perth, 'aria-controls="journal-route-\d+">View all \d+ stops</button>').Count -ne 7 -or $perth -match 'View full route|aria-haspopup="dialog"') { throw 'Perth routes must arrive folded: ten build-time summaries and View all N stops buttons.' }
if ([regex]::Matches($usaCanada, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 18 -or [regex]::Matches($usaCanada, 'class="travel-journal__route guangzhou-day__route guangzhou-day__route--collapsible"').Count -ne 14 -or [regex]::Matches($usaCanada, 'class="travel-gallery travel-gallery--compact[^\"]* masonry mason[234]"').Count -ne 18 -or [regex]::Matches($usaCanada, 'class="travel-route__stop guangzhou-route__stop"').Count -ne 60 -or [regex]::Matches($usaCanada, 'class="travel-journal__note guangzhou-day__note"').Count -ne 1 -or $usaCanada -notmatch 'Friday, 27 October &ndash; Saturday, 28 October') { throw "USA and Canada must retain eighteen itinerary-backed sections, one genuine arrival narrative, and no route-only writeups." }
if ([regex]::Matches($europe, '<img class="content-image"[^>]+alt="[^"]+"[^>]+--focus-x:').Count -ne 78 -or [regex]::Matches($perth, '<img class="content-image"[^>]+alt="[^"]+"[^>]+--focus-x:').Count -ne 111 -or [regex]::Matches($usaCanada, '<img class="content-image"[^>]+alt="[^"]+"[^>]+--focus-x:').Count -ne 213) { throw "Converted Europe, Perth, and USA/Canada static gallery images must retain descriptive alt text and explicit focal points." }
if ([regex]::Matches($europe, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 11 -or [regex]::Matches($europe, '<source data-src="images/travel/2022_europe/day2/parisgif[1-4]\.mp4" type="video/mp4">').Count -ne 4 -or [regex]::Matches($europe, 'parisgif[1-4]-poster\.webp').Count -ne 4 -or $europe -match 'parisgif[1-4]\.webp') { throw "Europe animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($parisAnimation in 1..4) { Assert-FileSizeBudget "images\travel\2022_europe\day2\parisgif$parisAnimation.mp4" 2048 }
if ([regex]::Matches($europe, '<source data-src="images/travel/2022_europe/(?:day3/brusselsgif1|day4/netherlands1|day7/switzerlandgif[1235]|day8/zurichgif1)\.mp4" type="video/mp4">').Count -ne 7 -or [regex]::Matches($europe, 'data-poster="images/travel/2022_europe/(?:day3/brusselsgif1|day4/netherlands1|day7/switzerlandgif[1235]|day8/zurichgif1)-poster\.webp"').Count -ne 7 -or $europe -match '(?:brusselsgif1|netherlands1|switzerlandgif[1235]|zurichgif1)\.webp') { throw "The remaining Europe animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($europeAnimation in @('day3\brusselsgif1', 'day4\netherlands1', 'day7\switzerlandgif1', 'day7\switzerlandgif2', 'day7\switzerlandgif3', 'day7\switzerlandgif5', 'day8\zurichgif1')) { Assert-FileSizeBudget "images\travel\2022_europe\$europeAnimation.mp4" 2048 }
if ([regex]::Matches($perth, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 9 -or [regex]::Matches($perth, '<source data-src="images/travel/2023_perth/[^\"]+\.mp4" type="video/mp4">').Count -ne 9 -or [regex]::Matches($perth, 'data-poster="images/travel/2023_perth/[^\"]+-poster\.webp"').Count -ne 9 -or $perth -match '(?:cycling_gif_01|quokka_gif_0[12]|caversham_gif_0[1-4]|nesuto_geraldton_01_gif|greenough_gif_01)\.webp') { throw "Perth animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($perthAnimation in @('day2\cycling_gif_01', 'day2\quokka_gif_01', 'day2\quokka_gif_02', 'day3\caversham_gif_01', 'day3\caversham_gif_02', 'day3\caversham_gif_03', 'day3\caversham_gif_04', 'day5\nesuto_geraldton_01_gif', 'day7\greenough_gif_01')) { Assert-FileSizeBudget "images\travel\2023_perth\$perthAnimation.mp4" 2048 }
if ([regex]::Matches($siliconValley, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 9 -or [regex]::Matches($siliconValley, 'class="travel-gallery travel-gallery--compact[^\"]* masonry mason[234]"').Count -ne 9 -or [regex]::Matches($siliconValley, '<img class="content-image"[^>]+alt="[^"]+"[^>]+--focus-x:').Count -ne 52 -or [regex]::Matches($siliconValley, 'travel-gallery--sparse').Count -ne 2 -or $siliconValley -match 'travel-journal__route|travel-gallery__item--tall' -or $siliconValley -notmatch 'MONTEREY_bigsby\.jpg[^>]+--hero-focus-x: 0%; --hero-focus-y: max\(100%, 57% - 150px\)') { throw "Silicon Valley must use nine route-free compact chapters, two bounded sparse galleries, and accessible focal crops." }
if ($siliconValley -notmatch '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"[^>]+LV_lights1-poster\.webp' -or $siliconValley -notmatch '<source data-src="images/travel/2019_sv/LV_lights1\.mp4" type="video/mp4"' -or $siliconValley -match 'LV_lights1\.webp' -or $galleryJs -notmatch "querySelectorAll\('video\.journal-animation'\)" -or $galleryJs -notmatch 'galleryMedia' -or $galleryJs -notmatch 'lightbox__video' -or $galleryJs -notmatch 'prefers-reduced-motion: reduce' -or $customCss -notmatch '(?s)\.lightbox__image\[hidden\]\s*\{[^}]*display:\s*none') { throw "The Silicon Valley video pilot must use MP4 for both its tile and lightbox, keep inactive media out of layout, retain a poster, and respect reduced motion." }
Assert-FileSizeBudget 'images\travel\2019_sv\LV_lights1.mp4' 1024
if ([regex]::Matches($siliconValley, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 10 -or [regex]::Matches($siliconValley, '<source data-src="images/travel/2019_sv/(?:SF_lombard|SF_silver|MONTEREY_aqua[1-3]|GOT_archery|GOT_dance|SF_sutro|LV_fountain)\.mp4" type="video/mp4">').Count -ne 9 -or [regex]::Matches($siliconValley, 'data-poster="images/travel/2019_sv/(?:SF_lombard|SF_silver|MONTEREY_aqua[1-3]|GOT_archery|GOT_dance|SF_sutro|LV_fountain)-poster\.webp"').Count -ne 9 -or $siliconValley -match '(?:SF_lombard|SF_silver|MONTEREY_aqua[1-3]|GOT_archery|GOT_dance|SF_sutro|LV_fountain)\.webp') { throw "All Silicon Valley animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($siliconValleyAnimation in @('SF_lombard', 'SF_silver', 'MONTEREY_aqua1', 'MONTEREY_aqua2', 'MONTEREY_aqua3', 'GOT_archery', 'GOT_dance', 'SF_sutro', 'LV_fountain')) { Assert-FileSizeBudget "images\travel\2019_sv\$siliconValleyAnimation.mp4" 2048 }
if ([regex]::Matches($germany, 'class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact"').Count -ne 8 -or [regex]::Matches($germany, 'class="travel-gallery travel-gallery--compact[^\"]* masonry mason[234]"').Count -ne 8 -or [regex]::Matches($germany, '<img class="content-image"[^>]+alt="[^"]+"[^>]+--focus-x:').Count -ne 44 -or [regex]::Matches($germany, 'travel-gallery--sparse').Count -ne 4 -or $germany -match 'travel-journal__route|travel-gallery__item--tall') { throw "Germany must use eight route-free compact chapters and four bounded sparse galleries." }
if ([regex]::Matches($germany, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 9 -or [regex]::Matches($germany, '<source data-src="images/travel/2024_germany/[^\"]+\.mp4" type="video/mp4">').Count -ne 9 -or [regex]::Matches($germany, 'data-poster="images/travel/2024_germany/[^\"]+-poster\.webp"').Count -ne 9 -or $germany -match '(?:duisburg_gif1|cologne_gif[2678]|dusseldorf_gif1|kalkar_amusement|kalkar_pantry|xanten_gif1)\.webp') { throw "Germany animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($germanyAnimation in @('duisburg\duisburg_gif1', 'cologne\cologne_gif2', 'cologne\cologne_gif6', 'cologne\cologne_gif7', 'cologne\cologne_gif8', 'dusseldorf\dusseldorf_gif1', 'kalkar\kalkar_amusement', 'kalkar\kalkar_pantry', 'xanten\xanten_gif1')) { Assert-FileSizeBudget "images\travel\2024_germany\$germanyAnimation.mp4" 1024 }
if ([regex]::Matches($japan, '<video class="content-image perthimg journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 2 -or [regex]::Matches($japan, '<source data-src="images/travel/2025_japan/[^\"]+\.mp4" type="video/mp4">').Count -ne 2 -or [regex]::Matches($japan, 'data-poster="images/travel/2025_japan/[^\"]+-poster\.webp"').Count -ne 2 -or $japan -match '(?:kobegif1|kyotogif1)\.webp') { throw "Japan animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($japanAnimation in @('day3_osaka\kobegif1', 'day8_amanohashidate\kyotogif1')) { Assert-FileSizeBudget "images\travel\2025_japan\$japanAnimation.mp4" 1024 }
if ([regex]::Matches($usaCanada, '<video class="content-image journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 37 -or [regex]::Matches($usaCanada, '<source data-src="images/travel/2023_usa_canada/[^\"]+\.mp4" type="video/mp4">').Count -ne 37 -or [regex]::Matches($usaCanada, 'data-poster="images/travel/2023_usa_canada/[^\"]+-poster\.webp"').Count -ne 37 -or $usaCanada -match '(?:arcade|aquarium|cruise|little_island|madame|mnm|moma|museum_sex|okiboru|science_museum|train|viewboston|zoo)_gif\d+\.webp|amtrak_gif1\.webp') { throw "USA and Canada animations must use MP4 tiles and lightboxes with static WebP posters." }
foreach ($usaCanadaAnimation in @('day3\cruise_gif1', 'day3\madame_gif1', 'day3\madame_gif2', 'day3\museum_sex_gif1', 'day4\little_island_gif1', 'day4\okiboru_gif1', 'day4\okiboru_gif2', 'day5\moma_gif1', 'day5\moma_gif2', 'day6\amtrak_gif1', 'day6\aquarium_gif1', 'day6\aquarium_gif2', 'day6\viewboston_gif1', 'day7\science_museum_gif1', 'day7\zoo_gif1', 'day10\arcade_gif1', 'day10\arcade_gif2', 'day10\arcade_gif4', 'day11\aquarium_gif1', 'day11\aquarium_gif2', 'day11\aquarium_gif3', 'day11\aquarium_gif4', 'day11\aquarium_gif5', 'day11\aquarium_gif6', 'day12\zoo_gif1', 'day12\zoo_gif2', 'day12\zoo_gif3', 'day12\zoo_gif4', 'day13\train_gif1', 'day14\zoo_gif1', 'day14\zoo_gif2', 'day14\zoo_gif3', 'day14\zoo_gif4', 'day14\zoo_gif5', 'day14\zoo_gif6', 'day14\zoo_gif7', 'day16\mnm_gif1')) { Assert-FileSizeBudget "images\travel\2023_usa_canada\$usaCanadaAnimation.mp4" 1024 }
if ([regex]::Matches($australia, '<video class="content-image perthimg journal-animation" data-autoplay loop muted playsinline preload="none"').Count -ne 1 -or $australia -notmatch 'data-poster="images/travel/2024_australia/sydney_wollongong/kiamagif-poster\.webp"' -or $australia -notmatch '<source data-src="images/travel/2024_australia/sydney_wollongong/kiamagif\.mp4" type="video/mp4">' -or $australia -match 'kiamagif\.(?:gif|webp)') { throw "The Australia animation must use an MP4 tile and lightbox with a static WebP poster." }
Assert-FileSizeBudget 'images\travel\2024_australia\sydney_wollongong\kiamagif.mp4' 512
# The narrative paragraph lost its inline text-align:justify in Oct 2026 (phone rivers); match its opening words instead.
if ($australia -notmatch '<main id="main" class="[^"]*\bhomepage\b[^"]*\baustralia-journal\b[^"]*\bguangzhou-day--compact\b' -or [regex]::Matches($australia, '<strong>Route</strong>').Count -ne 10 -or [regex]::Matches($australia, 'class="guangzhou-route__stop"').Count -ne 40 -or [regex]::Matches($australia, 'class="guangzhou-day__route guangzhou-day__route--collapsible"').Count -ne 6 -or [regex]::Matches($australia, '<p class="travel-journal__note guangzhou-day__note">We decided to go to Australia').Count -ne 1 -or [regex]::Matches($australia, '<section class="travel-journal__day travel-journal__day--compact guangzhou-day guangzhou-day--compact">').Count -ne 10 -or $australia -match 'class="col-12"' -or $australia -match '(?i)Tap on the pictures' -or $australia -match '<h2 id="trip-section-\d+">(?:Melbourne|Sydney)\s*-') { throw "The Australia journal must retain ten template day sections with routes, one genuine narrative as a day note, concise headings, and no obsolete tap prompt or route-only writeups." }
if ([regex]::Matches($australia, '<div class="masonry mason4">').Count -ne 10 -or $australia -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/gallery.js')) -or $australia -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/travel-nav.js'))) { throw "Every Australia destination must retain its compact, swipeable gallery and inline route controls." }
if ($australia -notmatch 'class="[^"]*travel-journal__hero-image[^"]*"' -or $australia -notmatch 'class="[^"]*journal-banner[^"]*"[^>]+alt="The Twelve Apostles and the Great Ocean Road cliffs at sunset"') { throw "The Melbourne and Sydney banner must retain the Twelve Apostles image description." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.guangzhou-route\s*\{[^}]*display:\s*grid[^}]*counter-reset:\s*route-stop' -or $customCss -notmatch '(?s)\.guangzhou-route__stop::before\s*\{[^}]*content:\s*counter\(route-stop\)' -or $customCss -notmatch '(?s)\.guangzhou-route i\s*\{[^}]*display:\s*none') { throw "Guangzhou mobile routes must use the numbered vertical itinerary." }
if ($australia -notmatch 'sydney_bluemountain/zoo1\.jpg[^>]+--focus-y: 18%' -or $australia -notmatch 'sydney_bluemountain/zoo2\.jpg[^>]+--focus-y: 8%' -or $australia -notmatch 'sydney_zoo/zoo2\.jpg[^>]+--focus-y: 28%' -or $australia -notmatch 'sydney_aquarium/aqua5\.jpg[^>]+--focus-y: 18%' -or $japan -notmatch 'day5_osaka_usj/usj3\.jpg[^>]+--focus-y: 8%' -or $guangzhou -notmatch 'owl-photo-stop\.webp[^>]+--focus-y: 35%') { throw "Reviewed human and animal subjects must retain their head-safe focal points." }
if ([regex]::Matches($guangzhou, 'class="guangzhou-day__route guangzhou-day__route--collapsible"').Count -ne 2 -or [regex]::Matches($guangzhou, 'class="travel-route__more guangzhou-route__more"').Count -ne 4 -or $guangzhou -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/travel-nav.js')) -or $travelNavJs -notmatch "group\.classList\.toggle\('is-expanded'" -or $travelNavJs -match 'HTMLDialogElement|showModal\(' -or $travelNavJs -notmatch 'is-desktop-wrapped' -or $travelNavJs -notmatch 'route\.hidden = phoneNav\.matches && !expanded' -or $guangzhou -notmatch '<p class="travel-route-summary">' -or $travelNavJs -notmatch "'View all '" -or $customCss -notmatch '(?s)\.is-desktop-wrapped\.is-truncated[^}]*max-height:\s*var\(--route-row, 2\.45rem\)' -or $travelJournalCss -notmatch '(?s)\.guangzhou-route\s*\{\s*--route-row:\s*44px;[^}]*\}\s*\.page-travel-journal \.guangzhou-route__stop\s*\{\s*min-height:\s*var\(--route-row\)') { throw "Long Guangzhou routes must expand inline on both desktop and mobile." }
if ($guangzhou -notmatch 'class="[^"]*guangzhou-2026-journal[^"]*"' -or $customCss -notmatch '(?s)#main\.guangzhou-2026-journal \.travel-journal__content > \.guangzhou-day\s*\{[^}]*padding-top:\s*1\.25rem' -or $customCss -notmatch '(?s)#main\.guangzhou-2026-journal \.travel-journal__content > \.guangzhou-day:not\(:first-of-type\)\s*\{[^}]*margin-top:\s*0\.75rem') { throw "Guangzhou must retain its isolated compact mobile day spacing trial." }
if ($travelNavJs -notmatch "classList\.add\('is-travel-journal-scroll-guard'\)" -or $travelNavJs -notmatch 'strip\.scrollTo' -or $travelNavJs -match 'guangzhouScrollTrial' -or $customCss -notmatch '(?s)html\.is-travel-journal-scroll-guard,\s*html\.is-travel-journal-scroll-guard body\s*\{[^}]*overscroll-behavior-y:\s*none') { throw "Every journal must suppress Safari pull-to-refresh and centre active tabs by scrolling only the horizontal strip." }
# Four tall bricks since Oct 2026: the Day 5 driving-simulator clip became a normal tile so that day's 14 tiles fill four complete rows (owner: the lone tile in a fifth row read as broken spacing).
if ([regex]::Matches($guangzhou, 'guangzhou-gallery__brick--tall').Count -ne 4 -or $customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry\s*\{[^}]*grid-auto-rows:\s*auto' -or $customCss -notmatch '(?s)\.guangzhou-gallery__brick--tall\s*\{[^}]*grid-row:\s*span 2' -or $guangzhou -match 'meal-collage-two\.webp') { throw "Vertical Guangzhou meal collages must span exactly two equal desktop rows and the duplicate Day 1 collage must stay removed." }
if ($customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry \.brick\s*\{[^}]*aspect-ratio:\s*4 / 3[^}]*contain-intrinsic-size:\s*none' -or $customCss -notmatch '(?s)\.guangzhou-day--compact \.masonry \.guangzhou-gallery__brick--tall\s*\{[^}]*aspect-ratio:\s*auto') { throw "Compact gallery bricks must keep the ratio-based placeholder that stops contain-intrinsic-size from opening gaps under grid rows." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.guangzhou-gallery__brick--tall \.content\s*\{[^}]*height:\s*auto' -or $customCss -notmatch '(?s)\.guangzhou-journal \.content-details h3,\s*\.guangzhou-journal \.content-details p\s*\{[^}]*text-overflow:\s*ellipsis[^}]*white-space:\s*nowrap') { throw "Guangzhou mobile collages and captions must remain flush and single-line." }
# The desktop dead-space fix put a 4/3 aspect-ratio placeholder on compact
# gallery bricks. On phones the caption is a static bar below the image, so the
# phone brick must reset aspect-ratio to auto or the 4/3 box clips the caption.
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.guangzhou-day--compact \.masonry \.brick\s*\{[^}]*aspect-ratio:\s*auto[^}]*content-visibility:\s*visible[^}]*contain-intrinsic-size:\s*none') { throw "Phone gallery rows must fit the image and caption without clipping or reserving a 320px offscreen placeholder." }
# Reserve the cover before the photo loads. The fallback must keep white text legible.
if ($travelJournalCss -notmatch '(?s)#main \.travel-journal__hero-image\s*\{[^}]*width:100vw[^}]*background:var\(--paper\)' -or $travelJournalCss -notmatch '\.story-scene\s*\{[^}]*color:var\(--ink\)!important') { throw "Cover photos need full-width space and the trip's ink on its paper, including on hover." }
if ($guangzhou -notmatch '(?s)Monday, 11 May.*?wanguo-outlet-mall\.webp.*?</section>' -or $guangzhou -match '(?s)Wednesday, 13 May.*?<small>W.ngu. .ot.l.is.</small>.*?</section>') { throw "The Wanguo Outlets photo must remain on 11 May only (its route stop went with the highlights-only trim, 19 Nov 2026)." }
if ($guangzhou -match 'class="content-(?:title|text)"[^>]*>[^<]*(?:10|11|12|13|14|15) May') { throw "Guangzhou image captions must not repeat itinerary dates." }
if ($guangzhou -notmatch '(?s)Sunday, 10 May.*?hotel-breakfast-buffet\.webp.*?</section>' -or $guangzhou -notmatch '(?s)Wednesday, 13 May.*?echic-hotel-room\.webp.*?roast-duck-wraps\.webp.*?</section>' -or $guangzhou -notmatch 'Men Tong Bing Sutt' -or $guangzhou -notmatch 'Secret Trip Western Restaurant' -or $guangzhou -notmatch 'Kapeng Western Restaurant') { throw "Guangzhou meal locations or corrected moments are missing." }
if ($guangzhou -notmatch '(?s)Day 5 &ndash; Science Centre.*?bubble-tram-sunset\.webp.*?meal-collage-four\.webp.*?hotpot-dinner\.webp.*?meal-collage-five\.webp.*?tianhe-steak\.webp.*?canton-tower-frame\.jpg.*?canton-tower-bubble-tram\.webp.*?</section>') { throw "Guangzhou Day 5 must alternate its final tall and standard images to fill the desktop grid without an empty row." }
if ($customCss -notmatch '(?s)\[id\^="trip-section-"\]\s*\{[^}]*scroll-margin-top:\s*var\(--travel-nav-offset, 7rem\)' -or $customCss -notmatch '(?s)\.travel-jump-groups\s*\{[^}]*flex-wrap:\s*nowrap[^}]*overflow-x:\s*auto' -or $customCss -notmatch '(?s)@media screen and \(max-width: 980px\).*?\[id\^="trip-section-"\]\s*\{[^}]*scroll-margin-top:\s*var\(--travel-nav-offset, 4rem\)' -or $customCss -notmatch '(?s)\.page-travel-journal #wrapper > #navPanelToggle\s*\{[^}]*opacity:\s*0[^}]*pointer-events:\s*none' -or $customCss -notmatch '(?s)\.travel-section-nav--with-menu #navPanelToggle[^}]*position:\s*static[^}]*border-right:' -or $customCss -notmatch '(?s)\.travel-section-nav\s*\{[^}]*width:\s*100%[^}]*background:\s*rgba\(25, 30, 35, 0\.98\)[^}]*transition:' -or $customCss -notmatch '\.travel-section-nav\.is-stuck\s*\{\s*box-shadow:\s*0 0\.3rem' -or $travelNavJs -notmatch 'nav\.insertBefore\(menuToggle, nav\.firstChild\)' -or $travelNavJs -notmatch "nav\.classList\.toggle\('is-stuck'" -or $travelNavJs -notmatch 'ResizeObserver' -or $travelNavJs -notmatch 'observer\.observe\(nav\)' -or $travelNavJs -notmatch 'cancelUnexpectedScroll' -or $travelNavJs -notmatch "document\.readyState !== 'complete'" -or $travelNavJs -notmatch 'stableTicks >= 2' -or $travelNavJs -notmatch '(?s)var correct = function.*?updateNavSurface\(\).*?getBoundingClientRect\(\)\.height' -or $travelNavJs -notmatch 'window\.location\.hash' -or $travelNavJs -notmatch '--travel-nav-offset') { throw "Travel tabs must retain the one-row dark sticky rail, integrated menu, user-scroll cancellation, and settled post-load anchor correction." }
if ($travelNavJs -notmatch '(?s)var cleanup = function \(\) \{.*?cancelled = true;' -or $travelNavJs -notmatch 'document\.documentElement\.scrollHeight - window\.innerHeight' -or $travelNavJs -notmatch 'Math\.min\(targetTop - offset, maxScroll\)' -or $travelNavJs -match '\.scrollIntoView\(') { throw "Anchor landing must disarm on teardown, clamp its target to the end of the scroll range, and never call scrollIntoView." }
$usedScenes = @{}
$usedPalettes = @{}
$usedSketches = @{}
foreach ($journalName in $journalPageNames) {
    $journalMarkup = Get-Content -LiteralPath (Join-Path $dist $journalName) -Raw -Encoding UTF8
    if ($journalMarkup -notmatch 'travel-journal__title') { throw "$journalName is missing its text title." }
    $sectionNav = [regex]::Match($journalMarkup, '(?s)<nav class="travel-section-nav".*?</nav>').Value
    $chapters = [regex]::Match($journalMarkup, '(?s)<details class="section-picker chapter-picker">.*?</details>').Value
    $chapterTargets = @([regex]::Matches($chapters, 'href="#trip-section-\d+"') | ForEach-Object Value)
    $stripTargets = @([regex]::Matches($sectionNav, 'href="#trip-section-\d+"') | ForEach-Object Value)
    $cover = [regex]::Match($journalMarkup, '(?s)<header class="major travel-journal__hero [^"]*">.*?</header>').Value
    # Returning to the same country is fine. Reusing its scene, colour pair
    # or drawing is almost always a copy left behind in a new fragment.
    $theme = $journalManifest.Where({ "$($_.slug).html" -eq $journalName }, 'First')[0].theme
    $pair = "$($theme.paper)/$($theme.accent)"
    $art = [regex]::Matches($cover, '(?s)<svg class="journal-sketch" viewBox="0 0 120 66" aria-hidden="true">(.*?)</svg>')
    if ($art.Count -ne 1 -or !$journalMarkup.Contains(('data-scene="{0}"' -f $theme.scene)) -or !$journalMarkup.Contains(('--paper:{0};--ink:{1};--accent:{2};--light:{3}' -f $theme.paper,$theme.ink,$theme.accent,$theme.light))) { throw "$journalName needs its own cover drawing and palette." }
    $drawing = $art[0].Groups[1].Value -replace '\s+', ''
    if (!$drawing -or $usedSketches[$drawing]) { throw "$journalName needs a new illustration. Check $($usedSketches[$drawing])." }
    if ($usedScenes[$theme.scene]) { throw "$journalName repeats the cover scene from $($usedScenes[$theme.scene])." }
    if ($usedPalettes[$pair]) { throw "$journalName repeats the paper and accent from $($usedPalettes[$pair])." }
    $usedScenes[$theme.scene] = $usedPalettes[$pair] = $usedSketches[$drawing] = $journalName
    # Optional theme keys: the page says so on <html> and links journal-paper.css; no other journal does.
    $paperLink = $journalMarkup -match 'data-href="/?assets/css/journal-paper\.css\?v=|href="/?assets/css/journal-paper\.css\?v='
    if ([bool]$theme.surface -ne ($journalMarkup.Contains(' data-surface ') -and $journalMarkup.Contains(' style="--surface:' + $theme.surface + ';')) -or [bool]$theme.seal -ne $journalMarkup.Contains(' data-seal="' + $theme.seal + '"') -or $paperLink -ne [bool]($theme.surface -or $theme.seal)) { throw "$journalName and its theme disagree on the page surface or day seal." }
    # Pinned map: a journal has one exactly when journals/maps/<slug>.json exists. Its article names journal-map.js and
    # four published files; every day in the data is a section on the page, every stop a route stop of that day.
    $mapSlug = [IO.Path]::GetFileNameWithoutExtension($journalName)
    $mapSource = Join-Path $root "journals\maps\$mapSlug.json"
    $mapTag = [regex]::Match($journalMarkup, '<article\b[^>]* data-journal-map="(assets/js/journal-map\.js\?v=[0-9a-f]+)" data-map-files="([^"]+)"')
    if ((Test-Path -LiteralPath $mapSource) -ne $mapTag.Success) { throw "$journalName and journals/maps disagree on whether it has a pinned map." }
    if ($mapTag.Success) {
        $mapFiles = $mapTag.Groups[2].Value.Split('|')
        if ($mapFiles.Count -ne 4 -or $mapFiles[0] -notmatch "^assets/data/maps/$mapSlug\.json\?v=[0-9a-f]+$" -or $mapFiles[1] -notmatch '^assets/vendor/maplibre-gl/maplibre-gl\.js\?v=[\d.]+$' -or $mapFiles[2] -notmatch '^assets/vendor/maplibre-gl/maplibre-gl\.css\?v=[\d.]+$' -or $mapFiles[3] -notmatch '^assets/css/journal-map\.css\?v=[0-9a-f]+$') { throw "$journalName lists the wrong files for its pinned map." }
        foreach ($mapFile in $mapFiles) { if (-not (Test-Path -LiteralPath (Join-Path $dist ($mapFile -replace '\?.*$', '')))) { throw "$journalName names a pinned-map file that was not published: $mapFile" } }
        Assert-FileSizeBudget "assets\data\maps\$mapSlug.json" 24
        $mapData = Get-Content -LiteralPath $mapSource -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($mapData.style -notmatch '^https://tiles\.openfreemap\.org/' -or -not $mapData.palette.route -or @($mapData.days).Count -eq 0) { throw "$mapSlug.json needs a style, a palette and its days." }
        foreach ($mapDay in @($mapData.days)) {
            $daySection = [regex]::Match($journalMarkup, '(?s)<section\b(?:(?!<section\b).)*?<h2 id="' + [regex]::Escape($mapDay.id) + '".*?</section>').Value
            if (-not $daySection) { throw "$mapSlug.json names a day the page does not have: $($mapDay.id)" }
            foreach ($mapStop in @($mapDay.stops)) {
                if ($daySection -notmatch ('<span(?: lang="[\w-]+")?>' + [regex]::Escape([System.Net.WebUtility]::HtmlEncode($mapStop.name)) + '</span>') -and $daySection -notmatch ('<span(?: lang="[\w-]+")?>' + [regex]::Escape($mapStop.name) + '</span>') -and $daySection -notmatch ('<span(?: lang="[\w-]+")?>' + [regex]::Escape([System.Net.WebUtility]::HtmlEncode($mapStop.name).Replace('&#39;', '&#x27;')) + '</span>')) { throw "$mapSlug.json has a stop the route of $($mapDay.id) does not name: $($mapStop.name)" }
            }
            foreach ($mapLeg in @($mapDay.legs)) { if (@('drive', 'walk', 'ride') -notcontains $mapLeg.mode -or @($mapLeg.path).Count -lt 2) { throw "$mapSlug.json has a leg without a mode or a path in $($mapDay.id)." } }
        }
    }
    $sceneLinks = [regex]::Matches($cover, '<a class="story-scene" (href="#(?<chapter>trip-section-\d+)")(?: data-scene-photo="(?<photo>[^"]+)")?>')
    if ($sceneLinks.Count -ne 1 -or $cover -notmatch '<a class="story-scene" [^>]*><svg [^>]+aria-hidden="true"' -or $stripTargets -notcontains $sceneLinks[0].Groups[1].Value -or $cover -notmatch 'class="journal-intro__eyebrow">[^<]+<' -or $cover -notmatch 'class="travel-journal__quick-nav"') { throw "$journalName needs a location, one scene link to a listed chapter and the trip summary in its cover." }
    $scenePhoto = $sceneLinks[0].Groups['photo'].Value
    if ($scenePhoto) {
        $sceneTile = $indexedPhotos.Where({ $_.id -ceq $scenePhoto }, 'First')
        if (!$sceneTile.Count -or "$($sceneTile[0].trip).html" -cne $journalName -or $sceneTile[0].section -cne $sceneLinks[0].Groups['chapter'].Value) {
            throw "$journalName must feature an indexed photo from its linked chapter: $scenePhoto"
        }
    }
    if ($stripTargets.Count -gt 1 -and ($chapterTargets -join ' ') -ne ($stripTargets -join ' ')) { throw "$journalName must list the same chapters in the phone picker and section strip." }
    foreach ($heading in [regex]::Matches($journalMarkup, '<h2 id="(trip-section-\d+)"[^>]*>(.*?)</h2>')) {
        if ($sectionNav -notmatch ('href="#' + $heading.Groups[1].Value + '"')) { throw "$journalName has an unreachable journal section: $($heading.Groups[1].Value)" }
    }
    if ($journalMarkup -notmatch '<body class="page-travel-journal">') { throw "$journalName is missing the shared mobile travel-navigation scope." }
    if ($journalMarkup -notmatch '<li class="active"><a aria-current="true" href="travel"><svg class="nav-icon"[^>]*>.*?</svg><span>Travel</span></a>') { throw "$journalName must highlight Travel in the global navigation." }
    if ($journalMarkup -notmatch 'class="[^"]*journal-banner[^"]*"') { throw "$journalName is missing its explicit high-resolution journal banner marker." }
    if ($journalMarkup -notmatch '<main id="main"[^>]*data-journal-template="v2"' -or [regex]::Matches($journalMarkup, 'class="travel-section-nav').Count -ne 1 -or [regex]::Matches($journalMarkup, 'class="travel-pagination"').Count -ne 1 -or $journalMarkup -notmatch '<nav class="travel-pagination"[^>]*><a class="site-pager__link site-pager__link--previous".*?</a><a class="site-pager__link site-pager__link--next".*?</a></nav>' -or $journalMarkup -notmatch [regex]::Escape((Get-DistAssetRef 'assets/css/travel-journal.css')) -or $journalMarkup -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/travel-nav.js')) -or $journalMarkup -match '{{[A-Z_]+}}') { throw "$journalName is not rendered exactly once through the shared travel journal template and scroll guard." }
}
if ($guangzhou -notmatch '<main id="main" class="[^"]*travel-journal[^"]*travel-journal--compact[^"]*guangzhou-journal' -or $guangzhou -notmatch 'class="travel-journal__content[\s"]' -or $guangzhou -match '<!DOCTYPE HTML>.*<!DOCTYPE HTML>') { throw "Guangzhou must prove the content-only compact journal build path without nesting a legacy document shell." }
if ($japan -notmatch 'sizes="\(max-width: 736px\) and \(min-resolution: 2\.5dppx\) 266px, 100vw"' -or $travelJournalCss -notmatch '\.journal-intro \.date:before\s*\{[^}]*flex:none') { throw "Journal banners need density-capped sources and a fixed-width divider beside the date." }
# Journal tiles use 480w phone previews (160px slot -> 480w at DPR 3);
# only the LCP banner keeps the full-width 100vw phone slot. These previews
# reduce contention beyond the earlier 800w phone cap. A full-width gallery
# slot would select original files again on high-DPR phones.
# Desktop journal tiles are five-up and measured 129-325px wide between 737px and
# 1920px viewports, so the slot is 20vw (-480 on 1x, -800 on 2x). The old 800px
# slot pulled -800 on 1x and the full original on 2x for a ~220px tile (Sep 2026).
# The pre-wedding and house masonry tiles and the personal timeline cards author
# their own measured slots in the source HTML (Oct 2026): tiles are 331px at 1440
# and 441px at 1920 (20vw, the journal precedent: 1x stays on -480 with no upscale and
# 2x on -800 rather than the originals), 273px at 1024 (27vw), two-up ~305px at 800 (40vw) and
# single-column 561px at 737 (76vw); the timeline image column is 215-234px up to
# 1680 and 312px at the 16pt root (re-measured 15 Nov 2026 after the steady-cards
# redesign; 275/366px sent -800 to 2x laptops, 1001 KB against 439 KB). Phones get the truthful 85/90vw up to DPR 2.5
# and a 266px cap above it so a DPR-3 phone keeps the -800 tier instead of the
# 1067-1600px originals. The old 250px/800px default sent 1600px house WebPs and
# 800w files to 313px phone cards and full originals to 2x desktops.
$tileSizes = '(max-width: 736px) and (min-resolution: 2.5dppx) 266px, (max-width: 736px) 90vw, (max-width: 767px) 76vw, (max-width: 1023px) 40vw, (max-width: 1279px) 27vw, 20vw'

$personalCardSizes = '(max-width: 736px) and (min-resolution: 2.5dppx) 266px, (max-width: 736px) calc(100vw - 4.5rem), (max-width: 980px) 40vw, (max-width: 1680px) 368px, 490px'
# Nov 2026: four-up tiles are 224px to 1365px, 244px to 1680px and 325px above;
# the slot claims 240px in the middle band so 2x laptops take -480 (2.0x), not -800.
# Two-up sparse days (328px tiles) keep 20vw.
$journalTileSizes = '(max-width: 736px) 160px, (max-width: 1179px) 20vw, (max-width: 1365px) 224px, (max-width: 1680px) 240px, 325px'
if ($japan -notmatch ('sizes="' + [regex]::Escape($journalTileSizes) + '"') -or $perth -notmatch '(?s)masonry mason2">(?:(?!<div class="[^"]*\bmasonry\b).)*?sizes="\(max-width: 736px\) 160px, 20vw"' -or $japan -match 'sizes="\(max-width: 736px\) (?:100vw|250px), (?:800px|20vw)"' -or $usaCanada -match 'sizes="\(max-width: 736px\) 250px, (?:800px|20vw)"') { throw "Journal gallery images must use the measured desktop tile slots with 480w phone previews." }
# Pre-wedding (21 Dec 2026, the turning book): 25 photos, each an AVIF set from 480w with the -480 WebP or JPEG tiers
# behind it for browsers without AVIF, and a measured width and height.
$bookPhotos = [regex]::Matches($prewed, '<picture class="ph[^"]*"[^>]*\bdata-stem="(\d{4})" data-th="images/personal/prewed/th-\1\.avif"(?: data-pos="[\d% ]+")?><source type="image/avif" srcset="images/personal/prewed/\1-480\.avif 480w[^"]*"[^>]*><img src="images/personal/prewed/\1-min\.jpg" srcset="images/personal/prewed/\1-min-480\.(?:jpg|webp) 480w[^"]*"[^>]*\bwidth="\d+" height="\d+" alt="[^"]+"')
if ($bookPhotos.Count -ne 25 -or @($bookPhotos | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique).Count -ne 25 -or [regex]::Matches($prewed, '<img\b').Count -ne 25) { throw "Pre-wedding must lay out its 25 photos once each, as AVIF sets with -480 WebP or JPEG fallbacks." }
# House (20 Dec 2026): ten gallery photos, each an AVIF set with a file at the exact width of its slot, src the largest (the viewer's zoom loads src).
$houseGallery = [regex]::Matches($house, '<div class="brick container" data-frame="(\d+)" id="frame-\1"><div class="content"><img class="content-image" alt="[^"]+" src="(images/personal/house/residence-\1-(\d+)\.avif)" srcset="([^"]+)" sizes="[^"]+" width="\3" height="\d+" loading="lazy" decoding="async"')
if ($houseGallery.Count -ne 10 -or ($houseGallery | Where-Object { $_.Groups[4].Value -notmatch ([regex]::Escape($_.Groups[2].Value) + ' ' + $_.Groups[3].Value + 'w$') }) -or [regex]::Matches($house, 'class="content-image"').Count -ne 11) { throw "House must show the cover and ten AVIF gallery photos, each listing its largest file last as its src." }
# Browsers without AVIF switch to the same widths in WebP (the page script reads data-fallback-srcset).
foreach ($photo in $houseGallery) { if (-not $house.Contains($photo.Value + ' data-fallback-srcset="' + ($photo.Groups[4].Value -replace '\.avif ', '.webp ') + '"')) { throw "House photo $($photo.Groups[1].Value) must list its WebP fallback set." } }
$houseFrames = $houseGallery | ForEach-Object { $_.Groups[1].Value }
$houseJumps = [regex]::Matches($house, '<a href="#frame-(\d+)"') | ForEach-Object { $_.Groups[1].Value }
if (($houseFrames -join ',') -ne ($houseJumps -join ',')) { throw "House Index links must follow the gallery order." }
if ($house -match '\(max-width:1100px\) (38|58)vw' -or $house -notmatch 'class="menu-shade"') { throw "Check the House gallery slot widths and menu backdrop." }
if ($house -notmatch 'avifProbe\.onerror') { throw "House must switch browsers without AVIF to the WebP sets." }
if ([regex]::Matches($personal, '<img src="images/personal/[^"]+"[^>]*\bsizes="' + [regex]::Escape($personalCardSizes) + '"[^>]*\bsrcset="[^"]*-480\.(?:jpg|webp) 480w').Count -ne 20 -or $personal -match 'sizes="\(max-width: 736px\) 250px, 800px"') { throw "Personal timeline cards must publish -480 variants and the measured card image slot." }

if ([regex]::Matches($usaCanada, '-480\.(?:jpg|webp) 480w').Count -lt 150 -or [regex]::Matches($perth, '-480\.(?:jpg|webp) 480w').Count -lt 80 -or [regex]::Matches($europe, '-480\.(?:jpg|webp) 480w').Count -lt 50) { throw "Journal galleries must publish -480 variants so the 20vw slot has a 1x source (run tools/images/make-responsive-variants.py)." }
# 5 Nov 2026: most tiers are WebP (194, 101 and 65 at the switch); falling below means they were lost.
if ([regex]::Matches($usaCanada, '-480\.webp 480w').Count -lt 180 -or [regex]::Matches($perth, '-480\.webp 480w').Count -lt 90 -or [regex]::Matches($europe, '-480\.webp 480w').Count -lt 60) { throw "Journal galleries lost their WebP -480 tiers (run tools/images/make-responsive-variants.py --webp-tiers)." }
# Poster attributes are fetched at page load even under preload="none" (37 stills,
# ~1.5 MB on USA/Canada). The build moves them to data-poster and gallery.js attaches
# each poster as the animation nears the viewport; travel-map.js reads either form.
if ($japan -match '<video\b[^>]*\sposter="' -or $usaCanada -match '<video\b[^>]*\sposter="' -or $galleryJs -notmatch 'var revealPoster = function' -or $galleryJs -notmatch 'video\.dataset\.poster' -or $galleryJs -notmatch 'if \(entry\.isIntersecting\) warmAnimation\(entry\.target\)' -or $galleryJs -notmatch 'var warmAnimation = function \(video, playing\) \{\s*revealPoster\(video\);\s*attachSource\(video, playing\);' -or $galleryJs -notmatch 'warmAnimation\(source\);\s*viewerVideo\.src = source\.currentSrc \|\| source\.querySelector\(''source''\)\.getAttribute\(''data-src''\);\s*viewerVideo\.poster = source\.poster' -or $travelMapJs -notmatch 'video\[data-poster\]' -or $travelMapJs -notmatch "getAttribute\('data-poster'\)") { throw "Journal animation posters must defer via data-poster, attach near the viewport and in the lightbox, and stay readable by the atlas detail card." }
if ($guangzhou -match '(?i)\b(?:6:40|6 pm|10:40)\b' -or $guangzhou -notmatch 'We left early for the airport and flew home') { throw "Guangzhou notes must avoid fixed timings and retain the departure summary." }
if ($galleryJs -notmatch "(?s)var panStep = !currentIsVideo && zoomLevel > 1 &&.*?ArrowLeft: \[1, 0\].*?renderMediaTransform\(\);\s*return;\s*\}\s*if \(event\.key === 'ArrowLeft'\) show\(current - 1\)") { throw "Lightbox arrow keys must pan a zoomed still before they page through media." }
if ($galleryJs -notmatch "querySelectorAll\('#main img'\)" -or $galleryJs -notmatch 'guangzhou-day--compact \.masonry' -or $galleryJs -notmatch 'journal-lightbox-trigger' -or $galleryJs -notmatch 'journal-gallery-controls' -or $galleryJs -notmatch 'journal-gallery-arrow' -or $galleryJs -notmatch "imageAhead = onPhone \? '1800px' : '900px'" -or $galleryJs -notmatch 'rootMargin: imageAhead }' -or $guangzhou -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/gallery.js'))) { throw "Journal media must use the shared lightbox, near-viewport image warmup, and persistent mobile gallery navigation." }
# 6 Nov 2026: warming 1800px both ways made a day jump load ~31 photos at once with the
# landing photo last (slow 4G 4.7 s). Photos warm ahead of the scroll direction (behind:
# half a screen) and phone rows warm within half a screen.
if ($galleryJs -notmatch 'return down \? rect\.bottom > -innerHeight / 2 : rect\.top < innerHeight \* 1\.5;' -or $galleryJs -notmatch 'else if \(wanted\(entry\.boundingClientRect\)\) warm\(entry\.target\);\s*else deferred\.add\(entry\.target\);' -or $galleryJs -notmatch 'deferred\.forEach\(function \(image\) \{ if \(wanted\(image\.getBoundingClientRect\(\)\)\) warm\(image\); \}\);' -or $galleryJs -notmatch "rootMargin: \(onPhone \? '50%' : imageAhead\) \+ ' 0px'") { throw "Journal photo warmup must follow the reading direction, and phone rows must warm within half a screen." }
# The journal banner hero must not open the lightbox or get a zoom cursor.
if ($galleryJs -notmatch "!image\.classList\.contains\('journal-banner'\)" -or $galleryJs -notmatch '\.guangzhou-journal__hero-image') { throw "The lightbox collector must exclude the journal banner hero." }
# 6 Nov 2026: <source src> froze WebKit 2-3 s after load (37 videos) and playback at the first
# visible pixel let a swipe start every clip it passed. Sources ship as data-src; playback waits
# for half the clip on screen for 300ms, and leaving drops an unfinished download.
if ($usaCanada -match '<source src=' -or $europe -match '<source src=' -or [regex]::Matches($usaCanada, '<source data-src="').Count -ne 37 -or $galleryJs -notmatch "querySelector\('source\[data-src\]'\)" -or $galleryJs -notmatch "fresh\.setAttribute\('src', source\.getAttribute\('data-src'\)\);\s*video\.replaceChild\(fresh, source\);" -or $galleryJs -notmatch 'warmAnimation\(video, true\)' -or $galleryJs -notmatch 'video\.networkState !== 2 \|\| video\.readyState > 3\) return;' -or $galleryJs -notmatch 'entry\.intersectionRatio >= 0\.5' -or $galleryJs -notmatch '\}, 300\);' -or $galleryJs -notmatch 'threshold: \[0, 0\.5\]' -or $galleryJs -notmatch "source && source\.getAttribute\('data-src'\), media\.getAttribute\('data-poster'\)") { throw "Journal animations must ship <source data-src>, attach it with the poster, play after a half-visible dwell, and drop unfinished downloads offscreen." }
if ($galleryJs -notmatch 'video\.journal-animation' -or $galleryJs -notmatch '__nearViewport' -or $galleryJs -notmatch "posterAhead = onPhone \? '1800px' : '600px'" -or $galleryJs -notmatch 'rootMargin: posterAhead }' -or $japan -match '<video\b[^>]*\sautoplay\b') { throw "Journal animations must defer their download via data-autoplay and play only near the viewport." }
# The muted GIF-style lightbox clips drop native controls for an accessible
# tap/keyboard play-pause toggle; a pause affordance must always survive.
if ($galleryJs -match 'lightbox__video[^>]*\bcontrols\b' -or $galleryJs -notmatch 'class="lightbox__image lightbox__video" role="button" tabindex="0"' -or $galleryJs -notmatch "viewerVideo\.addEventListener\('click', toggleVideo\)" -or $galleryJs -notmatch "'Play animation'" -or $galleryJs -notmatch "'Pause animation'") { throw "Lightbox video must drop native controls for an accessible tap/keyboard play-pause toggle." }
# Root and fixed-body locking is required on iPhone; body overflow alone still
# lets the document rubber-band behind a modal. Closing restores the exact
# reading position before focus returns to the opening tile.
if ($galleryJs -notmatch 'lockedScrollY = window\.pageYOffset' -or $galleryJs -notmatch "document\.documentElement\.classList\.add\('lightbox-open'\)" -or $galleryJs -notmatch "style\.setProperty\('--lightbox-scroll-offset'" -or $galleryJs -notmatch "document\.documentElement\.classList\.remove\('lightbox-open'\)" -or $galleryJs -notmatch 'window\.scrollTo\(0, lockedScrollY\)' -or $galleryJs -notmatch 'focus\(\{ preventScroll: true \}\)' -or $customCss -notmatch '(?s)html\.lightbox-open,\s*body\.lightbox-open\s*\{[^}]*overflow:\s*hidden[^}]*overscroll-behavior:\s*none' -or $customCss -notmatch '(?s)body\.lightbox-open\s*\{[^}]*position:\s*fixed[^}]*top:\s*var\(--lightbox-scroll-offset,\s*0\)[^}]*width:\s*100%') { throw "Open lightboxes must freeze root and body scrolling, then restore the exact reading position and trigger focus." }
# Swipes share the existing circular show() path. Native touch events cover
# iPhone, pointer events add pen navigation and zoomed mouse/pen panning, and
# the full overlay remains the gesture surface even for short landscape media.
if ($galleryJs -notmatch 'SWIPE_THRESHOLD = 48' -or $galleryJs -notmatch 'SWIPE_AXIS_RATIO = 1\.25' -or $galleryJs -notmatch 'SWIPE_CLICK_SLOP = 10' -or $galleryJs -notmatch "overlay\.addEventListener\('touchstart'" -or $galleryJs -notmatch "overlay\.addEventListener\('touchmove'" -or $galleryJs -notmatch "overlay\.addEventListener\('touchend'" -or $galleryJs -notmatch "overlay\.addEventListener\('touchcancel'" -or $galleryJs -notmatch "if \(event\.pointerType === 'touch'\) return" -or $galleryJs -notmatch "if \(!canPan && event\.pointerType !== 'pen'\)" -or $galleryJs -notmatch "overlay\.addEventListener\('pointerdown'" -or $galleryJs -notmatch "overlay\.addEventListener\('pointermove'" -or $galleryJs -notmatch 'horizontalDistance <= verticalDistance \* SWIPE_AXIS_RATIO' -or $galleryJs -notmatch 'show\(current \+ \(deltaX < 0 \? 1 : -1\)\)' -or $galleryJs -notmatch 'ignoreClickUntil = Date\.now\(\) \+ 500' -or $customCss -notmatch '(?s)\.lightbox\s*\{[^}]*touch-action:\s*none' -or $galleryJs -notmatch 'var pinchable = !currentIsVideo && event\.touches\.length === 2') { throw "Lightbox swipe navigation must remain full-screen, horizontal, thresholded, iPhone-safe, pinch-safe, and distinct from video taps." }
if ($galleryJs -notmatch '(?s)pointerdown[^;]*?pointerDownTarget = event\.target' -or $galleryJs -notmatch 'if \(!pointerCaptured && travelled >= SWIPE_CLICK_SLOP\)' -or $galleryJs -match "(?s)addEventListener\('pointerdown'.*?setPointerCapture.*?\}\);\s*overlay\.addEventListener\('pointermove'" -or $galleryJs -notmatch 'if \(pressTarget && pressTarget !== overlay && pressTarget !== viewport\) return' -or $galleryJs -notmatch '(?s)if \(Date\.now\(\) >= ignoreClickUntil\) return;.*?if \(startsOnControl\(event\.target\)\) return;.*?stopImmediatePropagation' -or $galleryJs -notmatch 'var handOffFocusBeforeHiding = function' -or $galleryJs -notmatch '(?s)if \(currentIsVideo\) handOffFocusBeforeHiding\(tools\);.*?tools\.hidden = currentIsVideo' -or $galleryJs -notmatch '(?s)handOffFocusBeforeHiding\(viewerVideo\);\s*viewerVideo\.hidden = true' -or $galleryJs -notmatch '(?s)handOffFocusBeforeHiding\(viewerImage\);\s*viewerImage\.hidden = true' -or $galleryJs -notmatch '(?s)pointermove.*?if \(event\.buttons === 0\) \{\s*cancelGesture\(\);' -or $galleryJs -notmatch '(?s)var close = function.*?cancelGesture\(\);\s*ignoreClickUntil = 0') { throw "Lightbox pointer capture must be deferred to a real drag, backdrop close must test where its own press began, gesture suppression must spare controls, hiding any focused element must hand off focus, a buttonless move must cancel the gesture, and close must reset gesture state." }
# Still-image tools follow the established gallery pattern: accessible controls
# live in a toolbar, only wide portrait-phone images expose landscape view, and
# a bounded shared transform owns button/double-tap/pinch zoom plus panning.
if ($galleryJs -notmatch 'class="lightbox__tools" role="group" aria-label="Image controls"' -or $galleryJs -notmatch 'class="lightbox__rotate"[^>]*aria-label="Use landscape view"[^>]*aria-pressed="false"[^>]*hidden' -or $galleryJs -notmatch 'class="lightbox__zoom-out"[^>]*aria-label="Zoom out"[^>]*disabled' -or $galleryJs -notmatch 'class="lightbox__zoom-in"[^>]*aria-label="Zoom in"' -or $galleryJs -notmatch "matchMedia\('\(max-width: 600px\) and \(orientation: portrait\)'\)" -or $galleryJs -notmatch 'dimensions\.width > dimensions\.height \* 1\.12' -or $galleryJs -notmatch "rotateButton\.setAttribute\('aria-pressed'" -or $galleryJs -notmatch 'zoomLevel = clamp\(nextZoom, 1, 3\)' -or $galleryJs -notmatch 'currentSource\.src && viewerImage\.src !== currentSource\.src' -or $galleryJs -notmatch "gestureMode = 'pinch'" -or $galleryJs -notmatch "gestureMode = 'pan'" -or $galleryJs -notmatch 'setZoom\(zoomLevel > 1 \? 1 : 2\)' -or $customCss -notmatch '(?s)\.lightbox__viewport\s*\{[^}]*overflow:\s*hidden[^}]*touch-action:\s*none' -or $customCss -notmatch '(?s)\.lightbox__image\s*\{[^}]*translate3d\(var\(--lightbox-pan-x[^}]*rotate\(var\(--lightbox-rotation[^}]*scale\(var\(--lightbox-scale') { throw "Lightbox still images must retain contextual landscape view, bounded zoom, high-resolution upgrade, and pan gestures in an accessible toolbar." }
# Landscape view gives the reclaimed caption height to the image. The semantic
# figcaption stays in the accessibility tree; an Info toggle can temporarily
# reveal it as an upright, non-layout-shifting panel above the navigation band.
if ($galleryJs -notmatch 'class="lightbox__info"[^>]*aria-label="Show caption"[^>]*aria-expanded="false"[^>]*aria-controls="lightbox-caption"[^>]*hidden' -or $galleryJs -notmatch '<figcaption id="lightbox-caption" class="lightbox__caption" aria-live="polite" aria-atomic="true">' -or $galleryJs -notmatch "overlay\.classList\.toggle\('is-caption-collapsed', collapsed\)" -or $galleryJs -notmatch "caption\.classList\.toggle\('is-revealed', revealed\)" -or $galleryJs -notmatch 'if \(hideInfo\) handOffFocusBeforeHiding\(infoButton\);\s*infoButton\.hidden = hideInfo' -or $galleryJs -notmatch "infoButton\.setAttribute\('aria-expanded'" -or $galleryJs -notmatch "infoButton\.addEventListener\('click'" -or $galleryJs -notmatch '(?s)var toggleLandscapeView = function.*?captionOpen = false;.*?renderCaptionState\(\);.*?calculateFitScale\(\)' -or $customCss -notmatch '(?s)\.lightbox\.is-caption-collapsed \.lightbox__caption:not\(\.is-revealed\)\s*\{[^}]*position:\s*absolute[^}]*width:\s*1px[^}]*height:\s*1px[^}]*clip:\s*rect\(0 0 0 0\)' -or $customCss -notmatch '(?s)\.lightbox\.is-caption-collapsed \.lightbox__caption\.is-revealed\s*\{[^}]*position:\s*absolute[^}]*bottom:\s*calc\(5rem \+ env\(safe-area-inset-bottom\)\)[^}]*z-index:\s*3[^}]*max-height:\s*min\(30vh, 12rem\)[^}]*overflow:\s*auto') { throw "Rotated lightboxes must collapse captions accessibly and reveal them upright without resizing the image." }
# The lightbox controls, video toggle, and gallery triggers must suppress the
# ~300ms double-tap-zoom delay so taps fire immediately.
if ($customCss -notmatch '(?s)\.lightbox button,\s*\.lightbox__video,\s*\.journal-lightbox-trigger,\s*\.content\[role="button"\]\s*\{[^}]*touch-action:\s*manipulation') { throw "Lightbox controls and gallery triggers must set touch-action: manipulation to kill the tap delay." }
if ($galleryJs -notmatch "setAttribute\('aria-hidden', 'true'\)" -or $galleryJs -notmatch "setAttribute\('aria-hidden', 'false'\)" -or $customCss -notmatch '(?s)\.lightbox\s*\{[^}]*opacity:\s*0[^}]*visibility:\s*hidden' -or $customCss -notmatch '(?s)\.lightbox__figure\s*\{[^}]*var\(--motion-slow\)') { throw "The lightbox must use accessible shared motion without requiring repeated motion." }
if ($travel -notmatch [regex]::Escape((Get-DistAssetRef 'assets/css/custom.css')) -or $travel -notmatch [regex]::Escape((Get-DistAssetRef 'assets/css/travel-map-page.css')) -or $travel -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/travel-map.js')) -or $travel -notmatch 'world-map\.svg[^>]*loading="lazy" fetchpriority="low"' -or $travel -notmatch 'Scroll to zoom' -or $travel -notmatch 'class="travel-map__status" aria-live="polite"' -or [regex]::Matches($travel, 'data-map-lat="[-\d.]+" data-map-lon="[-\d.]+"').Count -ne 12 -or $travelMapJs -notmatch 'MAX_WORLD_WIDTH = 84000' -or $travelMapJs -notmatch 'DESKTOP_INITIAL_SCALE = 1\.12' -or $travelMapJs -notmatch 'AREA_SCALE = 2\.2' -or $travelMapJs -notmatch 'STOP_SCALE = 4\.2' -or [regex]::Matches($travelMapJs, "\['area',").Count -ne 20 -or [regex]::Matches($travelMapJs, "\['stop',").Count -ne 53 -or $travelMapJs -notmatch 'var projectCoordinate = function' -or $travelMapJs -notmatch 'var resetView = function' -or $travelMapJs -notmatch 'LABEL_DIRECTIONS' -or $travelMapJs -notmatch 'travel-map__detail-leader' -or $travelMapJs -notmatch 'scheduleLabelLayout' -or $travelMapJs -notmatch 'scheduleApply' -or $travelMapJs -notmatch 'labelLayoutTimer' -or $travelMapJs -notmatch 'settleRenderScale' -or $travelMapJs -notmatch 'committedScale' -or $customCss -notmatch 'is-map-interacting' -or $customCss -match '(?s)\.travel-map__canvas\s*\{\s*--map-scale:[^}]*will-change' -or $travelMapJs -notmatch "mapImage\.loading = 'eager'" -or $travelMapJs -match "classList\.add\('is-label-hidden'" -or $travelMapJs -notmatch "setAttribute\('data-map-detail'" -or $travelMapJs -notmatch "addEventListener\('wheel'" -or $travelMapJs -notmatch 'is-fullscreen-visible' -or $travelMapJs -notmatch 'fullscreenCloseTimer' -or $travelMapJs -notmatch 'closeFullscreen\(true\)' -or $travelMapJs -notmatch 'if \(activeTrip\) fitTrip\(activeTrip\)' -or $travelMapJs -match 'event\.ctrlKey|Use Ctrl') { throw "Travel map must use geographic coordinates, a tighter desktop opening view, direct wheel zoom, throttled rendering, sharp settled SVG rendering, adaptive leader-line callouts, progressive detail, and a breakpoint-safe modal fade." }
# The phone map overlay is a modal dialog; its Tab trap must recover focus that
# escaped to the background (e.g. a click on the non-focusable canvas), matching
# the lightbox and mobile-nav traps. Without this the "trapped Tab" contract leaks.
if ($travelMapJs -notmatch 'if \(!map\.contains\(document\.activeElement\)\)') { throw "Travel map overlay Tab trap must pull escaped focus back into the dialog." }
if ($travelMapJs -notmatch "map\.querySelector\('select\[data-map-trip\]'\)" -or [regex]::Matches($travel, 'class="travel-map__marker travel-map__marker--[a-z-]+" data-map-trip="[a-z-]+"').Count -ne 12 -or $travelMapJs -notmatch 'var markerMatchesActiveTrip = function' -or $travelMapJs -notmatch "detailLevel === 'region' && markerMatchesActiveTrip\(marker\)" -or $customCss -notmatch '(?s)\.travel-map__canvas\.is-trip-selected\[data-map-detail="region"\] \.travel-map__marker:not\(\.is-trip-active\)\s*\{[^}]*opacity:\s*0\.08[^}]*pointer-events:\s*none' -or $travelMapJs -notmatch '(?s)var button = event\.target\.closest\(''\[data-map-zoom\]''\);\s*if \(!button\) return;.*?stopFly\(\);' -or $travelMapJs -match "closest\('\.travel-map__controls" -or $travelMapJs -notmatch 'detailCardImage\.onerror = settleImage' -or $travelMapJs -notmatch "selectedDetail\.getAttribute\('data-map-level'\) !== detailLevel" -or $travelMapJs -notmatch '(?s)var canReceiveFocus = function[^}]*offsetParent === null[^}]*visibility[^}]*hidden' -or $travelMapJs -notmatch 'canReceiveFocus\(lastFocused\)' -or $travelMapJs -notmatch 'canReceiveFocus\(focusTarget\)' -or $travelMapJs -match 'offsetParent !== null') { throw "Atlas trip selection must mute and unfocus the same markers, zoom buttons must cancel an in-flight fly-to, a superseded detail card must close, and focus handoffs must detect both display:none and visibility:hidden." }
if ($travelMapJs -notmatch 'var createRouteLayer = function' -or $travelMapJs -notmatch 'var fitTrip = function' -or $travelMapJs -notmatch 'var showPointDetails = function' -or $travelMapJs -notmatch "link\.setAttribute\('aria-expanded', 'false'\)" -or $travelMapJs -notmatch 'showPointDetails\(point, link\);' -or $travelMapJs -notmatch "if \(point\[0\] !== 'stop' && stopsForTrip\(point\[5\]\)\.length\) \{\s*selectTripAndEnter\(point\[5\]\);" -or $travelMapJs -notmatch 'isFullscreen && detailCard && !detailCard\.hidden \? detailCard\.offsetHeight : 0' -or $customCss -notmatch '(?s)\.travel-map__route-path\s*\{[^}]*stroke:\s*#ffb869[^}]*stroke-linecap:\s*round' -or $customCss -notmatch '(?s)\.travel-map\.is-fullscreen \.travel-map__detail-card,[^{]+\{[^}]*bottom:\s*calc\(5rem \+ env\(safe-area-inset-bottom\)\)') { throw "Travel journeys must retain route highlighting, deliberate place selection, area-level dots that enter their trip, a fullscreen fit that reserves space only for an open bottom sheet, and the mobile detail sheet above map controls." }
if ($travelMapJs -notmatch 'var loadSectionImage = function' -or $travelMapJs -notmatch "window\.fetch\(pageHref, \{ credentials: 'same-origin' \}\)" -or $travelMapJs -notmatch 'new window\.DOMParser\(\)' -or $travelMapJs -notmatch "heading\.closest\('\.guangzhou-day'\)" -or $travelMapJs -notmatch 'sibling\.matches\(''h2\[id\^="trip-section-"\]''\)' -or $customCss -notmatch '(?s)\.travel-map__status\s*\{[^}]*top:\s*6\.4rem' -or $customCss -notmatch '(?s)\.travel-map\.is-fullscreen \.travel-map__status\s*\{[^}]*top:\s*calc\(6\.1rem \+ env\(safe-area-inset-top\)\)') { throw "Atlas detail cards must load section-specific journal photography and keep status clear of the trip selector." }
if ($customCss -notmatch '(?s)\.travel-map\.is-fullscreen \.travel-map__detail-card-link,\s*\.travel-map\.is-fullscreen \.travel-map__detail-card-close\s*\{[^}]*min-height:\s*var\(--tap-size\)' -or $customCss -notmatch '(?s)\.travel-map\.is-fullscreen \.travel-map__detail-card-close\s*\{[^}]*width:\s*var\(--tap-size\)[^}]*height:\s*var\(--tap-size\)') { throw "Mobile atlas detail actions must keep the shared three-rem touch target." }
# Selecting a stop glides closer at the route scale clear of the card; a click on empty
# map space dismisses the card and glides back to the pre-selection view, unless
# a manual zoom invalidated it first.
if ($travelMapJs -notmatch 'var animateView = function' -or $travelMapJs -notmatch 'flyTo\(point\[3\], point\[4\], Math\.max\(scale, overview\.scale' -or $travelMapJs -notmatch 'var restore = returnView;' -or $travelMapJs -notmatch 'if \(restore\) animateView\(restore\)' -or $travelMapJs -notmatch "event\.target\.closest\('\.travel-map__detail, \.travel-map__marker'\)") { throw "Atlas stop selection must glide closer at the route scale, and an outside click must dismiss the card and glide back to the saved view." }
# The step and region chips must read as buttons: quiet ghost step chips, and
# region chips with a visible pill and legible white text (main.css forces a
# dark button colour, so the teal/white must win with !important).
if ($customCss -notmatch '(?s)\.travel-map__detail-step\s*\{[^}]*background:\s*rgba\(255, 255, 255, 0\.04\)[^}]*color:\s*#d7ecea !important' -or $customCss -notmatch '(?s)\.travel-map__region-btn\s*\{[^}]*background:\s*rgba\(255, 255, 255, 0\.07\)[^}]*color:\s*#fff !important') { throw "Atlas step buttons must be quiet ghost chips and region chips must read as filled buttons with legible text." }
foreach ($detailLink in [regex]::Matches($travelMapJs, "'(travel_[^'#]+)#(trip-section-\d+)'")) {
    $detailPage = Join-Path $dist ($detailLink.Groups[1].Value + '.html')
    if (-not (Test-Path -LiteralPath $detailPage)) { throw "Progressive map point targets a missing journal: $($detailLink.Value)" }
    $detailHtml = Read-DistPage $detailPage
    if ($detailHtml -notmatch ('id="' + [regex]::Escape($detailLink.Groups[2].Value) + '"')) { throw "Progressive map point targets a missing section: $($detailLink.Value)" }
    $sectionNeedle = 'id="' + $detailLink.Groups[2].Value + '"'
    $sectionStart = $detailHtml.IndexOf($sectionNeedle, [StringComparison]::Ordinal)
    $nextSection = $detailHtml.IndexOf('id="trip-section-', $sectionStart + $sectionNeedle.Length, [StringComparison]::Ordinal)
    $sectionEnd = if ($nextSection -ge 0) { $nextSection } else { $detailHtml.Length }
    $detailSection = $detailHtml.Substring($sectionStart, $sectionEnd - $sectionStart)
    if ($detailSection -notmatch '<img\b[^>]*class="[^"]*\bcontent-image\b|<video\b[^>]*\bdata-poster="') { throw "Progressive map point section has no card photograph: $($detailLink.Value)" }
}
$middleDot = [char]0x00B7
$requiredMapTargets = [ordered]@{}
$requiredMapTargets['Western Australia'] = 'travel_2023_perth#trip-section-2'
$requiredMapTargets['Victoria'] = 'travel_2024_australia#trip-section-1'
$requiredMapTargets['New South Wales'] = 'travel_2024_australia#trip-section-6'
$requiredMapTargets['Melbourne'] = 'travel_2024_australia#trip-section-1'
$requiredMapTargets['Phillip Island'] = 'travel_2024_australia#trip-section-2'
$requiredMapTargets['Great Ocean Road'] = 'travel_2024_australia#trip-section-3'
$requiredMapTargets['Werribee'] = 'travel_2024_australia#trip-section-4'
$requiredMapTargets['Grampians'] = 'travel_2024_australia#trip-section-5'
$requiredMapTargets['Sydney'] = 'travel_2024_australia#trip-section-6'
$requiredMapTargets['Blue Mountains'] = 'travel_2024_australia#trip-section-7'
$requiredMapTargets['Wollongong'] = 'travel_2024_australia#trip-section-9'
$requiredMapTargets["Cologne $middleDot 2022"] = 'travel_2022_europe#trip-section-5'
$requiredMapTargets["Cologne $middleDot 2024"] = 'travel_2024_germany#trip-section-4'
$requiredMapTargets['Tokyo'] = 'travel_2025_japan#trip-section-5'
foreach ($mapTarget in $requiredMapTargets.GetEnumerator()) {
    $signature = "'" + $mapTarget.Key + "', '" + $mapTarget.Value + "'"
    if ($travelMapJs -notmatch [regex]::Escape($signature)) { throw "Travel map is missing direct section link: $signature" }
}
if ($homeHtml -match 'portfolio-hero__(cta|actions)|hero-hint') { throw "Homepage hero has no page buttons and no line of instructions: the lights are the only clue to the hidden pictures." }
if ($homeHtml -notmatch 'href="work#selected-work"') { throw "Homepage selected-work links should land above the portfolio cards." }
if ($customCss -match '\.intro-swipe::after' -or $gameJs -match 'initHeroSnap|window\.scroll(To|By)\(' -or $gameJs -notmatch 'function initIntroSwipe') { throw "Home should animate About in normal flow and leave scrolling to the visitor." }
if ($homeHtml -notmatch '<body class="is-preload page-home">' -or $homeHtml -match 'page-index|hero-signal|hero-capabilities' -or $homeHtml -match 'class="logo site-name"|<header id="header">') { throw "Homepage must retain the clean hero while using the full-screen page scope without a redundant home header." }
if ($homeHtml -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/main.js')) -or $homeHtml -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/canvas-background.js')) -or $homeHtml -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/game.js')) -or $mainJs -match 'ball_limit|compactCanvas' -or $canvasJs -match '!reducedMotion && !compactCanvas' -or $canvasJs -notmatch 'ball_limit = compactCanvas \? 9 : 14' -or $mainJs -notmatch "body\.classList\.contains\('page-home'\)" -or $mainJs -notmatch 'body\.prepend\(navPanelToggle\)' -or $mainJs -notmatch "body\.classList\.toggle\('is-navPanel-visible'" -or $gameJs -notmatch 'window\.innerHeight - bounds\.top' -or $gameJs -notmatch 'textProgress = phone \? ease' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\)\s*\{\s*canvas#nokey\s*\{\s*display:\s*block') { throw "Homepage mobile animation, navigation, or visibility-driven About transition is missing." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.intro-swipe\s*\{[^}]*height:\s*auto;[^}]*margin-bottom:\s*0' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.intro-swipe__stage\s*\{[^}]*position:\s*relative[^}]*top:\s*auto[^}]*min-height:\s*0;[^}]*padding-block:\s*clamp\(1rem, 3\.5svh, 2rem\) \.5rem;[^}]*margin:\s*0 -1rem' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.intro-swipe__row\s*\{[^}]*flex-direction:\s*column[^}]*gap:\s*1rem[^}]*padding:\s*0 1rem;' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.intro-swipe__photo img\s*\{[^}]*width:\s*100%;[^}]*max-height:\s*none;[^}]*height:\s*100%;[^}]*object-fit:\s*cover' -or $customCss -notmatch '(?s)@media all and \(max-width: 600px\).*?\.homepage \.homepage-links\s*\{[^}]*margin-top:\s*1rem' -or $customCss -notmatch '(?s)\.intro-swipe__text \.aboutblock\s*\{[^}]*text-align:\s*left' -or $gameJs -notmatch 'var phone = window\.innerWidth <= 736' -or $gameJs -notmatch 'photoProgress = ease') { throw "Homepage mobile intro must use compact heading spacing and one photo width, and hand off immediately with readable left-aligned copy." }
if ([regex]::Matches($homeHtml, '<svg class="home-preview"').Count -ne 3 -or $customCss -notmatch '(?s)\.homepage \.homepage-link__label\s*\{[^}]*font-size:\s*clamp\(15px, 1\.02rem, 18px\)' -or $customCss -notmatch '(?s)\.homepage \.homepage-link__desc\s*\{[^}]*font-size:\s*clamp\(12\.5px, 0\.84rem, 14\.5px\)' -or $customCss -match 'data-scrub' -or $gameJs -match "setProperty\('--cp'") { throw "Home's links must be a set of illustrated links with capped type (titles 15-18px, descriptions 12.5-14.5px) and no per-card scroll entrance." }
if ($mainJs -notmatch "diffY < -50" -or $mainJs -notmatch "event\.key === 'Escape'" -or $mainJs -notmatch 'aria-expanded' -or $customCss -notmatch '(?s)@media screen and \(max-width: 980px\).*?#navPanel\s*\{[^}]*bottom:\s*0[^}]*max-height:\s*100dvh[^}]*border-radius:\s*1\.4rem 1\.4rem 0 0[^}]*translateY' -or $customCss -notmatch '(?s)#navPanel \.links li\.active a\s*\{[^}]*background:\s*color-mix\(' -or $customCss -notmatch '(?s)body\.is-navPanel-visible::before\s*\{[^}]*opacity:\s*1') { throw "Mobile navigation must use the accessible, active-state bottom sheet and soft backdrop." }
if ($homeHtml -notmatch 'data-scramble-list' -or $homeHtml -notmatch 'data-scramble-source>I build agentic AI products\r?\nfor real-world security operations\.<' -or $homeHtml -notmatch 'aria-label="I build agentic AI products for real-world security operations\. Product direction, DSTA\."' -or $homeHtml -notmatch 'data-scramble-row data-scramble-lead="2"' -or $homeHtml -notmatch 'Product direction <span aria-hidden="true">&middot;</span> DSTA' -or $homeHtml -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/scramble-reveal.js')) -or $homeHtml -match 'Analysts drown|portfolio-hero__line--|class="txt-rotate"') { throw "Homepage must use the one-sentence scramble hero with the DSTA support line and two unscrambled lead words." }
if ($customCss -notmatch '(?s)#intro \.portfolio-hero__scramble-row\s*\{[^}]*font:\s*450 [^;]*Display[^}]*white-space:\s*pre-line' -or $customCss -notmatch '(?s)\[data-scramble-list\]\.is-enhanced \[data-scramble-source\]\s*\{[^}]*color:\s*transparent' -or $customCss -notmatch '(?s)body\.page-home #intro\s*\{[^}]*z-index:\s*2') { throw "Hero scramble must keep the claim in Archivo with its break after 'products', a visible-before-enhancement source, and sit above the theme load overlay." }
if ($scrambleRevealJs -notmatch 'prefers-reduced-motion: reduce' -or $scrambleRevealJs -notmatch 'TICK_MS = 45' -or $scrambleRevealJs -notmatch 'TARGET_DURATION_MS = 1200' -or $scrambleRevealJs -notmatch 'VIEW_THRESHOLD = 0\.7' -or $scrambleRevealJs -notmatch 'VISIBLE_HOLD_MS = 180' -or $scrambleRevealJs -notmatch 'PAGE_REVEAL_DELAY_MS = 150' -or $scrambleRevealJs -notmatch 'IntersectionObserver' -or $scrambleRevealJs -notmatch 'if \(hasPlayed\) return;' -or $scrambleRevealJs -notmatch 'clearTimeout\(startTimeout\)' -or $scrambleRevealJs -notmatch 'list\.classList\.add\("is-complete"\)' -or $scrambleRevealJs -notmatch 'function leadOffset' -or $scrambleRevealJs -notmatch 'data-scramble-lead' -or $scrambleRevealJs -notmatch 'visual\.textContent = renderFrame\(characters, lead\)' -or $scrambleRevealJs -match 'visual\.textContent = text;' -or $scrambleRevealJs -notmatch 'list\.closest\("\.case-study"\)' -or $scrambleRevealJs -notmatch 'list\.querySelector\("\[data-scramble-row\]"\)' -or $scrambleRevealJs -notmatch 'DOMContentLoaded", observeAfterPageReveal' -or $scrambleRevealJs -match 'window\.addEventListener\("load", observeAfterPageReveal') { throw "Scramble must begin on its width-matched noise frame, hold briefly after sustained visibility, then run once with reduced-motion support and image-independent viewport triggers." }
if ($homeHtml -match 'id="para1"|formatAMPM\(') { throw "Homepage About Me section must not display a generated date." }
if ($customCss -notmatch '(?s)@media screen and \(min-width: 981px\).*?#nav\s*\{[^}]*height:\s*3\.5rem[^}]*background:\s*rgba\(3, 7, 8, 0\.78\)' -or $customCss -notmatch '(?s)#nav \.nav-active-mark\s*\{[^}]*height:\s*2px[^}]*background:\s*#28d7c5[^}]*box-shadow:\s*0 -2px 8px' -or $customCss -notmatch '(?s)#header:has\(> \.site-name\) \+ #nav\s*\{[^}]*position:\s*sticky') { throw "Desktop section navigation must use the slim glass bar with the name, the upward-glowing teal line on the gliding .nav-active-mark, and stay at the top of the tab pages (15 Nov 2026)." }
if ($customCss -notmatch '(?s)\.site-pager\s*\{[^}]*padding:\s*1\.25rem 2rem[^}]*background:\s*#fff' -or $customCss -notmatch '(?s)\.site-pager__link\s*\{[^}]*min-height:\s*3\.75rem[^}]*background:\s*transparent[^}]*box-shadow:\s*none' -or $customCss -match 'site-pager__link::after' -or $customCss -notmatch '(?s)\.site-pager__link > strong\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 1\.02rem\)') { throw "Bottom page links must retain the unboxed white pager, with the destination a step above its label and no accent bar (owner, 21 Nov 2026)." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.lightbox\s*\{[^}]*padding:\s*calc\(4\.25rem \+ env\(safe-area-inset-top\)\) 0\.5rem\s*calc\(4\.75rem \+ env\(safe-area-inset-bottom\)\)' -or $customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.lightbox__figure\s*\{[^}]*width:\s*100%[^}]*height:\s*100%' -or $customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.lightbox__tools\s*\{[^}]*top:\s*calc\(0\.75rem \+ env\(safe-area-inset-top\)\)' -or $customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.lightbox__previous,\s*\.lightbox__next\s*\{[^}]*bottom:\s*calc\(0\.75rem \+ env\(safe-area-inset-bottom\)\)' -or $customCss -notmatch '(?s)\.journal-gallery-shell\s*\{[^}]*position:\s*relative[^}]*display:\s*flex[^}]*flex-direction:\s*column' -or $customCss -notmatch '(?s)\.guangzhou-journal \.content-details,\s*\.guangzhou-journal \.content:hover \.content-details\s*\{[^}]*height:\s*50px' -or $customCss -notmatch '(?s)\.page-travel-journal #main > \.guangzhou-day\s*\{[^}]*margin-top:\s*2\.25rem[^}]*padding-bottom:\s*0' -or $galleryJs -notmatch "shell\.className = 'journal-gallery-shell'" -or $galleryJs -notmatch 'shell\.appendChild\(gallery\)' -or $customCss -notmatch '(?s)\bcanvas\s*\{[^}]*max-width:\s*100%\s*!important') { throw "Small-screen lightboxes, fixed-height captions, stable section spacing, gallery controls, and embedded media must remain viewport-safe." }
if ($customCss -notmatch '(?s)\.lightbox button\s*\{[^}]*border:\s*1px solid rgba\(255, 255, 255, 0\.12\)[^}]*background:\s*rgba\(20, 24, 32, 0\.3\)[^}]*opacity:\s*0\.72') { throw "Lightbox controls must retain their subtle low-contrast treatment." }
if ($customCss -notmatch '\.journal-lightbox-trigger\[role="button"\]:focus-visible' -or $customCss -notmatch '--tap-size:\s*max\(44px, 3rem\)' -or $travelMapPageCss -notmatch '(?s)@media screen and \(max-width: 980px\).*?\.travel-map__close,\s*\.travel-map__zoom-btn,[^}]*height:\s*var\(--tap-size\).*?\.travel-map__close,\s*\.travel-map__zoom-btn\s*\{[^}]*width:\s*var\(--tap-size\)') { throw "Touch-first controls and keyboard gallery triggers must retain their accessible target and focus treatments." }
if ($customCss -notmatch '(?s)body\.page-home #intro\s*\{[^}]*min-height:\s*100vh[^}]*min-height:\s*100lvh' -or $homeHtml -notmatch '<div id="intro">\s*<h1>Nicholas <em>Wan</em>' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\)\s*\{\s*body\.page-home #intro\s*\{[^}]*padding-bottom:\s*calc\(100lvh - 100svh \+ 4rem\)' -or $customCss -match 'scroll-snap-type:\s*y mandatory') { throw "Homepage opening must occupy a complete black viewport, centre the phone hero in the visible svh window, use native scrolling at every width and avoid mandatory snap." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 520px\).*?\.travel-map\s*\{[^}]*display:\s*none' -or $customCss -notmatch '(?s)\.travel-map\.is-fullscreen\s*\{[^}]*position:\s*fixed[^}]*inset:\s*0' -or $customCss -notmatch '(?s)\.travel-map__region-btn\s*\{[^}]*min-height:\s*var\(--tap-size\)' -or $travelMapJs -notmatch 'fitHeightScale' -or $travelMapJs -notmatch [regex]::Escape("matchMedia('(max-width: 520px)')")) { throw "Phones must open the full-screen map overlay at its fit-to-height floor with touch-sized region chips, never the miniature world strip." }
if ($personalTimelineJs -notmatch 'rootMargin: .560px 0px.' -or $personalTimelineJs -notmatch 'awaiting-art' -or $mainJs -notmatch 'var alt = !header \|\| header\.getBoundingClientRect\(\)' -or $prewed -notmatch '<header class="bar\b[^"]*" id="bar"><a class="name" href="/">') { throw "Timeline sketch loading and headerless mobile pages must remain immediately understandable and navigable." }
if ($experience -match 'data-scramble|scramble-reveal\.js') { throw "Keep the Work results readable on load and the text animation on Home." }
if ($experience -match 'og:image' -or $experience -match 'twitter:card') { throw "The experience page opts out of a share-preview image." }
# 40 -> 46 (9 Nov 2026): a More features row of three cards on each app.
# 46 -> 47 (17 Nov 2026): each demo's caption row names its app (icon, name, kind), owner-approved; static so nothing moves after load.
# 47 -> 49 (26 Dec 2026): a fifth project, Mono Squash: its tab with an inline icon, its card and a fourth phone shortcut, 1.4 KB in all.
# The markup's budget; its inline stylesheets keep their own per-file budgets (14 Dec 2026).
$projectsMarkupBytes = [Text.Encoding]::UTF8.GetByteCount((Read-PageMarkup 'projects.html'))
if ($projectsMarkupBytes -gt 49KB) { throw "projects.html exceeds its 49 KB markup budget ($([math]::Round($projectsMarkupBytes / 1KB, 1)) KB, inline CSS excluded)." }
Warn-BudgetHeadroom 'projects.html markup' $projectsMarkupBytes 49KB
$projectsCss = Get-Content -LiteralPath (Join-Path $dist 'assets/css/projects.css') -Raw -Encoding UTF8
$projectsCss += Get-Content -LiteralPath (Join-Path $dist 'assets/css/projects-packing.css') -Raw -Encoding UTF8
$flatProjectsCss = [regex]::Replace($projectsCss, '(?s)@keyframes\s+[\w-]+\s*\{(?:[^{}]|\{[^{}]*\})*\}', '')
# @supports wraps the phones' fitted demo scale (10 Nov 2026); like @media it is a conditional group, not selector nesting.
$flatProjectsCss = [regex]::Replace($flatProjectsCss, '@(?:media|supports)[^{}]*\{', '')
if ($flatProjectsCss -match '\{[^{}]*\{') { throw 'Projects CSS must stay unnested for iOS 16.' }
if ($projectsCss -notmatch '\.sq-tm\s*\{[^}]*font-size:\s*max\(var\(--text-floor\)' -or $projectsCss -notmatch '\.n-date\s*\{[^}]*font-size:\s*max\(var\(--text-floor\)') { throw 'Phone chat dates and timestamps must respect the text floor.' }
# Projects: four equal interactive sample demos, route-only assets and no household source links.
$projectsHtml = Read-PageMarkup 'projects.html'
if ($projectsHtml -notmatch 'class="page-opening-eyebrow projects-intro">[^<]*sample data') { throw 'Identify the sample data in the Projects opening.' }
# The cards share one inline sprite. Its icons must resolve even when the source card is hidden.
if ([regex]::Matches($projectsHtml, 'class="demo-status"').Count -ne 4 -or [regex]::Matches($projectsHtml, 'href="#pj-status"').Count -ne 4 -or [regex]::Matches($projectsHtml, 'id="pj-status"').Count -ne 1) { throw 'The four demo status bars must reuse one set of phone indicators.' }
$projectPicker = [regex]::Match($projectsHtml, '(?s)<nav class="projects-picker" aria-label="Projects">.*?</nav>').Value
if ($projectPicker -match '<img\b') { throw 'Load phone shortcut artwork only on small screens.' }
$projectTargets = @([regex]::Matches($projectPicker, 'href="#([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
$projectTabs = @([regex]::Matches($projectsHtml, 'class="app-rail__tab"[^>]*aria-controls="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
if ($projectTabs.Count -ne 5 -or $projectTabs[0] -ne 'squashbot' -or $projectTabs[4] -ne 'mono-squash' -or ($projectTargets -join ' ') -ne ($projectTabs[1..4] -join ' ')) { throw 'Phone shortcuts should skip the first visible demo and match the other four tabs, with Mono Squash last.' }
# Squash has an address of its own (25 Dec 2026, evening: tools/squash-pages). Since 26 Dec 2026 it is the fifth project (owner: "mono squash should be a new side project and not hidden under squash bot"):
# the last card, with a clip for a stage and one link to that address. It has no phone demo, and the strip it had under the demos is gone.
$projectGame = [regex]::Match($projectsHtml, '(?s)<article class="app-card app-card--game" id="mono-squash".*?</article>').Value
if ($projectGame -notmatch '<a class="pj-game__go" href="https://mono-squash\.pages\.dev/">' -or $projectGame -match 'data-demo=|class="app-phone"|<video[^>]*\s(?:src|poster|autoplay)\b' -or $projectsHtml -match '<aside class="pj-game"' -or $projectsHtml.IndexOf('id="mono-squash"') -lt $projectsHtml.IndexOf('id="travel-packing"')) { throw 'Mono Squash should be the last project card: a clip that loads late, one link to the match and no phone demo.' }
if ((Get-Content -LiteralPath (Join-Path $dist 'assets\js\nav-shortcuts.js') -Raw -Encoding UTF8) -notmatch "\['Mono Squash', 'Play a match', 'https://mono-squash\.pages\.dev/', 'images/projects/icon-squash\.svg'\]") { throw 'The Projects menu should end with Squash, a link to its own address.' }
if ($projectsHtml -notmatch '<meta property="og:image" content="https://nicholaswan.me/images/projects/share.jpg" />' -or $projectsHtml -notmatch 'twitter:card" content="summary_large_image' -or $projectsHtml -notmatch '<body class="is-preload page-experience page-projects">' -or [regex]::Matches($projectsHtml, '<article class="app-card(?: app-card--game)?"').Count -ne 5 -or [regex]::Matches($projectsHtml, '<article class="app-card"').Count -ne 4 -or [regex]::Matches($projectsHtml, 'data-demo="(?:squash|nag|finance|packing)"').Count -ne 4 -or $projectsHtml -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/projects.js')) -or $projectsHtml -match 'assets/js/(?:internship-peek|scramble-reveal).js') { throw "Projects must carry four interactive demos and the game's card, its own script and its own share-preview image (images/projects/share.jpg)." }
# Owner, 9 Nov 2026: no Sample label on Finance (its figures are invented and scaled down instead).
if ($projectsHtml -match 'WeeYingxian/avery|lab/projects|This site|class="f-sample"') { throw "Projects must keep household repositories unlinked and Finance without a Sample label." }

if ([regex]::Matches($experience, 'January 2021 &ndash; Present').Count -ne 1 -or $experience -notmatch '<p class="case-study__company-context">Also at DSTA</p>') { throw "The agentic card carries the January 2021 - Present period once; Cloud Analytics' context line reads only 'Also at DSTA' (owner, 26 Nov 2026)." }
if ([regex]::Matches($experience, 'class="case-study__company"').Count -ne 4) { throw "Only the agentic AI card and the three internships carry a full company header; Cloud Analytics defers to the hero card." }
if ($homeHtml -notmatch 'id="about-me"') { throw "Homepage About section anchor is missing." }
if ($homeHtml -notmatch '<canvas id="nokey"') { throw "Homepage background animation canvas is missing." }
# Cyber Detection Analytics has three selectable charts in one slot on Work.
if ([regex]::Matches($experience, 'data-peek="(site|series|graph)"').Count -ne 3 -or [regex]::Matches($experience, 'data-peek-card="(site|series|graph)"').Count -ne 3 -or $experience -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/anomaly-peek.js'))) { throw "The Work page must carry the three anomaly-peek chips, their three chart cards and anomaly-peek.js." }
# The Work walkthrough (docs/contracts/work.md "Work walkthrough"; 14 Dec 2026, in place of the "Hunt from a report" glance chart):
# one fictional threat hunt in three steps (Plan, Hunt, Flag; 15 Dec 2026, was four), always open in the card's flow. Its markup is static, written between the work-hunt
# markers by tools/scenes/work-hunt/apply.cjs; assets/js/work-hunt.js animates it and assets/css/work-hunt.css styles it.
$agenticCard = [regex]::Match($experience, '(?s)<article class="case-study case-study--work" id="agentic-ai"[^>]*>(.*?)</article>').Groups[1].Value
$workHunt = [regex]::Match($agenticCard, '(?s)<!-- work-hunt:start --><section class="hunt" aria-label="Fictional threat hunt: [^"]+">(.*)</section><!-- work-hunt:end -->').Groups[1].Value
if (-not $workHunt -or $agenticCard -match 'internship-demo-peek|ag-row|agentic-demo-card|data-dock' -or [regex]::Matches($workHunt, '<div class="hn-scene ').Count -ne 3 -or [regex]::Matches($workHunt, '<li data-i="\d+"><i class="hn-box">').Count -ne 12 -or [regex]::Matches($workHunt, '<div class="hn-chev" data-t="\d">').Count -ne 5 -or [regex]::Matches($workHunt, '<li><button type="button" aria-label="Play step \d: ').Count -ne 3 -or $workHunt -notmatch '<button type="button" class="hn-ctrl">' -or $experience -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/work-hunt.js'))) { throw "The #agentic-ai card must carry the threat hunt walkthrough between the work-hunt markers: three panel scenes, 12 techniques, five tactics, three step buttons and one playback control, with work-hunt.js on the page and no chip, dock or card left from the retired chart." }
if ($experience -match 'hs-story|data-hs-script|hunt-story\.js|agentic-peek\.js' -or (Test-Path -LiteralPath (Join-Path $dist 'assets\js\hunt-story.js')) -or (Test-Path -LiteralPath (Join-Path $dist 'assets\js\agentic-peek.js'))) { throw "A retired Agentic AI script (hunt-story.js or agentic-peek.js) is still on the Work page or in dist." }
foreach ($huntLine in @('Fictional example', 'not real data', 'Follow one file through a threat hunt', 'Threat intelligence report', '12 ATT&amp;CK techniques, 12 sub-hunts', '<code>T1053.005</code><b>Scheduled Task</b>', '<b>Learn</b>', '<b>Observe</b>', '<b>Check</b>', 'Task-creation logs roll over, so the AI queries task runs instead', 'Not flagged', 'Initial Access', 'Execution', 'Persistence', 'Discovery', 'Collection', 'Analyst review', 'AI verdict', 'Why the AI flagged it', 'Evidence trail', 'class="hn-seek" type="range"', 'No action', 'One report, 12 sub-hunts', 'Find the tasks that run it', 'Find the copy that doesn', 'The AI flags renamed PowerShell')) {
    if (-not $workHunt.Contains($huntLine)) { throw "The Work walkthrough is missing its line: $huntLine" }
}
# The AI assigns the verdict and the analyst decides what happens next (owner, 14 Dec 2026): no control overturns or confirms it.
$workHuntJs = Get-Content -LiteralPath (Join-Path $dist 'assets\js\work-hunt.js') -Raw -Encoding UTF8
$workHuntCss = Get-Content -LiteralPath (Join-Path $dist 'assets\css\work-hunt.css') -Raw -Encoding UTF8
if (($workHunt + $workHuntJs) -match '(?i)\bconfirm|\bdismiss|\boverride') { throw "The Work walkthrough must not offer to confirm, dismiss or override the AI's verdict." }
if ($workHuntJs -notmatch 'prefers-reduced-motion' -or $workHuntJs -notmatch 'IntersectionObserver' -or $workHuntJs -notmatch 'visibilitychange' -or $workHuntCss -notmatch 'container:hunt/inline-size' -or $workHuntCss -notmatch '@media\(prefers-reduced-motion:reduce\)') { throw "The Work walkthrough must pause off screen and in a hidden tab, respect reduced motion, and lay out by its own width." }
# Generic and unquestionable (accuracy and disclosure reviews, Oct 2026): no SIEM vendor syntax, no real
# malware, no retired wording (a root-level path alone is not suspicious), and no timing claim inside
# the walkthrough (the Outcome row stays the only one).
# Keep the product anonymous (owner, 31 Oct 2026: "dont put the exact product name").
if ($experience -match '(?i)prime[- ]?th|\beden\b') { throw "The Work page names the product." }
if ($experience -match 'index=wineventlog|SysUpdate|Splunk|only known Run keys|known activity|root-level' -or ($workHunt + $workHuntJs) -match '(?i)days to hours|hours instead of days|\bdays\b|\bhours\b|SPL crafter|Post-query|Evidence found|\d+ hits|\btokens?\b|Splunk') { throw "The Work page carries a forbidden agentic string (SIEM syntax, real malware, retired wording or a timing claim in the walkthrough)." }
# The plot stays in the flow on every device. Phishing leads, with one selected control.
if ($experiencePageCss -notmatch '(?s)#cloud-analytics \.anomaly-peek__chip,[^{]+\.anomaly-play\s*\{[^}]*min-height:\s*44px' -or $experiencePageCss -notmatch '\.anomaly-card__plot\s*\{[^}]*height:\s*130px' -or $experience -notmatch 'aria-pressed="true" aria-controls="anomaly-card-site"' -or $experience -notmatch 'class="anomaly-play"') { throw "The detection examples need 44px controls, a reserved 130px plot, an initial selection and a pause button." }
if ($canvasJs -notmatch 'function stepSignal' -or $canvasJs -notmatch "clip\('evenodd'\)") { throw "The homepage canvas must keep its calm signals, clipped out of the hero text." }
if ($homeHtml -notmatch '<link rel="apple-touch-icon" sizes="180x180" href="images/apple-touch-icon\.png" />' -or $homeHtml -notmatch '<link rel="manifest" href="site\.webmanifest" />') { throw "Home-screen icon or manifest link is missing." }
foreach ($iconAsset in @('site.webmanifest', 'favicon.ico', 'images\apple-touch-icon.png', 'images\icon-192.png', 'images\icon-512.png')) {
    if (-not (Test-Path -LiteralPath (Join-Path $dist $iconAsset))) { throw "Missing published home-screen icon asset: $iconAsset" }
}
if ($homeHtml -match 'href=["'']resume["'']') { throw "Homepage still exposes the Resume page." }
if ($homeHtml -notmatch 'href=["'']personal["'']') { throw "Homepage Personal card is missing." }
if ($experience -notmatch 'id="agentic-ai"') { throw "Lead agentic AI case study is missing." }
if ($experience -notmatch 'class="case-study__writeup"' -or $experience -match 'case-study__writeup-label|case-study__writeup-note|Specifics are limited' -or $experience -notmatch 'I lead the team building AI that turns threat reports into hunt plans\. I set product direction' -or $experience -notmatch 'leave the final call to analysts' -or $experience -notmatch 'led context engineering and red&#8209;team testing for our on&#8209;premises LLM\.' -or $experience -notmatch 'Present<span class="role-divider"> &middot; </span><span class="role-start">Agentic&nbsp;AI&nbsp;lead&nbsp;since&nbsp;2025</span>' -or $experience -match 'case-study__expand|case-study__pipeline') { throw "Agentic AI case-study writeup (analyst review and evaluation; no eyebrow label, defence note, or retired expand markup) is missing or stale." }
if ($experience -match 'raw operational context') { throw "Retired operational note on the Work page." }
if ([regex]::Matches($experience, 'from days to hours').Count -ne 1 -or $experience -match 'work-clock|Cybersecurity AI Senior Engineer') { throw "Keep the planning improvement in one sentence alongside the current job title." }
if ($experience -match 'case-study__eyebrow' -or $experience -notmatch '<h2>Cyber Detection Analytics</h2>' -or $experience -notmatch 'phishing domains impersonating MINDEF websites\.' -or $experience -notmatch 'AWS and Microsoft 365' -or $experience -notmatch '<li>Behavioural baselining</li>') { throw "Keep both detection use cases and the method tags." }
if ($experience -notmatch 'Analysts use my detection tools every day') { throw "Keep the operational outcome in the second case study." }
if ($experiencePageCss -notmatch '(?s)#agentic-ai \.case-study__company\s*\{[^}]*grid-column:\s*1 / -1') { throw "Give the employer its own row (its own column on desktop) apart from the story." }
if ($mainJs -notmatch "is-scrolled-away" -or $mainJs -notmatch 'p !== wrapper && p !== body' -or $customCss -notmatch '(?s):is\(#wrapper, body\) > #navPanelToggle\.is-scrolled-away\s*\{[^}]*opacity:\s*0[^}]*pointer-events:\s*none' -or $customCss -notmatch '(?s)@media screen and \(max-width: 980px\) and \(prefers-reduced-motion: reduce\)\s*\{\s*:is\(#wrapper, body\) > #navPanelToggle\s*\{[^}]*transition:\s*none') { throw "The floating menu pill must scroll away on downward scroll (wrapper or, on home, body level only; reduced-motion instant), so it cannot sit over card text at reading position." }
foreach ($distPage in Get-ChildItem -LiteralPath $dist -Filter '*.html') {
    if ((Get-Content -LiteralPath $distPage.FullName -Raw -Encoding UTF8) -match 'target="_blank"(?![^>]*rel=)') { throw "$($distPage.Name) opens a tab without rel=noopener noreferrer." }
}
if ($experience -notmatch '<body class="is-preload page-experience">') { throw "Work layout scope is missing." }
if ($experience -notmatch '<h1 id="portfolio-title">Selected work</h1>' -or [regex]::Matches($experience, 'Agentic AI Product Lead, Cyber Defence').Count -ne 1 -or $experiencePageCss -notmatch '\.internship-entry__body' -or $sharedCustomCss -notmatch 'page-opening-eyebrow' -or $sharedCustomCss -notmatch 'font:700 1\.8rem/1\.3 var\(--font-body\)') { throw "Tab pages must retain shared openings and readable internship entries; the job title belongs in its DSTA card." }
if ([regex]::Matches($experience, 'class="case-study case-study--work"').Count -ne 2) { throw "The two DSTA cards must use the same work-card format." }
if ($experience -match 'case-study--compact' -or $experience -match 'case-study--lead' -or $experience -match 'case-study--wide') { throw "Retired work-card variants are still present." }
if ([regex]::Matches($experience, 'class="case-study case-study--internship"').Count -ne 3 -or [regex]::Matches($experience, 'class="internship-entry__body"').Count -ne 3) { throw "Internships must retain three entries with grouped descriptions and tags." }
if ($experience -notmatch 'April &ndash; November 2020 &middot; 8&nbsp;months' -or $experience -notmatch 'August 2019 &ndash; April 2020 &middot; 9&nbsp;months' -or $experience -notmatch 'San Francisco,(&nbsp;| )USA') { throw "Internship dates or locations are missing." }
if ([regex]::Matches($experience, '>Singapore</span>').Count -ne 2) { throw "Shopee and NUHS internships should be located in Singapore." }
if ($experience -notmatch 'id="clinical-data-science"' -or $experience -notmatch 'National University Health System logo' -or $experience -notmatch '>NUHS</span>' -or $experience -notmatch 'December 2018 &ndash; July 2019 &middot; 8&nbsp;months') { throw "The aligned NUHS data science internship card is missing." }
if ($experience -match 'Guco Consulting' -or $experience -match 'Professional timeline' -or $experience -match 'career-timeline') { throw "Retired Guco or professional timeline content is still present." }
if ($experience -match 'case-study__visual' -or $experience -match 'case-study__facts' -or $experience -match 'case-study__decisions' -or $experience -match 'R&amp;D') { throw "Verbose or retired case-study content is still present." }
if ([regex]::Matches($experience, 'class="case-study__result"').Count -ne 2) { throw "Main work cards should use one result each." }
foreach ($workCardId in @('agentic-ai', 'cloud-analytics')) {
    $workCard = [regex]::Match($experience, '(?s)<article class="case-study case-study--work" id="' + $workCardId + '"[^>]*>(.*?)</article>').Groups[1].Value
    if ([regex]::Matches($workCard, '<p class="case-study__result">').Count -ne 1) { throw "$workCardId must carry a single readable result." }
}
if ($experiencePageCss -notmatch '(?s)@media screen and \(max-width: 980px\).*?\.case-study--work > \.case-study__result\s*\{[^}]*grid-row:\s*3' -or $experiencePageCss -notmatch '(?s)#cloud-analytics \.anomaly-peek\s*\{[^}]*grid-row:\s*4' -or $experiencePageCss -notmatch '(?s)#agentic-ai \.case-study__writeup\s*\{[^}]*grid-row:\s*4' -or $workHuntCss -notmatch '@media\(max-width:980px\)\{#agentic-ai \.hunt\{grid-row:6') { throw "On mobile, present the result before the supporting detail, the detection demo before its account, and the agency's walkthrough after its account and capabilities." }
if ($experience -notmatch 'images/company/dsta-mark-white\.svg' -or $experience -notmatch 'images/company/the-league\.png' -or $experience -notmatch 'images/company/shopee\.svg' -or $experience -notmatch 'images/company/nuhs\.png') { throw "Portfolio company logos are missing." }
if ($experience -match 'case-study__icon') { throw "Standalone work-card icons should not consume a separate row." }
if ($customCss -notmatch '(?s)\.company-logo\s*\{[^}]*background:\s*transparent' -or $customCss -match '\.company-logo--(?:shopee|nuhs)\s*\{[^}]*background:') { throw "Shopee and NUHS logos must not sit on white tiles." }
foreach ($companyLogo in @('images\company\dsta-mark-white.svg', 'images\company\the-league.png', 'images\company\shopee.svg', 'images\company\nuhs.png')) {
    if (-not (Test-Path -LiteralPath (Join-Path $dist $companyLogo))) { throw "Generated site is missing company logo: $companyLogo" }
}
if ($personal -notmatch '(?s)personal-event-card__image--slides-3.*?ndu2\.(?:jpg|webp).*?ndu1\.jpg.*?ndu3\.jpg.*?<span class="personal-event-card__meta">2016 &ndash; 2017&nbsp;&middot;&nbsp;Service</span>.*?<strong>Naval Diving Unit</strong>.*?<span>I completed National Service with the Naval Diving Unit\.</span>') { throw "Naval Diving Unit must be a self-contained three-photo timeline gallery in its approved frame order." }
if ($personal -match 'section-intro--personal|Projects, communities, and memories from 2016|Scroll through the years|personal-timeline__guide' -or $personal -notmatch '<body class="is-preload page-personal">' -or $personal -notmatch '<h1 id="personal-timeline-title">Life outside work</h1>' -or $personal -notmatch 'Our cats, our home and my years of community service\.') { throw "Personal page must begin with concise, first-person timeline copy and no redundant scrolling instruction." }
if ($personal -notmatch 'data-personal-timeline' -or $personal -notmatch 'class="paper-light"' -or $personal -notmatch [regex]::Escape((Get-DistAssetRef 'assets/js/personal-timeline.js')) -or $personalTimelineJs -notmatch 'warmGallery' -or -not (Test-Path -LiteralPath (Join-Path $dist 'assets\js\personal-timeline.js'))) { throw "Personal page scroll timeline, nearby slideshow warmup, or its interaction script is missing." }
if ($personalTimelineJs -notmatch 'is-focus' -or $personalTimelineJs -notmatch 'readingFocusFactor = singleRail\.matches' -or $personalTimelineJs -notmatch 'scrollDirection < 0 \? 0\.44 : 0\.5' -or $personalTimelineJs -notmatch 'scrollDirection < 0 \? 0\.54 : 0\.62' -or $personalTimelineJs -notmatch 'focusMargin = scrollDirection < 0 \? 16 : 48') { throw "Personal must retain directional focus and stable handoff between cards." }
if ([regex]::Matches($personal, 'assets/icons/phosphor\.svg#').Count -ne 8 -or $personal -notmatch '(?s)data-timeline-years.*?personal-year-2025.*?personal-year-2024.*?personal-year-2019' -or $customCss -notmatch '(?s)\.personal-event-card__image\s*\{[^}]*aspect-ratio:\s*3 / 2' -or $customCss -match '\.is-(?:focus|dimmed) [^{,]*\{[^}]*(?:--image-col|min-height|max-height|aspect-ratio|padding|margin)' -or $customCss -match 'is-condensed|is-resnapping|is-measuring|is-focus-flipping|is-focus-revealing|--detail-height|grid-template-columns 0\.32s|min-height 0\.32s') { throw "Personal timeline cards must keep one size whatever the scroll position: focus and dimming may change only opacity, transform, border and shadow." }
if ($personalTimelineJs -match 'scrollBy|scrollTo\(|is-condensed|is-resnapping|is-measuring|is-focus-flipping|measureCards|--detail-height|scrollVelocity|offsetHeight|is-dimmed' -or $personalPageCss -match '--card-enter-|--card-scale|is-dimmed') { throw "Personal uses the marker and paper colour for focus. Keep photos full strength and never move or resize the cards on scroll." }
if ([regex]::Matches($personal, '<span class="memory-art" aria-hidden="true"><img src="images/personal/sketches/[^"]+\.svg" width="290" height="140"').Count -ne 8 -or [regex]::Matches($personal, '<img src="images/personal/sketches/[^"]+\.svg"[^>]*loading="lazy"').Count -ne 7) { throw "Reserve eight local sketch slots and load only the opening sketch eagerly." }
if ($personalTimelineJs -notmatch 'DRAW_MS = 1800' -or $personalTimelineJs -notmatch "rootMargin: '0px 0px -25% 0px', threshold: \[0, 0\.95\]" -or $personalTimelineJs -notmatch 'reducedMotion\.matches \? \[\] : Array\.from' -or $personalTimelineJs -notmatch 'showSketchImage' -or $personalPageCss -notmatch '\.preparing-photos \.memory-art > img \{ opacity: 0; \}') { throw "Each Personal sketch draws itself once in 1.8 seconds, once it is whole above the bottom quarter of the screen (owner, 16 Dec 2026), with the plain image for reduced motion and failed requests." }
if ($personalTimelineJs -notmatch 'paintPaper' -or $personalPageCss -notmatch '(?s)@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.paper-light\s*\{\s*display: none;' -or $personalPageCss -notmatch 'linear-gradient\(var\(--surface\)') { throw "The five Personal backgrounds must use a stationary gradient for reduced motion." }
if ($personalTimelineJs -match 'data-story|scheduleAutoplay|activeSlides|personal-story' -or $personal -match 'data-story|personal-story-dialog|orientation-memory|data-slide-duration' -or $customCss -match 'personal-story|orientation-memory') { throw "Retired personal-memory modal code was reintroduced." }
if ($personal -notmatch '(?s)personal-event-card__image--slides-2.*?nova-800\.webp.*?gamora-800\.webp.*?<span class="personal-event-card__meta">23 &ndash; 31 July 2018&nbsp;&middot;&nbsp;Community</span>.*?<strong>Orientation Group Leader</strong>') { throw "Orientation must be a self-contained two-photo timeline gallery." }
if ($personal -notmatch '(?s)<a class="personal-event-card personal-event-card--cats[^"]*" href="https://www\.instagram\.com/twoshotsofcuteness/" target="_blank" rel="noopener noreferrer">.*?class="icon fa fa-instagram".*?>View Instagram <span aria-hidden="true">&#8599;</span>' -or $personal -match 'data-cats-preview-toggle|cats-instagram-preview|cats-instagram-phone-screen|class="instagram-media"|instagram\.com/embed\.js|data-story-open="cats"|data-story="cats"|href="cats"') { throw "The cats timeline event must be a direct, icon-labelled external Instagram link without hover previews or embeds." }
if ($personal -notmatch 'images/personal/cats-banner\.webp' -or (Test-Path -LiteralPath (Join-Path $dist 'images\personal\cats-instagram-profile.webp'))) { throw "The cats event must keep its optimized banner and publish no Instagram screenshot." }
foreach ($catsAsset in @('cats-banner.webp', 'cats-2.webp', 'cats-3.webp', 'cats-4.webp', 'cats-5.webp')) {
    $catsPath = Join-Path $dist "images\personal\$catsAsset"
    if (-not (Test-Path -LiteralPath $catsPath)) { throw "Cats rotation asset $catsAsset is missing from the build." }
    if ((Get-Item -LiteralPath $catsPath).Length -gt 150KB) { throw "Cats rotation asset $catsAsset must stay optimized under 150KB." }
}
if ($guangzhou -notmatch 'images/travel/2026_guangzhou/canton-tower-sunset-banner\.webp' -or -not (Test-Path -LiteralPath (Join-Path $dist 'images\travel\2026_guangzhou\canton-tower-sunset-banner.webp')) -or (Get-Item -LiteralPath (Join-Path $dist 'images\travel\2026_guangzhou\canton-tower-sunset-banner.webp')).Length -gt 200KB) { throw "The Guangzhou journal must use the cropped and optimized Canton Tower sunset banner." }
if ($personal -notmatch 'href="house"' -or $personal -notmatch 'href="prewed"' -or $personal -match '(?i)brawl' -or $personal -match 'href="experience_ndu"') { throw "Timeline destinations, the removed Brawl Stars card or the retired NDU detail link have regressed." }
if ($personalTimelineJs -notmatch 'readingFocus = viewport \* readingFocusFactor' -or $personalTimelineJs -notmatch "classList\.toggle\('is-gallery-active', event === activeGallery\)" -or $personalTimelineJs -match 'catsPreview|window\.instgrm|mouseenter') { throw "Focused gallery autoplay or retired Instagram preview code has regressed." }
if ($customCss -notmatch '(?s)\.personal-timeline__years\s*\{[^}]*--rail:\s*50%' -or $customCss -notmatch '(?s)\.personal-timeline-event--left \.personal-event-card__image\s*\{[^}]*grid-column:\s*2' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.personal-timeline__years\s*\{[^}]*--rail:\s*\.65rem') { throw 'Personal alternates photos around a central rail, with a left rail on phones.' }
if ($customCss -notmatch '(?s)\.personal-timeline-event\.is-focus \.personal-marker\s*\{[^}]*background:\s*#00796e[^}]*box-shadow:[^}]*var\(--ring\)') { throw "The card being read should keep its filled, ringed rail icon." }
if ($customCss -notmatch '(?s)\.personal-event-card__image\s*\{[^}]*width:\s*100%') { throw "The timeline image frame must set width: 100% so WebKit stretches it to the card column instead of deriving a narrower width from the folded aspect ratio." }
# Nov 2026: a low-priority frame still loading at its fade-in holds the slideshow.
if ($personalTimelineJs -notmatch "addEventListener\('animationstart'" -or $personalTimelineJs -notmatch "classList\.add\('is-awaiting-frame'\)" -or $customCss -notmatch '(?s)\.personal-event-card__image--slideshow\.is-awaiting-frame img\s*\{[^}]*animation-play-state:\s*paused') { throw 'Personal slideshows must pause while an incoming frame is still loading.' }
if ([regex]::Matches($personal, 'personal-event-card__image--slideshow').Count -ne 5 -or $customCss -notmatch '@keyframes personal-card-slideshow' -or $customCss -notmatch '(?s)\.personal-event-card__body > span:not\([^}]*color:\s*var\(--color-ink-600\)[^}]*font-family:\s*var\(--font-body\)[^}]*font-weight:\s*300\s*!important') { throw "Personal hover galleries or the reading-serif card captions (27 Nov 2026) are missing." }
foreach ($gallery in [regex]::Matches($personal, '(?s)personal-event-card__image--slideshow">(.*?)</span>')) { if ([regex]::Matches($gallery.Groups[1].Value, '<img\b').Count -ne 5) { throw "The cats, house, and pre-wedding galleries must retain five photos." } }
$twoPhotoGallery = [regex]::Match($personal, '(?s)personal-event-card__image--slideshow personal-event-card__image--slides-2">(.*?)</span>')
$threePhotoGallery = [regex]::Match($personal, '(?s)personal-event-card__image--slideshow personal-event-card__image--slides-3">(.*?)</span>')
if (-not $twoPhotoGallery.Success -or [regex]::Matches($twoPhotoGallery.Groups[1].Value, '<img\b').Count -ne 2 -or -not $threePhotoGallery.Success -or [regex]::Matches($threePhotoGallery.Groups[1].Value, '<img\b').Count -ne 3) { throw "Orientation and NDU must retain their real two- and three-photo galleries without duplicated frames." }
if ([regex]::Matches($personal, 'class="personal-event-card personal-event-card--gallery-only"').Count -ne 2 -or $personal -match 'personal-event-card--static">\s*<span class="personal-event-card__image personal-event-card__image--slideshow personal-event-card__image--slides-[23]' -or $customCss -notmatch '(?s)\.personal-event-card--gallery-only\s*\{[^}]*cursor:\s*default') { throw "Orientation and NDU must share the linked galleries' hover treatment without implying a click destination." }
if ($customCss -notmatch '(?s)\.personal-event-card__image img\s*\{[^}]*object-position:\s*var\(--focus-x[^}]*var\(--focus-y' -or $customCss -notmatch '(?s)@media \(hover: none\).*?\.personal-timeline-event\.is-gallery-active \.personal-event-card__image--slideshow img\s*\{[^}]*animation-name:\s*personal-card-slideshow' -or $customCss -notmatch '@keyframes personal-card-slideshow-first' -or $customCss -notmatch '@keyframes personal-card-slideshow-2' -or $customCss -notmatch '@keyframes personal-card-slideshow-3' -or $customCss -notmatch '(?s)\.personal-timeline-event\.is-gallery-active \.personal-event-card__image--slides-2 img\s*\{[^}]*animation-name:\s*personal-card-slideshow-2[^}]*animation-duration:\s*8s' -or $customCss -notmatch '(?s)\.personal-timeline-event\.is-gallery-active \.personal-event-card__image--slides-3 img\s*\{[^}]*animation-name:\s*personal-card-slideshow-3[^}]*animation-duration:\s*12s' -or $customCss -match '(?s)\.personal-event-card__image--(?:cats|slideshow) img\s*\{[^}]*object-position:\s*center' -or $customCss -match '(?s)\.personal-event-card:(?:hover|focus-visible) \.personal-event-card__image--slideshow img[^{]*\{[^}]*\banimation:\s') { throw "Per-image focal points, adaptive gallery timing, focused touch autoplay, smooth loop crossfades, or delay-preserving animation longhands have regressed." }
if ($customCss -notmatch '(?s)@media \(hover: none\).*?animation-duration:\s*20s.*?img:first-child\s*\{[^}]*animation-delay:\s*-2s;.*?nth-child\(2\)\s*\{\s*animation-delay:\s*2s;\s*\}.*?nth-child\(3\)\s*\{\s*animation-delay:\s*6s;\s*\}.*?nth-child\(4\)\s*\{\s*animation-delay:\s*10s;\s*\}.*?nth-child\(5\)\s*\{\s*animation-delay:\s*14s;\s*\}') { throw "Touch autoplay must transition after two seconds, then retain four-second image slots." }
if ($personal -match 'personal-timeline__eyebrow' -or $personal -notmatch '(?s)personal-timeline-event--left"[^>]*data-timeline-event[^>]*data-category="community".*?Orientation Group Leader.*?personal-timeline-event personal-timeline-event--right"[^>]*data-timeline-event[^>]*data-category="community".*?Deaf Lightsabering') { throw "Personal heading cleanup or the separated 2018 timeline layout has regressed." }
if ($personal -match '(?i)data-category="milestone"|>Milestone<|milestone-label' -or $personal -match 'personal-timeline__legend') { throw "Personal timeline should not show milestone labels or a category legend." }
foreach ($timelineDate in @('27 November 2025', '9 November 2024', '26 February 2024', 'January &ndash; April 2019', '2017 &ndash; 2019', '23 &ndash; 31 July 2018', 'January &ndash; April 2018', '2016 &ndash; 2017')) {
    if ($personal -notmatch ('class="personal-event-card__meta">[^<]*' + [regex]::Escape($timelineDate))) { throw "Personal timeline card is missing its date: $timelineDate" }
}
if ($personal -notmatch 'I taught underprivileged children basic coding skills using Scratch\.' -or $personal -notmatch 'I served on the CAPTs_Lock committee' -or $personal -notmatch 'I facilitated the Lightsabering with the Deaf trail') { throw "Personal page writeups are missing their past-tense community descriptions." }
if ($personal -match 'I am excited to volunteer|we will be teaching|I am part of a committee|It was an amazing experience that taught me many things|Life &amp; Service|Check out our') { throw "Personal page still contains present-tense or retired writeup copy." }
if ($house -notmatch '<body class="page-personal page-event album-residence">' -or $house -notmatch '<nav class="crossing" aria-label="Album navigation"><a href="personal#personal-year-2024">' -or $house -match 'site-pager') { throw "House must open on its cover and end with its own way back to the Personal timeline." }
# Pre-wedding is an album page too (21 Dec 2026): it opens on the book and ends with its own way back.
if ($prewed -notmatch '<body class="page-personal page-event album-prewed">' -or $prewed -notmatch '<a class="onward" id="onward" href="personal#personal-year-2024">' -or $prewed -match 'site-pager|<header id="header">|section-intro--gallery') { throw "Pre-wedding must open on its book and end with its own way back to the Personal timeline." }
# Site polish (7 Nov 2026): About, 404 and House open like the tab pages and journals; journals
# share one phone gutter, the day-strip chip and eyebrow; Travel's headings match.
if ([regex]::Matches($homeHtml, '<span class="page-opening-eyebrow">About me</span>').Count -ne 2 -or $homeHtml -notmatch '<h2 class="intro-swipe__title">Hi, I''m Nicholas\.</h2>' -or $homeHtml -match '<h2>About me</h2>') { throw "About must open with the teal eyebrow and serif title (head for phones, text column for desktop)." }
if ($homeCss -notmatch '(?s)\.intro-swipe__text h2,\s*\.intro-swipe__head \.intro-swipe__title\s*\{[^}]*font-family:\s*var\(--font-body\)[^}]*font-weight:\s*700[^}]*text-transform:\s*none' -or $homeCss -notmatch '(?s)\.intro-swipe__photo img\s*\{[^}]*box-shadow:\s*0 0\.45rem 1\.35rem rgba\(3, 14, 30, 0\.1\)' -or $homeCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?\.intro-swipe__text \.page-opening-eyebrow,\s*\.intro-swipe__text h2\s*\{[^}]*display:\s*none') { throw "About opening, title or card shadow drifted." }
$notFoundHtml = Read-PageMarkup '404.html'
if ($notFoundHtml -notmatch '<h1>404 <span aria-hidden="true">&middot;</span> Page not found</h1>' -or $sharedCustomCss -notmatch '(?s)#main > \.notfound header\.major > h1\s*\{[^}]*font-size:\s*var\(--eyebrow-size\)[^}]*text-transform:\s*uppercase' -or $sharedCustomCss -notmatch '(?s)#main > \.notfound header\.major p\s*\{[^}]*font-style:\s*normal[^}]*line-height:\s*1\.65' -or $sharedCustomCss -notmatch '(?s)\.notfound \.homepage-link\s*\{[^}]*background-image:\s*none[^}]*box-shadow:\s*none') { throw "404 must use the tab-page opening (eyebrow, serif title, upright lede) and plain homepage cards." }
if ($sharedCustomCss -notmatch '(?s)\.page-event #main > article > header\.major:has\(h2\) \.date\s*\{[^}]*margin-bottom:\s*1\.5rem' -or $sharedCustomCss -notmatch '(?s)\.page-event #main > article > header\.major h2\s*\{[^}]*font-family:\s*"Raleway"[^}]*font-weight:\s*400[^}]*text-transform:\s*none' -or $sharedCustomCss -notmatch '(?s)\.page-event #main > article > header\.major h2 \+ p\s*\{[^}]*font-style:\s*normal') { throw "House must open like the journals (Raleway title-case title, upright credit) without moving Pre-wedding's wordmark." }
if ($travelJournalCss -notmatch '(?s)\.page-travel-journal #main > \.guangzhou-day\s*\{[^}]*border-top:\s*0[^}]*background:[^}]*var\(--day-inset, 8rem\)\) 1px no-repeat' -or
    $travelJournalCss -notmatch '(?s)@media screen and \(max-width: 600px\)\s*\{\s*\.page-travel-journal #main > \.guangzhou-day\s*\{[^}]*--day-inset:\s*2\.2rem[^}]*padding-inline:\s*1\.1rem') { throw 'Journals must share the inset day divider and 1.1rem phone gutters.' }
if ($travelJournalCss -notmatch '(?s)\.page-travel-journal \.travel-route__more\s*\{[^}]*border:\s*1px solid[^}]*border-radius:\s*999px[^}]*color:\s*var\(--color-brand-700\) !important[^}]*text-transform:\s*none' -or $travelJournalCss -notmatch '(?s)\.page-travel-journal \.travel-route__more::after\s*\{[^}]*inset:\s*-0\.3rem 0' -or $travelJournalCss -notmatch '(?s)\.journal-crumb\s*\{[^}]*font:\s*600 max\(var\(--text-floor\), 0\.875rem\)/1\.2 var\(--font-display\)' -or $travelJournalCss -notmatch '(?s)@media screen and \(min-width: 737px\)\s*\{\s*\.travel-jump-groups\s*\{[^}]*mask-image') { throw "Journals must share the teal route chip (3rem phone hit area), breadcrumb type and desktop strip fade." }
if ([regex]::Matches($travel, 'class="trip-feature"').Count -ne 3 -or $travel -notmatch 'class="journal-years-label"' -or $travelNavigationCss -notmatch '\.journal-years\b') { throw "Travel must feature three recent trips and provide a styled archive year picker." }
if (Test-Path -LiteralPath (Join-Path $dist 'cats.html')) { throw "Cats must remain a direct timeline link, not a separate generated page." }
if ($customCss -notmatch '(?s)\.personal-event-card__body\s*\{[^}]*justify-content:\s*center' -or $customCss -notmatch '(?s)\.personal-event-card__instagram\s*\{[^}]*display:\s*inline-flex[^}]*gap:\s*0\.42rem' -or $customCss -notmatch '(?s)@media screen and \(max-width: 736px\).*?body\.page-personal #return-to-top\s*\{[^}]*display:\s*none\s*!important.*?\.personal-timeline__beginning\s*\{[^}]*left:\s*0.*?\.personal-event-card__meta,\s*\.personal-event-card__open\s*\{[^}]*font-size:\s*0\.9rem' -or $customCss -match 'personal-event-card__instagram-preview|cats-instagram-phone-screen|cats-instagram__embed' -or $customCss -match 'body\.page-event \.site-pager(?:__link)?\s*\{') { throw "Personal Instagram link, readable mobile cards, unclipped endpoints, or shared event pager treatment is missing." }
if ($customCss -match 'personal-event-card__image--brawl' -or $customCss -match 'personal-event-card__image--contain' -or $customCss -match '\[data-category="(?:service|community|build|memory)"\]') { throw "The personal timeline must not revive the Brawl Stars tile, contained thumbnails or unused category colours." }
if ($personal -notmatch '<img src="images/personal/cats-banner\.webp" style="--focus-y: 15%"') { throw "The cats banner must keep both faces balanced in the mobile crop." }
if ($homeHtml -match 'class="site-pager') { throw 'Home already links to Work in its section list.' }
$primaryPagers = @{
    'work.html' = @('site-pager__link--previous" href="/#about-me"', '>Projects&nbsp;&#8594;</strong>')
    'projects.html' = @('&#8592;&nbsp;Work</strong>', '>Personal&nbsp;&#8594;</strong>')
    'personal.html' = @('&#8592;&nbsp;Projects</strong>', 'href="travel"')
    'travel.html' = @('href="personal"', '&#8592;&nbsp;Personal</strong>')
}
foreach ($pagerPage in $primaryPagers.Keys) {
    $pagerHtml = Get-Content -LiteralPath (Join-Path $dist $pagerPage) -Raw -Encoding UTF8
    if ($pagerHtml -notmatch 'class="site-pager') { throw "$pagerPage is missing the shared page navigation." }
    foreach ($pagerPattern in $primaryPagers[$pagerPage]) {
        if ($pagerHtml -notmatch $pagerPattern) { throw "$pagerPage has an incorrect previous or next destination." }
    }
}
if ($customCss -notmatch '(?s)\.site-pager\s*\{[^}]*grid-template-columns:\s*repeat\(2' -or $customCss -notmatch '(?s)\.travel-pagination\s*\{[^}]*display:\s*flex[^}]*justify-content:\s*space-between' -or $customCss -notmatch '(?s)#main > \.travel-pagination\s*\{[^}]*border-top:\s*0' -or $customCss -match '(?s)\.site-pager\s*\{[^}]*border-top:\s*1px' -or $customCss -notmatch '(?s)\.travel-pagination \.site-pager__link\s*\{[^}]*justify-content:\s*flex-start[^}]*max-width:\s*25rem') { throw "Shared page and journal navigation must use the unboxed About-page treatment." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?\.site-pager__link\s*\{\s*--pager-pad:\s*1rem' -or $customCss -match '(?s)\.travel-pagination \.site-pager__link\s*\{[^}]*(?:border:|background:|box-shadow:)') { throw "Mobile journal pagination must keep the shared link padding and unboxed treatment." }
if ($customCss -notmatch '(?s)@media screen and \(max-width: 600px\).*?#main > \.travel-archive-heading\s*\{[^}]*gap:\s*0\.1rem') { throw 'The compact travel archive heading is missing.' }
if ($customCss -match 'Signal Console redesign|\.page-index #intro' -or $customCss -notmatch '(?s)\.page-experience \.case-study--work\s*\{[^}]*grid-template-columns: var\(--story-start\).*?\.page-experience #agentic-ai\s*\{[^}]*background:\s*#fff') { throw 'Work styles must be correctly scoped.' }
# Oct 2026: Work page small text keeps the 12px phone floor like its neighbours.
foreach ($workFloorRule in @('\.case-study__company-label\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 0\.8rem\)', '\.case-study__company-role\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 0\.84rem\)', '\.case-study__company-meta\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 0\.78rem\)', '\.case-study__tags li\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 0\.76rem\)', '\.earlier-work__grid a\s*\{[^}]*font-size:\s*max\(var\(--text-floor\), 0\.78rem\)')) {
    if ($experiencePageCss -notmatch "(?s)$workFloorRule") { throw "Work page company, tag and project-link text must keep the 12px phone floor: $workFloorRule" }
}
if ([regex]::Matches($experience, 'class="earlier-project-card"').Count -ne 3) { throw "Earlier projects must contain three visual cards." }
foreach ($projectImage in @('brainhack2022.webp', 'techshowcase.png', 'yalehack.jpg')) {
    if ($experience -notmatch [regex]::Escape($projectImage)) { throw "Earlier projects are missing image: $projectImage" }
}
$privateArtifacts = Get-ChildItem -LiteralPath $dist -Recurse -File | Where-Object {
    $_.Name -match '(?i)(resume|transcript|(?:^|_)CV(?:_|\.|$))' -or $_.FullName -match '(?i)[\\/]certificates[\\/]'
}
if ($privateArtifacts.Count -gt 0) { throw "Private resume or credential files were published: $($privateArtifacts.Name -join ', ')" }
$sitemap = Get-Content -LiteralPath (Join-Path $dist 'sitemap.xml') -Raw -Encoding UTF8
if ($sitemap -notmatch '<loc>https://nicholaswan\.me/work</loc>' -or $sitemap -match '/experience(?:\.html)?</loc>') { throw 'Only /work belongs in the sitemap.' }
if ($sitemap -match 'https://nicholaswan\.me/resume') { throw "Sitemap still exposes the Resume page." }
if ($sitemap -match 'https://nicholaswan\.me/cats') { throw "Sitemap still exposes the retired cats page." }
foreach ($retiredPage in @('experience_captqr', 'experience_guco', 'experience_ndu')) {
    if (Test-Path -LiteralPath (Join-Path $dist "$retiredPage.html")) { throw "Retired page is still published: $retiredPage" }
    if ($sitemap -match [regex]::Escape("https://nicholaswan.me/$retiredPage")) { throw "Sitemap still exposes retired page: $retiredPage" }
}
# Phone optimizations (Sep 2026). html's overflow-x: clip stops body overflow
# reaching the viewport, so the nav sheet and map overlay lock the root.
if ($sharedCustomCss -notmatch '(?s)html:has\(> body\.is-navPanel-visible\),\s*html:has\(> body\.is-map-fullscreen\)\s*\{[^}]*overflow:\s*hidden' -or $sharedCustomCss -notmatch '(?s)#navPanel\s*\{[^}]*overscroll-behavior:\s*contain') { throw "The phone nav sheet and map overlay must lock the root scroller, not only body." }
if ($travelMapPageCss -notmatch '(?s)@media screen and \(max-width: 520px\).*?\.travel-map__trip-picker select\s*\{[^}]*font-size:\s*16px' -or $travelMapPageCss -notmatch '(?s)@media screen and \(max-width: 980px\).*?\.travel-map__trip-picker select,[^}]*height:\s*var\(--tap-size\)') { throw "The phone atlas trip picker must keep 16px text (iOS focus zoom) and a 3rem target." }
foreach ($floorRule in @('\.guangzhou-journal \.content-details h3', '\.guangzhou-journal \.content-details p', '\.guangzhou-route__stop small', '\.travel-grid \.travel-card \.actions\.special \.button', '\.case-study__tags li')) {
    if ($customCss -notmatch "(?s)$floorRule\s*\{[^}]*font-size:\s*max\(var\(--text-floor\),") { throw "Phone text must keep its 12px floor: $floorRule" }
}
if ($sharedCustomCss -notmatch '(?s):root\s*\{\s*--text-floor:\s*0px;\s*\}\s*@media screen and \(max-width: 736px\)\s*\{\s*:root\s*\{\s*--text-floor:\s*12px;') { throw "The phone text floor must be 12px at phone widths and off on wider screens." }
# Seoul and Guangzhou are 2:1 banners cover-cropped into the ~1.58:1 phone box, so
# a DPR-3 phone needs ~1364 device px and a 1200 tier would upscale them.
foreach ($fullBannerJournal in @('travel_2017_seoul', 'travel_2026_guangzhou')) {
    $fullBannerHtml = Read-PageMarkup "$fullBannerJournal.html"
    if ($fullBannerHtml -match '-1200\.webp 1200w') { throw "$fullBannerJournal banner must not offer a -1200 tier; its phone crop needs more pixels." }
}
# Perth, Australia and Germany use the unlettered gallery photos with WebP tiers.
# The original stays the largest candidate. Europe's 1280px original got a
# hand-made -1200 WebP in Nov 2026 (27% smaller, so DPR-3 phones skip the original).
$expectedBannerTiers = [ordered]@{
    'travel_2019_siliconvalley' = 'webp'; 'travel_2022_europe' = 'webp'; 'travel_2023_perth' = 'webp'; 'travel_2023_usacanada' = 'webp'
    'travel_2024_australia' = 'webp'; 'travel_2024_germany' = 'webp'; 'travel_2025_japan' = 'webp'
}
foreach ($bannerJournal in $expectedBannerTiers.Keys) {
    $bannerHtml = Read-PageMarkup "$bannerJournal.html"
    $bannerTag = [regex]::Match($bannerHtml, '<img\b[^>]*\bclass="[^"]*\bjournal-banner\b[^"]*"[^>]*>').Value
    $bannerOriginal = [regex]::Match($bannerTag, '\ssrc="([^"]+\.jpg)"').Groups[1].Value
    $tierWidths = @(480, 800, 1200)
    $bannerBase = $bannerOriginal -replace '\.jpg$', ''
    $expectedSrcset = (@($tierWidths | ForEach-Object { '{0}-{1}.{2} {1}w' -f $bannerBase, $_, $expectedBannerTiers[$bannerJournal] }) + [regex]::Match($bannerTag, '\ssrcset="[^"]*?(\S+\.jpg \d+w)"').Groups[1].Value) -join ', '
    if (-not $bannerOriginal -or $bannerTag -notmatch ('\ssrcset="' + [regex]::Escape($expectedSrcset) + '"') -or $expectedSrcset -notmatch ([regex]::Escape($bannerOriginal) + ' \d+w$')) { throw "$bannerJournal banner must list its $($expectedBannerTiers[$bannerJournal]) tiers ($($tierWidths -join ', ')) and then its JPEG original: $bannerTag" }
}
# Keep the summit-framed phone sources and their original dimensions.
if ($japan -notmatch '<source media="\(max-width: 736px\)" type="image/webp" srcset="images/travel/2025_japan/japan_banner_japan-phone-480\.webp 480w, [^"]*japan_banner_japan-phone-1600\.webp 1600w" sizes="100vw" width="1600" height="808" /><img class="journal-banner"') { throw "Japan's banner must keep its phone crop source." }
# The Joseph Sophia wordmark retired with the old Pre-wedding page (21 Dec 2026): the book sets the names in Merriweather italic.
if ($prewed -match '<style>' -or $house -match '<style>' -or $sharedCustomCss -match 'font-family:\s*Wedding' -or (Test-Path -LiteralPath (Join-Path $dist 'assets\fonts\josephsophia-wordmark.woff2')) -or (Test-Path -LiteralPath (Join-Path $dist 'assets\fonts\josephsophia.otf'))) { throw "The retired Pre-wedding wordmark font must not ship, and album pages take no inline style block." }
if ($personalPageCss -notmatch '(?s)@media \(hover: none\).*?\.personal-timeline-event:not\(\.is-gallery-active\):not\(\[data-gallery-warm="true"\]\) \.personal-event-card__image--slideshow img:not\(:first-child\)\s*\{\s*display:\s*none') { throw "Touch galleries must keep later frames out of layout until their card activates." }
if ($canvasJs -notmatch 'new IntersectionObserver' -or $canvasJs -notmatch 'canvasOnScreen && !canvasRunning') { throw "The homepage canvas must stop drawing once it leaves the viewport." }
if ($journalProgressJs -notmatch "fill\.style\.transform = 'scaleX\('" -or $galleryCss -notmatch '(?s)\.read-progress__fill\s*\{[^}]*transform-origin:\s*left') { throw "Journal progress must animate a transform, not width." }
if ($galleryJs -match "window\.addEventListener\('resize', refreshCue\)" -or $personalTimelineJs -match "window\.addEventListener\('resize', remeasureAndUpdate\)") { throw "Phone URL-bar resizes must not re-run width-only layout work." }

# Oct 2026: explicit phone gallery navigation replaces the animated swipe hint.
if ($galleryJs -notmatch 'journal-gallery-controls' -or $galleryJs -notmatch 'Previous photo' -or $galleryJs -notmatch 'Next photo' -or $galleryJs -notmatch "counter.setAttribute\('role', 'status'\)" -or $galleryJs -notmatch "behavior: reducedMotion.matches \? 'instant' : 'smooth'" -or $customCss -notmatch 'grid-auto-columns: min\(max\(18rem, 264px\), calc\(100% - 2rem\)\)' -or $customCss -match 'journal-scroll-cue|has-scroll-cue') { throw "Phone galleries must retain live progress, accessible arrows, native swiping, an unfaded next-photo preview, and reduced-motion support." }

# Viewing-size preparation must stay bounded and respect stale request guards.
if ($galleryJs -notmatch 'image.decode\(\)' -or $galleryJs -notmatch 'fittedImages.length > 5' -or $galleryJs -notmatch '2 \* navigationDirection' -or $galleryJs -notmatch "prepareFitted\(source, 'high'\)" -or $galleryJs -notmatch 'request === imageRequest && currentSource === source && zoomLevel === 1' -or $galleryJs -notmatch '(?s)var close = function.*?clearFittedImages\(\)') { throw "Lightbox preparation must decode nearby viewing-size images in a bounded cache and protect zoom, navigation and close from stale loads." }

# Photo Detective is a standalone game at /play/ with its own controls and audio.
$playIndex = Read-SourceText (Join-Path $dist 'play\index.html')
$gameJs = Read-SourceText (Join-Path $dist 'play\detective.js')
if (-not $travel.Contains('href="play/"') -or -not $travel.Contains('href="play/?mode=daily"')) { throw 'Travel must link to Photo Detective and its daily challenge.' }
if (-not $playIndex.Contains('/play/detective.js?v=' + (Get-ContentVersion $gameJs))) { throw 'Photo Detective script version is stale.' }
if ($gameJs -match 'gameReview|localhost|/coverage|/review\?' -or $playIndex -match '\{\{[A-Z_]+\}\}') { throw 'Game contains a local preview reference or unfilled placeholder.' }
Assert-FileSizeBudget 'play\detective.js' 80
# The squash marker's clips, one MP3 a phrase, and the credit their licence asks for.
$markerClips = @(Get-ChildItem -LiteralPath (Join-Path $root 'assets\audio\marker') -Filter '*.mp3')
if ($markerClips.Count -lt 1 -or -not [IO.File]::Exists((Join-Path $dist 'assets\audio\marker\LICENSE.txt'))) { throw 'The squash marker needs its clips and their LICENSE.txt.' }
foreach ($clip in $markerClips) {
    if (-not [IO.File]::Exists((Join-Path $dist "assets\audio\marker\$($clip.Name)"))) { throw "Missing marker clip $($clip.Name)" }
}
# The music of the warm-up (CC0), streamed when a match opens and never with the page. 751 KB: 64 s at 96 kbit/s.
Assert-FileSizeBudget 'assets\audio\music\signal-pursuit.mp3' 760
if (-not [IO.File]::Exists((Join-Path $dist 'assets\audio\music\LICENSE.txt'))) { throw 'The warm-up music needs its LICENSE.txt.' }
# The applause and the cheers (CC0), and which recording each was cut from.
if (-not [IO.File]::Exists((Join-Path $dist 'assets\audio\crowd\LICENSE.txt'))) { throw 'The applause needs its LICENSE.txt.' }
# The bang of the back wall (26 Dec 2026, 2.34), fetched in a match with the sound on. One of its three recordings is CC BY 4.0. 2.9 KB.
Assert-FileSizeBudget 'assets\audio\court\back-wall.mp3' 4
if (-not [IO.File]::Exists((Join-Path $dist 'assets\audio\court\LICENSE.txt'))) { throw 'The back wall clip needs its LICENSE.txt.' }
if (-not $squashHtml.Contains('data-warmup="' + (Get-DistAssetRef 'assets/audio/music/signal-pursuit.mp3') + '"') -or $squashHtml -match '<(?:audio|source|link)[^>]*audio/music') { throw 'Squash must name the warm-up music for the match, and never load it by itself.' }
foreach ($media in 'earth.svg','contours.svg','airport-lounge.mp3') {
    if (-not [IO.File]::Exists((Join-Path $dist "play\$media"))) { throw "Missing game asset $media" }
}
$gameData = [regex]::Match($playIndex, '<script type="application/json" id="photo-deck">(.+?)</script>').Groups[1].Value | ConvertFrom-Json
if (-not $gameData -or $gameData.counts.both -lt 5) { throw 'Photo Detective has no playable deck.' }
foreach ($journalPack in $gameData.files.PSObject.Properties.Value) {
    if (-not [IO.File]::Exists((Join-Path $dist $journalPack.TrimStart('/')))) { throw "Photo Detective missing $journalPack" }
}
Write-Output "Verified $($pages.Count) generated pages, Photo Detective, landmarks, headings, assets, and portfolio content."
