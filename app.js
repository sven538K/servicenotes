/* ServiceNotes – Offline-Doku für den Außendienst.
   Alle Daten bleiben lokal auf dem Gerät (IndexedDB + localStorage). Kein Server, keine Cloud.
   Checklisten werden als eigene Datei importiert und liegen nur auf dem Gerät. */
'use strict';
const APP_VERSION = '0.20.0';
const CSV_AN = false;   // Geräteliste als CSV teilen: abgeschaltet, bis geklärt ist, ob das erlaubt ist

/* ------------------------------------------------------------ Helfer */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmtT = ts => { if (!ts) return '–'; const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtD = ts => { const d = new Date(ts); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
const fmtDT = ts => `${fmtD(ts)}, ${fmtT(ts)}`;
const fmtDur = ms => { if (ms == null || ms < 0) return '–'; const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}:${pad(m % 60)} h`; };
// Tage als 'JJJJ-MM-TT', gerechnet wird mittags (sonst verschiebt die Zeitumstellung den Tag)
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = s => new Date(s + 'T12:00:00');
const addDays = (s, n) => { const d = dayOf(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const monday = s => addDays(s, -((dayOf(s).getDay() + 6) % 7));
function kwOf(mon) { const y = dayOf(addDays(mon, 3)).getFullYear(); return { y, kw: 1 + Math.round((dayOf(mon) - dayOf(monday(`${y}-01-04`))) / 6048e5) }; }
const dm = s => `${s.slice(8)}.${s.slice(5, 7)}.`;
const kwName = mon => { const { y, kw } = kwOf(mon); return L`KW ${kw}${y === kwOf(monday(today())).y ? '' : '/' + y}`; };
// Termin eines Einsatzes: von/bis (Tage) und daraus woche (Montag). Bis v0.5 gab es nur die Woche.
const terminEnde = c => c.bis || (c.woche ? addDays(c.woche, 6) : '');
const terminKey = c => c.von || c.woche || '9';
const kwSpan = (von, bis) => { const a = monday(von), b = monday(bis); return a === b ? kwName(a) : L`KW ${kwOf(a).kw}–${kwOf(b).kw}`; };
const terminTxt = c => c.von ? `${c.von === c.bis ? `${wtag(c.von)} ${dm(c.von)}` : `${wtag(c.von)} ${dm(c.von)} – ${wtag(c.bis)} ${dm(c.bis)}`} · ${kwSpan(c.von, c.bis)}` : c.woche ? kwLabel(c.woche) : '';
const kwLabel = mon => `${kwName(mon)} · ${dm(mon)}–${dm(addDays(mon, 6))}`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const digits = s => String(s || '').replace(/\D/g, '');
// Gerätedaten und Case-Nummern immer groß: GROSS fürs Feld (Anzeige + Tastatur), gross() für den Wert
const GROSS = 'data-gross autocapitalize="characters" autocorrect="off" spellcheck="false" autocomplete="off"';
const gross = s => (s || '').trim().toUpperCase();
// Case-Nummern: „CAS“ steht schon im Feld, getippt wird nur die Nummer. Nur „CAS“ heißt leer, eingefügtes „CASCAS…“ und Leerzeichen werden bereinigt, reine Nummern ergänzt
const CAS = 'CAS', CASFELD = `${GROSS} inputmode="numeric" data-cas`;
const casNr = s => { const v = gross(s).replace(/^(CAS\s*)+(?=CAS)/, '').replace(/^CAS\s+/, 'CAS').replace(/^(?=\d+-\d{4}$)/, 'CAS'); return /^CAS[\s-]*$/.test(v) ? '' : v; };
const clone = o => JSON.parse(JSON.stringify(o));
const ICON = {
  plan: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>',
  done: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
  clock: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  people: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 0 1 0 6.5M17.5 14.5c2.3.9 3.5 2.7 3.5 5.5"/></svg>',
  gear: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  trash: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  cam: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  hin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v9"/><path d="M12 19v.1"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18v.5"/></svg>',
  box: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/></svg>',
  stift: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>',
  mehr: '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  book: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/></svg>',
  teil: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.500l8.200 4.750v9.500L12 21.500l-8.200-4.750v-9.500z"/><circle cx="12" cy="12" r="3.500"/></svg>',
  tool: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.500 6.500a4 4 0 0 1 5-3l-2.500 2.500 1 2 2 1 2.500-2.500a4 4 0 0 1-5.500 4.500L8 20a2.100 2.100 0 0 1-3-3l9-9z" transform="translate(-1.500 0)"/></svg>',
  copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>'
};
function toast(msg) { document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = tr(msg); document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }

/* ------------------------------------------------------------ Speicher */
const DB = {
  db: null,
  open(demo = IN_DEMO) {
    return new Promise((res, rej) => {
      const r = indexedDB.open(demo ? 'servicenotes-demo' : 'servicenotes', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('cases', { keyPath: 'id' }); d.createObjectStore('photos', { keyPath: 'id' }); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Speicher voll?'));
    });
  },
  // Einsätze und Fotos in EINER Transaktion: entweder alles oder nichts
  putAll(cs, ps) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(['cases', 'photos'], 'readwrite');
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Speicher voll?'));
      ps.forEach(p => t.objectStore('photos').put(p)); cs.forEach(c => t.objectStore('cases').put(c));
    });
  },
  all(s) { return this.tx(s, 'readonly', o => o.getAll()); },
  put(s, v) { return this.tx(s, 'readwrite', o => o.put(v)); },
  del(s, id) { return this.tx(s, 'readwrite', o => o.delete(id)); }
};

/* ------------------------------------------------------------ Demo
   Eigene Datei (format "servicenotes-demo") mit Checklisten und ausgedachten Einsätzen. Sie landet nur im Demo-Speicher.
   Zurück geht es mit der echten Checklisten-Datei oder „Demo beenden“, dann ist alles Eigene wieder da. */
async function demoLeeren(D) {
  Object.keys(localStorage).filter(k => k.startsWith(DEMO_VOR)).forEach(k => localStorage.removeItem(k));
  for (const s of ['cases', 'photos']) await D.tx(s, 'readwrite', o => o.clear());
}
async function demoLaden(j) {
  if (!j.checklist?.fallback?.steps || !/^\d{4}-\d\d-\d\d$/.test(j.stand)) throw new Error('Die Demo-Datei ist beschädigt.');
  pruefDaten(j);
  if (!await modal(L`<h2>Demo laden?</h2><div>Du bekommst ausgedachte Einsätze zum Ansehen und Ausprobieren.</div><div class="small muted">Deine eigenen Daten bleiben gespeichert, sind in der Demo aber nicht zu sehen. Für echte Einsätze lädst du wieder deine Checklisten-Datei.</div>
    <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Demo laden</button></div>`)) return;
  // Alle Tage so verschieben, dass „heute“ in der Datei wirklich heute ist
  const tage = Math.round((Date.parse(today()) - Date.parse(j.stand)) / 864e5), tag = s => /^\d{4}-\d\d-\d\d$/.test(s) ? addDays(s, tage) : s;
  const um = x => typeof x === 'string' ? tag(x) : typeof x === 'number' ? (x > 1e12 ? x + tage * 864e5 : x) : Array.isArray(x) ? x.map(um) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [tag(k), um(v)])) : x;
  const cl = { ...j.checklist, importedAt: Date.now() }, ohne = { ...cl, logo: undefined, en: undefined };
  const cs = j.cases.map(c => { const n = um(c); return { ...n, woche: n.von ? monday(n.von) : '', checklist: clone(ohne) }; });
  const ps = j.photos.map(p => ({ id: p.id, caseId: p.caseId, label: p.label, ts: um(p.ts), blob: new Blob([Uint8Array.from(atob(p.data), z => z.charCodeAt(0))], { type: 'image/jpeg' }) }));
  const D = Object.create(DB); await D.open(true); await demoLeeren(D); await D.putAll(cs, ps);
  Object.entries({ 'sn-checklist': cl, 'sn-settings': { ...j.settings, lang: LANG }, 'sn-kunden': um(j.kunden || []), 'sn-wissen': um(j.wissen || {}) }).forEach(([k, v]) => localStorage.setItem(demoKey(k), JSON.stringify(v)));
  localStorage.setItem('sn-demo', '1'); location.reload();
}
// cl = echte Checklisten-Datei, die gerade geladen wurde (ohne: nur beenden)
async function demoEnde(cl) {
  if (!await modal(L`<h2>Demo beenden?</h2><div>Alles, was du in der Demo eingetragen hast, wird gelöscht. Danach siehst du wieder nur deine eigenen Daten.</div>
    <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Demo beenden</button></div>`)) return;
  if (cl) localStorage.setItem('sn-checklist', JSON.stringify(cl));
  clearTimeout(saveTimer); await demoLeeren(DB); localStorage.removeItem('sn-demo'); location.reload();
}
const demoHinweis = () => !IN_DEMO ? '' : L`<div class="card row wrap-r warnbox demo">${ICON.warn}<div class="grow"><b>Das ist die Demo-Version</b><div class="small">Alle Einsätze sind ausgedacht. Für echte Einsätze lade wieder deine Checklisten-Datei.</div></div><label class="btn warn">Checklisten-Datei laden<input type="file" accept=".json,application/json" data-checklist hidden></label></div>`;

/* ------------------------------------------------------------ Checklisten
   Eingebaut ist nur eine neutrale DEMO. Die echten Checklisten importiert der Techniker als Datei
   (Einstellungen → Checklisten-Datei importieren). Sie werden nur lokal gespeichert. */
const DEMO_CHECKLIST = {
  format: 'servicenotes-checklisten', name: 'Demo-Checkliste (eingebaut)', version: 'demo', demo: true,
  families: [],
  fallback: { id: 'allgemein', name: 'Gerät', steps: [
    { id: 'sicht', q: 'Sichtprüfung Gerät & Installation', reasons: ['Beschädigung', 'Sonstiges'] },
    { id: 'funk', q: 'Technische Funktion geprüft', reasons: ['Funktionsstörung', 'Sonstiges'] },
    { id: 'rein', q: 'Gereinigt', reasons: ['Verschmutzung bleibt', 'Sonstiges'] },
    { id: 'kal', q: 'Kalibrierung bestanden', critical: true, reasons: ['Außerhalb Toleranz', 'Sonstiges'] },
    { id: 'zert', q: 'Zertifikat erstellt', type: 'check' },
    { id: 'zurueck', q: 'Kabel & Produkt wie vorgefunden', photo: 1 }
  ] },
  repair: { id: 'reparatur', name: 'Reparatur', steps: [
    { id: 'fehlerbild', q: 'Fehlerbild aufgenommen', photo: 1 },
    { id: 'massnahme', q: 'Reparatur durchgeführt', reasons: ['Nicht vor Ort reparierbar', 'Sonstiges'] },
    { id: 'funk', q: 'Funktionstest bestanden', critical: true, reasons: ['Fehler besteht weiter', 'Sonstiges'] }
  ] },
  commissioning: { id: 'inbetriebnahme', name: 'Inbetriebnahme', steps: [
    { id: 'einbau', q: 'Einbausituation dokumentiert', photo: 1 },
    { id: 'anschl', q: 'Anschlüsse korrekt', reasons: ['Fehler', 'Sonstiges'] },
    { id: 'funk', q: 'Funktionstest bestanden', critical: true, reasons: ['Keine Funktion', 'Sonstiges'] }
  ] },
  ce: { description: ['Calibration out of tolerance', 'Device not working'], cause: ['Hardware defect', 'Cause unclear'], solution: ['Device to be sent for repair', 'Customer informed'] }
};
function loadChecklist() { try { const j = JSON.parse(SP.getItem('sn-checklist') || 'null'); return j && j.format === 'servicenotes-checklisten' ? j : DEMO_CHECKLIST; } catch { return DEMO_CHECKLIST; } }
let CHECKLIST = loadChecklist(); woerter(CHECKLIST.en);

// geraete: arbeitet mit Gerätefamilien und eigener Checkliste je Typ
const ARTEN = {
  wk: { name: 'Wartung & Kalibrierung', geraete: true, bericht: 'Wartungs- und Kalibrierbericht', next: 'Nächste Kalibrierung', flow: { pass: 'Device_calibration_done', fail: 'Device_calibration_failed' } },
  w: { name: 'Wartung', geraete: true, bericht: 'Wartungsbericht', next: 'Nächste Wartung' },
  k: { name: 'Kalibrierung', geraete: true, bericht: 'Kalibrierbericht', next: 'Nächste Kalibrierung', flow: { pass: 'Device_calibration_done', fail: 'Device_calibration_failed' } },
  ibn: { name: 'Inbetriebnahme', bericht: 'Inbetriebnahme', next: 'Nächste Kalibrierung', flow: { pass: 'Device_commissioning', fail: 'Device_seen_defective' } },
  rep: { name: 'Reparatur', bericht: 'Reparatur', next: 'Nächste Kalibrierung' },
  pmi: { name: 'PMI', bericht: 'Preventive Maintenance Inspection' }
};
// Reparatur (wissen.js) und PMI (pmi.js) haben statt Schritten eine eigene Seite. Beide Bausteine liefern missing, started, st, finding, body, foot
const eigene_ = (c, d) => c.art === 'pmi' ? PMI : istRep(c, d) ? REP : null;
// PMI gibt es nur, wenn die Checklisten-Datei sie enthält
const artWaehlbar = (k, c) => k !== 'pmi' || !!CHECKLIST.pmi?.length || c?.art === 'pmi';
const mitFam = c => !!ARTEN[c.art].geraete;
// Nur Wartung: ohne Kalibrier-Schritte. Nur Kalibrierung: ohne Teile. Feinere Trennung über "nur": "w" | "k" in der Checklisten-Datei.
const KAL_STEPS = ['kal', 'zert', 'aufkleber'];
const stepInArt = (art, s) => art === 'w' ? s.nur !== 'k' && !KAL_STEPS.includes(s.id) : art === 'k' ? s.nur !== 'w' && s.type !== 'parts' : true;
// [Text im Bericht, Beschriftung]
const FUNK_REASONS = [['Anlage war nicht hochgefahren', 'Anlage war aus'], ['Linie war in Produktion und konnte nicht unterbrochen werden', 'Linie lief'], ['Gerät ist defekt', 'Gerät defekt'], ['Kunde wollte nicht warten', 'Kunde wollte nicht warten'], ['Sonstiges', 'Anderes']];
const funkArt = u => u.funkReason || (u.funkText ? 'Sonstiges' : '');   // früher gab es nur Freitext
const funkTxt = u => funkArt(u) === 'Sonstiges' ? (u.funkText || '').trim() : funkArt(u);
const PROD_REASONS = [['Keine Produktion während des Einsatzes', 'Keine Produktion'], ['Produktionsmaterial fehlte', 'Material fehlte'], ['Anlage war nicht hochgefahren', 'Anlage war aus'], ['Kunde wollte nicht warten', 'Kunde wollte nicht warten'], ['Sonstiges', 'Anderes']];
// Womit ohne Produktion getestet wurde. Prüfstifte und Kalibrierung gibt es nur bei Einsätzen mit Kalibrierung
const KEIN_ERSATZ = 'Kein Ersatztest möglich';
const mitKal = c => c.art === 'wk' || c.art === 'k';
// [Text im Bericht, Beschriftung]
const ersatzListe = c => [...(mitKal(c) ? [['Prüfung mit Prüfstiften', 'Prüfstifte'], ['Funktionsprüfung durch die Kalibrierung', 'Kalibrierung']] : []), ['Probelauf im Leerlauf', 'Leerlauf'], ['Anderes', 'Anderes']];
const ersatzArt = u => u.ersatzArt || (u.ersatz ? 'Anderes' : '');
const ersatzTxt = u => ersatzArt(u) === 'Anderes' ? (u.ersatz || '').trim() : ersatzArt(u);
const TEST_SATZ = { 'Prüfung mit Prüfstiften': 'Die Geräte wurden mit Prüfstiften getestet.', 'Funktionsprüfung durch die Kalibrierung': 'Die Funktion der Geräte wurde durch die Kalibrierung geprüft.', 'Probelauf im Leerlauf': 'Die Geräte wurden im Leerlauf getestet.' };
// Eine Frage statt drei (seit 0.11.0): u.test = 'prod' | 'ohne' | 'gar'.
// Frühere Übergaben haben u.funk / u.prod / u.noPhoto und behalten ihren Text, bis man etwas Neues antippt.
const TESTS = { prod: 'In Produktion', ohne: 'Ohne Produktion', gar: 'Gar nicht' };
const testArt = u => u.test || (u.prod === 'ja' ? 'prod' : u.funk === 'nein' ? 'gar' : u.funk === 'ja' && u.prod === 'nein' ? 'ohne' : '');
const prodTxt = u => u.prodReason === 'Sonstiges' ? (u.prodText || '').trim() : u.prodReason || '';
const ohnePunkt = t => t.replace(/[.\s]+$/, '');

/* ------------------------------------------------------------ Zustand */
let cases = [];
const photoURL = new Map(), photoMeta = new Map();
const ui = { view: 'home', tab: 'home', prefill: null, caseId: null, devId: null, search: '', filter: 'alle', group: 'typ', ctab: 'dev', dtab: 'check', rtab: 'bericht', ce: 'desc', kunde: '', selecting: false, selected: new Set() };
const settings = JSON.parse(SP.getItem('sn-settings') || '{"name":"","firma":""}');
const cur = () => cases.find(c => c.id === ui.caseId);
const curDev = () => cur()?.devices.find(d => d.id === ui.devId);

let saveTimer = null;
function save(c = cur(), now = false, feld = 'updatedAt') {
  if (!c) return;
  // Beginn merkt sich die App selbst: sobald am ersten Gerät etwas eingetragen ist
  if (c.v === 2 && !c.closed?.at && !startOf(c) && c.devices.some(d => devStarted(c, d) || d.photos?.length)) c.startedAt = Date.now();
  c[feld] = Date.now(); markDirty(); clearTimeout(saveTimer);
  const doIt = () => DB.put('cases', clone(c)).catch(e => alert(tr('Speichern fehlgeschlagen: ') + e));
  if (now) return doIt();
  saveTimer = setTimeout(doIt, 250);
}

const saveReise = () => save(cur(), true, 'reiseAt');

/* ------------------------------------------------------------ Datensicherung
   Eine ZIP-Datei mit allen Einsätzen, Fotos, Checklisten und Einstellungen. Geht nur über das Teilen-Menü raus,
   die App lädt nichts hoch. bk = { at: letzte Sicherung, cases, photos, dirtySince: erste Änderung danach } */
// Stand eines Einsatzes: Reisezeiten haben einen eigenen Zeitstempel, damit sie die Dokument-ID des Berichts nicht ändern
const stand = c => Math.max(c?.updatedAt || 0, c?.reiseAt || 0);
const BK_FORMAT = 'servicenotes-sicherung', BK_VERSION = 3, BK_REMIND_MS = 24 * 3600e3;
let bk = (() => { try { return JSON.parse(SP.getItem('sn-backup') || '{}') || {}; } catch { return {}; } })();
const saveBk = () => SP.setItem('sn-backup', JSON.stringify(bk));
function markDirty() { if (!bk.dirtySince) { bk.dirtySince = Date.now(); saveBk(); } }
const bkDue = () => !!bk.dirtySince && Date.now() - bk.dirtySince > BK_REMIND_MS;
const fmtMB = n => n < 1e6 ? L`${Math.max(1, Math.round(n / 1e3))} KB` : L`${komma((n / 1e6).toFixed(1))} MB`;
const nOf = (n, one, many) => { const w = tr(n === 1 ? one : many); return `${n} ${LANG === 'de' ? w : w[0].toLowerCase() + w.slice(1)}`; };
function photoRefs(o, out = new Set()) {
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'photos' && Array.isArray(v)) v.forEach(id => out.add(id)); else photoRefs(v, out); }
  return out;
}
const ANDROID = /Android/i.test(navigator.userAgent), hier = () => ANDROID ? LANG === 'de' ? 'Gerät' : 'device' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : 'iPad';
function bkBanner() {
  if (IN_DEMO || !bkDue()) return '';
  return L`<div class="card row warnbox">${ICON.warn}<div class="grow"><b>Datensicherung fällig</b><div class="small">${bk.at ? L`Zuletzt ${fmtDT(bk.at)}. Neuere Änderungen liegen nur auf diesem ${hier()}.` : L`Noch nie gesichert. Alles liegt nur auf diesem ${hier()}.`}</div></div><button class="btn warn" data-act="backup">Jetzt sichern</button></div>`;
}
function bkCard() {
  if (IN_DEMO) return L`<div class="card stack"><div class="lbl">Demo</div><div class="small">Alle Einsätze sind ausgedacht. Für echte Einsätze lade wieder deine Checklisten-Datei. Deine eigenen Daten sind dann wieder da.</div><button class="btn sec" data-act="demoEnde">Demo beenden</button></div>`;
  const st = bk.dirtySince ? L`<span class="badge b-rep">Änderungen nicht gesichert</span>` : bk.at ? L`<span class="badge b-ok">✓ alles gesichert</span>` : '';
  return L`<div class="card stack"><div class="row"><div class="lbl grow" style="margin:0">Datensicherung</div>${st}</div>
    <div class="small">${bk.at ? L`Letzte Sicherung: <b>${fmtDT(bk.at)}</b> · ${nOf(bk.cases, 'Einsatz', 'Einsätze')}, ${nOf(bk.photos, 'Foto', 'Fotos')}` : 'Noch keine Sicherung gemacht.'}</div>
    <button class="btn sec" data-act="backup" ${cases.length || eigene.length || wissenDa() ? '' : 'disabled'}>Alles sichern (eine Datei)</button>
    <label class="btn sec">Sicherung einspielen (.zip)<input type="file" accept=".zip,application/zip" data-restore hidden></label>
    <div class="small muted">Enthält Kundendaten und Fotos, also nur privat ablegen. Eine Kopie auf einem zweiten Gerät hilft auch, wenn das ${hier()} weg ist.</div></div>`;
}
async function buildBackup() {
  const at = Date.now(), list = clone(cases), ids = new Set(list.map(c => c.id));
  const photos = (await DB.all('photos')).filter(p => ids.has(p.caseId) || p.caseId === 'wissen'); const have = new Set(photos.map(p => p.id));
  const missing = [...photoRefs(list), ...photoRefs(wissen)].filter(id => !have.has(id)).length;
  let intervals = {}; try { intervals = JSON.parse(SP.getItem('sn-intervals') || '{}'); } catch { }
  const zip = new JSZip();
  zip.file('sicherung.json', JSON.stringify({ format: BK_FORMAT, version: BK_VERSION, app: APP_VERSION, at, cases: list,
    photos: photos.map(({ id, ts, label, caseId }) => ({ id, ts, label, caseId })), settings, intervals, kunden: eigene, wissen, checklist: CHECKLIST.demo ? null : CHECKLIST }), { compression: 'DEFLATE' });
  for (const p of photos) zip.file(`fotos/${p.id}.jpg`, await p.blob.arrayBuffer());   // JPEG ist schon komprimiert
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
  return { blob, at, cases: list.length, photos: photos.length, missing };
}
async function readBackup(file) {
  let zip; try { zip = await JSZip.loadAsync(file, { checkCRC32: true }); } catch { throw new Error('Die Datei ist beschädigt oder keine ZIP-Datei.'); }
  const f = zip.file('sicherung.json'); if (!f) throw new Error('Das ist keine ServiceNotes-Sicherung.');
  const j = JSON.parse(await f.async('string'));
  if (j.format !== BK_FORMAT || !Array.isArray(j.cases) || !Array.isArray(j.photos)) throw new Error('Das ist keine ServiceNotes-Sicherung.');
  if (j.version > BK_VERSION) throw new Error('Die Sicherung stammt aus einer neueren App-Version. Bitte erst die App aktualisieren.');
  pruefDaten(j);
  return { zip, j };
}
// Einsätze, Fotos und Wissen aus einer Datei: nur saubere Kennungen und bekannte Einsatzarten
function pruefDaten(j) {
  const okId = x => typeof x === 'string' && /^[\w-]+$/.test(x);
  if (!Array.isArray(j.cases) || !Array.isArray(j.photos)) throw new Error('Die Sicherung enthält ungültige Daten.');
  if (!j.cases.every(c => okId(c.id) && (c.v !== 2 || (ARTEN[c.art] && Array.isArray(c.devices) && c.devices.every(d => okId(d.id))))) || !j.photos.every(p => okId(p.id)) || ![...photoRefs(j.cases), ...photoRefs(j.wissen || {})].every(okId) || !WIS_LISTEN.every(k => (j.wissen?.[k] || []).every(x => okId(x?.id)))) throw new Error('Die Sicherung enthält ungültige Daten.');
}
// Was passiert beim Einspielen? Es gewinnt immer der neuere Stand, gelöscht wird nie etwas.
function planRestore(j) {
  const plan = { neu: [], ersetzt: [], gleich: [], behalten: [] };
  j.cases.forEach(b => { const l = cases.find(c => c.id === b.id); const tb = stand(b), tl = stand(l);
    (!l ? plan.neu : tb > tl ? plan.ersetzt : tb === tl ? plan.gleich : plan.behalten).push(b); });
  const keep = new Set(plan.behalten.map(c => c.id));
  const kOk = k => k && typeof k.kunde === 'string' && k.kunde.trim() && typeof k.id === 'string';
  plan.kunden = (Array.isArray(j.kunden) ? j.kunden : []).filter(k => kOk(k) && !((eigene.find(e => e.id === k.id)?.createdAt || 0) >= (+k.createdAt || 1)));
  plan.wissen = wissenPlan(j.wissen); const wf = photoRefs(plan.wissen);
  plan.photos = j.photos.filter(p => !photoMeta.has(p.id) && (p.caseId === 'wissen' ? wf.has(p.id) : !keep.has(p.caseId)));
  return plan;
}
async function applyRestore({ zip, j }, plan) {
  const photos = []; let missing = 0;
  for (const m of plan.photos) { const f = zip.file(`fotos/${m.id}.jpg`); if (!f) { missing++; continue; }
    photos.push({ id: m.id, ts: m.ts, label: m.label, caseId: m.caseId, blob: new Blob([await f.async('arraybuffer')], { type: 'image/jpeg' }) }); }
  const wasEmpty = !cases.length && !eigene.length && !wissenDa(), put = [...plan.neu, ...plan.ersetzt];
  await DB.putAll(put, photos);
  photos.forEach(p => { photoURL.set(p.id, URL.createObjectURL(p.blob)); photoMeta.set(p.id, { ts: p.ts, label: p.label }); });
  cases = [...cases.filter(c => !put.some(n => n.id === c.id)), ...put];
  if (plan.kunden.length) {
    const x = v => typeof v === 'string' ? v : '', p = k => ({ name: x(k?.name), tel: x(k?.tel), mail: x(k?.mail), mehr: (Array.isArray(k?.mehr) ? k.mehr : []).map(x).filter(Boolean) });
    eigene = [...eigene.filter(e => !plan.kunden.some(k => k.id === e.id)), ...plan.kunden.map(k => ({ id: k.id, eigen: true, createdAt: +k.createdAt || 1, kunde: k.kunde, adr: { str: x(k.adr?.str), plz: x(k.adr?.plz), ort: x(k.adr?.ort) }, land: x(k.land), kontakt: p(k.kontakt), resp: p(k.resp) }))];
    saveEigene();
  }
  wissenEinspielen(plan.wissen, j.wissen);
  // Einstellungen nur ergänzen, nichts auf diesem Gerät überschreiben
  ['name', 'firma'].forEach(k => { if (!settings[k] && j.settings?.[k]) settings[k] = String(j.settings[k]); });
  SP.setItem('sn-settings', JSON.stringify(settings));
  let iv = {}; try { iv = JSON.parse(SP.getItem('sn-intervals') || '{}'); } catch { }
  SP.setItem('sn-intervals', JSON.stringify({ ...(j.intervals || {}), ...iv }));
  if (CHECKLIST.demo && j.checklist?.format === 'servicenotes-checklisten' && j.checklist.fallback?.steps) { CHECKLIST = j.checklist; woerter(CHECKLIST.en); SP.setItem('sn-checklist', JSON.stringify(CHECKLIST)); }
  if (wasEmpty) { bk = { at: j.at, cases: j.cases.length, photos: j.photos.length }; saveBk(); } else if (put.length || plan.kunden.length || plan.wissen.n) markDirty();
  return missing;
}
function busy(text) { const m = $('#modal'); m.onclick = null; m.innerHTML = L`<div class="sheet"><h2>${esc(text)}</h2><div class="small muted">Bitte kurz warten und die App offen lassen.</div></div>`; m.hidden = false; return () => { m.hidden = true; }; }

/* ------------------------------------------------------------ Gerätetyp / Familie */
const SN_RE = /(SN-\d{3,5}-\d{3,5}|\d{2,6}\/\d{2,6}-\d{3,5})\s*$/i;
function familyOf(c, typ) {
  const T = normTyp(String(typ || '').replace(/^MESSKOPF\s+/i, ''));
  const f = (c.checklist.families || []).find(f => (f.match || []).some(m => T.includes(normTyp(m))));
  return f ? f.id : (c.checklist.fallback?.id || 'allgemein');
}
const normTyp = s => String(s || '').toUpperCase().replace(/\s+/g, '');
function famObj(c, id) { return (c.checklist.families || []).find(f => f.id === id) || c.checklist.fallback; }
function stepsFor(c, d) {
  if (eigene_(c, d)) return [];
  if (c.art === 'rep') return c.checklist.repair.steps;
  if (c.art === 'ibn') return c.checklist.commissioning.steps;
  // Schritte mit onlyTyp gelten nur für bestimmte Varianten (z. B. Antriebsrad nur bei CENTERWAVE 1200/1600)
  return famObj(c, d.fam).steps.filter(s => stepInArt(c.art, s)).filter(s => !s.onlyTyp || s.onlyTyp.some(m => normTyp(d.typ).includes(normTyp(m))));
}

/* ------------------------------------------------------------ Fachlogik */
// Foto vom Befund ist freiwillig (der Nachweis steht im Zertifikat), Pflicht sind nur die eingeplanten Fotos
const photoNeed = step => step.photo || 0;
function stepMissing(step, a) {
  if (step.type === 'parts') {
    if (!a.st) return ['Teile eintragen oder „Keine Teile“ wählen'];
    return a.st === 'ok' && !(a.parts || []).length ? ['Mindestens ein Teil eintragen'] : [];
  }
  if (!a.st) return [step.type === 'check' ? 'Erledigt? Ja oder Nein' : 'OK oder nicht OK wählen'];
  const m = [];
  if (a.st === 'nok') {
    if (!a.reason && !(a.note || '').trim()) m.push('Kurz notieren, was los ist');
    else if (a.reason === 'Sonstiges' && !(a.note || '').trim()) m.push('„Sonstiges“ kurz beschreiben');
  }
  const need = photoNeed(step), have = (a.photos || []).length;
  if (need > have) {
    if (a.noPhoto?.on) { if (!(a.noPhoto.reason || '').trim()) m.push('Grund angeben, warum kein Foto möglich ist'); }
    else m.push(need - have === 1 ? 'Noch 1 Pflichtfoto' : L`Noch ${need - have} Pflichtfotos`);
  }
  return m;
}
const partsOf = (c, d) => eigene_(c, d) ? eigene_(c, d).teile(d) : stepsFor(c, d).filter(s => s.type === 'parts').flatMap(s => d.ans[s.id]?.st === 'ok' ? (d.ans[s.id].parts || []) : []);
const partsTxt = list => list.map(p => `${tr(p.name)}${p.qty > 1 ? ' ×' + p.qty : ''}`).join(', ');
// Laser, Lump, Centerview, Capacitance, Spark: Ergebnis direkt in der Geräteliste antippen (Wunsch Sven 19.12.2026).
// d.direkt = { st: 'ok'|'note'|'fail', at, reason, note }, Fotos liegen in d.photos. Alle anderen Geräte laufen über die Checkliste.
const direktArt = (c, d) => mitFam(c) && /LASER|LUMP|CENTERVIEW|CAPACITANCE|SPARK/i.test(famObj(c, d.fam)?.name || '');
const stepsDone = (c, d) => eigene_(c, d) ? !eigene_(c, d).missing(c, d).length : !!d.direkt || stepsFor(c, d).every(s => d.ans[s.id]?.doneAt);
const anyNok = (c, d) => eigene_(c, d) ? eigene_(c, d).st(c, d) !== 'ok' : d.direkt ? d.direkt.st !== 'ok' : stepsFor(c, d).some(s => d.ans[s.id]?.st === 'nok');
// `nurHinweis` am Schritt: Gründe, mit denen das Gerät trotz entscheidendem Schritt bestehen kann (z. B. Werte an der Anzeige abgelesen)
const kritisch = (s, a) => !!s.critical && !s.nurHinweis?.includes(a?.reason || 'Sonstiges');
const critNok = (c, d) => eigene_(c, d) ? eigene_(c, d).st(c, d) === 'fail' : d.direkt ? d.direkt.st === 'fail' : stepsFor(c, d).some(s => d.ans[s.id]?.st === 'nok' && kritisch(s, d.ans[s.id]));
const needsPassQ = (c, d) => !eigene_(c, d) && !d.direkt && stepsDone(c, d) && anyNok(c, d) && !critNok(c, d);
function devFail(c, d) { return critNok(c, d) || (needsPassQ(c, d) && d.pass === 'nein'); }
// Wartung und Reparatur haben keinen Flow, die trägt der Techniker selbst in CE ein
const flowOf = (c, d) => ARTEN[c.art].flow?.[devFail(c, d) ? 'fail' : 'pass'] || '';
const ceRequired = (c, d) => flowOf(c, d) === 'Device_calibration_failed';
const ceComplete = d => ['desc', 'cause', 'sol'].every(k => (d.ce?.[k] || '').trim());
function direktMissing(c, d) {
  const e = d.direkt, m = []; if (!e || e.st === 'ok') return m;
  if (!(e.note || '').trim() && (!e.reason || e.reason === 'Sonstiges')) m.push(e.reason ? '„Sonstiges“ kurz beschreiben' : 'Grund wählen oder kurz notieren');
  if (e.st === 'fail') {
    if (ceRequired(c, d) && !ceComplete(d)) m.push('CE-Texte ausfüllen');
  }
  return m;
}
function devDone(c, d) {
  if (eigene_(c, d)) return stepsDone(c, d);
  if (d.direkt) return !direktMissing(c, d).length;
  if (!stepsDone(c, d)) return false;
  if (needsPassQ(c, d) && !d.pass) return false;
  if (ceRequired(c, d) && !ceComplete(d)) return false;
  return true;
}
const caseTxt = (c, d) => d.child && d.child === c.parent ? tr('Parent-Case ') + d.child : d.child;
const devStarted = (c, d) => eigene_(c, d) ? eigene_(c, d).started(d) : !!d.direkt || stepsFor(c, d).some(s => d.ans[s.id]?.st);
function devStatus(c, d) {
  if (!devDone(c, d)) return devStarted(c, d) ? 'run' : 'open';
  if (devFail(c, d)) return 'fail';
  return anyNok(c, d) ? 'note' : 'ok';
}
const STATUS = { ok: ['Bestanden', 'b-ok'], note: ['Mit Hinweis', 'b-rep'], fail: ['Nicht bestanden', 'b-def'], open: ['Offen', 'b-open'], run: ['In Arbeit', 'b-run'] };
// Reparaturen „laufen wieder“, sie „bestehen“ nicht
const REP_STATUS = { ok: 'Läuft wieder', note: 'Läuft eingeschränkt', fail: 'Nicht behoben' };
const stName = (c, st) => c?.art === 'rep' && REP_STATUS[st] || STATUS[st][0];
const badge = (st, c) => L`<span class="badge ${STATUS[st][1]}">${stName(c, st)}</span>`;
const tv = t => t ? (t.korr ?? t.t) : null;
// Beginn der Arbeit beim Kunden (times = Zeiterfassung bis v0.4, nur noch für alte Einsätze)
const startOf = c => c.startedAt || tv(c.times?.ankunft) || tv(c.times?.beginn) || null;
const hasReise = c => Object.values(c.reise?.tage || {}).some(t => t.e.length);
const phase = c => c.closed?.at ? 'done' : startOf(c) || hasReise(c) ? 'run' : 'plan';
/* Reisezeiten: nur für Svens Reisebericht, nie im Kundenbericht.
   c.reise.tage['JJJJ-MM-TT'] = { e: [{ id, a: Feld-ID, n: Name, k: Wirkung, t: 'HH:MM', kat?: abweichende Zeitart, txt? }], ueber?: true }
   Name und Wirkung stehen im Eintrag selbst: Felder ändern oder löschen lässt alte Einträge unberührt (ohne n/k: Einträge bis v0.6).
   Jedes Ereignis bestimmt, als was die Zeit DANACH zählt, bis zum nächsten Ereignis. */
// Namen genau wie beim Zeitenbuchen in der Firma (7010 Reisezeit, 7020 Reisezeit PKW Fahrzeugführer, 7030 Arbeitszeit extern)
const KAT = { fahrt: 'Reisezeit PKW Fahrzeugführer', reise: 'Reisezeit', arbeit: 'Arbeitszeit extern' };
const EV = {
  startFirma: ['Start Firma', 'fahrt'], startZuhause: ['Start Zuhause', 'fahrt'], startHotel: ['Start Hotel', 'fahrt'], startFahrt: ['Start Fahren', 'fahrt'],
  anKunde: ['Ankunft Kunde', 'arbeit'], endeKunde: ['Ende Kunde', 'fahrt'],
  anHotel: ['Ankunft Hotel', ''], anFlug: ['Ankunft Flughafen', 'reise'], landung: ['Landung', 'fahrt'], anBahn: ['Ankunft Bahnhof', 'reise'], anFirma: ['Ankunft Firma', ''], anZuhause: ['Ankunft Zuhause', ''],
  pause: ['Pause Anfang', 'pause'], pauseEnde: ['Pause Ende', 'weiter']
};
// Was ein Feld bewirkt. „pause“ merkt sich die Zeitart davor, „weiter“ setzt sie fort
const WIRKUNG = { ...KAT, '': 'Zählt nicht', pause: 'Pause (zählt nicht)', weiter: 'Weiter wie vor der Pause' };
// Felder zum Antippen: für alle einheitlich fest (v0.8.1). Frühere eigene Felder (settings.felder, v0.7) werden ignoriert, alte Einträge behalten ihren Namen
const FREI = { id: 'frei', n: 'Anderes', k: 'reise' };
// Alle Felder stehen immer da, in festen Reihen (Start, Ankunft, Rest); der wahrscheinlich nächste ist markiert
const FELD_REIHEN = [['startZuhause', 'startFirma', 'startHotel', 'startFahrt'], ['anFlug', 'landung', 'anKunde', 'anHotel', 'anFirma', 'anZuhause'], ['endeKunde']];
// Pause Anfang/Ende braucht Sven nicht als Knopf (18.12.2026); bleibt in EV für alte Einträge (eine Pause geht notfalls über „Anderes …“)
// Beim Start fragt die App, womit es losgeht. Taxi = Reisezeit, selbst fahren = Fahrzeugführer (e.mit)
const MIT = { pkw: ['Eigener PKW', 'fahrt'], firma: ['Firmen-/Mietwagen', 'fahrt'], taxi: ['Taxi', 'reise'] };
const MIT_FELDER = ['startZuhause', 'startFirma', 'startHotel'];
// Vorgeschlagen wird, womit du in diesem Einsatz zuletzt losgefahren bist (z. B. die ganze Woche Mietwagen)
const mitZuletzt = c => Object.keys(c.reise?.tage || {}).sort().flatMap(d => [...c.reise.tage[d].e].sort((a, b) => a.t.localeCompare(b.t))).filter(e => MIT[e.mit]).at(-1)?.mit || 'pkw';
const mitSetzen = (out, mit) => { if (!MIT[mit]) return out; out.mit = mit; if (MIT[mit][1] !== out.k) out.kat = MIT[mit][1]; else delete out.kat; return out; };
const stdFelder = () => FELD_REIHEN.flat().map(id => ({ id, n: EV[id][0], k: EV[id][1] }));
const felder = () => stdFelder();
const feldOf = id => felder().find(f => f.id === id) || FREI;
const evName = e => e.a === 'frei' && e.txt ? e.txt : e.n ?? EV[e.a]?.[0] ?? FREI.n;
const evWirkung = e => e.k ?? EV[e.a]?.[1] ?? FREI.k;
const minOf = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const std = min => komma((min / 60).toFixed(2));
const wtag = s => tr(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][dayOf(s).getDay()]);
const reiseTage = c => Object.keys(c.reise?.tage || {}).filter(d => c.reise.tage[d].e.length || tagKat(c, addDays(d, -1))).sort();
// Punkte des Tages mit Zeitart danach; lief der Vortag über Mitternacht, beginnt der Tag um 00:00
function tagPunkte(c, day) {
  const T = c.reise?.tage || {}, carry = tagKat(c, addDays(day, -1)), out = carry ? [{ t: '00:00', kat: carry, n: 'Mitternacht' }] : []; let vorPause = 'arbeit';
  [...(T[day]?.e || [])].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0).forEach(e => {
    const w = evWirkung(e);
    if (w === 'pause') vorPause = out.length ? out[out.length - 1].kat : 'arbeit';
    out.push({ t: e.t, kat: e.kat ?? (w === 'weiter' ? vorPause : w === 'pause' ? '' : w), n: evName(e), e });
  });
  return out;
}
// Zeitart, die über Mitternacht in den nächsten Tag weiterläuft ('' = keine)
function tagKat(c, day) { const t = c.reise?.tage?.[day]; return t?.ueber ? tagPunkte(c, day).pop()?.kat || '' : ''; }
/* Fehlt eine Buchung? Aus der Reihenfolge der Einträge, nicht aus der Uhrzeit. Die Zeit davor ist dann unklar und zählt nicht mit,
   bis die Buchung nachgetragen ist oder Sven „Passt so“ antippt (e.ok). Ergebnis: [{ a: fehlendes Feld, n, x: Punkt danach, v: Punkt davor }] */
const ANKUNFT = ['anKunde', 'anHotel', 'anFlug', 'landung', 'anFirma', 'anZuhause'], START = ['startHotel', 'startZuhause', 'startFirma', 'startFahrt'];
const ZIEL = { startHotel: 'anHotel', startZuhause: 'anZuhause', startFirma: 'anFirma' }, ABFAHRT = { anHotel: 'startHotel', anZuhause: 'startZuhause', anFirma: 'startFirma' };
function tagFehlt(c, day, p) {
  const out = []; let bei = !p[0]?.e && p[0]?.kat === 'arbeit';   // gerade beim Kunden (auch über Mitternacht)
  p.forEach((x, i) => {
    const v = p[i - 1], a = x.e?.a, pause = v?.e && evWirkung(v.e) === 'pause'; let f = '';
    if (a === 'endeKunde') f = bei || v?.kat === 'arbeit' ? '' : 'anKunde';
    else if (bei && v?.kat === 'arbeit' && (START.includes(a) || ANKUNFT.includes(a))) f = 'endeKunde';
    else if (ZIEL[a] && v?.kat) f = ZIEL[a];
    else if (v?.e?.a === 'anFlug' && v.kat && ANKUNFT.includes(a) && a !== 'landung') f = 'landung';
    else if (ANKUNFT.includes(a) && !v?.kat && !pause) f = 'start';
    if (a === 'anKunde') bei = true; else if (a === 'endeKunde' || START.includes(a) || ANKUNFT.includes(a)) bei = false;
    if (!f || x.e.ok) return;
    if (f === 'start') { const vor = v?.e?.a || [...(c.reise.tage[reiseTage(c).filter(d => d < day).at(-1)]?.e || [])].sort((m, n) => m.t < n.t ? -1 : 1).at(-1)?.a; out.push({ a: ABFAHRT[vor] || 'startZuhause', n: 'Start', x, v }); }
    else out.push({ a: f, n: EV[f][0], x, v });
  });
  return out;
}
function tagRoh(c, day) {
  const p = tagPunkte(c, day), sum = { fahrt: 0, reise: 0, arbeit: 0 }, last = p[p.length - 1], fehlt = tagFehlt(c, day, p);
  fehlt.forEach(f => { if (f.v?.kat) f.v.unklar = f.n; });
  p.forEach((x, i) => { x.bis = p[i + 1]?.t || (x.kat && c.reise.tage[day]?.ueber ? '24:00' : null); x.min = x.bis ? minOf(x.bis) - minOf(x.t) : 0; if (x.kat && x.bis && !x.unklar) sum[x.kat] += x.min; });
  return { p, sum, fehlt, offen: last?.kat && !last.bis ? last.kat : '' };
}
/* Gesetzliche Pause (§ 4 ArbZG, Wunsch von Sven: immer automatisch abziehen): über 6 Stunden 30 Minuten, über 9 Stunden 45 Minuten.
   Es zählt die aktive Arbeitszeit (Arbeit + selbst fahren) einer Schicht über alle Einsätze, auch über Mitternacht; ab 5 Stunden frei beginnt eine neue.
   Eingetragene Pausen und freie Lücken ab 15 Minuten sind schon nicht mitgezählt, abgezogen wird nur der Rest.
   Ergebnis: [{ id: Einsatz, day, k: Zeitart, min }], zuerst von der Arbeitszeit. lauf = laufenden Abschnitt bis jetzt mitrechnen */
const pauseSoll = min => min - 30 > 540 ? 45 : min > 360 ? 30 : 0;
function pauseAbzug(c, day, lauf) {
  const alle = [...cases.filter(x => x.v === 2 && x.id !== c?.id), ...(c ? [c] : [])], teile = [], out = [];
  [-1, 0, 1].forEach(n => { const d = addDays(day, n), m = n * 1440;
    alle.filter(x => x.reise?.tage?.[d] || tagKat(x, addDays(d, -1))).forEach(x => {
      tagSegs(x, d).forEach(s => { if (s.bis && !['luecke', 'pause'].includes(s.k) && (lauf || !s.lauf)) teile.push({ id: x.id, day: d, k: s.k, von: s.von + m, bis: s.bis + m }); });
      // Fehlt ein Start, ist die Lücke davor keine Pause
      tagRoh(x, d).fehlt.forEach(f => { if (f.n === 'Start' && f.v) teile.push({ k: 'unklar', von: minOf(f.v.t) + m, bis: minOf(f.x.t) + m }); });
    }); });
  teile.sort((a, b) => a.von - b.von);
  const schichten = []; let ende = -Infinity;
  teile.forEach(t => {
    const frei = t.von - ende; if (frei >= 300) schichten.push({ t: [], frei: 0 }); else if (frei >= 15) schichten.at(-1).frei += frei;
    schichten.at(-1).t.push(t); ende = Math.max(ende, t.bis);
  });
  schichten.forEach(x => {
    const g = new Map(); x.t.filter(t => t.k === 'arbeit' || t.k === 'fahrt').forEach(t => { const k = [t.id, t.day, t.k].join('|'), e = g.get(k) || { id: t.id, day: t.day, k: t.k, min: 0 }; e.min += t.bis - t.von; g.set(k, e); });
    const l = [...g.values()].sort((a, b) => a.k !== b.k ? (a.k === 'arbeit' ? -1 : 1) : b.min - a.min);
    let rest = Math.max(0, pauseSoll(l.reduce((y, e) => y + e.min, 0)) - x.frei);
    l.forEach(e => { const min = Math.min(rest, e.min); rest -= min; if (min) out.push({ ...e, min }); });
  });
  return out.filter(x => x.day === day);
}
// Stunden eines Tages im Einsatz, Pause schon abgezogen
function tagCalc(c, day) {
  const r = tagRoh(c, day); r.pause = 0;
  pauseAbzug(c, day).filter(x => x.id === c.id).forEach(x => { r.sum[x.k] -= x.min; r.pause += x.min; });
  return r;
}
/* Zeitbalken (Wunsch eines Kollegen): grau = nicht gebucht. Abschnitte eines Tages in Minuten; heute läuft der letzte bis jetzt,
   an früheren Tagen ohne Ende bleibt er offen (ende: true) */
function tagSegs(c, day) {
  const r = tagRoh(c, day), l = r.p.at(-1), d = new Date(), jetzt = d.getHours() * 60 + d.getMinutes();
  const out = r.p.filter(x => x.bis && x.min > 0).map(x => ({ von: minOf(x.t), bis: minOf(x.bis), k: x.unklar ? 'unklar' : x.kat || (x.e && evWirkung(x.e) === 'pause' ? 'pause' : 'luecke') }));
  if (r.offen && day === today() && jetzt > minOf(l.t)) out.push({ von: minOf(l.t), bis: jetzt, k: r.offen, lauf: true });
  else if (r.offen && day < today()) out.push({ von: minOf(l.t), bis: null, k: 'ende' });
  return out;
}
// Aktive Arbeitszeit eines Tages (Minuten): Arbeit + selbst fahren, über alle Einsätze, ohne Pause, heute bis jetzt. Reisezeit (Flug, Taxi) zählt nicht.
// Mehr als 10 Stunden werden überall rot hervorgehoben
const AKTIV_MAX = 600;
const aktiv = day => cases.filter(c => c.v === 2 && hasReise(c)).reduce((x, c) => x + tagSegs(c, day).reduce((y, s) => y + (s.bis && (s.k === 'fahrt' || s.k === 'arbeit') ? s.bis - s.von : 0), 0), 0) - pauseAbzug(null, day, true).reduce((x, p) => x + p.min, 0);
const zuLang = day => aktiv(day) > AKTIV_MAX;
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const balken = (segs, a, b, zahlen) => L`<div class="zb ${zahlen ? 'gross' : ''}">${segs.map(s => { const bis = s.bis ?? b, w = (bis - s.von) / (b - a) * 100;
  return w > 0 ? L`<i class="${s.k} ${s.lauf ? 'lauf' : ''}" style="left:${(s.von - a) / (b - a) * 100}%;width:${w}%">${s.k === 'ende' ? (w > 14 ? 'kein Ende' : '') : s.k === 'unklar' ? (w > 5 ? '?' : '') : zahlen && w >= 11 ? std(bis - s.von) : ''}</i>` : ''; }).join('')}</div>`;
// Balken in der Tageskarte: vom ersten bis zum letzten Eintrag, Uhrzeiten darunter (Lücken zuerst, was zu eng wäre entfällt)
function tagBalken(c, day) {
  const segs = tagSegs(c, day).filter(s => s.bis); if (!segs.length) return '';
  const a = segs[0].von, b = segs.at(-1).bis, pos = m => (m - a) / (b - a) * 100, lueck = segs.filter(s => s.k === 'luecke'), fehlt = tagCalc(c, day).fehlt, marken = [a, b];
  [...[...lueck, ...segs.filter(s => s.k === 'unklar')].flatMap(s => [s.von, s.bis]), ...segs.map(s => s.bis)].forEach(m => { if (marken.every(x => Math.abs(pos(x) - pos(m)) >= 12)) marken.push(m); });
  return L`<div class="zb-tag">${balken(segs, a, b, true)}<div class="zax">${marken.map(m => L`<em class="${m === a ? 'li' : m === b ? 're' : ''}" style="left:${pos(m)}%">${hm(m)}</em>`).join('')}</div></div>
    ${(l => l.length ? L`<div class="zluecke">${l.map(s => L`${hm(s.von)} bis ${hm(s.bis)} nicht gebucht (${std(s.bis - s.von)})`).join('<br>')}</div>` : '')(lueck.filter(s => !fehlt.some(f => f.n === 'Start' && minOf(f.x.t) === s.bis)))}`;
}
// Überblick über die Reise: eine Zeile pro Tag, alle auf derselben Uhrzeit-Achse. Antippen springt zum Tag
function zeitUeberblick(c) {
  const tage = reiseTage(c); if (tage.length < 2) return '';
  let alle = []; for (let d = tage[0]; d <= tage.at(-1) && alle.length < 32; d = addDays(d, 1)) alle.push(d);
  if (alle.length > 31) alle = tage;   // weit auseinander: nur gebuchte Tage
  const S = alle.map(d => [d, tagSegs(c, d)]), z = S.flatMap(([, s]) => s.flatMap(x => [x.von, x.bis ?? x.von + 60]));
  if (!z.length) return '';
  const a = Math.floor(Math.min(...z) / 120) * 120, b = Math.ceil(Math.max(...z) / 120) * 120, schritt = b - a > 960 ? 240 : 120, achse = [];
  for (let m = a; m <= b; m += schritt) achse.push(m);
  const da = new Set(S.flatMap(([, s]) => s.map(x => x.k))), LEG = { fahrt: 'Fahrzeugführer', reise: 'Reisezeit', arbeit: 'Arbeitszeit extern', pause: 'Pause', luecke: 'Nicht gebucht', unklar: 'Buchung fehlt' };
  if (alle.some(d => tagCalc(c, d).fehlt.length)) da.add('unklar');
  return L`<div class="card stack zu"><h2>Überblick</h2><div class="zleg">${Object.entries(LEG).filter(([k]) => da.has(k)).map(([k, n]) => L`<span><i class="${k}"></i>${n}</span>`).join('')}</div>
    <div><div class="zr"><b></b><div class="zax">${achse.map(m => L`<em style="left:${(m - a) / (b - a) * 100}%">${m / 60}</em>`).join('')}</div><span></span></div>
    ${S.map(([d, s]) => { const frei = [0, 6].includes(dayOf(d).getDay()), sum = Object.values(tagCalc(c, d).sum).reduce((x, y) => x + y, 0);
      return L`<button class="zr" data-act="zuTag" data-tag="${d}"><b>${wtag(d)} ${dm(d)}</b>${tage.includes(d) ? balken(s, a, b) : L`<div class="zb nix ${frei ? 'frei' : ''}">nichts gebucht</div>`}<span class="${zuLang(d) ? 'ueb' : tagCalc(c, d).fehlt.length ? 'wa' : ''}">${sum ? std(sum) : '–'}</span></button>`; }).join('')}</div>${alle.some(zuLang) ? L`<div class="zleg"><span><i class="rot"></i>Über 10 Stunden aktiv</span></div>` : ''}</div>`;
}
// Was kommt als Nächstes? Standardfelder nach üblichem Ablauf, eigene Felder, sobald sie an der Zeitart etwas ändern
function evNext(c, day) {
  const p = tagPunkte(c, day), l = p[p.length - 1], F = felder();
  if (l?.e && evWirkung(l.e) === 'pause') { const w = F.filter(f => f.k === 'weiter'); if (w.length) return w; }
  const ueblich = !l ? ['startFirma', 'startZuhause', 'startHotel', 'anKunde']
    : { fahrt: ['anKunde', 'anHotel', 'anFlug', 'anFirma', 'anZuhause'], reise: ['landung', 'startFahrt', 'anKunde', 'anHotel', 'anZuhause'], arbeit: ['endeKunde', 'pause'], '': ['startHotel', 'startFirma', 'startZuhause', 'startFahrt'] }[l.kat];
  const jetzt = l?.kat || '';
  return F.filter(f => EV[f.id]?.[1] === f.k ? ueblich.includes(f.id) : f.k !== 'weiter' && (f.k === 'pause' ? '' : f.k) !== jetzt);
}

// Adresse und Ansprechpartner (adresse/ap = Textfelder bis v0.4)
const addrLines = c => (c.adr ? [c.adr.str, [c.adr.plz, c.adr.ort].filter(Boolean).join(' ')] : [c.adresse]).filter(Boolean);
const ortOf = c => c.adr?.ort || c.land || '';
const KONTAKTE = [['kontakt', 'Customer Contact'], ['resp', 'Responsible Contact']];
const kontaktOf = (c, k) => c[k] || (k === 'kontakt' && c.ap ? { name: c.ap, tel: '' } : { name: '', tel: '' });
const hatKontakt = x => !!(x.name || x.tel || x.mail || x.mehr?.length);
const kontaktHtml = c => KONTAKTE.map(([k, l]) => [l, kontaktOf(c, k)]).filter(([, x]) => hatKontakt(x)).map(([l, x]) => {
  const b = [...[x.tel, ...(x.mehr || [])].filter(Boolean).map(t => L`<a class="btn sec" href="tel:${esc(t.replace(/[^\d+]/g, ''))}">${esc(t)}</a>`), ...(x.mail ? [L`<a class="btn sec" href="mailto:${esc(encodeURI(x.mail))}">${esc(x.mail)}</a>`] : [])];
  return L`<div class="row kon ${b.length > 1 ? 'viel' : ''}"><div class="grow"><div class="small muted">${l}</div><b>${esc(x.name || '–')}</b></div>${b.join('')}</div>`; }).join('');
// Felder eines Ansprechpartners, im Einsatz-Formular (id) und im Kunden-Dialog (name) gleich
const mehrTel = (k, v = '') => L`<div class="field mehrtel">Weitere Nummer<div class="row"><input class="inp grow" type="tel" name="${k}_mehr${uid()}" data-mehr value="${esc(v)}" autocomplete="off" aria-label="Weitere Nummer"><button type="button" class="btn sec eck bad-l" data-act="telWeg" aria-label="Nummer entfernen">✕</button></div></div>`;
function kontaktFelder(k, x = {}) {
  const f = (n, label, v, attr = '') => L`<label class="field">${label}<input class="inp" id="nc-${k}-${n}" name="${k}_${n}" value="${esc(v || '')}" autocomplete="off" ${attr}></label>`;
  return L`<div class="kt" data-kt="${k}">${f('name', 'Name', x.name)}<div class="field mehrtel">Telefon<div class="row"><input class="inp grow" id="nc-${k}-tel" name="${k}_tel" type="tel" value="${esc(x.tel || '')}" autocomplete="off" aria-label="Telefon"><button type="button" class="btn sec eck" data-act="telDazu" data-k="${k}" aria-label="Weitere Nummer">+</button></div></div>${(x.mehr || []).map(v => mehrTel(k, v)).join('')}${f('mail', 'E-Mail', x.mail, 'type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false"')}</div>`;
}
const ivKey = (kunde, art) => (kunde || '').toLowerCase() + (art === 'w' ? tr('|wartung') : '');   // Wartung hat eigene Intervalle
function loadIntervals(kunde, art) { let all = {}; try { all = JSON.parse(SP.getItem('sn-intervals') || '{}'); } catch { } return clone(all[ivKey(kunde, art)] || { def: CHECKLIST.interval || 12, byFam: {} }); }
// Merkt sich pro Kunde nur das geänderte Gerät, damit parallele Einsätze sich nichts überschreiben
function saveIntervals(c, d) {
  if (!c.kunde) return; let all = {}; try { all = JSON.parse(SP.getItem('sn-intervals') || '{}'); } catch { }
  const k = ivKey(c.kunde, c.art), alt = all[k] || c.intervals; all[k] = { ...alt, bySn: { ...alt.bySn, [d.sn]: d.interval } }; SP.setItem('sn-intervals', JSON.stringify(all));
}
const famInterval = (c, fam) => c.intervals?.byFam?.[fam] ?? c.intervals?.def ?? 12;
const intervalFor = (c, d) => d.interval ?? c.intervals?.bySn?.[d.sn] ?? famInterval(c, d.fam);
// Nach dem Wiederöffnen behält ein korrigierter Schritt seine ursprüngliche Zeit, sonst verschiebt sich die nächste Prüfung
const fertigAt = a => cur().wieder && a.war || Date.now();
const geprueft = d => lastDone(d) ? fmtD(lastDone(d)) : '–';
const lastDone = d => Math.max(0, d.direkt?.at || 0, d.rep?.at || 0, d.pmi?.at || 0, ...Object.values(d.ans).map(a => a.doneAt || 0));
function nextDue(c, d) { const b = new Date(lastDone(d) || startOf(c) || Date.now()); b.setDate(1); b.setMonth(b.getMonth() + intervalFor(c, d)); return `${pad(b.getMonth() + 1)}/${b.getFullYear()}`; }
const dueText = (c, d) => devStatus(c, d) === 'fail' ? 'nach Reparatur' : nextDue(c, d);   // nicht bestanden: kein Datum, das „in Ordnung bis“ vortäuscht
const IV_OPTS = [1, 3, 6, 12, 18, 24, 36];
const ivSelect = (val, locked) => L`<select class="inp auto" data-iv ${locked ? 'disabled' : ''}>${[...new Set([...IV_OPTS, val])].sort((a, b) => a - b).map(m => L`<option value="${m}" ${val === m ? 'selected' : ''}>${nOf(m, 'Monat', 'Monate')}</option>`).join('')}</select>`;
const zustandOk = z => (z?.photos || []).length > 0 || (z?.noPhoto?.on && (z.noPhoto.reason || '').trim());
// Übersichtsfotos vom Kundenzustand sind freiwillig (Ist-Zustand steht bei jedem Gerät). Nur wer vorher fotografiert hat, braucht auch das Gegenstück.
const nachherPflicht = c => (c.zustand.vorher.photos || []).length > 0;
const nachherOk = c => !nachherPflicht(c) || zustandOk(c.zustand.nachher);
function stage(c) {
  if (c.closed?.at) return 4;
  if (!c.devices.length || !c.devices.every(d => devDone(c, d)) || !nachherOk(c)) return 1;   // gilt auch nach dem Wiederöffnen
  return 3;
}
// Übergabe ist freiwillig: im Bericht nur, wenn sie ausgefüllt und nicht abgewählt ist (c.ueAn === false)
const uebAn = c => !!c.ue?.doneAt && c.ueAn !== false && (!!c.closed?.at || !ueMissing(c.ue).length);
function ueMissing(u) {
  if (!u.test) return u.doneAt && u.funk ? [] : ['Wählen, wie getestet wurde'];
  const m = [];
  if (u.test === 'ohne') {
    if (!ersatzTxt(u)) m.push(ersatzArt(u) ? 'Beschreiben, womit getestet wurde' : 'Wählen, womit getestet wurde');
    if (!prodTxt(u)) m.push(u.prodReason ? 'Beschreiben, warum nicht in Produktion' : 'Grund wählen, warum nicht in Produktion');
  }
  if (u.test === 'gar' && !funkTxt(u)) m.push(funkArt(u) ? 'Beschreiben, warum kein Test' : 'Grund wählen, warum kein Test');
  return m;
}
function ueSentence(c) {
  const u = c.ue || {}; if (c.closed?.at && u.sentence && (u.sentL || 'de') === LANG) return u.sentence;
  const p = [];
  if (u.test) {
    if (u.test === 'prod') p.push('Die Geräte wurden unter realen Produktionsbedingungen getestet.');
    if (u.test === 'ohne') p.push(TEST_SATZ[u.ersatzArt] || L`Die Geräte wurden ohne laufende Produktion getestet: ${ohnePunkt(ersatzTxt(u)) || '…'}.`, L`Ein Test unter realen Produktionsbedingungen war nicht möglich (Grund: ${ohnePunkt(prodTxt(u)) || '…'}).`);
    if (u.test === 'gar') p.push(L`Ein Funktionstest war nicht möglich (Grund: ${ohnePunkt(funkTxt(u)) || '…'}).`);
    return [...p, 'Die Geräte wurden im dokumentierten Zustand übergeben.'].map(tr).join(' ');
  }
  if (u.funk === 'ja') p.push('Ein Funktionstest wurde durchgeführt.');
  if (u.funk === 'nein') p.push(L`Ein Funktionstest war nicht möglich (Grund: ${funkTxt(u) || '…'}).`);
  if (u.prod === 'ja') p.push('Die Geräte wurden unter realen Produktionsbedingungen getestet.');
  if (u.prod === 'nein') { const g = u.prodReason === 'Sonstiges' ? (u.prodText || '…') : (u.prodReason || '…'); p.push(L`Ein Test unter realen Produktionsbedingungen war nicht möglich (Grund: ${g}).`);
    const e = ersatzTxt(u); if (e === KEIN_ERSATZ) p.push('Auch ein Ersatztest war nicht möglich.'); else if (e || u.funk !== 'nein') p.push(L`Ersatzweise: ${e || '…'}.`); }
  p.push('Die Geräte wurden im dokumentierten Zustand übergeben.');
  return p.map(tr).join(' ');
}

/* ------------------------------------------------------------ Fotos */
async function addPhoto(file, label, caseId = ui.caseId) {
  const ts = Date.now();
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const sc = Math.min(1, 1600 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src);
  const txt = `${fmtDT(ts)} · ${label}`; const fs = Math.max(18, Math.round(cv.width / 45));
  g.font = `600 ${fs}px -apple-system, sans-serif`; const w = g.measureText(txt).width;
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, cv.height - fs * 1.8, w + fs * 1.2, fs * 1.8);
  g.fillStyle = '#fff'; g.fillText(txt, fs * 0.6, cv.height - fs * 0.6);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.8));
  const id = uid();
  await DB.put('photos', { id, blob, ts, label, caseId });
  photoURL.set(id, URL.createObjectURL(blob)); photoMeta.set(id, { ts, label });
  return id;
}
async function loadPhotos() { for (const p of await DB.all('photos')) { photoURL.set(p.id, URL.createObjectURL(p.blob)); photoMeta.set(p.id, { ts: p.ts, label: p.label }); } }
function photoGrid(list, need, ctx, locked, key) {
  const items = (list || []).map(id => L`<div class="ph"><img src="${photoURL.get(id) || ''}" alt="Foto ${esc(photoMeta.get(id)?.label)}">${locked ? '' : L`<button class="x" data-act="delPhoto" data-ctx="${ctx}" data-id="${id}" aria-label="Foto löschen">×</button>`}</div>`);
  if (!locked) {
    const missing = Math.max(0, need - (list || []).length);
    for (let i = 0; i < Math.max(missing, 1); i++) {
      const req = i < missing;
      items.push(L`<label class="slot ${req ? 'req' : ''}">${ICON.cam}${req ? 'Pflichtfoto' : (list || []).length ? 'weiteres Foto' : 'Foto aufnehmen'}<input type="file" accept="image/*" capture="environment" data-photo="${ctx}"></label>`);
    }
  }
  return key ? pg(key, items.join(''), 'photos') : L`<div class="photos">${items.join('')}</div>`;
}
function noPhotoBox(obj, ctx) {
  if (!obj?.on) return L`<button class="btn sec kl" data-act="noPhoto" data-ctx="${ctx}">Foto nicht möglich?</button>`;
  return L`<div class="followup"><div class="h">Foto nicht möglich – wird im Bericht markiert</div>
    <label class="field">Warum? (Pflicht)<textarea class="inp" data-bind="${ctx}.noPhoto.reason" placeholder="z. B. Fotoverbot beim Kunden">${esc(obj.reason)}</textarea></label>
    <button class="btn sec" data-act="noPhoto" data-ctx="${ctx}">Doch ein Foto machen</button></div>`;
}
// Kontext-Objekte für Fotos/Bindings
function ctxObj(ctx) {
  const c = cur();
  if (ctx === 'ue') return c.ue;
  if (ctx === 'vorher') return c.zustand.vorher;
  if (ctx === 'nachher') return c.zustand.nachher;
  if (ctx === 'ans') return stepAns();
  if (ctx === 'dev') return curDev();
  if (ctx === 'rep') return repOf(curDev());
  if (ctx === 'edit') return ui.edit?.o;
  if (ctx === 'pmi') return pmiOf(curDev());
  if (ctx.startsWith('pmi:')) { const a = pmiOf(curDev()).a; return a[ctx.slice(4)] = a[ctx.slice(4)] || {}; }
  return null;
}

/* ------------------------------------------------------------ Views */
// Hauptseiten haben links das Menü, Einsatz-Seiten einen Zurück-Knopf (zurück zur zuletzt benutzten Hauptseite)
// Menü nach Wichtigkeit: was im Einsatz gebraucht wird, dann Nachschlagen, dann Ablage. TRENN = hier beginnt eine neue Gruppe
const TABS = { home: ['Übersicht', 'plan'], zeiten: ['Zeiten', 'clock'], wissen: ['Wissen', 'book'], ersatz: ['Ersatzteile', 'teil'], werkzeug: ['Werkzeug', 'tool'], kunden: ['Kunden', 'people'], erledigt: ['Erledigt', 'done'], archiv: ['Archiv', 'box'], settings: ['Einstellungen', 'gear'] };
const TRENN = ['wissen', 'kunden'];
// Auf dem iPhone passen nicht alle Menüpunkte hin: diese stehen dort unter „Mehr“
const MEHR = ['werkzeug', 'kunden', 'erledigt', 'archiv', 'settings'];
const topbar = (title, back) => L`<header class="top"><div class="left">${back ? L`<button class="back" data-act="go" data-view="${back === 'home' ? ui.tab : back}" aria-label="Zurück">‹<span> Zurück</span></button>` : ''}<div class="title">${esc(title)}</div></div><div class="brand">${logo()}</div>${netz()}</header>`;
// Reiter innerhalb einer Seite. list = [[Schlüssel, Name]], act bekommt data-k
const tabs = (act, list, on) => L`<nav class="tabs">${list.map(([k, n]) => L`<button class="${k === on ? 'on' : ''}" data-act="${act}" data-k="${k}">${n}</button>`).join('')}</nav>`;
// Liste, die den freien Platz füllt und nur scrollt, wenn nicht alles passt. render() merkt sich die Stelle.
const pg = (key, items, cls = '', show = '') => L`<div class="pg ${cls}" data-pg="${key}" data-show="${show}">${items}</div>`;
// Firmenlogo (optional) steckt in der privaten Checklisten-Datei, nie im öffentlichen Code. Nur Anzeige in der App, nicht im Bericht.
const logo = () => /^data:image\/(png|jpeg);base64,[\w+/=]+$/.test(CHECKLIST.logo || '') ? L`<img src="${CHECKLIST.logo}" alt="${esc(CHECKLIST.name)}">` : '';
const netz = () => IN_DEMO ? '<div class="net"><b class="badge demo-b">DEMO</b></div>' : L`<div class="net ${navigator.onLine ? 'on' : ''}"><i></i><span>${navigator.onLine ? 'Online' : 'Offline'}</span></div>`;
const shell = html => topbar('ServiceNotes') + L`<div class="shell"><nav class="side">${Object.entries(TABS).map(([k, [n, i]]) => L`<button class="${ui.tab === k ? 'on' : ''}${MEHR.includes(k) ? ' neb' : ''}${TRENN.includes(k) ? ' trenn' : ''}" data-act="go" data-view="${k}">${ICON[i]}<span>${n}</span></button>`).join('')}<button class="mehr ${MEHR.includes(ui.tab) ? 'on' : ''}" data-act="mehr">${ICON.mehr}<span>Mehr</span></button><div class="ver">v${APP_VERSION}</div></nav><main class="wrap">${html}</main></div>`;
const V = {};

function caseCard(c) {
  if (c.v !== 2) return L`<div class="card case"><div class="main"><b>${esc(c.kunde)}</b><div class="small muted">Testeinsatz aus Version 0.1 – nicht mehr bearbeitbar</div></div><button class="btn sec small" data-act="delOld" data-id="${c.id}">Löschen</button></div>`;
  const ph = phase(c), n = c.devices.length, done = c.devices.filter(d => devDone(c, d)).length;
  const st = ph === 'done' ? L`<span class="small muted">${fmtD(c.closed.at)}</span>` : ph === 'run' ? L`<span class="badge b-run">In Arbeit</span>` : L`<span class="badge b-open">Geplant</span>`;
  const info = [ortOf(c), ARTEN[c.art].name, ph === 'run' && n ? L`${done}/${n} Geräte` : n ? nOf(n, 'Gerät', 'Geräte') : '', ph === 'plan' && c.von ? terminTxt(c) : ''].filter(Boolean).map(esc).join(' · ');
  return L`<div class="card case" data-act="open" data-hold="caseMenu" data-id="${c.id}"><div class="main"><b>${esc(c.kunde || c.parent || 'Kunde noch offen')}</b><div class="small muted">${info}</div><div class="small muted">${esc(!c.kunde && c.parent ? 'Firma noch offen' : c.parent || 'ohne Parent-Case')}</div></div>${st}</div>`;
}
// Leere Seite: großes graues Symbol und ein kurzes Wort, mittig (Variante A, Sven 18.12.2026)
const leer = (icon, txt) => L`<div class="leer">${ICON[icon].replace(/width="\d+" height="\d+"/, 'width="56" height="56"')}<div>${txt}</div></div>`;
const secHead = (t, cls = '') => L`<h2 class="sechead ${cls}">${t}</h2>`;

// Übersicht: nur was läuft und was ansteht. Erledigtes liegt unter „Erledigt“.
V.home = () => {
  const v2 = cases.filter(c => c.v === 2), old = cases.filter(c => c.v !== 2);
  const run = v2.filter(c => phase(c) === 'run').sort((a, b) => (startOf(b) || b.createdAt) - (startOf(a) || a.createdAt));
  const plan = v2.filter(c => phase(c) === 'plan').sort((a, b) => terminKey(a) < terminKey(b) ? -1 : 1);
  const now = monday(today()), groups = new Map();
  plan.forEach(c => { const w = c.woche && c.woche < now ? now : c.woche; const k = !w ? 'Ohne Termin' : terminEnde(c) < today() ? 'Termin vorbei, noch nicht gestartet' : (w === now ? tr('Diese Woche · ') : w === addDays(now, 7) ? tr('Nächste Woche · ') : '') + kwLabel(w); groups.set(k, [...(groups.get(k) || []), c]); });
  return shell(L`<div class="row"><div class="grow"><h1>Übersicht</h1><div class="small muted">Heute ${fmtD(Date.now())} · ${kwName(now)}</div></div><button class="btn pri" data-act="newCase">+ Neuer Einsatz</button></div>
    ${CHECKLIST.demo ? L`<div class="lockinfo warnbox">${ICON.warn}<span>Es ist nur die <b>Demo-Checkliste</b> aktiv. Importiere deine Checklisten-Datei in den Einstellungen.</span></div>` : ''}
    ${demoHinweis()}${bkBanner()}${pruefBanner()}
    ${run.length || plan.length || old.length ? pg('home', (run.length ? secHead('In Bearbeitung') + run.map(caseCard).join('') : '')
      + [...groups].map(([k, l]) => secHead(esc(k), k.startsWith('Termin') ? 'late' : '') + l.map(caseCard).join('')).join('') + old.map(caseCard).join('') + (run.length || plan.length ? L`<div class="small muted tipp">Zum Löschen oder Zurücksetzen lange auf einen Einsatz drücken.</div>` : ''), 'cols')
    : leer('plan', 'Nichts geplant')}`);
};

const searchBox = ph => L`<div class="search">${ICON.search}<input placeholder="${ph}" data-bind="search" value="${esc(ui.search)}"></div>`;
const hit = (...txt) => txt.join(' ').toLowerCase().includes(ui.search.trim().toLowerCase());
// Erledigt und Archiv: gleiche Liste, archivierte Einsätze (c.archiv) stehen nur im Archiv
const fertigListe = (view, archiv) => {
  const all = cases.filter(c => c.v === 2 && phase(c) === 'done' && !!c.archiv === archiv).sort((a, b) => b.closed.at - a.closed.at);
  const list = all.filter(c => hit(c.kunde, c.parent, ortOf(c), ARTEN[c.art].name, ...c.devices.map(d => d.sn)));
  let y = 0;
  return shell(L`<div><h1>${archiv ? 'Archiv' : 'Erledigt'}</h1><div class="small muted">${nOf(all.length, archiv ? 'archivierter Einsatz' : 'abgeschlossener Einsatz', archiv ? 'archivierte Einsätze' : 'abgeschlossene Einsätze')}${all.length ? tr(' · Lange drücken zum ') + (archiv ? tr('Zurückholen oder Löschen') : tr('Archivieren oder Löschen')) : ''}</div></div>
    ${all.length ? searchBox('Kunde, Case oder Seriennummer') : ''}
    ${!all.length ? (archiv ? leer('box', 'Archiv leer') : leer('done', 'Noch nichts erledigt')) : pg(view, list.map(c => { const j = new Date(c.closed.at).getFullYear(); const h = j !== y ? secHead(j) : ''; y = j; return h + caseCard(c); }).join('') || L`<div class="card muted">Keine Treffer.</div>`, 'cols')}`);
};
V.erledigt = () => fertigListe('erledigt', false);
V.archiv = () => fertigListe('archiv', true);

/* Monatskalender: von wann bis wann jede Reise geht, auch geplante (keine Stunden, Wunsch von Sven). ui.zMonat = 'JJJJ-MM'.
   Geplant: Termin. Gestartet: Termin und gebuchte Tage zusammen. Erledigt: nur die gebuchten Tage (ohne Buchungen der Termin) */
function reiseSpanne(c) {
  const t = reiseTage(c), T = c.von || c.woche ? [c.von || c.woche, terminEnde(c)] : [], ph = phase(c), b = (x, art) => ({ c, art, von: x[0], bis: x.at(-1) });
  if (!t.length || !T.length) return t.length || T.length ? [b(t.length ? t : T, ph)] : [];
  if (ph === 'done') return [b(t, ph)];
  // Termin liegt weit weg von den gebuchten Tagen: zwei Balken, kein durchgehender über Wochen
  if (T[0] > addDays(t.at(-1), 4) || T[1] < addDays(t[0], -4)) return [b(t, ph), ...(T[0] > t.at(-1) ? [b(T, 'plan')] : [])];
  return [b([...t, ...T].sort(), ph)];
}
function zeitMonat() {
  const mon = ui.zMonat || today().slice(0, 7), eins = mon + '-01', ART = { plan: 'Geplant', run: 'In Arbeit', done: 'Erledigt' };
  const R = cases.filter(c => c.v === 2).flatMap(reiseSpanne).sort((a, b) => a.von < b.von ? -1 : a.von > b.von ? 1 : a.bis > b.bis ? -1 : 1);
  let wochen = '';
  for (let w = monday(eins); w.slice(0, 7) <= mon; w = addDays(w, 7)) {
    const so = addDays(w, 6), zeilen = [], tagNr = d => Math.round((dayOf(d) - dayOf(w)) / 864e5);
    const balken = R.filter(x => x.von <= so && x.bis >= w).map(x => {
      const a = Math.max(0, tagNr(x.von)), b = Math.min(6, tagNr(x.bis)); let z = zeilen.findIndex(e => e < a); if (z < 0) z = zeilen.length; zeilen[z] = b;
      return L`<button class="rb ${x.art} ${x.von < w ? 'vor' : ''} ${x.bis > so ? 'nach' : ''}" style="grid-column:${a + 2}/${b + 3};grid-row:${z + 2}" data-act="openZeiten" data-id="${x.c.id}"><b>${esc(x.c.kunde || x.c.parent || 'Einsatz')}</b><small>${x.von === x.bis ? dm(x.von) : `${dm(x.von)} – ${dm(x.bis)}`}</small></button>`;
    }).join('');
    const tage = Array.from({ length: 7 }, (_, i) => { const d = addDays(w, i); return L`<div class="mt ${d.startsWith(mon) ? '' : 'fremd'}" style="grid-column:${i + 2}"><span class="${d === today() ? 'heute' : ''}">${+d.slice(8)}</span></div>`; }).join('');
    wochen += L`<div class="mo" style="--z:${Math.max(1, zeilen.length)}"><b class="mw">KW ${kwOf(w).kw}</b>${tage}${balken}</div>`;
  }
  return L`<div class="card stack monat"><div class="row"><button class="btn sec" data-act="zMonat" data-n="-1" aria-label="Voriger Monat">‹</button><h2 class="grow mitte-t">${dayOf(eins).toLocaleDateString(LOC(), { month: 'long', year: 'numeric' })}</h2><button class="btn sec" data-act="zMonat" data-n="1" aria-label="Nächster Monat">›</button></div>
    <div class="zleg">${Object.entries(ART).map(([k, n]) => L`<span><i class="rb ${k}"></i>${n}</span>`).join('')}</div>
    <div class="mk">${['', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(t => L`<i>${t}</i>`).join('')}</div>${wochen}</div>`;
}
V.zeiten = () => {
  const rang = { run: 0, plan: 1, done: 2 };
  const list = cases.filter(c => c.v === 2 && (phase(c) !== 'done' || hasReise(c))).sort((a, b) => rang[phase(a)] - rang[phase(b)] || (phase(a) === 'plan' ? (terminKey(a) < terminKey(b) ? -1 : 1) : stand(b) - stand(a)));
  return shell(L`<div><h1>Zeiten</h1><div class="small muted">Nur für deinen Reisebericht. Steht nie im Kundenbericht.</div></div>
    ${list.length ? '<div class="zseite">' + zeitMonat() : ''}${pg('zeiten', list.map(c => { const t = reiseTage(c); return L`<div class="card case" data-act="openZeiten" data-id="${c.id}"><div class="main"><b>${esc(c.kunde || c.parent || 'Kunde noch offen')}</b><div class="small muted">${t.length ? `${dm(t[0])}${t.length > 1 ? '–' + dm(t[t.length - 1]) : ''} · ${nOf(t.length, 'Tag', 'Tage')}` : 'Noch keine Zeiten'} · ${esc(c.parent || 'ohne Parent-Case')}</div></div>${phase(c) === 'run' ? L`<span class="badge b-run">In Arbeit</span>` : phase(c) === 'plan' ? L`<span class="badge b-open">${c.woche ? kwName(c.woche) : 'Geplant'}</span>` : L`<span class="badge b-ok">Erledigt</span>`}</div>`; }).join('') || leer('clock', 'Keine Zeiten'), 'cols')}${list.length ? '</div>' : ''}`);
};
V.reise = () => {
  const c = cur(), heute = today(), tage = reiseTage(c), zeigen = [...new Set([heute, ...tage])].sort().reverse();
  const karte = d => {
    const r = tagCalc(c, d), next = evNext(c, d), ueber = c.reise?.tage?.[d]?.ueber, letzte = r.p[r.p.length - 1];
    const chip = (a, n, on) => L`<button class="chip ${on ? 'on' : ''}" data-act="evAdd" data-d="${d}" data-a="${a}">${n}</button>`;
    // Abgeschlossene frühere Tage brauchen keine Vorschläge mehr, nur noch die Möglichkeit zum Nachtragen
    const vorschlag = d === heute || r.offen || !r.p.length;
    return L`<div class="card stack" data-karte="${d}"><h2>${d === heute ? 'Heute · ' : ''}${wtag(d)} ${dm(d)}</h2>
      ${Object.keys(KAT).some(k => r.sum[k]) ? L`<div class="zsum">${Object.entries(KAT).filter(([k]) => r.sum[k]).map(([k, n]) => L`<span>${n} <b>${std(r.sum[k])}</b></span>`).join('')}${r.pause ? L`<span class="zpause">Pause abgezogen <b>${std(r.pause)}</b></span>` : ''}</div>` : ''}
      ${zuLang(d) ? L`<div class="zlang">Über 10 Stunden: ${std(aktiv(d))} aktive Arbeitszeit<small>Arbeitszeit extern und Fahrzeugführer</small></div>` : ''}${tagBalken(c, d)}
      ${r.fehlt.map(f => L`<div class="zfehlt"><span class="grow"><b>${f.n} fehlt</b><small>${f.v?.e ? L`zwischen ${f.v.t} ${esc(f.v.n)} und ${f.x.t} ${esc(f.x.n)}` : L`vor ${f.x.t} ${esc(f.x.n)}`}${f.v?.unklar ? L`. ${std(f.v.min)} Std. zählen noch nicht.` : ''}</small></span><button class="btn sec kl" data-act="evPasst" data-d="${d}" data-id="${esc(f.x.e.id)}">Passt so</button><button class="btn pri" data-act="evAdd" data-nach="1" data-d="${d}" data-a="${f.a}">Nachtragen</button></div>`).join('')}
      ${r.p.length ? L`<div class="zt">${r.p.map(x => { const dauer = x.bis ? L`<span class="zt-s ${x.unklar ? 'unklar' : x.kat || 'null'}">${x.unklar ? L`${x.unklar} fehlt` : x.kat ? L`${KAT[x.kat]} <b>${std(x.min)}</b>` : 'zählt nicht'}</span>` : '';
        return x.e ? L`<button class="zt-e" data-act="evEdit" data-d="${d}" data-id="${esc(x.e.id)}"><b>${x.t}</b><span class="grow">${esc(x.n)}${MIT[x.e.mit] ? ` · ${MIT[x.e.mit][0]}` : ''}</span>${dauer}<span class="pfeil">›</span></button>` : L`<div class="zt-e"><b>${x.t}</b><span class="grow">Weiter vom Vortag</span>${dauer}</div>`; }).join('')}${ueber && letzte.kat ? L`<div class="zt-e"><b>24:00</b><span class="grow">Geht am nächsten Tag weiter</span><button class="btn sec kl" data-act="ueber" data-d="${d}">Aufheben</button></div>` : ''}</div>` : ''}
      ${r.offen && d !== heute ? L`<div class="lockinfo warnbox">${ICON.warn}<span class="grow">Der Tag hat noch kein Ende. Die Zeit nach ${letzte.t} zählt noch nicht.</span></div>` : ''}
      ${ueber ? '' : !vorschlag && ui.zAuf !== d ? L`<div class="chips"><button class="chip" data-act="zAuf" data-d="${d}">+ Eintrag nachtragen</button></div>` : L`<div class="field">${!vorschlag ? 'Eintrag nachtragen' : r.p.length ? 'Als Nächstes' : 'Womit geht der Tag los?'}<div class="chips voll-chips">${FELD_REIHEN.flat().map(id => chip(id, esc(EV[id][0]), vorschlag && next[0]?.id === id)).join('')}${chip('', 'Anderes …')}${r.offen ? L`<button class="chip" data-act="ueber" data-d="${d}">Über Mitternacht</button>` : ''}</div></div>`}</div>`;
  };
  const imEinsatz = ui.tab !== 'zeiten';
  return topbar(imEinsatz ? c.kunde || c.parent || 'Einsatz' : tr('Zeiten · ') + (c.kunde || c.parent || tr('Einsatz')), 'home') + L`<main class="wrap">
    ${imEinsatz ? caseTabs(c, 'reise') : ''}
    <div class="row"><div class="small muted grow">Nur für deinen Reisebericht, nie im Kundenbericht. Auch nach dem Abschluss änderbar.</div><button class="btn sec" data-act="tagAdd">+ Anderer Tag</button></div>
    ${pg('reise', zeitUeberblick(c) + karte(heute) + zeigen.filter(d => d !== heute).map(karte).join(''), 'cols oben')}</main>${imEinsatz ? caseBar(c) : ''}`;
};

// Kunden ergeben sich aus den Einsätzen. Der neueste Einsatz mit Angaben zählt.
// Dazu kommen Kunden, die Sven ohne Einsatz angelegt oder bearbeitet hat (localStorage, stecken mit in der Sicherung)
let eigene = (() => { try { const l = JSON.parse(SP.getItem('sn-kunden') || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } })();
const saveEigene = () => { SP.setItem('sn-kunden', JSON.stringify(eigene)); markDirty(); };
const ortLand = k => [k.adr?.ort, k.land].filter(Boolean).join(', ');
function kundenListe() {
  // Gleicher Name, anderer Ort oder anderes Land = eigener Kunde. Fehlt eine Angabe, gehört der Einsatz nur dazu, wenn es genau einen passenden Kunden gibt
  const n = s => (s || '').trim().toLowerCase(), g = [], passt = (a, b) => !a || !b || a === b;
  const alle = [...cases.filter(c => c.v === 2 && c.kunde), ...eigene].map(c => ({ c, name: n(c.kunde), ort: n(c.adr?.ort), land: n(c.land) }));
  alle.sort((a, b) => (!!b.ort + !!b.land) - (!!a.ort + !!a.land) || b.c.createdAt - a.c.createdAt).forEach(x => {
    const t = g.filter(y => y.name === x.name && passt(y.ort, x.ort) && passt(y.land, x.land)), y = t.length === 1 ? t[0] : t.find(y => y.ort === x.ort && y.land === x.land);
    if (y) { y.list.push(x.c); y.ort ||= x.ort; y.land ||= x.land; } else g.push({ ...x, list: [x.c] });
  });
  return g.map(({ list: alles, name, ort, land }) => {
    alles.sort((a, b) => b.createdAt - a.createdAt);
    const list = alles.filter(c => !c.eigen), eig = alles.filter(c => c.eigen);
    const first = f => alles.find(f), a = first(c => addrLines(c).length), o = { list, eig, key: [name, ort, land].join('|'), kunde: alles[0].kunde, land: first(c => c.land)?.land || '' };
    if (a) o.adr = a.adr || { str: a.adresse, plz: '', ort: '' };
    KONTAKTE.forEach(([k]) => { const c = first(c => c.eigen || hatKontakt(kontaktOf(c, k))); if (c) o[k] = kontaktOf(c, k); });
    return o;
  }).sort((a, b) => a.kunde.localeCompare(b.kunde, 'de') || ortLand(a).localeCompare(ortLand(b), 'de'));
}
// Vor dem Löschen des letzten Einsatzes: Der Kunde bleibt mit Adresse und Ansprechpartnern stehen, bis er selbst gelöscht wird
function kundeBehalten(c) {
  const k = kundenListe().find(k => k.list.includes(c)); if (!k || k.list.length > 1) return;
  eigene = [...eigene.filter(e => !k.eig.includes(e)), structuredClone({ id: k.eig[0]?.id || uid(), eigen: true, createdAt: Date.now(), kunde: k.kunde, adr: k.adr || { str: '', plz: '', ort: '' }, land: k.land, ...Object.fromEntries(KONTAKTE.map(([n]) => [n, k[n] || { name: '', tel: '' }])) })];
  saveEigene();
}
function kundeFelder(k) {
  const a = k.adr || {}, f = (id, label, v, attr = '') => L`<label class="field">${label}<input class="inp" name="${id}" value="${esc(v || '')}" autocomplete="off" ${attr}></label>`;
  return L`<div class="grid2 kf">${f('kunde', 'Firma', k.kunde)}${f('str', 'Straße und Hausnummer', a.str)}</div><div class="grid-ort">${f('plz', 'Postleitzahl', a.plz, 'inputmode="numeric"')}${f('ort', 'Stadt', a.ort)}${f('land', 'Land', k.land)}</div>
    ${KONTAKTE.map(([n, l]) => L`<div class="lbl">${l}</div>${kontaktFelder(n, k[n])}`).join('')}`;
}
const kundeAus = r => { const t = x => (r[x] || '').trim(); return { id: uid(), eigen: true, createdAt: Date.now(), kunde: t('kunde'), adr: { str: t('str'), plz: t('plz'), ort: t('ort') }, land: t('land'), ...Object.fromEntries(KONTAKTE.map(([n]) => [n, { name: t(n + '_name'), tel: t(n + '_tel'), mail: t(n + '_mail'), mehr: Object.keys(r).filter(x => x.startsWith(n + '_mehr')).map(t).filter(Boolean) }])) }; };
V.kunden = () => {
  const all = kundenListe(), list = all.filter(k => hit(k.kunde, ...addrLines(k), k.land, k.kontakt?.name, k.resp?.name));
  return shell(L`<div class="row"><div class="grow"><h1>Kunden</h1><div class="small muted">Kunden aus Einsätzen stehen automatisch hier.</div></div><button class="btn pri" data-act="neuKunde">+ Kunde</button></div>
    ${all.length ? searchBox('Kunde, Ort oder Ansprechpartner') : ''}
    ${pg('kunden', list.map(k => L`<div class="card case" data-act="openKunde" data-k="${esc(k.key)}"><div class="main"><b>${esc(k.kunde)}</b><div class="small muted">${[...addrLines(k), k.land].filter(Boolean).map(esc).join(', ') || 'Noch keine Adresse'}</div><div class="small muted">${k.list.length ? nOf(k.list.length, 'Einsatz', 'Einsätze') : 'Noch kein Einsatz'}</div></div><span class="pfeil">›</span></div>`).join('') || (all.length ? L`<div class="card muted">Keine Treffer.</div>` : leer('people', 'Noch keine Kunden')), 'cols')}`);
};
const curKunde = () => kundenListe().find(k => k.key === ui.kunde);
V.kunde = () => {
  const k = curKunde(), dueKey = s => s.slice(3) + s.slice(0, 2);
  const l = k.list.find(c => c.closed?.at && c.devices.length && c.art !== 'pmi'), due = l && l.devices.filter(d => devStatus(l, d) !== 'fail').map(d => nextDue(l, d)).sort((a, b) => dueKey(a) < dueKey(b) ? -1 : 1)[0];
  return topbar(k.kunde, 'kunden') + L`<main class="wrap">
    <div class="card stack"><div class="row"><div class="grow"><h2>${esc(k.kunde)}</h2><div class="small muted">${[...addrLines(k), k.land].filter(Boolean).map(esc).join(', ') || 'Noch keine Adresse'}</div></div>${due ? L`<span class="badge b-open">${ARTEN[l.art].next.split(' ')[1]} ${due}</span>` : ''}<button class="btn sec small" data-act="editKunde">Bearbeiten</button></div>${kontaktHtml(k)}</div>
    ${pg('kunde', k.list.map(c => L`<div class="card case" data-act="open" data-hold="caseMenu" data-id="${c.id}"><div class="main"><b>${esc(ARTEN[c.art].name)}</b><div class="small muted">${{ done: tr('erledigt ') + fmtD(c.closed?.at || 0), run: 'in Arbeit', plan: terminTxt(c) || 'geplant' }[phase(c)]} · ${esc(c.parent || 'ohne Parent-Case')}</div></div><span class="pfeil">›</span></div>`).join('') || leer('plan', 'Noch kein Einsatz'), 'cols')}</main>
    <div class="bar"><span class="hint">${k.list.length ? nOf(k.list.length, 'Einsatz', 'Einsätze') : ''}</span><button class="btn pri" data-act="newCase" data-k="${esc(k.key)}">Neuer Einsatz bei diesem Kunden</button></div>`;
};

V.settings = () => { const cl = CHECKLIST; return shell(L`<h1>Einstellungen</h1>
    <div class="two einst"><div class="spalte">${bkCard()}
    <div class="card stack zuletzt"><div class="lbl">App</div>
      <div class="small"><b>Version ${APP_VERSION}</b> · Alles bleibt auf diesem Gerät.</div>
      <div class="yn">${Object.entries(SPRACHEN).map(([k, n]) => `<button class="btn ${k === LANG ? 'ok' : 'sec'}" data-act="sprache" data-k="${k}" aria-pressed="${k === LANG}">${n}</button>`).join('')}</div>
      <button class="btn sec" data-act="updateSuchen">Nach Update suchen</button>
    </div></div><div class="spalte">
    <div class="card stack"><div class="lbl">Checklisten</div>
      <div class="small"><b>${esc(cl.name)}</b>${cl.demo ? '' : L` · Stand ${esc(cl.version)} · ${(cl.families || []).length} Gerätefamilien`}</div>
      ${cl.importedAt ? L`<div class="small muted">Importiert am ${fmtDT(cl.importedAt)}. Liegt nur auf diesem Gerät.</div>` : ''}
      <label class="btn sec">Checklisten-Datei importieren (.json)<input type="file" accept=".json,application/json" data-checklist hidden></label>
    </div>
    <div class="card stack"><div class="lbl">Bericht</div>
      <label class="field">Dein Name (steht im Bericht)<input class="inp" data-bind="set.name" value="${esc(settings.name)}" placeholder="Vorname Nachname"></label>
      <label class="field">Firma<input class="inp" data-bind="set.firma" value="${esc(settings.firma)}" placeholder="Firmenname"></label>
    </div></div></div>`);
};

const terminFeld = c => L`<span class="grow">${esc(terminTxt(c)) || 'Noch kein Termin'}</span>${ICON.plan}`;
// Ein Formular für Anlegen und Bearbeiten
function caseForm(c) {
  const t = (id, label, val, ph = '', attr = '') => L`<label class="field">${label}<input class="inp" id="nc-${id}" value="${esc(val)}" placeholder="${ph}" autocomplete="off" ${attr}></label>`;
  const adr = c.adr || { str: c.adresse, plz: '', ort: '' };
  return L`<div class="form"><div class="card stack">
    <div class="grid2">${t('parent', 'Parent-Case-Nr. (Pflicht)', c.parent || CAS, '', CASFELD)}
      <div class="field">Geplant für<button class="inp pick" id="nc-termin" data-act="pickTermin" data-von="${esc(c.von)}" data-bis="${esc(c.bis)}" data-woche="${esc(c.woche)}">${terminFeld(c)}</button></div></div>
    <div class="field">Einsatzart<div class="chips" id="nc-art">${Object.entries(ARTEN).filter(([k]) => artWaehlbar(k, c)).map(([k, a]) => L`<button class="chip ${k === (c.art || 'wk') ? 'on' : ''}" data-act="pickArt" data-k="${k}">${a.name}</button>`).join('')}</div></div></div>
  <div class="card stack"><div class="lbl">Kunde</div>
    <div class="kwahl">${t('kunde', 'Firma', c.kunde, '', 'data-kunde')}<div class="kliste" hidden></div></div>
    ${t('str', 'Straße und Hausnummer', adr.str)}
    <div class="grid-ort">${t('plz', 'Postleitzahl', adr.plz, '', 'inputmode="numeric"')}${t('ort', 'Stadt', adr.ort)}${t('land', 'Land', c.land)}</div></div>
  ${KONTAKTE.map(([k, l]) => L`<div class="card stack"><div class="lbl">${l}</div>${kontaktFelder(k, kontaktOf(c, k))}</div>`).join('')}</div>`;
}
// Kundenauswahl unter dem Feld „Firma“: öffnet beim Antippen, Tippen grenzt ein. Liegt über oder unter dem Feld, je nachdem, wo neben der Tastatur Platz ist
function kundenWahl() {
  const i = $('#nc-kunde'), l = $('.kliste'); if (!i || !l) return;
  const q = i.value.trim().toLowerCase(), alle = kundenListe().filter(k => [k.kunde, k.adr?.ort, k.land].join(' ').toLowerCase().includes(q));
  l.innerHTML = alle.map(k => L`<button class="kopt" data-act="pickKunde" data-k="${esc(k.key)}"><b>${esc(k.kunde)}</b><span>${esc(ortLand(k)) || 'Ohne Ort'}</span></button>`).join('');
  l.hidden = !alle.length; if (l.hidden) return;
  const v = window.visualViewport, o = v ? v.offsetTop : 0, r = i.getBoundingClientRect(), unten = o + (v ? v.height : innerHeight) - r.bottom - 12, oben = r.top - Math.max(o, $('.wrap').getBoundingClientRect().top) - 12;
  const hoch = unten < 170 && oben > unten; l.classList.toggle('hoch', hoch); l.style.maxHeight = Math.max(57, Math.min(336, hoch ? oben : unten)) + 'px';
}
// Gerätetyp beim Anlegen von Hand: Vorschläge aus der Checklisten-Datei (`typen`) und allen Einsätzen. Leerzeichen und Striche sind beim Suchen egal
const typKurz = s => String(s || '').toUpperCase().replace(/[\s-]+/g, '');
// Schreibweise wie in der Checklisten-Datei (z. B. mit kleinem e am Ende), alles andere groß
// Schreibweisen berichtigen, z. B. aus CE: `namen` in der Checklisten-Datei = [Gerätename enthält, suchen, ersetzen]
const typName = s => (Array.isArray(CHECKLIST.namen) ? CHECKLIST.namen : []).reduce((t, [art, von, zu]) => t.toUpperCase().includes(art) ? t.replace(von, zu).replace(/\s+/g, ' ').trim() : t, String(s || ''));
const typText = s => { s = typName(s); const k = typKurz(s); return (k && (Array.isArray(CHECKLIST.typen) ? CHECKLIST.typen : []).find(t => typKurz(t) === k)) || gross(s); };
// Das Feld zeigt Großbuchstaben, außer der Typ steht schon genau so in der Datei
const typFeld = i => { i.style.textTransform = i.value && typText(i.value) === i.value ? 'none' : ''; };
function typListe() {
  const m = new Map(), dazu = t => { t = typText(String(t || '').replace(/^\s*MESSKOPF\s+/i, '')); if (t && !m.has(typKurz(t))) m.set(typKurz(t), t); };
  (Array.isArray(CHECKLIST.typen) ? CHECKLIST.typen : []).forEach(dazu); cases.forEach(c => c.devices.forEach(d => dazu(d.typ)));
  // Solange es keine Typen gibt, wenigstens die Gerätearten
  if (!m.size) (CHECKLIST.families || []).forEach(f => dazu(f.match?.[0]));
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
}
// Liegt über dem Dialog (nicht darin), sonst schneidet der scrollende Dialog sie ab
function typWahl() {
  const i = $('#nd-typ'), l = $('#nd-typen'); if (!i || !l) return;
  const w = i.value.toUpperCase().split(/\s+/).map(typKurz).filter(Boolean), alle = typListe().filter(t => w.every(x => typKurz(t).includes(x)));
  l.innerHTML = alle.map(t => L`<button class="kopt" type="button" data-act="pickTyp" data-k="${esc(t)}"><b>${esc(t)}</b></button>`).join('');
  l.hidden = !alle.length || (alle.length === 1 && typKurz(alle[0]) === typKurz(i.value)); if (l.hidden) return;
  l.scrollTop = 0;
  const v = window.visualViewport, o = v ? v.offsetTop : 0, r = i.getBoundingClientRect(), unten = o + (v ? v.height : innerHeight) - r.bottom - 12, oben = r.top - o - 12, hoch = unten < 120 && oben > unten;
  const m = $('#modal').getBoundingClientRect();
  l.style.cssText = `left:${r.left - m.left}px;width:${r.width}px;max-height:${Math.max(57, Math.min(392, hoch ? oben : unten))}px;` + (hoch ? `bottom:${m.bottom - r.top + 6}px;top:auto` : `top:${r.bottom - m.top + 6}px`);
}
const kundenZu = () => document.querySelectorAll('.kliste').forEach(l => { l.hidden = true; });
document.addEventListener('focusin', e => { if (e.target.id === 'nd-typ') { typWahl(); return; } if (e.target.id === 'nc-kunde') { kundenWahl(); return; } if (!e.target.closest?.('.kwahl,.kliste')) kundenZu(); });
document.addEventListener('click', e => { const i = e.target; if (i.dataset?.cas !== undefined && i.value === CAS) i.setSelectionRange(3, 3); });   // Cursor hinter „CAS“
document.addEventListener('pointerdown', e => { if (!e.target.closest('.kwahl,.kliste')) kundenZu(); });
document.addEventListener('input', e => { if (e.target.id === 'nc-kunde') kundenWahl(); if (e.target.id === 'nd-typ') { typFeld(e.target); typWahl(); } });
document.addEventListener('focusout', e => { const i = e.target; if (i.id === 'nd-typ' && typText(i.value) !== gross(i.value)) { i.value = typText(i.value); typFeld(i); } });
window.visualViewport?.addEventListener('resize', () => { if ($('.kliste')?.hidden === false) { kundenWahl(); typWahl(); } });
document.addEventListener('scroll', e => { if (e.target.classList?.contains('sheet')) kundenZu(); }, true);
function readForm() {
  const v = id => $('#nc-' + id).value.trim(), t = $('#nc-termin').dataset;
  return { art: document.querySelector('#nc-art .chip.on').dataset.k, von: t.von, bis: t.bis, woche: t.woche, parent: casNr(v('parent')), kunde: v('kunde'), land: v('land'),
    adr: { str: v('str'), plz: v('plz'), ort: v('ort') }, ...Object.fromEntries(KONTAKTE.map(([k]) => [k, { name: v(k + '-name'), tel: v(k + '-tel'), mail: v(k + '-mail'), mehr: [...document.querySelectorAll(`[data-kt=${k}] [data-mehr]`)].map(i => i.value.trim()).filter(Boolean) }])) };
}
// Ohne Parent-Case kein Einsatz. Ältere Einsätze ohne Nummer bleiben bearbeitbar.
function parentFehlt(f) {
  if (f.parent) return false;
  const i = $('#nc-parent'); i.classList.add('fehlt'); i.focus(); i.scrollIntoView({ block: 'center' }); i.addEventListener('input', () => i.classList.remove('fehlt'), { once: true });
  toast('Bitte zuerst die Parent-Case-Nummer eintragen'); return true;
}
V.newcase = () => topbar('Neuer Einsatz', 'home') + L`<main class="wrap">${caseForm(ui.prefill || {})}</main>
  <div class="bar"><span class="hint muted">Danach lädst du die Geräteliste. Alles lässt sich später ändern.</span><button class="btn pri" data-act="createCase">Einsatz anlegen</button></div>`;
V.edit = () => topbar('Einsatz bearbeiten', 'case') + L`<main class="wrap">${caseForm(cur())}</main>
  <div class="bar"><span class="grow"></span><button class="btn pri" data-act="saveCase">Änderungen speichern</button></div>`;

function zustandCard(c, which, key) {
  const z = c.zustand[which]; const ok = zustandOk(z); const locked = !!c.closed?.at, ohne = !!z.noPhoto?.on, pflicht = which === 'nachher' && nachherPflicht(c);
  const title = which === 'vorher' ? 'Kundenzustand vorher' : 'Kundenzustand nachher';
  const sub = which === 'vorher' ? 'Verkabelung, Einstellungen, Produkt – so wie du es vorgefunden hast. Praktisch als Überblick, zum Beispiel ein Foto pro Linie.' : 'Derselbe Blick: alles wieder so wie vorgefunden.';
  return L`<div class="card stack ${ok || !pflicht ? '' : 'need'}"><div class="row"><h2 class="grow">${title}</h2>${ok ? L`<span class="badge b-ok">✓ erledigt</span>` : pflicht ? L`<span class="badge b-def">Pflicht</span>` : L`<span class="badge b-open">Freiwillig</span>`}</div>
    <div class="small muted">${sub}</div>${ohne && !(z.photos || []).length ? '' : photoGrid(z.photos, ohne || !pflicht ? 0 : 1, which, locked, key)}${!locked && (pflicht || ohne) && (!(z.photos || []).length || ohne) ? noPhotoBox(z.noPhoto, which) : ''}</div>`;
}

const alleFertig = c => c.devices.length > 0 && c.devices.every(d => devDone(c, d));
const caseTabs = (c, on) => L`<nav class="tabs">${[['dev', L`Geräte ${c.devices.filter(d => devDone(c, d)).length}/${c.devices.length}`], ['reise', 'Zeiten'], ['fotos', 'Fotos'], ['info', 'Infos']]
  .map(([k, n]) => L`<button class="${k === on ? 'on' : ''}" ${k === 'reise' ? 'data-act="go" data-view="reise"' : `data-act="ctab" data-k="${k}"`}>${n}</button>`).join('')}</nav>`;
const CT = {};
// Rechts in der Gerätezeile: offen = drei Knöpfe (Haken breit, weil am häufigsten), danach das Ergebnis als Text
const PILLE = { ok: ['ok', 'check', 'Bestanden'], note: ['hin', 'hin', 'Mit Hinweis'], fail: ['nok', 'x', 'Nicht bestanden'] };
function ergebnis(c, d, locked) {
  const p = (cls, html, act = 'openDev') => L`<button class="gr ${cls}" data-act="${act}" data-id="${d.id}">${html}</button>`;
  if (devDone(c, d)) { const st = devStatus(c, d), [cls, ic, n] = PILLE[st]; return p(cls, `${ICON[ic]}${tr(c.art === 'rep' ? stName(c, st) : n)}`, d.direkt?.st === 'ok' && !eigene_(c, d) && !locked ? 'direktWeg' : 'openDev'); }
  if (d.direkt && !eigene_(c, d)) return p(PILLE[d.direkt.st][0], L`${ICON[PILLE[d.direkt.st][1]]}Angaben fehlen`);
  if (devStarted(c, d)) return p('', 'In Arbeit ›');
  if (!direktArt(c, d) || locked) return p('', locked ? 'Offen' : eigene_(c, d) ? `${ARTEN[c.art].name} ›` : 'Checkliste ›');
  return L`<div class="q">${[['ok', 'Bestanden'], ['note', 'Bestanden mit Hinweis'], ['fail', 'Nicht bestanden']].map(([st, n]) => L`<button class="qb ${PILLE[st][0]}" data-act="direkt" data-id="${d.id}" data-st="${st}" aria-label="${n}">${ICON[PILLE[st][1]]}</button>`).join('')}</div>`;
}
// Geräte, die Suche und Filter gerade zeigen
function sichtbar(c) {
  const q = ui.search.trim(), qd = digits(q);
  let devs = c.devices.filter(d => !q || (qd && digits(d.sn).includes(qd)) || d.sn.toLowerCase().includes(q.toLowerCase()) || (d.typ || '').toLowerCase().includes(q.toLowerCase()));
  if (ui.filter === 'offen') devs = devs.filter(d => !devDone(c, d));
  if (ui.filter === 'erledigt') devs = devs.filter(d => devDone(c, d));
  if (ui.filter === 'probleme') devs = devs.filter(d => devDone(c, d) && devStatus(c, d) !== 'ok');
  return devs;
}
/* „Alle“ beim Auswählen: zuerst die offenen; sind die alle erledigt (oder weggefiltert), die mit schnellem Ergebnis zum Zurücknehmen */
const schnellOffen = (c, d) => direktArt(c, d) && !devStarted(c, d);
function alleWahl(c) {
  const l = sichtbar(c), offen = l.filter(d => !devStarted(c, d)), fertig = l.filter(d => d.direkt);
  return l.some(d => schnellOffen(c, d)) ? offen : fertig.length ? fertig : l;
}
CT.dev = c => {
  const locked = !!c.closed?.at, n = c.devices.length, bySn = ui.group === 'sn';
  let devs = sichtbar(c);
  if (bySn) devs = [...devs].sort((a, b) => a.sn.localeCompare(b.sn, 'de', { numeric: true }));
  const groups = {};
  const keyOf = d => !bySn && mitFam(c) ? d.fam : 'alle';
  devs.forEach(d => { const k = keyOf(d); (groups[k] = groups[k] || []).push(d); });
  const famOrder = [...(c.checklist.families || []).map(f => f.id), c.checklist.fallback?.id, 'alle'];
  const sortKeys = (a, b) => famOrder.indexOf(a) - famOrder.indexOf(b);
  const rows = Object.keys(groups).sort(sortKeys).map(k => {
    const all = c.devices.filter(d => keyOf(d) === k);
    const name = bySn ? 'Alle Geräte' : (famObj(c, k)?.name || k);
    const head = (bySn || mitFam(c)) ? L`<div class="lbl sechead">${esc(name)} · ${all.filter(d => devDone(c, d)).length} / ${all.length} erledigt</div>` : '';
    return head + groups[k].map(d => {
      const sel = ui.selected.has(d.id);
      return L`<div class="dev">${ui.selecting ? L`<button class="cb ${sel ? 'on' : ''}" data-act="sel" data-id="${d.id}" aria-label="auswählen">${sel ? ICON.check : ''}</button>` : ''}
        <div class="main" data-act="openDev" data-id="${d.id}"><div class="sn">${esc(d.sn)}</div><div class="meta">${[d.typ || 'ohne Typ', d.linie].filter(Boolean).map(esc).join(' · ')}</div></div>${ui.selecting ? badge(devStatus(c, d), c) : ergebnis(c, d, locked)}</div>`;
    }).join('');
  }).join('');
  // Was gerade dran ist, steht vor (hochkant) bzw. neben (quer) der Geräteliste
  const jetzt = !locked && alleFertig(c) && !nachherOk(c) ? zustandCard(c, 'nachher') : '';
  return L`<div class="${jetzt ? 'neben' : 'voll'}">${jetzt}<div class="card stack ${n ? 'fill' : ''}">${n === 0 ? L`<h2>Noch keine Geräte</h2><div class="muted small">${mitFam(c) ? 'Lade die Geräteliste aus CE (Excel, unbearbeitet) oder füg Geräte einzeln hinzu.' : 'Füg das Gerät mit „+ Gerät“ hinzu.'}</div>
      ${locked ? '' : L`<div class="grid2"><button class="btn sec" data-act="addDev">+ Gerät</button><label class="btn pri">CE-Liste laden (Excel)<input type="file" accept=".xlsx,.csv,text/csv" data-import hidden></label></div>`}` : L`
      <div class="filter"><div class="row"><div class="search grow">${ICON.search}<input inputmode="numeric" placeholder="Seriennummer" data-bind="search" value="${esc(ui.search)}"></div>${locked ? '' : L`${mitFam(c) ? L`<label class="btn sec">Excel laden<input type="file" accept=".xlsx,.csv,text/csv" data-import hidden></label>` : ''}<button class="btn sec" data-act="addDev">+ Gerät</button>`}</div>
      <div class="row wrap-r sort"><nav class="tabs mini">${[['typ', 'Gerätetyp'], ['sn', 'Seriennummer']].map(([g, l]) => L`<button class="${ui.group === g ? 'on' : ''}" data-act="group" data-g="${g}">${l}</button>`).join('')}</nav>
        ${['alle', 'offen', 'erledigt', 'probleme'].map(f => L`<button class="chip ${ui.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}<span class="grow"></span>${locked || ui.selecting ? '' : L`<button class="btn sec kl" data-act="selMode">Auswählen</button>`}</div></div>
      ${pg('dev', rows || L`<div class="muted small">Keine Treffer.</div>`, 'devs')}`}</div></div>`;
};
CT.fotos = c => L`<div class="haelften">${zustandCard(c, 'vorher', 'ph-vorher')}${alleFertig(c) || zustandOk(c.zustand.nachher) ? zustandCard(c, 'nachher', 'ph-nachher') : L`<div class="card stack"><h2>Kundenzustand nachher</h2><div class="lockinfo">${ICON.lock}<span>Kommt, sobald alle Geräte erledigt sind.</span></div></div>`}</div>`;
CT.info = c => L`<div class="two"><div class="spalte"><div class="card stack"><div class="row"><h2 class="grow">${esc(c.kunde || c.parent || 'Kunde noch offen')}</h2>${c.closed?.at ? '' : L`<button class="btn sec" data-act="go" data-view="edit">Bearbeiten</button>`}</div>
    <dl class="daten">${[['Adresse', [...addrLines(c), c.land].filter(Boolean).join(', ')], ['Einsatzart', ARTEN[c.art].name], ['Parent-Case', c.parent], ['Geplant für', terminTxt(c)]].map(([l, v]) => L`<div><dt>${l}</dt><dd>${esc(v || '–')}</dd></div>`).join('')}</dl></div>${packKarte(c)}</div>
  <div class="card stack"><h2>Ansprechpartner</h2>${kontaktHtml(c) || L`<div class="small muted">Noch niemand eingetragen.</div>`}</div></div>`;

const caseBar = c => {
  const sg = stage(c), n = c.devices.length, done = c.devices.filter(d => devDone(c, d)).length, sel = ui.selected.size;
  const hint = !n ? 'Noch keine Geräte' : done < n ? L`Noch ${nOf(n - done, 'Gerät', 'Geräte')} offen` : 'Noch: Kundenzustand nachher';
  const bar = ui.selecting && ui.ctab === 'dev' && ui.view === 'case' ? L`<b class="hint nowrap">${sel} ausgewählt</b><button class="btn sec" data-act="selAll">${(l => l.length && l.every(d => ui.selected.has(d.id)))(alleWahl(c)) ? 'Keine' : 'Alle'}</button><button class="btn sec" data-act="bulkLinie" ${sel ? '' : 'disabled'}>Linie</button>${(l => l.some(d => d.direkt) && !l.some(d => schnellOffen(c, d)))(c.devices.filter(d => ui.selected.has(d.id))) ? L`<button class="btn pri" data-act="bulkWeg">Zurücknehmen</button>` : L`<button class="btn ok" data-act="bulk" ${sel ? '' : 'disabled'}>Bestanden</button>`}<button class="btn sec bad-l" data-act="delDevs" ${sel ? '' : 'disabled'}>Löschen</button><button class="btn sec" data-act="selMode">Fertig</button>`
    : c.closed?.at ? L`<span class="hint ok">${ICON.check} Abgeschlossen am ${fmtD(c.closed.at)}</span><button class="btn sec" data-act="reopen">Wieder öffnen</button><button class="btn pri" data-act="go" data-view="done">${ARTEN[c.art].flow ? 'Bericht &amp; CE-Übertragung' : 'Bericht'}</button>`
    : sg === 1 ? L`<span class="hint bad">${ICON.warn} ${hint}</span><button class="btn" disabled>${ICON.lock} Zum Abschluss</button>`
    : L`<span class="hint ok">${ICON.check} Alle Geräte erledigt</span><button class="btn pri" data-act="goSign">Zum Abschluss</button>`;
  return L`<div class="bar">${bar}</div>`;
};
V.case = () => { const c = cur(); return topbar(c.kunde || c.parent || 'Einsatz', 'home') + L`<main class="wrap">${bkBanner()}${caseTabs(c, ui.ctab)}${CT[ui.ctab](c)}</main>${caseBar(c)}`; };

function chipsField(label, list, field, val, ctxAct) {
  return L`<div class="field">${label}<div class="chips">${list.map(r => L`<button class="chip ${val === r ? 'on' : ''}" data-act="${ctxAct}" data-f="${field}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>`;
}
function partsBody(step, a) {
  const list = a.parts || [];
  return L`${lernListe('part', 'Welche Teile?', curDev(), false)}
    ${list.length ? L`<div class="stack eng">${list.map((p, i) => L`<div class="row part">${teilName(p)}
      <button class="btn sec eck" data-act="partQty" data-i="${i}" data-d="-1" aria-label="Weniger">−</button><b class="anz">${p.qty}</b><button class="btn sec eck" data-act="partQty" data-i="${i}" data-d="1" aria-label="Mehr">+</button>
      <button class="btn sec eck" data-act="partDel" data-i="${i}" aria-label="Entfernen">✕</button></div>`).join('')}</div>` : ''}
    <div class="yn"><button class="btn ${a.st === 'ok' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="ok">Teile verbaut</button><button class="btn ${a.st === 'none' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="none">Keine Teile</button></div>`;
}
function stepBody(c, d, step, idx, a) {
  const isCheck = step.type === 'check', nok = a.st === 'nok';
  const head = L`<div class="row"><span class="dot now">${idx + 1}</span><h2 class="grow">${esc(step.q)}</h2>${step.critical ? L`<span class="badge b-run">entscheidet Bestanden</span>` : ''}</div>
    ${step.hint ? L`<div class="small muted hintbox"><b>Hinweis (intern, nicht im Bericht):</b> ${esc(step.hint)}</div>` : ''}`;
  if (step.type === 'parts') return head + partsBody(step, a);
  const ohne = !!a.noPhoto?.on, fotos = (need, label) => L`<div class="field">${label}${ohne && !(a.photos || []).length ? '' : photoGrid(a.photos, ohne ? 0 : need, 'ans', false)}</div>${(a.photos || []).length < need || ohne ? noPhotoBox(a.noPhoto, 'ans') : ''}`;
  const links = (step.photo ? fotos(step.photo, 'Pflichtfoto') : '') + L`<div class="yn"><button class="btn ${a.st === 'ok' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="ok">${isCheck ? 'Ja, erledigt' : 'OK'}</button><button class="btn ${nok ? 'bad' : 'sec'}" data-act="ans" data-f="st" data-v="nok">${isCheck ? 'Nein' : 'Nicht OK'}</button></div>`
    + (nok && !isCheck && !step.photo ? fotos(0, 'Foto vom Befund (optional)') : '');
  const rechts = nok ? L`<div class="followup"><div class="h">${kritisch(step, a) && (a.reason || !step.nurHinweis) ? 'Dieser Punkt entscheidet: Gerät gilt als nicht bestanden' : 'Auffälligkeit notieren'}</div>
      ${step.reasons ? chipsField('Was ist los?', step.reasons, 'reason', a.reason, 'ans') : ''}
      <label class="field">Notiz${step.reasons ? ' (optional, bei „Sonstiges“ Pflicht)' : ' (Pflicht)'}<input class="inp" data-bind="ans.note" value="${esc(a.note)}" placeholder="kurz und knapp"></label></div>` : '';
  return L`${head}<div class="sb ${nok ? 'nok' : ''}"><div class="stack">${links}</div>${rechts}</div>`;
}
const missHtml = miss => miss.length ? miss.map(x => L`<span>${ICON.warn} ${esc(x)}</span>`).join('') : L`<span>${ICON.check} Vollständig</span>`;
const stepFoot = miss => L`<div class="missing grow ${miss.length ? '' : 'okk'}">${missHtml(miss)}</div><button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="doneStep">${miss.length ? ICON.lock : ICON.check} Schritt abschließen</button>`;
function stepSummary(s, a) {
  if (s.type === 'parts') return a.st === 'none' ? 'Keine Teile' : partsTxt(a.parts || []);
  if (a.st === 'ok') return s.type === 'check' ? 'Ja' : 'OK';
  return `${s.type === 'check' ? 'Nein' : 'Nicht OK'}${a.reason ? ' · ' + a.reason : ''}${a.note ? ' · ' + a.note : ''}`;
}
function ceCard(c, d, locked) {
  const ceL = c.checklist.ce || DEMO_CHECKLIST.ce, req = ceRequired(c, d);
  const F = { desc: ['Description', ceL.description], cause: ['Cause', ceL.cause], sol: ['Solution', ceL.solution] }, k = ui.ce, [label, list] = F[k];
  return L`<div class="card stack need"><div class="row"><h2 class="grow">Texte für CE</h2><span class="badge b-def">${esc(flowOf(c, d))}</span></div>
    <div class="small muted">Diese drei Felder tippst du später in CE ab. Kurz halten.</div>
    ${tabs('ceTab', Object.entries(F).map(([x, [n]]) => [x, ((d.ce?.[x] || '').trim() ? '✓ ' : '') + n]), k)}
    <div class="field">${label} of Problem${req ? ' (Pflicht)' : ''}${locked ? '' : L`<div class="chips">${(list || []).map(r => L`<button class="chip" data-act="ceAdd" data-k="${k}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>`}
    <textarea class="inp" data-bind="ce.${k}" ${locked ? 'disabled' : ''} placeholder="Tippen oder oben auswählen">${esc(d.ce?.[k])}</textarea></div></div>`;
}

// Geräteseite, wenn das Ergebnis direkt gesetzt wurde: Grund, Notiz, Foto und CE-Texte statt Checkliste
function direktBody(c, d, locked) {
  const e = d.direkt, fail = e.st === 'fail', dis = locked ? 'disabled' : '';
  // Nur Gründe, die zum Ergebnis passen: bei „Mit Hinweis“ keine, mit denen das Gerät durchfällt, bei „Nicht bestanden“ keine, mit denen es besteht
  const st = stepsFor(c, d), mild = st.flatMap(s => [...(s.nurHinweis || []), ...(s.id === 'sn' && !s.critical ? s.reasons || [] : [])]), alle = [...new Set([...st.filter(s => s.critical), ...st.filter(s => !s.critical)].flatMap(s => s.reasons || []))].filter(x => x !== 'Sonstiges');
  const hart = st.filter(s => s.critical).flatMap(s => s.reasons || []).filter(x => !mild.includes(x)), gr = alle.filter(x => x === e.reason || !(fail ? mild : hart).includes(x));
  const kopf = L`<div class="card stack"><div class="row"><div class="grow"><h2>${esc(d.typ || 'ohne Typ')}</h2><div class="small muted">${[d.linie, caseTxt(c, d)].filter(Boolean).map(esc).join(' · ')}</div></div>${locked ? '' : L`<button class="btn sec kl" data-act="direktWeg" data-id="${d.id}">Zurücknehmen</button><button class="trash" data-act="delDev" aria-label="Gerät löschen">${ICON.trash}</button>`}</div>
    <div class="erg">${['ok', 'note', 'fail'].map(k => L`<button class="gr ${e.st === k ? PILLE[k][0] : ''}" ${dis} data-act="direkt" data-id="${d.id}" data-st="${k}">${ICON[PILLE[k][1]]}${PILLE[k][2]}</button>`).join('')}</div></div>`;
  if (e.st === 'ok') return L`<div class="two">${kopf}<div class="card row"><span class="dot ok">${ICON.check}</span><b class="grow">Bestanden · ${fmtDT(e.at)}</b></div></div>`;
  const befund = L`<div class="card stack"><h2>${fail ? 'Was ist los?' : 'Welcher Hinweis?'}</h2><div class="chips eng">${[...gr, 'Sonstiges'].map(x => L`<button class="chip ${e.reason === x ? 'on' : ''}" ${dis} data-act="direktGrund" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <label class="field notiz">Notiz${e.reason && e.reason !== 'Sonstiges' ? ' (optional)' : ''}<input class="inp" data-bind="dev.direkt.note" value="${esc(e.note)}" ${dis} placeholder="kurz und knapp"></label></div>`;
  const foto = L`<div class="card stack foto"><h2>Foto${fail ? ' vom Befund' : ''} (optional)</h2>${photoGrid(d.photos, 0, 'dev', locked)}</div>`;
  return L`<div class="two dir"><div class="spalte">${kopf}${befund}</div><div class="spalte">${foto}${fail && flowOf(c, d) ? ceCard(c, d, locked) : ''}</div></div>`;
}
function direktFoot(c, d) {
  const miss = direktMissing(c, d), next = c.devices.find(x => !devDone(c, x) && x.id !== d.id);
  const liste = L`<button class="btn sec" data-act="direktListe" data-id="${d.id}">Checkliste ausfüllen</button>`;
  return miss.length ? L`<span class="hint bad">${ICON.warn} Noch: ${esc(miss.join(' · '))}</span>${liste}<button class="btn sec" data-act="go" data-view="case">Später</button>`
    : L`<span class="hint ok">${ICON.check} Vollständig</span>${liste}${next ? L`<button class="btn sec" data-act="openDev" data-id="${next.id}">Nächstes Gerät</button>` : ''}<button class="btn pri" data-act="go" data-view="case">Zur Geräteliste</button>`;
}

// Was an einem Gerät aufgefallen ist, kurz in Stichworten
function auffaellig(c, d) {
  if (c.art === 'pmi') return [];
  if (d.rep && eigene_(c, d)) return [d.rep.problem, d.rep.ursache && tr('Ursache: ') + d.rep.ursache, d.rep.mass?.length && d.rep.mass.join(', ')].filter(Boolean);
  if (d.direkt) return d.direkt.st === 'ok' ? [] : [[d.direkt.reason, d.direkt.note].filter(Boolean).join(' · ')].filter(Boolean);
  return stepsFor(c, d).filter(s => d.ans[s.id]?.doneAt && d.ans[s.id].st === 'nok').map(s => [d.ans[s.id].reason, d.ans[s.id].note].filter(Boolean).join(' · ') || s.q);
}
// Querformat: freie Fläche unter dem Schritt. Nur Anzeige, nie im Bericht; ist zu wenig Platz, verschwindet sie (scrollBalken())
function extra(c, d) {
  const karte = (t, inhalt) => L`<div class="card"><h2>${t}</h2>${inhalt}</div>`, zeile = t => L`<div class="small">${esc(t)}</div>`;
  const frueher = cases.filter(x => x.v === 2 && x.id !== c.id).flatMap(x => x.devices.filter(y => y.sn === d.sn && devDone(x, y)).map(y => ({ x, y, at: lastDone(y) || x.closed?.at || 0 }))).sort((a, b) => b.at - a.at);
  const auf = auffaellig(c, d), tipps = tippsFuer(famJetzt(d.typ), d.rep?.problem), fotos = [...new Set([...Object.values(d.ans || {}).flatMap(a => a.photos || []), ...(d.rep?.photos || []), ...(d.photos || [])])].filter(id => photoURL.get(id));
  return L`<div class="extra">${[karte('Früher an diesem Gerät', pg('x-alt', frueher.map(f => L`<div class="alt_"><div class="row"><div class="grow"><b>${f.at ? fmtD(f.at) : '–'}</b><div class="small muted">${ARTEN[f.x.art].name}</div></div>${badge(devStatus(f.x, f.y), f.x)}</div>${auffaellig(f.x, f.y).map(zeile).join('')}</div>`).join('') || L`<div class="small muted">Noch kein früherer Einsatz</div>`)),
    auf.length && !eigene_(c, d) && karte('Auffällig bisher', pg('x-auf', auf.map(zeile).join(''))),
    tipps.length && karte('Tipps', pg('x-tipp', tipps.map(t => L`<div class="alt_"><b>${esc(t.titel)}</b>${t.text ? zeile(t.text) : ''}</div>`).join(''))),
    fotos.length && karte('Fotos', pg('x-foto', fotos.map(id => L`<img src="${photoURL.get(id)}" alt="">`).join(''), 'mini_'))].filter(Boolean).slice(0, 3).join('')}</div>`;
}

V.device = () => {
  const c = cur(), d = curDev(); const steps = stepsFor(c, d); const locked = !!c.closed?.at;
  const idx = steps.findIndex(s => !d.ans[s.id]?.doneAt);
  const pills = steps.map((s, i) => L`<span class="pill ${d.ans[s.id]?.doneAt ? 'done' : i === idx ? 'now' : ''}"></span>`).join('');
  const lastDone = idx === -1 ? steps.length - 1 : idx - 1;
  const fam = mitFam(c) ? famObj(c, d.fam).name : ARTEN[c.art].name;
  const nextPhotoStep = idx === -1 ? -1 : steps.findIndex((s, i) => i >= idx && !d.ans[s.id]?.doneAt && ((s.photo && (d.ans[s.id]?.photos || []).length < s.photo && !d.ans[s.id]?.noPhoto?.on) || s.type === 'parts'));
  const allOkLabel = nextPhotoStep === idx ? '' : nextPhotoStep > idx ? L`Alles OK bis Schritt ${nextPhotoStep + 1} (${steps[nextPhotoStep].type === 'parts' ? 'Teile' : 'Foto'})` : 'Alles OK';
  const eig = eigene_(c, d), tippN = tippsFuer(famJetzt(d.typ), d.rep?.problem).length;
  const liste = steps.map((s, i) => {
    const a = d.ans[s.id] || {};
    if (a.doneAt) return L`<div class="st done"><span class="dot ${a.st === 'nok' ? 'bad' : 'ok'}">${a.st === 'nok' ? '!' : ICON.check}</span><div class="main"><div>${i + 1} · ${esc(s.q)}</div><div class="small muted">${fmtT(a.doneAt)} · ${esc(stepSummary(s, a))}${(a.photos || []).length ? ` · ${nOf(a.photos.length, 'Foto', 'Fotos')}` : ''}${a.noPhoto?.on ? ' · Foto nicht möglich' : ''}</div></div>${!locked && (c.wieder || i === lastDone) ? L`<button class="btn sec kl" data-act="undoStep" data-id="${s.id}">${c.wieder ? 'Ändern' : 'Zurück'}</button>` : ''}</div>`;
    return L`<div class="st ${i === idx ? 'now' : 'lock'}"><span class="dot ${i === idx ? 'now' : 'lock'}">${i === idx ? i + 1 : ICON.lock}</span><div class="main"><div>${i + 1} · ${esc(s.q)}</div></div></div>`;
  }).join('');
  let mitte = '', bar = '';
  if (idx !== -1) {
    const a = d.ans[steps[idx].id] || {};
    mitte = L`<div class="card step-now">${stepBody(c, d, steps[idx], idx, a)}</div>`;
    if (ui.dtab === 'check' && !locked) bar = stepFoot(stepMissing(steps[idx], a));
  } else {
    const yn = (v, n, cls) => L`<button class="btn ${d.pass === v ? cls : 'sec'}" ${locked ? 'disabled' : ''} data-act="pass" data-v="${v}">${n}</button>`;
    if (needsPassQ(c, d)) mitte += L`<div class="card stack late-o"><h2>Auffälligkeit notiert. Trotzdem bestanden?</h2>${d.pass ? '' : L`<div class="small muted">Z. B. gerissene Isolierplatte, aber Kalibrierung in Ordnung → „Ja“. Die Notiz bleibt für den Travel Report.</div>`}
      <div class="yn">${yn('ja', 'Ja, bestanden', 'ok')}${yn('nein', 'Nein, durchgefallen', 'bad')}</div></div>`;
    if ((!needsPassQ(c, d) || d.pass) && devFail(c, d) && flowOf(c, d)) mitte += ceCard(c, d, locked);
    if (!mitte) mitte = L`<div class="card row"><span class="dot ok">${ICON.check}</span><b class="grow">Alle Schritte erledigt</b></div>`;
    const nextOpen = c.devices.find(x => !devDone(c, x) && x.id !== d.id);
    bar = devDone(c, d) ? L`<div class="hint row">${badge(devStatus(c, d), c)}<span class="small muted">${flowOf(c, d) ? L`Flow in CE: <b>${esc(flowOf(c, d))}</b>` : ''}</span></div><button class="btn sec" data-act="go" data-view="case">Zur Geräteliste</button>${nextOpen ? L`<button class="btn pri" data-act="openDev" data-id="${nextOpen.id}">Nächstes Gerät</button>` : ''}`
      : L`<span class="hint bad">${ICON.warn} ${needsPassQ(c, d) && !d.pass ? 'Bestanden: Ja oder Nein' : 'Noch die drei CE-Texte ausfüllen'}</span>`;
  }
  const check = L`<div class="geraet ${idx !== -1 && d.ans[steps[idx].id]?.st === 'nok' ? 'fokus' : ''}"><div class="card stack gh"><div class="row"><div class="grow"><h2>${esc(d.sn)}</h2><div class="small muted">${[d.typ, d.linie, caseTxt(c, d)].filter(Boolean).map(esc).join(' · ')}</div></div><span class="badge b-run">${esc(fam)}</span>${locked ? '' : L`<button class="trash" data-act="delDev" aria-label="Gerät löschen">${ICON.trash}</button>`}</div>
      <div><div class="pills">${pills}</div><div class="row"><span class="small muted grow">${idx === -1 ? 'Alle Schritte erledigt' : L`Schritt ${idx + 1} von ${steps.length}`}</span>
      ${idx !== -1 && !locked && allOkLabel ? L`<button class="btn sec" data-act="allOk">${ICON.check} ${allOkLabel}</button>` : ''}</div></div></div>
    <div class="mitte">${mitte}${extra(c, d)}</div><div class="card gl">${pg(`st-${d.id}-${idx}`, liste, 'sts', idx === -1 ? 0 : idx)}</div></div>`;
  const linien = [...new Set(c.devices.map(x => x.linie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  const mitIv = c.art !== 'pmi';   // in der PMI-Checkliste steht kein Intervall
  const info = L`<div class="${mitIv ? 'two' : ''}"><div class="card stack"><h2>Linie</h2>${locked ? L`<div>${esc(d.linie || 'Keine Linie')}</div>` : L`<div class="chips">${linien.map(l => L`<button class="chip ${d.linie === l ? 'on' : ''}" data-act="setLinie" data-v="${esc(l)}">${esc(l)}</button>`).join('')}<button class="chip ${d.linie ? '' : 'on'}" data-act="setLinie" data-v="">Keine Linie</button><button class="chip" data-act="newLinie">+ Linie</button></div>
      ${d.linie ? L`<div class="row"><span class="small muted grow">Umbenennen oder löschen gilt für alle Geräte dieser Linie.</span><button class="btn sec" data-act="editLinie">Linie bearbeiten</button></div>` : ''}`}</div>
    ${mitIv ? L`<div class="card stack"><h2>${ARTEN[c.art].next}</h2><div class="row"><b class="grow">${dueText(c, d)}</b>${ivSelect(intervalFor(c, d), locked)}</div><div class="small muted">Gilt nur für dieses Gerät und wird für den nächsten Einsatz gemerkt.</div></div>` : ''}</div>`;
  const fotos = L`<div class="card stack fill"><div><h2>Weitere Fotos zum Gerät</h2><div class="small muted">Optional, erscheinen im Bericht.</div></div>${photoGrid(d.photos, 0, 'dev', locked, 'ph-dev')}</div>`;
  return topbar(L`SN ${d.sn}`.replace('SN SN', 'SN'), 'case') + L`<main class="wrap">${tabs('dtab', [['check', eig ? ARTEN[c.art].name : d.direkt ? 'Ergebnis' : 'Checkliste'], ['fotos', L`Fotos${(d.photos || []).length ? ` (${d.photos.length})` : ''}`], ['info', mitIv ? 'Linie &amp; Intervall' : 'Linie'], ['tipps', L`Tipps${tippN ? ` (${tippN})` : ''}`]], ui.dtab)}
    ${{ check: eig ? eig.body(c, d, locked) : d.direkt ? direktBody(c, d, locked) : check, fotos, info, tipps: ui.dtab === 'tipps' ? tippSeite(d) : '' }[ui.dtab]}</main>${eig ? (locked || ui.dtab === 'tipps' ? '' : L`<div class="bar">${eig.foot(c, d)}</div>`) : d.direkt ? (locked ? '' : L`<div class="bar">${direktFoot(c, d)}</div>`) : bar ? L`<div class="bar">${bar}</div>` : ''}`;
};

V.ue = () => {
  const c = cur(); const u = c.ue; const locked = !!(c.closed?.at && u.doneAt);
  const miss = ueMissing(u), t = testArt(u);
  const chips = (list, on, attr) => L`<div class="chips">${list.map(([k, n]) => L`<button class="chip ${k === on ? 'on' : ''}" ${locked ? 'disabled' : ''} ${attr} data-v="${esc(k)}">${esc(n)}</button>`).join('')}</div>`;
  const wahl = (label, list, f, on, feld, ph = '') => L`<div class="field">${label}${chips(list, on, `data-act="ue" data-f="${f}"`)}</div>
      ${['Sonstiges', 'Anderes'].includes(on) ? L`<label class="field">Beschreibung<input class="inp" data-bind="ue.${feld}" value="${esc(u[feld])}" placeholder="${ph}" ${locked ? 'disabled' : ''}></label>` : ''}`;
  return topbar('Übergabe', 'sign') + L`<main class="wrap ue"><div class="two">
    <div class="spalte"><div class="card stack ${t === 'gar' ? 'late-o' : ''}"><h2>Wie wurde am Ende getestet?</h2>
      <div class="yn drei">${Object.entries(TESTS).map(([k, n]) => L`<button class="btn ${k !== t ? 'sec' : k === 'gar' ? 'warn' : 'ok'}" ${locked ? 'disabled' : ''} data-act="ue" data-f="test" data-v="${k}">${n}</button>`).join('')}</div>
      ${t === 'ohne' ? wahl('Womit? (Pflicht)', ersatzListe(c), 'ersatzArt', ersatzArt(u), 'ersatz', 'z. B. Probelauf mit Musterkabel, 15 Min.') + wahl('Warum nicht in Produktion? (Pflicht)', PROD_REASONS, 'prodReason', u.prodReason, 'prodText') : ''}
      ${t === 'gar' ? wahl('Warum nicht? (Pflicht)', FUNK_REASONS, 'funkReason', funkArt(u), 'funkText') : ''}</div></div>
    <div class="spalte"><div class="card stack"><div><h2>Foto</h2><div class="small muted">Freiwillig, zum Beispiel das Display mit Messwerten.</div></div>${photoGrid(u.photos, 0, 'ue', locked)}</div>
    <div class="card stack"><div class="lbl">So steht's im Bericht</div><div class="quote" id="ue-sentence">„${esc(ueSentence(c))}“</div></div></div>
  </div></main>
  <div class="bar"><span class="hint ${miss.length ? 'bad' : 'ok'}" id="ue-hint">${locked ? ICON.check + tr(' Abgeschlossen ') + fmtT(u.doneAt) : miss.length ? ICON.warn + ' ' + esc(tr(miss[0])) + (miss.length > 1 ? ` (+${miss.length - 1})` : '') : ICON.check + tr(' Alles vollständig')}</span>
    ${locked ? L`<button class="btn pri" data-act="go" data-view="done">Zum Bericht</button>` : L`<button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="ueDone" id="ue-btn">Übernehmen</button>`}</div>`;
};

// Schalter vor dem PDF: Übergabe im Bericht ja/nein. Noch nicht ausgefüllt → erst die Fragen
const ueCard = c => { const an = uebAn(c); return L`<div class="card stack"><div class="row"><h2 class="grow">Übergabe im Bericht</h2><button class="sw ${an ? 'on' : ''}" role="switch" aria-checked="${an}" aria-label="Übergabe im Bericht" data-act="ueSchalter"></button></div>
    ${an ? L`<div class="quote small">${esc(ueSentence(c))}</div>${c.closed?.at ? '' : L`<button class="btn sec" data-act="goUe">Bearbeiten</button>`}` : L`<div class="small muted">Freiwillig: wie am Ende getestet wurde, mit Foto.</div>`}</div>`; };
function counts(c) { const r = { ok: 0, note: 0, fail: 0 }; c.devices.forEach(d => r[devStatus(c, d)] = (r[devStatus(c, d)] || 0) + 1); return r; }

V.sign = () => {
  const c = cur(); const k = counts(c);
  if (c.closed?.at) return V.done();
  return topbar('Abschluss', 'case') + L`<main class="wrap">
    <div><h1>Einsatz abschließen</h1><div class="muted small">Danach gibt es den Bericht. Wenn etwas nicht stimmt, kannst du den Einsatz wieder öffnen.</div></div>
    <div class="two"><div class="card stack"><div class="lbl">Zusammenfassung</div>
      <div class="grid3"><div class="val ok" style="outline:0"><b>${k.ok}</b><small>OK</small></div><div class="val" style="background:var(--warnbg)"><b style="color:var(--warnfg)">${k.note}</b><small>OK mit Hinweis</small></div><div class="val bad" style="outline:0"><b>${k.fail}</b><small>nicht bestanden</small></div></div></div>
    ${c.art === 'pmi' ? '' : ueCard(c)}</div>
  </main>
  <div class="bar"><span class="hint muted">Danach: PDF${ARTEN[c.art].flow ? ' + CE-Übertragung' : ''}</span><button class="btn ok" data-act="doClose">Einsatz abschließen</button></div>`;
};

function copyField(label, text, id) {
  return L`<div class="field">${label}<div class="row" style="align-items:flex-start"><div class="quote grow copy" id="${id}">${esc(text)}</div>
    <button class="btn sec" data-act="copy" data-target="${id}" aria-label="${label} kopieren">${ICON.copy} Kopieren</button></div></div>`;
}
V.done = () => {
  const c = cur(); const k = counts(c);
  const mitFlow = !!ARTEN[c.art].flow, byFlow = {}; if (mitFlow) c.devices.forEach(d => (byFlow[flowOf(c, d)] = byFlow[flowOf(c, d)] || []).push(d));
  const fails = c.devices.filter(d => devFail(c, d) && (mitFlow || Object.values(d.ce || {}).some(Boolean)));
  const on = ui.rtab === 'ce' && fails.length ? 'ce' : 'bericht';
  const R = {
    bericht: () => L`<div class="two"><div class="spalte"><div class="card stack ok-o"><div class="row"><span class="dot ok">${ICON.check}</span><h2 class="grow">Abgeschlossen</h2><button class="btn sec" data-act="reopen">Wieder öffnen</button></div>
      <div class="small muted">Abgeschlossen am ${fmtDT(c.closed.at)} · ${k.ok} OK, ${k.note} mit Hinweis, ${k.fail} nicht bestanden</div><button class="btn pri" data-act="pdf">PDF-Bericht teilen / speichern</button>
      ${c.art === 'pmi' ? '' : L`<div class="field">Sprache des Berichts<div class="yn">${Object.entries(SPRACHEN).map(([k, n]) => `<button class="btn ${k === repLang(c) ? 'ok' : 'sec'}" data-act="repSprache" data-k="${k}" aria-pressed="${k === repLang(c)}">${n}</button>`).join('')}</div></div>`}</div>
    ${c.art === 'pmi' ? '' : ueCard(c)}
    ${bk.dirtySince ? L`<div class="card stack late-o"><h2>Einsatz sichern</h2><div class="small muted">Dieser Stand liegt bisher nur auf dem ${hier()}. Am besten jetzt gleich sichern.</div><button class="btn sec" data-act="backup">Alles sichern (eine Datei)</button></div>` : ''}</div>
    <div class="card stack"><h2>${tr(mitFlow ? 'CE-Übertragung' : CSV_AN ? 'Geräteliste' : 'Eintrag in CE')}</h2>
      ${Object.entries(byFlow).map(([f, list]) => L`<div class="row"><b class="grow mono">${esc(f)}</b><span class="badge ${f.includes('failed') || f.includes('defective') ? 'b-def' : 'b-ok'}">${nOf(list.length, 'Gerät', 'Geräte')}</span></div>`).join('')}
      <div class="small muted">${mitFlow ? L`Die Geräte jagst du über den passenden Flow.${fails.length ? ' Die Texte zum Abtippen stehen unter „CE-Texte“.' : ''}` : L`Für ${ARTEN[c.art].name} gibt es keinen Flow. Das trägst du selbst in CE ein.`}</div>
      ${CSV_AN ? L`<button class="btn sec" data-act="csv">Liste als CSV (Excel) teilen</button>` : ''}</div></div>`,
    ce: () => pg('ce', fails.map((d, i) => L`<div class="card stack need"><div class="row"><div class="grow"><h2>${esc(d.child || 'ohne Case')}</h2><div class="small muted">SN ${esc(d.sn)} · ${esc(d.typ || '')}</div></div>${mitFlow ? L`<span class="badge b-def">${esc(flowOf(c, d))}</span>` : ''}</div>
      ${copyField('Description of Problem', d.ce?.desc || '–', 'cd' + i)}${copyField('Cause of Problem', d.ce?.cause || '–', 'cc' + i)}${copyField('Solution of Problem', d.ce?.sol || '–', 'cs' + i)}</div>`).join(''), 'cols')
  };
  return topbar('Bericht', 'case') + L`<main class="wrap">${fails.length ? tabs('rtab', [['bericht', 'Bericht'], ['ce', L`CE-Texte (${fails.length})`]], on) : ''}${R[on]()}</main>`;
};

/* ------------------------------------------------------------ Render */
function render() {
  if (ui.view === 'kunde' ? !curKunde() : !TABS[ui.view] && !['newcase', 'editor', 'fall', 'katalog'].includes(ui.view) && (!cur() || cur().v !== 2)) ui.view = ui.view === 'kunde' ? 'kunden' : 'home';
  if (ui.view === 'katalog' && !ui.kat) ui.view = 'werkzeug';
  if (ui.view === 'editor' && !ui.edit || ui.view === 'fall' && !ui.fall) ui.view = 'wissen';
  if (ui.view === 'edit' && cur().closed?.at) ui.view = 'case';
  if (TABS[ui.view]) ui.tab = ui.view;
  if (ui.view === 'device' && !curDev()) ui.view = 'case';
  const wo = [ui.view, ui.caseId, ui.devId, ui.ctab, ui.dtab, ui.rtab].join(), alt = {};
  if (wo === letzterOrt) document.querySelectorAll('.wrap,[data-pg]').forEach(el => alt[el.dataset.pg || 'seite'] = el.scrollTop);
  letzterOrt = wo;
  $('#app').innerHTML = V[ui.view]();
  document.querySelectorAll('.wrap,[data-pg]').forEach(el => {
    const k = el.dataset.pg || 'seite', ziel = el.children[+el.dataset.show];
    el.scrollTop = alt[k] ?? (el.dataset.show && ziel ? ziel.offsetTop - el.offsetTop - ziel.offsetHeight : 0);   // Schrittliste: aktueller Schritt sichtbar
  });
  zeilen(); passend();
}
// Passt eine Seite auf dem iPad nur knapp nicht, rückt sie etwas zusammen (.knapp). Reicht auch das nicht, bleibt sie normal groß und scrollt
function passend() {
  const w = $('.wrap'); if (!w) return;
  const zuHoch = () => w.scrollHeight - w.clientHeight > 1, an = x => { if (w.classList.toggle('knapp', x) === x) zeilen(); };
  if (w.classList.contains('knapp')) an(false);
  if (innerWidth > 600 && innerHeight > 500 && zuHoch()) { an(true); if (zuHoch()) an(false); }
}
// Auswahlfelder füllen jede Zeile ganz aus
function zeilen() {
  document.querySelectorAll('.chips:not(.ins)').forEach(box => {
    box.querySelectorAll(':scope>.um').forEach(u => u.remove());
    const ch = [...box.querySelectorAll(':scope>.chip')], n = ch.length, W = box.clientWidth; if (n < 2 || !W) return;
    ch.forEach(x => x.style.flex = 'none');
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0, w = ch.map(x => Math.min(W, x.getBoundingClientRect().width + .1));
    // So wenige Zeilen wie möglich, darin gleichmäßig verteilt; jede Breite wächst mit der Länge des Wortes
    const best = Array(n + 1).fill(null); best[n] = { z: 0, k: 0 };
    for (let a = n - 1; a >= 0; a--) for (let e = a, sum = 0; e < n; e++) {
      sum += w[e]; const frei = W - gap * (e - a); if (e > a && sum > frei) break;
      const r = best[e + 1], z = r.z + 1, k = r.k + (frei / sum) ** 2, b = best[a];
      if (!b || z < b.z || (z === b.z && k < b.k)) best[a] = { z, k, e: e + 1 };
    }
    ch.forEach((x, i) => x.style.flex = `${w[i]} 1 auto`);
    for (let a = best[0].e; a < n; a = best[a].e) { const um = document.createElement('i'); um.className = 'um'; box.insertBefore(um, ch[a]); }
  });
}
window.addEventListener('resize', () => { zeilen(); passend(); });
// Kleiner Balken rechts an allem, was sich scrollen lässt (iPadOS zeigt den eigenen nur während des Scrollens)
const SCROLL = '.wrap,.pg,.zseite,.zseite>.card,.sheet,.kliste,.side';
function scrollBalken() {
  scrollBalken.an = 0;
  document.querySelectorAll('.extra').forEach(x => x.classList.toggle('zu', x.clientHeight < 130));
  const box = $('#balken'), zu = $('#modal').hidden; let html = '';
  document.querySelectorAll(SCROLL).forEach(el => {
    const z = el.clientHeight, g = el.scrollHeight, imM = !!el.closest('#modal'); if (g - z < 6 || z < 40 || imM === zu) return;
    const st = getComputedStyle(el); if (!/auto|scroll/.test(st.overflowY) || st.visibility === 'hidden') return;
    const b = el.getBoundingClientRect(), w = !imM && !el.matches('.wrap,.side') && el.closest('.wrap')?.getBoundingClientRect();
    const von = Math.max(b.top, w ? w.top : 0) + 4, bis = Math.min(b.bottom, w ? w.bottom : innerHeight) - 4, h = Math.max(28, (bis - von) * z / g); if (bis - von < 40) return;
    const x = el.matches('.kliste,.side') ? b.right - 8 : b.right - parseFloat(st.paddingRight) + 6;
    html += L`<i style="left:${x}px;top:${von + (bis - von - h) * Math.min(1, Math.max(0, el.scrollTop / (g - z)))}px;height:${h}px;z-index:${imM ? 60 : el.matches('.kliste') ? 6 : 4}"></i>`;
  });
  box.innerHTML = html;
}
const balkenBald = () => { scrollBalken.an ||= requestAnimationFrame(scrollBalken); };
['#app', '#modal'].forEach(x => new MutationObserver(balkenBald).observe($(x), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] }));
document.addEventListener('scroll', balkenBald, true); document.addEventListener('load', balkenBald, true); window.addEventListener('resize', balkenBald);
let letzterOrt = '';
function go(view) { ui.view = view; ui.keep = ''; letzterOrt = ''; render(); }

function modal(html) {
  const m = $('#modal'); m.innerHTML = L`<div class="sheet">${html}</div>`; m.hidden = false; zeilen();
  return new Promise(res => {
    m.onclick = e => {
      const b = e.target.closest('[data-m]'); if (e.target === m) { m.hidden = true; res(null); }
      if (!b) return;
      if (b.dataset.m === 'cancel') { m.hidden = true; res(null); return; }
      const vals = {}; m.querySelectorAll('[name]').forEach(i => vals[i.name] = i.value);
      const err = b.dataset.req && b.dataset.req.split(',').find(n => !(vals[n] || '').trim());
      if (err) { const el = m.querySelector(`[name=${err}]`); el.focus(); el.style.outline = '2px solid #B42318'; return; }
      m.hidden = true; res({ action: b.dataset.m, ...vals });
    };
  });
}

// Kalender: erster und letzter Tag antippen, ein Tipp auf die KW nimmt Montag bis Freitag. Liefert { von, bis } oder null.
function kalender(von, bis) {
  const m = $('#modal'); let mon = (von || today()).slice(0, 7), offen = false;
  return new Promise(res => {
    const ende = v => { m.hidden = true; m.onclick = null; res(v); };
    const draw = () => {
      const start = monday(mon + '-01'), d0 = dayOf(mon + '-01');
      const wochen = Array.from({ length: 6 }, (_, w) => { const mo = addDays(start, w * 7);
        return L`<button class="kw" data-kw="${mo}" aria-label="${kwName(mo)}, Montag bis Freitag">${kwOf(mo).kw}</button>` + Array.from({ length: 7 }, (_, i) => { const t = addDays(mo, i);
          return L`<button data-tag="${t}" class="${[t.slice(0, 7) !== mon ? 'fremd' : '', t === today() ? 'heute' : '', von && t >= von && t <= bis ? 'in' : '', t === von ? 'a' : '', t === bis ? 'b' : ''].join(' ')}"><span>${+t.slice(8)}</span></button>`; }).join(''); }).join('');
      m.innerHTML = L`<div class="sheet"><div class="row"><button class="btn sec eck" data-mon="-1" aria-label="Voriger Monat">‹</button><h2 class="grow mitte-t">${d0.toLocaleDateString(LOC(), { month: 'long', year: 'numeric' })}</h2><button class="btn sec eck" data-mon="1" aria-label="Nächster Monat">›</button></div>
        <div class="kal">${['KW', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(t => L`<i>${t}</i>`).join('')}${wochen}</div>
        <div class="kal-t"><b>${von ? terminTxt({ von, bis }) : 'Noch kein Termin'}</b><span class="small muted">${offen ? 'Jetzt den letzten Tag antippen, oder gleich übernehmen.' : 'Ersten Tag antippen, dann den letzten.'}</span></div>
        <div class="grid3"><button class="btn sec" data-k="ab">Abbrechen</button><button class="btn sec" data-k="leer">Kein Termin</button><button class="btn pri" data-k="ok" ${von ? '' : 'disabled'}>Übernehmen</button></div></div>`;
    };
    m.onclick = e => {
      const b = e.target.closest('button'); if (e.target === m) return ende(null); if (!b || b.disabled) return;
      const { mon: s, tag, kw, k } = b.dataset;
      if (k) return ende(k === 'ok' ? { von, bis } : k === 'leer' ? { von: '', bis: '' } : null);
      if (s) { const d = dayOf(mon + '-01'); d.setMonth(d.getMonth() + +s); mon = iso(d).slice(0, 7); }
      if (kw) { von = kw; bis = addDays(kw, 4); offen = false; }
      if (tag) { if (offen && tag >= von) { bis = tag; offen = false; } else { von = bis = tag; offen = true; } }
      draw();
    };
    draw(); m.hidden = false;
  });
}

/* ------------------------------------------------------------ Aktionen */
function stepAns() { const c = cur(), d = curDev(); const s = stepsFor(c, d).find(x => !d.ans[x.id]?.doneAt); return s ? (d.ans[s.id] = d.ans[s.id] || {}) : {}; }
function curStep() { const c = cur(), d = curDev(); return stepsFor(c, d).find(x => !d.ans[x.id]?.doneAt); }
function newDevice(c, sn, typ, child) { return { id: uid(), sn, typ, fam: familyOf(c, typ), child: child || '', ans: {} }; }

const opt = (k, n, sel) => L`<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(n)}</option>`;
// alt = Eintrag, dessen Feld es so nicht mehr gibt: bleibt wählbar, damit beim Ändern der Uhrzeit nichts verloren geht
const evOpts = (sel, alt) => (alt ? opt('alt', alt, 'alt') : '') + [...felder(), { ...FREI, n: 'Anderes (eigener Text)' }].map(f => opt(f.id, f.n, alt ? '' : sel)).join('');
const evNeu = (id, t) => { const f = feldOf(id); return { a: f.id, n: f.n, k: f.k, t }; };
function evPush(c, day, e) { c.reise = c.reise || { tage: {} }; const t = c.reise.tage[day] = c.reise.tage[day] || { e: [] }; t.e.push({ id: uid(), ...e }); }
// Liefert { a, t, kat?, txt? }, 'del' oder null. nurZeit: Ereignis steht schon fest
async function evModal(titel, e, nurZeit, loeschen) {
  const f = e.id && feldOf(e.a), alt = f && e.a !== 'frei' && (f.n !== evName(e) || f.k !== evWirkung(e)) ? evName(e) : '';
  const r = await modal(L`<h2>${titel}</h2>
    ${nurZeit ? '' : L`<label class="field">Was<select class="inp" name="a">${evOpts(e.a, alt)}</select></label>`}
    <label class="field">Uhrzeit<input class="inp" type="time" name="t" value="${esc(e.t)}"></label>
    ${MIT_FELDER.includes(e.a) ? L`<label class="field">Womit<select class="inp" name="mit">${Object.entries(MIT).map(([k, [n]]) => opt(k, n, e.mit || mitZuletzt(cur()))).join('')}</select></label>` : ''}
    ${nurZeit ? '' : L`<label class="field">Zeit danach zählt als<select class="inp" name="kat"><option value="auto">Automatisch (passend zum Eintrag)</option>${[...Object.entries(KAT), ['', 'Zählt nicht']].map(([k, n]) => L`<option value="${k}" ${e.kat === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="field">Eigener Text (nur bei „Anderes“)<input class="inp" name="txt" value="${esc(e.txt)}" placeholder="z. B. Ankunft Werkstatt"></label>`}
    <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="t">Übernehmen</button></div>
    ${loeschen ? L`<button class="btn sec bad-l" data-m="del">Eintrag löschen</button>` : ''}`);
  if (!r || r.action === 'del') return r && 'del';
  const a = r.a || e.a, t = r.t.slice(0, 5), out = a === 'alt' ? { a: e.a, n: evName(e), k: evWirkung(e), t } : evNeu(a, t);
  if (r.kat !== undefined && r.kat !== 'auto') out.kat = r.kat;
  if (a === 'frei' && r.txt?.trim()) out.txt = r.txt.trim();
  if (r.mit && MIT_FELDER.includes(out.a) && (r.kat === undefined || r.kat === 'auto')) mitSetzen(out, r.mit); else if (r.mit && MIT_FELDER.includes(out.a)) out.mit = r.mit;
  return out;
}

async function delDevices(list) {
  const c = cur(); if (!list.length || c.closed?.at) return;
  const fotos = new Set(); list.forEach(d => photoRefs(d, fotos)); const begonnen = list.filter(d => devStarted(c, d)).length;
  const weg = [begonnen && (list.length === 1 ? 'die bisherigen Eintragungen' : L`die Eintragungen zu ${nOf(begonnen, 'begonnenen Gerät', 'begonnenen Geräten')}`), fotos.size && nOf(fotos.size, 'Foto', 'Fotos')].filter(Boolean).join(' und ');
  const r = await modal(L`<h2>${list.length === 1 ? 'Gerät löschen?' : L`${list.length} Geräte löschen?`}</h2><div>${list.length === 1 ? L`<b>${esc(list[0].sn)}</b>${list[0].typ ? ' · ' + esc(list[0].typ) : ''}` : esc(list.slice(0, 6).map(d => d.sn).join(', ')) + (list.length > 6 ? L` und ${list.length - 6} weitere` : '')}</div>
    <div class="small muted">${weg ? L`Dabei gehen auch ${weg} verloren. ` : ''}Das lässt sich nicht rückgängig machen.</div>
    <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Löschen</button></div>`);
  if (!r) return;
  const ids = new Set(list.map(d => d.id)); c.devices = c.devices.filter(d => !ids.has(d.id));
  if (!c.devices.length) delete c.ue.doneAt;
  ui.selecting = false; ui.selected.clear(); await save(c, true);
  for (const id of fotos) await DB.del('photos', id);
  ui.ctab = 'dev'; go('case'); toast(list.length === 1 ? 'Gerät gelöscht' : L`${list.length} Geräte gelöscht`);
}
const ACT = {
  async mehr() {
    const r = await modal(L`<h2>Mehr</h2><div class="stack eng">${MEHR.map(k => L`<button class="btn ${ui.tab === k ? 'pri' : 'sec'} links" data-m="${k}">${ICON[TABS[k][1]]}${TABS[k][0]}</button>`).join('')}</div><button class="btn sec" data-m="cancel">Schließen</button>`);
    if (r) ACT.go({ view: r.action });
  },
  ctab(ds) { ui.ctab = ds.k; go('case'); },
  dtab(ds) { ui.dtab = ds.k; render(); },
  rtab(ds) { ui.rtab = ds.k; render(); },
  ceTab(ds) { ui.ce = ds.k; render(); },
  openKunde(ds) { ui.kunde = ds.k; go('kunde'); },
  async neuKunde() {
    const r = await modal(L`<h2>Neuer Kunde</h2>${kundeFelder({})}<div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="kunde">Anlegen</button></div>`);
    if (!r) return; const neu = kundeAus(r), key = [neu.kunde, neu.adr.ort, neu.land].join('|').toLowerCase();
    if (kundenListe().some(k => k.key === key)) { ui.kunde = key; go('kunde'); toast('Diesen Kunden gibt es schon'); return; }
    eigene.push(neu); saveEigene(); ui.kunde = kundenListe().find(k => k.eig.includes(neu)).key; ui.search = ''; go('kunde'); toast('Kunde angelegt');
  },
  // Bearbeiten ändert alle Einsätze, Löschen löscht alle Einsätze des Kunden
  async editKunde() {
    const k = curKunde(); if (!k) return; const a = k.adr || { str: '', plz: '', ort: '' }, n = k.list.length, fertig = k.list.filter(c => c.closed?.at).length;
    const r = await modal(L`<h2>Kunde bearbeiten</h2>${kundeFelder({ ...k, adr: a })}
      ${n ? L`<div class="small muted">Firma und Adresse gelten für ${n === 1 ? '1 Einsatz' : L`alle ${n} Einsätze`} dieses Kunden.</div>` : ''}
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="kunde">Speichern</button></div>
      <button class="btn sec bad-l" data-m="del">Kunde löschen</button>`);
    if (!r) return;
    if (r.action === 'del') {
      const ok = await modal(L`<h2>Kunde löschen?</h2><div><b>${esc(k.kunde)}</b>${n ? L` · ${nOf(n, 'Einsatz', 'Einsätze')} mit allen Geräten und Fotos` : ''}</div>
        ${fertig ? '<div class="lockinfo warnbox">' + ICON.warn + L`<span>Davon abgeschlossen: <b>${nOf(fertig, 'Einsatz', 'Einsätze')}</b>. Berichte und Nachweise sind danach weg.</span></div>` : ''}<div class="small muted">Wird endgültig von diesem ${hier()} gelöscht.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Endgültig löschen</button></div>`);
      if (!ok) return;
      const ids = new Set(k.list.map(c => c.id));
      for (const p of await DB.all('photos')) if (ids.has(p.caseId)) await DB.del('photos', p.id);
      for (const id of ids) await DB.del('cases', id);
      cases = cases.filter(c => !ids.has(c.id)); eigene = eigene.filter(e => !k.eig.includes(e)); saveEigene(); toast('Kunde gelöscht'); go('kunden'); return;
    }
    const neu = kundeAus(r);
    for (const c of k.list) { c.kunde = neu.kunde; c.adr = { ...neu.adr }; delete c.adresse; c.land = neu.land; await save(c, true); }
    // Ansprechpartner merkt sich der Kunde, in den Einsätzen bleiben sie, wie sie waren
    eigene = eigene.filter(e => !k.eig.includes(e)); eigene.push({ ...neu, id: k.eig[0]?.id || neu.id }); saveEigene();
    ui.kunde = kundenListe().find(x => x.eig.includes(eigene.at(-1))).key; toast('Gespeichert'); render();
  },
  async pickTermin(ds, b) {
    const r = await kalender(ds.von, ds.bis); if (!r) return;
    Object.assign(b.dataset, r, { woche: r.von ? monday(r.von) : '' }); b.innerHTML = terminFeld(r);
  },
  async go(ds) {
    if (ui.edit && ui.view === 'editor' && !await editVerlassen()) return;
    if (ds.view === 'case' && ui.view === 'device') { ui.devId = null; ui.ctab = 'dev'; } if (TABS[ds.view]) ui.search = ''; go(ds.view);
  },
  open(ds) { ui.caseId = ds.id; ui.search = ''; ui.filter = 'alle'; ui.selecting = false; ui.selected.clear(); ui.ctab = 'dev'; ui.rtab = 'bericht'; go('case'); },
  async delOld(ds) { if (!confirm('Testeinsatz aus Version 0.1 löschen?')) return; for (const p of await DB.all('photos')) if (p.caseId === ds.id) await DB.del('photos', p.id); await DB.del('cases', ds.id); cases = cases.filter(x => x.id !== ds.id); render(); },
  telDazu(ds, b) { const m = b.closest('.kt').lastElementChild; m.insertAdjacentHTML('beforebegin', mehrTel(ds.k)); m.previousElementSibling.querySelector('input').focus(); },
  telWeg(ds, b) { b.closest('.mehrtel').remove(); },
  pickArt(ds) { document.querySelectorAll('#nc-art .chip').forEach(b => b.classList.toggle('on', b.dataset.k === ds.k)); },
  // Ausgewählter Kunde gilt ganz: alle Felder kommen von ihm, auch leere
  pickKunde(ds) {
    const k = kundenListe().find(k => k.key === ds.k); if (!k) return; const set = (id, v) => { $('#nc-' + id).value = v || ''; };
    set('kunde', k.kunde); ['str', 'plz', 'ort'].forEach(f => set(f, k.adr?.[f])); set('land', k.land);
    KONTAKTE.forEach(([n]) => { $(`[data-kt=${n}]`).outerHTML = kontaktFelder(n, k[n]); }); $('#nc-kunde').blur(); kundenZu();
  },
  newCase(ds) { const k = ds.k && kundenListe().find(k => k.key === ds.k); ui.prefill = k ? { kunde: k.kunde, land: k.land, adr: k.adr, kontakt: k.kontakt, resp: k.resp } : null; go('newcase'); },
  async createCase() {
    const f = readForm(); if (parentFehlt(f)) return;
    const c = { v: 2, id: uid(), createdAt: Date.now(), ...f, checklist: clone({ ...CHECKLIST, logo: undefined, en: undefined }), times: {}, zustand: { vorher: {}, nachher: {} }, devices: [], ue: {}, closed: null, korrekturen: [], intervals: loadIntervals(f.kunde, f.art) };
    cases.push(c); await save(c, true); ui.caseId = c.id; ui.search = ''; ui.filter = 'alle'; ui.ctab = 'dev'; go('case');
  },
  async saveCase() {
    const c = cur(), f = readForm(), artNeu = f.art !== c.art; if (c.parent && parentFehlt(f)) return;
    if (artNeu && c.devices.some(d => devStarted(c, d))) {
      const r = await modal(L`<h2>Einsatzart ändern?</h2><div>Es gibt schon bearbeitete Geräte. „${ARTEN[f.art].name}“ hat andere Prüfschritte: Gleiche Schritte bleiben erledigt, neue kommen offen dazu, weggefallene stehen nicht mehr im Bericht. Wechselst du zurück, sind sie wieder da.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Ändern</button></div>`);
      if (!r) return;
    }
    if ((f.kunde && !c.kunde) || (f.art === 'w') !== (c.art === 'w')) c.intervals = loadIntervals(f.kunde, f.art);
    if (f.art === 'pmi') c.checklist.pmi ||= clone(CHECKLIST.pmi || []);
    if (artNeu) { delete c.ue.doneAt; delete c.ue.ersatzArt; c.devices.forEach(d => delete d.pass); }
    if (c.parent) c.devices.forEach(d => { if (d.child === c.parent) d.child = f.parent; });
    Object.assign(c, f); delete c.adresse; delete c.ap;
    c.devices.forEach(d => { if (d.interval) saveIntervals(c, d); });
    await save(c, true); go('case'); toast('Gespeichert');
  },
  zMonat(ds) { const d = dayOf((ui.zMonat || today().slice(0, 7)) + '-01'); d.setMonth(d.getMonth() + +ds.n); ui.zMonat = iso(d).slice(0, 7); render(); },
  openZeiten(ds) { ui.caseId = ds.id; go('reise'); },
  async evAdd(ds) {
    // Heute: ein Tipp stempelt sofort. Andere Tage und „Anderes“: Uhrzeit abfragen.
    if (ds.a && ds.d === today() && !ds.nach) {
      const t = fmtT(Date.now()); let out = evNeu(ds.a, t);
      if (MIT_FELDER.includes(ds.a)) {
        const r = await modal(L`<h2>${esc(EV[ds.a][0])} · ${t} Uhr</h2><div class="small muted">Womit geht's los?</div>
          <div class="stack">${Object.entries(MIT).map(([k, [n]]) => L`<button class="btn ${k === mitZuletzt(cur()) ? 'pri' : 'sec'}" data-m="${k}">${n}</button>`).join('')}</div>
          <button class="btn sec" data-m="cancel">Abbrechen</button>`);
        if (!r) return; out = mitSetzen(out, r.action);
      }
      evPush(cur(), ds.d, out); saveReise(); render(); return;
    }
    const r = await evModal(`${ds.a ? esc(feldOf(ds.a).n) : 'Eintrag'} · ${wtag(ds.d)} ${dm(ds.d)}`, { a: ds.a || 'frei', t: ds.d === today() && !ds.nach ? fmtT(Date.now()) : '' }, !!ds.a);
    if (r) { evPush(cur(), ds.d, r); saveReise(); render(); }
  },
  // Hinweis „… fehlt“ ist unbegründet: an dieser Stelle nicht mehr fragen
  evPasst(ds) { const e = cur().reise.tage[ds.d]?.e.find(x => x.id === ds.id); if (e) { e.ok = true; saveReise(); render(); } },
  // Fertige frühere Tage bleiben kurz; erst beim Nachtragen klappen alle Felder auf
  zAuf(ds) { ui.zAuf = ds.d; render(); },
  updateSuchen() { updateSuchen(); },
  demoEnde() { return demoEnde(); },
  sprache(ds) { LANG = settings.lang = ds.k; SP.setItem('sn-settings', JSON.stringify(settings)); document.documentElement.lang = LANG; render(); },
  repSprache(ds) { cur().repLang = ds.k; save(); render(); },
  neuStarten() { neuStarten(); },
  async evEdit(ds) {
    const c = cur(), tag = c.reise.tage[ds.d], e = tag.e.find(x => x.id === ds.id); if (!e) return;
    const r = await evModal(L`Eintrag ändern · ${wtag(ds.d)} ${dm(ds.d)}`, e, false, true); if (!r) return;
    tag.e = tag.e.filter(x => x !== e); if (r !== 'del') tag.e.push({ ...r, id: e.id });
    if (!tag.e.length) delete c.reise.tage[ds.d];
    saveReise(); render();
  },
  ueber(ds) {
    const T = cur().reise.tage, n = addDays(ds.d, 1);
    if (T[ds.d].ueber) delete T[ds.d].ueber; else { T[ds.d].ueber = true; T[n] = T[n] || { e: [] }; }
    saveReise(); render();
  },
  // Zeile im Überblick: zur Tageskarte springen; Tag ohne Einträge → gleich anlegen
  zuTag(ds) {
    const k = document.querySelector(`[data-karte="${ds.tag}"]`), p = k?.closest('.pg'); if (!k) return ACT.tagAdd({ tag: ds.tag });
    p.scrollTop += k.getBoundingClientRect().top - p.getBoundingClientRect().top; k.classList.remove('blink'); void k.offsetWidth; k.classList.add('blink');
  },
  async tagAdd(ds) {
    const r = await modal(L`<h2>Anderer Tag</h2><label class="field">Datum<input class="inp" type="date" name="d" value="${ds?.tag || addDays(today(), -1)}"></label>
      <label class="field">Erster Eintrag<select class="inp" name="a">${evOpts(felder()[0]?.id || 'frei')}</select></label><label class="field">Uhrzeit<input class="inp" type="time" name="t"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="d,t">Hinzufügen</button></div>`);
    if (r) { evPush(cur(), r.d, evNeu(r.a, r.t.slice(0, 5))); saveReise(); render(); }
  },
  // Typ übernehmen und gleich weiter zur Seriennummer
  pickTyp(ds) { const sn = $('#modal [name=sn]'); $('#nd-typ').value = ds.k; typFeld($('#nd-typ')); kundenZu(); if (!sn.value) sn.focus(); else $('#nd-typ').blur(); },
  pickCase(ds) { document.querySelectorAll('#nd-case .chip').forEach(b => b.classList.toggle('on', b.dataset.k === ds.k)); $('#nd-child').hidden = ds.k === 'parent'; },
  async addDev() {
    const c = cur();
    // Zu einem Case gehört genau ein Gerät: Die Frage kommt, solange der Parent-Case noch keins hat
    const frei = !!c.parent && !c.devices.some(d => gross(d.child) === gross(c.parent));
    const frage = modal(L`<h2>Gerät hinzufügen</h2>
      <label class="field kwahl">Gerätetyp<input class="inp" id="nd-typ" ${GROSS} name="typ" placeholder="z. B. SPARK 6030 HF"></label>
      <label class="field">Seriennummer (Pflicht)<input class="inp" ${GROSS} inputmode="numeric" name="sn" placeholder="z. B. SN-2168-0094 oder 7533/1845-0611"></label>
      <div class="chips ins">${['SN-', '-', '/'].map(x => L`<button class="chip" type="button" data-ins="${x}" data-ziel="sn">${x}</button>`).join('')}</div>
      ${frei ? L`<div class="field">Mit Parent-Case ${esc(c.parent)} verknüpfen?<div class="chips" id="nd-case"><button class="chip on" data-act="pickCase" data-k="parent">Ja, verknüpfen</button><button class="chip" data-act="pickCase" data-k="child">Nein</button></div></div>` : ''}
      <label class="field" id="nd-child" ${frei ? 'hidden' : ''}>Child-Case (optional)<input class="inp" ${CASFELD} name="child" value="${CAS}"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="sn">Hinzufügen</button></div>`);
    $('#modal').insertAdjacentHTML('beforeend', '<div class="kliste fest" id="nd-typen" hidden></div>');
    const r = await frage;
    if (!r) return; const child = frei && $('#nd-case .on').dataset.k === 'parent' ? c.parent : casNr(r.child);
    const sn = gross(r.sn);
    if (!SN_RE.test(sn) && !confirm(L`„${sn}“ passt zu keinem bekannten Seriennummer-Format (SN-2042-0091 oder 13053/580-0211). Trotzdem übernehmen?`)) return;
    if (c.devices.some(d => gross(d.sn) === sn)) { toast('Seriennummer gibt es schon'); return; }
    c.devices.push(newDevice(c, sn, typText(r.typ), child)); save(); render();
  },
  filter(ds) { ui.filter = ds.f; render(); },
  group(ds) { ui.group = ds.g; render(); },
  delDev() { return delDevices([curDev()]); },
  delDevs() { return delDevices(cur().devices.filter(d => ui.selected.has(d.id))); },
  async bulkLinie() {
    const c = cur(); const lines = [...new Set(c.devices.map(d => d.linie).filter(Boolean))];
    const r = await modal(L`<h2>Linie für ${ui.selected.size} Gerät(e)</h2><label class="field">Linie<input class="inp" name="name" list="linien" value="${esc(c.lastLinie || tr('Linie ') + (lines.length + 1))}"><datalist id="linien">${lines.map(l => L`<option value="${esc(l)}">`).join('')}</datalist></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="name">Zuweisen</button></div>`);
    if (!r) return; c.devices.forEach(d => { if (ui.selected.has(d.id)) d.linie = r.name.trim(); }); c.lastLinie = r.name.trim();
    ui.selecting = false; ui.selected.clear(); save(); render();
  },
  // „Keine Linie“ setzt '' (nicht undefined), damit beim Öffnen nicht wieder automatisch die letzte Linie eingetragen wird
  setLinie(ds) { const c = cur(), d = curDev(); d.linie = ds.v; if (ds.v) c.lastLinie = ds.v; save(); render(); },
  async editLinie() {
    const c = cur(), alt = curDev().linie, n = c.devices.filter(x => x.linie === alt).length;
    const r = await modal(L`<h2>Linie bearbeiten</h2><label class="field">Name<input class="inp" name="name" value="${esc(alt)}" autocomplete="off"></label>
      <div class="small muted">Betrifft ${nOf(n, 'Gerät', 'Geräte')}. Gibt es den neuen Namen schon, werden die Linien zusammengelegt.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="name">Speichern</button></div>
      <button class="btn sec bad-l" data-m="del">Linie löschen</button>`);
    if (!r) return; const neu = r.action === 'del' ? '' : r.name.trim();
    c.devices.forEach(x => { if (x.linie === alt) x.linie = neu; });
    if (c.lastLinie === alt) c.lastLinie = neu || undefined;
    await save(); render(); toast(neu ? 'Linie umbenannt' : L`„${alt}“ gelöscht, ${nOf(n, 'Gerät', 'Geräte')} ohne Linie`);
  },
  async newLinie() {
    const c = cur(); const n = new Set(c.devices.map(d => d.linie).filter(Boolean)).size + 1;
    const r = await modal(L`<h2>Neue Linie</h2><label class="field">Name<input class="inp" name="name" value="Linie ${n}"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="name">Übernehmen</button></div>`);
    if (!r) return; ACT.setLinie({ v: r.name.trim() });
  },
  selMode() { ui.selecting = !ui.selecting; ui.selected.clear(); render(); },
  sel(ds) { ui.selected.has(ds.id) ? ui.selected.delete(ds.id) : ui.selected.add(ds.id); render(); },
  // Nochmal tippen = keine; einzelne lassen sich danach an- und abwählen
  selAll() { const l = alleWahl(cur()), an = l.length && l.every(d => ui.selected.has(d.id)); ui.selected.clear(); if (!an) l.forEach(d => ui.selected.add(d.id)); render(); },
  // Ergebnis direkt setzen: Bestanden = ein Tipp und fertig, sonst weiter zu Grund, Notiz und Foto
  direkt(ds) {
    const c = cur(), d = c.devices.find(x => x.id === ds.id), neu = !d.direkt; if (c.closed?.at) return;
    d.direkt = { ...(ds.st === 'ok' ? {} : d.direkt), st: ds.st, at: fertigAt(d) };
    if (ds.st === 'ok') { if (neu && ui.search) { ui.search = ''; toast(L`${d.sn} bestanden`); } }
    else if (neu) { save(); ACT.openDev(ds); return; }
    save(); render();
  },
  direktGrund(ds) { const e = curDev().direkt; e.reason = e.reason === ds.v ? '' : ds.v; save(); render(); },
  async direktWeg(ds) {
    const c = cur(), d = c.devices.find(x => x.id === ds.id); if (!d.direkt) return;
    const r = await modal(L`<h2>Ergebnis zurücknehmen?</h2><div><b>${esc(d.sn)}</b> ist danach wieder offen.${d.direkt.reason || d.direkt.note ? ' Grund und Notiz werden gelöscht, Fotos bleiben.' : ''}</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Zurücknehmen</button></div>`);
    if (!r) return;
    d.war = d.direkt.at; delete d.direkt; save(); if (ui.view === 'device') go('case'); else { render(); toast(L`${d.sn} ist wieder offen`); }
  },
  // Doch ausführlich dokumentieren: die Checkliste ersetzt das schnelle Ergebnis
  async direktListe(ds) {
    const c = cur(), d = c.devices.find(x => x.id === ds.id), e = d.direkt; if (!e) return;
    if ((e.st === 'ok' || e.reason || e.note) && !await modal(L`<h2>Checkliste ausfüllen?</h2><div>Das Ergebnis „${PILLE[e.st][2]}“ von <b>${esc(d.sn)}</b> entfällt, es kommt dann aus der Checkliste.${e.reason || e.note ? ' Grund und Notiz werden gelöscht, Fotos bleiben.' : ''}</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Zur Checkliste</button></div>`)) return;
    d.war = e.at; delete d.direkt; ui.dtab = 'check'; save(); render();
  },
  // Mehrere auf einmal: nur Geräte, die man direkt antippen darf. X-RAY, Centerwave, Preheater brauchen die Checkliste.
  async bulk() {
    const c = cur(), alle = c.devices.filter(d => ui.selected.has(d.id)), sel = alle.filter(d => schnellOffen(c, d)), rest = alle.length - sel.length;
    if (!sel.length) { toast('Geht nur bei offenen Geräten ohne Pflicht-Checkliste'); return; }
    const r = await modal(L`<h2>${nOf(sel.length, 'Gerät', 'Geräte')} auf „Bestanden“ setzen?</h2>${rest ? L`<div class="small muted">${nOf(rest, 'Gerät bleibt', 'Geräte bleiben')} außen vor: schon angefangen oder mit Pflicht-Checkliste.</div>` : ''}
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn ok" data-m="ok">Bestanden</button></div>`);
    if (!r) return; sel.forEach(d => { d.direkt = { st: 'ok', at: fertigAt(d) }; });
    ui.selecting = false; ui.selected.clear(); save(); render(); toast(L`${nOf(sel.length, 'Gerät', 'Geräte')} bestanden`);
  },
  // Schnelle Ergebnisse gesammelt zurücknehmen; ausgefüllte Checklisten bleiben
  async bulkWeg() {
    const c = cur(), alle = c.devices.filter(d => ui.selected.has(d.id)), sel = alle.filter(d => d.direkt), rest = alle.length - sel.length, text = sel.some(d => d.direkt.reason || d.direkt.note);
    if (!sel.length || c.closed?.at) return;
    const r = await modal(L`<h2>${nOf(sel.length, 'Ergebnis', 'Ergebnisse')} zurücknehmen?</h2><div>${sel.length === 1 ? L`<b>${esc(sel[0].sn)}</b> ist` : 'Die Geräte sind'} danach wieder offen.${text ? ' Gründe und Notizen werden gelöscht, Fotos bleiben.' : ''}</div>${rest ? L`<div class="small muted">${nOf(rest, 'Gerät bleibt', 'Geräte bleiben')} unverändert: noch offen oder mit Checkliste.</div>` : ''}
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Zurücknehmen</button></div>`);
    if (!r) return; sel.forEach(d => { d.war = d.direkt.at; delete d.direkt; });
    ui.selecting = false; ui.selected.clear(); save(); render(); toast(L`${nOf(sel.length, 'Gerät ist', 'Geräte sind')} wieder offen`);
  },
  openDev(ds) {
    const c = cur();
    if (ui.selecting) { ACT.sel(ds); return; }
    ui.devId = ds.id; const d = curDev(); if (d.linie === undefined && c.lastLinie && !c.closed?.at) { d.linie = c.lastLinie; save(); }
    ui.search = ''; ui.dtab = 'check'; ui.ce = 'desc'; go('device');
  },
  ans(ds) {
    const s = curStep(); if (!s) return; const a = stepAns();
    if (ds.f === 'st') {
      a.st = ds.v;
      if (ds.v === 'none') delete a.parts;
      if (ds.v === 'ok') { delete a.reason; delete a.note; if (!s.photo) { delete a.noPhoto; } }
      // OK ohne weitere Pflichtangaben → Schritt sofort abschließen (spart einen Tipper)
      if (ds.v === 'ok' && !stepMissing(s, a).length) { a.doneAt = fertigAt(a); save(); render(); return; }
    } else a[ds.f] = ds.v;
    save(); render();
  },
  doneStep() { const s = curStep(); const a = stepAns(); if (!s || stepMissing(s, a).length) return; a.doneAt = fertigAt(a); save(); render(); },
  allOk() {
    const c = cur(), d = curDev(); const now = Date.now(); let n = 0;
    for (const s of stepsFor(c, d)) {
      const a = d.ans[s.id] = d.ans[s.id] || {};
      if (a.doneAt) continue;
      if (s.type === 'parts') break;
      if (s.photo && (a.photos || []).length < s.photo && !(a.noPhoto?.on && (a.noPhoto.reason || '').trim())) break;
      a.st = 'ok'; a.doneAt = cur().wieder && a.war || now; n++;
    }
    save(); render(); if (n) toast(L`${n} Punkt(e) als OK abgeschlossen`);
  },
  partAdd(ds) { const a = stepAns(); a.parts = a.parts || []; teilDazu(a.parts, ds.v, ds.nr, ds.neu); a.st = 'ok'; save(); render(); },
  partQty(ds) { const a = stepAns(); const p = a.parts[+ds.i]; p.qty = Math.max(1, p.qty + +ds.d); save(); render(); },
  partDel(ds) { const a = stepAns(); a.parts.splice(+ds.i, 1); save(); render(); },
  undoStep(ds) { const d = curDev(), a = d.ans[ds.id]; a.war = a.doneAt; delete a.doneAt; delete d.pass; save(); render(); },
  pass(ds) { curDev().pass = ds.v; save(); render(); },
  ceAdd(ds) { const d = curDev(); d.ce = d.ce || {}; d.ce[ds.k] = d.ce[ds.k] ? d.ce[ds.k].replace(/\s*$/, '') + (/[.!?]$/.test(d.ce[ds.k].trim()) ? ' ' : '. ') + ds.v : ds.v; save(); render(); },
  async delPhoto(ds) {
    if (!confirm('Foto löschen?')) return;
    if (ds.ctx === 'edit') { const l = ui.edit.o.photos; l.splice(l.indexOf(ds.id), 1); ui.edit.dirty = true; render(); return; }   // endgültig erst beim Speichern
    const list = ctxObj(ds.ctx).photos; list.splice(list.indexOf(ds.id), 1); await DB.del('photos', ds.id); save(); render();
  },
  noPhoto(ds) { const o = ctxObj(ds.ctx); o.noPhoto = o.noPhoto?.on ? { on: false, reason: '' } : { on: true, reason: '' }; save(); render(); },
  goUe() { if (stage(cur()) < 3) return; go('ue'); },
  ueSchalter() { const c = cur(), an = uebAn(c); c.ueAn = !an; if (!an && !uebAn(c)) return go('ue'); save(); render(); },
  goSign() { if (stage(cur()) < 3) return; go('sign'); },
  ue(ds) { const u = cur().ue; u.test = testArt(u); u[ds.f] = ds.v; delete u.noPhoto; if (u.ersatzArt === KEIN_ERSATZ) delete u.ersatzArt; save(); render(); },
  ueDone() { const u = cur().ue; if (ueMissing(u).length) return; u.doneAt = Date.now(); delete u.sentence; u.sentence = ueSentence(cur()); u.sentL = LANG; cur().ueAn = true; save(); go('sign'); },
  async doClose() {
    const c = cur();
    // Die Firma kommt nicht aus der Excel-Liste: ohne Namen wäre der Bericht nach dem Abschluss nicht mehr zu retten
    if (!c.kunde) {
      const r = await modal(L`<h2>Firma fehlt noch</h2><div>Im Bericht stünde sonst kein Kunde.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Zurück</button><button class="btn pri" data-m="ok">Firma eintragen</button></div>`);
      if (r) go('edit'); return;
    }
    // Wieder geöffnet und an einem anderen Tag fertig: das Datum im Bericht darf nicht stillschweigend wandern
    const tag = c.wieder?.tag, spaeter = tag && fmtD(tag) !== fmtD(Date.now());
    const r = await modal(spaeter ? L`<h2>Welches Datum gilt im Bericht?</h2><div>Der Einsatz war am ${fmtD(tag)} schon abgeschlossen.</div>
      <div class="stack"><button class="btn ok" data-m="alt">Nur korrigiert, es bleibt beim ${fmtD(tag)}</button><button class="btn sec" data-m="ok">Heute weitergearbeitet, Ende ist ${fmtD(Date.now())}</button><button class="btn sec" data-m="cancel">Zurück</button></div>`
      : L`<h2>Einsatz abschließen?</h2><div>Danach kannst du den Bericht verschicken.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Zurück</button><button class="btn ok" data-m="ok">Abschließen</button></div>`);
    if (!r) return; const now = Date.now();
    c.ue.sentence = ueSentence(c); c.ue.sentL = LANG; c.closed = { at: now, tag: r.action === 'alt' ? tag : now }; await save(c, true); go('done');
  },
  async backup() {
    const end = busy('Sicherung wird erstellt …'); let b;
    try { b = await buildBackup(); } catch (e) { console.error(e); end(); alert(tr('Sicherung fehlgeschlagen: ') + tr(e.message)); return; }
    // Zweiter Tipp nötig: Safari öffnet das Teilen-Menü nur direkt nach einer Berührung
    const r = await modal(L`<h2>Sicherung ist bereit</h2><div>${nOf(b.cases, 'Einsatz', 'Einsätze')}, ${nOf(b.photos, 'Foto', 'Fotos')} · ${fmtMB(b.blob.size)}</div>
      ${b.missing ? L`<div class="lockinfo warnbox">${ICON.warn}<span>${nOf(b.missing, 'Foto fehlt', 'Fotos fehlen')} schon im Speicher des Geräts und ${b.missing === 1 ? 'ist' : 'sind'} nicht in der Sicherung.</span></div>` : ''}
      <div class="small muted">${ANDROID ? 'Die Datei landet in den Downloads. Leg danach eine Kopie auf einem zweiten Gerät ab.' : 'Gleich im Teilen-Menü: „In Dateien sichern“ oder per AirDrop auf den Mac. Erst danach gilt die Sicherung als gemacht.'}</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Datei speichern</button></div>`);
    const d = new Date(b.at), name = `ServiceNotes-Sicherung_${fmtD(b.at).split('.').reverse().join('-')}_${pad(d.getHours())}${pad(d.getMinutes())}.zip`;
    if (!r || !(await shareFile(b.blob, name, 'application/zip'))) { toast('Nicht gesichert'); return; }
    bk = { at: b.at, cases: b.cases, photos: b.photos, dirtySince: cases.some(c => stand(c) > b.at) ? Date.now() : null }; saveBk();
    render(); toast('Sicherung gemacht');
  },
  async pdf() { try { const blob = await inSprache(repLang(cur()), () => buildPdf(cur())); await shareFile(blob, pdfName(cur()), 'application/pdf'); } catch (e) { console.error(e); alert(tr('PDF-Fehler: ') + tr(e.message)); } },
  async csv() { if (!CSV_AN) return; const c = cur(); await shareFile(new Blob([buildCsv(c)], { type: 'text/csv' }), `CE_${(c.parent || 'Einsatz').replace(/[^\w-]/g, '_')}.csv`, 'text/csv'); },
  async copy(ds, b) {
    const txt = document.getElementById(ds.target)?.textContent || '';
    try { await navigator.clipboard.writeText(txt); b.innerHTML = ICON.check + tr(' Kopiert'); setTimeout(() => b.innerHTML = ICON.copy + tr(' Kopieren'), 1800); }
    catch { toast('Kopieren nicht möglich – Text lange antippen'); }
  },
  async reopen() {
    const c = cur(); if (!c.closed?.at) return;
    const r = await modal(L`<h2>Einsatz wieder öffnen?</h2><div>Er liegt dann wieder in der Übersicht und du kannst alles ändern. Danach schließt du ihn neu ab und bekommst einen neuen Bericht.</div><div class="small muted">Schon verschickte Berichte ändern sich nicht.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Zurück</button><button class="btn pri" data-m="ok">Wieder öffnen</button></div>`);
    if (!r) return; c.wieder = { at: c.closed.at, tag: c.closed.tag || c.closed.at }; c.closed = null;
    await save(c, true); ui.tab = 'home'; ui.ctab = 'dev'; go('case');
  },
  // Lange drücken auf einen Einsatz: Archivieren / Zurückholen (nur abgeschlossene) und Löschen
  async caseMenu(ds) {
    const c = cases.find(x => x.id === ds.id); if (!c) return; const fertig = !!c.closed?.at;
    const kopf = L`<b>${esc(c.kunde || c.parent || 'Kunde noch offen')}</b> · ${[ARTEN[c.art].name, fertig ? fmtD(c.closed.at) : c.von && terminTxt(c), c.parent].filter(Boolean).map(esc).join(' · ')}`;
    if (!fertig) {
      if (phase(c) !== 'run' || c.wieder) return ACT.delCase(ds);
      const r = await modal(L`<h2>Einsatz</h2><div>${kopf}</div>
        <div class="stack"><button class="btn pri" data-m="plan">Zurück auf Geplant</button><button class="btn sec bad-l" data-m="del">Löschen</button></div>
        <button class="btn sec" data-m="cancel">Abbrechen</button>`);
      return r && (r.action === 'plan' ? ACT.aufPlan(ds) : ACT.delCase(ds));
    }
    const r = await modal(L`<h2>Einsatz</h2><div>${kopf}</div>
      <div class="stack"><button class="btn pri" data-m="arch">${c.archiv ? 'Zurück zu Erledigt' : 'Archivieren'}</button><button class="btn sec bad-l" data-m="del">Löschen</button></div>
      <button class="btn sec" data-m="cancel">Abbrechen</button>`);
    if (!r) return;
    if (r.action === 'arch') { if (c.archiv) delete c.archiv; else c.archiv = { at: Date.now() }; await save(c, true); render(); toast(c.archiv ? 'Ins Archiv verschoben' : 'Zurück unter Erledigt'); return; }
    ACT.delCase(ds);
  },
  // Von „In Bearbeitung“ zurück auf geplant: Geräte, Linien und Kundendaten bleiben, alles Eingetragene geht nach Rückfrage weg
  async aufPlan(ds) {
    const c = cases.find(x => x.id === ds.id); if (!c || c.closed?.at) return;
    const n = c.devices.filter(d => devStarted(c, d) || d.photos?.length).length, zeiten = hasReise(c), fotos = photoRefs({ d: c.devices, z: c.zustand, u: c.ue }), ueb = Object.keys(c.ue || {}).length > 0;
    const weg = [n && L`Eintragungen bei ${nOf(n, 'Gerät', 'Geräten')}`, fotos.size && nOf(fotos.size, 'Foto', 'Fotos'), zeiten && tr('Gebuchte Zeiten'), ueb && tr('Übergabe')].filter(Boolean);
    if (weg.length && !await modal(L`<h2>Zurück auf Geplant?</h2><div>Hier ist noch etwas eingetragen. Das wird gelöscht:</div><ul class="weg">${weg.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="small muted">Geräteliste, Kunde und Termin bleiben.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Zurücksetzen</button></div>`)) return;
    if (!CHECKLIST.demo) c.checklist = clone({ ...CHECKLIST, logo: undefined, en: undefined });   // fängt neu an, also mit den aktuellen Checklisten
    c.devices = c.devices.map(d => ({ ...newDevice(c, d.sn, d.typ, d.child), id: d.id, ...('linie' in d ? { linie: d.linie } : {}) }));
    c.zustand = { vorher: {}, nachher: {} }; c.ue = {}; c.times = {}; delete c.ueAn; delete c.startedAt; delete c.reise;
    await save(c, true); for (const id of fotos) await DB.del('photos', id);
    render(); toast('Steht wieder unter Geplant');
  },
  async delCase(ds) {
    const c = cases.find(x => x.id === ds.id); if (!c) return; const fertig = !!c.closed?.at;
    const r = await modal(L`<h2>Einsatz löschen?</h2><div><b>${esc(c.kunde || c.parent || 'Kunde noch offen')}</b> · ${[ARTEN[c.art].name, c.von && terminTxt(c), c.parent, c.devices.length && nOf(c.devices.length, 'Gerät', 'Geräte')].filter(Boolean).map(esc).join(' · ')}</div>
      ${fertig ? '<div class="lockinfo warnbox">' + ICON.warn + L`<span>Der Einsatz ist <b>abgeschlossen</b>. Mit dem Löschen sind Bericht, Fotos und Nachweise weg. Für echte Einsätze besser archivieren.</span></div>` : ''}<div class="small muted">Wird mit allen Fotos endgültig von diesem ${hier()} gelöscht.${c.kunde ? ' Der Kunde bleibt.' : ''}</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Endgültig löschen</button></div>`);
    if (!r) return;
    for (const p of await DB.all('photos')) if (p.caseId === c.id) await DB.del('photos', p.id);
    kundeBehalten(c); await DB.del('cases', c.id); cases = cases.filter(x => x.id !== c.id); go(ui.tab);
  }
};

/* ------------------------------------------------------------ Eingaben */
function setBind(path, value, el) {
  const [root, ...rest] = path.split('.');
  if (root === 'set') { settings[rest[0]] = value; SP.setItem('sn-settings', JSON.stringify(settings)); return; }
  if (root === 'search') { ui.search = value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-bind=search]'); i.focus(); i.setSelectionRange(pos, pos); return; }
  if (root === 'edit') { ui.edit.o[rest[0]] = value; ui.edit.dirty = true; editBar(); return; }
  let obj = root === 'ce' ? (curDev().ce = curDev().ce || {}) : ctxObj(root);
  rest.slice(0, -1).forEach(k => obj = obj[k] = obj[k] || {});
  obj[rest[rest.length - 1]] = value; save();
  if (root === 'pmi') pmiGetippt(rest);
  if (root === 'rep' || root === 'pmi') { stempeln(cur(), curDev()); const b = document.querySelector('.bar'), c = cur(), d = curDev(); if (b && d) b.innerHTML = eigene_(c, d).foot(c, d); return; }
  if (['dev', 'ce'].includes(root) && ui.view === 'device' && curDev()?.direkt) { const b = document.querySelector('.bar'); if (b) b.innerHTML = direktFoot(cur(), curDev()); }
  if (root === 'ans') {
    const s = curStep(); if (!s) return; const miss = stepMissing(s, stepAns());
    const box = document.querySelector('.bar .missing'), btn = document.querySelector('[data-act=doneStep]');
    if (box) { box.className = 'missing grow ' + (miss.length ? '' : 'okk'); box.innerHTML = missHtml(miss); }
    if (btn) { btn.disabled = !!miss.length; btn.className = 'btn ' + (miss.length ? '' : 'ok'); btn.innerHTML = L`${miss.length ? ICON.lock : ICON.check} Schritt abschließen`; }
  }
  if (root === 'ue') {
    const u = cur().ue, miss = ueMissing(u); const h = $('#ue-hint'), b = $('#ue-btn'), q = $('#ue-sentence');
    if (q) q.textContent = `„${ueSentence(cur())}“`;
    if (h) { h.className = 'hint ' + (miss.length ? 'bad' : 'ok'); h.innerHTML = miss.length ? ICON.warn + ' ' + esc(tr(miss[0])) + (miss.length > 1 ? ` (+${miss.length - 1})` : '') : ICON.check + tr(' Alles vollständig'); }
    if (b) { b.disabled = !!miss.length; b.className = 'btn ' + (miss.length ? '' : 'ok'); }
  }
  if (root === 'vorher' || root === 'nachher') ui.keep = root;   // Karte bleibt stehen, solange getippt wird
}
// Lange drücken: data-hold nennt die Aktion. Der Klick beim Loslassen wird danach verschluckt, Wischen bricht ab.
let hold = null, gehalten = false;
const holdStop = () => { clearTimeout(hold?.t); hold = null; };
document.addEventListener('pointerdown', e => {
  holdStop(); gehalten = false; const b = e.target.closest('[data-hold]'); if (!b || e.button) return;
  hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = null; gehalten = true; ACT[b.dataset.hold]?.(b.dataset, b); }, 550) };
});
document.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) holdStop(); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, holdStop));
document.addEventListener('scroll', holdStop, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
// Einfüge-Knöpfe (z. B. „SN-“ beim Zahlenfeld): Fokus bleibt im Feld, Tastatur bleibt offen
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ins]'); if (!b) return; e.preventDefault();
  const i = b.closest('#modal, main')?.querySelector(`[name="${b.dataset.ziel}"]`); if (!i) return; const x = b.dataset.ins;
  if (x === 'SN-' && /^SN-/i.test(i.value)) { i.focus(); return; }
  const a = x === 'SN-' ? 0 : i.selectionStart ?? i.value.length, z = x === 'SN-' ? 0 : i.selectionEnd ?? a;
  i.value = i.value.slice(0, a) + x + i.value.slice(z); i.focus(); const p = a + x.length; i.setSelectionRange(p, p); i.dispatchEvent(new Event('input', { bubbles: true })); });
