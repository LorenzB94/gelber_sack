# Übernimmt die neueste Jahresübersicht (fahrer\JJJJ_MM_TT.md) als Vorgabe für die nächste Austragung.
# Ergebnis: app\vorjahr.js mit den Rollen je Haus, 0 = Haus nicht vorhanden. Läuft bei 'PDF erzeugen.bat' automatisch mit.
# Die .md kommt aus der App: Chef-Bereich -> Auswertung -> "Jahresübersicht (.md)".
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)
$datei = Get-ChildItem (Join-Path $root 'fahrer') -Filter '*.md' -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -match '^\d{4}_\d\d_\d\d$' -and $_.Length -gt 0 } | Sort-Object Name | Select-Object -Last 1
if (-not $datei) { Write-Host 'Keine Jahresübersicht in fahrer\ gefunden, app\vorjahr.js bleibt unverändert.'; return }

$sek = [ordered]@{}; $id = ''; $n = 0; $weg = 0; $rollen = 0
foreach ($l in [IO.File]::ReadAllLines($datei.FullName, [Text.Encoding]::UTF8)) {
  if ($l -match '^## ([A-Z]\d\d)\b') { $id = $matches[1]; $sek[$id] = [ordered]@{}; continue }
  if ($l -match '^## ') { $id = ''; continue }
  if (-not $id -or $l -notmatch '^\|' -or $l -match '^\|\s*(Straße\s*\||:?-)') { continue }
  $c = $l -split '\|'; $str = $c[1].Trim(); $haus = [ordered]@{}
  foreach ($e in ($c[$c.Count - 2] -split ',')) {
    if (-not $e.Trim()) { continue }
    if ($e -notmatch '^\s*(.+?)\s*=\s*(\d+|\?)\s*$') { throw "$($datei.Name): '$($e.Trim())' bei $id $str nicht lesbar, erwartet z. B. 12/1=2" }
    if ($matches[2] -eq '?') { continue } # nicht ausgetragen: nichts bekannt
    $r = [int]$matches[2]; $haus[$matches[1]] = $r; $n++; $rollen += $r; if (-not $r) { $weg++ }
  }
  if ($haus.Count) { $sek[$id][$str] = $haus }
}
if (-not $n) { throw "$($datei.Name) enthält keine Hausnummern." }
$json = ConvertTo-Json -InputObject ([ordered]@{ name = (($datei.BaseName -split '_')[2, 1, 0] -join '.'); sektionen = $sek }) -Depth 6 -Compress
[IO.File]::WriteAllText((Join-Path $root 'app\vorjahr.js'), "/* Rollen je Haus aus fahrer/$($datei.Name), 0 = Haus nicht vorhanden. Erzeugt von tools/vorjahr-uebernehmen.ps1 */`nwindow.VORJAHR = $json;`n", $enc)
Write-Host "Vorgabe aus fahrer\$($datei.Name): $($n - $weg) Häuser, $rollen Rollen, $weg nicht vorhanden"
