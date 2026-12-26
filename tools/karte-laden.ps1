# Laedt die Kartendaten (OpenStreetMap) fuer die Gemeinde Aichhalden neu herunter.
# Nur noetig, wenn sich in der Karte etwas geaendert hat (neue Strassen/Haeuser).
# Ergebnis: daten\karte\osm.json
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'daten\karte'
New-Item -ItemType Directory -Force $out | Out-Null

# Gebiet: Gemeinde Aichhalden mit etwas Rand
$bbox = '48.238,8.368,48.323,8.452'
$query = @"
[out:json][timeout:240];
(
  way["highway"]($bbox);
  way["building"]($bbox);
  way["landuse"]($bbox);
  way["natural"~"wood|water|scrub|heath|grassland"]($bbox);
  way["waterway"]($bbox);
  way["leisure"~"park|pitch|sports_centre|playground"]($bbox);
  way["railway"]($bbox);
);
out geom($bbox) qt;
(
  rel["landuse"~"forest|meadow|farmland"]($bbox);
  rel["natural"~"wood|water"]($bbox);
);
out geom($bbox) qt;
(
  rel(6646392);
  rel(6646398);
);
out geom qt;
nwr["addr:housenumber"]($bbox);
out center qt;
node["place"]($bbox);
out qt;
"@

Write-Host 'Lade Kartendaten von OpenStreetMap (kann 1-2 Minuten dauern) ...'
$tmp = Join-Path $out 'osm.json.tmp'
Invoke-WebRequest -UseBasicParsing -Method Post -Uri 'https://overpass-api.de/api/interpreter' `
  -Body @{ data = $query } -OutFile $tmp -TimeoutSec 300 -UserAgent 'gelber-sack-strassenliste'
$size = (Get-Item $tmp).Length
if ($size -lt 100000) { throw "Download zu klein ($size Bytes) - bitte spaeter erneut versuchen." }
Move-Item -Force $tmp (Join-Path $out 'osm.json')
Write-Host ("Fertig: daten\karte\osm.json ({0:N1} MB)" -f ($size / 1MB))
