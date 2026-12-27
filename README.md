# Gelber Sack – Austragen in Aichhalden und Rötenberg

Straßen- und Hausnummernlisten für das Austragen der Gelben Säcke in der Gemeinde Aichhalden (78733), aufgeteilt in Sektionen aus benachbarten Straßen.

| Ortsteil | Sektionen | Straßen | Häuser |
|---|---:|---:|---:|
| [Aichhalden](aichhalden/README.md) | 10 | 69 | 1008 |
| [Rötenberg](roetenberg/README.md) | 3 | 53 | 615 |

## Sektionen

- [A01 – Wanne / Tannacker](aichhalden/A01-wanne-tannacker.md) · 116 Häuser
- [A02 – Reißer / Hauptstraße](aichhalden/A02-reisser-hauptstrasse.md) · 92 Häuser
- [A03 – Zollhausstraße / Bräuhausweg](aichhalden/A03-zollhausstrasse-braeuhausweg.md) · 71 Häuser
- [A04 – Schramberger Weg / Kreuzstraße](aichhalden/A04-schramberger-weg-kreuzstrasse.md) · 145 Häuser
- [A05 – Ortskern / Allmendstraße](aichhalden/A05-ortskern-allmendstrasse.md) · 105 Häuser
- [A06 – Buz / Riesen / Loch](aichhalden/A06-buz-riesen-loch.md) · 69 Häuser
- [A07 – Hauff / Hölderlin](aichhalden/A07-hauff-hoelderlin.md) · 109 Häuser
- [A08 – Sulgener Straße / Weiher](aichhalden/A08-sulgener-strasse-weiher.md) · 120 Häuser
- [A09 – Eichenweg / Güntershöhe](aichhalden/A09-eichenweg-guentershoehe.md) · 93 Häuser
- [A10 – Uhland / Alterweg](aichhalden/A10-uhland-alterweg.md) · 88 Häuser
- [R01 – Zubermoosstraße / Haldenweg](roetenberg/R01-zubermoos-haldenweg.md) · 222 Häuser
- [R02 – Zuberallmend / Sonnenäcker](roetenberg/R02-zuberallmend-sonnenaecker.md) · 217 Häuser
- [R03 – Alpirsbacher Straße / Bach / Schwanenmoos](roetenberg/R03-alpirsbacher-strasse-schwanenmoos.md) · 176 Häuser

## PDFs zum Ausdrucken erzeugen

Doppelklick auf **`PDF erzeugen.bat`**. Nach etwa einer Minute öffnet sich der Ordner `pdf/` mit:

- **`Gelbe-Saecke-Gesamt.pdf`**: Deckblatt mit Anleitung und allen Sektionen, Übersichtskarten (Aichhalden, Ortskern Aichhalden, Rötenberg), danach alle Sektionen.
- **`sektionen/A01-….pdf` usw.**: jede Sektion einzeln zum Weitergeben an das jeweilige Team.

Jede Sektion besteht im PDF aus:
1. **Sektionskarte**: Straßen der Sektion gelb, Häuser gelb mit Hausnummer, alles andere grau. Darunter die nummerierte Straßenliste mit Anzahl Häuser.
2. **Detailkarten**, nur in dichten Ortslagen: vergrößerter Ausschnitt mit allen Hausnummern und den genauen Straßen- und Wegeflächen aus dem Kataster. Im Außenbereich gibt es keine. Ihre Lage ist auf der Sektionskarte als gestrichelter Rahmen „Detail 1, 2 …“ eingezeichnet.
3. **Abhakliste**: pro Straße alle Hausnummern als Kästchen zum Ankreuzen, dazu leere Felder für fehlende Häuser.

**Links im PDF:** Am Bildschirm öffnet ein Klick auf einen Straßennamen die Straße in OpenStreetMap. Ein Klick auf eine Hausnummer (in der Liste oder auf der Karte) öffnet genau dieses Haus.

Voraussetzung: Windows mit Microsoft Edge (ist vorinstalliert). Eine Internetverbindung ist nicht nötig. Ist eine PDF noch in einem Viewer geöffnet, wird nur diese übersprungen. Das Skript meldet das am Ende.

## Handy-App für die Teams

Der Ordner `app/` enthält eine Web-App fürs Handy. Sie braucht keine Installation und keine Anmeldung und läuft in jedem Browser (iPhone und Android). Jedes Team

- wählt seine Sektion (oder bekommt den direkten Link, z. B. `…/#A07`),
- sieht eine **Karte** mit Zoom, auf der die Straßen der Sektion gelb sind und jedes Haus mit Nummer markiert ist; mit ◎ den eigenen Standort, mit ⤢ wieder die ganze Sektion,
- tippt ein Haus an und bekommt **Eingeworfen**, **Navigation starten** (öffnet die Navi-App des Handys) und **In OpenStreetMap**,
- hakt in der **Liste** Haus für Haus ab; erledigte Häuser werden auf der Karte grün,
- schickt am Ende über **Rückmeldung senden** (unten in der Liste oder im Menü ⋯) den Stand und Notizen (z. B. fehlende Häuser) per WhatsApp, Mail o. ä.