document.addEventListener('click', e => { if (gehalten) { gehalten = false; e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; e.preventDefault(); ACT[b.dataset.act]?.(b.dataset, b); });
// Vom Home-Bildschirm gestartet meldet iPadOS die Höhe ohne Statusleiste, unten bliebe ein leerer Streifen. Nur im Vollbild ausgleichen, nicht im kleinen Fenster.
function hoehe() {
  const a = Math.max(screen.width, screen.height), b = Math.min(screen.width, screen.height), h = innerWidth === a ? b : innerWidth === b ? a : 0;
  const st = document.documentElement.style, tippt = document.activeElement?.matches('input,textarea,select') && st.getPropertyValue('--app-h'); // offene Tastatur verkleinert die gemeldete Höhe
  if (navigator.standalone && h && (tippt || h - innerHeight < 60)) st.setProperty('--app-h', h + 'px'); else st.removeProperty('--app-h');
}
window.addEventListener('resize', hoehe); hoehe();
// Zurück-Taste bei Android: eine Seite zurück oder Fenster zu, statt die App zu verlassen. Erst auf der Übersicht geht sie raus
if (ANDROID) {
  const merken = () => { if (history.state !== 1) history.pushState(1, ''); };
  document.addEventListener('click', merken);
  window.addEventListener('popstate', () => {
    const m = $('#modal'), b = m.hidden ? $('.top .back') : m.querySelector('[data-m=cancel],[data-m=ok]');
    if (b) b.click(); else if (ui.view !== 'home') go('home'); else return;
    merken();
  });
}
// iPadOS schiebt die Seite für die Tastatur hoch: danach wieder an den Anfang
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input,textarea,select')) { window.scrollTo(0, 0); hoehe(); } }, 60));
document.addEventListener('input', e => { const el = e.target; if (el.dataset.bind) setBind(el.dataset.bind, el.value, el); });
document.addEventListener('change', async e => {
  const el = e.target;
  // Nach dem Tippen neu zeichnen, aber einen Tipp auf den nächsten Knopf vorher durchlassen
  if (/^(vorher|nachher|ce|pmi)\./.test(el.dataset.bind || '')) { const v = ui.view; setTimeout(() => { ui.keep = ''; if (ui.view === v && !document.activeElement?.matches('input,textarea')) render(); }, 250); return; }
  if (el.dataset.kunde !== undefined) {
    const t = kundenListe().filter(k => k.kunde.trim().toLowerCase() === el.value.trim().toLowerCase()), k = t[0]; if (t.length !== 1) return; el.value = k.kunde;   // mehrere Orte: nur über die Liste
    const set = (id, v) => { const i = $('#nc-' + id); if (v && !i.value.trim()) i.value = v; };
    ['str', 'plz', 'ort'].forEach(f => set(f, k.adr?.[f])); set('land', k.land); KONTAKTE.forEach(([n]) => { const b = $(`[data-kt=${n}]`); if (![...b.querySelectorAll('input')].some(i => i.value.trim())) b.outerHTML = kontaktFelder(n, k[n]); }); return;
  }
  if (el.dataset.iv !== undefined) {
    const c = cur(), d = curDev(); d.interval = +el.value; c.intervals = c.intervals || { def: 12, byFam: {} }; (c.intervals.bySn = c.intervals.bySn || {})[d.sn] = d.interval;
    saveIntervals(c, d); save(); render(); return;
  }
  if (el.dataset.photo === 'edit' && el.files?.[0]) {
    const e2 = ui.edit; try { const id = await addPhoto(el.files[0], e2.o.titel || e2.o.name || 'Foto', 'wissen'); (e2.o.photos ||= []).push(id); e2.neu.push(id); e2.dirty = true; render(); } catch (err) { alert(tr('Foto konnte nicht gespeichert werden: ') + err); }
    return;
  }
  if (el.dataset.photo && el.files?.[0]) {
    const ctx = el.dataset.photo, d = curDev();
    const label = ctx === 'dev' ? L`SN ${d?.sn || ''}` : ctx === 'ue' ? 'Übergabe' : ctx === 'vorher' ? 'Zustand vorher' : ctx === 'nachher' ? 'Zustand nachher' : L`SN ${d?.sn || ''}`;
    try { const id = await addPhoto(el.files[0], label); const o = ctxObj(ctx); (o.photos = o.photos || []).push(id); if (o.noPhoto) o.noPhoto.on = false; save(); render(); }
    catch (err) { alert(tr('Foto konnte nicht gespeichert werden: ') + err); }
  }
  if (el.dataset.import !== undefined && el.files?.[0]) {
    try {
      const res = await importCE(el.files[0]); const c = cur(); let added = 0;
      res.devices.forEach(r => { if (r.sn && !c.devices.some(d => d.sn === r.sn)) { c.devices.push(newDevice(c, r.sn, r.typ, r.child)); added++; } });
      save(); render();
      // Die App behält die Datei nicht; löschen kann sie nur Sven selbst in „Dateien“ (Web-Apps kommen ans Original nicht heran)
      await modal(L`<h2>${nOf(added, 'Gerät', 'Geräte')} geladen</h2><div>Die Datei <b>${esc(el.files[0].name)}</b> braucht die App nicht mehr. Wenn du sie nicht mehr brauchst, lösch sie in der App „Dateien“.</div>
        <button class="btn pri" data-m="ok">OK</button>`); el.value = '';
    } catch (err) { alert(tr('Import fehlgeschlagen: ') + tr(err.message)); }
  }
  if (el.dataset.restore !== undefined && el.files?.[0]) {
    let end = busy('Sicherung wird geprüft …');
    try {
      const b = await readBackup(el.files[0]), p = planRestore(b.j); end();
      const li = (n, t) => n ? L`<li>${t}</li>` : '';
      const r = await modal(L`<h2>Sicherung vom ${fmtDT(b.j.at)}</h2><ul style="margin:0;padding-left:20px">
        ${li(p.neu.length, L`${nOf(p.neu.length, 'Einsatz wird', 'Einsätze werden')} hinzugefügt`)}
        ${li(p.ersetzt.length, L`${nOf(p.ersetzt.length, 'Einsatz wird', 'Einsätze werden')} durch den neueren Stand ersetzt: ${p.ersetzt.map(c => esc(c.kunde || c.parent || 'ohne Namen')).join(', ')}`)}
        ${li(p.gleich.length, L`${nOf(p.gleich.length, 'Einsatz ist', 'Einsätze sind')} schon auf demselben Stand`)}
        ${li(p.behalten.length, L`${nOf(p.behalten.length, 'Einsatz bleibt', 'Einsätze bleiben')} wie auf dem Gerät (dort neuer)`)}
        ${li(p.kunden.length, L`${nOf(p.kunden.length, 'angelegter Kunde wird', 'angelegte Kunden werden')} übernommen`)}
        ${li(p.wissen.n, L`${nOf(p.wissen.n, 'Eintrag', 'Einträge')} aus Wissen und Werkzeug`)}
        ${li(p.photos.length, L`${nOf(p.photos.length, 'Foto wird', 'Fotos werden')} übernommen`)}</ul>
        <div class="small muted">Es wird nichts gelöscht.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Einspielen</button></div>`);
      if (r) { end = busy('Sicherung wird eingespielt …'); const miss = await applyRestore(b, p); end(); toast(miss ? L`Eingespielt, aber ${nOf(miss, 'Foto fehlte', 'Fotos fehlten')} in der Datei` : 'Sicherung eingespielt'); }
    } catch (err) { end(); alert(tr('Sicherung nicht eingespielt: ') + tr(err.message)); }
    render();
  }
  if (el.dataset.checklist !== undefined && el.files?.[0]) {
    try {
      const datei = el.files[0]; el.value = '';   // sonst löst dieselbe Datei nach „Abbrechen“ nichts mehr aus
      const j = JSON.parse(await datei.text());
      if (j.format === 'servicenotes-demo') return await demoLaden(j);
      if (j.format !== 'servicenotes-checklisten' || !j.fallback?.steps) throw new Error('Das ist keine ServiceNotes-Checklisten-Datei.');
      j.importedAt = Date.now(); if (IN_DEMO) return await demoEnde(j);
      SP.setItem('sn-checklist', JSON.stringify(j)); CHECKLIST = j; woerter(j.en); render();
      toast(L`Checklisten „${j.name}“ importiert. Gilt für neue Einsätze.`);
    } catch (err) { alert(tr('Checklisten-Import fehlgeschlagen: ') + tr(err.message)); }
  }
});

/* ------------------------------------------------------------ CE-Import (Excel/CSV) */
async function readTable(file) {
  if (/\.csv$/i.test(file.name)) {
    const txt = await file.text(); const first = txt.split('\n')[0]; const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    return txt.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(x => x.replace(/^"|"$/g, '').trim()));
  }
  const zip = await JSZip.loadAsync(file);
  // Direkt aus CE heißen die Elemente „x:row“ statt „row“, und das erste Blatt in der Datei ist ein verstecktes: Namen ohne Vorsilbe suchen, Blatt über die Arbeitsmappe bestimmen
  const X = async n => zip.file(n) ? new DOMParser().parseFromString((await zip.file(n).async('string')).replace(/^\uFEFF/, ''), 'application/xml') : null;
  const T = (el, n) => el ? [...el.getElementsByTagNameNS('*', n)] : [];
  const ss = T(await X('xl/sharedStrings.xml'), 'si').map(si => T(si, 't').map(t => t.textContent).join(''));
  const blatt = T(await X('xl/workbook.xml'), 'sheet').find(b => !/hidden/i.test(b.getAttribute('state') || ''));
  const id = blatt && [...blatt.attributes].find(a => a.localName === 'id')?.value;
  const ziel = id && T(await X('xl/_rels/workbook.xml.rels'), 'Relationship').find(x => x.getAttribute('Id') === id)?.getAttribute('Target');
  const pfad = ziel && (ziel[0] === '/' ? ziel.slice(1) : 'xl/' + ziel);
  const sheet = pfad && zip.file(pfad) ? pfad : Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d*\.xml$/.test(n)).sort()[0];
  const doc = await X(sheet);
  return T(doc, 'row').map(row => {
    const out = [];
    T(row, 'c').forEach(cell => {
      const ref = cell.getAttribute('r') || ''; const col = ref.replace(/\d/g, '').split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const v = T(cell, 'v')[0]?.textContent ?? T(cell, 't').map(t => t.textContent).join('');
      out[col] = cell.getAttribute('t') === 's' ? ss[+v] : v;
    });
    return Array.from(out, x => (x ?? '').toString().trim());
  });
}
async function importCE(file) {
  const t = await readTable(file); if (!t.length) throw new Error('Datei ist leer');
  const H = t[0].map(h => h.toLowerCase().trim());
  const col = f => H.findIndex(f);
  const iDev = col(h => h === 'device' || h.startsWith('device')), iSn = col(h => h.includes('serial')),
    iCase = col(h => h === 'case number' || h.includes('case number'));
  if (iDev < 0 && iSn < 0) throw new Error('Spalten „Device“ / „Serial No.“ nicht gefunden. Ist das ein CE-Export?');
  const devices = [];
  t.slice(1).forEach(r => {
    let devTxt = (r[iDev] || '').replace(/^messkopf\s+/i, '').replace(/\s+/g, ' ').trim(); let sn = (iSn >= 0 ? r[iSn] : '') || '';
    if (!sn) { const m = devTxt.match(SN_RE); if (m) sn = m[1]; }
    if (!sn) return;
    let typ = devTxt; if (typ.toUpperCase().endsWith(sn.toUpperCase())) typ = typ.slice(0, typ.length - sn.length).trim();
    devices.push({ sn: sn.trim(), typ: typName(typ), child: iCase >= 0 ? r[iCase] || '' : '' });
  });
  return { devices };
}

