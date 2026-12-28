# Erzeugt alle PDFs aus den Sektionsdokumenten (aichhalden\*.md, roetenberg\*.md).
#   pdf\Gelbe-Saecke-Gesamt.pdf        Deckblatt, Übersichtskarten, alle Sektionen
#   pdf\sektionen\A01-....pdf          jede Sektion einzeln (Karte + Abhakliste)
# Start: Doppelklick auf "PDF erzeugen.bat" im Projektordner.
param([switch]$NurGesamt, [switch]$NichtOeffnen)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)

# ------------------------------------------------------------ Vorgabe aus dem Vorjahr (fahrer\*.md -> app\vorjahr.js)
& (Join-Path $PSScriptRoot 'vorjahr-uebernehmen.ps1')

# ------------------------------------------------------------ Sektionen aus Markdown lesen
function Read-Sektion($file, $ortsteil) {
  $lines = [IO.File]::ReadAllLines($file.FullName, [Text.Encoding]::UTF8)
  $sek = [ordered]@{ id = ''; titel = ''; ortsteil = $ortsteil; team = ''; datei = $file.BaseName; strassen = @() }
  $cur = $null
  foreach ($l in $lines) {
    if ($l -match '^# Sektion (\S+)\s+[–-]\s+(.+)$') { $sek.id = $matches[1]; $sek.titel = $matches[2].Trim(); continue }
    if ($l -match '^\*\*Verantwortlich / Team:\*\*(.*)$') { $sek.team = $matches[1].Trim(); continue }
    if ($l -match '^### (.+)$') {
      $cur = [ordered]@{ name = $matches[1].Trim(); bemerkung = ''; haeuser = @() }
      $sek.strassen += $cur; continue
    }
    if (-not $cur) { continue }
    if ($l -match '^## ') { $cur = $null; continue }
    if ($l -match '^\*\*') {
      $teile = $l -split ' · ' | Select-Object -Skip 1 | Where-Object { $_ -notmatch '^alte Liste:' }
      $cur.bemerkung = ($teile -join ' · ').Trim(); continue
    }
    if ($l -match '^\|' -and $l -notmatch '^\|\s*Haus-Nr\.' -and $l -notmatch '^\|\s*-') {
      $c = $l -split '\|'
      $nr = $c[1].Trim()
      if ($nr) { $cur.haeuser += [ordered]@{ nr = $nr; hh = $c[3].Trim(); hinweis = $(if ($c.Count -gt 9) { $c[9].Trim() } else { "" }) } }
    }
  }
  if (-not $sek.id) { throw "Keine Überschrift '# Sektion ...' in $($file.Name)" }
  $sek
}

$sektionen = @()
foreach ($o in @(@{ Ordner = 'aichhalden'; Name = 'Aichhalden' }, @{ Ordner = 'roetenberg'; Name = 'Rötenberg' })) {
  Get-ChildItem (Join-Path $root $o.Ordner) -Filter '*.md' | Where-Object { $_.Name -match '^[A-Z]\d\d-' } | Sort-Object Name |
    ForEach-Object { $sektionen += Read-Sektion $_ $o.Name }
}
Write-Host "Sektionen gelesen: $($sektionen.Count) ($((($sektionen | ForEach-Object { $_.strassen.Count }) | Measure-Object -Sum).Sum) Straßen)"

# ------------------------------------------------------------ Build-Dateien schreiben
$build = Join-Path $root 'pdf\_build'
New-Item -ItemType Directory -Force $build | Out-Null
$osmFile = Join-Path $root 'daten\karte\osm.json'
if (-not (Test-Path $osmFile)) { throw 'Kartendaten fehlen: bitte zuerst tools\karte-laden.ps1 ausführen.' }
[IO.File]::WriteAllText((Join-Path $build 'osm.js'), 'window.OSM=' + [IO.File]::ReadAllText($osmFile, [Text.Encoding]::UTF8) + ';', $enc)
$hkFile = Join-Path $root 'daten\karte\hauskoordinaten.json'
$hk = if (Test-Path $hkFile) { [IO.File]::ReadAllText($hkFile, [Text.Encoding]::UTF8) } else { '[]' }
[IO.File]::WriteAllText((Join-Path $build 'hk.js'), 'window.HK=' + $hk + ';', $enc)
$katFile = Join-Path $root 'daten\karte\kataster.json'
$kat = if (Test-Path $katFile) { [IO.File]::ReadAllText($katFile, [Text.Encoding]::UTF8) } else { 'null' }
[IO.File]::WriteAllText((Join-Path $build 'kat.js'), 'window.KATASTER=' + $kat + ';', $enc)
$json = ConvertTo-Json -InputObject $sektionen -Depth 8 -Compress
$stand = Get-Date -Format 'dd.MM.yyyy'
[IO.File]::WriteAllText((Join-Path $build 'daten.js'), "window.SEKTIONEN=$json;`nwindow.STAND='$stand';", $enc)

