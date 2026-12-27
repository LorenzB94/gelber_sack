# Lädt amtliche Kartendaten aus dem Liegenschaftskataster (ALKIS) für die Gemeinde Aichhalden:
#   Gebäude mit Gebäudefunktion (Wohnhaus, Scheune, Garage ...) und tatsächliche Nutzung
#   (Straßenverkehr, Weg, Platz, Wohnbaufläche, Wald, Grünland ...).
# Quelle: LGL Baden-Württemberg, WFS LGL-BW ALKIS
# Lizenz: Datenlizenz Deutschland – Namensnennung – Version 2.0 (dl-de/by-2-0)
# Ergebnis: daten/karte/kataster.json
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path $PSScriptRoot -Parent
$ziel = Join-Path $root 'daten\karte\kataster.json'
$U = 'https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_LGL-BW_ALKIS'
$BBOX = '48.238,8.368,48.323,8.452,urn:ogc:def:crs:EPSG::4326'
$inv = [Globalization.CultureInfo]::InvariantCulture

function Get-Text($url) {
  for ($v = 1; $v -le 3; $v++) {
    try {
      $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 300
      $ms = New-Object IO.MemoryStream; $r.RawContentStream.CopyTo($ms)
      return [Text.Encoding]::UTF8.GetString($ms.ToArray())
    } catch { if ($v -eq 3) { throw }; Start-Sleep -Seconds 5 }
  }
}
function Get-Feld($t, $name) { $m = [regex]::Match($t, "<nora:$name>([^<]*)</nora:$name>"); if ($m.Success) { $m.Groups[1].Value } else { '' } }
function Get-Ringe($t) { # alle Ringe (außen und Löcher) als [lat,lon,lat,lon,...] mit 6 Nachkommastellen
  $ringe = @()
  foreach ($m in [regex]::Matches($t, '<gml:posList[^>]*>([^<]*)</gml:posList>')) {
    $z = $m.Groups[1].Value.Trim() -split '\s+'
    $sb = New-Object Text.StringBuilder; [void]$sb.Append('[')
    for ($i = 0; $i -lt $z.Count; $i++) { if ($i) { [void]$sb.Append(',') }; [void]$sb.Append(([double]::Parse($z[$i], $inv)).ToString('0.######', $inv)) }
    [void]$sb.Append(']'); $ringe += $sb.ToString()
  }
  '[' + ($ringe -join ',') + ']'
}
function Get-Alle($typ, $felder) {
  $out = New-Object Collections.Generic.List[string]; $start = 0; $seite = 1000
  do {
    Write-Host "  $typ ab $start ..."
    $xml = Get-Text "$U`?service=WFS&version=2.0.0&request=GetFeature&typeNames=nora:$typ&count=$seite&startIndex=$start&srsName=urn:ogc:def:crs:EPSG::4326&bbox=$BBOX"
    $member = [regex]::Matches($xml, '(?s)<wfs:member>(.*?)</wfs:member>')
    foreach ($m in $member) {
      $t = $m.Groups[1].Value; $teile = @()
      foreach ($k in $felder.Keys) { $teile += '"' + $k + '":"' + ((Get-Feld $t $felder[$k]) -replace '"', '') + '"' }
      $out.Add('{' + ($teile -join ',') + ',"r":' + (Get-Ringe $t) + '}')
    }
    $start += $seite
  } while ($member.Count -eq $seite)
  Write-Host "  $($out.Count) Objekte"
  '[' + ($out -join ",`n") + ']'
}

Write-Host 'Lade Gebäude ...'
$geb = Get-Alle 'v_al_gebaeude' ([ordered]@{ f = 'gebaeudefunktion_name'; a = 'adressen' })
Write-Host 'Lade tatsächliche Nutzung ...'
$nutz = Get-Alle 'v_al_tatsaechliche_nutzung' ([ordered]@{ o = 'objektname'; u = 'unterart_name' })
New-Item -ItemType Directory -Force (Split-Path $ziel) | Out-Null
[IO.File]::WriteAllText($ziel, "{`"stand`":`"$(Get-Date -Format 'dd.MM.yyyy')`",`"geb`":$geb,`n`"nutz`":$nutz}", (New-Object Text.UTF8Encoding($false)))
Write-Host "Gespeichert: $ziel ($([math]::Round((Get-Item $ziel).Length / 1MB, 1)) MB)"
