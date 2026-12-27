/* Gelbe Säcke austragen – Handy-App
 * Daten: daten.json (wird von tools/pdf-erzeugen.ps1 aus den Sektionsdokumenten erzeugt)
 * Fortschritt: nur auf diesem Gerät (localStorage), getrennt nach Jahr und Sektion
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const JAHR = new Date().getFullYear();
  const GELB = '#ffcc00', GRUEN = '#1f9d55';

  let DATEN = null, SEK = null, karte = null, schicht = null, standort = null, standortWatch = null;
  const haeuserAufKarte = new Map(); // key -> { form, h, st }
  let blattKey = null;

  // ------------------------------------------------------------ Speicher (pro Gerät)
  const speicherKey = id => `gelbesaecke:${JAHR}:${id}`;
  function lade(id) {
    try { const v = JSON.parse(localStorage.getItem(speicherKey(id)) || 'null'); if (v && v.done) return v; } catch (e) { /* kein Speicher */ }
    return { done: {}, notiz: '' };
  }
  function speichere(id, v) { try { localStorage.setItem(speicherKey(id), JSON.stringify(v)); } catch (e) { toast('Speichern auf diesem Gerät nicht möglich'); } }
  let stand = { done: {}, notiz: '' };
  const hausKey = (st, h) => st.name + '|' + h.nr;
  const istErledigt = k => !!stand.done[k];

  function zaehle(sek, v) {
    let n = 0, ok = 0;
    for (const st of sek.strassen) for (const h of st.haeuser) { n++; if (v.done[hausKey(st, h)]) ok++; }
    return { n, ok };
  }

  // ------------------------------------------------------------ Start
  fetch('daten.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { DATEN = d; $('laden').hidden = true; route(); })
    .catch(() => { $('laden').textContent = 'Daten konnten nicht geladen werden. Bitte Internetverbindung prüfen und neu laden.'; });
  addEventListener('hashchange', route);

  function route() {
    if (!DATEN) return;
    const id = decodeURIComponent(location.hash.slice(1));
    const sek = DATEN.sektionen.find(s => s.id === id);
    if (sek) oeffneSektion(sek); else zeigeStart();
  }

  function zeigeStart() {
    SEK = null; schliesseBlatt(); stoppeStandort();
    $('sektion').hidden = true; $('start').hidden = false;
    document.title = 'Gelbe Säcke austragen';
    let html = '';
    for (const ot of ['Aichhalden', 'Rötenberg']) {
      const liste = DATEN.sektionen.filter(s => s.ortsteil === ot); if (!liste.length) continue;
      html += `<div class="ortsteil">Ortsteil ${esc(ot)}</div>`;
      for (const s of liste) {
        const z = zaehle(s, lade(s.id)), pz = z.n ? Math.round(z.ok / z.n * 100) : 0;
        html += `<button class="sek-karte" data-id="${esc(s.id)}"><span class="badge">${esc(s.id)}</span>
          <span class="mitte"><span class="name">${esc(s.titel)}</span><br>
          <span class="klein">${z.ok ? `${z.ok} von ${z.n} Häusern erledigt` : `${z.n} Häuser`}${s.team ? ' · ' + esc(s.team) : ''}</span>
          ${z.ok ? `<div class="mini-balken"><div style="width:${pz}%"></div></div>` : ''}</span><span class="pfeil">›</span></button>`;
      }
    }
    $('sektionsliste').innerHTML = html;
    $('stand').textContent = `Datenstand ${DATEN.stand} · Karte © OpenStreetMap-Mitwirkende · Hauskoordinaten © LGL-BW, dl-de/by-2-0`;
  }
  $('sektionsliste').addEventListener('click', e => { const b = e.target.closest('.sek-karte'); if (b) location.hash = b.dataset.id; });

  // ------------------------------------------------------------ Sektion
  function oeffneSektion(sek) {
    SEK = sek; stand = lade(sek.id);
    $('start').hidden = true; $('sektion').hidden = false;
    document.title = `${sek.id} ${sek.titel} – Gelbe Säcke`;
    $('s-titel').textContent = `${sek.id} · ${sek.titel}`;
    baueListe(); baueKarte(); zeigeTab('karte'); aktualisiereFortschritt();
  }
  $('zurueck').addEventListener('click', () => { location.hash = ''; });

  function aktualisiereFortschritt() {
    const z = zaehle(SEK, stand);
    $('s-zahl').textContent = `${z.ok} / ${z.n}`;
    $('s-balken').style.width = (z.n ? z.ok / z.n * 100 : 0) + '%';
  }

  function zeigeTab(t) {
    $('tab-karte').setAttribute('aria-selected', t === 'karte'); $('tab-liste').setAttribute('aria-selected', t === 'liste');
    $('karte-box').hidden = t !== 'karte'; $('liste').hidden = t !== 'liste';
    if (t === 'karte' && karte) setTimeout(() => karte.invalidateSize(), 0);
  }
  $('tab-karte').addEventListener('click', () => zeigeTab('karte'));
  $('tab-liste').addEventListener('click', () => { schliesseBlatt(); zeigeTab('liste'); });

  // ------------------------------------------------------------ Liste
  function baueListe() {
    let html = '';
    SEK.strassen.forEach((st, si) => {
      const z = st.haeuser.filter(h => istErledigt(hausKey(st, h))).length;
      html += `<div class="strasse" data-si="${si}">
        <div class="str-kopf"><button class="n" data-karte="${si}">${esc(st.name)}</button>
          <span class="z${z && z === st.haeuser.length ? ' fertig' : ''}" id="z-${si}">${st.haeuser.length ? `${z}/${st.haeuser.length}` : 'Nummern unbekannt'}</span>
          <a href="${esc(st.link)}" target="_blank" rel="noopener">OSM ↗</a></div>`;
      if (st.bemerkung) html += `<div class="str-bem">${esc(st.bemerkung)}</div>`;
      if (st.ohneNr && st.ohneNr.length) html += `<div class="str-bem warn">Wohngebäude ohne eigene Hausnummer bei Nr. ${esc(st.ohneNr.join(', '))} (Karte: rosa umrandet) – prüfen, ob dort jemand wohnt.</div>`;
      html += '<div class="haeuser">';
      st.haeuser.forEach((h, hi) => {
        const k = hausKey(st, h), hh = parseInt(h.hh, 10);
        html += `<div class="haus${istErledigt(k) ? ' ok' : ''}" id="h-${si}-${hi}">
          <button class="ck" data-ck="${si}-${hi}" aria-label="${esc(st.name + ' ' + h.nr)} abhaken"><span>${istErledigt(k) ? '✓' : ''}</span></button>
          <button class="nr" data-info="${si}-${hi}">${esc(h.nr)}${hh > 1 ? `<span class="hh">${hh} Hh.</span>` : ''}${/prüfen/.test(h.hinweis || '') ? '<span class="pr">?</span>' : ''}</button></div>`;
      });
      html += '</div></div>';
    });
    html += `<div class="notiz"><h3>Notizen und fehlende Häuser</h3>
      <p>Häuser, die nicht in der Liste stehen, oder Hinweise für den Verein hier eintragen.</p>
      <textarea id="notiz" placeholder="z. B. Hauptstraße 14/1 fehlt, 2 Haushalte"></textarea>
      <div class="reihe"><button class="knopf voll" id="teilen1">Rückmeldung senden</button></div></div>`;
    $('liste').innerHTML = html;
    $('notiz').value = stand.notiz || '';
    $('notiz').addEventListener('input', e => { stand.notiz = e.target.value; speichere(SEK.id, stand); });
    $('teilen1').addEventListener('click', teilen);
  }
  $('liste').addEventListener('click', e => {
    const ck = e.target.closest('[data-ck]'), info = e.target.closest('[data-info]'), ka = e.target.closest('[data-karte]');
    if (ck) { const [si, hi] = ck.dataset.ck.split('-').map(Number); umschalten(SEK.strassen[si], SEK.strassen[si].haeuser[hi]); }
    else if (info) { const [si, hi] = info.dataset.info.split('-').map(Number); zeigeHausAufKarte(SEK.strassen[si], SEK.strassen[si].haeuser[hi]); }
    else if (ka) { zeigeStrasseAufKarte(SEK.strassen[+ka.dataset.karte]); }
  });

  function umschalten(st, h) {
    const k = hausKey(st, h);
    if (stand.done[k]) delete stand.done[k]; else stand.done[k] = Date.now();
    speichere(SEK.id, stand);
    const si = SEK.strassen.indexOf(st), hi = st.haeuser.indexOf(h), ok = istErledigt(k);
    const kachel = $(`h-${si}-${hi}`);
    if (kachel) { kachel.classList.toggle('ok', ok); kachel.querySelector('.ck span').textContent = ok ? '✓' : ''; }
    const zz = st.haeuser.filter(x => istErledigt(hausKey(st, x))).length, zel = $(`z-${si}`);
    if (zel && st.haeuser.length) { zel.textContent = `${zz}/${st.haeuser.length}`; zel.classList.toggle('fertig', zz === st.haeuser.length); }
    const m = haeuserAufKarte.get(k); if (m) stil(m, ok);
    if (blattKey === k) fuelleBlatt(st, h);
    aktualisiereFortschritt();
    if (navigator.vibrate) try { navigator.vibrate(ok ? 30 : 10); } catch (e) { /* egal */ }
  }

  // ------------------------------------------------------------ Karte
  function baueKarte() {
    if (!karte) {
      karte = L.map('karte', { zoomControl: true, attributionControl: true, maxZoom: 20, tap: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 20, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · Häuser © LGL-BW'
      }).addTo(karte);
      karte.on('zoomend', zoomKlassen);
      karte.on('click', schliesseBlatt);
    }
    if (schicht) schicht.remove();
    schicht = L.layerGroup().addTo(karte); haeuserAufKarte.clear();
    // Wohnhäuser ohne eigene Nummer (rosa)
    for (const p of SEK.ohneNr || []) L.polygon(p, { color: '#d6336c', weight: 2, dashArray: '5 4', fillColor: '#fff3c4', fillOpacity: 0.6, interactive: false }).addTo(schicht);
    // Straßen der Sektion
    for (const st of SEK.strassen) {
      for (const l of st.linien) {
        L.polyline(l, { color: '#1d1d1d', weight: 9, opacity: 0.85, lineCap: 'round', interactive: false }).addTo(schicht);
        L.polyline(l, { color: GELB, weight: 6, lineCap: 'round', interactive: false }).addTo(schicht);
      }
      const lang = st.linien.slice().sort((a, b) => b.length - a.length)[0];
      const mitte = lang ? lang[Math.floor(lang.length / 2)] : st.ort || (st.haeuser.find(h => h.ll) || {}).ll;
      if (mitte) L.tooltip({ permanent: true, direction: 'center', className: 'str-label', interactive: false }).setLatLng(mitte).setContent(esc(st.name)).addTo(schicht);
      if (st.ort) L.circleMarker(st.ort, { radius: 9, color: '#1d1d1d', weight: 2, fillColor: GELB, fillOpacity: 1 }).addTo(schicht)
        .on('click', ev => { L.DomEvent.stopPropagation(ev); zeigeOrtBlatt(st); });
    }
    // Häuser
    for (const st of SEK.strassen) for (const h of st.haeuser) {
      if (!h.ll) continue;
      const form = h.geb ? L.polygon(h.geb, { weight: 1.5 }) : L.circleMarker(h.ll, { radius: 8, weight: 2 });
      form.bindTooltip(esc(h.nr), { permanent: true, direction: 'center', className: 'hnr-label', interactive: false });
      form.on('click', ev => { L.DomEvent.stopPropagation(ev); zeigeBlatt(st, h); });
      form.addTo(schicht);
      const m = { form, h, st }; haeuserAufKarte.set(hausKey(st, h), m); stil(m, istErledigt(hausKey(st, h)));
    }
    ganzeSektion(); zoomKlassen();
  }
  function stil(m, ok) {
    m.form.setStyle({ color: ok ? '#0f5a30' : '#a07c00', fillColor: ok ? GRUEN : GELB, fillOpacity: ok ? 0.9 : 0.85 });
    const t = m.form.getTooltip(); if (t) { t.setContent(ok ? '✓ ' + esc(m.h.nr) : esc(m.h.nr)); const el = t.getElement(); if (el) el.classList.toggle('ok', ok); }
  }
  function zoomKlassen() {
    const z = karte.getZoom(), c = karte.getContainer();
    c.classList.toggle('z-klein', z < 17); c.classList.toggle('z-mini', z < 15);
  }
  function ganzeSektion() {
    const pts = [];
    for (const st of SEK.strassen) { st.haeuser.forEach(h => h.ll && pts.push(h.ll)); st.linien.forEach(l => pts.push(...l)); if (st.ort) pts.push(st.ort); }
    if (pts.length) karte.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 18 });
    else if (SEK.bb) karte.fitBounds(SEK.bb);
  }
  $('k-ganz').addEventListener('click', () => { schliesseBlatt(); ganzeSektion(); });

  function zeigeStrasseAufKarte(st) {
    zeigeTab('karte');
    const pts = []; st.haeuser.forEach(h => h.ll && pts.push(h.ll)); st.linien.forEach(l => pts.push(...l)); if (st.ort) pts.push(st.ort);
    setTimeout(() => { if (pts.length) karte.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 19 }); else toast('Für diese Straße gibt es keine Kartendaten'); }, 50);
  }
  function zeigeHausAufKarte(st, h) {
    zeigeTab('karte');
    setTimeout(() => { if (h.ll) karte.setView(h.ll, Math.max(karte.getZoom(), 18)); zeigeBlatt(st, h); }, 50);
  }

  // ------------------------------------------------------------ Haus-Blatt
  function routeLink(ll, name) {
    const ua = navigator.userAgent, q = `${ll[0]},${ll[1]}`;
    if (/iPhone|iPad|iPod|Macintosh/.test(ua) && 'ontouchend' in document) return `https://maps.apple.com/?daddr=${q}`;
    if (/Android/.test(ua)) return `geo:${q}?q=${q}(${encodeURIComponent(name)})`;
    return `https://www.openstreetmap.org/directions?route=%3B${q}#map=18/${q.replace(',', '/')}`;
  }
  function zeigeBlatt(st, h) { blattKey = hausKey(st, h); fuelleBlatt(st, h); $('blatt').hidden = false; }
  function fuelleBlatt(st, h) {
    const ok = istErledigt(hausKey(st, h)), hh = parseInt(h.hh, 10);
    $('b-adresse').textContent = `${st.name} ${h.nr}`;
    let info = hh > 1 ? `${hh} Haushalte – ${hh} Rollen einwerfen` : '1 Rolle einwerfen';
    if (/prüfen/.test(h.hinweis || '')) info += ` · <span class="warn">${esc(h.hinweis)}</span>`;
    else if (h.hinweis) info += ' · ' + esc(h.hinweis);
    if (st.bemerkung) info += `<br>${esc(st.bemerkung)}`;
    if (!h.ll) info += '<br>Lage nicht bekannt – Link zeigt die Straße.';
    $('b-info').innerHTML = info;
    const b = $('b-erledigt'); b.textContent = ok ? '✓ Eingeworfen – rückgängig' : 'Eingeworfen'; b.classList.toggle('ok', ok);
    b.onclick = () => umschalten(st, h);
    const ll = h.ll || st.ort;
    $('b-route').hidden = !ll; if (ll) $('b-route').href = routeLink(ll, `${st.name} ${h.nr}`);
    $('b-osm').href = h.ll ? `https://www.openstreetmap.org/?mlat=${h.ll[0]}&mlon=${h.ll[1]}#map=19/${h.ll[0]}/${h.ll[1]}` : st.link;
  }
  function zeigeOrtBlatt(st) {
    blattKey = null;
    $('b-adresse').textContent = st.name;
    $('b-info').innerHTML = esc(st.bemerkung || 'Wohnplatz ohne bekannte Hausnummern – Häuser in den Notizen eintragen.');
    const b = $('b-erledigt'); b.textContent = 'Zur Liste'; b.classList.remove('ok'); b.onclick = () => { schliesseBlatt(); zeigeTab('liste'); };
    $('b-route').hidden = false; $('b-route').href = routeLink(st.ort, st.name); $('b-osm').href = st.link;
    $('blatt').hidden = false;
  }
  function schliesseBlatt() { $('blatt').hidden = true; blattKey = null; }
  $('b-zu').addEventListener('click', schliesseBlatt);

  // ------------------------------------------------------------ Standort
  function stoppeStandort() {
    if (standortWatch != null) navigator.geolocation.clearWatch(standortWatch);
    standortWatch = null; if (standort) { standort.remove(); standort = null; } $('k-standort').classList.remove('aktiv');
  }
  $('k-standort').addEventListener('click', () => {
    if (standortWatch != null) { stoppeStandort(); return; }
    if (!navigator.geolocation) { toast('Standort wird von diesem Gerät nicht unterstützt'); return; }
    $('k-standort').classList.add('aktiv'); let erst = true;
    standortWatch = navigator.geolocation.watchPosition(p => {
      const ll = [p.coords.latitude, p.coords.longitude];
      if (!standort) standort = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="standort"></div>', iconSize: [18, 18] }), interactive: false }).addTo(karte);
      else standort.setLatLng(ll);
      if (erst) { karte.setView(ll, Math.max(karte.getZoom(), 17)); erst = false; }
    }, () => { toast('Standort nicht verfügbar – bitte Freigabe erlauben'); stoppeStandort(); }, { enableHighAccuracy: true, maximumAge: 5000 });
  });

  // ------------------------------------------------------------ Menü, Teilen, Zurücksetzen
  function dialog(html) { $('dialog-inhalt').innerHTML = html; $('dialog').hidden = false; }
  function dialogZu() { $('dialog').hidden = true; }
  $('dialog').addEventListener('click', e => { if (e.target === $('dialog') || e.target.closest('[data-zu]')) dialogZu(); });
  $('menue').addEventListener('click', () => {
    const z = zaehle(SEK, stand);
    dialog(`<h2>${esc(SEK.id)} · ${esc(SEK.titel)}</h2>
      <p>${z.ok} von ${z.n} Häusern erledigt${SEK.team ? ' · Team: ' + esc(SEK.team) : ''}</p>
      <button class="menue-punkt" id="m-teilen">Rückmeldung an den Verein senden</button>
      <button class="menue-punkt" id="m-hilfe">So funktioniert’s</button>
      <button class="menue-punkt rot" id="m-reset">Alle Häuser dieser Sektion zurücksetzen</button>
      <button class="menue-punkt" data-zu>Schließen</button>`);
    $('m-teilen').onclick = () => { dialogZu(); teilen(); };
    $('m-hilfe').onclick = hilfe;
    $('m-reset').onclick = () => {
      dialog(`<h2>Wirklich zurücksetzen?</h2><p>Alle Haken der Sektion ${esc(SEK.id)} auf diesem Handy werden gelöscht. Die Notizen bleiben.</p>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="m-ja">Zurücksetzen</button></div>`);
      $('m-ja').onclick = () => { stand.done = {}; speichere(SEK.id, stand); dialogZu(); oeffneSektion(SEK); toast('Zurückgesetzt'); };
    };
  });
  function hilfe() {
    dialog(`<h2>So funktioniert’s</h2>
      <p><b>Karte:</b> Gelb sind die Straßen und Häuser deiner Sektion. Haus antippen → „Eingeworfen“ drücken. Erledigte Häuser werden grün.</p>
      <p><b>Liste:</b> Kästchen links antippen = abhaken. Hausnummer antippen = Haus auf der Karte zeigen. Straßenname antippen = Straße auf der Karte zeigen.</p>
      <p><b>Navigation:</b> Im Haus-Fenster startet „Navigation starten“ die Navi-App des Handys.</p>
      <p><b>Rosa umrandet:</b> Wohnhaus ohne eigene Hausnummer – bitte prüfen, ob dort jemand wohnt.</p>
      <p><b>Speichern:</b> Die Haken bleiben auf diesem Handy gespeichert, auch ohne Internet. Am Ende „Rückmeldung senden“ antippen.</p>
      <button class="menue-punkt" data-zu>Schließen</button>`);
  }
  function rueckmeldungText() {
    const z = zaehle(SEK, stand), offen = [];
    for (const st of SEK.strassen) { const o = st.haeuser.filter(h => !istErledigt(hausKey(st, h))).map(h => h.nr); if (o.length) offen.push(`${st.name} ${o.join(', ')}`); }
    let t = `Gelbe Säcke ${JAHR} – Sektion ${SEK.id} ${SEK.titel}\nErledigt: ${z.ok} von ${z.n} Häusern (${z.n ? Math.round(z.ok / z.n * 100) : 0} %)`;
    t += offen.length ? `\n\nNoch offen:\n${offen.join('\n')}` : '\n\nAlle Häuser erledigt.';
    if ((stand.notiz || '').trim()) t += `\n\nNotizen:\n${stand.notiz.trim()}`;
    return t;
  }
  function teilen() {
    const text = rueckmeldungText();
    if (navigator.share) { navigator.share({ title: `Gelbe Säcke ${SEK.id}`, text }).catch(() => { /* abgebrochen */ }); return; }
    dialog(`<h2>Rückmeldung</h2><p>Text kopieren und per WhatsApp oder E-Mail an den Verein schicken.</p>
      <textarea id="r-text" style="width:100%;min-height:200px;font:15px/1.4 inherit;border:1px solid #e3dfd8;border-radius:8px;padding:10px" readonly></textarea>
      <div class="reihe"><button class="knopf voll" id="r-kopie">Kopieren</button><button class="knopf" data-zu>Schließen</button></div>`);
    $('r-text').value = text;
    $('r-kopie').onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Kopiert'), () => { $('r-text').select(); toast('Bitte markierten Text kopieren'); }); };
  }
  let toastTimer = null;
  function toast(t) {
    let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  // ------------------------------------------------------------ Offline-Betrieb
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Modus */ });
})();
