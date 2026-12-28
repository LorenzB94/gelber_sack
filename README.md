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

Die App liegt in `app/` und läuft unter <https://lorenzb94.github.io/gelber_sack/app/> in jedem Handy-Browser, ohne Installation und Anmeldung.

- **Übersicht:** alle Sektionen mit Team, erledigten Häusern, Rollen und letzter Aktivität. Das Team wird direkt bei der Sektion ausgewählt.
- **Dieses Handy:** Hier stellt jeder sein Team ein. Dann steht an jedem Haken, wer ihn gesetzt hat, und die App warnt in Sektionen eines anderen Teams.
- **Karte:** Haus antippen, mit − und + die Anzahl Rollen einstellen, „eingeworfen“ drücken. ◎ springt zum eigenen Standort und folgt ihm, ⤢ zeigt die ganze Sektion. „Mit dem Auto“ und „Zu Fuß“ starten die Navigation. „Haus gibt es nicht mehr“ setzt 0 Rollen, das Haus wird grau mit ✕.
- **Karte drehen:** mit zwei Fingern. Der Kompass rechts stellt sie wieder nach Norden.
- **💬 Chat:** oben rechts, alle Teams lesen mit. „🍺 Bier hier“ und „📍 Mein Ort“ hängen den Standort an, die anderen können direkt hinfahren. „🙋 Übernehmen?“ trägt Sektion und Straße ein. Neue Nachrichten erscheinen nur, solange die App offen ist.
- **📍 Standort teilen:** in der Übersicht einschalten und freigeben. Dann sehen alle mit dem Link auf der Karte und unter „Wo sind die anderen?“, wo das Team ist. Gespeichert wird nur der letzte Ort. Ausschalten löscht ihn, nach 12 Stunden geht es von selbst aus. Bei gesperrtem Handy bleibt der letzte Ort höchstens 15 Minuten sichtbar.
- **Straße für Straße:** Straße auf der Karte (oder ihren Namen in der Liste) antippen, dann zeigen Karte und Liste nur noch diese Straße. ‹ und › blättern, „Alle“ zeigt wieder die ganze Sektion.
- **Liste:** Haus antippen hakt mit 1 Rolle ab (oder mit der Zahl *Haushalte* aus der Liste). Danach erscheinen daneben − und + für die Anzahl Rollen. 📍 öffnet das Haus auf der Karte.
- **Rollen im Auto:** Jedes Team trägt ein, wie viele Rollen es einlädt, an ein anderes Team abgibt oder ins Lager zurückbringt. Beim Abhaken zählt die App herunter. Alle sehen, wer noch wie viele Rollen hat und wem für seine offenen Häuser welche fehlen.
- **Vorgabe aus dem Vorjahr:** Je Sektion steht neben den Häusern, wie viele Rollen voraussichtlich nötig sind, und jedes Haus ist mit der Rollenzahl vom Vorjahr vorbelegt. Häuser, die es damals nicht gab, erscheinen mit ✕ und zählen nicht mit. Steht dort wieder eines: antippen und Rollen eintragen.
- **Menü ⋯ in der Übersicht:** Teams anlegen, Link verschicken, Anleitung, Chef-Bereich.
- **Anleitung mit Bildern:** `app/anleitung.html`, zum Drucken `docs/Anleitung.pdf`.
- **Ohne Netz** läuft die App weiter und sendet die Haken später. Bereits angesehene Kartenausschnitte bleiben gespeichert.

**Daten aktualisieren:** `PDF erzeugen.bat` schreibt auch `app/daten.json` neu. Danach committen und pushen.

### Chef-Bereich (Master-Passwort)

Menü ⋯ → **Chef-Bereich**. Das Passwort steht in `zugang/master-passwort.txt`.

