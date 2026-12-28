/* Gemeinsamer Stand aller Handys (Firebase Realtime Database über REST, ohne SDK)
 *
 * raum/<Zugangscode>/            wird live an alle Handys übertragen, enthält nur das laufende Jahr
 *   runde                          { id: Jahr, name: Datum, proRolle }
 *   teams/<id>                     { name, weg }
 *   stand/<Jahr>/<Sektion>/team    Team-Id
 *   stand/<Jahr>/<Sektion>/notiz   Text
 *   stand/<Jahr>/<Sektion>/haus/<Straße|Nr>  { r: Rollen, t: Zeit, v: Team }
 *   ladung/<Jahr>/<id>             { n: Rollen, an: Team, von: Team, t: Zeit, v: Team }  nur an = eingeladen, nur von = zurück ins Lager
 *   gespann/<Jahr>/<id>            { teams: { Team: true }, faktor }  in der Rangliste zusammengelegte Teams
 *   gesperrt                       Zeit, zu der der Chef auf Stopp gedrückt hat. Solange nimmt die Datenbank nur Chat und Live-Standort an
 *   chat/<Jahr>/<id>               { x: Text, t: Zeit, v: Team, h: Handy, o: { la, lo } }  o = angehängter Ort
 *   standort/<Handy>               { la, lo, g: Genauigkeit in m, t: Zeit, v: Team }  nur wer teilt, nur der letzte Ort
 *   beendet/<Jahr>                Zeit, zu der der Chef die Austragung beendet hat. Danach nimmt die Datenbank keine Haken mehr an
 * protokoll/<Zugangscode>/<Jahr>/<id>   { t, p: Pfad unter stand/<Jahr>, a: alt, n: neu, v: Team }
 * sicherung/<Zugangscode>/liste|daten|ladung/<id>   vor jedem Eingriff des Chefs angelegt
 * archiv/<Zugangscode>/<Jahr>      abgeschlossene Jahre, unveränderlich
 * nachweis                         { p, t }  Beleg des Master-Passworts, nur in derselben Änderung gültig, nie lesbar
 * Wer was darf, erzwingt die Datenbank selbst: tools/regeln-erzeugen.ps1
 *
 * Jede Änderung landet zuerst in einer Warteschlange auf dem Handy und wird gesendet, sobald Netz da ist.
 * Ohne eingetragene Datenbank (config.js) bleibt alles nur auf diesem Handy.
 */
