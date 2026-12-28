/* Chat für alle Teams: ein gemeinsamer Verlauf je Austragung (raum/<Code>/chat/<Jahr>/<id>).
 * Nachrichten gehen durch dieselbe Warteschlange wie die Haken, ohne Netz also später. */
window.Chat = (function () {
  'use strict';
  let G = null, offen = false, bekannt = null, ort = null, gezeichnet = '';
  const K = 'gelbesaecke:chat-gelesen', MAX = 500, ZEIGE = 200;
  let gelesen; try { gelesen = new Set(JSON.parse(localStorage.getItem(K)) || []); } catch (e) { gelesen = new Set(); }
  const pfad = () => `chat/${G.runde().id}`;
  const nachrichten = () => { const c = Stand.hole(pfad()) || {}; return Object.keys(c).map(id => Object.assign({ id }, c[id])).sort((a, b) => a.t - b.t); };
  const eigene = n => n.h === G.handy;
  const absender = n => G.teamName(n.v) || 'Unbekannt';
  function uhr(t) {
    const d = new Date(t), z = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? z : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + z;
  }

  /** Bei jeder Änderung: Zähler, Hinweis bei Neuem, offener Verlauf */
  function aktualisiere() {
    const l = nachrichten(), neu = bekannt ? l.filter(n => !bekannt.has(n.id) && !eigene(n) && !gelesen.has(n.id)) : [];
    bekannt = new Set(l.map(n => n.id));
    if (offen) { if (!document.hidden) merkeGelesen(l); zeichne(l); }
    else if (neu.length) {
      const n = neu[neu.length - 1];
      G.toast(neu.length > 1 ? `💬 ${neu.length} neue Nachrichten` : `💬 ${absender(n)}: ${n.x.length > 90 ? n.x.slice(0, 90) + ' …' : n.x}`, 6000);
    }
    if (neu.length && navigator.vibrate) try { navigator.vibrate([60, 60, 60]); } catch (e) { /* egal */ }
    const z = l.filter(n => !eigene(n) && !gelesen.has(n.id)).length;
    document.querySelectorAll('.chat-knopf').forEach(b => {
      b.setAttribute('aria-label', z ? `Chat, ${z} ungelesen` : 'Chat');
      const s = b.querySelector('.chat-zahl'); s.hidden = !z; s.textContent = z > 99 ? '99+' : z;
    });
  }
  function merkeGelesen(l) {
    if (!l.length || (l.every(n => gelesen.has(n.id)) && gelesen.size === l.length)) return;
    gelesen = new Set(l.map(n => n.id));
    try { localStorage.setItem(K, JSON.stringify([...gelesen])); } catch (e) { /* egal */ }
  }

  function zeichne(l) {
    const mein = G.ich(), $ = G.$;
    $('chat-wer').hidden = !!mein; $('chat-form').hidden = !mein;
    if (!mein && document.activeElement !== $('chat-ich')) $('chat-ich').innerHTML = G.teamAuswahl('', 'Wer bist du?');
    const html = l.slice(-ZEIGE).map(n => { const ich = eigene(n), o = n.o;
      return `<div class="c-nachricht${ich ? ' ich' : ''}">${ich ? '' : `<b class="c-name">${G.esc(absender(n))}</b>`}<div class="c-text">${G.esc(n.x)}</div>
        ${o ? `<a class="knopf" href="${G.esc(G.routeLink([+o.la, +o.lo], false))}" target="_blank" rel="noopener">📍 ${G.esc(G.ortText([+o.la, +o.lo]))} – hinfahren</a>` : ''}
        <span class="klein">${uhr(n.t)}${ich && Stand.wartet(`${pfad()}/${n.id}`) ? ' · wartet auf Netz' : ''}</span>${Stand.chef ? `<button class="c-weg" data-weg="${G.esc(n.id)}">Löschen</button>` : ''}</div>`; }).join('')
      || '<p class="c-leer">Noch keine Nachrichten.<br>Alle Teams lesen hier mit.</p>';
    if (html === gezeichnet) return;
    const v = $('chat-verlauf'), unten = !gezeichnet || v.scrollHeight - v.scrollTop - v.clientHeight < 80;
    gezeichnet = html; v.innerHTML = html; if (unten) v.scrollTop = v.scrollHeight;
  }

  // ------------------------------------------------------------ Öffnen und schließen (auch mit der Zurück-Taste)
  function oeffne() {
    if (offen) return;
    offen = true; gezeichnet = ''; G.$('chat').hidden = false; history.pushState({ chat: true }, ''); passeHoehe(); aktualisiere();
  }
  function schliesse() { offen = false; G.$('chat').hidden = true; G.$('chat-text').blur(); aktualisiere(); }
  /** Die Tastatur soll das Eingabefeld nicht verdecken */
  function passeHoehe() {
    const v = window.visualViewport; if (!offen || !v) return;
    const c = G.$('chat'), verlauf = G.$('chat-verlauf'), unten = verlauf.scrollHeight - verlauf.scrollTop - verlauf.clientHeight < 80;
    c.style.height = v.height + 'px'; c.style.top = v.offsetTop + 'px'; if (unten) verlauf.scrollTop = verlauf.scrollHeight;
  }

  // ------------------------------------------------------------ Schreiben
  function setzeOrt(o) { ort = o; const b = G.$('chat-ort'); b.hidden = !o; if (o) b.textContent = o.ll ? `📍 ${G.ortText(o.ll)}  ×` : '📍 Standort wird gesucht …  ×'; }
  function haengeOrtAn() {
    if (!navigator.geolocation) { G.toast('Standort wird von diesem Gerät nicht unterstützt'); return; }
    const o = { ll: null }; setzeOrt(o);
    navigator.geolocation.getCurrentPosition(p => { if (ort === o) setzeOrt({ ll: [p.coords.latitude, p.coords.longitude] }); }, e => {
      if (ort !== o) return; setzeOrt(null);
      G.toast(e.code === 1 ? 'Standort ist gesperrt. Bitte im Browser erlauben oder die Adresse dazuschreiben.' : 'Kein GPS-Empfang. Bitte die Adresse dazuschreiben.', 5000);
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }
  function vorlage(text) { const t = G.$('chat-text'); t.value = text; t.focus(); t.setSelectionRange(text.length, text.length); }
  function sende() {
    const t = G.$('chat-text'), x = t.value.trim().slice(0, MAX) || (ort && ort.ll ? 'Ich bin hier' : '');
    if (ort && !ort.ll) { G.toast('Standort wird noch gesucht. Mit × ohne Standort senden.', 3500); return; }
    if (!x) { t.focus(); return; }
    const n = { x, t: Date.now(), v: G.ich(), h: G.handy };
    if (ort) n.o = { la: +ort.ll[0].toFixed(5), lo: +ort.ll[1].toFixed(5) };
    t.value = ''; setzeOrt(null); gezeichnet = ''; // nach dem Senden immer ganz nach unten
    G.aendere({ [`${pfad()}/${G.neueId('c')}`]: n });
  }

  return { aktualisiere, start(helfer) {
    G = helfer; const $ = G.$;
    document.querySelectorAll('.chat-knopf').forEach(b => { b.hidden = !Stand.gemeinsam; b.onclick = oeffne; });
    $('chat-zu').onclick = () => history.back();
    addEventListener('popstate', () => { if (offen) schliesse(); });
    document.addEventListener('visibilitychange', () => { if (offen && !document.hidden) aktualisiere(); });
    if (window.visualViewport) { visualViewport.addEventListener('resize', passeHoehe); visualViewport.addEventListener('scroll', passeHoehe); }
    $('chat-ich').onchange = e => { const w = e.target.value; e.target.blur(); G.waehleIch(w, aktualisiere); };
    $('chat-form').onsubmit = e => { e.preventDefault(); sende(); };
    $('chat-ort').onclick = () => setzeOrt(null);
    $('chat-bier').onclick = () => { vorlage('🍺 Hier gibt’s Bier!'); haengeOrtAn(); };
    $('chat-hilfe').onclick = () => { setzeOrt(null); vorlage(`🙋 Wer kann etwas übernehmen? ${G.woBinIch()}`); };
    $('chat-hier').onclick = haengeOrtAn;
    $('chat-verlauf').onclick = e => {
      const b = e.target.closest('[data-weg]'); if (!b) return;
      if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich löschen?'; return; }
      b.disabled = true; Stand.chefSchreibe({ [`${pfad()}/${b.dataset.weg}`]: null }).catch(() => { b.disabled = false; G.toast('Nicht möglich – Verbindung prüfen'); });
    };
  } };
})();
