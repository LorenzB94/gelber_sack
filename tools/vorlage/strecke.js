/* Schätzt je Sektion die gefahrenen Kilometer auf dem OpenStreetMap-Wegenetz (Aufruf: tools/strecken-berechnen.ps1).
 * Runde: Ortsmitte des Ortsteils -> alle Häuser der Sektion -> zurück, als möglichst kurze Rundfahrt. */
(function () {
  'use strict';
  const M_LAT = 111195, M_LON = M_LAT * Math.cos(48.27 * Math.PI / 180), SCHRITT = 15;
  const meter = (a, b) => Math.hypot((a[0] - b[0]) * M_LAT, (a[1] - b[1]) * M_LON);

  // ---- Wegenetz: feste Straßen bevorzugt, Feldwege nur wenn nötig (Gewicht), die Kilometer bleiben die echten
  const GEWICHT = { track: 2.5 };
  const NICHT = /^(footway|path|cycleway|steps|bridleway|pedestrian|construction|proposed|platform|corridor|raceway)$/;
  const knoten = [], nachbarn = [], index = new Map();
  const knotenFuer = (key, p) => { let i = index.get(key); if (i == null) { i = knoten.length; index.set(key, i); knoten.push(p); nachbarn.push([]); } return i; };
  for (const w of window.OSM.elements) {
    const t = w.tags || {}; if (w.type !== 'way' || !t.highway || NICHT.test(t.highway) || !w.geometry) continue;
    const g = GEWICHT[t.highway] || 1; let vor = null;
    w.geometry.forEach((q, i) => {
      if (!q) { vor = null; return; }
      const p = [q.lat, q.lon], k = knotenFuer('n' + w.nodes[i], p);
      if (vor != null) {
        const a = knoten[vor], l = meter(a, p), n = Math.max(1, Math.ceil(l / SCHRITT)); let u = vor;
        for (let j = 1; j <= n; j++) { // lange Stücke unterteilen, damit Häuser genau an der Straße einrasten
          const v = j === n ? k : knotenFuer(`${w.id}:${i}:${j}`, [a[0] + (p[0] - a[0]) * j / n, a[1] + (p[1] - a[1]) * j / n]);
          nachbarn[u].push([v, l / n, g]); nachbarn[v].push([u, l / n, g]); u = v;
        }
      }
      vor = k;
    });
  }
  // Nur das größte zusammenhängende Netz verwenden
  const teil = new Int32Array(knoten.length).fill(-1), groesse = [];
  for (let s = 0; s < knoten.length; s++) {
    if (teil[s] >= 0) continue;
    const st = [s]; teil[s] = groesse.length; let n = 0;
    while (st.length) { const u = st.pop(); n++; for (const [v] of nachbarn[u]) if (teil[v] < 0) { teil[v] = teil[s]; st.push(v); } }
    groesse.push(n);
  }
  const haupt = groesse.indexOf(Math.max(...groesse));
  function einrasten(p) { let b = -1, d = Infinity; for (let i = 0; i < knoten.length; i++) if (teil[i] === haupt) { const x = meter(p, knoten[i]); if (x < d) { d = x; b = i; } } return { k: b, d }; }

  /** Dijkstra: kürzester Weg nach Gewicht, liefert die echten Meter zu den Zielen */
  function wege(start, ziele) {
    const kosten = new Float64Array(knoten.length).fill(Infinity), m = new Float64Array(knoten.length), fertig = new Uint8Array(knoten.length);
    const h = [[0, start]]; kosten[start] = 0; let offen = new Set(ziele);
    const rein = x => { let i = h.push(x) - 1; while (i) { const e = (i - 1) >> 1; if (h[e][0] <= h[i][0]) break; [h[e], h[i]] = [h[i], h[e]]; i = e; } };
    const raus = () => { const o = h[0], x = h.pop(); if (h.length) { h[0] = x; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[i][0] <= h[c][0]) break; [h[c], h[i]] = [h[i], h[c]]; i = c; } } return o; };
    while (h.length && offen.size) {
      const [, u] = raus(); if (fertig[u]) continue; fertig[u] = 1; offen.delete(u);
      for (const [v, l, g] of nachbarn[u]) if (kosten[u] + l * g < kosten[v]) { kosten[v] = kosten[u] + l * g; m[v] = m[u] + l; rein([kosten[v], v]); }
    }
    return ziele.map(z => m[z]);
  }
  /** Rundfahrt: nächster Nachbar, danach 2-opt und Verschieben, bis nichts mehr kürzer wird */
  function rundfahrt(D) {
    const n = D.length, frei = new Set([...Array(n).keys()].slice(1)); let r = [0];
    while (frei.size) { const u = r[r.length - 1]; let b = -1; for (const v of frei) if (b < 0 || D[u][v] < D[u][b]) b = v; frei.delete(b); r.push(b); }
    for (let besser = true; besser;) {
      besser = false;
      for (let i = 0; i < n - 1; i++) for (let j = i + 2; j < n; j++) {
        const a = r[i], b = r[i + 1], c = r[j], d = r[(j + 1) % n];
        if (D[a][c] + D[b][d] < D[a][b] + D[c][d] - 0.01) { r = r.slice(0, i + 1).concat(r.slice(i + 1, j + 1).reverse(), r.slice(j + 1)); besser = true; }
      }
      for (let i = 1; i < n; i++) for (let j = 0; j < n; j++) {
        if (j === i || j === i - 1) continue;
        const x = r[i], v = r[i - 1], w = r[(i + 1) % n], a = r[j], b = r[(j + 1) % n];
        if (D[a][x] + D[x][b] - D[a][b] < D[v][x] + D[x][w] - D[v][w] - 0.01) { r.splice(i, 1); r.splice(r.indexOf(a) + 1, 0, x); besser = true; }
      }
    }
    return r.reduce((s, u, i) => s + D[u][r[(i + 1) % n]], 0);
  }

  const erg = {};
  for (const s of window.DATEN.sektionen) {
    const start = window.ORTSMITTE[s.ortsteil], punkte = new Set([einrasten(start).k]); let n = 0, ohneLage = 0, weit = 0;
    const lagen = [];
    for (const st of s.strassen) for (const h of st.haeuser) { n++; if (!h.ll) { ohneLage++; continue; } const e = einrasten(h.ll); punkte.add(e.k); lagen.push([e.k, st.name + ' ' + h.nr]); if (e.d > 100) weit++; }
    const p = [...punkte], D = p.map(a => wege(a, p));
    // Hin- und Rückweg gleich lang machen (Rundungsreste bei gleich teuren Wegen)
    for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) D[i][j] = D[j][i] = Math.min(D[i][j], D[j][i]);
    const fern = lagen.reduce((a, l) => { const d = D[0][p.indexOf(l[0])]; return d > a[0] ? [d, l[1]] : a; }, [0, '']);
    erg[s.id] = { km: Math.round(rundfahrt(D) / 100) / 10, haeuser: n, ohneLage, weit, fernstes: fern[1], fernKm: Math.round(fern[0] / 100) / 10, einfachKm: Math.round(Math.min(...D[0].slice(1)) / 100) / 10 };
  }
  const pre = document.createElement('pre'); pre.id = 'export'; pre.textContent = JSON.stringify(erg); document.body.append(pre);
})();
