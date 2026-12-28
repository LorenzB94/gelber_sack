/* Chef-Bereich: Übersichtskarte, Auswertung drucken, Änderungen rückgängig machen, zurücksetzen, Sicherungen, neues Jahr.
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
    const r = G.runde();
    G.dialog(`<h2>Chef-Bereich</h2><p>${G.esc(jahrName(r))}</p>
      <button class="menue-punkt" id="c-uebersicht">🗺 Übersichtskarte aller Sektionen</button>
      <button class="menue-punkt" id="c-bericht">🖨 Auswertung ansehen und drucken</button>
      <button class="menue-punkt" id="c-protokoll">↩ Letzte Änderungen rückgängig machen</button>
      <button class="menue-punkt" id="c-sicherung">🗄 Sicherungen und Wiederherstellen</button>
      <button class="menue-punkt" id="c-teams">Teams anlegen und entfernen</button>
      <button class="menue-punkt rot" id="c-reset">Sektion oder alles zurücksetzen</button>
      <button class="menue-punkt rot" id="c-jahr">Neues Jahr starten</button>
      <button class="menue-punkt" id="c-ab">Abmelden</button>
      <button class="menue-punkt" data-zu>Schließen</button>`);
    const k = { 'c-uebersicht': uebersicht, 'c-bericht': () => { G.dialogZu(); bericht(); }, 'c-protokoll': protokoll, 'c-sicherung': sicherungen, 'c-teams': G.verwalteTeams, 'c-reset': () => zuruecksetzen(''), 'c-jahr': neuesJahr, 'c-ab': () => { Stand.chefAbmelden(); G.dialogZu(); G.zeigeStart(); G.toast('Abgemeldet'); } };
    for (const id in k) G.$(id).onclick = k[id];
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
    const jahr = G.runde().id, stand = await Stand.lade(`raum/${Stand.code}/stand/${jahr}`), id = Date.now().toString(36);
    if (!stand) return {};
    let ok = 0; for (const s in stand) ok += Object.keys(stand[s].haus || {}).length;
    return { [`/sicherung/${Stand.code}/liste/${id}`]: { t: Date.now(), grund, jahr, haeuser: ok }, [`/sicherung/${Stand.code}/daten/${id}`]: stand };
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
        const alt = await Stand.lade(`sicherung/${Stand.code}/daten/${id}`); if (!alt) throw new Error('Sicherung ist leer');
        await Stand.chefSchreibe(Object.assign(await sicherungsEintrag(`vor Wiederherstellung vom ${zeit(l[id].t)}`), { [`stand/${jahr}`]: alt }));
      }, 'Stand wiederhergestellt')) sicherungen();
    }; });
  }

  // ------------------------------------------------------------ Zurücksetzen
  function zuruecksetzen(vorwahl) {
    G.dialog(`<h2>Zurücksetzen</h2><p>Haken und Rollen werden <b>bei allen Teams</b> gelöscht. Die Teams bleiben zugeteilt. Vorher wird automatisch gesichert.</p>
      <select id="c-wahl" class="feld" aria-label="Was zurücksetzen"><option value="">Alle Sektionen (auch Notizen)</option>${G.sektionen.map(s => `<option value="${G.esc(s.id)}"${s.id === vorwahl ? ' selected' : ''}>${G.esc(s.id)} · ${G.esc(s.titel)}</option>`).join('')}</select>
      <div class="reihe"><button class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-ja">Zurücksetzen</button></div>${ZURUECK}`);
    zurueckKnopf();
    G.$('c-wahl').onchange = () => { G.$('c-ja').dataset.sicher = ''; G.$('c-ja').textContent = 'Zurücksetzen'; };
    G.$('c-ja').onclick = async e => {
      const b = e.target, id = G.$('c-wahl').value;
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = id ? `${id} wirklich löschen?` : 'Wirklich alles löschen?'; return; }
      if (await tue(b, async () => {
        const a = await sicherungsEintrag(id ? `vor Zurücksetzen von ${id}` : 'vor Zurücksetzen aller Sektionen');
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

  // ------------------------------------------------------------ Neues Jahr
  function neuesJahr() {
    const r = G.runde(), d = new Date();
    G.dialog(`<h2>Neues Jahr starten</h2>
      <p>${G.esc(jahrName(r))} wird ins Archiv gelegt und bleibt dort unveränderlich zum Ausdrucken. Danach stehen alle Häuser auf offen, <b>bei allen Teams</b>. Die Teams bleiben zugeteilt.</p>
      <form id="c-form"><label class="klein" for="c-tag">Tag der Austragung</label><input id="c-tag" type="date" class="feld" required value="${r.id === 'start' ? '2026-12-28' : `${d.getFullYear()}-${zweistellig(d.getMonth() + 1)}-${zweistellig(d.getDate())}`}">
      <p class="z-fehler" id="c-fehler" role="alert"></p>
      <div class="reihe"><button type="button" class="knopf" data-zu>Abbrechen</button><button class="knopf voll" id="c-start">Starten</button></div></form>${ZURUECK}`);
    zurueckKnopf();
    G.$('c-form').onsubmit = async e => {
      e.preventDefault(); const tag = G.$('c-tag').value, jahr = tag.slice(0, 4), b = G.$('c-start'), f = G.$('c-fehler'); f.textContent = '';
      if (jahr === r.id) { f.textContent = `Das Jahr ${jahr} läuft bereits. Zum Leeren „Sektion oder alles zurücksetzen“ verwenden.`; return; }
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = `${jahr} wirklich starten?`; return; }
      const ok = await tue(b, async () => {
        const [da, raum] = await Promise.all([Stand.lade(`archiv/${Stand.code}/${jahr}/id`), Stand.lade(`raum/${Stand.code}`)]);
        if (da) throw new Error(`${jahr} liegt schon im Archiv`);
        const stand = ((raum || {}).stand || {})[r.id] || {}, teams = (raum || {}).teams || {};
        const a = {
          [`/archiv/${Stand.code}/${r.id}`]: { id: r.id, name: r.name || '', proRolle: r.proRolle || null, beendet: Date.now(), stand, teams, sektionen: auswerten(stand, teams) },
          [`stand/${r.id}`]: null, runde: { id: jahr, name: tag.split('-').reverse().join('.'), proRolle: r.proRolle || null }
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
      return { id: s.id, titel: s.titel, ortsteil: s.ortsteil, team: ((teams[x.team] || {}).name) || s.team || '', notiz: x.notiz || '',
        strassen: s.strassen.map(st => { let ok = 0, r = 0; for (const h of st.haeuser) { const e = haus[G.hausKey(st, h)]; if (e) { ok++; r += +e.r || 0; } } return { name: st.name, n: st.haeuser.length, ok, r }; }) };
    });
  }
  const summe = liste => liste.reduce((a, x) => ({ n: a.n + x.n, ok: a.ok + x.ok, r: a.r + x.r }), { n: 0, ok: 0, r: 0 });
  async function bericht(jahr) {
    const aktiv = G.runde(), $ = G.$; let archiv = {}, d, ohneNetz = false;
    try { archiv = await Stand.lade(`archiv/${Stand.code}`, 'shallow=true') || {}; } catch (e) { ohneNetz = true; }
    if (jahr && jahr !== aktiv.id) { try { d = await Stand.lade(`archiv/${Stand.code}/${jahr}`); } catch (e) { G.toast('Keine Verbindung'); return; } }
    if (!d) { jahr = aktiv.id; d = { id: aktiv.id, name: aktiv.name, proRolle: aktiv.proRolle, sektionen: auswerten(Stand.hole(`stand/${jahr}`) || {}, Stand.hole('teams') || {}) }; }
    const zahl = n => n.toLocaleString('de-DE'), offenN = Stand.status().offen;
    const jahre = [...new Set([aktiv.id, ...Object.keys(archiv)])].sort().reverse();
    let pro = +d.proRolle || 0;
    const zeichne = () => {
      const sp = x => `<td>${zahl(x.n)}</td><td>${zahl(x.ok)}</td><td>${zahl(x.n - x.ok)}</td><td><b>${zahl(x.r)}</b></td>${pro ? `<td><b>${zahl(x.r * pro)}</b></td>` : ''}`;
      const kopf = erste => `<thead><tr><th>${erste}</th><th>Häuser</th><th>erledigt</th><th>offen</th><th>Rollen</th>${pro ? '<th>Säcke</th>' : ''}</tr></thead>`;
      const sek = d.sektionen.map(s => Object.assign({ s }, summe(s.strassen))), g = summe(sek);
      $('be-inhalt').innerHTML = `<h1>Gelbe Säcke ${G.esc(d.name || 'Testlauf')}</h1>
        <p class="klein">Gemeinde Aichhalden · Stand ${jetzt()}${jahr !== aktiv.id ? ' · abgeschlossen' : ''}${pro ? ` · ${pro} Säcke je Rolle` : ''}</p>
        <div class="be-summen"><div><b>${zahl(g.n)}</b>Häuser</div><div><b>${zahl(g.ok)}</b>erledigt</div><div><b>${zahl(g.r)}</b>Rollen</div>${pro ? `<div><b>${zahl(g.r * pro)}</b>Säcke</div>` : ''}</div>
        <h2>Alle Sektionen</h2>
        <table>${kopf('Sektion')}<tbody>${sek.map(x => `<tr><td><b>${G.esc(x.s.id)}</b> ${G.esc(x.s.titel)}<br><span class="klein">${G.esc(x.s.team || 'kein Team')}</span></td>${sp(x)}</tr>`).join('')}</tbody><tfoot><tr><td>Gesamt</td>${sp(g)}</tr></tfoot></table>
        <h2 class="be-neu">Alle Straßen</h2>
        ${sek.map(x => `<div class="be-sek"><h3>${G.esc(x.s.id)} · ${G.esc(x.s.titel)} <span class="klein">${G.esc(x.s.team)}</span></h3><table>${kopf('Straße')}<tbody>${x.s.strassen.map(st => `<tr><td>${G.esc(st.name)}</td>${sp(st)}</tr>`).join('')}</tbody><tfoot><tr><td>Summe ${G.esc(x.s.id)}</td>${sp(x)}</tr></tfoot></table>${x.s.notiz ? `<p class="be-notiz"><b>Notiz:</b> ${G.esc(x.s.notiz)}</p>` : ''}</div>`).join('')}`;
    };
    $('bericht').innerHTML = `<div class="be-leiste"><button class="knopf" id="be-zu">‹ Zurück</button>
      <label>Jahr <select id="be-jahr" class="feld">${jahre.map(j => `<option value="${G.esc(j)}"${j === jahr ? ' selected' : ''}>${j === 'start' ? 'Testlauf' : G.esc(j)}</option>`).join('')}</select></label>
      <label>Säcke je Rolle <input id="be-pro" class="feld" type="number" min="0" max="100" inputmode="numeric" placeholder="?" value="${pro || ''}"${jahr !== aktiv.id ? ' disabled' : ''}></label>
      <button class="knopf" id="be-csv">Excel-Datei</button><button class="knopf voll" id="be-druck">🖨 Drucken</button></div>
      ${ohneNetz || offenN || !Stand.status().verbunden ? '<p class="be-warn">Dieses Handy ist gerade nicht auf dem neuesten Stand. Bitte mit Internet neu öffnen.</p>' : ''}<div id="be-inhalt"></div>`;
    zeichne(); $('start').hidden = true; $('bericht').hidden = false; scrollTo(0, 0);
    $('be-zu').onclick = () => { $('bericht').hidden = true; G.zeigeStart(); };
    $('be-jahr').onchange = e => bericht(e.target.value);
    $('be-pro').onchange = e => {
      pro = Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)); zeichne();
      if (aktiv.id !== 'start') Stand.chefSchreibe({ 'runde/proRolle': pro || null }).catch(() => G.toast('Säcke je Rolle nicht gespeichert'));
    };
    $('be-druck').onclick = () => { const t = document.title; document.title = `Gelbe-Saecke-${jahr === 'start' ? 'Testlauf' : jahr}-Auswertung`; print(); document.title = t; };
    $('be-csv').onclick = () => {
      // Führendes = + - @ würde Excel als Formel ausführen
      const f = v => typeof v === 'number' ? v : `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const z = [['Ortsteil', 'Sektion', 'Titel', 'Team', 'Straße', 'Häuser', 'erledigt', 'offen', 'Rollen'].concat(pro ? ['Säcke'] : [])];
      for (const s of d.sektionen) for (const st of s.strassen) z.push([s.ortsteil, s.id, s.titel, s.team, st.name, st.n, st.ok, st.n - st.ok, st.r].concat(pro ? [st.r * pro] : []));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + z.map(r => r.map(f).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = `Gelbe-Saecke-${jahr}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
  }

  // ------------------------------------------------------------ Gesamtübersicht (wie die Übersichtsseiten der PDF, aber live)
  // Gleiche Farben und Reihenfolge wie PALETTE in tools/vorlage/karte.js, damit App und PDF zusammenpassen
  const FARBEN = ['#e4572e', '#17a398', '#3b6fd6', '#f2a516', '#8e44ad', '#d6336c', '#2a9d3f', '#8c5a2b', '#0f7c99', '#6c757d'];
  const ANSICHTEN = [['alle', 'Gemeinde'], ['Aichhalden', 'Aichhalden'], ['kern', 'Ortskern'], ['Rötenberg', 'Rötenberg']];
  const NAH = 16; // ab dieser Zoomstufe Straßennamen, eine Stufe weiter Gebäude mit Hausnummern
  let ueKarte = null, uePunkte = [], ueSchilder = [], ueNamen = [], ueWahl = 'alle';
  const farbe = s => FARBEN[G.sektionen.filter(x => x.ortsteil === s.ortsteil).indexOf(s) % FARBEN.length];
  const ueListe = () => G.sektionen.filter(s => ueWahl === 'alle' || s.ortsteil === (ueWahl === 'kern' ? 'Aichhalden' : ueWahl));
  const orte = s => s.strassen.flatMap(st => [...st.haeuser.filter(h => h.ll).map(h => h.ll), ...(st.ort ? [st.ort] : [])]);
  const anteil = (liste, a) => liste.slice().sort((x, y) => x - y)[Math.floor(liste.length * a)];

  /** weiter: Ausschnitt behalten (Rückkehr aus einer Sektion) */
  function uebersicht(weiter) {
    if (!Stand.chef) { oeffne(); return; }
    const $ = G.$; G.dialogZu(); $('start').hidden = true; $('uebersicht').hidden = false; scrollTo(0, 0);
    if (!ueKarte) baueUebersicht();
    G.nutzeKarte(ueKarte);
    if (weiter === true) { ueKarte.invalidateSize({ pan: false }); zeichneUebersicht(); } else zeigeAusschnitt('alle');
  }
  function baueUebersicht() {
    const $ = G.$;
    ueKarte = L.map('ue-karte', { maxZoom: 20, zoomSnap: 0.25, preferCanvas: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · Häuser © LGL-BW' }).addTo(ueKarte);
    ueKarte.fitBounds(L.latLngBounds(G.sektionen.flatMap(orte)), { animate: false }); // zuerst der Ausschnitt: Leaflet kann Punkte erst danach umgestalten
    for (const s of G.sektionen) for (const st of s.strassen) for (const l of st.linien) {
      L.polyline(l, { color: '#fff', weight: 6, interactive: false }).addTo(ueKarte);
      L.polyline(l, { color: farbe(s), weight: 4, interactive: false }).addTo(ueKarte);
    }
    for (const s of G.sektionen) {
      for (const st of s.strassen) {
        if (st.ort) L.circleMarker(st.ort, { radius: 7, color: '#1d1d1d', weight: 1.5, fillColor: farbe(s), fillOpacity: 1 }).on('click', ev => { L.DomEvent.stopPropagation(ev); G.zeigeOrtBlatt(st, s); }).addTo(ueKarte);
        for (const h of st.haeuser) if (h.ll) {
          uePunkte.push({ s, st, h, k: G.hausKey(st, h), m: L.circleMarker(h.ll, { radius: 4.5, weight: 1.5, interactive: false }).addTo(ueKarte), sig: null, nah: null });
        }
        const lang = st.linien.slice().sort((a, b) => b.length - a.length)[0], ort = lang ? lang[Math.floor(lang.length / 2)] : st.ort || (st.haeuser.find(h => h.ll) || {}).ll;
        if (ort) ueNamen.push({ ort, name: st.name, nah: null });
      }
      const p = orte(s); if (!p.length) continue;
      const mitte = [anteil(p.map(x => x[0]), 0.5), anteil(p.map(x => x[1]), 0.5)];
      const linie = L.polyline([mitte, mitte], { color: '#2b2b2b', weight: 1.5, interactive: false }).addTo(ueKarte);
      const schild = L.marker(mitte, { keyboard: false, title: `${s.id} ${s.titel}`, icon: L.divIcon({ className: 'ue-schild', html: `<span style="background:${farbe(s)}">${G.esc(s.id)}</span>`, iconSize: [36, 20] }) }).on('click', () => zeigeSektion(s)).addTo(ueKarte);
      ueSchilder.push({ s, mitte, linie, schild });
    }
    ordneSchilder(); passePunkteAn();
    ueKarte.on('zoomend', () => { ordneSchilder(); passePunkteAn(); });
    ueKarte.on('moveend', zeichneNah);
    ueKarte.on('dragstart', () => G.folge(false));
    ueKarte.on('click', tippe);
    $('ue-standort').onclick = G.zumStandort;
    $('ue-ganz').onclick = () => zeigeAusschnitt(ueWahl);
    $('ue-zu').onclick = () => { $('uebersicht').hidden = true; G.zeigeStart(); };
    $('ue-wahl').innerHTML = ANSICHTEN.map(([id, name]) => `<button data-wahl="${id}">${name}</button>`).join('');
    $('ue-wahl').onclick = e => { const b = e.target.closest('[data-wahl]'); if (b) zeigeAusschnitt(b.dataset.wahl); };
    $('ue-legende').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.auf) G.oeffneAusUebersicht(b.dataset.auf); else zeigeSektion(G.sektionen.find(s => s.id === b.dataset.zeige));
    };
  }
  /** Schilder weichen einander aus, eine Linie zeigt auf die Sektion */
  function ordneSchilder() {
    const B = 39, H = 23, l = ueSchilder.map(x => { const a = ueKarte.latLngToLayerPoint(x.mitte); return { x, a, p: L.point(a.x, a.y) }; });
    for (let n = 0; n < 200; n++) {
      for (const o of l) { o.p.x += (o.a.x - o.p.x) * 0.03; o.p.y += (o.a.y - o.p.y) * 0.03; }
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const p = l[i].p, q = l[j].p, dx = q.x - p.x, dy = q.y - p.y, ox = B - Math.abs(dx), oy = H - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        if (ox < oy) { const m = (dx >= 0 ? ox : -ox) / 2; p.x -= m; q.x += m; } else { const m = (dy >= 0 ? oy : -oy) / 2; p.y -= m; q.y += m; }
      }
    }
    for (const o of l) { const ll = ueKarte.layerPointToLatLng(o.p); o.x.schild.setLatLng(ll); o.x.linie.setLatLngs([o.x.mitte, ll]); }
  }
  /** Kleine Punkte in der Gesamtansicht, damit Straßen und Sektionen erkennbar bleiben */
  function passePunkteAn() {
    const z = ueKarte.getZoom(), radius = Math.min(7, Math.max(2, (z - 11) * 0.95)), weight = z < 14 ? 0.6 : z < 16 ? 1 : 1.5;
    for (const p of uePunkte) { p.m.setRadius(radius); p.m.setStyle({ weight }); }
    ueKarte.getContainer().classList.toggle('ue-nah', z >= NAH);
    for (const x of ueSchilder) x.linie.setStyle({ opacity: z >= NAH ? 0 : 1 });
  }
  /** Herangezoomt wie die Sektionskarte: Gebäude, Hausnummern und Straßennamen, aber nur im sichtbaren Bereich (sonst zu träge) */
  function zeichneNah() {
    const z = ueKarte.getZoom(), b = ueKarte.getBounds().pad(0.15);
    for (const n of ueNamen) {
      const da = z >= NAH && b.contains(n.ort);
      if (da && !n.nah) n.nah = L.tooltip({ permanent: true, direction: 'center', className: 'str-label', interactive: false }).setLatLng(n.ort).setContent(G.esc(n.name)).addTo(ueKarte);
      else if (!da && n.nah) { n.nah.remove(); n.nah = null; }
    }
    for (const p of uePunkte) {
      const da = z >= NAH + 1 && b.contains(p.h.ll);
      if (da && !p.nah) {
        p.nah = (p.h.geb ? L.polygon(p.h.geb, { weight: 2 }) : L.circleMarker(p.h.ll, { radius: 8, weight: 2 }))
          .bindTooltip('', { permanent: true, direction: 'center', className: 'hnr-label', interactive: false })
          .on('click', ev => { L.DomEvent.stopPropagation(ev); oeffneHaus(p); }).addTo(ueKarte);
        p.m.remove(); faerbe(p);
      } else if (!da && p.nah) { p.nah.remove(); p.nah = null; p.m.addTo(ueKarte); }
    }
  }
  function faerbe(p) {
    const e = G.eintrag(p.k, p.s), f = farbe(p.s);
    p.m.setStyle({ color: e ? f : '#fff', fillColor: e ? '#fff' : f, fillOpacity: 1 });
    if (!p.nah) return;
    p.nah.setStyle({ color: e ? f : '#1d1d1d', fillColor: e ? '#fff' : f, fillOpacity: e ? 0.95 : 0.8 });
    p.nah.setTooltipContent(e ? `✓ ${G.esc(p.h.nr)}${e.r === 1 ? '' : ` (${e.r})`}` : G.esc(p.h.nr));
  }
  /** Tipp auf die Karte: nächstes Haus. Weit weg liegen die Häuser zu dicht zum Treffen, dann erst heranzoomen */
  function tippe(ev) {
    let best = null, d = 24;
    for (const p of uePunkte) { const e = ueKarte.latLngToContainerPoint(p.h.ll).distanceTo(ev.containerPoint); if (e < d) { d = e; best = p; } }
    G.schliesseBlatt(); if (!best) return;
    if (ueKarte.getZoom() < NAH) { G.folge(false); ueKarte.setView(best.h.ll, 18, { animate: false }); } else oeffneHaus(best);
  }
  function oeffneHaus(p) {
    G.folge(false); G.zeigeBlatt(p.st, p.h, p.s);
    // Verdeckt das Fenster das Haus, die Karte so weit hochschieben, dass es sichtbar bleibt
    const oben = ueKarte.getContainer().getBoundingClientRect().top, y = oben + ueKarte.latLngToContainerPoint(p.h.ll).y, frei = G.$('blatt').getBoundingClientRect().top - 40;
    if (y > frei) ueKarte.panBy([0, y - Math.max(oben + 40, (oben + frei) / 2)], { animate: false });
  }
  const passeEin = (p, rand) => { ueKarte.invalidateSize({ pan: false }); G.schliesseBlatt(); G.folge(false); if (p.length) ueKarte.fitBounds(L.latLngBounds(p), { padding: [rand, rand], maxZoom: 18, animate: false }); };
  const zeigeSektion = s => passeEin(orte(s), 30);
  function zeigeAusschnitt(wahl) {
    ueWahl = wahl; zeichneUebersicht(); G.$('ue-legende').scrollTop = 0;
    let p = ueListe().flatMap(orte);
    if (wahl === 'kern') { // wie in der PDF: die mittleren 76 % aller Häuser
      const b = p.map(x => x[0]), l = p.map(x => x[1]);
      p = [[anteil(b, 0.12), anteil(l, 0.12)], [anteil(b, 0.88), anteil(l, 0.88)]];
    }
    passeEin(p, 24);
  }
  function zeichneUebersicht() {
    const $ = G.$, liste = ueListe(), zahl = n => n.toLocaleString('de-DE');
    const z = liste.map(s => Object.assign({ s }, G.zaehle(s))), g = z.reduce((a, x) => ({ n: a.n + x.n, ok: a.ok + x.ok, r: a.r + x.rollen }), { n: 0, ok: 0, r: 0 });
    $('ue-titel').textContent = `Übersicht ${{ alle: 'Gemeinde', kern: 'Ortskern Aichhalden' }[ueWahl] || ueWahl}`;
    $('ue-summe').textContent = `${ueWahl === 'kern' ? 'Aichhalden: ' : ''}${zahl(g.ok)} von ${zahl(g.n)} Häusern erledigt · ${G.rollenText(g.r)}${Stand.status().verbunden ? '' : ' · keine Verbindung'}`;
    $('ue-wahl').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.wahl === ueWahl));
    $('ue-legende').innerHTML = `<p class="klein ue-zeichen"><span><i class="ue-offen"></i>farbig: offen</span><span><i></i>weiß: erledigt</span><span>Haus antippen zum Abhaken</span></p>` + z.map(x => `<div class="ue-zeile">
      <button data-zeige="${G.esc(x.s.id)}"><span class="badge" style="background:${farbe(x.s)};color:#fff">${G.esc(x.s.id)}</span><span class="mitte"><b>${G.esc(x.s.titel)}</b><br>
      <span class="klein">${G.esc(G.teamDerSektion(x.s) || 'kein Team')} · ${x.n && x.ok === x.n ? '✓ fertig' : `${x.ok} von ${x.n}`}</span><span class="mini-balken"><span style="width:${x.n ? x.ok / x.n * 100 : 0}%"></span></span></span></button>
      <button class="icon" data-auf="${G.esc(x.s.id)}" aria-label="Sektion ${G.esc(x.s.id)} öffnen">›</button></div>`).join('');
    for (const p of uePunkte) {
      const e = G.eintrag(p.k, p.s), sig = e ? 'r' + e.r : ''; if (p.sig === sig) continue;
      p.sig = sig; faerbe(p);
    }
  }
  /** Live-Änderung von irgendeinem Handy */
  function aktualisiere() { if (G && ueKarte && !G.$('uebersicht').hidden) zeichneUebersicht(); }

  return { start(helfer) { G = helfer; }, oeffne, zuruecksetzen, uebersicht, aktualisiere };
})();
