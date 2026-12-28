/* Karte mit zwei Fingern drehen (Leaflet kann das von Haus aus nicht)
 * Der Kartenbehälter wird per CSS gedreht und dafür zum Quadrat vergrößert, damit keine Ecken leer bleiben.
 * Fingerpositionen werden zurückgerechnet, damit Antippen, Schieben und Zoomen gedreht genauso funktionieren.
 * Beschriftungen drehen sich über --gegen zurück und bleiben waagerecht. */
window.Drehen = (function () {
  'use strict';
  const AB = 12, NORD = 8; // Grad: so weit drehen, bis die Karte mitgeht (sonst dreht sie beim Zoomen), und so nah rastet Norden ein
  const norm = w => ((w + 180) % 360 + 360) % 360 - 180;

  for (const [klasse, name, el] of [[L.Tooltip, '_setPosition', '_container'], [L.Marker, '_setPos', '_icon']]) {
    const alt = klasse.prototype[name];
    klasse.prototype[name] = function (p) { alt.call(this, p); const e = this[el]; if (e && e.style.transform) e.style.transform += ' rotate(var(--gegen, 0deg))'; };
  }

  /** beiDrehung(winkel) läuft bei jeder Drehung, fertig() danach */
  return function (karte, box, beiDrehung, fertig) {
    const el = karte.getContainer(), rahmen = document.createElement('div');
    let winkel = 0, geste = null;
    // Zoomknöpfe und Quellenangabe drehen sich nicht mit
    rahmen.className = 'karten-rahmen leaflet-container leaflet-touch'; rahmen.appendChild(karte._controlContainer); el.after(rahmen);

    const dreh = (p, grad) => { const r = grad * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return L.point(p.x * c - p.y * s, p.x * s + p.y * c); };
    const zuKarte = p => dreh(p, -winkel), zuSchirm = p => dreh(p, winkel);

    function passeGroesse() {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      const s = Math.ceil(Math.hypot(w, h)), st = el.style;
      if (winkel) { st.width = st.height = s + 'px'; st.left = (w - s) / 2 + 'px'; st.top = (h - s) / 2 + 'px'; st.right = st.bottom = 'auto'; }
      else st.width = st.height = st.left = st.top = st.right = st.bottom = '';
      karte.invalidateSize({ animate: false });
    }
    function dreheAuf(w) {
      winkel = norm(w); el.style.transform = winkel ? `rotate(${winkel}deg)` : ''; el.style.setProperty('--gegen', -winkel + 'deg');
      beiDrehung(winkel);
    }
    function setze(w) { if (norm(w) === winkel) return; dreheAuf(w); passeGroesse(); fertig(); }

    karte.mouseEventToContainerPoint = e => {
      const r = box.getBoundingClientRect(), p = zuKarte(L.point(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2));
      return p.add([el.clientWidth / 2, el.clientHeight / 2]);
    };
    const zieher = karte.dragging._draggable;
    zieher.on('predrag', () => {
      if (!winkel) return;
      const d = zieher._newPos.subtract(zieher._startPos), k = zieher._parentScale; // Leaflet teilt durch die Größe des gedrehten Rechtecks
      zieher._newPos = zieher._startPos.add(zuKarte(L.point(d.x * k.x, d.y * k.y)));
    });
    const zoomGerade = karte.getBoundsZoom;
    karte.getBoundsZoom = function (grenzen, innen, rand) {
      if (!winkel) return zoomGerade.call(karte, grenzen, innen, rand);
      const b = L.latLngBounds(grenzen), z = karte.getZoom(), g = L.bounds(karte.project(b.getNorthWest(), z), karte.project(b.getSouthEast(), z)).getSize();
      const r = winkel * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), p = L.point(rand || [0, 0]), snap = karte.options.zoomSnap || 0.01;
      const f = Math.min((box.clientWidth - p.x) / (g.x * c + g.y * s), (box.clientHeight - p.y) / (g.x * s + g.y * c));
      return Math.max(karte.getMinZoom(), Math.min(karte.getMaxZoom(), Math.floor(karte.getScaleZoom(f, z) / snap + 0.01) * snap));
    };

    // Zwei Finger. In der Capture-Phase, also immer vor Leaflets eigenem Zoomen
    const finger = e => { const t = [...e.touches].filter(x => el.contains(x.target)); return t.length === 2 && e.touches.length === 2 ? t : null; };
    const richtung = t => Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX) * 180 / Math.PI;
    box.addEventListener('touchstart', e => { const t = finger(e); if (t) geste = { a: richtung(t), w: winkel, an: false }; }, { capture: true, passive: true });
    box.addEventListener('touchmove', e => {
      const t = geste && finger(e); if (!t) return;
      const d = norm(richtung(t) - geste.a);
      if (geste.an) { dreheAuf(geste.w + d); return; }
      if (Math.abs(d) < AB) return;
      geste.an = true; geste.a += d; // ab hier mitdrehen, ohne Sprung
      if (!winkel) { dreheAuf(0.01); passeGroesse(); if (karte.touchZoom) karte.touchZoom._centerPoint = karte.getSize().divideBy(2); }
    }, { capture: true, passive: true });
    const ende = () => {
      if (!geste) return; const an = geste.an; geste = null; if (!an) return;
      if (Math.abs(winkel) < NORD) dreheAuf(0);
      setTimeout(() => { if (geste) return; passeGroesse(); fertig(); }, 350); // erst wenn das Zoomen ausgelaufen ist
    };
    box.addEventListener('touchend', ende, { capture: true, passive: true });
    box.addEventListener('touchcancel', ende, { capture: true, passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => { if (winkel && !geste) passeGroesse(); }).observe(box);

    return { setze, zuKarte, zuSchirm };
  };
})();
