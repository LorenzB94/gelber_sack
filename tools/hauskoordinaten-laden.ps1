# Lädt die amtlichen Hauskoordinaten (ALKIS) der Gemeinde Aichhalden vom
# Landesamt für Geoinformation und Landentwicklung Baden-Württemberg (LGL).
# Lizenz: Datenlizenz Deutschland – Namensnennung – Version 2.0 (dl-de/by-2-0)
# Ergebnis: daten/karte/hauskoordinaten.json  [{str, nr, lat, lon}]
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path $PSScriptRoot -Parent
$ziel = Join-Path $root 'daten\karte\hauskoordinaten.json'
$U = 'https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_INSP_BW_Adr_Hauskoord_ALKIS'
$GEMEINDE = 'AdminUnitName.08325001'   # Amtlicher Gemeindeschlüssel Aichhalden
$BBOX = '48.238,8.368,48.323,8.452,urn:ogc:def:crs:EPSG::4326'

function Get-Text($url) {
  $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 180
  $ms = New-Object IO.MemoryStream; $r.RawContentStream.CopyTo($ms)
  [Text.Encoding]::UTF8.GetString($ms.ToArray())
}

$adressen = @(); $start = 0; $seite = 1000
do {
  Write-Host "Lade Adressen ab $start ..."
  $xml = Get-Text "$U`?service=WFS&version=2.0.0&request=GetFeature&typeNames=ad:Address&count=$seite&startIndex=$start&srsName=urn:ogc:def:crs:EPSG::4326&bbox=$BBOX"
  $member = [regex]::Matches($xml, '(?s)<wfs:member>(.*?)</wfs:member>')
  foreach ($m in $member) {
    $t = $m.Groups[1].Value
    if ($t -notmatch [regex]::Escape("ID=$GEMEINDE#")) { continue }
    $pos = [regex]::Match($t, '<gml:pos>([\d.]+) ([\d.]+)</gml:pos>')
    $teile = [regex]::Matches($t, '(?s)<ad:LocatorDesignator>\s*<ad:designator>([^<]*)</ad:designator>\s*<ad:type[^>]*LocatorDesignatorTypeValue/(\w+)"')
    $nr = ''; foreach ($d in $teile) { $nr += $d.Groups[1].Value }
    $tf = [regex]::Match($t, 'ID=(ThoroughfareName\.\d+)#').Groups[1].Value
    $adressen += [pscustomobject]@{ tf = $tf; nr = $nr; lat = [double]$pos.Groups[1].Value; lon = [double]$pos.Groups[2].Value
      typen = (($teile | ForEach-Object { $_.Groups[2].Value }) -join '+') }
  }
  $start += $seite
} while ($member.Count -eq $seite)
Write-Host "$($adressen.Count) Adressen in der Gemeinde."

$namen = @{}
foreach ($id in ($adressen.tf | Sort-Object -Unique)) {
  $x = Get-Text "$U`?service=WFS&version=2.0.0&request=GetFeature&STOREDQUERY_ID=urn:ogc:def:query:OGC-WFS::GetFeatureById&ID=$id"
  $namen[$id] = [regex]::Match($x, '<gn:text>([^<]*)</gn:text>').Groups[1].Value
}
Write-Host "$($namen.Count) Straßennamen."

$out = $adressen | ForEach-Object { [ordered]@{ str = $namen[$_.tf]; nr = $_.nr; lat = $_.lat; lon = $_.lon; typ = $_.typen } }
$json = ConvertTo-Json @($out) -Compress
New-Item -ItemType Directory -Force (Split-Path $ziel) | Out-Null
[IO.File]::WriteAllText($ziel, $json, (New-Object Text.UTF8Encoding($false)))
Write-Host "Gespeichert: $ziel"
