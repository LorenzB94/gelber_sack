/* Chef-Bereich: Auswertung und Rangliste drucken, Änderungen rückgängig machen, zurücksetzen, Sicherungen, neues Jahr.
 * Alle Eingriffe laufen über Stand.chefSchreibe(): Die Datenbank prüft das Master-Passwort, nicht nur diese Oberfläche. */
window.Chef = (function () {
  'use strict';
  let G = null; // Helfer aus app.js
  const zweistellig = n => String(n).padStart(2, '0');
  const zeit = t => { const d = new Date(t); return `${zweistellig(d.getDate())}.${zweistellig(d.getMonth() + 1)}. ${zweistellig(d.getHours())}:${zweistellig(d.getMinutes())}`; };
  const jetzt = () => new Date().toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
  const ZURUECK = '<button class="menue-punkt" id="c-zurueck">‹ Chef-Bereich</button>';
  const jahrName = r => r.name ? `Austragung ${r.name}` : 'Testlauf';

  // ------------------------------------------------------------ Anmelden und Menü
  function oeffne() {
    if (Stand.chef) { menue(); return; }
    G.dialog(`<h2>Chef-Bereich</h2><p>Nur mit Master-Passwort. Es bleibt gültig, bis du diesen Tab schließt oder dich abmeldest.</p>
      <form id="c-form"><input id="c-pw" type="password" class="feld" autocomplete="current-password" autocapitalize="none" spellcheck="false" aria-label="Master-Passwort">
      <p id="c-fehler" class="z-fehler" role="alert"></p>
      <div class="reihe"><button type="button" class="knopf" data-zu>Abbrechen</button><button class="knopf voll">Anmelden</button></div></form>`);
    G.$('c-pw').focus();
    G.$('c-form').onsubmit = async e => {
      e.preventDefault(); const f = G.$('c-fehler'); f.textContent = 'Wird geprüft …';
      const erg = await Stand.chefAnmelden(G.$('c-pw').value);
      if (erg === 'ok') { G.zeigeStart(); menue(); return; }
      f.textContent = erg === 'falsch' ? 'Passwort falsch, oder die neuen Datenbank-Regeln sind noch nicht veröffentlicht.' : 'Keine Verbindung. Der Chef-Bereich braucht Internet.';
    };
  }
  function menue() {
    const r = G.runde(), zu = G.beendet(), stopp = G.gesperrt();
    const neu = '<button class="menue-punkt" id="c-jahr">🆕 Neue Austragung starten</button>';
    G.dialog(`<h2>Chef-Bereich</h2><p>${G.esc(jahrName(r))}${zu ? ` · beendet am ${zeit(zu)}` : stopp ? ` · <b class="be-warn">gestoppt seit ${zeit(stopp)}</b>` : ''}</p>
      ${zu ? neu : `<button class="gross-knopf c-stopp${stopp ? '' : ' an'}" id="c-stopp">${stopp ? '▶ Weiter: Änderungen wieder erlauben' : '⏸ Stopp: Änderungen sperren'}</button>`}
      <button class="menue-punkt" id="c-ort-a">🗺 Aichhalden gesamt (Karte und Liste)</button>
      <button class="menue-punkt" id="c-ort-r">🗺 Rötenberg gesamt (Karte und Liste)</button>
      <button class="menue-punkt" id="c-bericht">🖨 Auswertung ansehen und drucken</button>
      <button class="menue-punkt" id="c-rang">🏆 Rangliste ansehen, drucken und teilen</button>
      <button class="menue-punkt" id="c-ende">${zu ? '🔓 Austragung wieder öffnen' : '🏁 Austragung beenden'}</button>
      ${zu ? '' : `<button class="menue-punkt" id="c-protokoll">↩ Letzte Änderungen rückgängig machen</button>
      <button class="menue-punkt" id="c-sicherung">🗄 Sicherungen und Wiederherstellen</button>
      <button class="menue-punkt" id="c-teams">Teams anlegen und entfernen</button>
      <button class="menue-punkt rot" id="c-reset">Sektion oder alles zurücksetzen</button>`}
      ${zu ? '' : neu}
      <button class="menue-punkt" id="c-ab">Abmelden</button>
      <button class="menue-punkt" data-zu>Schließen</button>`);
    const ort = name => () => { G.dialogZu(); location.hash = name; };
    const k = { 'c-ort-a': ort('Aichhalden'), 'c-ort-r': ort('Rötenberg'), 'c-bericht': () => { G.dialogZu(); bericht(); }, 'c-rang': () => { G.dialogZu(); bericht('', true); }, 'c-stopp': e => stoppe(e.target, !stopp), 'c-ende': zu ? wiederOeffnen : beenden, 'c-protokoll': protokoll, 'c-sicherung': sicherungen, 'c-teams': G.verwalteTeams, 'c-reset': () => zuruecksetzen(''), 'c-jahr': neuesJahr, 'c-ab': () => { Stand.chefAbmelden(); G.dialogZu(); G.zeigeStart(); G.toast('Abgemeldet'); } };
    for (const id in k) if (G.$(id)) G.$(id).onclick = k[id]; // nach dem Beenden fehlen die Punkte, die etwas ändern
  }
  /** Stopp gilt für alle Handys sofort, auch in der Datenbank. Chat und Live-Standort laufen weiter */
  async function stoppe(b, an) {
    if (an && b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich für alle stoppen?'; return; }
    if (await tue(b, () => Stand.chefSchreibe({ gesperrt: an ? Date.now() : null }), an ? 'Gestoppt – niemand kann mehr etwas ändern' : 'Weiter geht’s – Änderungen sind wieder erlaubt')) G.dialogZu();
  }
  const zurueckKnopf = () => { G.$('c-zurueck').onclick = menue; };

  /** Führt eine Chef-Aktion aus, sperrt solange den Knopf und meldet Fehler */
  async function tue(knopf, aktion, fertig) {
    knopf.disabled = true;
    try { await aktion(); if (fertig) G.toast(fertig, 3500); return true; } catch (e) { console.error(e); G.toast(`Nicht ausgeführt: ${e.message || 'keine Verbindung'}`, 5000); return false; } finally { knopf.disabled = false; }
  }

  // ------------------------------------------------------------ Sicherung
  /** Liefert die Einträge, die zusammen mit dem Eingriff in einem Zug geschrieben werden */
  async function sicherungsEintrag(grund) {
    const jahr = G.runde().id, [stand, ladung] = await Promise.all(['stand', 'ladung'].map(x => Stand.lade(`raum/${Stand.code}/${x}/${jahr}`))), id = Date.now().toString(36);
    if (!stand) return {};
    let ok = 0; for (const s in stand) ok += Object.keys(stand[s].haus || {}).length;
    return { [`/sicherung/${Stand.code}/liste/${id}`]: { t: Date.now(), grund, jahr, haeuser: ok }, [`/sicherung/${Stand.code}/daten/${id}`]: stand, [`/sicherung/${Stand.code}/ladung/${id}`]: ladung };
  }
  async function sicherungen() {
    G.dialog('<h2>Sicherungen</h2><p>Wird geladen …</p>');
    let l; try { l = await Stand.lade(`sicherung/${Stand.code}/liste`) || {}; } catch (e) { G.dialog(`<h2>Sicherungen</h2><p>Keine Verbindung.</p>${ZURUECK}`); zurueckKnopf(); return; }
    const jahr = G.runde().id, ids = Object.keys(l).filter(id => l[id].jahr === jahr).sort((a, b) => l[b].t - l[a].t);
    G.dialog(`<h2>Sicherungen</h2><p>Vor jedem Eingriff im Chef-Bereich entsteht automatisch eine Sicherung.</p>
      <button class="knopf voll" id="c-neu">Jetzt sichern</button>
      ${ids.map(id => `<div class="team-zeile"><span><b>${zeit(l[id].t)}</b> · ${l[id].haeuser} Häuser erledigt<br><span class="klein">${G.esc(l[id].grund)}</span></span><button class="knopf" data-id="${G.esc(id)}">Wiederherstellen</button></div>`).join('') || '<p>Noch keine Sicherung für diese Austragung.</p>'}${ZURUECK}`);
    zurueckKnopf();
    G.$('c-neu').onclick = async e => { if (await tue(e.target, async () => Stand.chefSchreibe(await sicherungsEintrag('von Hand gesichert')), 'Gesichert')) sicherungen(); };
    G.$('dialog-inhalt').querySelectorAll('[data-id]').forEach(b => { b.onclick = async () => {
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich?'; return; }
      const id = b.dataset.id;
      if (await tue(b, async () => {
        const [alt, lad] = await Promise.all(['daten', 'ladung'].map(x => Stand.lade(`sicherung/${Stand.code}/${x}/${id}`))); if (!alt) throw new Error('Sicherung ist leer');
        await Stand.chefSchreibe(Object.assign(await sicherungsEintrag(`vor Wiederherstellung vom ${zeit(l[id].t)}`), { [`stand/${jahr}`]: alt }, lad ? { [`ladung/${jahr}`]: lad } : {}));
      }, 'Stand wiederhergestellt')) sicherungen();
    }; });
  }

  // ------------------------------------------------------------ Zurücksetzen
  function zuruecksetzen(vorwahl) {
    G.dialog(`<h2>Zurücksetzen</h2><p>Haken und Rollen werden <b>bei allen Teams</b> gelöscht. Die Teams bleiben zugeteilt. Vorher wird automatisch gesichert.</p>
      <select id="c-wahl" class="feld" aria-label="Was zurücksetzen"><option value="">Alle Sektionen (auch Notizen und Rollen im Auto)</option>${G.sektionen.map(s => `<option value="${G.esc(s.id)}"${s.id === vorwahl ? ' selected' : ''}>${G.esc(s.id)} · ${G.esc(s.titel)}</option>`).join('')}</select>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-ja">Zurücksetzen</button></div>${ZURUECK}`);
    zurueckKnopf();
    G.$('c-wahl').onchange = () => { G.$('c-ja').dataset.sicher = ''; G.$('c-ja').textContent = 'Zurücksetzen'; };
    G.$('c-ja').onclick = async e => {
      const b = e.target, id = G.$('c-wahl').value;
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = id ? `${id} wirklich löschen?` : 'Wirklich alles löschen?'; return; }
      if (await tue(b, async () => {
        const a = await sicherungsEintrag(id ? `vor Zurücksetzen von ${id}` : 'vor Zurücksetzen aller Sektionen');
        if (!id) a[`ladung/${G.runde().id}`] = null;
        for (const s of G.sektionen) if (!id || s.id === id) { a[`${G.sekPfad(s.id)}/haus`] = null; if (!id) a[`${G.sekPfad(s.id)}/notiz`] = null; }
        await Stand.chefSchreibe(a);
      }, 'Zurückgesetzt')) menue();
    };
  }

  // ------------------------------------------------------------ Protokoll
  function beschreibe(e) {
    const [sek, art, ...rest] = e.p.split('/'), wert = w => w == null ? 'offen' : G.rollenText(w.r);
    if (art === 'haus') { const [str, nr] = rest.join('/').split('|'); return { wo: `${sek} · ${str} ${(nr || '').replace(/_/g, '/')}`, was: `${wert(e.a)} → ${wert(e.n)}` }; }
    if (art === 'team') return { wo: `${sek} · Team`, was: `${G.teamName(e.a) || 'niemand'} → ${G.teamName(e.n) || 'niemand'}` };
    return { wo: `${sek} · Notiz`, was: e.n ? `„${String(e.n).slice(0, 80)}“` : 'gelöscht' };
  }
  const gleich = (a, b) => { const n = x => x == null ? '' : typeof x === 'object' ? `${x.r}|${x.t}|${x.v}` : String(x); return n(a) === n(b); };
  async function protokoll() {
    G.dialog('<h2>Letzte Änderungen</h2><p>Wird geladen …</p>');
    const jahr = G.runde().id; let roh;
    try { roh = await Stand.lade(`protokoll/${Stand.code}/${jahr}`) || {}; } catch (e) { G.dialog(`<h2>Letzte Änderungen</h2><p>Keine Verbindung.</p>${ZURUECK}`); zurueckKnopf(); return; }
    const alle = Object.keys(roh).map(id => Object.assign({ id }, roh[id])).sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1));
    G.dialog(`<h2>Letzte Änderungen</h2><p>↩ nimmt nur diese Änderung zurück. „Ab hier“ nimmt sie <b>und alle neueren</b> der gewählten Sektion zurück.</p>
      <select id="c-filter" class="feld" aria-label="Sektion"><option value="">Alle Sektionen</option>${G.sektionen.map(s => `<option value="${G.esc(s.id)}">${G.esc(s.id)} · ${G.esc(s.titel)}</option>`).join('')}</select>
      <div id="c-liste"></div>${ZURUECK}`);
    zurueckKnopf();
    let sichtbar = [];
    const zeichne = () => {
      const f = G.$('c-filter').value; sichtbar = alle.filter(e => !f || e.p.startsWith(f + '/'));
      G.$('c-liste').innerHTML = sichtbar.slice(0, 200).map((e, i) => { const b = beschreibe(e); return `<div class="team-zeile"><span><b>${G.esc(b.wo)}</b><br>${G.esc(b.was)}<br><span class="klein">${zeit(e.t)}${e.v === 'chef' ? ' · Chef' : G.teamName(e.v) ? ' · ' + G.esc(G.teamName(e.v)) : ''}</span></span>
        <span class="c-knoepfe"><button class="knopf" data-eins="${i}" aria-label="Diese Änderung zurücknehmen">↩</button><button class="knopf" data-ab="${i}">Ab hier</button></span></div>`; }).join('') || '<p>Keine Änderungen aufgezeichnet.</p>';
      if (sichtbar.length > 200) G.$('c-liste').insertAdjacentHTML('beforeend', `<p>${sichtbar.length - 200} ältere Änderungen ausgeblendet. Sektion wählen, um sie zu sehen.</p>`);
    };
    G.$('c-filter').onchange = zeichne; zeichne();
    G.$('c-liste').onclick = async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const ab = b.dataset.ab != null, i = +(ab ? b.dataset.ab : b.dataset.eins), betroffen = ab ? sichtbar.slice(0, i + 1) : [sichtbar[i]];
      const ziel = {}; for (const e of betroffen) ziel[e.p] = e.a == null ? null : e.a; // von neu nach alt: der älteste Ausgangswert gewinnt
      const jetztWert = p => Stand.hole(`stand/${jahr}/${p}`);
      if (b.dataset.sicher !== '1') {
        b.dataset.sicher = '1';
        b.textContent = ab ? `${betroffen.length} zurück?` : gleich(jetztWert(betroffen[0].p), betroffen[0].n) ? 'Wirklich?' : 'Inzwischen geändert – trotzdem?';
        return;
      }
      if (await tue(b, async () => {
        const a = ab ? await sicherungsEintrag(`vor Zurücknehmen von ${betroffen.length} Änderungen`) : {}, basis = Date.now().toString(36); let n = 0;
        for (const p in ziel) {
          const alt = jetztWert(p); if (gleich(alt, ziel[p])) continue;
          a[`stand/${jahr}/${p}`] = ziel[p];
          const e = { t: Date.now(), p, v: 'chef' }; if (alt != null) e.a = alt; if (ziel[p] != null) e.n = ziel[p];
          a[`/protokoll/${Stand.code}/${jahr}/${basis}c${(n++).toString(36).padStart(4, '0')}`] = e;
        }
        if (!n) throw new Error('Steht schon auf dem alten Wert');
        await Stand.chefSchreibe(a);
      }, 'Rückgängig gemacht')) protokoll();
    };
  }

  // ------------------------------------------------------------ Austragung beenden
  /** Offene Häuser je Sektion, frisch vom Server und nicht nur aus dem Stand dieses Handys */
  async function offeneSektionen() {
    const raum = await Stand.lade(`raum/${Stand.code}`) || {};
    return auswerten((raum.stand || {})[G.runde().id] || {}, raum.teams || {}).map(s => { const x = summe(s.strassen); return { id: s.id, titel: s.titel, team: s.team, offen: x.n - x.ok }; }).filter(s => s.offen);
  }
  async function beenden() {
    const titel = '<h2>Austragung beenden</h2>';
    G.dialog(`${titel}<p>Wird geprüft …</p>`);
    let offen; try { offen = await offeneSektionen(); } catch (e) { G.dialog(`${titel}<p>Keine Verbindung.</p>${ZURUECK}`); zurueckKnopf(); return; }
    if (offen.length) {
      const n = offen.reduce((a, s) => a + s.offen, 0);
      G.dialog(`${titel}<p>Noch nicht möglich: <b>${n === 1 ? 'Ein Haus ist' : n + ' Häuser sind'} noch offen.</b> Beenden geht erst, wenn in Aichhalden und Rötenberg alle Häuser abgehakt sind.</p>
        ${offen.map(s => `<div class="team-zeile"><span><b>${G.esc(s.id)}</b> ${G.esc(s.titel)}<br><span class="klein">${G.esc(s.team || 'kein Team')}</span></span><b>${s.offen} offen</b></div>`).join('')}${ZURUECK}`);
      zurueckKnopf(); return;
    }
    G.dialog(`${titel}<p>Alle Häuser in Aichhalden und Rötenberg sind abgehakt. Nach dem Beenden kann <b>kein Team mehr etwas ändern</b>. Danach öffnet sich die Auswertung.</p>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-ja">Beenden</button></div>${ZURUECK}`);
    zurueckKnopf();
    G.$('c-ja').onclick = async e => {
      const b = e.target; if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich beenden?'; return; }
      if (await tue(b, async () => {
        if (Stand.status().offen) throw new Error('Dieses Handy hat noch nicht alles gesendet');
        if ((await offeneSektionen()).length) throw new Error('Inzwischen ist wieder ein Haus offen');
        await Stand.chefSchreibe(Object.assign(await sicherungsEintrag('beim Beenden der Austragung'), { [`beendet/${G.runde().id}`]: Date.now(), gesperrt: null }));
      }, 'Austragung beendet')) { G.dialogZu(); bericht(); }
    };
  }
  function wiederOeffnen() {
    G.dialog(`<h2>Wieder öffnen</h2><p>Danach können alle Teams wieder abhaken und ändern.</p>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-ja">Wieder öffnen</button></div>${ZURUECK}`);
    zurueckKnopf();
    G.$('c-ja').onclick = async e => { if (await tue(e.target, () => Stand.chefSchreibe({ [`beendet/${G.runde().id}`]: null }), 'Austragung wieder offen')) G.dialogZu(); };
  }

  // ------------------------------------------------------------ Neue Austragung (eine je Jahr)
  function neuesJahr() {
    const r = G.runde(), d = new Date();
    // Läuft das heutige Jahr schon, ist erst das nächste möglich
    const vorschlag = r.id === 'start' ? '2026-12-28' : +r.id >= d.getFullYear() ? `${+r.id + 1}-12-28` : `${d.getFullYear()}-${zweistellig(d.getMonth() + 1)}-${zweistellig(d.getDate())}`;
    G.dialog(`<h2>Neue Austragung starten</h2>
      ${r.name && !G.beendet() ? `<p class="be-warn">Achtung: ${G.esc(jahrName(r))} ist noch nicht beendet.</p>` : ''}
      <p>${G.esc(jahrName(r))} wird ins Archiv gelegt und bleibt dort unveränderlich zum Ausdrucken. Danach stehen alle Häuser auf offen, <b>bei allen Teams</b>. Die Teams bleiben zugeteilt.</p>
      ${r.name && G.VORJAHR.name !== r.name ? `<p class="be-warn">Die Vorgabe in der App stammt noch von ${G.esc(G.VORJAHR.name || 'keinem Jahr')}. Lade die Jahresübersicht herunter und übernimm sie ins Projekt, damit Rollen und fehlende Häuser aus ${G.esc(r.name)} vorgegeben sind.</p><button class="knopf" id="c-md">Jahresübersicht (.md) herunterladen</button>` : ''}
      <form id="c-form"><label class="klein" for="c-tag">Tag der Austragung</label><input id="c-tag" type="date" class="feld" required value="${vorschlag}">
      <p class="z-fehler" id="c-fehler" role="alert"></p>
      <div class="reihe"><button type="button" class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-start">Starten</button></div></form>${ZURUECK}`);
    zurueckKnopf();
    if (G.$('c-md')) G.$('c-md').onclick = () => speichereMd(r.name, mitFehlenden(Stand.hole(`stand/${r.id}`) || {}));
    G.$('c-form').onsubmit = async e => {
      e.preventDefault(); const tag = G.$('c-tag').value, jahr = tag.slice(0, 4), b = G.$('c-start'), f = G.$('c-fehler'); f.textContent = '';
      if (jahr === r.id) { f.textContent = `Die Austragung ${jahr} gibt es schon, je Jahr ist eine möglich. Zum Leeren „Sektion oder alles zurücksetzen“ verwenden.`; return; }
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = `${jahr} wirklich starten?`; return; }
      const ok = await tue(b, async () => {
        const [da, raum] = await Promise.all([Stand.lade(`archiv/${Stand.code}/${jahr}/id`), Stand.lade(`raum/${Stand.code}`)]);
        if (da) throw new Error(`${jahr} liegt schon im Archiv`);
        const stand = mitFehlenden(((raum || {}).stand || {})[r.id] || {}), ladung = ((raum || {}).ladung || {})[r.id] || null, teams = (raum || {}).teams || {};
        const a = {
          [`/archiv/${Stand.code}/${r.id}`]: { id: r.id, name: r.name || '', proRolle: r.proRolle || null, beendet: G.beendet() || Date.now(), stand, teams, ladung, gespann: ((raum || {}).gespann || {})[r.id] || null, sektionen: auswerten(stand, teams) },
          [`stand/${r.id}`]: null, [`ladung/${r.id}`]: null, [`beendet/${r.id}`]: null, [`gespann/${r.id}`]: null, [`chat/${r.id}`]: null, standort: null, gesperrt: null, runde: { id: jahr, name: tag.split('-').reverse().join('.'), proRolle: r.proRolle || null }
        };
        for (const s of G.sektionen) { const t = (stand[s.id] || {}).team; if (t && teams[t] && !teams[t].weg) a[`stand/${jahr}/${s.id}/team`] = t; }
        await Stand.chefSchreibe(a);
      }, `Austragung ${jahr} gestartet`);
      if (ok) { G.dialogZu(); G.zeigeStart(); }
    };
  }

  // ------------------------------------------------------------ Auswertung
  function auswerten(stand, teams) {
    return G.sektionen.map(s => {
      const x = stand[s.id] || {}, haus = x.haus || {};
      return { id: s.id, titel: s.titel, ortsteil: s.ortsteil, strecke: strecke(s.id), // Strecke mit ins Archiv, damit alte Ranglisten gleich bleiben
        team: ((teams[x.team] || {}).name) || s.team || '', notiz: x.notiz || '',
        strassen: s.strassen.map(st => { let n = 0, ok = 0, r = 0; for (const h of st.haeuser) { const e = haus[G.hausKey(st, h)]; if (e) { ok++; r += +e.r || 0; } if (e || G.vorjahr(st, h) !== 0) n++; } return { name: st.name, n, ok, r }; }) };
    });
  }
  // ------------------------------------------------------------ Jahresübersicht (.md) für das Projekt
  /** Stand samt der Häuser, die schon im Vorjahr fehlten und deshalb keinen eigenen Eintrag haben */
  function mitFehlenden(stand) {
    const neu = JSON.parse(JSON.stringify(stand));
    for (const s of G.sektionen) for (const st of s.strassen) for (const h of st.haeuser) {
      const k = G.hausKey(st, h); if (G.vorjahr(st, h) !== 0 || ((neu[s.id] || {}).haus || {})[k]) continue;
      const x = neu[s.id] = neu[s.id] || {}; (x.haus = x.haus || {})[k] = { r: 0, t: 0, v: '' };
    }
    return neu;
  }
  /** Rollen je Sektion, Straße und Haus. tools/vorjahr-uebernehmen.ps1 liest die Tabellen wieder ein.
   *  Bewusst ohne Namen und Notizen, weil das Projekt öffentlich ist. */
  function jahresMd(name, stand) {
    const z = n => String(n), zeile = (...x) => `| ${x.join(' | ')} |`, teile = [], alles = { da: 0, weg: 0, offen: 0, r: 0 }, vgl = G.VORJAHR.name && G.VORJAHR.name !== name, oben = []; let vorSumme = 0;
    for (const s of G.sektionen) {
      const haus = (stand[s.id] || {}).haus || {}, x = { da: 0, weg: 0, offen: 0, r: 0 }, reihen = []; let vor = 0;
      for (const st of s.strassen) {
        let da = 0, r = 0; const nr = st.haeuser.map(h => {
          const e = haus[G.hausKey(st, h)]; vor += G.vorjahr(st, h) || 0;
          if (e && !+e.r) { x.weg++; return `${h.nr}=0`; }
          da++; if (!e) { x.offen++; return `${h.nr}=?`; } r += +e.r; return `${h.nr}=${+e.r}`;
        });
        x.da += da; x.r += r; reihen.push(zeile(st.name, z(da), z(r), nr.join(', ')));
      }
      for (const k in x) alles[k] += x[k]; vorSumme += vor;
      oben.push(zeile(`${s.id} ${s.titel}`, z(x.da), z(x.weg), z(x.offen), `**${x.r}**`, ...(vgl ? [z(vor)] : [])));
      teile.push('', `## ${s.id} – ${s.titel}`, '', `${x.da} Häuser · ${x.r} Rollen · ${x.weg} nicht vorhanden${x.offen ? ` · ${x.offen} nicht ausgetragen` : ''}`, '', '| Straße | Häuser | Rollen | Rollen je Hausnummer |', '|---|---:|---:|---|', ...reihen);
    }
    return [`# Austragung ${name}`, '', `Stand ${jetzt()}. Diese Datei ist die Vorgabe für die nächste Austragung.`, '', 'Rollen je Hausnummer: `12=2` heißt 2 Rollen bei Nr. 12, `=0` Haus nicht vorhanden, `=?` nicht ausgetragen.', '',
      '## Rollen je Sektion', '', `| Sektion | Häuser | nicht vorhanden | nicht ausgetragen | Rollen |${vgl ? ` Rollen ${G.VORJAHR.name} |` : ''}`, `|---|---:|---:|---:|---:|${vgl ? '---:|' : ''}`, ...oben,
      zeile('**Gesamt**', z(alles.da), z(alles.weg), z(alles.offen), `**${alles.r}**`, ...(vgl ? [z(vorSumme)] : [])), ...teile, ''].join('\n');
  }
  function speichere(name, inhalt, typ) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([inhalt], { type: typ + ';charset=utf-8' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  /** 28.12.2026 -> 2026_12_28.md, so erwartet es der Ordner fahrer/ */
  function speichereMd(name, stand) {
    const datum = /^\d\d\.\d\d\.\d{4}$/.test(name || '') ? name.split('.').reverse().join('_') : 'Testlauf';
    speichere(`${datum}.md`, jahresMd(name || 'Testlauf', stand), 'text/markdown');
  }

  const summe = liste => liste.reduce((a, x) => ({ n: a.n + x.n, ok: a.ok + x.ok, r: a.r + x.r }), { n: 0, ok: 0, r: 0 });
  // ------------------------------------------------------------ Rangliste
  // Punkte je Sektion = (erledigte Häuser + Rollen) × Streckenfaktor. Kilometer und Faktoren: strecken.js
  const strecke = id => (window.STRECKEN || {})[id] || { km: 0, faktor: 1 };
  // Gespanne: Teams, die zusammen gefahren sind, zählen als eines. Ihre Punkte werden addiert und mit dem Faktor verrechnet.
  // Gespeichert unter raum/<Code>/gespann/<Jahr>/<id> = { teams: { <Team-Id>: true }, faktor }
  const GESPANN_FAKTOR = 0.9;
  const gespanne = (roh, teams) => Object.keys(roh || {}).map(id => ({ id, faktor: +roh[id].faktor || 1, namen: Object.keys(roh[id].teams || {}).map(t => (teams[t] || {}).name).filter(Boolean) }));
  function rangliste(sektionen, paare) {
    const teams = new Map(), ohne = [];
    for (const s of sektionen) {
      const x = summe(s.strassen), w = s.strecke || strecke(s.id), z = { id: s.id, titel: s.titel, n: x.n, ok: x.ok, r: x.r, km: w.km, faktor: w.faktor, p: Math.round((x.ok + x.r) * w.faktor) };
      if (!s.team) { ohne.push(z); continue; }
      const g = (paare || []).find(x => x.namen.includes(s.team)), name = g ? g.namen.join(' und ') : s.team;
      if (!teams.has(name)) teams.set(name, { name, faktor: g ? g.faktor : 1, sek: [], n: 0, ok: 0, r: 0, km: 0, p: 0 });
      const t = teams.get(name); t.sek.push(z); for (const k of ['n', 'ok', 'r', 'km', 'p']) t[k] += z[k];
    }
    for (const t of teams.values()) t.p = Math.round(t.p * t.faktor);
    const liste = [...teams.values()].sort((a, b) => b.p - a.p || a.name.localeCompare(b.name, 'de'));
    liste.forEach((t, i) => { t.platz = i && liste[i - 1].p === t.p ? liste[i - 1].platz : i + 1; }); // gleiche Punkte, gleicher Platz
    return { liste, ohne };
  }
  /** Rangliste als Text für WhatsApp und Ähnliches */
  function ranglisteText(name, liste) {
    const z = n => n.toLocaleString('de-DE');
    return [`🏆 Rangliste Gelbe Säcke ${name}`, '', ...liste.map(t => `${['🥇', '🥈', '🥉'][t.platz - 1] || t.platz + '.'} ${t.name}: ${z(t.p)} Punkte (${z(t.ok)} Häuser, ${z(t.r)} Rollen, ca. ${z(Math.round(t.km))} km)`),
      '', 'Punkte = (Häuser + Rollen) × Streckenfaktor', ...(liste.some(t => t.faktor !== 1) ? [`Zusammen gefahrene Teams: Summe × ${[...new Set(liste.filter(t => t.faktor !== 1).map(t => z(t.faktor)))].join(' bzw. ')}`] : [])].join('\n');
  }

  function gespannDialog() {
    const pfad = `gespann/${G.runde().id}`, roh = Stand.hole(pfad) || {}, liste = gespanne(roh, Stand.hole('teams') || {}), belegt = new Set(Object.values(roh).flatMap(g => Object.keys(g.teams || {})));
    const frei = G.teams().filter(t => !belegt.has(t.id) && G.sektionen.some(s => G.sekStand(s.id).team === t.id)), z = n => n.toLocaleString('de-DE');
    G.dialog(`<h2>Teams zusammenlegen</h2><p>Für Teams, die zusammen gefahren sind. In der Rangliste werden ihre Punkte addiert und mit dem Faktor malgenommen, weil sie es zu zweit beim Abhaken leichter hatten.</p>
      ${liste.map(g => `<div class="team-zeile"><span><b>${G.esc(g.namen.join(' und '))}</b><br><span class="klein">Faktor ${z(g.faktor)}</span></span><button class="knopf" data-weg="${G.esc(g.id)}">Trennen</button></div>`).join('')}
      ${frei.length > 1 ? `<form id="g-form">${frei.map(t => `<label class="g-team"><input type="checkbox" value="${G.esc(t.id)}"> ${G.esc(t.name)}</label>`).join('')}
        <label class="klein" for="g-f">Faktor</label><input id="g-f" class="feld" inputmode="decimal" value="${z(GESPANN_FAKTOR)}">
        <p class="z-fehler" id="g-fehler" role="alert"></p><button class="knopf voll l-breit" id="g-ja">Zusammenlegen</button></form>` : ''}
      <button class="menue-punkt" data-zu>Schließen</button>`);
    // Der Live-Strom liefert die Änderung kurz nach der Antwort, deshalb direkt mit dem neuen Wert weiterzeichnen
    const speichern = async (knopf, id, wert) => { if (await tue(knopf, () => Stand.chefSchreibe({ [`${pfad}/${id}`]: wert }), wert ? 'Zusammengelegt' : 'Getrennt')) { G.dialogZu(); setTimeout(() => bericht('', true), 600); } };
    G.$('dialog-inhalt').querySelectorAll('[data-weg]').forEach(b => { b.onclick = () => speichern(b, b.dataset.weg, null); });
    if (G.$('g-form')) G.$('g-form').onsubmit = e => {
      e.preventDefault(); const ids = [...G.$('g-form').querySelectorAll('input:checked')].map(x => x.value), f = Number(G.$('g-f').value.trim().replace(',', '.'));
      if (ids.length < 2) { G.$('g-fehler').textContent = 'Bitte mindestens zwei Teams auswählen.'; return; }
      if (!(f > 0 && f <= 2)) { G.$('g-fehler').textContent = 'Bitte einen Faktor zwischen 0 und 2 eingeben, z. B. 0,9.'; return; }
      speichern(G.$('g-ja'), 'g' + Date.now().toString(36), { teams: Object.fromEntries(ids.map(id => [id, true])), faktor: f });
    };
  }

  async function bericht(jahr, rang) {
    const aktiv = G.runde(), $ = G.$; let archiv = {}, d, ohneNetz = false;
    try { archiv = await Stand.lade(`archiv/${Stand.code}`, 'shallow=true') || {}; } catch (e) { ohneNetz = true; }
    if (jahr && jahr !== aktiv.id) { try { d = await Stand.lade(`archiv/${Stand.code}/${jahr}`); } catch (e) { G.toast('Keine Verbindung'); return; } }
    if (!d) { jahr = aktiv.id; d = { id: aktiv.id, name: aktiv.name, proRolle: aktiv.proRolle, teams: Stand.hole('teams'), gespann: Stand.hole(`gespann/${jahr}`), sektionen: auswerten(Stand.hole(`stand/${jahr}`) || {}, Stand.hole('teams') || {}) }; }
    const paare = gespanne(d.gespann, d.teams || {});
    const zahl = n => n.toLocaleString('de-DE'), offenN = Stand.status().offen;
    const jahre = [...new Set([aktiv.id, ...Object.keys(archiv)])].sort().reverse();
    let pro = +d.proRolle || 0;
    const zeichneRang = () => {
      const { liste, ohne } = rangliste(d.sektionen, paare), km = n => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const g = summe(d.sektionen.flatMap(s => s.strassen)), max = Math.max(1, ...liste.map(t => t.p));
      $('be-inhalt').innerHTML = `<div class="rang"><h1>Rangliste Gelbe Säcke ${G.esc(d.name || 'Testlauf')}</h1>
        <p class="klein">Gemeinde Aichhalden · Stand ${jetzt()} · ${zahl(g.ok)} Häuser · ${zahl(g.r)} Rollen${g.ok < g.n ? ` · <b>Zwischenstand, ${zahl(g.n - g.ok)} Häuser noch offen</b>` : ''}</p>
        <table><thead><tr><th>Platz</th><th>Team</th><th>Häuser</th><th>Rollen</th><th>km ca.</th><th>Faktor</th><th>Punkte</th></tr></thead>
        ${liste.map(t => `<tbody${t.platz < 4 ? ' class="vorn"' : ''}><tr class="r-team"><td>${t.platz}</td><td>${G.esc(t.name)}<div class="r-balken"><i style="width:${(100 * t.p / max).toFixed(1)}%"></i></div></td><td>${zahl(t.ok)}</td><td>${zahl(t.r)}</td><td>${km(t.km)}</td><td>${t.faktor === 1 ? '' : '× ' + t.faktor.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td><td>${zahl(t.p)}</td></tr>
        ${t.sek.map(s => `<tr class="r-sek"><td></td><td>${G.esc(s.id)} ${G.esc(s.titel)}</td><td>${zahl(s.ok)}</td><td>${zahl(s.r)}</td><td>${km(s.km)}</td><td>${s.faktor.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td><td>${zahl(s.p)}</td></tr>`).join('')}</tbody>`).join('')}</table>
        ${liste.length ? '' : '<p>Noch keiner Sektion ist ein Team zugeteilt.</p>'}
        ${ohne.length ? `<p class="klein">Ohne Team und deshalb nicht gewertet: ${ohne.map(s => G.esc(s.id)).join(', ')}</p>` : ''}
        <p class="r-formel"><b>Punkte = (Häuser + Rollen) × Streckenfaktor</b><br>${liste.some(t => t.faktor !== 1) ? 'Teams, die zusammen gefahren sind, zählen als eines. Ihre Summe wird mit dem Faktor neben dem Namen malgenommen, weil sie es beim Abhaken leichter hatten.<br>' : ''}Der Streckenfaktor gleicht weite Wege mit dem Auto aus: 1 + 2 × km ÷ Häuser der Sektion. Ein gefahrener Kilometer zählt also so viel wie zwei Häuser. Die Kilometer sind geschätzt: kürzeste Runde ab Ortsmitte zu allen Häusern und zurück, berechnet mit OpenStreetMap (© OpenStreetMap-Mitwirkende).</p></div>`;
    };
    const zeichneBericht = () => {
      const sp = x => `<td>${zahl(x.n)}</td><td>${zahl(x.ok)}</td><td>${zahl(x.n - x.ok)}</td><td><b>${zahl(x.r)}</b></td>${pro ? `<td><b>${zahl(x.r * pro)}</b></td>` : ''}`;
      const kopf = erste => `<thead><tr><th>${erste}</th><th>Häuser</th><th>erledigt</th><th>offen</th><th>Rollen</th>${pro ? '<th>Säcke</th>' : ''}</tr></thead>`;
      const sek = d.sektionen.map(s => Object.assign({ s }, summe(s.strassen))), g = summe(sek);
      $('be-inhalt').innerHTML = `<h1>Gelbe Säcke ${G.esc(d.name || 'Testlauf')}</h1>
        <p class="klein">Gemeinde Aichhalden · Stand ${jetzt()}${jahr !== aktiv.id || G.beendet() ? ' · abgeschlossen' : ''}${pro ? ` · ${pro} Säcke je Rolle` : ''}</p>
        <div class="be-summen"><div><b>${zahl(g.n)}</b>Häuser</div><div><b>${zahl(g.ok)}</b>erledigt</div><div><b>${zahl(g.r)}</b>Rollen</div>${pro ? `<div><b>${zahl(g.r * pro)}</b>Säcke</div>` : ''}</div>
        <h2>Alle Sektionen</h2>
        <table>${kopf('Sektion')}<tbody>${sek.map(x => `<tr><td><b>${G.esc(x.s.id)}</b> ${G.esc(x.s.titel)}<br><span class="klein">${G.esc(x.s.team || 'kein Team')}</span></td>${sp(x)}</tr>`).join('')}</tbody><tfoot><tr><td>Gesamt</td>${sp(g)}</tr></tfoot></table>
        <h2 class="be-neu">Alle Straßen</h2>
        ${sek.map(x => `<div class="be-sek"><h3>${G.esc(x.s.id)} · ${G.esc(x.s.titel)} <span class="klein">${G.esc(x.s.team)}</span></h3><table>${kopf('Straße')}<tbody>${x.s.strassen.map(st => `<tr><td>${G.esc(st.name)}</td>${sp(st)}</tr>`).join('')}</tbody><tfoot><tr><td>Summe ${G.esc(x.s.id)}</td>${sp(x)}</tr></tfoot></table>${x.s.notiz ? `<p class="be-notiz"><b>Notiz:</b> ${G.esc(x.s.notiz)}</p>` : ''}</div>`).join('')}`;
    };
    const zeichne = rang ? zeichneRang : zeichneBericht, datei = rang ? `Gelbe-Saecke-Rangliste-${d.name || 'Testlauf'}` : `Gelbe-Saecke-${jahr === 'start' ? 'Testlauf' : jahr}-Auswertung`;
    $('bericht').innerHTML = `<div class="be-leiste"><button class="knopf" id="be-zu">‹ Zurück</button>
      <label>Jahr <select id="be-jahr" class="feld">${jahre.map(j => `<option value="${G.esc(j)}"${j === jahr ? ' selected' : ''}>${j === 'start' ? 'Testlauf' : G.esc(j)}</option>`).join('')}</select></label>
      ${rang ? '<button class="knopf" id="be-teilen">Als Text teilen</button>' + (jahr === aktiv.id ? '<button class="knopf" id="be-paar">Teams zusammenlegen</button>' : '') : `<label>Säcke je Rolle <input id="be-pro" class="feld" type="number" min="0" max="100" inputmode="numeric" placeholder="?" value="${pro || ''}"${jahr !== aktiv.id ? ' disabled' : ''}></label>
      <button class="knopf" id="be-csv">Excel-Datei</button><button class="knopf" id="be-md">Jahresübersicht (.md)</button>`}<button class="knopf" id="be-art">${rang ? 'Auswertung' : '🏆 Rangliste'}</button><button class="knopf voll" id="be-druck">🖨 Drucken</button></div>
      ${ohneNetz || offenN || !Stand.status().verbunden ? '<p class="be-warn">Dieses Handy ist gerade nicht auf dem neuesten Stand. Bitte mit Internet neu öffnen.</p>' : ''}<div id="be-inhalt"></div>`;
    zeichne(); $('start').hidden = true; $('bericht').hidden = false; scrollTo(0, 0);
    $('be-zu').onclick = () => { $('bericht').hidden = true; G.zeigeStart(); };
    $('be-jahr').onchange = e => bericht(e.target.value, rang);
    $('be-art').onclick = () => bericht(jahr, !rang);
    $('be-druck').onclick = () => { const t = document.title; document.title = datei; print(); document.title = t; };
    if (rang) {
      if ($('be-paar')) $('be-paar').onclick = gespannDialog;
      $('be-teilen').onclick = async () => {
        const text = ranglisteText(d.name || 'Testlauf', rangliste(d.sektionen, paare).liste);
        try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); G.toast('Rangliste kopiert, jetzt in WhatsApp einfügen'); } } catch (e) { if (e.name !== 'AbortError') G.toast('Teilen nicht möglich'); }
      };
      return;
    }
    $('be-pro').onchange = e => {
      pro = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)); zeichne();
      if (aktiv.id !== 'start') Stand.chefSchreibe({ 'runde/proRolle': pro || null }).catch(() => G.toast('Säcke je Rolle nicht gespeichert'));
    };
    $('be-md').onclick = () => { speichereMd(d.name, jahr === aktiv.id ? mitFehlenden(Stand.hole(`stand/${jahr}`) || {}) : d.stand || {}); G.toast('Datei in den Projektordner fahrer/ legen, dann „PDF erzeugen.bat“ starten', 5000); };
    $('be-csv').onclick = () => {
      // Führendes = + - @ würde Excel als Formel ausführen
      const f = v => typeof v === 'number' ? v : `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const z = [['Ortsteil', 'Sektion', 'Titel', 'Team', 'Straße', 'Häuser', 'erledigt', 'offen', 'Rollen'].concat(pro ? ['Säcke'] : [])];
      for (const s of d.sektionen) for (const st of s.strassen) z.push([s.ortsteil, s.id, s.titel, s.team, st.name, st.n, st.ok, st.n - st.ok, st.r].concat(pro ? [st.r * pro] : []));
      speichere(`Gelbe-Saecke-${jahr}.csv`, '\ufeff' + z.map(r => r.map(f).join(';')).join('\r\n'), 'text/csv');
    };
  }

  return { start(helfer) { G = helfer; }, oeffne, zuruecksetzen };
})();