/* ------------------------------------------------------------ Teilen */
// Nur die Datei teilen, ohne `title`: iPadOS legt den Titel sonst beim Sichern als zusätzliche Textdatei ab
async function shareFile(blob, name, type) {
  const file = new File([blob], name, { type });
  // Android teilt keine ZIP-Dateien: dort gleich in die Downloads
  if (!(ANDROID && type === 'application/zip') && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return true;
}
const pdfName = c => `ServiceNotes_${(c.parent || c.kunde || 'Einsatz').replace(/[^\wäöüÄÖÜß-]/g, '_')}_${fmtD(startOf(c) || c.createdAt).split('.').reverse().join('-')}.pdf`;
function buildCsv(c) {
  const rows = [['Case', 'Seriennummer', 'Typ', 'Ergebnis', 'Flow', 'Description of Problem', 'Cause of Problem', 'Solution of Problem', 'Ersatz-/Wartungsteile'].map(tr)];
  c.devices.forEach(d => rows.push([d.child, d.sn, d.typ, tr(STATUS[devStatus(c, d)][0]), flowOf(c, d), d.ce?.desc || '', d.ce?.cause || '', d.ce?.sol || '', partsTxt(partsOf(c, d).map(p => p.nr ? { ...p, name: `${tr(p.name)} (${p.nr})` } : p))]));
  return '\uFEFF' + rows.map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

/* ------------------------------------------------------------ PDF (Design D: Deckblatt + Linien, Liste, Gerätekarten) */
async function docId(c) {
  const { reise, reiseAt, pack, ...rest } = c;   // Reisezeiten und Packliste gehören nicht zum Bericht
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rest)));
  return [...new Uint8Array(h)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-');
}
const W1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const pdfTxt = s => String(tr(s) ?? '').replace(/→/g, '->').replace(/[✓✔]/g, 'OK').replace(/×/g, 'x').replace(/≥/g, '>=').replace(/[\u2009\u202F]/g, ' ').split('').map(ch => (ch.charCodeAt(0) < 256 || W1252.includes(ch)) ? ch : '?').join('');
const isIssue = a => a?.st === 'nok' || a?.noPhoto?.on;
function devPhotos(c, d) {
  const st = stepsFor(c, d); const issue = [], routine = [];
  st.forEach(s => { const a = d.ans[s.id]; (a?.photos || []).forEach(p => (isIssue(a) ? issue : routine).push(p)); });
  return [...issue, ...routine, ...(istRep(c, d) ? d.rep?.photos || [] : []), ...(d.photos || [])];
}
function devFinding(c, d) {
  if (eigene_(c, d)) return eigene_(c, d).finding(c, d);
  if (d.direkt) {
    const { reason, note } = d.direkt, rec = reason && stepsFor(c, d).find(s => s.rec?.[reason])?.rec[reason];
    return [[tr(reason), (note || '').trim()].filter(Boolean).join(' – '), rec && tr('Empfehlung: ') + tr(rec).replace(/\.$/, '')].filter(Boolean).join('. ');
  }
  const parts = stepsFor(c, d).filter(s => d.ans[s.id]?.st === 'nok').map(s => { const a = d.ans[s.id]; const rec = a.reason && s.rec?.[a.reason]; return `${tr(s.q).split(' (')[0]}: ${[tr(a.reason), a.note].filter(Boolean).join(' – ') || tr('nicht OK')}${rec ? tr('. Empfehlung: ') + tr(rec).replace(/\.$/, '') : ''}`; });
  stepsFor(c, d).filter(s => d.ans[s.id]?.noPhoto?.on && d.ans[s.id].noPhoto.reason !== 'Sammel-Abschluss').forEach(s => parts.push(L`Kein Foto bei „${s.q}“ (${d.ans[s.id].noPhoto.reason})`));
  return parts.join('. ');
}
// Kurz halten lohnt erst bei vielen Geräten: bei kleinen Einsätzen bekommt jedes Gerät seine Karte
const kleinerEinsatz = c => c.devices.length <= 5;
const snTxt = d => /^SN/i.test(d.sn || '') ? d.sn : L`SN ${d.sn || '–'}`;
const needsBigCard = (c, d) => kleinerEinsatz(c) || devStatus(c, d) !== 'ok' || (mitFam(c) && famObj(c, d.fam)?.detail) || !mitFam(c);

