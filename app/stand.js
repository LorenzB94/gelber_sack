/* Gemeinsamer Stand aller Handys (Firebase Realtime Database über REST, ohne SDK)
 *
 * Aufbau in der Datenbank unter raum/<Zugangscode>/ :
 *   runde                          { id, name }            aktuelle Austragung
 *   teams/<id>                     { name }
 *   stand/<runde>/<Sektion>/team   Team-Id
 *   stand/<runde>/<Sektion>/notiz  Text
 *   stand/<runde>/<Sektion>/haus/<Straße|Nr>  { r: Rollen, t: Zeit, v: Team }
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
  let melden = () => { }, codeFalsch = () => { };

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
    for (const p in warte) sicht = setze(sicht, p, warte[p].w);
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
  /** aenderungen: { 'pfad/im/raum': wert | null }. Liefert false, wenn das Handy nicht speichern kann. */
  function schreibe(aenderungen) {
    let ok;
    if (!gemeinsam) {
      for (const p in aenderungen) basis = setze(basis, p, aenderungen[p]);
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

  async function sende() {
    if (!gemeinsam || !code || sendet || abgelehnt || !Object.keys(warte).length) return;
    sendet = true; let weiter = false;
    const paket = {}, nummern = {}, vorher = ereignisse, fuer = code;
    for (const p in warte) { paket[p] = warte[p].w; nummern[p] = warte[p].n; }
    try {
      const r = await hol(url() + '?print=silent', { method: 'PATCH', body: JSON.stringify(paket) });
      if (fuer !== code) return;
      if (r.ok) {
        for (const p in paket) {
          if (ereignisse === vorher) basis = setze(basis, p, paket[p]); // sonst kommt der Wert über den Live-Strom
          if (warte[p] && warte[p].n === nummern[p]) delete warte[p];
        }
        schreib(kWarte(), warte); sichereBasis(); neuRechnen();
        weiter = Object.keys(warte).length > 0;
      } else if (r.status === 401 || r.status === 403) ablehnen();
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
      sichereBasis(); neuRechnen(); melden();
    };
    s.addEventListener('put', empfang(false));
    s.addEventListener('patch', empfang(true));
    s.addEventListener('cancel', () => { if (s === strom) pruefe(); });
    s.onopen = () => { if (s === strom) { verbunden = true; melden(); sende(); } };
    s.onerror = () => { if (s !== strom) return; verbunden = false; melden(); if (s.readyState === 2) pruefe(); };
  }
  function ablehnen() { abgelehnt = true; verbunden = false; if (strom) strom.close(); codeFalsch(); }
  async function pruefe() {
    try { const r = await hol(url('/runde')); if (r.status === 401 || r.status === 403) ablehnen(); } catch (e) { /* kein Netz */ }
  }
  addEventListener('online', () => { if (code && !abgelehnt) { verbinde(); sende(); } });
  addEventListener('offline', () => { verbunden = false; melden(); });
  // Handys kappen die Verbindung im Hintergrund, ohne es zu melden: beim Zurückkommen neu verbinden
  document.addEventListener('visibilitychange', () => { if (!document.hidden && code && !abgelehnt) { verbinde(); sende(); } });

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

  return {
    gemeinsam, hole, schreibe, setzeCode,
    get code() { return code; },
    get bereit() { return !!code && !abgelehnt; },
    status() { return { gemeinsam, verbunden, offen: Object.keys(warte).length }; },
    start(beiAenderung, beiFalschemCode) {
      melden = beiAenderung; codeFalsch = beiFalschemCode;
      if (code) { ladeLokal(); verbinde(); sende(); }
    }
  };
})();
