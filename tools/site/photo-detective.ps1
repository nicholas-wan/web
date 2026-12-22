param([string]$Root, [string]$Destination)

# Called by build.ps1 once all the journals and their published images exist.
$source = Join-Path $Root 'assets\photo-detective'
$play = Join-Path $Destination 'play'
$catalog = Join-Path $Root 'tools\photo-detective\catalog.py'
$start = New-Object Diagnostics.ProcessStartInfo
$start.FileName = (Get-Command python.exe -CommandType Application | Select-Object -First 1).Source
$start.Arguments = '-I -B "' + $catalog + '" "' + $Destination + '"'
$start.UseShellExecute = $false
$start.CreateNoWindow = $true
$start.RedirectStandardInput = $true
$start.RedirectStandardOutput = $true
$start.RedirectStandardError = $true
$worker = [Diagnostics.Process]::Start($start)
try {
    $worker.StandardInput.Close()
    $errors = $worker.StandardError.ReadToEndAsync()
    $report = $worker.StandardOutput.ReadToEnd()
    $worker.WaitForExit()
    if ($worker.ExitCode -ne 0) { throw "Photo Detective catalog failed. $($errors.Result)" }
    Write-Output $report.Trim()
} finally {
    $worker.Dispose()
}

# Share the atlas projection. A change of map must move the game pins too.
$atlas = Read-SourceText (Join-Path $Root 'assets\js\travel-map.js')
$startProjection = $atlas.IndexOf('var X_MAX =')
$endProjection = $atlas.IndexOf('var setTeaserRoute =')
if ($startProjection -lt 0 -or $endProjection -le $startProjection) { throw 'Atlas projection missing.' }
$projection = $atlas.Substring($startProjection, $endProjection - $startProjection).Trim()
$pieces = foreach ($name in 'coordinates.js','library.js','rounds.js','audio.js','game.js') {
    Remove-JsCommentLines (Read-SourceText (Join-Path $source $name))
}
$js = "(() => {`n'use strict';`n" + $projection + "`n" + ($pieces -join "`n;`n") + "`n})();`n"
Write-Utf8 (Join-Path $play 'detective.js') $js
$styles = foreach ($name in 'game.css','journal.css','map-cover.css','controls.css') {
    Remove-CssComments (Read-SourceText (Join-Path $source $name))
}
$template = Read-SourceText (Join-Path $source 'index.html')
$deck = Read-SourceText (Join-Path $play 'deck.json')
$template = $template.Replace('{{GAME_CSS}}', ($styles -join "`n"))
$template = $template.Replace('{{PHOTO_DECK}}', $deck)
Remove-Item -LiteralPath (Join-Path $play 'deck.json')
$template = $template.Replace('{{GAME_VERSION}}', (Get-ContentVersion $js))
Write-Utf8 (Join-Path $play 'index.html') $template
$earth = Read-SourceText (Join-Path $Destination 'images\travel\world-map.svg')
$earth = $earth.Replace('#17383c','#437478').Replace('fill-opacity="0.58"','fill-opacity="1"').Replace('#8fc4c0','#94c3be').Replace('stroke-opacity="0.68"','stroke-opacity="0.55"')
Write-Utf8 (Join-Path $play 'earth.svg') $earth
foreach ($file in 'airport-lounge.mp3','contours.svg') {
    Copy-Item -LiteralPath (Join-Path $source $file) -Destination (Join-Path $play $file) -Force
}
