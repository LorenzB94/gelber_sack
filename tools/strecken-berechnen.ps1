# Schätzt je Sektion die gefahrenen Kilometer und legt den Streckenfaktor für die Rangliste fest.
# Nur nötig, wenn sich Sektionen, Häuser oder Straßen geändert haben (vorher 'PDF erzeugen.bat').
# Grundlage: daten\karte\osm.json (OpenStreetMap) und app\daten.json. Ergebnis: app\strecken.js
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root 'pdf\_build'
$enc = New-Object System.Text.UTF8Encoding($false)
New-Item -ItemType Directory -Force $build | Out-Null

# Start und Ziel jeder Runde: Ortsmitte (Kirchplatz bzw. Kirchgasse)
$ortsmitte = '{"Aichhalden":[48.2679,8.3987],"Rötenberg":[48.3047,8.4234]}'
# Ein Kilometer Fahrt zählt so viel wie so viele Häuser (1 km sind etwa 2 Minuten, ein Haus etwa 1 Minute)
$haeuserJeKm = 2

function Lies($p) { [IO.File]::ReadAllText((Join-Path $root $p), [Text.Encoding]::UTF8) }
$js = "window.OSM=$(Lies 'daten\karte\osm.json');`nwindow.DATEN=$(Lies 'app\daten.json');`nwindow.ORTSMITTE=$ortsmitte;"
[IO.File]::WriteAllText((Join-Path $build 'strecke-daten.js'), $js, $enc)
$html = Join-Path $build 'strecke.html'
[IO.File]::WriteAllText($html, '<!DOCTYPE html><meta charset="utf-8"><body><script src="strecke-daten.js"></script><script src="../../tools/vorlage/strecke.js"></script></body>', $enc)

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'Microsoft Edge wurde nicht gefunden.' }
Write-Host 'Berechne Fahrstrecken ...'
$aus = Join-Path $build 'strecke.txt'
Start-Process -FilePath $edge -ArgumentList @('--headless', '--disable-gpu', '--no-first-run', "--user-data-dir=`"$(Join-Path $env:TEMP 'gelber-sack-edge-profil')`"", '--dump-dom', "`"file:///$($html -replace '\\', '/')`"") -Wait -WindowStyle Hidden -RedirectStandardOutput $aus -RedirectStandardError (Join-Path $build 'strecke.err')
$m = [regex]::Match([IO.File]::ReadAllText($aus, [Text.Encoding]::UTF8), '(?s)<pre id="export">(.*?)</pre>')
if (-not $m.Success) { throw 'Fahrstrecken konnten nicht berechnet werden.' }
$erg = [Net.WebUtility]::HtmlDecode($m.Groups[1].Value) | ConvertFrom-Json

$inv = [Globalization.CultureInfo]::InvariantCulture
$zeilen = foreach ($p in $erg.PSObject.Properties) {
  $x = $p.Value
  $f = if ($x.haeuser) { [math]::Round(1 + $haeuserJeKm * $x.km / $x.haeuser, 2) } else { 1 }
  Write-Host ("  {0}  {1,5:N1} km  Faktor {2:N2}" -f $p.Name, $x.km, $f)
  "  $($p.Name): { km: $($x.km.ToString($inv)), faktor: $($f.ToString($inv)) }, // weitestes Haus: $($x.fernstes), $($x.fernKm.ToString($inv)) km"
}
$text = @"
/* Fahrstrecke und Streckenfaktor je Sektion für die Rangliste (chef.js).
 * Erzeugt von tools/strecken-berechnen.ps1 aus OpenStreetMap: kürzeste Runde Ortsmitte -> alle Häuser -> zurück.
 * Faktor = 1 + $haeuserJeKm x km / Häuser, ein Kilometer zählt also wie $haeuserJeKm Häuser. Werte dürfen von Hand geändert werden. */
window.STRECKEN = {
$($zeilen -join "`n")
};
"@
[IO.File]::WriteAllText((Join-Path $root 'app\strecken.js'), ($text -replace "`r`n", "`n") + "`n", $enc)
Write-Host 'Fertig: app\strecken.js'