function Write-Html($name, $modus, $titel) {
  $html = @"
<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><title>$titel</title>
<link rel="stylesheet" href="../../tools/vorlage/druck.css"></head>
<body><div id="dokument"></div>
<script src="osm.js"></script><script src="hk.js"></script><script src="kat.js"></script><script src="daten.js"></script><script src="../../app/vorjahr.js"></script>
<script>window.MODUS=$modus;</script>
<script src="../../tools/vorlage/karte.js"></script>
</body></html>
"@
  $p = Join-Path $build "$name.html"
  [IO.File]::WriteAllText($p, $html, $enc)
  $p
}

# ------------------------------------------------------------ Edge druckt PDF
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge wurde nicht gefunden.' }
$profil = Join-Path $env:TEMP 'gelber-sack-edge-profil'
function Out-Pdf($html, $pdf) {
  if (Test-Path $pdf) { Remove-Item $pdf -Force -Confirm:$false }
  $url = 'file:///' + ($html -replace '\\', '/')
  $args = @('--headless', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', '--print-to-pdf-no-header',
    "--user-data-dir=`"$profil`"", '--virtual-time-budget=30000', '--run-all-compositor-stages-before-draw',
    "--print-to-pdf=`"$pdf`"", "`"$url`"")
  $p = Start-Process -FilePath $edge -ArgumentList $args -Wait -PassThru -WindowStyle Hidden
  if (-not (Test-Path $pdf)) { throw "PDF wurde nicht erzeugt: $pdf (Edge-Exitcode $($p.ExitCode))" }
  Write-Host ("  {0} ({1:N0} KB)" -f (Split-Path -Leaf $pdf), ((Get-Item $pdf).Length / 1KB))
}

# ------------------------------------------------------------ Daten für die Handy-App (app\daten.json)
Write-Host 'Erzeuge Daten für die Handy-App ...'
$exp = Write-Html 'export' "{typ:'export'}" 'Export'
$domFile = Join-Path $build 'export.txt'
Start-Process -FilePath $edge -ArgumentList @('--headless', '--disable-gpu', '--no-first-run', "--user-data-dir=`"$profil`"", '--virtual-time-budget=30000', '--dump-dom', ("`"file:///" + ($exp -replace '\\', '/') + "`"")) -Wait -WindowStyle Hidden -RedirectStandardOutput $domFile -RedirectStandardError (Join-Path $build 'export.err')
$dom = [IO.File]::ReadAllText($domFile, [Text.Encoding]::UTF8)
$m = [regex]::Match($dom, '(?s)<pre id="export">(.*?)</pre>')
if (-not $m.Success) { throw 'App-Daten konnten nicht erzeugt werden.' }
$appJson = [Net.WebUtility]::HtmlDecode($m.Groups[1].Value)
$appDir = Join-Path $root 'app'
[IO.File]::WriteAllText((Join-Path $appDir 'daten.json'), $appJson, $enc)
Write-Host ("  app\daten.json ({0:N0} KB)" -f ((Get-Item (Join-Path $appDir 'daten.json')).Length / 1KB))

$pdfDir = Join-Path $root 'pdf'
Write-Host 'Erzeuge Gesamt-PDF ...'
Out-Pdf (Write-Html 'gesamt' "{typ:'gesamt'}" 'Gelbe Säcke – Gesamt') (Join-Path $pdfDir 'Gelbe-Saecke-Gesamt.pdf')
if (-not $NurGesamt) {
  $secDir = Join-Path $pdfDir 'sektionen'
  New-Item -ItemType Directory -Force $secDir | Out-Null
  # alte PDFs entfernen; ist eine noch in einem Viewer geöffnet, klar melden statt halb fertig abzubrechen
  $alte = @(Get-ChildItem $secDir -Filter *.pdf)
  $gesperrt = @()
  foreach ($f in $alte) {
    try { $fs = [IO.File]::Open($f.FullName, 'Open', 'ReadWrite', 'None'); $fs.Close() } catch { $gesperrt += $f.Name }
  }
  $alte | Where-Object { $gesperrt -notcontains $_.Name } | Remove-Item -Force -Confirm:$false
  Write-Host 'Erzeuge Sektions-PDFs ...'
  foreach ($s in $sektionen) {
    if ($gesperrt -contains "$($s.datei).pdf") { Write-Warning "$($s.datei).pdf ist noch geöffnet und wurde NICHT erneuert – PDF schließen und Skript neu starten."; continue }
    Out-Pdf (Write-Html $s.id "{typ:'sektion',id:'$($s.id)'}" "Sektion $($s.id)") (Join-Path $secDir "$($s.datei).pdf")
  }
}
Write-Host "Fertig. PDFs liegen in: $pdfDir"
if (-not $NichtOeffnen) { Invoke-Item $pdfDir }
