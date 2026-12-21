/* Sprache: Deutsch ist die Grundsprache, gespeichert wird immer Deutsch. Übersetzt wird nur bei der Anzeige.
   L`…` übersetzt die Textstücke einer Vorlage (zwischen den Tags, dazu placeholder/aria-label/title/alt), tr() einen fertigen Text.
   Platzhalter im Wörterbuch: {0}, {1} … in der Reihenfolge der deutschen Vorlage. Ohne Eintrag bleibt der Text deutsch. */
'use strict';
// Die Demo hat einen eigenen Speicher (Schlüssel mit Vorsilbe, eigene Datenbank): Echte Einsätze werden davon nie berührt.
// Alle Dateien nehmen SP statt localStorage. Nur demoLaden() und demoEnde() in app.js greifen auf beide Seiten zu
const DEMO_VOR = 'demo:', demoKey = k => DEMO_VOR + k;
const IN_DEMO = (() => { try { return localStorage.getItem('sn-demo') === '1'; } catch { return false; } })();
const SP = { getItem: k => localStorage.getItem(IN_DEMO ? demoKey(k) : k), setItem: (k, v) => localStorage.setItem(IN_DEMO ? demoKey(k) : k, v) };
const SPRACHEN = { de: 'Deutsch', en: 'English' };
// Gewählte Sprache aus den Einstellungen. Beim allerersten Start die des Geräts; wer die App schon vor der Umschaltung hatte, bleibt bei Deutsch
let LANG = (() => {
  try {
    const s = JSON.parse(SP.getItem('sn-settings') || '{"name":"","firma":""}');
    if (!SPRACHEN[s.lang]) { s.lang = SP.getItem('sn-settings') || SP.getItem('sn-checklist') || /^de/i.test(navigator.language) ? 'de' : 'en'; SP.setItem('sn-settings', JSON.stringify(s)); }
    return s.lang;
  } catch { return 'de'; }
})();
document.documentElement.lang = LANG;
const LOC = () => LANG === 'de' ? 'de-DE' : 'en-GB';
const komma = s => LANG === 'de' ? s.replace('.', ',') : s;
// Kurz in einer anderen Sprache arbeiten (Bericht auf Englisch, App auf Deutsch)
async function inSprache(l, f) { const alt = LANG; LANG = SPRACHEN[l] ? l : alt; try { return await f(); } finally { LANG = alt; } }
// Wörterbuch: App (en.js) und Übersetzungen aus der privaten Checklisten-Datei (Block „en“)
const EN = {};
function woerter(o) {
  Object.entries(o || {}).forEach(([k, v]) => { if (typeof v !== 'string') return; EN[k] = v;
    if (k.includes(' (')) EN[k.split(' (')[0]] ??= v.split(' (')[0]; });
}
const trKern = s => { const k = s.trim().replace(/\s+/g, ' '); return k && Object.hasOwn(EN, k) ? s.match(/^\s*/)[0] + EN[k] + s.match(/\s*$/)[0] : null; };
function tr(s) {
  if (LANG === 'de' || typeof s !== 'string' || !s || s.includes('<')) return s;
  const t = trKern(s); if (t !== null) return t;
  for (const z of [' · ', ' – ']) if (s.includes(z)) return s.split(z).map(tr).join(z);
  return s;
}
// Werte in HTML-Vorlagen sind schon maskiert (&amp;): zum Nachschlagen zurückwandeln
const trWert = v => { if (typeof v !== 'string' || !/&(amp|lt|gt|quot|#39);/.test(v)) return tr(v); const r = v.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), t = tr(r); return t === r ? v : t.replace(/&/g, '&amp;'); };
function L(st, ...w) {
  if (LANG === 'de') return st.reduce((a, s, i) => a + s + (i < w.length ? w[i] : ''), '');
  const roh = (s, f) => s.replace(/\u0001(\d+)\u0002/g, (_, i) => f(w[i]));
  const text = s => {
    const ids = []; const k = s.replace(/\u0001(\d+)\u0002/g, (_, i) => `{${ids.push(i) - 1}}`);
    const rand = k.match(/^((?:\s|\{\d+\})*)([\s\S]*?)((?:\s|\{\d+\})*)$/);
    const t = trKern(k) ?? rand[1] + (trKern(rand[2]) ?? rand[2]) + rand[3];
    return t.replace(/\{(\d+)\}/g, (m, i) => ids[i] === undefined ? m : trWert(w[ids[i]]));
  };
  let feld = false;   // Inhalt eines <textarea> gehört dem Nutzer
  return st.reduce((a, s, i) => a + s + (i < w.length ? `\u0001${i}\u0002` : ''), '').split(/(<[^>]*>)/).map(x => {
    if (x[0] === '<') { feld = /^<textarea/i.test(x); return roh(x.replace(/\b(placeholder|aria-label|title|alt)="([^"]*)"/g, (_, n, v) => `${n}="${text(v)}"`), v => v); }
    return feld ? roh(x, v => v) : text(x);
  }).join('');
}