Der Fortschritt wird nur auf dem jeweiligen Handy gespeichert, nicht zentral. Nach dem ersten Öffnen funktioniert die App auch bei schlechtem Netz (bereits angesehene Kartenausschnitte bleiben gespeichert).

**Daten aktualisieren:** `PDF erzeugen.bat` schreibt jedes Mal auch `app/daten.json` neu. Danach den Ordner `app/` erneut hochladen.

**Bereitstellen:** Die App muss über **https** erreichbar sein, z. B. über GitHub Pages, Netlify oder den Webspace des Vereins. Hochgeladen wird einfach der Inhalt von `app/`. Achtung: Dann sind die Listen samt eingetragenen Teamnamen und Hinweisen öffentlich abrufbar.

## Listen pflegen

Die PDFs werden immer aus den Sektionsdokumenten (`aichhalden/A…md`, `roetenberg/R…md`) erzeugt. Änderungen also dort machen und danach `PDF erzeugen.bat` erneut starten:

- **Team eintragen:** Zeile `**Verantwortlich / Team:**` ergänzen, z. B. `**Verantwortlich / Team:** Eugen, Pius`.
- **Fehlende Hausnummer ergänzen:** in der Tabelle der Straße eine Zeile hinzufügen, z. B. `| 14/1 | | | | | | | | |`. Die Reihenfolge ist egal.
- **Haushalte eintragen:** dritte Spalte der Tabelle, z. B. `| 6 | | 3 | …` für 3 Haushalte. Im PDF erscheint dann „3 Hh.“.
- **Hausnummer entfernen:** Zeile löschen.
- **Hinweis zu einer Nummer:** letzte Spalte *Hinweis*. Enthält sie das Wort „prüfen“, steht die Nummer im PDF mit einem roten **?**.

### Kartendaten

Die Karten kombinieren drei Quellen. Jede lässt sich mit Rechtsklick → „Mit PowerShell ausführen“ neu laden. Danach `PDF erzeugen.bat` starten.

| Skript | Daten | Wofür |
|---|---|---|
| `tools\hauskoordinaten-laden.ps1` | amtliche Hauskoordinaten (LGL-BW) | Lage jeder Hausnummer, damit jedes Haus gelb markiert wird |
| `tools\kataster-laden.ps1` | Liegenschaftskataster ALKIS (LGL-BW) | genaue Gebäude (Wohnhaus, Garage, Scheune …), Straßen-, Wege- und Nutzungsflächen |
| `tools\karte-laden.ps1` | OpenStreetMap | Straßennamen, Fußwege und Feldwege, Ortsteilgrenzen |

Neue Hausnummern werden dabei nicht automatisch in die Listen übernommen. Ein Wohnhaus aus dem Kataster ohne eigene Hausnummer ist auf der Karte rosa umrandet und hat in der Abhakliste einen Hinweis bei der Straße.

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
├── app/                   Handy-App (statische Web-App, Inhalt hochladen)
│   ├── index.html, app.js, app.css, sw.js, Icons
│   ├── daten.json         Sektionen, Straßen, Häuser (von pdf-erzeugen.ps1 erzeugt)
│   └── lib/               Leaflet 1.9.4 (Kartenbibliothek, BSD-Lizenz)
├── tools/
│   ├── pdf-erzeugen.ps1   PDF-Generator (schreibt auch app/daten.json)
│   ├── karte-laden.ps1    OpenStreetMap-Daten neu laden
│   ├── hauskoordinaten-laden.ps1   amtliche Hauskoordinaten neu laden
│   ├── kataster-laden.ps1          Kataster (Gebäude, Flächen) neu laden
│   └── vorlage/           Seitenlayout (druck.css) und Kartenzeichnung (karte.js)
├── daten/
│   ├── karte/osm.json              Kartendaten (OpenStreetMap)
│   ├── karte/hauskoordinaten.json  amtliche Hauskoordinaten (LGL-BW)
│   ├── karte/kataster.json         Gebäude und Flächen aus ALKIS (LGL-BW)
│   └── Strassenliste_Aichhalden_Roetenberg.xlsx
└── pdf/                   Erzeugte PDFs (nicht versioniert)
```

## Hinweise

- Hausnummern stammen aus den amtlichen Hauskoordinaten des Landesamts für Geoinformation (LGL-BW), aus OpenStreetMap und aus den alten Einzellisten. Siehe [review.md](review.md).
- Der amtliche Dienst liefert Hausnummern ohne Zusatz („20/1“ steht dort als zweite „20“). Die Zusätze stammen aus OpenStreetMap und den alten Listen.
- Die Spalte *Haushalte* ist nur dort gefüllt, wo die alte Einzelliste Werte hatte.

Quellen: Hauskoordinaten und ALKIS © LGL-BW (2026), Datenlizenz Deutschland – Namensnennung – Version 2.0, www.lgl-bw.de; OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL). Stand 26.12.2026.