- **Aichhalden gesamt / Rötenberg gesamt:** alle Sektionen eines Ortsteils als eine große Sektion, mit Karte, Liste, Straße für Straße, Abhaken, Rollen und Notizen. Die Straßen haben die Sektionsfarben aus der PDF. Jeder Haken landet in der richtigen Sektion. Auch direkt auf der Startseite, solange der Chef angemeldet ist.
- **Auswertung:** Häuser, erledigt, offen, Rollen (und Säcke, wenn „Säcke je Rolle“ eingetragen ist) je Sektion und Straße. Zum Drucken oder als Excel-Datei (CSV), auch für archivierte Jahre.
- **⏸ Stopp:** sperrt sofort alle Änderungen auf allen Handys, auch in der Datenbank. Chat und Live-Standort laufen weiter. Haken, die ein Handy ohne Netz noch nicht senden konnte, bleiben dort gespeichert und kommen nach **▶ Weiter** an.
- **Austragung beenden:** geht erst, wenn in Aichhalden und Rötenberg alle Häuser abgehakt sind. Danach kann niemand mehr etwas ändern und die Auswertung öffnet sich. Nur der Chef kann wieder öffnen.
- **Rangliste:** alle Teams nach Punkten auf einer A4-Seite, zum Drucken, als PDF oder als Text zum Teilen (z. B. WhatsApp), auch für archivierte Jahre. Siehe unten.
- **Jahresübersicht (.md):** Knopf in der Auswertung, Rollen je Sektion, Straße und Haus als Vorgabe für das nächste Jahr. Siehe unten.
- **Letzte Änderungen:** einzelne Änderungen oder alles ab einem Zeitpunkt zurücknehmen.
- **Sicherungen:** entstehen automatisch vor jedem Eingriff und lassen sich wiederherstellen.
- **Zurücksetzen:** eine Sektion oder alles.
- **Neue Austragung starten:** Datum wählen, fertig. Je Jahr ist eine Austragung möglich. Legt das laufende Jahr unveränderlich ins Archiv und beginnt leer. Chat und geteilte Standorte werden dabei gelöscht, nicht archiviert.
- **Chat:** Angemeldet kann der Chef einzelne Nachrichten löschen.

Neues Passwort: `tools\regeln-erzeugen.ps1 -NeuesPasswort`, danach die Regeln in Firebase neu veröffentlichen (Schritt 3 unten).

Aufbau und Schnittstellen: `docs/architektur.html` oder `docs/Architektur.pdf`.

### Von Jahr zu Jahr

Jede Austragung ist die Vorgabe für die nächste. Es zählt immer nur das letzte Jahr, die älteren Dateien bleiben zum Vergleichen in `fahrer/`.

1. Nach dem Austragen: Chef-Bereich → Auswertung → **Jahresübersicht (.md)**. Die PDF bleibt der Nachweis zum Abheften.
2. Die Datei (z. B. `2027_12_28.md`) in den Ordner `fahrer/` legen.
3. `PDF erzeugen.bat` starten. Das schreibt `app/vorjahr.js` und druckt die Vorgabe auch in die Papierlisten. Nur für die App reicht `tools\vorjahr-uebernehmen.ps1`.
4. Committen und pushen, danach im Chef-Bereich **Neue Austragung starten**.

In den Tabellen heißt `12=2` zwei Rollen bei Nr. 12, `12=0` Haus nicht vorhanden, `12=?` nicht ausgetragen. Die Werte dürfen von Hand geändert werden. Namen und Notizen stehen nicht darin, weil das Repo öffentlich ist.

### Rangliste: Formel und Streckenfaktor

**Punkte = (erledigte Häuser + Rollen) × Streckenfaktor**, je Sektion gerechnet und je Team addiert. Gewertet wird das Team, dem die Sektion zugeteilt ist.

Teams, die zusammen gefahren sind, legt der Chef in der Rangliste über **Teams zusammenlegen** zu einem zusammen. Ihre Punkte werden addiert und mit einem Faktor (Vorgabe 0,9) malgenommen.

**Streckenfaktor = 1 + 2 × km ÷ Häuser.** Ein Kilometer zählt damit so viel wie zwei Häuser (Annahme: 1 km etwa 2 Minuten, ein Haus etwa 1 Minute). Die Kilometer sind die geschätzte kürzeste Runde ab Ortsmitte (Kirchplatz Aichhalden bzw. Kirchgasse Rötenberg) zu allen Häusern und zurück, auf dem Straßennetz von OpenStreetMap.

Kilometer und Faktoren stehen in `app/strecken.js` und dürfen dort von Hand geändert werden. Haben sich Sektionen oder Häuser geändert, erst `PDF erzeugen.bat`, dann `tools\strecken-berechnen.ps1` starten. Das überschreibt Änderungen von Hand. Startpunkt und Gewicht je Kilometer stehen oben im Skript.

### Gemeinsamer Stand (Datenbank)

Damit alle Handys denselben Stand sehen, braucht die App eine Firebase Realtime Database. Ist in `app/config.js` keine Adresse eingetragen, speichert jedes Handy nur für sich.

