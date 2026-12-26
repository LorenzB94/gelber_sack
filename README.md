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

## Aufbau einer Sektion

1. **Übersicht:** Straßen der Sektion mit Anzahl Häuser.
2. **Straßenlisten:** pro Straße eine Tabelle `Haus-Nr. | Name | Haushalte | 2027 … 2031 | Hinweis`, wie in den bisherigen Einzellisten. Ausdrucken und pro Jahr abhaken.

## Ordnerstruktur

```
gelber_sack/
├── README.md            Diese Übersicht
├── review.md            Abgleich alte Listen ↔ OpenStreetMap
├── aichhalden/
│   ├── README.md        Sektionen A01–A10
│   └── A01-… bis A10-…   je Sektion ein Dokument
├── roetenberg/
│   ├── README.md        Sektionen R01–R03
│   └── R01-… bis R03-…
└── daten/
    └── Strassenliste_Aichhalden_Roetenberg.xlsx   OSM-Rohdaten als Excel
```

## Hinweise

- Hausnummern stammen aus OpenStreetMap und, wo vorhanden, aus den alten Einzellisten. Kein amtliches Verzeichnis: Häuser können fehlen. Siehe [review.md](review.md).
- Die Spalte *Haushalte* ist nur dort gefüllt, wo die alte Einzelliste Werte hatte.

Quelle: OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL), Stand 26.12.2026.