async function buildPdf(c) {
  if (c.art === 'pmi') return buildPmiPdf(c);
  const pass1 = await renderPdf(c, null);          // Probelauf: ermittelt die Seitenzahlen der Gerätekarten
  return renderPdf(c, pass1.pageOf);
}
// Sprache des Berichts: am Einsatz gewählt, sonst wie die App
const repLang = c => c.repLang || LANG;

async function renderPdf(c, pageRef) {
  const dry = !pageRef;
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(`${ARTEN[c.art].name} ${c.kunde || ''} ${c.parent || ''}`); doc.setCreator(tr('ServiceNotes ') + APP_VERSION); doc.setProducer('ServiceNotes');
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4 = [595.28, 841.89], M = 40, CW = A4[0] - 2 * M, BOT = 46;
  const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const C = { k: hex('#111111'), y: hex('#FAB600'), g: hex('#565656'), l: hex('#E2E2E2'), s: hex('#F4F4F4'), red: hex('#C8102E'), w: hex('#FFFFFF'), mid: hex('#CFCFCF'), ph: hex('#D9D9D9') };
  const STC = { ok: C.k, note: C.y, fail: C.red };
  const rep = c.art === 'rep', STL = rep ? REP_STATUS : { ok: 'Bestanden', note: 'Bestanden mit Hinweis', fail: 'Nicht bestanden' };
  const pageOf = {}; let page, y;
  const dates = [...new Set([...(c.startedAt ? [c.startedAt] : [c.createdAt, tv(c.times.ankunft)]), c.closed?.tag || c.closed?.at].filter(Boolean).map(fmtD))];
  const dateStr = dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : dates[0];
  const brand = (settings.firma || 'SIKORA').toUpperCase().replace(/\s+(GMBH|AG|KG)\b.*$/, '');   // im Kopf ohne Rechtsform

  const T = (s, x, yy, o = {}) => { const font = o.b ? FB : F, size = o.s || 9; let t = pdfTxt(s);
    if (o.max) while (t.length > 1 && font.widthOfTextAtSize(t, size) > o.max) t = t.slice(0, -2) + '…';
    const w = font.widthOfTextAtSize(t, size); const xx = o.right ? x - w : o.center ? x - w / 2 : x;
    page.drawText(t, { x: xx, y: yy, size, font, color: o.c || C.k }); return w; };
  const wrap = (s, font, size, w) => { const out = []; pdfTxt(s).split('\n').forEach(par => { let line = ''; par.split(' ').forEach(word => { const t = line ? line + ' ' + word : word; if (font.widthOfTextAtSize(t, size) <= w) line = t; else { if (line) out.push(line); line = word; } }); out.push(line); }); return out; };
  const R = (x, yy, w, h, color, border) => page.drawRectangle({ x, y: yy, width: w, height: h, color, borderColor: border, borderWidth: border ? 1.2 : 0 });
  const icon = (kind, x, yy, s = 9) => {
    if (kind === 'note') { page.drawSvgPath(`M ${s / 2} 0 L ${s} ${s} L 0 ${s} Z`, { x, y: yy + s, color: C.y }); R(x + s / 2 - 0.6, yy + s * 0.32, 1.2, s * 0.38, C.k); R(x + s / 2 - 0.6, yy + s * 0.12, 1.2, 1.2, C.k); return; }
    R(x, yy, s, s, kind === 'fail' ? C.red : C.k);
    const lw = Math.max(1, s * 0.14);
    if (kind === 'fail') { page.drawLine({ start: { x: x + s * .27, y: yy + s * .27 }, end: { x: x + s * .73, y: yy + s * .73 }, thickness: lw, color: C.w }); page.drawLine({ start: { x: x + s * .27, y: yy + s * .73 }, end: { x: x + s * .73, y: yy + s * .27 }, thickness: lw, color: C.w }); }
    else { page.drawLine({ start: { x: x + s * .22, y: yy + s * .52 }, end: { x: x + s * .42, y: yy + s * .3 }, thickness: lw, color: C.w }); page.drawLine({ start: { x: x + s * .42, y: yy + s * .3 }, end: { x: x + s * .8, y: yy + s * .74 }, thickness: lw, color: C.w }); }
  };
  const newPage = sub => {
    page = doc.addPage(A4); y = A4[1] - 30;
    T(brand, M, y - 14, { b: true, s: 15 }); const bw = FB.widthOfTextAtSize(pdfTxt(brand), 15);
    T(sub, M + bw + 14, y - 13, { s: 9.5, c: C.g });
    T(L`Parent-Case ${c.parent || '–'}`, A4[0] - M, y - 6, { right: true, s: 8.5, b: true }); T(dateStr, A4[0] - M, y - 17, { right: true, s: 8.5, c: C.g });
    y -= 28; R(0, y - 3, A4[0], 3, C.y); y -= 22;
  };
  const ensure = (h, sub) => { if (y - h < BOT) { newPage(sub); return true; } return false; };
  const imgCache = new Map(); let allPhotos = null;
  const getImg = async pid => { if (dry) return null; if (imgCache.has(pid)) return imgCache.get(pid); allPhotos = allPhotos || await DB.all('photos'); const p = allPhotos.find(x => x.id === pid); if (!p) return null;
    const im = await doc.embedJpg(new Uint8Array(await p.blob.arrayBuffer())); imgCache.set(pid, im); return im; };
  const { pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = PDFLib;
  const photoBox = async (pid, x, yy, w, h) => { R(x, yy, w, h, C.ph); const im = await getImg(pid); if (!im) return;
    const sc = Math.max(w / im.width, h / im.height);   // füllend zuschneiden
    page.pushOperators(pushGraphicsState(), rectangle(x, yy, w, h), clip(), endPath());
    page.drawImage(im, { x: x + (w - im.width * sc) / 2, y: yy + (h - im.height * sc) / 2, width: im.width * sc, height: im.height * sc });
    page.pushOperators(popGraphicsState()); };
  const badge = (st, xr, yy) => { const t = tr(STL[st]).toUpperCase(), w = FB.widthOfTextAtSize(t, 7.5) + 12; R(xr - w, yy, w, 14, STC[st]); T(t, xr - w + 6, yy + 4.2, { b: true, s: 7.5, c: st === 'note' ? C.k : C.w }); };
  const lineBar = (label, right) => { const w = FB.widthOfTextAtSize(pdfTxt(label), 9) + 14; R(M, y - 15, w, 15, C.k); T(label, M + 7, y - 11, { b: true, s: 9, c: C.y });
    R(M + w + 6, y - 8, CW - w - 6 - (right ? F.widthOfTextAtSize(right, 7.5) + 10 : 0), 1.2, C.l); if (right) T(right, A4[0] - M, y - 10.5, { right: true, s: 7.5, c: C.g }); y -= 23; };
  const sectionTitle = (t) => { T(t, M, y - 13, { b: true, s: 13 }); y -= 24; };

  const k = counts(c);
  // Reihenfolge im Bericht: immer Gerätetyp, dann Seriennummer. Die Linie ist freiwillig: nur eine Angabe am Gerät, gruppiert wird nie danach (Sven, 19.12.2026)
  const famPos = d => { const i = (c.checklist.families || []).findIndex(f => f.id === d.fam); return i < 0 ? 999 : i; };
  const nat = (a, b) => (a || '').localeCompare(b || '', 'de', { numeric: true });
  const devs = [...c.devices].sort((a, b) => famPos(a) - famPos(b) || nat(a.typ, b.typ) || nat(a.sn, b.sn));
  const hasLines = devs.some(d => d.linie);
  const groups = []; devs.forEach(d => { const g = (mitFam(c) && famObj(c, d.fam)?.name) || 'Geräte'; let e = groups.find(x => x.name === g); if (!e) groups.push(e = { name: g, devs: [] }); e.devs.push(d); });
  const ordered = groups.flatMap(g => g.devs); const num = new Map(ordered.map((d, i) => [d.id, String(i + 1).padStart(2, '0')]));
  const pRef = d => pageRef?.[d.id] || '';
  const SUB1 = ARTEN[c.art].bericht;

  /* ---------- Seite 1: Deckblatt */
  newPage(SUB1);
  T(ARTEN[c.art].name, M, y - 24, { b: true, s: 25 }); y -= 40;
  T([c.kunde, dateStr].filter(Boolean).join(' · '), M, y - 2, { s: 10.5, c: C.g }); y -= 26;
  const kp = [[devs.length, rep ? devs.length === 1 ? 'Gerät' : 'Geräte' : 'Geräte geprüft', null, C.k], [k.ok, rep ? STL.ok : 'Bestanden', 'ok', C.k], [k.note || 0, rep ? STL.note : 'Mit Hinweis', 'note', C.y], [k.fail || 0, rep ? STL.fail : 'Nicht bestanden', 'fail', C.red]];
  const kw = (CW - 3 * 16) / 4;
  kp.forEach(([n, l, ic, col], i) => { const x = M + i * (kw + 16); R(x, y - 3, kw, 3, col); T(String(n || 0), x, y - 30, { b: true, s: 24 }); if (ic) icon(ic, x, y - 45, 8); T(l, x + (ic ? 12 : 0), y - 44, { s: 8.5, c: C.g }); });
  y -= 62;
  // Infobox
  const u = c.ue || {}, ueAn = uebAn(c), sp = ueAn ? 3 : 2, colW = (CW - 20 - sp * 4) / sp;
  const zustandTxt = ['vorher', 'nachher'].filter(k => (c.zustand[k].photos || []).length).map(tr).join(' / '), zustandSatz = zustandTxt && L`Kundenzustand ${zustandTxt} dokumentiert`;
  const infoCols = [
    ['KUNDE', [[c.kunde || '–', true], ...addrLines(c).map(l => [l]), [c.land], ...(c.ap ? [[tr('Ansprechpartner: ') + c.ap]] : KONTAKTE.filter(([k]) => c[k]?.name).map(([k, l]) => [`${l}: ${c[k].name}`]))]],
    ['EINSATZ', [[ARTEN[c.art].name], [dateStr], [c.times.ende ? L`Ankunft ${fmtT(tv(c.times.ankunft))} · Ende ${fmtT(tv(c.times.ende))}` : ''], [tr('Techniker: ') + (settings.name || '–')], ...(ueAn ? [] : [[zustandSatz]])]],
    ...(!ueAn ? [] : [['ÜBERGABE', u.test ? [[{ prod: 'In laufender Produktion getestet', ohne: 'Ohne laufende Produktion getestet', gar: 'Kein Funktionstest möglich' }[u.test]],
      [u.test === 'ohne' && ersatzTxt(u)], [u.test === 'ohne' ? tr('Grund: ') + prodTxt(u) : u.test === 'gar' && tr('Grund: ') + funkTxt(u)], [zustandSatz]] : [[u.funk === 'ja' ? 'Funktionstest durchgeführt' : tr('Kein Funktionstest: ') + funkTxt(u)], [u.prod === 'ja' ? 'Test unter Produktionsbedingungen: Ja' : 'Test unter Produktionsbedingungen: Nein'], ...(u.prod === 'nein' ? [[tr('Grund: ') + (u.prodReason === 'Sonstiges' ? u.prodText : u.prodReason)], [ersatzTxt(u) === KEIN_ERSATZ ? KEIN_ERSATZ : ersatzTxt(u) && tr('Ersatzweise: ') + ersatzTxt(u)]] : []), [zustandSatz]]]])];
  const infoLines = infoCols.map(([, ls]) => ls.filter(l => l[0]).flatMap(([t, b]) => wrap(t, b ? FB : F, b ? 10.5 : 8.5, colW).map(w => [w, b])));
  const ih = 30 + Math.max(...infoLines.map(l => l.length)) * 12.5;
  R(M, y - ih, CW, ih, C.s);
  infoCols.forEach(([h], i) => { const x = M + 12 + i * (colW + 4); T(h, x, y - 17, { b: true, s: 7, c: C.g }); infoLines[i].forEach(([t, b], j) => T(t, x, y - 31 - j * 12.5, { b, s: b ? 10.5 : 8.5 })); });
  y -= ih + 20;
  // Eine Zeile pro Gerätetyp, Auffälliges direkt sichtbar
  sectionTitle('Ihre Geräte');
  for (const g of groups) {
    const cnt = { ok: 0, note: 0, fail: 0 }; g.devs.forEach(d => cnt[devStatus(c, d)]++);
    const probs = g.devs.filter(d => devStatus(c, d) !== 'ok');
    const pl = probs.map(d => [devStatus(c, d), `${d.typ} · ${snTxt(d)}`, pRef(d)]);
    const h = 26 + pl.length * 13;
    ensure(h + 4, SUB1);
    const worst = cnt.fail ? 'fail' : cnt.note ? 'note' : 'ok';
    R(M, y - h, CW, h, C.s); R(M, y - h, 4, h, STC[worst]);
    T(g.name, M + 12, y - 16, { b: true, s: FB.widthOfTextAtSize(pdfTxt(g.name), 10.5) > 112 ? 9 : 10.5, max: 114 });
    T(nOf(g.devs.length, 'Gerät', 'Geräte'), M + 130, y - 16, { s: 9, c: C.g });
    let x = M + 200; icon('ok', x, y - 17, 8.5); x += 13; x += T(`${cnt.ok} ${tr(rep ? 'läuft wieder' : 'bestanden')}`, x, y - 16, { s: 9 }) + 14;
    if (cnt.note) { icon('note', x, y - 17, 8.5); x += 13; x += T(`${cnt.note} ${tr(rep ? 'eingeschränkt' : 'mit Hinweis')}`, x, y - 16, { s: 9 }) + 14; }
    if (cnt.fail) { icon('fail', x, y - 17, 8.5); x += 13; T(`${cnt.fail} ${tr(rep ? 'nicht behoben' : 'nicht bestanden')}`, x, y - 16, { s: 9, b: true, c: C.red }); }
    if (!probs.length) T('Alles in Ordnung', A4[0] - M - 10, y - 16, { right: true, s: 8.5, c: C.g });
    pl.forEach(([st, t, ref], i) => { const yy = y - 30 - i * 13; T('->', M + 130, yy, { s: 8, c: C.g }); T(t, M + 146, yy, { s: 8.5, b: true, c: st === 'fail' ? C.red : C.k, max: CW - 200 }); if (ref) T(L`Details S. ${ref}`, A4[0] - M - 10, yy, { right: true, s: 8, c: C.g }); });
    y -= h + 4;
  }
  // Nächste Prüfung zusammengefasst
  const due = new Map(), heil = devs.filter(d => devStatus(c, d) !== 'fail'); heil.forEach(d => { const n = nextDue(c, d); const f = famObj(c, d.fam)?.name || d.typ || 'Geräte'; if (!due.has(n)) due.set(n, new Set()); due.get(n).add(f); });
  const dueSorted = [...due.entries()].sort((a, b) => { const v = s => { const [m, j] = s.split('/'); return +j * 12 + +m; }; return v(a[0]) - v(b[0]); });
  y -= 8; ensure(40, SUB1); T('NÄCHSTE PRÜFUNG', M, y - 8, { b: true, s: 7, c: C.g }); y -= 14;
  const dueTxt = !heil.length ? 'Nach Reparatur' : dueSorted.length === 1 ? L`Alle ${heil.length < devs.length ? rep ? 'reparierten ' : 'bestandenen ' : ''}Geräte: ${dueSorted[0][0]}` : dueSorted.map(([n, fs]) => `${n}: ${[...fs].map(tr).join(', ')}`).join('   ·   ');
  wrap(dueTxt, FB, 10, CW).forEach(l => { ensure(14, SUB1); T(l, M, y - 10, { b: true, s: 10 }); y -= 14; }); y -= 10;
  // Handlungsbedarf
  const todo = ordered.filter(d => devStatus(c, d) !== 'ok');
  ensure(60, SUB1); sectionTitle('Handlungsbedarf & Empfehlungen');
  if (!todo.length) { icon('ok', M, y - 10, 9); T(ueAn && !rep ? 'Keine Auffälligkeiten. Alle Geräte in funktionsfähigem Zustand übergeben.' : rep ? 'Alles repariert, kein weiterer Handlungsbedarf.' : 'Keine Auffälligkeiten. Alle Geräte bestanden.', M + 16, y - 9, { s: 9 }); y -= 22; }
  for (const d of todo) {
    const st = devStatus(c, d); const lines = wrap(devFinding(c, d), F, 8.5, CW - 70); const h = 24 + lines.length * 11;
    ensure(h, SUB1); icon(st, M, y - 12, 10);
    let x = M + 18; x += T(d.typ, x, y - 10, { b: true, s: 9 }); T(` · ${snTxt(d)}`, x, y - 10, { s: 9 });
    T(pRef(d) ? L`Seite ${pRef(d)}` : '', A4[0] - M, y - 10, { right: true, s: 8, c: C.g });
    lines.forEach((l, i) => T(l, M + 18, y - 23 - i * 11, { s: 8.5, c: C.g }));
    y -= h; page.drawLine({ start: { x: M, y: y + 4 }, end: { x: A4[0] - M, y: y + 4 }, thickness: .6, color: C.l }); y -= 4;
  }

  /* ---------- Gerätedetails: nur Auffälliges und Geräte mit erweitertem Umfang */
  const bigDevs = ordered.filter(d => needsBigCard(c, d));
  const SUBD = 'Gerätedetails'; let lastGroup = null;
  const metaRow = (d, x, w) => { const items = [...(d.linie ? [['LINIE', d.linie]] : []), [d.child && d.child === c.parent ? 'PARENT-CASE' : 'CHILD-CASE', d.child || '–'], ['GEPRÜFT AM', geprueft(d)], ['NÄCHSTE PRÜFUNG', dueText(c, d)]]; const cw = w / items.length;
    items.forEach(([l, v], i) => { T(l, x + i * cw, y, { b: true, s: 6.3, c: C.g }); T(v, x + i * cw, y - 11, { s: 8.5, b: i === items.length - 1, max: cw - 4 }); }); };
  const cardHead = (d, st, h) => { R(M, y - h, CW, h, C.k); const nb = num.get(d.id); R(M + 8, y - h + (h - 14) / 2, 22, 14, C.y); T(nb, M + 19, y - h + (h - 14) / 2 + 4, { center: true, b: true, s: 8.5 });
    let x = M + 38; x += T(d.typ || 'Gerät', x, y - h / 2 - 4, { b: true, s: h > 22 ? 11 : 10, c: C.w }); T(snTxt(d), x + 8, y - h / 2 - 3.5, { s: 8.5, c: C.mid }); badge(st, A4[0] - M - 8, y - h / 2 - 7); };
  if (bigDevs.length) { newPage(SUBD); sectionTitle('Gerätedetails'); T(kleinerEinsatz(c) ? 'Alle Geräte mit Ergebnis und Fotos.' : 'Geräte mit Hinweis oder Befund sowie Geräte mit erweitertem Prüfumfang. Alle übrigen Geräte: siehe Geräteliste.', M, y - 2, { s: 8, c: C.g }); y -= 16; }
  for (const d of bigDevs) {
    const gName = groups.find(g => g.devs.includes(d)).name;
    const st = devStatus(c, d); const photos = devPhotos(c, d); const steps = d.direkt ? [] : stepsFor(c, d);
    const lw = photos.length ? 190 : 0, rx = M + 10 + (lw ? lw + 14 : 0), rw = A4[0] - M - 10 - rx;
    const checkRows = Math.ceil(steps.length / 2);
    const finding = st === 'ok' ? (ueAn ? 'Keine Auffälligkeiten. Gerät in funktionsfähigem Zustand übergeben.' : 'Keine Auffälligkeiten.') : devFinding(c, d);
    const pl = partsOf(c, d); const hasPartsStep = steps.some(s => s.type === 'parts');
    const fLines = eigene_(c, d) ? wrap(REP.zeilen(d).join('\n'), F, 8.5, rw - 20) : wrap((st === 'fail' ? tr('Handlungsbedarf: ') : st === 'note' ? tr('Hinweis: ') : '') + finding + (hasPartsStep ? tr('\nErsatz- und Wartungsteile: ') + (pl.length ? partsTxt(pl) : tr('keine')) : ''), F, 8.5, rw - 20);
    const rightH = 26 + checkRows * 12.5 + 10 + fLines.length * 11 + 14;
    const leftH = photos.length ? (photos.length > 1 ? 110 + 6 + 66 + (photos.length > 3 ? 12 : 0) : 140) : 0;
    const h = 24 + 10 + Math.max(leftH, rightH) + 10;
    const gh = gName !== lastGroup ? 23 : 0;
    if (ensure(h + gh + 10, SUBD)) lastGroup = null;
    if (gName !== lastGroup) { lineBar(gName); lastGroup = gName; }
    pageOf[d.id] = doc.getPageCount();
    const top = y; R(M, y - h, CW, h, undefined, C.l); cardHead(d, st, 24); y -= 34;
    if (photos.length) { const x0 = M + 10;
      if (photos.length > 1) { await photoBox(photos[0], x0, y - 110, lw, 110); await photoBox(photos[1], x0, y - 182, (lw - 6) / 2, 66); if (photos[2]) await photoBox(photos[2], x0 + (lw + 6) / 2, y - 182, (lw - 6) / 2, 66);
        if (photos.length > 3) T(L`+ ${photos.length - 3} weitere Foto(s) in der Fotodokumentation`, x0, y - 192, { s: 7, c: C.g }); }
      else await photoBox(photos[0], x0, y - 140, lw, 140); }
    const yr = y; metaRow(d, rx, rw); y = yr - 20; page.drawLine({ start: { x: rx, y }, end: { x: rx + rw, y }, thickness: .6, color: C.l }); y -= 14;
    const cw = rw / 2;
    steps.forEach((s, i) => { const a = d.ans[s.id] || {}; const x = rx + (i % 2) * cw, yy = y - Math.floor(i / 2) * 12.5;
      const ic = s.type === 'parts' ? 'ok' : a.st === 'nok' ? (kritisch(s, a) || (needsPassQ(c, d) && d.pass === 'nein') ? 'fail' : 'note') : 'ok';
      icon(ic, x, yy - 2, 8); T(tr(s.q).split(' (')[0], x + 12, yy, { s: 8, b: a.st === 'nok', max: cw - 16 }); });
    const fy = top - h + 10; const fh = fLines.length * 11 + 10;
    R(rx, fy, rw, fh, C.s); R(rx, fy, 3, fh, st === 'fail' ? C.red : st === 'note' ? C.y : C.k);
    if (st === 'ok') icon('ok', rx + 9, fy + fh / 2 - 4, 8);
    fLines.forEach((l, i) => T(l, rx + (st === 'ok' ? 22 : 10), fy + fh - 13 - i * 11, { s: 8.5 }));
    y = top - h - 10;
  }

  /* ---------- Geräteliste (alle Geräte) */
  const SUBL = 'Geräteliste'; if (kleinerEinsatz(c)) { y -= 12; ensure(90 + devs.length * 15, SUBL); } else newPage(SUBL); sectionTitle('Geräteliste');
  // Spalten so breit wie ihr Inhalt, der Rest verteilt sich gleichmäßig als Abstand. Linie nur, wenn es welche gibt
  const spalten = [['#', d => num.get(d.id), { c: C.g }], ['Gerät', d => d.typ || '–', { b: true, max: 100 }], ['Seriennummer', d => d.sn, { max: 80 }],
    ...(hasLines ? [['Linie', d => d.linie || '', { max: 56 }]] : []), [devs.some(d => d.child && d.child === c.parent) ? 'Case' : 'Child-Case', d => d.child || '–', { c: C.g, max: 70 }],
    ['Ergebnis', d => STL[devStatus(c, d)], { st: true }], ['Geprüft am', geprueft, { mitte: true }], ['Nächste Prüfung', d => dueText(c, d), { mitte: true }], ['Seite', d => String(pRef(d)), { c: C.g, rechts: true }]]
    .map(([h, wert, o]) => ({ h: [tr(h)], wert, ...o }));
  let fs = 8;   // Schriftgröße der Zeilen
  const breite = k => Math.max(...k.h.map(h => FB.widthOfTextAtSize(pdfTxt(h), 7.5)), Math.min(k.max || 999, Math.max(...devs.map(d => (k.b ? FB : F).widthOfTextAtSize(pdfTxt(k.wert(d)), fs) + (k.st ? 11 : 0)))));
  const abstand = () => (CW - 10 - spalten.reduce((x, k) => x + (k.w = breite(k) + .5), 0)) / spalten.length;   // hinter „Ergebnis“ doppelt
  if (abstand() < 10) { fs = 7.5; spalten.forEach(k => { if (k.mitte) k.h = k.h[0].split(' '); }); }   // eng: Überschrift der Datumsspalten in zwei Zeilen, Schrift etwas kleiner
  const gapL = abstand(); spalten.reduce((x, k) => { k.x = x; return x + k.w + gapL * (k.st ? 2 : 1); }, M + 5);
  const zelle = (k, t, yy, o) => k.mitte ? T(t, k.x + k.w / 2, yy, { ...o, center: true }) : k.rechts ? T(t, k.x + k.w, yy, { ...o, right: true }) : T(t, k.x, yy, { ...o, max: k.w + 2 });
  const kopfH = Math.max(...spalten.map(k => k.h.length)) > 1 ? 25 : 16;
  const head = () => { R(M, y - kopfH, CW, kopfH, C.k); spalten.forEach(k => k.h.forEach((h, i) => zelle(k, h, y - kopfH / 2 - 3 + (k.h.length - 1) * 4.5 - i * 9, { b: true, s: 7.5, c: C.w }))); y -= kopfH; };
  head();
  for (const g of groups) {
    if (ensure(36, SUBL)) head();
    T(g.name, M + 5, y - 13, { b: true, s: 8.5 }); R(M, y - 18, CW, 1.5, C.y); y -= 20;
    g.devs.forEach((d, i) => {
      if (ensure(15, SUBL)) head();
      const st = devStatus(c, d); if (st !== 'ok') R(M, y - 15, CW, 15, st === 'fail' ? hex('#FBE7EA') : hex('#FFF4D6')); else if (i % 2) R(M, y - 15, CW, 15, C.s);
      spalten.forEach(k => { const yy = y - 10.5;
        if (k.st) { icon(st, k.x, yy - 1, 7.5); T(STL[st], k.x + 11, yy, { s: fs, b: st === 'fail', c: st === 'fail' ? C.red : C.k }); }
        else zelle(k, k.wert(d), yy, { s: fs, b: k.b, c: k.c || C.k }); });
      y -= 15; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: .4, color: C.l });
    });
    y -= 6;
  }
  y -= 16;

  /* ---------- Fotodokumentation der übrigen Geräte (kompaktes Raster) */
  const SUBF = 'Fotodokumentation';
  const fotoItems = ordered.flatMap(d => { const all = devPhotos(c, d); return all.map((p, i) => [p, d, i, all.length]).slice(needsBigCard(c, d) ? (all.length > 1 ? 3 : 1) : 0); });
  if (fotoItems.length) {
    y -= 8; ensure(150, SUBF); sectionTitle('Fotodokumentation');
    T('Alle weiteren Fotos, sortiert nach Gerätetyp.', M, y - 2, { s: 8, c: C.g }); y -= 16;
    const per = 6, gap = 6, fw = (CW - gap * (per - 1)) / per, fh = fw * 0.75, rowH = fh + 22;
    let lastG = null, col = 0;
    for (const [pid, d, i, n] of fotoItems) {
      const gName = groups.find(g => g.devs.includes(d)).name;
      if (gName !== lastG) { if (col) { y -= rowH; col = 0; } ensure(23 + rowH, SUBF); lineBar(gName); lastG = gName; }
      if (col === 0 && ensure(rowH, SUBF)) { lineBar(gName); }
      const x = M + col * (fw + gap);
      await photoBox(pid, x, y - fh, fw, fh);
      T(`${num.get(d.id)} ${d.typ}`, x, y - fh - 9, { s: 6.8, b: true, max: fw });
      T(`${snTxt(d)}${n > 1 ? ` (${i + 1}/${n})` : ''}`, x, y - fh - 17, { s: 6.3, c: C.g, max: fw });
      if (++col === per) { col = 0; y -= rowH; }
    }
    if (col) y -= rowH;
    y -= 6;
  }

  /* ---------- Übergabe & Protokoll */
  const SUBU = ueAn ? 'Übergabe & Dokumentation' : 'Dokumentation'; y -= 8;
  const ul = ueAn ? wrap(ueSentence(c), F, 9, CW) : [], up = ueAn ? u.photos || [] : [];
  const zs = [...(c.zustand.vorher.photos || []).map(p => [p, 'Vorher']), ...(c.zustand.nachher.photos || []).map(p => [p, 'Nachher']), ...up.map(p => [p, 'Übergabe'])];
  const zn = [['Vorher', c.zustand.vorher], ['Nachher', c.zustand.nachher], ...(ueAn ? [['Übergabe', u]] : [])].filter(([, z]) => !(z.photos || []).length && z.noPhoto?.on).map(([l, z]) => z === u ? L`Funktionsnachweis: ${z.noPhoto.reason}` : L`${l}: kein Foto – ${z.noPhoto.reason}`);
  if (ul.length || zs.length || zn.length) {
    ensure(60 + ul.length * 13 + (zs.length ? 92 : 0), SUBU); sectionTitle(!ueAn ? 'Kundenzustand' : zustandTxt ? 'Übergabe & Kundenzustand' : 'Übergabe');
    ul.forEach(l => { ensure(13, SUBU); T(l, M, y - 9, { s: 9 }); y -= 13; }); y -= 6;
  }
  zn.forEach(t => { ensure(13, SUBU); T(t, M, y - 9, { s: 8.5, c: C.g }); y -= 13; });
  for (let i = 0; i < zs.length; i += 4) { ensure(100, SUBU); const w = (CW - 18) / 4; for (let j = 0; j < 4 && i + j < zs.length; j++) await photoBox(zs[i + j][0], M + j * (w + 6), y - 84, w, 84); y -= 92; }
  const log = [...(c.times.ende ? c.korrekturen || [] : []).map(x => L`${fmtDT(x.at)} · Zeitkorrektur ${x.feld}: ${fmtT(x.von)} -> ${fmtT(x.auf)} (${x.grund})`), ...(c.nachtraege || []).map(n => L`${fmtDT(n.at)} · Nachtrag: ${n.text}`)];
  if (log.length) { y -= 8; ensure(40, SUBU); sectionTitle('Änderungsprotokoll'); log.forEach(l => wrap(l, F, 8.5, CW).forEach(w => { ensure(12, SUBU); T(w, M, y - 9, { s: 8.5 }); y -= 12; })); }

  /* ---------- Fußzeilen */
  const id = dry ? '' : await docId(c); const pages = doc.getPages();
  pages.forEach((p, i) => { page = p;
    p.drawLine({ start: { x: M, y: 30 }, end: { x: A4[0] - M, y: 30 }, thickness: .5, color: C.l });
    T(L`${ARTEN[c.art].name} · ${c.kunde || ''} · Parent-Case ${c.parent || '–'}`, M, 19, { s: 7, c: C.g, max: CW - 120 });
    T(L`Seite ${i + 1} von ${pages.length}`, A4[0] - M, 19, { right: true, s: 7, c: C.g });
    T(L`Erstellt mit ServiceNotes ${APP_VERSION}${c.closed ? tr(' · abgeschlossen ') + fmtDT(c.closed.at) + (c.wieder ? tr(' (ersetzt Stand ') + fmtDT(c.wieder.at) + ')' : '') : ' · ENTWURF'}${id ? tr(' · Dokument-ID ') + id : ''}`, M, 10, { s: 6, c: C.mid }); });
  if (dry) return { pageOf };
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ------------------------------------------------------------ Updates */
let swReg = null, updateJetzt = false;
// Vor dem Neustart alles Offene speichern
const neuStarten = async () => { clearTimeout(saveTimer); const c = cur(); if (c) await save(c, true); location.reload(); };
const updateHinweis = () => { if (document.querySelector('.upd')) return; document.body.insertAdjacentHTML('beforeend', L`<button class="upd" data-act="neuStarten">Neue Version da · Tippen zum Laden</button>`); };
async function updateSuchen() {
  if (!navigator.onLine) return toast('Kein Internet – Updates gibt es nur online');
  if (!swReg) return toast('Updates gehen nur in der installierten App');
  updateJetzt = true; toast('Suche nach Update …');
  try { await swReg.update(); } catch { updateJetzt = false; return toast('Update-Server nicht erreichbar'); }
  if (!swReg.installing && !swReg.waiting) { updateJetzt = false; toast(L`Du hast die neueste Version (v${APP_VERSION})`); }
  else toast('Update wird geladen …');
}

