# Gelber Sack – Austragen in Aichhalden und Rötenberg

Straßen- und Hausnummernlisten für das Austragen der Gelben Säcke in der Gemeinde Aichhalden (78733), aufgeteilt in Sektionen aus benachbarten Straßen.

| Ortsteil | Sektionen | Straßen | Häuser |
|---|---:|---:|---:|
| [Aichhalden](aichhalden/README.md) | 10 | 73 | 921 |
| [Rötenberg](roetenberg/README.md) | 3 | 51 | 583 |

## Sektionen

- [A01 – Wanne / Tannacker](aichhalden/A01-wanne-tannacker.md) · 116 Häuser
- [A02 – Reißer / Allmend](aichhalden/A02-reisser-allmend.md) · 81 Häuser
- [A03 – Hauptstraße / Zollhaus](aichhalden/A03-hauptstrasse-zollhaus.md) · 93 Häuser
- [A04 – Schramberger Weg / Kreuzstraße](aichhalden/A04-schramberger-weg-kreuzstrasse.md) · 143 Häuser
- [A05 – Ortskern (Rathaus / Brunnenstraße)](aichhalden/A05-ortskern-rathaus-brunnenstrasse.md) · 65 Häuser
- [A06 – Buz / Riesen / Loch](aichhalden/A06-buz-riesen-loch.md) · 65 Häuser
- [A07 – Hauff / Hölderlin](aichhalden/A07-hauff-hoelderlin.md) · 109 Häuser
- [A08 – Sulgener Straße / Weiher](aichhalden/A08-sulgener-strasse-weiher.md) · 101 Häuser
- [A09 – Eichenweg / Güntershöhe](aichhalden/A09-eichenweg-guentershoehe.md) · 60 Häuser
- [A10 – Uhland / Alterweg](aichhalden/A10-uhland-alterweg.md) · 88 Häuser
- [R01 – Zubermoos / Haldenweg](roetenberg/R01-zubermoos-haldenweg.md) · 201 Häuser
- [R02 – Zuberallmend / Sonnenäcker](roetenberg/R02-zuberallmend-sonnenaecker.md) · 210 Häuser
- [R03 – Bacher Straße / Schwanenmoos](roetenberg/R03-bacher-strasse-schwanenmoos.md) · 172 Häuser

## PDFs zum Ausdrucken erzeugen

Doppelklick auf **`PDF erzeugen.bat`**. Nach etwa einer Minute öffnet sich der Ordner `pdf/` mit:

- **`Gelbe-Saecke-Gesamt.pdf`**: Deckblatt mit Anleitung und allen Sektionen, Übersichtskarten (Aichhalden, Ortskern Aichhalden, Rötenberg), danach alle Sektionen.
- **`sektionen/A01-….pdf` usw.**: jede Sektion einzeln zum Weitergeben an das jeweilige Team.

Jede Sektion besteht im PDF aus:
1. **Sektionskarte**: Straßen der Sektion gelb, Häuser gelb mit Hausnummer, alles andere grau. Darunter die nummerierte Straßenliste mit Anzahl Häuser.
2. **Detailkarten**, wo die Häuser zu dicht stehen: vergrößerter Ausschnitt mit allen Hausnummern. Ihre Lage ist auf der Sektionskarte als gestrichelter Rahmen „Detail 1, 2 …“ eingezeichnet.
3. **Abhakliste**: pro Straße alle Hausnummern als Kästchen zum Ankreuzen, dazu leere Felder für fehlende Häuser.

Voraussetzung: Windows mit Microsoft Edge (ist vorinstalliert). Eine Internetverbindung ist nicht nötig.

## Listen pflegen

Die PDFs werden immer aus den Sektionsdokumenten (`aichhalden/A…md`, `roetenberg/R…md`) erzeugt. Änderungen also dort machen und danach `PDF erzeugen.bat` erneut starten:

- **Team eintragen:** Zeile `**Verantwortlich / Team:**` ergänzen, z. B. `**Verantwortlich / Team:** Eugen, Pius`.
- **Fehlende Hausnummer ergänzen:** in der Tabelle der Straße eine Zeile hinzufügen, z. B. `| 14/1 | | | | | | | | |`. Die Reihenfolge ist egal.
- **Haushalte eintragen:** dritte Spalte der Tabelle, z. B. `| 6 | | 3 | …` für 3 Haushalte. Im PDF erscheint dann „3 Hh.“.
- **Hausnummer entfernen:** Zeile löschen.

Neue Häuser erscheinen auf der Karte erst, wenn sie auch in OpenStreetMap eingetragen sind. Die Kartendaten lassen sich mit `tools\karte-laden.ps1` aktualisieren (Rechtsklick → „Mit PowerShell ausführen“).

## Ordnerstruktur

```
gelber_sack/
├── README.md              Diese Übersicht
├── PDF erzeugen.bat       Erzeugt alle PDFs (Doppelklick)
├── review.md              Abgleich alte Listen ↔ OpenStreetMap
├── aichhalden/
│   ├── README.md          Sektionen A01–A10
│   └── A01-… bis A10-…    je Sektion ein Dokument (Quelle für die PDFs)
├── roetenberg/
│   ├── README.md          Sektionen R01–R03
│   └── R01-… bis R03-…
├── tools/
│   ├── pdf-erzeugen.ps1   PDF-Generator
│   ├── karte-laden.ps1    Kartendaten neu laden
│   └── vorlage/           Seitenlayout (druck.css) und Kartenzeichnung (karte.js)
├── daten/
│   ├── karte/osm.json     Kartendaten (OpenStreetMap)
│   └── Strassenliste_Aichhalden_Roetenberg.xlsx
└── pdf/                   Erzeugte PDFs (nicht versioniert)
```

## Hinweise

- Hausnummern stammen aus OpenStreetMap und, wo vorhanden, aus den alten Einzellisten. Kein amtliches Verzeichnis: Häuser können fehlen. Siehe [review.md](review.md).
- Die Spalte *Haushalte* ist nur dort gefüllt, wo die alte Einzelliste Werte hatte.

Quelle: OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL), Stand 26.12.2026.