1. Auf <https://console.firebase.google.com> mit einem Google-Konto ein Projekt anlegen, z. B. `gelbe-saecke`. Google Analytics wird nicht gebraucht, der kostenlose Tarif „Spark“ reicht.
2. **Realtime Database** öffnen (nicht „Firestore“), **Datenbank erstellen**, Standort **Belgien (europe-west1)**, Modus **gesperrt**.
3. Reiter **Regeln**: alles durch den Inhalt von `zugang/firebase-regeln.json` ersetzen und **Veröffentlichen**.
4. Reiter **Daten**: die Adresse (`https://….firebasedatabase.app`) kopieren und in `app/config.js` eintragen. Danach committen und pushen.
5. Den Link aus `zugang/link-fuer-teams.txt` an die Teams schicken.

Der Ordner `zugang/` wird nicht versioniert, weil das Repo öffentlich ist. Wer den Link hat, kann den Stand sehen und Häuser abhaken. Ein neuer Code wird in der Linkdatei eingetragen, danach `tools\regeln-erzeugen.ps1` ausführen und die Regeln veröffentlichen. Er beginnt mit leerem Stand und ohne Teams.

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
│   ├── stand.js           gemeinsamer Stand (Teams, Haken, Rollen)
│   ├── chef.js            Chef-Bereich (Auswertung, Rückgängig, neues Jahr)
│   ├── ladung.js          Rollen im Auto je Team
│   ├── chat.js            Chat für alle Teams
│   ├── standort.js        Live-Standort mit den anderen teilen
│   ├── drehen.js          Karte mit zwei Fingern drehen
│   ├── vorjahr.js         Rollen je Haus aus dem Vorjahr (erzeugt)
│   ├── strecken.js        Kilometer und Streckenfaktor je Sektion (Rangliste)
│   ├── anleitung.html     Anleitung mit Bildern (bilder/)
│   ├── config.js          Adresse der Datenbank
│   ├── daten.json         Sektionen, Straßen, Häuser (von pdf-erzeugen.ps1 erzeugt)
│   └── lib/               Leaflet 1.9.4 (Kartenbibliothek, BSD-Lizenz)
├── fahrer/                Jahresübersichten aus der App (JJJJ_MM_TT.md)
├── docs/                  Architektur und Anleitung (PDF)
├── tools/
│   ├── regeln-erzeugen.ps1  Datenbank-Regeln und Master-Passwort
│   ├── pdf-erzeugen.ps1   PDF-Generator (schreibt auch app/daten.json)
│   ├── vorjahr-uebernehmen.ps1  neueste Jahresübersicht aus fahrer/ übernehmen
│   ├── strecken-berechnen.ps1  Kilometer und Streckenfaktor neu berechnen
│   ├── karte-laden.ps1    OpenStreetMap-Daten neu laden
│   ├── hauskoordinaten-laden.ps1   amtliche Hauskoordinaten neu laden
│   ├── kataster-laden.ps1          Kataster (Gebäude, Flächen) neu laden
│   └── vorlage/           Seitenlayout (druck.css) und Kartenzeichnung (karte.js)
├── daten/
│   ├── karte/osm.json              Kartendaten (OpenStreetMap)
│   ├── karte/hauskoordinaten.json  amtliche Hauskoordinaten (LGL-BW)
│   ├── karte/kataster.json         Gebäude und Flächen aus ALKIS (LGL-BW)
│   └── Strassenliste_Aichhalden_Roetenberg.xlsx
├── zugang/                Zugangscode und Datenbank-Regeln (nicht versioniert)
└── pdf/                   Erzeugte PDFs (nicht versioniert)
```

## Hinweise

- Hausnummern stammen aus den amtlichen Hauskoordinaten des Landesamts für Geoinformation (LGL-BW), aus OpenStreetMap und aus den alten Einzellisten. Siehe [review.md](review.md).
- Der amtliche Dienst liefert Hausnummern ohne Zusatz („20/1“ steht dort als zweite „20“). Die Zusätze stammen aus OpenStreetMap und den alten Listen.
- Die Spalte *Haushalte* ist nur dort gefüllt, wo die alte Einzelliste Werte hatte.

Quellen: Hauskoordinaten und ALKIS © LGL-BW (2026), Datenlizenz Deutschland – Namensnennung – Version 2.0, www.lgl-bw.de; OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL). Stand 26.12.2026.