/* ------------------------------------------------------------ Start */
(async function init() {
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r));   // wissen.js und pmi.js laden danach
  try { await DB.open(); cases = await DB.all('cases'); await loadPhotos();
    // Sammel-Abschluss aus v0.9 gibt es nicht mehr: in offenen Einsätzen wird daraus ein direktes „Bestanden“
    cases.forEach(c => c.closed?.at || (c.devices || []).forEach(d => { if (d.bulk && !d.direkt && direktArt(c, d)) { d.direkt = { st: 'ok', at: d.bulk }; d.ans = {}; } delete d.bulk; }));
    if (!bk.at && !bk.dirtySince && cases.length) { bk.dirtySince = Math.min(...cases.map(c => c.createdAt || Date.now())); saveBk(); } if (navigator.storage?.persist) navigator.storage.persist(); }
  catch (e) { $('#app').innerHTML = L`<div class="boot">Speicher nicht verfügbar: ${esc(e.message)}<br>Bitte nicht im privaten Modus öffnen.</div>`; return; }
  render();
  const net = () => { const n = document.querySelector('.top .net'); if (n && !IN_DEMO) { n.classList.toggle('on', navigator.onLine); n.querySelector('span').textContent = navigator.onLine ? 'Online' : 'Offline'; } };
  window.addEventListener('online', net); window.addEventListener('offline', net);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hatteAlte = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { });
    // Neue Version ist geladen: auf Knopfdruck sofort neu starten, sonst Hinweis unten (nie mitten in der Arbeit neu laden)
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hatteAlte) return; if (updateJetzt) return neuStarten(); updateHinweis(); });
    // Beim Zurückkommen in die App kurz nachsehen, ob es eine neue Version gibt
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) swReg?.update().catch(() => { }); });
  }
})();
