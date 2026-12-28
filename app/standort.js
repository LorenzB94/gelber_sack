/* Live-Standort mit den anderen Teams teilen. Nur nach ausdrücklicher Freigabe, jederzeit abschaltbar.
 * Gespeichert wird nur der letzte Ort je Handy (raum/<Code>/standort/<Handy>), kein Verlauf. Ausschalten löscht ihn.
 * Browser melden den Ort nur, solange die App offen ist. Danach verschwindet der Punkt nach ALT Minuten bei den anderen. */
window.Standort = (function () {
  'use strict';
  const K_BIS = 'gelbesaecke:teilt-bis', K_WEG = 'gelbesaecke:standort-weg', STUNDEN = 12, ALT = 15;
  let G = null, zuletzt = null, gesendet = 0, gesendetOrt = null, laeuft = Promise.resolve(), empfang = false;
  const lies = k => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
  const merke = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* egal */ } };
  let bis = lies(K_BIS);
  const teilt = () => bis > Date.now();
  const pfad = () => `standort/${G.handy}`;

  /** Neuer Ort vom GPS. Gesendet wird höchstens alle 15 Sekunden, im Stand jede Minute */
  function melde(ll, genau) { zuletzt = { ll, genau }; empfang = true; sende(); }
  function sende() {
    if (!teilt() || !zuletzt || !empfang || !Stand.bereit) return;
    const alt = Date.now() - gesendet, { ll, genau } = zuletzt;
    if (alt < 15000 || (alt < 60000 && gesendetOrt && G.meter(ll, gesendetOrt) < 10)) return;
    gesendet = Date.now(); gesendetOrt = ll;
    const wert = { la: +ll[0].toFixed(5), lo: +ll[1].toFixed(5), g: Math.round(genau) || 0, t: gesendet, v: G.ich() };
    laeuft = laeuft.then(() => teilt() ? Stand.sofort({ [pfad()]: wert }) : '').then(erg => {
      if (erg === 'nein' && teilt()) { aus(); G.toast('Standort teilen geht erst, wenn der Chef die neuen Datenbank-Regeln veröffentlicht hat.', 7000); }
    });
  }
  function loesche() {
    laeuft = laeuft.then(() => !teilt() && lies(K_WEG) ? Stand.sofort({ [pfad()]: null }) : 'netz').then(erg => { if (erg !== 'netz') merke(K_WEG, 0); });
  }
  function an() {
    bis = Date.now() + STUNDEN * 3600000; merke(K_BIS, bis); merke(K_WEG, 1); // bleibt gemerkt, bis der Ort wirklich gelöscht ist
    gesendet = 0; gesendetOrt = null; G.pruefeOrtung(); G.zeigeMich(); sende(); zeichne();
  }
  function aus() { bis = 0; merke(K_BIS, 0); G.pruefeOrtung(); loesche(); zeichne(); }

  function umschalten() {
    if (teilt()) { aus(); G.toast('Standort wird nicht mehr geteilt', 3000); return; }
    if (!navigator.geolocation) { G.toast('Standort wird von diesem Gerät nicht unterstützt'); return; }
    if (G.beendet()) { G.toast('Die Austragung ist beendet'); return; }
    if (!G.ich()) { G.toast('Bitte zuerst bei „Dieses Handy“ dein Team einstellen', 4000); return; }
    G.dialog(`<h2>📍 Standort teilen?</h2>
      <p>Alle, die den Link vom Verein haben, sehen dann auf der Karte, wo <b>${G.esc(G.teamName(G.ich()))}</b> gerade ist.</p>
      <p>Es wird nur der letzte Ort gespeichert, kein Weg. Du kannst es jederzeit ausschalten, spätestens nach ${STUNDEN} Stunden geht es von selbst aus.</p>
      <p>Die App muss dafür offen sein. Bei gesperrtem Handy bleibt der letzte Ort höchstens ${ALT} Minuten sichtbar.</p>
      <div class="reihe"><button class="knopf" data-zu>Nicht teilen</button><button class="knopf voll" id="o-ja">Freigeben</button></div>`);
    G.$('o-ja').onclick = () => { G.dialogZu(); an(); };
  }

  /** Andere Handys mit frischem Ort: [{ id, ll, t, name }] */
  function andere() {
    const s = Stand.hole('standort') || {};
    return Object.keys(s).filter(id => id !== G.handy && Date.now() - s[id].t < ALT * 60000)
      .map(id => ({ id, ll: [+s[id].la, +s[id].lo], t: s[id].t, name: G.teamName(s[id].v) || 'Unbekannt' })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
  function zeichne() {
    const $ = G.$, t = teilt(), l = andere();
    $('o-schalter').hidden = !Stand.gemeinsam || !!G.beendet(); $('o-schalter').setAttribute('aria-checked', t);
    $('o-info').textContent = t ? 'An – die anderen sehen, wo du bist' : 'Aus – niemand sieht dich';
    $('wo').hidden = !l.length;
    const html = l.map(x => `<button class="lad-zeile" data-ort="${G.esc(x.id)}"><span class="lad-name">${G.esc(x.name)}<br><span class="klein">${G.esc(G.ortText(x.ll))} · ${G.vor(x.t)}</span></span><span aria-hidden="true">📍</span></button>`).join('');
    if ($('wo-liste').innerHTML !== html) $('wo-liste').innerHTML = html;
  }

  return { umschalten, aus, melde, andere, zeichne, get teilt() { return teilt(); },
    /** Ortung meldet einen Fehler: den alten Ort nicht weiter als frisch senden */
    gestoert() { empfang = false; },
    start(helfer) {
      G = helfer;
      G.$('o-schalter').onclick = umschalten;
      G.$('wo-liste').onclick = e => { const b = e.target.closest('[data-ort]'), x = b && andere().find(a => a.id === b.dataset.ort); if (x) G.zeigeOrt(x.ll); };
      setInterval(() => {
        if (bis && (!teilt() || G.beendet())) aus();
        if (!teilt() && lies(K_WEG) && Stand.bereit) loesche();
        if (!document.hidden) sende();
      }, 20000);
    } };
})();
