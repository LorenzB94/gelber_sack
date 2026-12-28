/* Rollen im Auto: Jedes Team trägt ein, wie viele Rollen es einlädt, abgibt oder zurückbringt. Alle sehen, wer noch wie viele hat.
 * Gespeichert werden nur Buchungen (raum/<Code>/ladung/<Jahr>/<id>), der Bestand wird daraus und aus den Haken berechnet:
 *   im Auto = eingeladen + erhalten − abgegeben − zurückgebracht − ausgetragen
 * Ausgetragene Rollen zählen beim Team des Handys, das abgehakt hat, sonst beim Team der Sektion. */
window.Ladung = (function () {
  'use strict';
  let G = null; // Helfer aus app.js
  const MAX = 5000;
  const pfad = () => `ladung/${G.runde().id}`;
  const buchungen = () => { const b = Stand.hole(pfad()) || {}; return Object.keys(b).map(id => Object.assign({ id }, b[id])).sort((a, c) => c.t - a.t); };

  /** Team-Id -> { rein, raus, aus, bedarf, rest, gebucht }. bedarf = noch nötige Rollen in den offenen Häusern seiner Sektionen */
  function bestand() {
    const m = new Map(), t = id => { if (!m.has(id)) m.set(id, { rein: 0, raus: 0, aus: 0, bedarf: 0, gebucht: false }); return m.get(id); };
    for (const b of buchungen()) {
      if (b.an) { t(b.an).rein += +b.n || 0; t(b.an).gebucht = true; }
      if (b.von) { t(b.von).raus += +b.n || 0; t(b.von).gebucht = true; }
    }
    for (const s of G.sektionen) {
      const x = G.sekStand(s.id), haus = x.haus || {};
      for (const st of s.strassen) for (const h of st.haeuser) { const e = haus[G.hausKey(st, h)], wer = e && (e.v || x.team); if (wer) t(wer).aus += +e.r || 0; }
      if (x.team) t(x.team).bedarf += G.zaehle(s).offenRollen;
    }
    for (const x of m.values()) x.rest = x.rein - x.raus - x.aus;
    return m;
  }
  /** [Text, Klasse]: reicht es für die offenen Häuser? */
  function lage(x) {
    if (!x.gebucht) return [x.bedarf ? `braucht noch ca. ${x.bedarf}` : 'nichts eingetragen', 'leer'];
    if (x.rest < 0) return ['mehr ausgetragen als eingetragen', 'fehlt'];
    const d = x.rest - x.bedarf;
    return d < 0 ? [`ca. ${-d} fehlen`, 'fehlt'] : [d ? `ca. ${d} übrig` : 'reicht genau', 'gut'];
  }
  /** Kurzer Text für die Kopfzeile der Sektion, leer solange nichts eingetragen ist */
  function kurz(id) { const x = id && bestand().get(id); return x && x.gebucht ? `🚚 ${x.rest}` : ''; }

  function zeichne() {
    const m = bestand(), mein = G.ich(), leer = { bedarf: 0, gebucht: false };
    const l = G.teams().filter(t => m.has(t.id) || t.id === mein).sort((a, b) => (b.id === mein) - (a.id === mein));
    G.$('ladung').hidden = !l.length;
    G.$('ladung-liste').innerHTML = l.map(t => { const x = m.get(t.id) || leer, [text, art] = lage(x);
      return `<button class="lad-zeile${t.id === mein ? ' mein' : ''}" data-team="${G.esc(t.id)}"><span class="lad-name">${G.esc(t.name)}</span><span class="lad-lage ${art}">${text}</span><b>${x.gebucht ? x.rest : '–'}</b></button>`; }).join('');
  }

  function buche(b, meldung) {
    G.aendere({ [`${pfad()}/${G.neueId('l')}`]: Object.assign({ t: Date.now(), v: G.ich() }, b) });
    G.toast(meldung, 3000);
  }
  function oeffne(id) {
    if (G.beendet()) { G.toast('Die Austragung ist beendet, es kann nichts mehr geändert werden', 4000); return; }
    const alle = G.teams(), team = alle.find(t => t.id === id);
    if (!team) { G.toast('Bitte zuerst bei „Dieses Handy“ dein Team einstellen', 4000); return; }
    const x = bestand().get(id) || { rein: 0, raus: 0, aus: 0, bedarf: 0, rest: 0, gebucht: false }, andere = alle.filter(t => t.id !== id);
    const text = b => b.an && b.von ? (b.an === id ? `von ${G.teamName(b.von)} erhalten` : `an ${G.teamName(b.an)} gegeben`) : b.an ? 'eingeladen' : 'zurück ins Lager';
    const meine = buchungen().filter(b => b.an === id || b.von === id);
    G.dialog(`<h2>🚚 ${G.esc(team.name)}</h2>
      <div class="be-summen"><div><b>${x.rest}</b>im Auto</div><div><b>${x.aus}</b>ausgetragen</div><div><b>${x.bedarf}</b>noch nötig (ca.)</div></div>
      <p class="lad-lage ${lage(x)[1]}">${lage(x)[0]}</p>
      <label class="klein" for="l-n">Anzahl Rollen</label><input id="l-n" class="feld" type="number" min="1" max="${MAX}" step="1" inputmode="numeric" placeholder="z. B. 100">
      <button class="knopf voll l-breit" id="l-ein">＋ Eingeladen</button>
      ${andere.length ? `<div class="reihe"><select id="l-an" class="feld" aria-label="Abgeben an"><option value="">Abgeben an …</option>${andere.map(t => `<option value="${G.esc(t.id)}">${G.esc(t.name)}</option>`).join('')}</select><button class="knopf" id="l-ab">Abgeben</button></div>` : ''}
      <button class="knopf l-breit" id="l-lager">Zurück ins Lager</button>
      <p class="z-fehler" id="l-fehler" role="alert"></p>
      ${meine.map(b => `<div class="team-zeile"><span><b>${b.an === id ? '+' : '−'}${+b.n || 0}</b> ${G.esc(text(b))}<br><span class="klein">${G.vor(b.t)}${G.teamName(b.v) ? ' eingetragen von ' + G.esc(G.teamName(b.v)) : ''}</span></span><button class="knopf" data-weg="${G.esc(b.id)}">Löschen</button></div>`).join('')}
      <button class="menue-punkt" data-zu>Schließen</button>`);
    const $ = G.$, fehler = t => { $('l-fehler').textContent = t; };
    const mit = f => () => { const n = Number($('l-n').value); if (!Number.isInteger(n) || n < 1 || n > MAX) { fehler(`Bitte eine Anzahl von 1 bis ${MAX} eingeben.`); $('l-n').focus(); return; } if (f(n) !== false) oeffne(id); };
    $('l-ein').onclick = mit(n => buche({ n, an: id }, `${G.rollenText(n)} eingeladen`));
    $('l-lager').onclick = mit(n => buche({ n, von: id }, `${G.rollenText(n)} zurück ins Lager`));
    if ($('l-ab')) $('l-ab').onclick = mit(n => { const an = $('l-an').value; if (!an) { fehler('Bitte auswählen, wer die Rollen bekommt.'); return false; } buche({ n, von: id, an }, `${G.rollenText(n)} an ${G.teamName(an)} gegeben`); });
    $('dialog-inhalt').querySelectorAll('[data-weg]').forEach(b => { b.onclick = () => {
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich?'; return; }
      G.aendere({ [`${pfad()}/${b.dataset.weg}`]: null }); oeffne(id);
    }; });
  }

  return { start(helfer) {
    G = helfer;
    G.$('ladung-liste').onclick = e => { const b = e.target.closest('[data-team]'); if (b) oeffne(b.dataset.team); };
    G.$('ladung-neu').onclick = () => oeffne(G.ich());
  }, zeichne, kurz };
})();
