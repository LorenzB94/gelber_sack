/* Fahrstrecke und Streckenfaktor je Sektion für die Rangliste (chef.js).
 * Erzeugt von tools/strecken-berechnen.ps1 aus OpenStreetMap: kürzeste Runde Ortsmitte -> alle Häuser -> zurück.
 * Faktor = 1 + 2 x km / Häuser, ein Kilometer zählt also wie 2 Häuser. Werte dürfen von Hand geändert werden. */
window.STRECKEN = {
  A01: { km: 4.4, faktor: 1.08 }, // weitestes Haus: Wanne 66, 1.6 km
  A02: { km: 13.2, faktor: 1.29 }, // weitestes Haus: Bühlen 11, 3.1 km
  A03: { km: 11.5, faktor: 1.32 }, // weitestes Haus: Mooshof 1, 3.1 km
  A04: { km: 11.4, faktor: 1.16 }, // weitestes Haus: Schachen 22/1, 2.6 km
  A05: { km: 3, faktor: 1.06 }, // weitestes Haus: Unterdorf 10, 0.6 km
  A06: { km: 23.2, faktor: 1.67 }, // weitestes Haus: Eselbach 11, 4.8 km
  A07: { km: 4.6, faktor: 1.08 }, // weitestes Haus: Reuteweg 21, 1.2 km
  A08: { km: 16.2, faktor: 1.27 }, // weitestes Haus: Weiher 9, 4.1 km
  A09: { km: 4.3, faktor: 1.09 }, // weitestes Haus: Ahornweg 20, 1.7 km
  A10: { km: 3.5, faktor: 1.08 }, // weitestes Haus: Alterweg 59, 1.3 km
  R01: { km: 13.9, faktor: 1.13 }, // weitestes Haus: Silberburg 4, 2.6 km
  R02: { km: 11.2, faktor: 1.10 }, // weitestes Haus: Brandsteig 1, 2.2 km
  R03: { km: 14.8, faktor: 1.17 }, // weitestes Haus: Lochmühle 1, 2.5 km
};