window.Stand = (function () {
  'use strict';
  const DB = String((window.GS_CONFIG || {}).datenbank || '').trim().replace(/\/+$/, '');
  const gemeinsam = !!DB;
  const K_CODE = 'gelbesaecke:code';
  const lies = (k, sonst) => { try { const v = localStorage.getItem(k); return v == null ? sonst : JSON.parse(v); } catch (e) { return sonst; } };
  const schreib = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  let code = gemeinsam ? lies(K_CODE, '') : 'lokal';
  let basis = {}, warte = {}, sicht = {};      // Serverstand, noch nicht Gesendetes, beides zusammen
  let nr = 0, ereignisse = 0, strom = null, sendet = false, verbunden = false, abgelehnt = false;
  let melden = () => { }, codeFalsch = () => { }, verworfen = () => { };

  // ------------------------------------------------------------ Baum
  const teile = p => String(p).split('/').filter(Boolean);
  function setze(baum, pfad, wert) {
    const t = teile(pfad); if (!t.length) return wert && typeof wert === 'object' ? wert : {};
    let o = baum;
    for (let i = 0; i < t.length - 1; i++) {
      if (!o[t[i]] || typeof o[t[i]] !== 'object') { if (wert == null) return baum; o[t[i]] = {}; }
      o = o[t[i]];
    }
    if (wert == null) delete o[t[t.length - 1]]; else o[t[t.length - 1]] = wert;
    return baum;
  }
  function hole(pfad) { let o = sicht; for (const k of teile(pfad)) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; }
  function neuRechnen() {
    sicht = JSON.parse(JSON.stringify(basis));
    for (const p in warte) if (p[0] !== '/') sicht = setze(sicht, p, warte[p].w);
  }
  const kBasis = () => `gelbesaecke:basis:${code}`, kWarte = () => `gelbesaecke:warte:${code}`;
  function ladeLokal() {
    basis = lies(kBasis(), {}) || {}; warte = lies(kWarte(), {}) || {};
    for (const p in warte) nr = Math.max(nr, warte[p].n || 0);
    neuRechnen();
  }
  let sichernTimer = null;
  const sichereBasis = () => { clearTimeout(sichernTimer); sichernTimer = setTimeout(() => schreib(kBasis(), basis), 400); };

  // ------------------------------------------------------------ Schreiben
  /** aenderungen: { 'pfad/im/raum': wert | null }, mit führendem / ab der Wurzel der Datenbank (Protokoll).
   *  Liefert false, wenn das Handy nicht speichern kann. */
  function schreibe(aenderungen) {
    let ok;
    if (!gemeinsam) {
      for (const p in aenderungen) if (p[0] !== '/') basis = setze(basis, p, aenderungen[p]);
      ok = schreib(kBasis(), basis);
    } else {
      for (const p in aenderungen) warte[p] = { w: aenderungen[p], n: ++nr };
      ok = schreib(kWarte(), warte);
    }
    neuRechnen(); melden(); sende();
    return ok;
  }

  const url = pfad => `${DB}/raum/${encodeURIComponent(code)}${pfad || ''}.json`;
  function hol(u, opt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    return fetch(u, Object.assign({ signal: c.signal, cache: 'no-store' }, opt)).finally(() => clearTimeout(t));
  }

  const absolut = p => p[0] === '/' ? p.slice(1) : `raum/${code}/${p}`;
  const patch = paket => hol(`${DB}/.json?print=silent`, { method: 'PATCH', body: JSON.stringify(paket) });

  /** Während des Stopps bleibt alles außer dem Chat in der Warteschlange und geht erst danach raus */
  const sendbar = () => Object.keys(warte).filter(p => !basis.gesperrt || p.startsWith('chat/'));
  /** Hat der Chef gestoppt, ohne dass dieses Handy es schon weiß? Ohne Antwort lieber true, damit nichts verloren geht */
  async function istGesperrt() {
    try { const r = await hol(url('/gesperrt')); if (!r.ok) return true; const g = await r.json(); if (g) { basis = setze(basis, 'gesperrt', g); neuRechnen(); } return !!g; } catch (e) { return true; }
  }

  async function sende() {
    if (!gemeinsam || !code || sendet || abgelehnt || !sendbar().length) return;
    sendet = true; let weiter = false;
    const fuer = code;
    /** Liefert 'ok' | 'nein' (Datenbank lehnt ab) | 'spaeter' */
    const schicke = async pfade => {
      const paket = {}, werte = {}, nummern = {}, vorher = ereignisse;
      for (const p of pfade) { paket[absolut(p)] = werte[p] = warte[p].w; nummern[p] = warte[p].n; }
      const r = await patch(paket);
      if (fuer !== code) return 'spaeter';
      const nein = r.status === 400 || r.status === 401 || r.status === 403;
      if (!r.ok && !nein) return 'spaeter';
      if (nein && pfade.length > 1) return 'nein';
      if (nein && await codeGilt() !== true) return 'spaeter';
      if (nein && !pfade[0].startsWith('chat/') && await istGesperrt()) return 'spaeter';
      for (const p of pfade) {
        if (r.ok && p[0] !== '/' && ereignisse === vorher) basis = setze(basis, p, werte[p]); // sonst kommt der Wert über den Live-Strom
        if (warte[p] && warte[p].n === nummern[p]) delete warte[p];
      }
      schreib(kWarte(), warte); sichereBasis(); neuRechnen();
      return r.ok ? 'ok' : 'nein';
    };
    try {
      const alle = sendbar();
      let erg = await schicke(alle);
      if (erg === 'nein' && alle.length > 1 && await codeGilt() === true) {
        // Eine einzelne unzulässige Änderung (z. B. für ein schon abgeschlossenes Jahr) darf die übrigen nicht aufhalten
        let weg = 0; erg = 'ok';
        for (const p of alle) {
          if (!warte[p]) continue;
          const e = await schicke([p]);
          if (e === 'spaeter') { erg = e; break; }
          if (e === 'nein' && p[0] !== '/') weg++;
        }
        if (weg) verworfen(weg);
      } else if (erg === 'nein' && alle.length === 1 && alle[0][0] !== '/') verworfen(1);
      weiter = erg === 'ok' && sendbar().length > 0;
    } catch (e) { /* kein Netz: bleibt in der Warteschlange */ } finally { sendet = false; }
    melden(); if (weiter) sende();
  }
  setInterval(() => { sende(); if (gemeinsam && code && !abgelehnt && (!strom || strom.readyState === 2)) verbinde(); }, 10000);

  // ------------------------------------------------------------ Live-Strom
  function verbinde() {
    if (!gemeinsam || !code) return;
    if (strom) strom.close();
    const s = strom = new EventSource(url());
    const empfang = patch => e => {
      if (s !== strom) return;
      const m = JSON.parse(e.data); if (!m) return;
      ereignisse++; verbunden = true;
      if (patch) for (const k in m.data) basis = setze(basis, m.path + '/' + k, m.data[k]);
      else basis = setze(basis, m.path, m.data);
      const bereiche = new Set((patch ? Object.keys(m.data || {}).map(k => m.path + '/' + k) : [m.path]).map(p => teile(p)[0] || ''));
      sichereBasis(); neuRechnen(); melden(bereiche.size === 1 ? [...bereiche][0] : '');
    };
    s.addEventListener('put', empfang(false));
    s.addEventListener('patch', empfang(true));
    s.addEventListener('cancel', () => { if (s === strom) codeGilt(); });
    s.onopen = () => { if (s === strom) { verbunden = true; melden(); sende(); } };
    s.onerror = () => { if (s !== strom) return; verbunden = false; melden(); if (s.readyState === 2) codeGilt(); };
  }
  function ablehnen() { abgelehnt = true; verbunden = false; if (strom) strom.close(); codeFalsch(); }
  /** true = Code gilt, false = Code gilt nicht mehr (Zugangsseite erscheint), null = unklar */
  async function codeGilt() {
    try { const r = await hol(url('/runde')); if (r.status === 401 || r.status === 403) { ablehnen(); return false; } return r.ok ? true : null; } catch (e) { return null; }
  }
  addEventListener('online', () => { if (code && !abgelehnt) { verbinde(); sende(); } });
  addEventListener('offline', () => { verbunden = false; melden(); });
  // Handys kappen die Verbindung im Hintergrund, ohne es zu melden: beim Zurückkommen neu verbinden
  document.addEventListener('visibilitychange', () => { if (!document.hidden && code && !abgelehnt) { verbinde(); sende(); } });

  /** Ohne Warteschlange, für Werte, die später nichts mehr nützen (Live-Standort): 'ok' | 'nein' | 'netz' */
  async function sofort(aenderungen) {
    if (!gemeinsam || !code || abgelehnt) return 'netz';
    const paket = {}; for (const p in aenderungen) paket[absolut(p)] = aenderungen[p];
    try { const r = await patch(paket); return r.ok ? 'ok' : r.status === 400 || r.status === 401 || r.status === 403 ? 'nein' : 'netz'; } catch (e) { return 'netz'; }
  }

  /** Zugangscode prüfen und übernehmen: 'ok' | 'falsch' | 'netz' */
  async function setzeCode(neu) {
    neu = String(neu || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{6,60}$/.test(neu)) return 'falsch';
    try {
      const r = await hol(`${DB}/raum/${encodeURIComponent(neu)}/runde.json`);
      if (r.status === 401 || r.status === 403) return 'falsch';
      if (!r.ok) return 'netz';
    } catch (e) { return 'netz'; }
    clearTimeout(sichernTimer);
    code = neu; abgelehnt = false; schreib(K_CODE, code); ladeLokal(); verbinde(); sende(); melden();
    return 'ok';
  }

  // ------------------------------------------------------------ Chef (Master-Passwort)
  // Das Passwort wird nie gespeichert oder gesendet. Der daraus berechnete Nachweis geht mit jeder Chef-Änderung mit,
  // und die Datenbank lehnt die Änderung ohne gültigen Nachweis ab.
  const K_CHEF = 'gelbesaecke:chef';
  let nachweis = ''; try { nachweis = sessionStorage.getItem(K_CHEF) || ''; } catch (e) { /* egal */ }
  async function rechneNachweis(pw) {
    const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('gelbesaecke-chef'), iterations: 200000 }, k, 256);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  const beleg = p => ({ p, t: { '.sv': 'timestamp' } });
  /** 'ok' | 'falsch' | 'netz' */
  async function chefAnmelden(pw) {
    try {
      const n = await rechneNachweis(String(pw || '').trim());
      const r = await patch({ nachweis: beleg(n) });
      if (r.status === 401 || r.status === 403) return 'falsch';
      if (!r.ok) return 'netz';
      nachweis = n; try { sessionStorage.setItem(K_CHEF, n); } catch (e) { /* nur bis zum Neuladen */ }
      return 'ok';
    } catch (e) { return 'netz'; }
  }
  function chefAbmelden() { nachweis = ''; try { sessionStorage.removeItem(K_CHEF); } catch (e) { /* egal */ } }
  /** Alles oder nichts, sofort (keine Warteschlange). Pfade wie bei schreibe(). Wirft bei Fehlern. */
  async function chefSchreibe(aenderungen) {
    const paket = { nachweis: beleg(nachweis) };
    for (const p in aenderungen) paket[absolut(p)] = aenderungen[p];
    const r = await patch(paket);
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Von der Datenbank abgelehnt' : 'Fehler ' + r.status);
  }
  /** Frisch vom Server lesen, Pfad ab der Wurzel. Wirft ohne Netz. */
  async function lade(pfad, abfrage) {
    const r = await hol(`${DB}/${pfad.split('/').map(encodeURIComponent).join('/')}.json${abfrage ? '?' + abfrage : ''}`);
    if (!r.ok) throw new Error('Fehler ' + r.status);
    return r.json();
  }

  return {
    gemeinsam, hole, schreibe, sofort, setzeCode, wartet: p => !!warte[p], chefAnmelden, chefAbmelden, chefSchreibe, lade,
    get chef() { return !!nachweis; },
    get code() { return code; },
    get bereit() { return !!code && !abgelehnt; },
    status() { return { gemeinsam, verbunden, offen: Object.keys(warte).filter(p => p[0] !== '/').length }; },
    start(beiAenderung, beiFalschemCode, beiVerworfen) {
      melden = beiAenderung; codeFalsch = beiFalschemCode; verworfen = beiVerworfen;
      if (code) { ladeLokal(); verbinde(); sende(); }
    }
  };
})();
