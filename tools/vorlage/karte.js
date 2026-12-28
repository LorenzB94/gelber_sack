/* Gelber Sack Aichhalden – Seitenaufbau und Kartenzeichnung.
 * Läuft im Browser (Edge druckt die Seite als PDF).
 * Eingaben: window.OSM (Kartendaten), window.SEKTIONEN, window.STAND, window.MODUS, window.VORJAHR (Rollen je Haus, 0 = nicht vorhanden)
 */
(function () {
  'use strict';
  const SEK = window.SEKTIONEN, MODUS = window.MODUS || { typ: 'gesamt' };
  const VORJAHR = window.VORJAHR || { name: '', sektionen: {} };
  for (const s of SEK) for (const st of s.strassen) for (const h of st.haeuser) {
    const r = ((VORJAHR.sektionen[s.id] || {})[st.name] || {})[h.nr];
    h.weg = r === 0; h.rollen = h.weg ? 0 : r || Math.max(1, parseInt(h.hh, 10) || 1);
  }
  const da = st => st.haeuser.filter(h => !h.weg).length; // Häuser, die es im Vorjahr noch gab
  const NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- Projektion
  const LAT0 = 48.28, LON0 = 8.41;
  const KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110540;
  const P = (lon, lat) => [(lon - LON0) * KX, (LAT0 - lat) * KY]; // Meter, y nach unten
  const LL = pt => [+(LAT0 - pt[1] / KY).toFixed(6), +(pt[0] / KX + LON0).toFixed(6)]; // zurück nach [lat, lon]
  // Links nach OpenStreetMap: Haus = Markierung am Haus, Straße = Suche (zeigt den Straßenverlauf)
  const osmPunkt = (pt, z) => { const [la, lo] = LL(pt); return `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=${z || 19}/${la}/${lo}`; };
  const osmSuche = name => 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(name + ', 78733 Aichhalden');

  // Namen von Wohnplätzen, die in OSM anders heißen
  // Straßennamen, die in OSM falsch sind ("Riesenbergwerg" gibt es nicht – das ist Riesen)
  const NAME_FIX = { 'Riesenbergwerg': 'Riesen' };
  const ORT_ALIAS = { 'Neuhaus': 'Neuhaus bei Zollhaus Württemberg', 'Zum Mooshof': 'Mooshof' };

  // ---------------------------------------------------------------- OSM aufbereiten
  function runs(geom) { // Geometrie in zusammenhängende Stücke teilen (null = außerhalb)
    const out = []; let cur = [];
    for (const g of geom) {
      if (!g) { if (cur.length > 1) out.push(cur); cur = []; continue; }
      cur.push(P(g.lon, g.lat));
    }
    if (cur.length > 1) out.push(cur);
    return out;
  }
  function bboxOf(pts, b) {
    b = b || [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of pts) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
    return b;
  }
  function joinRings(ways) { // Mitglieds-Wege zu Ringen verbinden
    const segs = ways.map(w => w.slice()); const rings = [];
    const key = p => p[0].toFixed(2) + ',' + p[1].toFixed(2);
    while (segs.length) {
      let ring = segs.shift(), guard = 0;
      while (key(ring[0]) !== key(ring[ring.length - 1]) && guard++ < 500) {
        const end = key(ring[ring.length - 1]); let found = false;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (key(s[0]) === end) { ring = ring.concat(s.slice(1)); segs.splice(i, 1); found = true; break; }
          if (key(s[s.length - 1]) === end) { ring = ring.concat(s.slice().reverse().slice(1)); segs.splice(i, 1); found = true; break; }
        }
        if (!found) break;
      }
      rings.push(ring);
    }
    return rings;
  }
  function inRings(pt, rings) {
    let c = false; const x = pt[0], y = pt[1];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i], b = r[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function polyCentroid(r) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; cx += (r[j][0] + r[i][0]) * f; cy += (r[j][1] + r[i][1]) * f;
    }
    if (Math.abs(a) < 1e-6) { const b = bboxOf(r); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
    return [cx / (3 * a), cy / (3 * a)];
  }

  const KAT = window.KATASTER && window.KATASTER.geb && window.KATASTER.geb.length ? window.KATASTER : null;
  const verkehr = []; // Straßen-, Weg- und Platzflächen aus dem Kataster
  const roads = [], buildings = [], areas = [], waters = [], places = [], ortsteile = {};
  const addrByKey = new Map(); // "strasse|nr" -> [{pt, bld}]
  const AREA_STYLE = {
    forest: 'wald', wood: 'wald', scrub: 'wald', heath: 'wiese', grassland: 'wiese', meadow: 'wiese', grass: 'wiese',
    farmland: 'acker', orchard: 'wiese', farmyard: 'hof', residential: 'wohn', commercial: 'gewerbe', industrial: 'gewerbe',
    retail: 'gewerbe', cemetery: 'friedhof', water: 'wasser', reservoir: 'wasser', basin: 'wasser', quarry: 'gewerbe',
    park: 'wiese', pitch: 'sport', sports_centre: 'sport', playground: 'sport'
  };
  for (const e of window.OSM.elements) {
    const t = e.tags || {};
    if (e.type === 'way' && e.geometry) {
      const rs = runs(e.geometry);
      if (!rs.length) continue;
      if (t.highway && t.highway !== 'proposed' && t.highway !== 'construction') {
        const name = NAME_FIX[t.name] || t.name || '';
        for (const r of rs) roads.push({ name, cls: t.highway, pts: r, bb: bboxOf(r) });
      } else if (t.building) {
        const r = rs[0];
        if (KAT) { if (t['addr:housenumber']) addAddr(t, polyCentroid(r), null); continue; } // Gebäude kommen aus dem Kataster
        const b = { pts: r, rings: [r], bb: bboxOf(r), id: e.id, typ: t.building, wohn: /^(house|residential|detached|semidetached_house|terrace|apartments|farm)$/.test(t.building) };
        buildings.push(b);
        if (t['addr:housenumber']) addAddr(t, polyCentroid(r), b);
      } else if (t.waterway) {
        for (const r of rs) waters.push({ cls: t.waterway, pts: r, bb: bboxOf(r) });
      } else {
        const st = AREA_STYLE[t.landuse] || AREA_STYLE[t.natural] || AREA_STYLE[t.leisure];
        if (st) for (const r of rs) areas.push({ st, rings: [r], bb: bboxOf(r) });
      }
    } else if (e.type === 'relation' && e.members) {
      const outer = [], inner = [];
      for (const m of e.members) if (m.geometry) for (const r of runs(m.geometry)) (m.role === 'inner' ? inner : outer).push(r);
      if (t.boundary === 'administrative') { ortsteile[t.name] = joinRings(outer); continue; }
      const st = AREA_STYLE[t.landuse] || AREA_STYLE[t.natural];
      if (st && outer.length) { const rings = joinRings(outer).concat(joinRings(inner)); areas.push({ st, rings, bb: bboxOf([].concat(...rings)) }); }
    } else if (e.type === 'node') {
      if (t.place && t.name) places.push({ name: t.name, cls: t.place, pt: P(e.lon, e.lat) });
      else if (t['addr:housenumber']) addAddr(t, P(e.lon, e.lat), null);
    }
  }
  function addAddr(t, pt, bld) {
    const str = t['addr:street'] || t['addr:place']; if (!str) return;
    const k = str + '|' + t['addr:housenumber'];
    if (!addrByKey.has(k)) addrByKey.set(k, []);
    addrByKey.get(k).push({ pt, bld });
  }
  // Amtliches Liegenschaftskataster (ALKIS, LGL-BW): genaue Gebäude mit Funktion und tatsächliche Nutzung
  if (KAT) {
    const ringe = r => { const out = []; for (const z of r) { const p = []; for (let i = 0; i + 1 < z.length; i += 2) p.push(P(z[i + 1], z[i])); if (p.length > 2) out.push(p); } return out; };
    for (const g of KAT.geb) {
      const rs = ringe(g.r); if (!rs.length) continue;
      buildings.push({ pts: rs[0], rings: rs, bb: bboxOf([].concat(...rs)), typ: g.f, wohn: /wohn|heim|hotel|pension|herberge/i.test(g.f) });
    }
    const NUTZ = { 'Wald': 'wald', 'Gehölz': 'wald', 'Wohnbaufläche': 'wohn', 'Fläche gemischter Nutzung': 'hof', 'Industrie- und Gewerbefläche': 'gewerbe',
      'Fläche besonderer funktionaler Prägung': 'gewerbe', 'Bahnverkehr': 'gewerbe', 'Halde': 'gewerbe', 'Tagebau/Grube/Steinbruch': 'gewerbe',
      'Friedhof': 'friedhof', 'Fließgewässer': 'wasser', 'Stehendes Gewässer': 'wasser', 'Unland/Vegetationslose Fläche': 'wiese', 'Flugverkehr': 'wiese',
      'Straßenverkehr': 'strasse', 'Weg': 'weg', 'Platz': 'platz' };
    areas.length = 0;
    for (const n of KAT.nutz) {
      let st = NUTZ[n.o];
      if (n.o === 'Landwirtschaft') st = n.u === 'Ackerland' ? 'acker' : 'wiese';
      if (n.o === 'Sport-, Freizeit- und Erholungsfläche') st = /Sport/.test(n.u) ? 'sport' : 'wiese';
      if (!st) continue;
      const rs = ringe(n.r); if (!rs.length) continue;
      const a = { st, rings: rs, bb: bboxOf([].concat(...rs)) };
      (st === 'strasse' || st === 'weg' || st === 'platz' ? verkehr : areas).push(a);
    }
  }
  // Ortsteile & Gemeindegebiet
  const RINGS_A = ortsteile['Aichhalden'] || [], RINGS_R = ortsteile['Rötenberg'] || [];
  const GEMEINDE = RINGS_A.concat(RINGS_R);
  const inGemeinde = pt => inRings(pt, RINGS_A) || inRings(pt, RINGS_R);
  // Adresspunkte ohne Gebäude: Gebäude suchen, in dem der Punkt liegt
  for (const list of addrByKey.values()) for (const a of list) {
    if (a.bld) continue;
    for (const b of buildings) {
      if (a.pt[0] < b.bb[0] || a.pt[0] > b.bb[2] || a.pt[1] < b.bb[1] || a.pt[1] > b.bb[3]) continue;
      if (inRings(a.pt, [b.pts])) { a.bld = b; break; }
    }
  }

  // Amtliche Hauskoordinaten (LGL-BW, ALKIS): "Straße|Nr" -> [Punkt]; Zusätze wie /1 fehlen dort
  const hkByKey = new Map();
  for (const a of (window.HK || [])) {
    if (!/^\d{1,4}$/.test(a.nr)) continue; // Gebäude ohne Hausnummer
    const k = a.str + '|' + a.nr; if (!hkByKey.has(k)) hkByKey.set(k, []);
    hkByKey.get(k).push(P(a.lon, a.lat));
  }
  function inGebaeude(pt) { for (const b of buildings) if (pt[0] >= b.bb[0] && pt[0] <= b.bb[2] && pt[1] >= b.bb[1] && pt[1] <= b.bb[3] && inRings(pt, [b.pts])) return b; return null; }
  // Gebäude, die schon einen Adresspunkt enthalten
  const mitAdresse = new Set();
  for (const l of hkByKey.values()) for (const pt of l) { const b = inGebaeude(pt); if (b) mitAdresse.add(b); }
  for (const l of addrByKey.values()) for (const a of l) if (a.bld) mitAdresse.add(a.bld);
  function gebaeudeAn(pt) { // Gebäude, in dem der Punkt liegt – sonst das nächste in 8 m – sonst ein Wohnhaus ohne eigene Adresse in 25 m
    const inn = inGebaeude(pt); if (inn) return inn;
    let best = null, bd = 8, bestW = null, bdW = 25;
    for (const b of buildings) {
      if (pt[0] < b.bb[0] - 25 || pt[0] > b.bb[2] + 25 || pt[1] < b.bb[1] - 25 || pt[1] > b.bb[3] + 25) continue;
      for (let i = 1; i < b.pts.length; i++) {
        const a = b.pts[i - 1], c = b.pts[i], dx = c[0] - a[0], dy = c[1] - a[1], l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / l2));
        const d = Math.hypot(pt[0] - a[0] - t * dx, pt[1] - a[1] - t * dy);
        if (d < bd) { bd = d; best = b; }
        if (b.wohn && !mitAdresse.has(b) && d < bdW) { bdW = d; bestW = b; }
      }
    }
    return best && (best.wohn || !bestW) ? best : (bestW || best);
  }
  const basisNr = nr => nr.replace(/^(\d+).*$/, '$1');

  // ---------------------------------------------------------------- Sektionen auflösen
  for (const s of SEK) {
    s.roads = []; s.addr = []; s.places = []; s.bldSet = new Set();
    s.strassen.forEach((st, i) => {
      st.idx = i + 1; st.roads = []; st.addr = []; st.place = null;
      for (const r of roads) if (r.name === st.name && inGemeinde(r.pts[Math.floor(r.pts.length / 2)])) st.roads.push(r);
      const hkFrei = new Map(); // amtliche Punkte je Grundnummer, die noch keinem Listeneintrag zugeordnet sind
      for (const h of st.haeuser) {
        const k = st.name + '|' + basisNr(h.nr);
        if (!hkFrei.has(k)) hkFrei.set(k, (hkByKey.get(k) || []).map(pt => ({ pt, bld: gebaeudeAn(pt) })));
      }
      for (const h of st.haeuser) {
        const frei = hkFrei.get(st.name + '|' + basisNr(h.nr));
        const l = addrByKey.get(st.name + '|' + h.nr);
        let a = l ? l.find(x => inGemeinde(x.pt)) : null;
        if (a) { // OSM-Adresse; den passenden amtlichen Punkt als verbraucht markieren
          const j = frei.findIndex(f => (a.bld && f.bld === a.bld) || Math.hypot(f.pt[0] - a.pt[0], f.pt[1] - a.pt[1]) < 15);
          if (j >= 0) { if (!a.bld) a = { pt: a.pt, bld: frei[j].bld }; frei.splice(j, 1); }
        } else if (frei.length) { // nur amtlich bekannt
          const j = Math.max(0, frei.findIndex(f => f.bld && !s.bldSet.has(f.bld)));
          a = frei.splice(j, 1)[0];
        }
        if (!a) continue;
        st.addr.push({ nr: h.nr, weg: h.weg, pt: a.bld ? polyCentroid(a.bld.pts) : a.pt, bld: a.bld, pruefen: /prüfen/.test(h.hinweis || '') });
        h.link = osmPunkt(st.addr[st.addr.length - 1].pt); h.pt = st.addr[st.addr.length - 1].pt;
        if (a.bld) s.bldSet.add(a.bld);
      }
      // übrige amtliche Punkte (z. B. weitere Gebäude mit gleicher Nummer) trotzdem gelb markieren
      for (const frei of hkFrei.values()) for (const f of frei) if (f.bld) s.bldSet.add(f.bld);
      if (!st.roads.length && !st.addr.length) {
        const pn = ORT_ALIAS[st.name] || st.name;
        const pl = places.find(p => p.name === pn && inGemeinde(p.pt)) || places.find(p => p.name === pn);
        if (pl) st.place = pl.pt;
      }
      // Straße nur dort hervorheben, wo ihre Häuser stehen (lange Landstraßen nicht komplett)
      st.hl = st.addr.length ? nahAnHaeusern(st.roads, st.addr.map(a => a.pt), 90) : st.roads.map(r => ({ pts: r.pts, cls: r.cls, bb: r.bb }));
      st.ohneHaeuser = !st.addr.length;
      // Link der Straße: Suche in OSM (zeigt den Verlauf); Einzelhöfe und Wohnplätze ohne Straße: Punkt
      st.link = st.roads.length ? osmSuche(st.name) : st.addr.length ? osmPunkt(st.addr[0].pt, 17) : st.place ? osmPunkt(st.place, 16) : osmSuche(st.name);
      st.haeuser.forEach(h => { if (!h.link) h.link = st.link; });
      s.addr.push(...st.addr); if (st.place) s.places.push({ name: st.name, pt: st.place });
    });
    // Kartenausschnitt: Häuser, Wohnplätze und hervorgehobene Straßenstücke
    const pts = [];
    s.addr.forEach(a => pts.push(a.pt)); s.places.forEach(p => pts.push(p.pt));
    s.strassen.forEach(st => { if (!st.ohneHaeuser) st.hl.forEach(r => pts.push(...r.pts)); });
    let bb = pts.length ? bboxOf(pts) : null;
    // Straßen ohne Hausnummern (z. B. Neubaugebiet) nur einbeziehen, wenn sie in der Nähe liegen
    s.strassen.forEach(st => {
      if (!st.ohneHaeuser) return;
      const near = []; st.hl.forEach(r => r.pts.forEach(p => { if (!bb || (p[0] > bb[0] - 250 && p[0] < bb[2] + 250 && p[1] > bb[1] - 250 && p[1] < bb[3] + 250)) near.push(p); }));
      if (near.length) bb = bboxOf(near, bb || undefined);
    });
    s.bb = bb;
    s.roads = []; s.strassen.forEach(st => s.roads.push(...st.hl));
    s.roadsHaus = []; s.strassen.forEach(st => { if (!st.ohneHaeuser) s.roadsHaus.push(...st.hl); });
    s.anzahlHaeuser = s.strassen.reduce((n, st) => n + da(st), 0);
    s.rollen = s.strassen.reduce((n, st) => n + st.haeuser.reduce((m, h) => m + h.rollen, 0), 0);
  }
  // Wohnhäuser laut Kataster ohne eigene Hausnummer (Hinterhaus, Einliegerwohnung …):
  // der nächsten Hausnummer in max. 40 m zuordnen, auf der Karte rosa umranden und in der Liste erwähnen
  {
    const gelb = new Set(); SEK.forEach(s => s.bldSet.forEach(b => gelb.add(b)));
    SEK.forEach(s => { s.wohnOhneNr = new Set(); s.strassen.forEach(st => { st.wohnOhneNr = []; }); });
    for (const b of buildings) {
      if (!b.wohn || gelb.has(b)) continue;
      const c = polyCentroid(b.pts); if (!inGemeinde(c)) continue;
      let best = null, bd = 40;
      for (const s of SEK) for (const st of s.strassen) for (const a of st.addr) {
        const d = Math.hypot(a.pt[0] - c[0], a.pt[1] - c[1]); if (d < bd) { bd = d; best = { s, st, a }; }
      }
      if (!best) continue;
      best.s.wohnOhneNr.add(b);
      if (!best.st.wohnOhneNr.includes(best.a.nr)) best.st.wohnOhneNr.push(best.a.nr);
    }
  }
  function nahAnHaeusern(rs, hs, d) {
    const out = [];
    for (const r of rs) {
      const dense = [];
      for (let i = 0; i < r.pts.length; i++) {
        const a = r.pts[i]; dense.push(a);
        if (i === r.pts.length - 1) break;
        const b = r.pts[i + 1], n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12);
        for (let k = 1; k < n; k++) dense.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      }
      let cur = [];
      const flush = () => { if (cur.length > 1) out.push({ pts: cur, cls: r.cls, bb: bboxOf(cur) }); cur = []; };
      for (const p of dense) {
        if (hs.some(q => Math.abs(q[0] - p[0]) < d && Math.abs(q[1] - p[1]) < d && Math.hypot(q[0] - p[0], q[1] - p[1]) < d)) cur.push(p); else flush();
      }
      flush();
    }
    return out;
  }

  // ---------------------------------------------------------------- SVG-Helfer
  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  const f1 = v => Math.round(v * 10) / 10;
  const dLine = pts => pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  const dPoly = rings => rings.map(r => dLine(r) + 'Z').join('');
  const hit = (bb, v) => !(bb[2] < v[0] || bb[0] > v[2] || bb[3] < v[1] || bb[1] > v[3]);

  const ROAD_W = { motorway: 2.0, trunk: 2.0, primary: 1.9, secondary: 1.8, tertiary: 1.6, primary_link: 1.2, secondary_link: 1.2,
    residential: 1.35, unclassified: 1.35, living_street: 1.2, pedestrian: 1.0, service: 0.7, track: 0.45, path: 0.3, footway: 0.3, cycleway: 0.3, steps: 0.3, bridleway: 0.3 };
  const MINOR = new Set(['track', 'path', 'footway', 'cycleway', 'steps', 'bridleway']);
  const FUSSWEG = new Set(['path', 'footway', 'cycleway', 'steps', 'pedestrian']), FELDWEG = new Set(['track', 'bridleway']);
  const AREA_FILL = { wald: '#dde3d9', wiese: '#ebeee6', acker: '#f1f0ea', hof: '#ebe8e2', wohn: '#e9e7e3', gewerbe: '#e5e3e0',
    friedhof: '#dfe4dd', wasser: '#cfdde8', sport: '#e4eadf' };

  // Zeichnet eine Karte. opt: {view:[x0,y0,x1,y1], wmm, hmm, sektionen:[...], farben:{id:farbe}, uebersicht:bool}
  function karte(opt, container) {
    const W = opt.wmm, H = opt.hmm;
    // Ausschnitt auf Seitenverhältnis bringen
    let [x0, y0, x1, y1] = opt.view;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let w = x1 - x0, h = y1 - y0;
    if (w / h > W / H) h = w * H / W; else w = h * W / H;
    x0 = cx - w / 2; x1 = cx + w / 2; y0 = cy - h / 2; y1 = cy + h / 2;
    const s = w / W; // Meter pro Millimeter Papier
    const u = mm => mm * s;
    const view = [x0 - u(10), y0 - u(10), x1 + u(10), y1 + u(10)];

    const svg = el('svg', { viewBox: `${x0} ${y0} ${w} ${h}`, width: W + 'mm', height: H + 'mm', class: 'karte' }, container);
    const defs = el('defs', {}, svg);
    const clipId = 'c' + Math.random().toString(36).slice(2);
    el('rect', { x: x0, y: y0, width: w, height: h }, el('clipPath', { id: clipId }, defs));
    const root = el('g', { 'clip-path': `url(#${clipId})` }, svg);
    el('rect', { x: x0, y: y0, width: w, height: h, fill: '#f3f2ef' }, root);

    // Geometrie passend zum Maßstab vereinfachen (hält die PDF klein)
    const tol = u(0.12);
    const S = pts => simp(pts, tol);
    const gruppe = (list, attrs, parent) => { // viele Linien gleicher Art als ein Pfad
      const byW = new Map();
      for (const it of list) { const k = it.w; if (!byW.has(k)) byW.set(k, ''); byW.set(k, byW.get(k) + dLine(S(it.pts))); }
      for (const [wd, d] of byW) el('path', Object.assign({ d, 'stroke-width': wd }, attrs), parent);
    };
    // Flächen (auf den Ausschnitt zugeschnitten)
    const gA = el('g', {}, root);
    const byFill = new Map();
    for (const a of areas) if (hit(a.bb, view)) {
      const d = a.rings.map(r => S(clipPoly(r, view))).filter(r => r.length > 2).map(r => dLine(r) + 'Z').join('');
      if (d) byFill.set(a.st, (byFill.get(a.st) || '') + d);
    }
    for (const st of ['acker', 'wiese', 'hof', 'wohn', 'gewerbe', 'sport', 'friedhof', 'wald', 'wasser']) if (byFill.get(st))
      el('path', { d: byFill.get(st), fill: AREA_FILL[st], 'fill-rule': 'evenodd' }, gA);
    // Gewässer
    gruppe(waters.filter(wv => hit(wv.bb, view)).map(wv => ({ pts: wv.pts, w: u(wv.cls === 'river' ? 1.2 : 0.45) })), { fill: 'none', stroke: '#b9cddd', 'stroke-linecap': 'round' }, root);
    // Großer Maßstab (Detailkarten, dichte Sektionen): echte Straßen- und Wegeflächen aus dem Kataster
    const genau = KAT && s < 4.5;
    if (genau) {
      const flaeche = (st, attrs) => {
        let d = '';
        for (const a of verkehr) if (a.st === st && hit(a.bb, view)) d += a.rings.map(r => S(clipPoly(r, view))).filter(r => r.length > 2).map(r => dLine(r) + 'Z').join('');
        if (d) el('path', Object.assign({ d, 'fill-rule': 'evenodd', 'stroke-linejoin': 'round' }, attrs), root);
      };
      flaeche('weg', { fill: '#f6f1e7', stroke: '#d9d0bf', 'stroke-width': u(0.1) });
      flaeche('platz', { fill: '#fbfaf7', stroke: '#c9c3b8', 'stroke-width': u(0.1) });
      flaeche('strasse', { fill: '#ffffff', stroke: '#b3aea6', 'stroke-width': u(0.18) });
    }
    // Gebäude (alle): Wohnhäuser dunkler als Garagen, Scheunen usw.
    const hl = new Set(); opt.sektionen.forEach(sk => sk.bldSet.forEach(b => hl.add(b)));
    if (!opt.uebersicht) opt.sektionen.forEach(sk => sk.wohnOhneNr.forEach(b => hl.add(b)));
    let dW = '', dN = '';
    for (const b of buildings) if (!hl.has(b) && hit(b.bb, view)) { const d = b.rings.map(r => dLine(S(r)) + 'Z').join(''); if (b.wohn || !KAT) dW += d; else dN += d; }
    el('path', { d: dN, fill: '#e2dfd9', stroke: '#cfcac2', 'stroke-width': u(0.08), 'fill-rule': 'evenodd' }, root);
    el('path', { d: dW, fill: '#cfcac2', stroke: '#b9b3aa', 'stroke-width': u(0.08), 'fill-rule': 'evenodd' }, root);
    // Straßen (alle): Fußwege gepunktet, Feld-/Waldwege gestrichelt, Straßen mit Rand
    const vis = roads.filter(r => hit(r.bb, view));
    const gR = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root);
    gruppe(vis.filter(r => FELDWEG.has(r.cls)).map(r => ({ pts: r.pts, w: u(0.4) })), { stroke: '#a9a296', 'stroke-dasharray': `${u(1.4)} ${u(0.8)}`, 'stroke-linecap': 'butt' }, gR);
    gruppe(vis.filter(r => FUSSWEG.has(r.cls)).map(r => ({ pts: r.pts, w: u(0.35) })), { stroke: s < 8 ? '#b4552d' : '#c2b9ab', 'stroke-dasharray': `${u(0.05)} ${u(0.6)}` }, gR);
    const major = vis.filter(r => !MINOR.has(r.cls)).sort((a, b) => (ROAD_W[a.cls] || 1) - (ROAD_W[b.cls] || 1));
    if (!genau) {
      gruppe(major.map(r => ({ pts: r.pts, w: u((ROAD_W[r.cls] || 1) + 0.45) })), { stroke: '#b3aea6' }, gR);
      gruppe(major.map(r => ({ pts: r.pts, w: u(ROAD_W[r.cls] || 1) })), { stroke: '#ffffff' }, gR);
    }

    // Schleier: Umgebung ausgrauen, Sektion bleibt klar
    // (reine Vektorgrafik: eine getönte Zone unter der Sektion, Umgebung bleibt grau)
    if (!opt.uebersicht) {
      const corr = Math.max(u(9), 45);
      for (const [breite, deck] of [[1, 0.35], [0.62, 0.45]]) {
        const mg = el('g', { opacity: deck, stroke: '#fff2c2', fill: '#fff2c2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root);
        for (const sk of opt.sektionen) {
          let d = ''; for (const r of sk.roads) d += dLine(S(r.pts));
          if (d) el('path', { d, fill: 'none', 'stroke-width': corr * breite }, mg);
          for (const a of sk.addr) el('circle', { cx: a.pt[0], cy: a.pt[1], r: corr * 0.55 * breite }, mg);
          for (const p of sk.places) el('circle', { cx: p.pt[0], cy: p.pt[1], r: corr * breite }, mg);
        }
      }
    }

    // Sektion: Straßen und Häuser hervorheben
    for (const sk of opt.sektionen) {
      const col = opt.farben[sk.id];
      const gS = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root);
      for (const r of (opt.uebersicht ? sk.roadsHaus : sk.roads)) el('path', { d: dLine(r.pts), stroke: opt.uebersicht ? '#ffffff' : '#2b2b2b', 'stroke-width': u(Math.max(ROAD_W[r.cls] || 1, opt.uebersicht ? 1.2 : 1.6) + (opt.uebersicht ? 0.9 : 0.7)) }, gS);
      for (const r of (opt.uebersicht ? sk.roadsHaus : sk.roads)) el('path', { d: dLine(r.pts), stroke: col.strasse, 'stroke-width': u(Math.max(ROAD_W[r.cls] || 1, opt.uebersicht ? 1.2 : 1.6)) }, gS);
      let dH = '';
      sk.bldSet.forEach(b => { dH += b.rings.map(r => dLine(r) + 'Z').join(''); });
      el('path', { d: dH, fill: col.haus, stroke: col.hausRand, 'stroke-width': u(0.15) }, root);
      // Häuser, die es laut Vorjahr nicht gibt, wieder grau (außer das Gebäude trägt noch eine andere Nummer)
      const bewohnt = new Set(sk.addr.filter(a => !a.weg && a.bld).map(a => a.bld));
      let dW = ''; for (const a of sk.addr) if (a.weg && a.bld && !bewohnt.has(a.bld)) dW += a.bld.rings.map(r => dLine(r) + 'Z').join('');
      if (dW) el('path', { d: dW, fill: '#d9d5ce', stroke: '#6b6b6b', 'stroke-width': u(0.2), 'stroke-dasharray': `${u(0.6)} ${u(0.4)}` }, root);
      if (!opt.uebersicht) { let dO = ''; sk.wohnOhneNr.forEach(b => { dO += b.rings.map(r => dLine(r) + 'Z').join(''); });
        if (dO) el('path', { d: dO, fill: '#fff3c4', stroke: '#d6336c', 'stroke-width': u(0.35), 'stroke-dasharray': `${u(0.8)} ${u(0.4)}` }, root); }
      if (opt.uebersicht) for (const a of sk.addr) { if (!a.weg) el('circle', { cx: a.pt[0], cy: a.pt[1], r: u(0.75), fill: col.strasse, stroke: '#ffffff', 'stroke-width': u(0.2) }, root); }
      else for (const a of sk.addr) if (!a.bld && !a.weg) el('circle', { cx: a.pt[0], cy: a.pt[1], r: u(0.9), fill: col.haus, stroke: col.hausRand, 'stroke-width': u(0.15) }, root);
      for (const p of sk.places) el('circle', { cx: p.pt[0], cy: p.pt[1], r: u(1.6), fill: col.strasse, stroke: '#2b2b2b', 'stroke-width': u(0.35) }, root);
    }

    // Beschriftung (mit Kollisionsprüfung: nichts wird übereinander geschrieben)
    const gL = el('g', { 'font-family': 'Segoe UI, Arial, sans-serif' }, root);
    const inView = p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1;
    const sekNamen = new Set(); opt.sektionen.forEach(sk => sk.strassen.forEach(st => sekNamen.add(st.name)));
    const belegt = [[x1 - u(16), y0, x1, y0 + u(16)], [x0, y1 - u(13), x0 + u(48), y1], [x1 - u(125), y1 - u(5), x1, y1]];
    const dropped = [];
    const frei = b => !belegt.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]));
    const boxOf = (n, pad) => { const r = n.getBBox(); pad = pad || 0; return [r.x - pad, r.y - pad, r.x + r.width + pad, r.y + r.height + pad]; };

    if (opt.uebersicht) {
      // Sektionsschilder: weichen einander aus, Linie zeigt auf die Sektion
      const lab = [];
      for (const sk of opt.sektionen) {
        const pts = sk.addr.map(a => a.pt).concat(sk.places.map(p => p.pt)); if (!pts.length) continue;
        const xs = pts.map(p => p[0]).sort((a, b) => a - b), ys = pts.map(p => p[1]).sort((a, b) => a - b);
        const c = [xs[xs.length >> 1], ys[ys.length >> 1]];
        lab.push({ sk, a: c, p: [c[0], c[1]] });
      }
      const bw = u(13), bh = u(7), gap = u(2);
      for (let it = 0; it < 400; it++) {
        for (const l of lab) { l.p[0] += (l.a[0] - l.p[0]) * 0.03; l.p[1] += (l.a[1] - l.p[1]) * 0.03; }
        for (let i = 0; i < lab.length; i++) for (let j = i + 1; j < lab.length; j++) {
          const A = lab[i].p, B = lab[j].p, dx = B[0] - A[0], dy = B[1] - A[1];
          const ox = bw + gap - Math.abs(dx), oy = bh + gap - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            if (ox < oy) { const m = (dx >= 0 ? 1 : -1) * ox / 2; A[0] -= m; B[0] += m; }
            else { const m = (dy >= 0 ? 1 : -1) * oy / 2; A[1] -= m; B[1] += m; }
          }
        }
      }
      for (const l of lab) {
        if (!inView(l.a)) continue;
        l.p[0] = Math.max(x0 + bw / 2 + u(2), Math.min(x1 - bw / 2 - u(16), l.p[0]));
        l.p[1] = Math.max(y0 + bh / 2 + u(2), Math.min(y1 - bh / 2 - u(7), l.p[1]));
        const col = opt.farben[l.sk.id], g = el('g', {}, gL);
        if (Math.hypot(l.p[0] - l.a[0], l.p[1] - l.a[1]) > u(4)) {
          el('line', { x1: l.a[0], y1: l.a[1], x2: l.p[0], y2: l.p[1], stroke: '#2b2b2b', 'stroke-width': u(0.35) }, g);
          el('circle', { cx: l.a[0], cy: l.a[1], r: u(0.9), fill: col.strasse, stroke: '#2b2b2b', 'stroke-width': u(0.3) }, g);
        }
        el('rect', { x: l.p[0] - bw / 2, y: l.p[1] - bh / 2, width: bw, height: bh, rx: u(1.6), fill: col.strasse, stroke: '#ffffff', 'stroke-width': u(0.6) }, g);
        const t = el('text', { x: l.p[0], y: l.p[1] + u(1.45), 'font-size': u(4), 'font-weight': 800, 'text-anchor': 'middle', fill: col.text }, g);
        t.textContent = l.sk.id;
        belegt.push([l.p[0] - bw / 2, l.p[1] - bh / 2, l.p[0] + bw / 2, l.p[1] + bh / 2]);
      }
    } else {
      // 1. Straßennamen der Sektion (haben Vorrang)
      for (const sk of opt.sektionen) for (const st of sk.strassen) {
        const fs = u(3.1);
        const gA = el('a', { href: st.link, target: '_blank' }, gL); // Klick auf den Namen öffnet OSM
        const ok = st.hl.length && pfadLabel(gA, st.name, st.hl, fs, '#1d1d1d', 700, u(0.9), 2, false);
        if (ok) continue;
        let pts = st.addr.map(a => a.pt).concat(st.place ? [st.place] : []).filter(inView);
        if (!pts.length) st.hl.forEach(r => r.pts.forEach(p => { if (inView(p)) pts.push(p); }));
        if (!pts.length) continue;
        const c = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
        const ds = [[0, -u(3.5)], [0, u(5.5)], [u(16), u(1)], [-u(16), u(1)], [0, -u(8)], [0, u(10)]];
        let gesetzt = false;
        for (const d of ds) if (halo(gA, st.name, [c[0] + d[0], c[1] + d[1]], fs, '#1d1d1d', 700, 'normal', u(0.9), false)) { gesetzt = true; break; }
        if (gesetzt) continue;
        // kein Platz für den Namen: Nummer aus der Legende im Kreis
        const ns = [[0, 0], [0, -u(4)], [u(4), 0], [-u(4), 0], [0, u(4)], [u(5), -u(5)], [-u(5), -u(5)], [u(5), u(5)], [-u(5), u(5)], [0, -u(8)], [0, u(8)]];
        let nb = false;
        for (const d of ns) if (nummerKreis(st.idx, [c[0] + d[0], c[1] + d[1]], false)) { nb = true; break; }
        if (!nb) nummerKreis(st.idx, c, true);
      }
      // 2. Hausnummern
      const fsN = u(s <= 3.5 ? 1.9 : s <= 6 ? 1.6 : 1.4);
      for (const sk of opt.sektionen) for (const a of sk.addr) if (inView(a.pt)) {
        const gA = el('a', { href: osmPunkt(a.pt), target: '_blank' }, gL); // Klick auf die Nummer öffnet das Haus in OSM
        if (a.bld) el('path', { d: a.bld.rings.map(r => dLine(r) + 'Z').join(''), fill: '#ffffff', 'fill-opacity': 0.001 }, gA); // ganze Hausfläche klickbar
        if (!halo(gA, a.weg ? '✕ ' + a.nr : a.nr, [a.pt[0], a.pt[1] + fsN * 0.35], fsN, a.weg ? '#6b6b6b' : '#3a2f00', 600, 'normal', u(0.45), false)) dropped.push(a);
      }
      // 3. Straßennamen der Umgebung (klein, grau, nur wo Platz ist)
      const byName = new Map();
      for (const r of major) if (r.name && !sekNamen.has(r.name)) { if (!byName.has(r.name)) byName.set(r.name, []); byName.get(r.name).push(r); }
      for (const [name, rs] of byName) pfadLabel(gL, name, rs, u(2.0), '#8d887f', 400, u(0.55), 1, false);
    }
    // Ortsnamen der Umgebung
    for (const p of places) if (inView(p.pt) && !sekNamen.has(p.name) && p.cls !== 'square') {
      const big = p.cls === 'village';
      halo(gL, p.name.replace(' bei Zollhaus Württemberg', ''), p.pt, u(big ? 3.2 : 2.1), big ? '#8a857c' : '#9a958c', big ? 600 : 400, 'italic', u(0.6), false);
    }
    // Nordpfeil + Maßstab
    const gD = el('g', { 'font-family': 'Segoe UI, Arial, sans-serif' }, svg);
    const nx = x1 - u(9), ny = y0 + u(9);
    el('circle', { cx: nx, cy: ny, r: u(5.5), fill: '#ffffff', 'fill-opacity': 0.9, stroke: '#9a958c', 'stroke-width': u(0.25) }, gD);
    el('path', { d: `M${nx} ${ny - u(4)}L${nx + u(2)} ${ny + u(2.2)}L${nx} ${ny + u(1.2)}L${nx - u(2)} ${ny + u(2.2)}Z`, fill: '#2b2b2b' }, gD);
    const nt = el('text', { x: nx, y: ny + u(4.6), 'font-size': u(2.2), 'text-anchor': 'middle', 'font-weight': 700, fill: '#2b2b2b' }, gD); nt.textContent = 'N';
    const nice = [25, 50, 100, 200, 250, 500, 1000, 2000];
    const len = nice.reduce((b, v) => (v / s <= 35 ? v : b), 25);
    const bx = x0 + u(6), by = y1 - u(6);
    el('rect', { x: bx - u(2), y: by - u(5.5), width: len + u(4), height: u(8), fill: '#ffffff', 'fill-opacity': 0.9, rx: u(1) }, gD);
    el('rect', { x: bx, y: by - u(1), width: len / 2, height: u(1.2), fill: '#2b2b2b' }, gD);
    el('rect', { x: bx + len / 2, y: by - u(1), width: len / 2, height: u(1.2), fill: '#ffffff', stroke: '#2b2b2b', 'stroke-width': u(0.2) }, gD);
    const lt = el('text', { x: bx, y: by - u(2), 'font-size': u(2.2), fill: '#2b2b2b' }, gD); lt.textContent = len >= 1000 ? (len / 1000) + ' km' : len + ' m';
    const at = el('text', { x: x1 - u(2), y: y1 - u(1.8), 'font-size': u(1.8), 'text-anchor': 'end', fill: '#7d786f' }, gD);
    at.textContent = 'Kartendaten © OpenStreetMap-Mitwirkende (ODbL) · Hauskoordinaten © LGL-BW (2026) dl-de/by-2-0';
    el('rect', { x: x0, y: y0, width: w, height: h, fill: 'none', stroke: '#9a958c', 'stroke-width': u(0.3) }, svg);

    // Beschriftungs-Helfer --------------------------------------------------
    // Text mit weißem Rand; pflicht=false: nur setzen, wenn der Platz frei ist
    function halo(g, text, pt, fs, color, weight, style, hw, pflicht) {
      const ts = [];
      for (const isHalo of [true, false]) {
        const t = el('text', { x: pt[0], y: pt[1], 'font-size': fs, 'font-weight': weight, 'font-style': style, 'text-anchor': 'middle', fill: color }, g);
        if (isHalo) { t.setAttribute('stroke', '#ffffff'); t.setAttribute('stroke-width', hw); t.setAttribute('stroke-linejoin', 'round'); t.setAttribute('fill', '#ffffff'); }
        t.textContent = text; ts.push(t);
      }
      const b = boxOf(ts[1], u(0.3));
      if (!pflicht && !frei(b)) { ts.forEach(t => t.remove()); return false; }
      belegt.push(b); return true;
    }
    function nummerKreis(nr, pt, pflicht) {
      const r = u(2.1), b = [pt[0] - r, pt[1] - r, pt[0] + r, pt[1] + r];
      if (!pflicht && !frei(b)) return false;
      const g = el('g', {}, gL);
      el('circle', { cx: pt[0], cy: pt[1], r, fill: '#1d1d1d', stroke: '#ffffff', 'stroke-width': u(0.5) }, g);
      const t = el('text', { x: pt[0], y: pt[1] + u(0.95), 'font-size': u(2.7), 'font-weight': 700, 'text-anchor': 'middle', fill: '#ffffff' }, g);
      t.textContent = nr;
      belegt.push(b); return true;
    }
    // Name entlang des längsten sichtbaren Straßenzugs; false, wenn kein Platz
    function pfadLabel(g, name, rs, fs, color, weight, hw, maxN, pflicht) {
      const chains = verkette(rs.map(r => r.pts));
      let best = null, bestLen = 0;
      for (const c of chains) {
        let cur = [];
        const flush = () => {
          if (cur.length > 1) for (const piece of knicke(glaetten(glaetten(cur)))) {
            const l = laenge(piece), sehne = Math.hypot(piece[piece.length - 1][0] - piece[0][0], piece[piece.length - 1][1] - piece[0][1]);
            if (l > sehne * 1.3) continue; // zu kurvig für Schrift
            if (l > bestLen) { bestLen = l; best = piece; }
          }
          cur = [];
        };
        for (const p of c) { if (p[0] > x0 + 2 * fs && p[0] < x1 - 2 * fs && p[1] > y0 + fs && p[1] < y1 - fs) cur.push(p); else flush(); }
        flush();
      }
      const tl = name.length * fs * (weight >= 700 ? 0.6 : 0.55);
      if (!best || bestLen < tl * 1.15) return false;
      let pts = glaetten(best);
      const pAt = f => { let rest = laenge(pts) * f; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (rest <= d) return pts[i - 1].map((v, j) => v + (pts[i][j] - v) * rest / d); rest -= d; } return pts[pts.length - 1]; };
      if (pAt(0.65)[0] < pAt(0.35)[0]) pts = pts.slice().reverse(); // Schrift nie auf dem Kopf
      const id = 'p' + Math.random().toString(36).slice(2);
      const pe = el('path', { id, d: dLine(pts), fill: 'none' }, defs);
      const PL = pe.getTotalLength();
      const glyphBoxen = (t, off) => { // kleine Kästchen entlang der Schrift statt eines großen Rechtecks
        const tl2 = t.getComputedTextLength() / 2, c = off * PL, bs = [], r = fs * 0.55;
        for (let d = -tl2; d <= tl2 + 0.01; d += fs * 0.7) { const q = pe.getPointAtLength(Math.max(0, Math.min(PL, c + d))); bs.push([q.x - r, q.y - r, q.x + r, q.y + r]); }
        return bs;
      };
      const mk = off => {
        const ts = [];
        for (const isHalo of [true, false]) {
          const t = el('text', { 'font-size': fs, 'font-weight': weight, fill: isHalo ? '#ffffff' : color, dy: fs * 0.35 }, g);
          if (isHalo) { t.setAttribute('stroke', '#ffffff'); t.setAttribute('stroke-width', hw); t.setAttribute('stroke-linejoin', 'round'); }
          const tp = el('textPath', { href: '#' + id, startOffset: (off * 100).toFixed(1) + '%', 'text-anchor': 'middle' }, t);
          tp.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + id);
          tp.textContent = name; ts.push(t);
        }
        return ts;
      };
      const n = Math.min(maxN, Math.max(1, Math.floor(bestLen / (tl * 3.2))));
      const rand = tl / 2 / bestLen + 0.02;
      let gesetzt = 0;
      for (let k = 0; k < n; k++) {
        const base = (k + 0.5) / n;
        const tries = [0, -0.1, 0.1, -0.2, 0.2, -0.3, 0.3, -0.4, 0.4].map(d => base + d / n).filter(v => v >= rand && v <= 1 - rand);
        for (const off of tries) {
          const ts = mk(off), bs = glyphBoxen(ts[1], off);
          if (bs.every(frei)) { belegt.push(...bs); gesetzt++; break; }
          ts.forEach(t => t.remove());
        }
      }
      if (!gesetzt && pflicht) { const ts = mk(0.5); belegt.push(...glyphBoxen(ts[1], 0.5)); gesetzt = 1; }
      return gesetzt > 0;
    }
    // Rahmen für Detailausschnitte nachträglich einzeichnen
    function rahmen(bb, text) {
      const g = el('g', {}, svg);
      el('rect', { x: bb[0], y: bb[1], width: bb[2] - bb[0], height: bb[3] - bb[1], fill: 'none', stroke: '#1d1d1d', 'stroke-width': u(0.45), 'stroke-dasharray': `${u(2)} ${u(1.2)}`, rx: u(1) }, g);
      el('rect', { x: bb[0], y: bb[1], width: u(4 + text.length * 1.75), height: u(5.2), fill: '#1d1d1d', rx: u(1) }, g);
      const t = el('text', { x: bb[0] + u(2), y: bb[1] + u(3.7), 'font-size': u(3), 'font-weight': 700, fill: '#ffffff', 'font-family': 'Segoe UI, Arial, sans-serif' }, g);
      t.textContent = text;
    }
    return { svg, dropped, s, rahmen, view: [x0, y0, x1, y1] };
  }
  function simp(p, tol) { // Douglas-Peucker
    if (p.length < 3) return p;
    const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
    const stack = [[0, p.length - 1]], t2 = tol * tol;
    while (stack.length) {
      const [a, b] = stack.pop(); let md = -1, mi = -1;
      const ax = p[a][0], ay = p[a][1], dx = p[b][0] - ax, dy = p[b][1] - ay, L = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        let t = L ? ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
        const ex = ax + t * dx - p[i][0], ey = ay + t * dy - p[i][1], d = ex * ex + ey * ey;
        if (d > md) { md = d; mi = i; }
      }
      if (md > t2) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    return p.filter((_, i) => keep[i]);
  }
  function clipPoly(r, v) { // Sutherland-Hodgman an Rechteck v
    let out = r;
    const edges = [[0, v[0], 1], [0, v[2], -1], [1, v[1], 1], [1, v[3], -1]];
    for (const [ax, lim, sgn] of edges) {
      const inp = out; out = [];
      if (!inp.length) break;
      const inside = q => sgn > 0 ? q[ax] >= lim : q[ax] <= lim;
      for (let i = 0; i < inp.length; i++) {
        const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
        const ci = inside(cur), pi = inside(prev);
        if (ci !== pi) { const t = (lim - prev[ax]) / (cur[ax] - prev[ax]); out.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]); }
        if (ci) out.push(cur);
      }
    }
    return out;
  }
  function knicke(p, maxDeg) { // an scharfen Knicken teilen, damit Namen nicht um Ecken laufen
    maxDeg = maxDeg || 32;
    const out = []; let cur = [p[0]];
    for (let i = 1; i < p.length - 1; i++) {
      cur.push(p[i]);
      const a1 = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), a2 = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]);
      let d = Math.abs(a2 - a1) * 180 / Math.PI; if (d > 180) d = 360 - d;
      if (d > maxDeg) { out.push(cur); cur = [p[i]]; }
    }
    cur.push(p[p.length - 1]); out.push(cur);
    return out.filter(x => x.length > 1);
  }
  function laenge(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; }
  function verkette(lines) { // Wegstücke gleichen Namens zu langen Zügen verbinden
    const segs = lines.map(l => l.slice()); const out = [];
    const eq = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
    while (segs.length) {
      let c = segs.shift(), grown = true;
      while (grown) {
        grown = false;
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (eq(c[c.length - 1], s[0])) c = c.concat(s.slice(1));
          else if (eq(c[c.length - 1], s[s.length - 1])) c = c.concat(s.slice().reverse().slice(1));
          else if (eq(c[0], s[s.length - 1])) c = s.concat(c.slice(1));
          else if (eq(c[0], s[0])) c = s.slice().reverse().concat(c.slice(1));
          else continue;
          segs.splice(i, 1); grown = true; break;
        }
      }
      out.push(c);
    }
    return out;
  }
  function glaetten(p) { // gleitender Mittelwert, damit Schrift nicht zackig läuft
    if (p.length < 4) return p;
    const out = [p[0]];
    for (let i = 1; i < p.length - 1; i++) out.push([(p[i - 1][0] + 2 * p[i][0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * p[i][1] + p[i + 1][1]) / 4]);
    out.push(p[p.length - 1]);
    return out;
  }

  // ---------------------------------------------------------------- Farben
  const GELB = { strasse: '#ffcc00', haus: '#ffe066', hausRand: '#a07c00', text: '#1d1d1d' };
  const PALETTE = ['#e4572e', '#17a398', '#3b6fd6', '#f2a516', '#8e44ad', '#d6336c', '#2a9d3f', '#8c5a2b', '#0f7c99', '#6c757d'];
  function uebersichtsFarben(list) {
    const f = {};
    list.forEach((sk, i) => { const c = PALETTE[i % PALETTE.length]; f[sk.id] = { strasse: c, haus: c + '99', hausRand: c, text: '#ffffff' }; });
    return f;
  }

  // ---------------------------------------------------------------- Seiten
  function h(tag, cls, html, parent) { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; if (parent) parent.appendChild(n); return n; }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const doc = document.getElementById('dokument');
  const ot = sk => sk.ortsteil;
  const view = (bb, padMm, mmW) => { const pad = Math.max((bb[2] - bb[0]), (bb[3] - bb[1])) * 0.06 + 60; return [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad]; };
  const teamFeld = sk => sk.team ? `<span class="team-wert">${esc(sk.team)}</span>` : '<span class="team-leer"></span>';

  function deckblatt() {
    const p = h('section', 'seite deckblatt', null, doc);
    const total = SEK.reduce((n, s) => n + s.anzahlHaeuser, 0), str = SEK.reduce((n, s) => n + s.strassen.length, 0), rollen = SEK.reduce((n, s) => n + s.rollen, 0);
    h('div', 'deck-band', `<div class="deck-sack"></div><div><div class="deck-titel">Gelbe Säcke austragen</div>
      <div class="deck-sub">Gemeinde Aichhalden · Ortsteile Aichhalden und Rötenberg</div>
      <div class="deck-stand">Stand ${esc(window.STAND)} · Hausnummern: amtliche Hauskoordinaten (LGL-BW), OpenStreetMap und alte Vereinslisten</div></div>`, p);
    h('div', 'deck-zahlen', `<div><b>${SEK.length}</b><span>Sektionen</span></div><div><b>${str}</b><span>Straßen</span></div><div><b>${total}</b><span>Häuser</span></div><div><b>${rollen}</b><span>Rollen (ca.)</span></div>`, p);
    h('h2', '', 'So funktioniert’s', p);
    h('ol', 'anleitung', `<li><b>Sektion übernehmen.</b> Jede Sektion ist ein Gebiet mit benachbarten Straßen. Tragt euch in der Tabelle unten ein.</li>
      <li><b>Karte ansehen.</b> Die Straßen der Sektion sind <span class="mark">gelb</span>, die Häuser gelb gefüllt und mit Hausnummer beschriftet. Alles Graue gehört nicht dazu.</li>
      <li><b>Haus für Haus abhaken.</b> Pro Haushalt eine Rolle Gelbe Säcke einwerfen und das Kästchen der Hausnummer ankreuzen. Steht „3 Hh.“ dabei, sind es 3 Haushalte. Mit ✕ markierte Häuser gab es${VORJAHR.name ? ` am ${VORJAHR.name}` : ' zuletzt'} nicht.</li>
      <li><b>Fehlende Häuser eintragen.</b> Häuser, die nicht in der Liste stehen, in die leeren Felder der Straße schreiben.</li>
      <li><b>Liste zurückgeben.</b> Die ausgefüllte Liste am Ende zurückgeben, damit die Liste für das nächste Jahr aktualisiert werden kann.</li>`, p);
    h('h2', '', 'Alle Sektionen', p);
    let rows = '';
    for (const sk of SEK) rows += `<tr><td><span class="badge">${sk.id}</span></td><td><b>${esc(sk.titel)}</b><div class="klein">${sk.strassen.map(s => esc(s.name)).join(', ')}</div></td>
      <td>${esc(ot(sk))}</td><td class="r">${sk.strassen.length}</td><td class="r"><b>${sk.anzahlHaeuser}</b></td><td class="r"><b>${sk.rollen}</b></td><td class="team">${sk.team ? esc(sk.team) : ''}</td></tr>`;
    h('table', 'sektionen', `<thead><tr><th>Sektion</th><th>Gebiet / Straßen</th><th>Ortsteil</th><th class="r">Straßen</th><th class="r">Häuser</th><th class="r">Rollen</th><th>Verantwortlich / Team</th></tr></thead><tbody>${rows}</tbody>`, p);
  }

  // Übersichtskarte eines Ortsteils; kern = Ausschnitt auf den dichten Ortskern
  function uebersicht(name, list, kern) {
    const p = h('section', 'seite kartenseite', null, doc);
    const hs = list.reduce((n, s) => n + s.anzahlHaeuser, 0);
    h('header', 'kopf', `<div class="kopf-links"><span class="badge gross grau">${name === 'Aichhalden' ? 'A' : 'R'}</span><div><div class="titel">Übersicht ${kern ? 'Ortskern ' : ''}${esc(name)}</div>
      <div class="sub">${kern ? 'Ausschnitt der Ortsmitte – die Sektionen im Detail' : `${list.length} Sektionen · ${hs} Häuser`}</div></div></div>`, p);
    let bb = null; list.forEach(sk => { if (sk.bb) bb = bboxOf([[sk.bb[0], sk.bb[1]], [sk.bb[2], sk.bb[3]]], bb); });
    const farben = uebersichtsFarben(list);
    const box = h('div', 'kartenrahmen', null, p);
    const k = karte({ view: kern || view(bb), wmm: 186, hmm: 205, sektionen: list, farben, uebersicht: true }, box);
    let leg = '';
    for (const sk of list) leg += `<div class="leg-sek"><span class="badge" style="background:${farben[sk.id].strasse};color:#fff">${sk.id}</span> ${esc(sk.titel)} <span class="klein">· ${sk.anzahlHaeuser} Häuser, ${sk.rollen} Rollen</span></div>`;
    h('div', 'legende-sektionen', leg, p);
    return k;
  }
  function kernAusschnitt(list) { // mittlere 76 % aller Häuser
    const pts = []; list.forEach(sk => sk.addr.forEach(a => pts.push(a.pt)));
    if (pts.length < 50) return null;
    const xs = pts.map(p => p[0]).sort((a, b) => a - b), ys = pts.map(p => p[1]).sort((a, b) => a - b);
    const q = (arr, f) => arr[Math.floor(arr.length * f)];
    return [q(xs, 0.12) - 120, q(ys, 0.12) - 120, q(xs, 0.88) + 120, q(ys, 0.88) + 120];
  }
  // Ausschnitte für Detailkarten: dort, wo Hausnummern keinen Platz hatten
  function detailFenster(pts, W, H, alle) { // alle = alle Häuser der Sektion (Dichteprüfung)
    const sd = 2.6, wM = W * sd, hM = H * sd, out = [];
    let rest = pts.slice();
    // nur für dichte Ortslagen: ein Ausschnitt lohnt sich erst ab 10 Häusern ohne Platz für die Nummer
    while (rest.length && out.length < 3) {
      let best = null, bestN = -1;
      for (const p of rest) {
        const n = rest.filter(q => Math.abs(q[0] - p[0]) < wM / 2 && Math.abs(q[1] - p[1]) < hM / 2).length;
        if (n > bestN) { bestN = n; best = p; }
      }
      if (bestN < 10) break;
      const inWin = rest.filter(q => Math.abs(q[0] - best[0]) < wM / 2 && Math.abs(q[1] - best[1]) < hM / 2);
      const bb = bboxOf(inWin);
      const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
      let w = Math.max(bb[2] - bb[0] + 100, (bb[3] - bb[1] + 100) * W / H, W * 1.7);
      w = Math.min(w, wM);
      const hh = w * H / W;
      const f = [cx - w / 2, cy - hh / 2, cx + w / 2, cy + hh / 2];
      // Außenbereich (wenige Häuser im Ausschnitt): keine Detailkarte nötig
      if (alle.filter(q => q[0] > f[0] && q[0] < f[2] && q[1] > f[1] && q[1] < f[3]).length >= 25) out.push(f);
      rest = rest.filter(q => !(q[0] > f[0] && q[0] < f[2] && q[1] > f[1] && q[1] < f[3]));
    }
    return out;
  }
  function detailSeite(sk, f, i, n) {
    const p = h('section', 'seite kartenseite', null, doc);
    const nr = n > 1 ? ` ${i + 1}` : '';
    h('header', 'kopf', `<div class="kopf-links"><span class="badge gross">${sk.id}</span><div><div class="titel">${esc(sk.titel)} <span class="badge grau detail">Detail${nr}</span></div>
      <div class="sub">Vergrößerter Ausschnitt mit allen Hausnummern · Lage: gestrichelter Rahmen „Detail${nr}“ auf der Sektionskarte</div></div></div>`, p);
    const box = h('div', 'kartenrahmen', null, p);
    karte({ view: f, wmm: 186, hmm: 238, sektionen: [sk], farben: { [sk.id]: GELB } }, box);
  }

  function sektion(sk) {
    // Kartenseite
    const p = h('section', 'seite kartenseite', null, doc);
    h('header', 'kopf', `<div class="kopf-links"><span class="badge gross">${sk.id}</span><div><div class="titel">${esc(sk.titel)}</div>
      <div class="sub">Ortsteil ${esc(ot(sk))} · ${sk.strassen.length} Straßen · ${sk.anzahlHaeuser} Häuser · ca. ${sk.rollen} Rollen</div></div></div>
      <div class="teambox"><div class="team-label">Verantwortlich / Team</div>${teamFeld(sk)}</div>`, p);
    const legH = Math.max(41, Math.ceil(sk.strassen.length / 2) * 5.2 + 4);
    const kartenH = Math.min(226, 271 - 25 - 3 - legH - 2);
    const box = h('div', 'kartenrahmen', null, p);
    let k = null;
    if (sk.bb) k = karte({ view: view(sk.bb), wmm: 186, hmm: kartenH, sektionen: [sk], farben: { [sk.id]: GELB } }, box);
    else h('div', 'keine-karte', 'Für diese Sektion liegen keine Kartendaten vor.', box);
    let li = '';
    for (const st of sk.strassen) li += `<div class="leg-str"><span class="nr">${st.idx}</span><a class="name" href="${esc(st.link)}">${esc(st.name)}</a><span class="anz">${st.haeuser.length ? da(st) : '?'}</span></div>`;
    h('div', 'legende', `<div class="leg-symbole">
        <div><svg width="12mm" height="4mm"><line x1="1mm" y1="2mm" x2="11mm" y2="2mm" stroke="#2b2b2b" stroke-width="2.6mm" stroke-linecap="round"/><line x1="1mm" y1="2mm" x2="11mm" y2="2mm" stroke="#ffcc00" stroke-width="1.8mm" stroke-linecap="round"/></svg> Straße der Sektion</div>
        <div><svg width="12mm" height="4mm"><rect x="3mm" y="0.4mm" width="6mm" height="3.2mm" fill="#ffe066" stroke="#a07c00" stroke-width="0.3mm"/></svg> Haus zum Beliefern</div>
        <div><svg width="12mm" height="4mm"><rect x="3mm" y="0.4mm" width="6mm" height="3.2mm" fill="#fff3c4" stroke="#d6336c" stroke-width="0.35mm" stroke-dasharray="0.8mm 0.4mm"/></svg> Wohnhaus ohne Nr. – prüfen</div>
        <div><svg width="12mm" height="4mm"><rect x="3mm" y="0.4mm" width="6mm" height="3.2mm" fill="#cfcac2" stroke="#b9b3aa" stroke-width="0.3mm"/></svg> anderes Wohnhaus</div>
        <div><svg width="12mm" height="4mm"><rect x="3mm" y="0.4mm" width="6mm" height="3.2mm" fill="#e2dfd9" stroke="#cfcac2" stroke-width="0.3mm"/></svg> Garage, Scheune u. a.</div>
        <div><svg width="12mm" height="4mm"><line x1="1mm" y1="2mm" x2="11mm" y2="2mm" stroke="#b4552d" stroke-width="0.45mm" stroke-dasharray="0.05mm 0.9mm" stroke-linecap="round"/></svg> Fußweg</div>
        <div><svg width="12mm" height="4mm"><line x1="1mm" y1="2mm" x2="11mm" y2="2mm" stroke="#a9a296" stroke-width="0.5mm" stroke-dasharray="1.6mm 0.9mm"/></svg> Feld-/Waldweg</div>
        <div><svg width="12mm" height="4mm"><circle cx="6mm" cy="2mm" r="1.5mm" fill="#ffcc00" stroke="#2b2b2b" stroke-width="0.35mm"/></svg> Wohnplatz ohne Hausnummer</div>
      </div><div class="leg-strassen">${li}</div>`, p);

    // Detailkarten für dichte Bereiche
    if (k && k.dropped.length >= 4) {
      const fenster = detailFenster(k.dropped.map(a => a.pt), 186, 238, sk.addr.map(a => a.pt));
      fenster.forEach((f, i) => k.rahmen(f, fenster.length > 1 ? `Detail ${i + 1}` : 'Detail'));
      fenster.forEach((f, i) => detailSeite(sk, f, i, fenster.length));
    }

    // Listenseiten
    const l = h('section', 'liste', null, doc);
    h('header', 'listenkopf', `<span class="badge">${sk.id}</span><div class="titel">${esc(sk.titel)} – Hausnummern zum Abhaken</div>
      <div class="teambox klein-team"><span class="team-label">Team</span>${teamFeld(sk)}</div>`, l);
    h('div', 'hinweis', '☐ ankreuzen, wenn eingeworfen · <b>Hh.</b> = Anzahl Haushalte (Rollen) · ✕ = im Vorjahr kein Haus, sonst wieder eintragen · <span class="pr">?</span> = Hausnummer unsicher, bitte vor Ort prüfen · leere Felder: fehlende Häuser eintragen · am Bildschirm: Straße oder Hausnummer anklicken öffnet OpenStreetMap', l);
    for (const st of sk.strassen) {
      const b = h('div', 'strasse' + (st.haeuser.length > 40 ? ' lang' : ''), null, l);
      h('div', 'str-kopf', `<span class="nr">${st.idx}</span><a class="name" href="${esc(st.link)}">${esc(st.name)}</a><span class="anz">${st.haeuser.length ? da(st) + ' Häuser' : 'Hausnummern unbekannt – bitte eintragen'}</span>`, b);
      if (st.bemerkung) h('div', 'str-bem', esc(st.bemerkung), b);
      if (st.wohnOhneNr && st.wohnOhneNr.length) h('div', 'str-bem ohne-nr', `Wohngebäude ohne eigene Hausnummer bei Nr. ${st.wohnOhneNr.map(esc).join(', ')} (Karte: rosa umrandet) – prüfen, ob dort ein eigener Haushalt wohnt.`, b);
      let tiles = '';
      for (const hs of st.haeuser) {
        const hh = hs.rollen;
        tiles += `<a class="haus${/prüfen/.test(hs.hinweis || '') ? ' pruefen' : ''}${hs.weg ? ' weg' : ''}" href="${esc(hs.link || st.link)}"><span class="box">${hs.weg ? '✕' : ''}</span><span class="hnr">${esc(hs.nr)}</span>${/prüfen/.test(hs.hinweis || '') ? '<span class="pr" title="vor Ort prüfen">?</span>' : ''}${hh > 1 ? `<span class="hh">${hh} Hh.</span>` : ''}</a>`;
      }
      const leer = st.haeuser.length ? 3 : 8;
      for (let i = 0; i < leer; i++) tiles += '<div class="haus leer"><span class="box"></span><span class="linie"></span></div>';
      h('div', 'haeuser', tiles, b);
    }
    h('div', 'notizen', '<div class="notiz-titel">Notizen / Rückmeldung</div><div class="zeile"></div><div class="zeile"></div><div class="zeile"></div>', l);
  }

  // ---------------------------------------------------------------- Aufbau
  // Datenexport für die Handy-App (app/daten.json): alle Koordinaten als [lat, lon]
  function exportApp() {
    const r5 = v => Math.round(v * 1e5) / 1e5;
    const ll = pt => { const [la, lo] = LL(pt); return [r5(la), r5(lo)]; };
    const poly = pts => simp(pts, 0.6).map(ll);
    const out = { stand: window.STAND, sektionen: [] };
    for (const s of SEK) {
      const bb = s.bb ? [ll([s.bb[0], s.bb[3]]), ll([s.bb[2], s.bb[1]])] : null; // [[S, W], [N, O]]
      out.sektionen.push({
        id: s.id, titel: s.titel, ortsteil: s.ortsteil, team: s.team, bb,
        ohneNr: [...s.wohnOhneNr].map(b => poly(b.pts)),
        strassen: s.strassen.map(st => ({
          name: st.name, bemerkung: st.bemerkung, link: st.link, ohneNr: st.wohnOhneNr,
          ort: st.place ? ll(st.place) : null,
          linien: st.hl.map(r => simp(r.pts, 1.5).map(ll)),
          haeuser: st.haeuser.map(h => {
            const a = st.addr.find(x => x.nr === h.nr);
            return { nr: h.nr, hh: h.hh, hinweis: h.hinweis, ll: a ? ll(a.pt) : null, geb: a && a.bld ? poly(a.bld.pts) : null };
          })
        }))
      });
    }
    const pre = document.createElement('pre'); pre.id = 'export';
    pre.textContent = JSON.stringify(out);
    document.body.appendChild(pre);
  }

  if (MODUS.typ === 'export') {
    exportApp();
  } else if (MODUS.typ === 'gesamt') {
    deckblatt();
    for (const name of ['Aichhalden', 'Rötenberg']) {
      const list = SEK.filter(s => s.ortsteil === name); if (!list.length) continue;
      const k = uebersicht(name, list);
      if (name === 'Aichhalden') { const kern = kernAusschnitt(list); if (kern) { k.rahmen(kern, 'Ortskern'); uebersicht(name, list, kern); } }
    }
    SEK.forEach(sektion);
  } else {
    SEK.filter(s => s.id === MODUS.id).forEach(sektion);
  }
  window.KARTE_INTERN = { buildings, addrByKey, hkByKey, roads, inGemeinde, polyCentroid, inRings, RINGS_A, RINGS_R }; // für Prüfskripte
  document.body.setAttribute('data-fertig', '1');
})();
