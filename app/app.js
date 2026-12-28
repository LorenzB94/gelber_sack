/* Gelbe Säcke austragen – Handy-App
 * Daten: daten.json (wird von tools/pdf-erzeugen.ps1 aus den Sektionsdokumenten erzeugt)
 * Fortschritt, Teams und Rollen: stand.js (gemeinsame Datenbank, siehe config.js)
 * Chat: chat.js, Live-Standort: standort.js, Karte drehen: drehen.js
 * Rollen im Auto: ladung.js, Vorgabe aus dem Vorjahr: vorjahr.js, Chef-Bereich mit Master-Passwort: chef.js
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GELB = '#ffcc00', GRUEN = '#1f9d55', MAX_ROLLEN = 30;
  // Sektionsfarben wie PALETTE in tools/vorlage/karte.js, damit die Übersicht zur PDF passt
  const FARBEN = ['#e4572e', '#17a398', '#3b6fd6', '#f2a516', '#8e44ad', '#d6336c', '#2a9d3f', '#8c5a2b', '#0f7c99', '#6c757d'];

  // SEK ist eine Sektion oder für den Chef ein ganzer Ortsteil (dann mit SEK.sektionen, siehe ortsteil())
  let DATEN = null, SEK = null, karte = null, schicht = null;
  const haeuserAufKarte = new Map(); // key -> { form, h, st }
  const gezeigt = new Map();         // key -> zuletzt dargestellter Eintrag, damit nur Geändertes neu gezeichnet wird
  let gruppen = [];                  // je Straße der Sektion eine Kartenebene
  let kartenStr = null;              // Straße, auf die der Kartenausschnitt zuletzt eingestellt wurde
  let nurStr = null;                 // Index der Straße, die allein gezeigt wird, null = ganze Sektion
  let blatt = null;                  // { st, h, rollen } des offenen Haus-Fensters

  // ------------------------------------------------------------ Stand (Runde, Teams, Häuser)
  const dbKey = s => String(s).replace(/\//g, '_').replace(/[.#$\[\]]/g, '-');
  const hausKey = (st, h) => dbKey(st.name + '|' + h.nr);
  const runde = () => Stand.hole('runde') || { id: 'start', name: '' };
  const beendet = () => Stand.hole(`beendet/${runde().id}`) || 0; // Zeit, zu der der Chef die Austragung beendet hat
  const gesperrt = () => Stand.hole('gesperrt') || 0; // Zeit, zu der der Chef auf Stopp gedrückt hat
  /** Warum gerade nichts geändert werden kann, sonst '' */
  const zuText = () => beendet() ? 'Die Austragung ist beendet. Es kann nichts mehr geändert werden.' : gesperrt() ? 'Der Chef hat gestoppt. Im Moment kann nichts geändert werden.' : '';
  const sekPfad = id => `stand/${runde().id}/${id}`;
  const sekStand = id => Stand.hole(sekPfad(id)) || {};
  const sekVon = new Map();          // Straße -> ihre Sektion, damit Haken auch aus dem Ortsteil in der richtigen Sektion landen
  // Vorjahr (vorjahr.js): Rollen je Haus. 0 = damals nicht vorhanden, zählt nicht mit und erscheint mit ✕, bis jemand dort wieder Rollen einträgt
  const VORJAHR = window.VORJAHR || { name: '', sektionen: {} };
  const vorjahr = (st, h) => ((VORJAHR.sektionen[sekVon.get(st).id] || {})[st.name] || {})[h.nr];
  const FEHLT = { r: 0, t: 0, v: '', vorjahr: true };
  const echterEintrag = (st, h) => (sekStand(sekVon.get(st).id).haus || {})[hausKey(st, h)];
  const eintrag = (st, h) => echterEintrag(st, h) || (vorjahr(st, h) === 0 ? FEHLT : undefined);
  const zaehlt = (st, h) => eintrag(st, h) !== FEHLT;
  /** So viele Rollen braucht das Haus voraussichtlich: wie im Vorjahr, sonst laut Liste */
  const erwartet = (st, h) => Math.min(MAX_ROLLEN, vorjahr(st, h) || Math.max(1, parseInt(h.hh, 10) || 1));
  const istErledigt = (st, h) => !!eintrag(st, h);
  const formKey = (st, h) => sekVon.get(st).id + '/' + hausKey(st, h);
  /** Alle Sektionen eines Ortsteils als eine große Sektion, nur für den Chef */
  function ortsteil(name) {
    const l = DATEN.sektionen.filter(s => s.ortsteil === name); if (!Stand.chef || !l.length) return null;
    return { id: name, titel: `alle ${l.length} Sektionen`, ortsteil: name, sektionen: l, strassen: l.flatMap(s => s.strassen), ohneNr: l.flatMap(s => s.ohneNr || []) };
  }
  const farbe = s => FARBEN[DATEN.sektionen.filter(x => x.ortsteil === s.ortsteil).indexOf(s) % FARBEN.length];
  const rollenText = n => n === 1 ? '1 Rolle' : `${n} Rollen`;

  function teams() {
    const t = Stand.hole('teams') || {};
    return Object.keys(t).filter(id => !t[id].weg).map(id => ({ id, name: t[id].name })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
  const teamName = id => id ? ((Stand.hole('teams') || {})[id] || {}).name || '' : '';
  const teamDerSektion = sek => teamName(sekStand(sek.id).team) || sek.team || '';
  const ICH = 'gelbesaecke:ich';
  function ich() { try { const id = localStorage.getItem(ICH) || ''; return teams().some(t => t.id === id) ? id : ''; } catch (e) { return ''; } }
  function setzeIch(id) { try { localStorage.setItem(ICH, id); } catch (e) { /* egal */ } }

  // Zufällige Kennung dieses Handys, damit Chat und Live-Standort mehrere Handys eines Teams unterscheiden
  const HANDY = (() => {
    const k = 'gelbesaecke:handy', neu = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { const da = localStorage.getItem(k); if (da) return da; localStorage.setItem(k, neu); } catch (e) { /* gilt bis zum Neuladen */ }
    return neu;
  })();

  function aendere(a) { if (!Stand.schreibe(a)) toast('Speichern auf diesem Gerät nicht möglich'); }
  /** Wert unter stand/<Jahr>/<pfad> ändern und im Protokoll festhalten, damit der Chef es rückgängig machen kann */
  function aendereStand(pfad, wert) {
    if (zuText()) { toast(zuText(), 4000); aktualisiere(); return; }
    const voll = `stand/${runde().id}/${pfad}`, alt = Stand.hole(voll), a = { [voll]: wert == null ? null : wert };
    if (Stand.gemeinsam) {
      const e = { t: Date.now(), p: pfad, v: ich() }; if (alt != null) e.a = alt; if (wert != null) e.n = wert;
      a[`/protokoll/${Stand.code}/${runde().id}/${neueId('')}`] = e;
    }
    aendere(a);
  }
  const setzeTeam = (id, team) => aendereStand(`${id}/team`, team || null);

  function zaehle(sek) {
    let n = 0, ok = 0, rollen = 0, offenRollen = 0, bedarf = 0, zuletzt = 0, wer = '';
    for (const st of sek.strassen) {
      const haus = sekStand(sekVon.get(st).id).haus || {};
      for (const h of st.haeuser) {
        const e = haus[hausKey(st, h)], vj = vorjahr(st, h); if (!e && vj === 0) continue;
        n++; if (vj !== 0) bedarf += erwartet(st, h); if (!e) { offenRollen += erwartet(st, h); continue; }
        ok++; rollen += +e.r || 0; if (e.t > zuletzt) { zuletzt = e.t; wer = e.v; }
      }
    }
    return { n, ok, rollen, bedarf, offenRollen, zuletzt, wer: teamName(wer) };
  }
  function vor(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'gerade eben'; if (m < 60) return `vor ${m} Min.`; if (m < 24 * 60) return `vor ${Math.round(m / 60)} Std.`;
    return 'am ' + new Date(t).toLocaleDateString('de-DE');
  }

  // ------------------------------------------------------------ Start
  function hashTeile() {
    const h = decodeURIComponent(location.hash.slice(1)).split('&');
    return { id: h.find(x => !x.includes('=')) || '', code: (h.find(x => x.startsWith('code=')) || '').slice(5) };
  }
  fetch('daten.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(async d => {
      DATEN = d; for (const s of d.sektionen) for (const st of s.strassen) sekVon.set(st, s);
      Ladung.start({ zuText, hausKey, $, esc, dialog, toast, runde, sekStand, teams, teamName, ich, aendere, neueId, zaehle, vor, rollenText, sektionen: DATEN.sektionen });
      Chef.start({ beendet, gesperrt, vorjahr, VORJAHR, $, esc, dialog, dialogZu, toast, runde, sekStand, sekPfad, teams, teamName, hausKey, rollenText, vor, verwalteTeams, zeigeStart, sektionen: DATEN.sektionen });
      Chat.start({ handy: HANDY, $, esc, toast, runde, teamName, ich, aendere, neueId, teamAuswahl, waehleIch, routeLink, ortText, woBinIch });
      Standort.start({ handy: HANDY, $, esc, dialog, dialogZu, toast, teamName, ich, beendet, vor, meter, ortText, zeigeOrt, zeigeMich, pruefeOrtung });
      Stand.start(aktualisiere, zeigeZugang, n => toast(`${n === 1 ? 'Eine Änderung wurde' : n + ' Änderungen wurden'} nicht übernommen – die Austragung ist schon beendet oder die Datenbank-Regeln sind veraltet`, 8000));
      const t = hashTeile();
      if (t.code && Stand.gemeinsam) {
        const erg = t.code === Stand.code ? 'ok' : await Stand.setzeCode(t.code);
        history.replaceState(null, '', location.pathname + location.search + (t.id ? '#' + t.id : '')); // Code nicht in der Adresszeile stehen lassen
        if (erg === 'netz') toast('Kein Netz – Zugangscode konnte nicht geprüft werden');
      }
      uebernimmAlteHaken(); $('laden').hidden = true; route(); pruefeOrtung();
    })
    .catch(e => { console.error(e); $('laden').textContent = 'Daten konnten nicht geladen werden. Bitte Internetverbindung prüfen und neu laden.'; });
  addEventListener('hashchange', async () => {
    const t = hashTeile();
    if (t.code && Stand.gemeinsam) { await Stand.setzeCode(t.code); location.hash = t.id; }
    route();
  });

  // Haken aus der ersten Version der App (nur dieses Handy) weiterverwenden
  function uebernimmAlteHaken() {
    if (Stand.gemeinsam || Stand.hole('stand')) return;
    const a = {}, jahr = new Date().getFullYear();
    for (const sek of DATEN.sektionen) {
      let v = null; try { v = JSON.parse(localStorage.getItem(`gelbesaecke:${jahr}:${sek.id}`)); } catch (e) { /* nichts da */ }
      if (!v) continue;
      for (const st of sek.strassen) for (const h of st.haeuser) { const t = (v.done || {})[st.name + '|' + h.nr]; if (t) a[`${sekPfad(sek.id)}/haus/${hausKey(st, h)}`] = { r: erwartet(st, h), t, v: '' }; }
      if (v.notiz) a[`${sekPfad(sek.id)}/notiz`] = v.notiz;
    }
    if (Object.keys(a).length) Stand.schreibe(a);
  }

  function route() {
    if (!DATEN) return;
    if (!Stand.bereit) { zeigeZugang(); return; }
    $('zugang').hidden = true; $('bericht').hidden = true;
    const id = hashTeile().id, sek = DATEN.sektionen.find(s => s.id === id) || ortsteil(id);
    if (sek) oeffneSektion(sek); else zeigeStart();
  }
  function zeigeZugang() {
    SEK = null; schliesseBlatt(); dialogZu(); if (Standort.teilt) Standort.aus(); stoppeStandort();
    $('start').hidden = $('sektion').hidden = $('bericht').hidden = true; $('zugang').hidden = false;
  }
  $('z-form').addEventListener('submit', async e => {
    e.preventDefault(); $('z-fehler').textContent = 'Wird geprüft …';
    const erg = await Stand.setzeCode($('z-code').value);
    $('z-fehler').textContent = erg === 'falsch' ? 'Dieser Code stimmt nicht.' : erg === 'netz' ? 'Keine Verbindung. Bitte Internet prüfen.' : '';
    if (erg === 'ok') route();
  });

  /** Wird bei jeder Änderung aufgerufen, egal ob von diesem oder einem anderen Handy.
   *  nur: 'chat' oder 'standort', wenn sich sonst nichts geändert hat. Dann bleibt der Rest unberührt, auch unter dem Finger */
  function aktualisiere(nur) {
    if (!DATEN || !Stand.bereit) return;
    if (nur !== 'standort') Chat.aktualisiere();
    if (nur !== 'chat') zeigeAndere();
    if (nur === 'chat' || nur === 'standort') return;
    zeigeVerbindung();
    if (SEK) aktualisiereSektion(); else if (!$('start').hidden) zeichneStart();
  }
  function zeigeVerbindung() {
    document.body.classList.toggle('beendet', !!zuText());
    const s = Stand.status();
    const text = !s.gemeinsam ? 'Nur auf diesem Handy gespeichert'
      : s.offen && s.verbunden && gesperrt() ? `Gestoppt – ${s.offen} ${s.offen === 1 ? 'Änderung wird' : 'Änderungen werden'} gesendet, sobald es weitergeht`
      : s.offen ? `${s.verbunden ? 'Wird gesendet' : 'Kein Netz'} – ${s.offen} ${s.offen === 1 ? 'Änderung wartet' : 'Änderungen warten'}`
      : s.verbunden ? 'Live – alle Teams sehen denselben Stand' : 'Keine Verbindung – Stand kann veraltet sein';
    const art = !s.gemeinsam ? 'lokal' : s.verbunden && !s.offen ? 'live' : 'warte';
    $('verbindung').textContent = text; $('verbindung').className = 'verbindung ' + art;
    $('s-punkt').className = 's-punkt ' + art; $('s-punkt').title = text;
  }

  // ------------------------------------------------------------ Übersicht
  function zeigeStart() {
    SEK = null; schliesseBlatt(); stoppeStandort();
    $('sektion').hidden = true; $('start').hidden = false;
    document.title = 'Gelbe Säcke austragen';
    zeigeVerbindung(); zeichneStart();
    $('stand').textContent = `Datenstand ${DATEN.stand} · Karte © OpenStreetMap-Mitwirkende · Hauskoordinaten © LGL-BW, dl-de/by-2-0`;
  }
  function teamAuswahl(gewaehlt, leer) {
    return `<option value="">${esc(leer)}</option>` + teams().map(t => `<option value="${esc(t.id)}"${t.id === gewaehlt ? ' selected' : ''}>${esc(t.name)}</option>`).join('') + '<option value="+">+ Neues Team …</option>';
  }
  function zeichneStart() {
    // Eine gerade aufgeklappte Auswahl nicht unter dem Finger wegziehen
    const aktiv = document.activeElement;
    if (aktiv && aktiv.tagName === 'SELECT' && $('start').contains(aktiv)) return;
    const mein = ich();
    let html = '', gn = 0, gok = 0, gr = 0, gb = 0;
    for (const ot of ['Aichhalden', 'Rötenberg']) {
      const liste = DATEN.sektionen.filter(s => s.ortsteil === ot); if (!liste.length) continue;
      html += `<div class="ortsteil">Ortsteil ${esc(ot)}</div>`;
      if (Stand.chef) html += `<div class="sek-karte chef"><button class="sek-auf" data-id="${esc(ot)}"><span class="badge">${esc(ot[0])}</span><span class="mitte"><span class="name">${esc(ot)} gesamt</span><br><span class="klein">Alle ${liste.length} Sektionen als eine, nur für den Chef</span></span><span class="pfeil">›</span></button></div>`;
      for (const s of liste) {
        const z = zaehle(s), tid = teamName(sekStand(s.id).team) ? sekStand(s.id).team : '', fertig = z.n && z.ok === z.n;
        gn += z.n; gok += z.ok; gr += z.rollen; gb += z.bedarf;
        html += `<div class="sek-karte${mein && mein === tid ? ' mein' : ''}${fertig ? ' fertig' : ''}">
          <button class="sek-auf" data-id="${esc(s.id)}"><span class="badge">${esc(s.id)}</span>
          <span class="mitte"><span class="name">${esc(s.titel)}</span><br>
          <span class="klein">${fertig ? `✓ Fertig · ${rollenText(z.rollen)}` : z.ok ? `${z.ok} von ${z.n} Häusern · ${z.rollen} von ca. ${rollenText(z.bedarf)}` : `${z.n} Häuser · ca. ${rollenText(z.bedarf)} nötig`}</span>
          ${z.ok ? `<span class="mini-balken"><span style="width:${z.ok / z.n * 100}%"></span></span><span class="klein">zuletzt ${vor(z.zuletzt)}${z.wer ? ' von ' + esc(z.wer) : ''}</span>` : ''}</span><span class="pfeil">›</span></button>
          <label class="team-wahl"><span>Team</span><select data-team="${esc(s.id)}" class="${tid || s.team ? '' : 'leer'}">${teamAuswahl(tid, s.team || 'noch niemand')}</select></label></div>`;
      }
    }
    $('sektionsliste').innerHTML = html;
    $('ich').innerHTML = teamAuswahl(mein, 'bitte wählen');
    $('gesamt').innerHTML = `<div class="g-zahl"><b>${gok}</b> von ${gn} Häusern</div><div class="g-zahl"><b>${gr}</b> von ca. ${rollenText(gb)}</div>
      <div class="mini-balken"><span style="width:${gn ? gok / gn * 100 : 0}%"></span></div>`;
    $('runde').textContent = runde().name ? `Austragung ${runde().name}${beendet() ? ' · ✓ beendet' : gesperrt() ? ' · ⏸ gestoppt' : ''}` : `Testlauf – Austragung noch nicht gestartet${gesperrt() ? ' · ⏸ gestoppt' : ''}`;
    $('chef-knopf').hidden = !Stand.chef; Standort.zeichne();
    Ladung.zeichne();
  }
  $('sektionsliste').addEventListener('click', e => { const b = e.target.closest('.sek-auf'); if (b) location.hash = b.dataset.id; });
  $('sektionsliste').addEventListener('change', e => {
    const id = e.target.dataset.team; if (!id) return;
    const wert = e.target.value; e.target.blur();
    if (wert === '+') neuesTeam(t => setzeTeam(id, t)); else setzeTeam(id, wert);
  });
  $('ich').addEventListener('change', e => {
    const wert = e.target.value; e.target.blur(); waehleIch(wert, () => { });
  });
  function waehleIch(wert, danach) {
    const fertig = t => { setzeIch(t); if (SEK) aktualisiereSektion(); else zeichneStart(); danach(); };
    if (wert === '+') neuesTeam(fertig); else fertig(wert);
  }
  $('start').addEventListener('focusout', () => setTimeout(() => { if (!SEK && DATEN && !$('start').hidden) zeichneStart(); }, 0));
  setInterval(() => { if (DATEN && !SEK && !$('start').hidden) zeichneStart(); }, 60000); // „vor x Min.“

  // ------------------------------------------------------------ Teams, Runde, Link
  const neueId = v => v + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function legeTeamAn(name) {
    name = name.trim().slice(0, 60); if (!name) return null;
    const da = teams().find(t => t.name.toLowerCase() === name.toLowerCase()); if (da) return da.id;
    if (gesperrt()) { toast(zuText(), 4000); return null; }
    const id = neueId('t'); aendere({ [`teams/${id}`]: { name } }); return id;
  }
  function neuesTeam(danach) {
    dialog(`<h2>Neues Team</h2><p>Name des Fahrers oder des Teams, z. B. „Eugen und Pius“.</p>
      <form id="t-form"><input id="t-name" class="feld" maxlength="60" autocomplete="off" aria-label="Name des Teams">
      <div class="reihe"><button type="button" class="knopf" data-zu>Abbrechen</button><button class="knopf voll">Anlegen</button></div></form>`);
    $('t-name').focus();
    $('t-form').onsubmit = e => { e.preventDefault(); const id = legeTeamAn($('t-name').value); if (!id) return; dialogZu(); danach(id); };
    aktualisiere(); // Auswahl zurück auf den alten Wert
  }
  function verwalteTeams() {
    const liste = teams();
    dialog(`<h2>Teams</h2>${liste.length ? '' : '<p>Noch keine Teams angelegt.</p>'}
      ${liste.map(t => {
        const sek = DATEN.sektionen.filter(s => sekStand(s.id).team === t.id).map(s => s.id).join(', ');
        return `<div class="team-zeile"><span><b>${esc(t.name)}</b><br><span class="klein">${sek || 'keine Sektion'}</span></span>${(Stand.chef || !Stand.gemeinsam) && !beendet() ? `<button class="knopf" data-weg="${esc(t.id)}">Entfernen</button>` : ''}</div>`;
      }).join('')}
      <form id="t-form"><label class="klein" for="t-namen">Neue Teams, eines pro Zeile</label><textarea id="t-namen" class="feld" rows="3"></textarea>
      <div class="reihe"><button type="button" class="knopf" data-zu>Schließen</button><button class="knopf voll">Hinzufügen</button></div></form>`);
    $('t-form').onsubmit = e => { e.preventDefault(); $('t-namen').value.split('\n').forEach(legeTeamAn); verwalteTeams(); };
    $('dialog-inhalt').querySelectorAll('[data-weg]').forEach(b => {
      b.onclick = () => {
        if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich?'; return; }
        const a = { [`teams/${b.dataset.weg}/weg`]: true }; // Name bleibt für ältere Einträge erhalten
        for (const s of DATEN.sektionen) if (sekStand(s.id).team === b.dataset.weg) a[`${sekPfad(s.id)}/team`] = null;
        if (!Stand.gemeinsam) { aendere(a); verwalteTeams(); return; }
        b.disabled = true;
        Stand.chefSchreibe(a).then(() => { toast('Team entfernt'); b.closest('.team-zeile').remove(); }, () => { toast('Nicht möglich – Verbindung prüfen'); b.disabled = false; });
      };
    });
  }
  const teamLink = id => location.origin + location.pathname + '#' + (id ? id + '&' : '') + (Stand.gemeinsam ? 'code=' + Stand.code : '');
  function linkTeilen(id) {
    const text = teamLink(id).replace(/[#&]$/, '');
    if (navigator.share) { navigator.share({ title: 'Gelbe Säcke austragen', text }).catch(() => { /* abgebrochen */ }); return; }
    textDialog('Link für die Teams', 'Diesen Link per WhatsApp oder E-Mail an die Teams schicken. Wer ihn hat, kann den Stand sehen und ändern.', text);
  }
  $('start-menue').addEventListener('click', () => {
    dialog(`<h2>Menü</h2>
      <button class="menue-punkt" id="v-teams">Teams anlegen</button>
      <button class="menue-punkt" id="v-link">Link an die Teams schicken</button>
      <a class="menue-punkt" href="anleitung.html">Anleitung mit Bildern</a>
      ${Stand.gemeinsam ? '<button class="menue-punkt" id="v-chef">🔒 Chef-Bereich</button>' : ''}
      <button class="menue-punkt" data-zu>Schließen</button>`);
    $('v-teams').onclick = verwalteTeams; if ($('v-chef')) $('v-chef').onclick = Chef.oeffne;
    $('v-link').onclick = () => { dialogZu(); linkTeilen(''); };
  });
  $('chef-knopf').addEventListener('click', () => Chef.oeffne());

  // ------------------------------------------------------------ Sektion
  function oeffneSektion(sek) {
    SEK = sek; nurStr = kartenStr = null; schliesseBlatt(); gezeigt.clear();
    $('start').hidden = true; $('sektion').hidden = false;
    document.title = `${sek.id} ${sek.titel} – Gelbe Säcke`;
    $('s-titel').textContent = `${sek.id} · ${sek.titel}`; $('sektion').classList.toggle('buendel', !!sek.sektionen);
    baueListe(); baueKarte(); zeigeStrassenwahl(); zeigeTab('karte'); zeigeVerbindung(); aktualisiereSektion();
    if (Standort.teilt) zeigeMich(); zeigeAndere();
    if (ziel) { const ll = ziel; ziel = null; setTimeout(() => { karte.invalidateSize({ pan: false }); karte.setView(ll, 17, { animate: false }); }, 0); }
  }
  $('zurueck').addEventListener('click', () => { location.hash = ''; });

  function aktualisiereSektion() {
    const z = zaehle(SEK), team = SEK.sektionen ? '' : teamDerSektion(SEK), mein = ich(), lad = SEK.sektionen ? '' : Ladung.kurz(mein || sekStand(SEK.id).team);
    $('s-zahl').textContent = `${z.ok} / ${z.n}`;
    $('s-balken').style.width = (z.n ? z.ok / z.n * 100 : 0) + '%';
    $('s-team').textContent = `${SEK.sektionen ? 'Chef' : team || 'Kein Team zugeteilt'} · ${z.rollen}/${rollenText(z.bedarf)}${lad ? ' · ' + lad : ''}`;
    const fremd = mein && team && teamName(mein) !== team;
    $('s-warnung').hidden = !fremd && !zuText(); if (zuText()) $('s-warnung').textContent = zuText(); else if (fremd) $('s-warnung').textContent = `Achtung: Diese Sektion ist ${team} zugeteilt, nicht ${teamName(mein)}.`;
    SEK.strassen.forEach((st, si) => {
      let ok = 0, n = 0;
      st.haeuser.forEach((h, hi) => {
        const k = formKey(st, h), e = eintrag(st, h), sig = e === FEHLT ? 'fehlt' : e ? 'r' + e.r : ''; if (e !== FEHLT) { n++; if (e) ok++; }
        if (gezeigt.get(k) === sig) return;
        gezeigt.set(k, sig);
        const kachel = $(`h-${si}-${hi}`);
        const weg = !!e && !+e.r;
        kachel.classList.toggle('ok', !!e); kachel.classList.toggle('weg', weg); kachel.querySelector('.kreuz').textContent = weg ? '✕' : e ? '✓' : '';
        kachel.querySelector('.ck').setAttribute('aria-pressed', !!e);
        const r = e ? +e.r || 0 : erwartet(st, h);
        kachel.querySelector('.hh').hidden = !!e || r === 1;
        kachel.querySelector('.anz b').textContent = r; kachel.querySelector('.anz small').textContent = r === 1 ? 'Rolle' : 'Rollen';
        kachel.querySelector('[data-minus]').disabled = r <= 0; kachel.querySelector('[data-plus]').disabled = r >= MAX_ROLLEN;
        const m = haeuserAufKarte.get(k); if (m) stil(m, e);
      });
      const zel = $(`z-${si}`);
      if (st.haeuser.length) { zel.textContent = n ? `${ok}/${n}` : 'kein Haus'; zel.classList.toggle('fertig', ok === n); }
    });
    zeigeStrassenStand();
    for (const s of SEK.sektionen || []) { const x = zaehle(s); $(`sk-${s.id}`).textContent = `${teamDerSektion(s) || 'kein Team'} · ${x.ok}/${x.n}`; }
    for (const n of notizen) n.el.readOnly = !!zuText();
    for (const n of notizen) if (document.activeElement !== n.el && !n.timer) n.el.value = sekStand(n.sek.id).notiz || '';
    if (blatt) fuelleBlatt();
  }

  function zeigeTab(t) {
    $('tab-karte').setAttribute('aria-selected', t === 'karte'); $('tab-liste').setAttribute('aria-selected', t === 'liste');
    $('karte-box').hidden = t !== 'karte'; $('liste').hidden = t !== 'liste';
    if (t === 'karte' && karte) setTimeout(() => karte.invalidateSize(), 0);
  }
  $('tab-karte').addEventListener('click', () => { if (!$('karte-box').hidden) return; zeigeTab('karte'); if (nurStr !== kartenStr) passeKarteAn(); });
  $('tab-liste').addEventListener('click', () => { schliesseBlatt(); zeigeTab('liste'); });

  // ------------------------------------------------------------ Liste
  let notizen = []; // { sek, el, timer }, im Ortsteil eine je Sektion
  function baueListe() {
    let html = '';
    SEK.strassen.forEach((st, si) => {
      const s = sekVon.get(st);
      if (SEK.sektionen && s.strassen[0] === st) html += `<button class="sek-kopf" data-sek="${esc(s.id)}"><span class="badge" style="background:${farbe(s)}">${esc(s.id)}</span><span class="mitte"><b>${esc(s.titel)}</b><br><span class="klein" id="sk-${esc(s.id)}"></span></span><span aria-hidden="true">📍</span></button>`;
      html += `<div class="strasse" id="str-${si}">
        <div class="str-kopf"><button class="n" data-karte="${si}">${esc(st.name)} <span class="pin" aria-hidden="true">📍</span></button>
          <span class="z" id="z-${si}">${st.haeuser.length ? '' : 'Nummern unbekannt'}</span>
          <a href="${esc(st.link)}" target="_blank" rel="noopener">OSM ↗</a></div>`;
      if (st.bemerkung) html += `<div class="str-bem">${esc(st.bemerkung)}</div>`;
      if (st.ohneNr && st.ohneNr.length) html += `<div class="str-bem warn">Wohngebäude ohne eigene Hausnummer bei Nr. ${esc(st.ohneNr.join(', '))} (Karte: rosa umrandet) – prüfen, ob dort jemand wohnt.</div>`;
      html += '<div class="haeuser">';
      st.haeuser.forEach((h, hi) => {
        const id = `${si}-${hi}`, adr = esc(st.name + ' ' + h.nr);
        html += `<div class="haus" id="h-${id}">
          <button class="ck" data-ck="${id}" aria-pressed="false" aria-label="${adr} abhaken"><span class="kreuz"></span><span class="nr">${esc(h.nr)}</span>${/prüfen/.test(h.hinweis || '') ? '<span class="pr">?</span>' : ''}<span class="hh" hidden>${rollenText(erwartet(st, h))}</span></button>
          <div class="anz"><button data-minus="${id}" aria-label="${adr}: eine Rolle weniger">−</button><span aria-live="polite"><b></b><small></small></span><button data-plus="${id}" aria-label="${adr}: eine Rolle mehr">+</button></div>
          <button class="ort" data-info="${id}" aria-label="${adr} auf der Karte zeigen">📍</button></div>`;
      });
      html += '</div></div>';
    });
    html += `<div class="notiz"><h3>Notizen und fehlende Häuser</h3>
      <p>Häuser, die nicht in der Liste stehen, oder Hinweise für den Verein hier eintragen.</p>
      ${(SEK.sektionen || [SEK]).map((s, i) => `${SEK.sektionen ? `<label for="notiz-${i}"><b>${esc(s.id)}</b> ${esc(s.titel)}</label>` : ''}<textarea id="notiz-${i}" aria-label="Notiz ${esc(s.id)}" maxlength="4000" placeholder="z. B. Hauptstraße 14/1 fehlt, 2 Haushalte"></textarea>`).join('')}
      <div class="reihe"><button class="knopf voll" id="teilen1">Rückmeldung senden</button></div></div>`;
    $('liste').innerHTML = html;
    notizen = (SEK.sektionen || [SEK]).map((sek, i) => {
      const n = { sek, el: $(`notiz-${i}`), timer: null };
      const sichern = () => { if (!n.timer) return; clearTimeout(n.timer); n.timer = null; aendereStand(`${sek.id}/notiz`, n.el.value || null); };
      n.el.addEventListener('input', () => { clearTimeout(n.timer); n.timer = setTimeout(sichern, 800); });
      n.el.addEventListener('blur', sichern);
      return n;
    });
    $('teilen1').addEventListener('click', teilen);
  }
  $('liste').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, id = d.ck || d.minus || d.plus || d.info;
    if (d.sek) { zeigeTab('karte'); zeigeTeil(DATEN.sektionen.find(s => s.id === d.sek)); }
    if (d.karte) { zeigeTab('karte'); waehleStrasse(+d.karte); }
    if (!id) return;
    const [si, hi] = id.split('-').map(Number), st = SEK.strassen[si], h = st.haeuser[hi], da = eintrag(st, h);
    if (d.info) zeigeHausAufKarte(st, h);
    else if (d.ck) trageEin(st, h, da && da !== FEHLT ? null : erwartet(st, h));
    else if (da) trageEin(st, h, Math.min(MAX_ROLLEN, Math.max(0, (+da.r || 0) + (d.plus ? 1 : -1))));
  });

  /** rollen: Anzahl eingeworfener Rollen, null = Haus wieder offen */
  function trageEin(st, h, rollen) {
    const sek = sekVon.get(st);
    if (rollen === 0 && vorjahr(st, h) === 0) rollen = null; // war schon im Vorjahr nicht da: wieder wie vorher
    aendereStand(`${sek.id}/haus/${hausKey(st, h)}`, rollen == null ? null : { r: rollen, t: Date.now(), v: ich() || sekStand(sek.id).team || '' });
    if (navigator.vibrate) try { navigator.vibrate(rollen == null ? 10 : 30); } catch (e) { /* egal */ }
  }

  // ------------------------------------------------------------ Karte
  function baueKarte() {
    if (!karte) {
      karte = L.map('karte', { zoomControl: true, attributionControl: true, maxZoom: 20, tap: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 20, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · Häuser © LGL-BW'
      }).addTo(karte);
      karte.createPane('strassen').style.zIndex = 390; // unter den Häusern, damit ein Haus immer vor der Straße antippbar ist
      karte.on('zoomend', () => { zoomKlassen(); ordneSchilder(); });
      karte.on('moveend', zeigeNummern);
      karte.on('click', schliesseBlatt);
      karte.on('dragstart', () => folge(false));
      drehung = Drehen(karte, $('karte-box'), w => { $('k-nord').hidden = !w; $('k-nadel').style.transform = `rotate(${w}deg)`; }, () => ordneSchilder());
    }
    karte.options.zoomSnap = SEK.sektionen ? 0.25 : 1; // Ortsteil: Ausschnitt genauer einpassen
    if (schicht) schicht.remove();
    schicht = L.layerGroup().addTo(karte); haeuserAufKarte.clear();
    gruppen = SEK.strassen.map(() => L.layerGroup().addTo(schicht));
    // Wohnhäuser ohne eigene Nummer (rosa), jeweils bei der Straße des nächsten Hauses
    for (const p of SEK.ohneNr || []) L.polygon(p, { color: '#d6336c', weight: 2, dashArray: '5 4', fillColor: '#fff3c4', fillOpacity: 0.6, interactive: false }).addTo(gruppen[naechsteStrasse(p[0])] || schicht);
    // Straßen der Sektion
    SEK.strassen.forEach((st, si) => {
      const ebene = gruppen[si], tipp = ev => { L.DomEvent.stopPropagation(ev); if (nurStr === si) schliesseBlatt(); else waehleStrasse(si); };
      for (const l of st.linien) {
        L.polyline(l, { pane: 'strassen', color: '#1d1d1d', weight: 9, className: 'str-rand', opacity: 0.85, lineCap: 'round', interactive: false }).addTo(ebene);
        L.polyline(l, { pane: 'strassen', color: SEK.sektionen ? farbe(sekVon.get(st)) : GELB, className: 'str-farbe', weight: 6, lineCap: 'round', interactive: false }).addTo(ebene);
        L.polyline(l, { pane: 'strassen', weight: 30, opacity: 0, lineCap: 'round' }).on('click', tipp).addTo(ebene); // breite, unsichtbare Tippfläche
      }
      const lang = st.linien.slice().sort((a, b) => b.length - a.length)[0];
      const mitte = lang ? lang[Math.floor(lang.length / 2)] : st.ort || (st.haeuser.find(h => h.ll) || {}).ll;
      if (mitte) L.tooltip({ permanent: true, direction: 'center', className: 'str-label', interactive: true }).setLatLng(mitte).setContent(esc(st.name)).on('click', tipp).addTo(ebene);
      if (st.ort) L.circleMarker(st.ort, { radius: 9, color: '#1d1d1d', weight: 2, fillColor: GELB, fillOpacity: 1 }).addTo(ebene)
        .on('click', ev => { L.DomEvent.stopPropagation(ev); zeigeOrtBlatt(st); });
    });
    // Häuser
    SEK.strassen.forEach((st, si) => { for (const h of st.haeuser) {
      if (!h.ll) continue;
      const form = h.geb ? L.polygon(h.geb, { weight: 1.5 }) : L.circleMarker(h.ll, { radius: 8, weight: 2 });
      form.on('click', ev => { L.DomEvent.stopPropagation(ev); zeigeBlatt(st, h); });
      form.addTo(gruppen[si]);
      const m = { form, h, st }; haeuserAufKarte.set(formKey(st, h), m); stil(m, null);
    } });
    baueSchilder(); ganzeSektion(); zoomKlassen(); ordneSchilder(); zeigeNummern();
  }
  /** Offen gelb, erledigt grün, 0 Rollen (Haus gibt es nicht mehr) grau mit ✕ */
  function stil(m, e) {
    const weg = e && !+e.r;
    m.form.setStyle({ color: weg ? '#3d3d3d' : e ? '#0f5a30' : '#a07c00', fillColor: weg ? '#9a9a9a' : e ? GRUEN : GELB, fillOpacity: e ? 0.9 : 0.85, dashArray: weg ? '4 3' : null });
    const t = m.form.getTooltip(); if (!t) return;
    t.setContent(weg ? `✕ <s>${esc(m.h.nr)}</s>` : e ? `✓ ${esc(m.h.nr)}${e.r === 1 ? '' : ` (${e.r})`}` : esc(m.h.nr));
    const el = t.getElement(); if (el) { el.classList.toggle('ok', !!e && !weg); el.classList.toggle('weg', !!weg); }
  }
  /** Hausnummern nur herangezoomt und im sichtbaren Bereich, sonst wird ein ganzer Ortsteil auf dem Handy träge */
  function zeigeNummern() {
    const nah = karte.getZoom() >= 17, b = karte.getBounds().pad(0.2);
    for (const m of haeuserAufKarte.values()) {
      const an = nah && b.contains(m.h.ll), da = !!m.form.getTooltip();
      if (an && !da) { m.form.bindTooltip(esc(m.h.nr), { permanent: true, direction: 'center', className: 'hnr-label', interactive: false }); stil(m, eintrag(m.st, m.h)); }
      else if (!an && da) m.form.unbindTooltip();
    }
  }
  // Schilder A01, A02 … in der weiten Ansicht eines Ortsteils. Sie weichen einander aus, eine Linie zeigt auf die Sektion.
  let schilder = [], drehung = null; // drehung: siehe drehen.js
  function baueSchilder() {
    schilder = (SEK.sektionen || []).map(s => {
      const p = s.strassen.flatMap(st => st.haeuser.filter(h => h.ll).map(h => h.ll)), mitte = [0, 1].map(i => p.map(x => x[i]).sort((a, b) => a - b)[p.length >> 1]);
      const linie = L.polyline([mitte, mitte], { color: '#1d1d1d', weight: 1.5, interactive: false }).addTo(schicht);
      const schild = L.marker(mitte, { keyboard: false, title: `${s.id} ${s.titel}`, icon: L.divIcon({ className: 'sek-schild', html: `<span style="background:${farbe(s)}">${esc(s.id)}</span>`, iconSize: [36, 20] }) }).on('click', () => zeigeTeil(s)).addTo(schicht);
      return { mitte, linie, schild };
    });
  }
  function ordneSchilder() {
    const zeigen = karte.getZoom() < 15 && nurStr == null, B = 39, H = 23, l = schilder.map(x => { const a = drehung.zuSchirm(karte.latLngToLayerPoint(x.mitte)); return { x, a, p: L.point(a.x, a.y) }; });
    for (let n = 0; zeigen && n < 200; n++) {
      for (const o of l) { o.p.x += (o.a.x - o.p.x) * 0.03; o.p.y += (o.a.y - o.p.y) * 0.03; }
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const p = l[i].p, q = l[j].p, dx = q.x - p.x, dy = q.y - p.y, ox = B - Math.abs(dx), oy = H - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) { const m = (dx >= 0 ? ox : -ox) / 2; p.x -= m; q.x += m; } else { const m = (dy >= 0 ? oy : -oy) / 2; p.y -= m; q.y += m; }
      }
    }
    for (const o of l) {
      const ll = karte.layerPointToLatLng(drehung.zuKarte(o.p)); o.x.schild.setLatLng(ll); o.x.linie.setLatLngs([o.x.mitte, ll]).setStyle({ opacity: zeigen ? 1 : 0 });
      const el = o.x.schild.getElement(); if (el) el.hidden = !zeigen; // beim allerersten Ausschnitt noch nicht gezeichnet
    }
  }
  /** Im Ortsteil auf eine Sektion zoomen, damit ihre Häuser antippbar werden */
  function zeigeTeil(s) {
    if (nurStr != null) waehleStrasse(null);
    setTimeout(() => { if (!SEK) return; karte.invalidateSize({ pan: false }); folge(false); karte.fitBounds(L.latLngBounds(s.strassen.flatMap(st => st.haeuser.filter(h => h.ll).map(h => h.ll))), { padding: [20, 20], maxZoom: 18, animate: false }); if (karte.getZoom() < 15) karte.setZoom(15, { animate: false }); }, 0);
  }
  function zoomKlassen() {
    const z = karte.getZoom(), c = karte.getContainer();
    c.classList.toggle('z-klein', z < 17); c.classList.toggle('z-mini', z < 15);
    for (const m of haeuserAufKarte.values()) if (!m.h.geb) m.form.setRadius(z < 15 ? 3 : 8);
  }
  function ganzeSektion() {
    folge(false); drehung.setze(0);
    const pts = SEK.strassen.flatMap(punkte);
    if (pts.length) karte.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 18, animate: false });
    else if (SEK.bb) karte.fitBounds(SEK.bb, { animate: false });
  }
  $('k-nord').addEventListener('click', () => drehung.setze(0));
  $('k-ganz').addEventListener('click', () => { waehleStrasse(null); });

  // ------------------------------------------------------------ Straße für Straße
  const punkte = st => [...st.haeuser.filter(h => h.ll).map(h => h.ll), ...st.linien.flat(), ...(st.ort ? [st.ort] : [])];
  function naechsteStrasse(ll) {
    let best = -1, d = Infinity;
    SEK.strassen.forEach((st, si) => { for (const h of st.haeuser) if (h.ll) { const e = meter(ll, h.ll); if (e < d) { d = e; best = si; } } });
    return best;
  }
  /** Nur diese Straße zeigen (Karte und Liste), null = wieder die ganze Sektion */
  function waehleStrasse(si) {
    nurStr = si; schliesseBlatt(); folge(false);
    gruppen.forEach((g, i) => { if (si == null || i === si) schicht.addLayer(g); else schicht.removeLayer(g); });
    ordneSchilder(); zeigeStrassenwahl(); $('liste').scrollTop = 0;
    if (!$('karte-box').hidden) passeKarteAn();
  }
  function passeKarteAn() {
    setTimeout(() => { // erst wenn die Leiste ihren Platz hat
      if (!SEK) return;
      karte.invalidateSize({ pan: false }); kartenStr = nurStr;
      if (nurStr == null) { ganzeSektion(); return; }
      folge(false); const pts = punkte(SEK.strassen[nurStr]); // ohne Animation, sonst verwirft Leaflet schnelles Weiterblättern
      if (pts.length) karte.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 19, animate: false }); else toast('Für diese Straße gibt es keine Kartendaten');
    }, 0);
  }
  function zeigeStrassenwahl() {
    const eine = nurStr != null;
    $('str-wahl').hidden = !eine; $('karte-box').classList.toggle('eine', eine);
    SEK.strassen.forEach((st, i) => { $(`str-${i}`).hidden = eine && i !== nurStr; });
    $('liste').querySelectorAll('.sek-kopf').forEach(k => { k.hidden = eine; });
    if (eine) $('sw-name').textContent = SEK.strassen[nurStr].name;
    zeigeStrassenStand();
  }
  function zeigeStrassenStand() {
    if (nurStr == null) return;
    const st = SEK.strassen[nurStr], da = st.haeuser.filter(h => zaehlt(st, h)), n = da.length, ok = da.filter(h => istErledigt(st, h)).length, fertig = n && ok === n;
    $('sw-stand').textContent = `${!st.haeuser.length ? 'Nummern unbekannt' : !n ? 'Kein Haus vorhanden' : fertig ? '✓ Fertig' : `${ok} von ${n} Häusern`} · Straße ${nurStr + 1} von ${SEK.strassen.length}`;
    $('str-wahl').classList.toggle('fertig', !!fertig);
  }
  const blaettere = d => waehleStrasse((nurStr + d + SEK.strassen.length) % SEK.strassen.length);
  $('sw-vor').addEventListener('click', () => blaettere(1));
  $('sw-zurueck').addEventListener('click', () => blaettere(-1));
  $('sw-alle').addEventListener('click', () => waehleStrasse(null));
  $('sw-mitte').addEventListener('click', () => { schliesseBlatt(); if ($('karte-box').hidden) $('liste').scrollTop = 0; else passeKarteAn(); });

  function zeigeHausAufKarte(st, h) {
    zeigeTab('karte'); folge(false); kartenStr = nurStr;
    setTimeout(() => { zeigeBlatt(st, h);
      if (h.ll) { // Haus in die Mitte des Kartenteils, den das Fenster frei lässt
        const z = Math.max(karte.getZoom(), 18), verdeckt = $('blatt').offsetHeight / 2;
        karte.setView(karte.unproject(karte.project(h.ll, z).add(drehung.zuKarte(L.point(0, verdeckt))), z), z, { animate: false });
      } }, 50);
  }

  // ------------------------------------------------------------ Haus-Blatt
  const COS = Math.cos(48.26 * Math.PI / 180), M = 111320; // Meter je Grad, für die kleine Gemeinde genau genug
  const meter = (a, b) => Math.hypot((a[0] - b[0]) * M, (a[1] - b[1]) * M * COS);
  function punktAufStrasse(ll, linien) {
    let best = null, d = Infinity;
    for (const l of linien) for (let i = 0; i < l.length - 1; i++) {
      const vy = (l[i + 1][0] - l[i][0]) * M, vx = (l[i + 1][1] - l[i][1]) * M * COS, py = (ll[0] - l[i][0]) * M, px = (ll[1] - l[i][1]) * M * COS;
      const q = vx * vx + vy * vy, t = q ? Math.max(0, Math.min(1, (px * vx + py * vy) / q)) : 0;
      const p = [l[i][0] + t * (l[i + 1][0] - l[i][0]), l[i][1] + t * (l[i + 1][1] - l[i][1])], e = meter(ll, p);
      if (e < d) { d = e; best = p; }
    }
    return best && { p: best, d };
  }
  /** Ziel für die Navi-App: Punkt auf der eigenen Straße vor dem Haus. Mit der Hausmitte als Ziel führt die Navi-App
   *  bei Häusern zwischen zwei Straßen sonst oft in die falsche. Abgelegene Höfe: direkt das Haus. */
  function navZiel(st, h) {
    if (h && h.ll) { const s = punktAufStrasse(h.ll, st.linien); return s && s.d <= 80 ? s.p : h.ll; }
    if (st.ort) return st.ort;
    const lang = st.linien.slice().sort((a, b) => b.length - a.length)[0];
    return lang ? lang[Math.floor(lang.length / 2)] : null;
  }
  /** Ohne Startpunkt: die Navi-App nimmt immer den aktuellen Standort des Handys */
  function routeLink(ll, zuFuss) {
    const q = `${ll[0].toFixed(6)},${ll[1].toFixed(6)}`, ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document)) return `https://maps.apple.com/?daddr=${q}&dirflg=${zuFuss ? 'w' : 'd'}`;
    return `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=${zuFuss ? 'walking' : 'driving'}`;
  }
  function setzeNavi(ll) {
    $('b-navi').hidden = $('b-route').hidden = $('b-fuss').hidden = !ll;
    if (ll) { $('b-route').href = routeLink(ll, false); $('b-fuss').href = routeLink(ll, true); }
  }
  function zeigeBlatt(st, h) { blatt = { st, h, rollen: erwartet(st, h) }; fuelleBlatt(); $('b-rollen').hidden = false; $('blatt').hidden = false; }
  function fuelleBlatt() {
    const { st, h } = blatt, x = eintrag(st, h), fehlt = x === FEHLT, e = fehlt ? undefined : x, hh = erwartet(st, h), vj = vorjahr(st, h), weg = e && !+e.r;
    if (e) blatt.rollen = +e.r || 0;
    $('b-adresse').textContent = `${st.name} ${h.nr}`;
    const info = [];
    if (SEK.sektionen) info.push(esc(`${sekVon.get(st).id} · ${teamDerSektion(sekVon.get(st)) || 'kein Team'}`));
    if (fehlt) info.push(`<span class="warn">✕ Bei der Austragung ${esc(VORJAHR.name)} war hier kein Haus.</span> Gibt es doch eines, unten eintragen, dann zählt es wieder mit.`);
    else if (weg) info.push(`<span class="warn">✕ Gibt es nicht mehr (0 Rollen), ${vor(e.t)}${teamName(e.v) ? ' von ' + esc(teamName(e.v)) : ''}</span>`);
    else if (e) info.push(`<span class="gut">✓ ${rollenText(blatt.rollen)} eingeworfen, ${vor(e.t)}${teamName(e.v) ? ' von ' + esc(teamName(e.v)) : ''}</span>`);
    else if (vj) info.push(`Im Vorjahr ${rollenText(vj)}`);
    else if (hh > 1) info.push(`Laut Liste ${hh} Haushalte`);
    if (h.hinweis) info.push(/prüfen/.test(h.hinweis) ? `<span class="warn">${esc(h.hinweis)}</span>` : esc(h.hinweis));
    if (st.bemerkung) info.push(esc(st.bemerkung));
    if (!h.ll) info.push('Lage nicht bekannt – Navigation führt zur Straße.');
    else if (position) { const d = meter(position, h.ll); info.push(`${d < 1000 ? Math.round(d / 5) * 5 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'} von dir entfernt (Luftlinie)`); }
    $('b-info').innerHTML = info.join('<br>');
    $('b-anzahl').textContent = blatt.rollen; $('b-einheit').textContent = blatt.rollen === 1 ? 'Rolle' : 'Rollen';
    $('b-minus').disabled = blatt.rollen <= (fehlt ? 1 : 0); $('b-plus').disabled = blatt.rollen >= MAX_ROLLEN;
    const b = $('b-erledigt'); b.classList.toggle('ok', !!e);
    b.textContent = e ? 'Rückgängig machen' : fehlt ? `Haus gibt es: ${rollenText(blatt.rollen)} eingeworfen` : blatt.rollen ? `${rollenText(blatt.rollen)} eingeworfen` : '✕ Gibt es nicht mehr (0 Rollen)';
    b.onclick = () => { if (e) { blatt.rollen = hh; trageEin(st, h, null); } else trageEin(st, h, blatt.rollen); };
    $('b-weg').hidden = !!weg || fehlt || (!e && !blatt.rollen); $('b-weg').onclick = () => trageEin(st, h, 0);
    setzeNavi(navZiel(st, h));
    $('b-osm').href = h.ll ? `https://www.openstreetmap.org/?mlat=${h.ll[0]}&mlon=${h.ll[1]}#map=19/${h.ll[0]}/${h.ll[1]}` : st.link;
  }
  function rollenAendern(d) {
    if (!blatt) return;
    blatt.rollen = Math.min(MAX_ROLLEN, Math.max(0, blatt.rollen + d));
    if (echterEintrag(blatt.st, blatt.h)) trageEin(blatt.st, blatt.h, blatt.rollen); else fuelleBlatt();
  }
  $('b-minus').addEventListener('click', () => rollenAendern(-1));
  $('b-plus').addEventListener('click', () => rollenAendern(1));
  function zeigeOrtBlatt(st) {
    blatt = null; $('b-rollen').hidden = $('b-weg').hidden = true;
    $('b-adresse').textContent = st.name;
    $('b-info').innerHTML = esc(st.bemerkung || 'Wohnplatz ohne bekannte Hausnummern – Häuser in den Notizen eintragen.');
    const b = $('b-erledigt'); b.textContent = 'Zur Liste'; b.classList.remove('ok'); b.onclick = () => { schliesseBlatt(); zeigeTab('liste'); };
    setzeNavi(st.ort); $('b-osm').href = st.link;
    $('blatt').hidden = false;
  }
  function schliesseBlatt() { $('blatt').hidden = true; blatt = null; }
  $('b-zu').addEventListener('click', schliesseBlatt);

  // ------------------------------------------------------------ Standort
  // ◎ zentriert immer auf den eigenen Standort und folgt ihm, bis jemand die Karte verschiebt. Aus geht er beim Verlassen der Sektion.
  // Solange der Live-Standort geteilt wird (standort.js), läuft die Ortung auch außerhalb der Sektion weiter.
  let punkt = null, kreis = null, wache = null, position = null, genau = 0, folgt = false, zeigtMich = false;
  function stoppeStandort() {
    zeigtMich = false; if (punkt) { punkt.remove(); kreis.remove(); punkt = kreis = null; } folge(false); pruefeOrtung();
  }
  /** Ortung ein- oder ausschalten, je nachdem ob sie gebraucht wird */
  function pruefeOrtung() {
    if (zeigtMich || Standort.teilt) { if (wache == null && navigator.geolocation) starteWache(); }
    else if (wache != null) { navigator.geolocation.clearWatch(wache); wache = null; position = null; }
  }
  /** Eigenen Punkt auf der Karte der offenen Sektion zeigen */
  function zeigeMich() { if (!SEK) return; zeigtMich = true; pruefeOrtung(); zeichneMich(); folge(folgt); }
  function zeichneMich() {
    if (!zeigtMich || !position) return;
    if (!punkt) {
      kreis = L.circle(position, { radius: genau, color: '#2b7bff', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(karte);
      punkt = L.marker(position, { icon: L.divIcon({ className: '', html: '<div class="standort"></div>', iconSize: [18, 18] }), interactive: false }).addTo(karte);
    } else { punkt.setLatLng(position); kreis.setLatLng(position).setRadius(genau); }
  }
  function folge(an) { folgt = an; $('k-standort').classList.toggle('aktiv', an); $('k-standort').classList.toggle('an', zeigtMich && !an); }
  function zentriere() { karte.setView(position, Math.max(karte.getZoom(), 17)); }
  function starteWache() {
    if (wache != null) navigator.geolocation.clearWatch(wache);
    wache = navigator.geolocation.watchPosition(p => {
      const erst = !position; position = [p.coords.latitude, p.coords.longitude]; genau = p.coords.accuracy;
      Standort.melde(position, genau); zeichneMich();
      if (folgt) { if (erst) zentriere(); else karte.panTo(position); }
      if (erst && zeigtMich && genau > 100) toast(`Standort noch ungenau (± ${Math.round(p.coords.accuracy)} m), wird gleich besser`, 4000);
      if (blatt) fuelleBlatt();
    }, e => {
      Standort.gestoert();
      if (e.code === 1) { if (Standort.teilt) Standort.aus(); stoppeStandort(); toast('Standort ist gesperrt. Bitte in den Einstellungen des Browsers für diese Seite erlauben.', 6000); }
      else if (!position && zeigtMich) toast('Noch kein GPS-Empfang, Suche läuft weiter …', 4000);
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }
  $('k-standort').addEventListener('click', () => {
    if (!navigator.geolocation) { toast('Standort wird von diesem Gerät nicht unterstützt'); return; }
    zeigeMich(); folge(true); if (position) zentriere(); else toast('Standort wird gesucht …');
  });
  // Handys halten die Ortung im Hintergrund an (z. B. während die Navi-App offen ist): beim Zurückkommen neu starten
  document.addEventListener('visibilitychange', () => { if (!document.hidden && wache != null) starteWache(); });

  // ------------------------------------------------------------ Live-Standort der anderen
  const andereAufKarte = new Map(); // Handy -> Schild mit dem Teamnamen
  let ziel = null;                  // Ort, der nach dem Öffnen einer Sektion gezeigt wird
  function zeigeAndere() {
    if (!SEK) { Standort.zeichne(); return; }
    const l = Standort.andere(), da = new Set(l.map(x => x.id));
    for (const [id, m] of andereAufKarte) if (!da.has(id)) { m.remove(); andereAufKarte.delete(id); }
    for (const x of l) {
      let m = andereAufKarte.get(x.id);
      if (!m) { m = L.tooltip({ permanent: true, direction: 'center', className: 'team-schild', interactive: false, opacity: 1 }).setLatLng(x.ll).addTo(karte); andereAufKarte.set(x.id, m); }
      const frisch = Date.now() - x.t < 3 * 60000;
      m.setLatLng(x.ll).setContent(`<span class="${frisch ? '' : 'alt'}">🚚 ${esc(x.name)}${frisch ? '' : `, ${vor(x.t)}`}</span>`);
    }
  }
  setInterval(() => { if (DATEN && SEK) zeigeAndere(); }, 60000); // „vor x Min.“
  function naechstesHaus(ll) {
    let best = null, d = Infinity;
    for (const s of DATEN.sektionen) for (const st of s.strassen) for (const h of st.haeuser) if (h.ll) { const e = meter(ll, h.ll); if (e < d) { d = e; best = { s, st, h }; } }
    return best && Object.assign(best, { d });
  }
  /** Ort in Worten, z. B. „bei Hauptstraße 12 (A02)“ */
  function ortText(ll) {
    const x = naechstesHaus(ll); if (!x || x.d > 2000) return 'außerhalb der Gemeinde';
    return `${x.d > 100 ? 'in der Nähe von' : 'bei'} ${x.st.name} ${x.h.nr} (${x.s.id})`;
  }
  /** Von der Übersicht aus: nächste Sektion öffnen und den Ort in die Mitte nehmen */
  function zeigeOrt(ll) { const x = naechstesHaus(ll); if (!x) return; ziel = ll; location.hash = x.s.id; }
  /** Für den Chat: woran ich gerade arbeite */
  const woBinIch = () => !SEK ? '' : `${SEK.id} ${SEK.sektionen ? '' : SEK.titel}${nurStr != null ? ', ' + SEK.strassen[nurStr].name : ''}: `;

  // ------------------------------------------------------------ Menü, Teilen, Zurücksetzen
  function dialog(html) { $('dialog-inhalt').innerHTML = html; $('dialog').hidden = false; }
  function dialogZu() { $('dialog').hidden = true; }
  $('dialog').addEventListener('click', e => { if (e.target === $('dialog') || e.target.closest('[data-zu]')) dialogZu(); });
  $('menue').addEventListener('click', () => {
    const z = zaehle(SEK), alle = !!SEK.sektionen, tid = alle ? '' : sekStand(SEK.id).team;
    dialog(`<h2>${esc(SEK.id)} · ${esc(SEK.titel)}</h2>
      <p>${z.ok} von ${z.n} Häusern erledigt · ${rollenText(z.rollen)}</p>
      ${alle ? '' : `<label class="team-wahl gross"><span>Team</span><select id="m-team">${teamAuswahl(tid, SEK.team || 'noch niemand')}</select></label>
      <button class="menue-punkt" id="m-link">Link zu dieser Sektion schicken</button>`}
      ${Stand.gemeinsam && !beendet() ? `<button class="menue-punkt" id="m-ort">📍 Meinen Standort teilen: ${Standort.teilt ? 'an, ausschalten' : 'aus, einschalten'}</button>` : ''}
      <button class="menue-punkt" id="m-teilen">Rückmeldung an den Verein senden</button>
      <button class="menue-punkt" id="m-hilfe">So funktioniert’s</button>
      ${(Stand.gemeinsam && !Stand.chef) || beendet() ? '' : `<button class="menue-punkt rot" id="m-reset">${alle ? 'Sektion' : 'Alle Häuser dieser Sektion'} zurücksetzen</button>`}
      <button class="menue-punkt" data-zu>Schließen</button>`);
    const id = SEK.id;
    if (!alle) $('m-team').onchange = e => {
      const wert = e.target.value;
      if (wert === '+') neuesTeam(t => setzeTeam(id, t)); else { setzeTeam(id, wert); dialogZu(); }
    };
    if (!alle) $('m-link').onclick = () => { dialogZu(); linkTeilen(id); };
    $('m-teilen').onclick = () => { dialogZu(); teilen(); };
    if ($('m-ort')) $('m-ort').onclick = () => { dialogZu(); Standort.umschalten(); };
    $('m-hilfe').onclick = hilfe;
    if ($('m-reset')) $('m-reset').onclick = () => {
      if (Stand.gemeinsam) { Chef.zuruecksetzen(alle ? SEK.sektionen[0].id : id); return; }
      dialog(`<h2>Wirklich zurücksetzen?</h2><p>Alle Haken der Sektion ${esc(id)} werden gelöscht. Die Notizen bleiben.</p>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="m-ja">Zurücksetzen</button></div>`);
      $('m-ja').onclick = () => {
        const a = {}; for (const k in sekStand(id).haus || {}) a[`${sekPfad(id)}/haus/${k}`] = null;
        aendere(a); dialogZu(); toast('Zurückgesetzt');
      };
    };
  });
  function hilfe() {
    dialog(`<h2>So funktioniert’s</h2>
      <p><b>Karte:</b> Gelb sind die Straßen und Häuser deiner Sektion. Haus antippen, Rollen einstellen, „eingeworfen“ drücken. Erledigte Häuser werden grün.</p>
      <p><b>Straße für Straße:</b> Straße auf der Karte antippen, dann ist nur noch sie zu sehen, auch in der Liste. Mit ‹ und › zur nächsten, mit „Alle“ zurück zur ganzen Sektion.</p>
      <p><b>Rollen:</b> Wohnen mehrere Familien im Haus, mit <b>+</b> die Zahl erhöhen. Das geht auch noch nach dem Abhaken. 0 heißt: Das Haus gibt es nicht mehr. Es wird grau mit ✕ angezeigt und zählt ab dem nächsten Jahr nicht mehr mit. Steht dort doch wieder eines: antippen und Rollen eintragen.</p>
      <p><b>🚚 Rollen im Auto:</b> In der Übersicht eintragen, wie viele Rollen du einlädst oder an ein anderes Team abgibst. Beim Abhaken wird automatisch heruntergezählt. Alle sehen, wer noch Rollen hat und wem welche fehlen.</p>
      <p><b>Liste:</b> Haus antippen = abhaken (mit so vielen Rollen wie im Vorjahr, sonst 1). Danach daneben mit − und + die Rollen einstellen. 📍 zeigt das Haus auf der Karte.</p>
      <p><b>Teams:</b> In der Übersicht bei jeder Sektion auswählen, wer sie austrägt. Unter „Dieses Handy“ stellst du ein, zu welchem Team du gehörst.</p>
      <p><b>◎ Standort:</b> Springt immer zu dir und folgt dir. Karte verschieben hält das Folgen an, ◎ holt dich zurück.</p>
      <p><b>Karte drehen:</b> Mit zwei Fingern drehen. Der Kompass rechts stellt sie wieder nach Norden.</p>
      ${Stand.gemeinsam ? `<p><b>💬 Chat:</b> Oben rechts. Alle Teams lesen mit. „🍺 Bier hier“ hängt deinen Standort an, die anderen können direkt hinfahren.</p>
      <p><b>📍 Standort teilen:</b> In der Übersicht einschalten, dann sehen die anderen auf der Karte, wo du bist. Nur solange die App offen ist.</p>` : ''}
      <p><b>Navigation:</b> Haus antippen, dann „Mit dem Auto“ oder „Zu Fuß“. Die Navi-App führt von deinem Standort zur richtigen Straße vor dem Haus.</p>
      <p><b>Rosa umrandet:</b> Wohnhaus ohne eigene Hausnummer – bitte prüfen, ob dort jemand wohnt.</p>
      <p><b>Speichern:</b> ${Stand.gemeinsam ? 'Alle Handys sehen denselben Stand. Ohne Netz einfach weitermachen, die Haken werden später gesendet.' : 'Die Haken bleiben nur auf diesem Handy gespeichert. Am Ende „Rückmeldung senden“ antippen.'}</p>
      <a class="menue-punkt" href="anleitung.html">Anleitung mit Bildern</a>
      <button class="menue-punkt" data-zu>Schließen</button>`);
  }
  function rueckmeldungText() {
    const z = zaehle(SEK), offen = [], mehr = [], team = SEK.sektionen ? '' : teamDerSektion(SEK), notiz = notizen.filter(n => n.el.value.trim()).map(n => (SEK.sektionen ? n.sek.id + ': ' : '') + n.el.value.trim()).join('\n');
    for (const st of SEK.strassen) {
      const o = st.haeuser.filter(h => !istErledigt(st, h)).map(h => h.nr); if (o.length) offen.push(`${st.name} ${o.join(', ')}`);
      const m = st.haeuser.filter(h => { const e = eintrag(st, h); return e && e !== FEHLT && e.r !== 1; }).map(h => `${h.nr} (${eintrag(st, h).r})`); if (m.length) mehr.push(`${st.name} ${m.join(', ')}`);
    }
    let t = `Gelbe Säcke${runde().name ? ' ' + runde().name : ''} – Sektion ${SEK.id} ${SEK.titel}${team ? `\nTeam: ${team}` : ''}\nErledigt: ${z.ok} von ${z.n} Häusern, ${rollenText(z.rollen)}`;
    if (mehr.length) t += `\n\nAndere Anzahl als 1 Rolle:\n${mehr.join('\n')}`;
    t += offen.length ? `\n\nNoch offen:\n${offen.join('\n')}` : '\n\nAlle Häuser erledigt.';
    if (notiz) t += `\n\nNotizen:\n${notiz}`;
    return t;
  }
  function teilen() {
    const text = rueckmeldungText();
    if (navigator.share) { navigator.share({ title: `Gelbe Säcke ${SEK.id}`, text }).catch(() => { /* abgebrochen */ }); return; }
    textDialog('Rückmeldung', 'Text kopieren und per WhatsApp oder E-Mail an den Verein schicken.', text);
  }
  function textDialog(titel, erklaerung, text) {
    dialog(`<h2>${esc(titel)}</h2><p>${esc(erklaerung)}</p><textarea id="r-text" class="feld" rows="7" readonly></textarea>
      <div class="reihe"><button class="knopf" data-zu>Schließen</button><button class="knopf voll" id="r-kopie">Kopieren</button></div>`);
    $('r-text').value = text;
    $('r-kopie').onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Kopiert'), () => { $('r-text').select(); toast('Bitte markierten Text kopieren'); }); };
  }
  let toastTimer = null;
  function toast(t, dauer) {
    let el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, dauer || 2200);
  }

  // ------------------------------------------------------------ Offline-Betrieb
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Modus */ });
})();
