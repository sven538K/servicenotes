/* ServiceNotes – Offline-Doku für den Außendienst.
   Alle Daten bleiben lokal auf dem Gerät (IndexedDB + localStorage). Kein Server, keine Cloud.
   Checklisten werden als eigene Datei importiert und liegen nur auf dem Gerät. */
'use strict';
const APP_VERSION = '0.5.0';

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
const kwName = mon => { const { y, kw } = kwOf(mon); return `KW ${kw}${y === kwOf(monday(today())).y ? '' : '/' + y}`; };
const kwLabel = mon => `${kwName(mon)} · ${dm(mon)}–${dm(addDays(mon, 6))}`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const digits = s => String(s || '').replace(/\D/g, '');
const clone = o => JSON.parse(JSON.stringify(o));
const ICON = {
  plan: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>',
  done: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></svg>',
  clock: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  people: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 0 1 0 6.5M17.5 14.5c2.3.9 3.5 2.7 3.5 5.5"/></svg>',
  gear: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  cam: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111111" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18v.5"/></svg>',
  copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>'
};
function toast(msg) { document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }

/* ------------------------------------------------------------ Speicher */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('servicenotes', 1);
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
function loadChecklist() { try { const j = JSON.parse(localStorage.getItem('sn-checklist') || 'null'); return j && j.format === 'servicenotes-checklisten' ? j : DEMO_CHECKLIST; } catch { return DEMO_CHECKLIST; } }
let CHECKLIST = loadChecklist();

// geraete: arbeitet mit Gerätefamilien und eigener Checkliste je Typ
const ARTEN = {
  wk: { name: 'Wartung & Kalibrierung', geraete: true, bericht: 'Wartungs- und Kalibrierbericht', next: 'Nächste Kalibrierung', flow: { pass: 'Device_calibration_done', fail: 'Device_calibration_failed' } },
  w: { name: 'Wartung', geraete: true, bericht: 'Wartungsbericht', next: 'Nächste Wartung', flow: { pass: 'Device_seen_working', fail: 'Device_seen_defective' } },
  k: { name: 'Kalibrierung', geraete: true, bericht: 'Kalibrierbericht', next: 'Nächste Kalibrierung', flow: { pass: 'Device_calibration_done', fail: 'Device_calibration_failed' } },
  ibn: { name: 'Inbetriebnahme', bericht: 'Inbetriebnahme', next: 'Nächste Kalibrierung', flow: { pass: 'Device_commissioning', fail: 'Device_seen_defective' } },
  rep: { name: 'Reparatur', bericht: 'Reparatur', next: 'Nächste Kalibrierung', flow: { pass: 'Device_seen_working', fail: 'Device_seen_defective' } }
};
const mitFam = c => !!ARTEN[c.art].geraete;
// Nur Wartung: ohne Kalibrier-Schritte. Nur Kalibrierung: ohne Teile. Feinere Trennung über "nur": "w" | "k" in der Checklisten-Datei.
const KAL_STEPS = ['kal', 'zert', 'aufkleber'];
const stepInArt = (art, s) => art === 'w' ? s.nur !== 'k' && !KAL_STEPS.includes(s.id) : art === 'k' ? s.nur !== 'w' && s.type !== 'parts' : true;
const PROD_REASONS = ['Keine Produktion am Einsatztag', 'Produktionsmaterial fehlte', 'Kunde wollte nicht warten', 'Sonstiges'];

/* ------------------------------------------------------------ Zustand */
let cases = [];
const photoURL = new Map(), photoMeta = new Map();
const ui = { view: 'home', tab: 'home', prefill: null, caseId: null, devId: null, search: '', filter: 'alle', group: 'typ', selecting: false, selected: new Set() };
const settings = JSON.parse(localStorage.getItem('sn-settings') || '{"name":"","firma":""}');
const cur = () => cases.find(c => c.id === ui.caseId);
const curDev = () => cur()?.devices.find(d => d.id === ui.devId);

let saveTimer = null;
function save(c = cur(), now = false, feld = 'updatedAt') {
  if (!c) return;
  c[feld] = Date.now(); markDirty(); clearTimeout(saveTimer);
  const doIt = () => DB.put('cases', clone(c)).catch(e => alert('Speichern fehlgeschlagen: ' + e));
  if (now) return doIt();
  saveTimer = setTimeout(doIt, 250);
}

const saveReise = () => save(cur(), true, 'reiseAt');

/* ------------------------------------------------------------ Datensicherung
   Eine ZIP-Datei mit allen Einsätzen, Fotos, Checklisten und Einstellungen. Geht nur über das Teilen-Menü raus,
   die App lädt nichts hoch. bk = { at: letzte Sicherung, cases, photos, dirtySince: erste Änderung danach } */
// Stand eines Einsatzes: Reisezeiten haben einen eigenen Zeitstempel, damit sie die Dokument-ID des Berichts nicht ändern
const stand = c => Math.max(c?.updatedAt || 0, c?.reiseAt || 0);
const BK_FORMAT = 'servicenotes-sicherung', BK_VERSION = 2, BK_REMIND_MS = 24 * 3600e3;
let bk = (() => { try { return JSON.parse(localStorage.getItem('sn-backup') || '{}') || {}; } catch { return {}; } })();
const saveBk = () => localStorage.setItem('sn-backup', JSON.stringify(bk));
function markDirty() { if (!bk.dirtySince) { bk.dirtySince = Date.now(); saveBk(); } }
const bkDue = () => !!bk.dirtySince && Date.now() - bk.dirtySince > BK_REMIND_MS;
const fmtMB = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`;
const nOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function photoRefs(o, out = new Set()) {
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'photos' && Array.isArray(v)) v.forEach(id => out.add(id)); else photoRefs(v, out); }
  return out;
}
function bkBanner() {
  if (!bkDue()) return '';
  return `<div class="card stack" style="outline:2px solid var(--warn)"><div class="row" style="color:var(--warnfg)">${ICON.warn}<b class="grow">Datensicherung fällig</b></div>
    <div class="small">${bk.at ? `Letzte Sicherung: ${fmtDT(bk.at)}. Seitdem gibt es Änderungen, die nur auf diesem iPad liegen.` : 'Deine Einsätze wurden noch nie gesichert. Sie liegen nur auf diesem iPad.'}</div>
    <button class="btn warn" data-act="backup">Jetzt sichern</button></div>`;
}
function bkCard() {
  const st = bk.dirtySince ? '<span class="badge b-rep">Änderungen nicht gesichert</span>' : bk.at ? '<span class="badge b-ok">✓ alles gesichert</span>' : '';
  return `<div class="card stack"><div class="row"><div class="lbl grow" style="margin:0">Datensicherung</div>${st}</div>
    <div class="small">${bk.at ? `Letzte Sicherung: <b>${fmtDT(bk.at)}</b> · ${nOf(bk.cases, 'Einsatz', 'Einsätze')}, ${nOf(bk.photos, 'Foto', 'Fotos')}` : 'Noch keine Sicherung gemacht.'}</div>
    <button class="btn sec" data-act="backup" ${cases.length ? '' : 'disabled'}>Alles sichern (eine Datei)</button>
    <label class="btn ghost">Sicherung einspielen (.zip)<input type="file" accept=".zip,application/zip" data-restore hidden></label>
    <div class="small muted">Enthält Kundendaten und Fotos, also nur privat ablegen. Eine Kopie auf einem zweiten Gerät hilft auch, wenn das iPad weg ist.</div></div>`;
}
async function buildBackup() {
  const at = Date.now(), list = clone(cases), ids = new Set(list.map(c => c.id));
  const photos = (await DB.all('photos')).filter(p => ids.has(p.caseId)); const have = new Set(photos.map(p => p.id));
  const missing = [...photoRefs(list)].filter(id => !have.has(id)).length;
  let intervals = {}; try { intervals = JSON.parse(localStorage.getItem('sn-intervals') || '{}'); } catch { }
  const zip = new JSZip();
  zip.file('sicherung.json', JSON.stringify({ format: BK_FORMAT, version: BK_VERSION, app: APP_VERSION, at, cases: list,
    photos: photos.map(({ id, ts, label, caseId }) => ({ id, ts, label, caseId })), settings, intervals, checklist: CHECKLIST.demo ? null : CHECKLIST }), { compression: 'DEFLATE' });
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
  const okId = x => typeof x === 'string' && /^[\w-]+$/.test(x);
  if (!j.cases.every(c => okId(c.id) && (c.v !== 2 || (ARTEN[c.art] && Array.isArray(c.devices) && c.devices.every(d => okId(d.id))))) || !j.photos.every(p => okId(p.id)) || ![...photoRefs(j.cases)].every(okId)) throw new Error('Die Sicherung enthält ungültige Daten.');
  return { zip, j };
}
// Was passiert beim Einspielen? Es gewinnt immer der neuere Stand, gelöscht wird nie etwas.
function planRestore(j) {
  const plan = { neu: [], ersetzt: [], gleich: [], behalten: [] };
  j.cases.forEach(b => { const l = cases.find(c => c.id === b.id); const tb = stand(b), tl = stand(l);
    (!l ? plan.neu : tb > tl ? plan.ersetzt : tb === tl ? plan.gleich : plan.behalten).push(b); });
  const keep = new Set(plan.behalten.map(c => c.id));
  plan.photos = j.photos.filter(p => !photoMeta.has(p.id) && !keep.has(p.caseId));
  return plan;
}
async function applyRestore({ zip, j }, plan) {
  const photos = []; let missing = 0;
  for (const m of plan.photos) { const f = zip.file(`fotos/${m.id}.jpg`); if (!f) { missing++; continue; }
    photos.push({ id: m.id, ts: m.ts, label: m.label, caseId: m.caseId, blob: new Blob([await f.async('arraybuffer')], { type: 'image/jpeg' }) }); }
  const wasEmpty = !cases.length, put = [...plan.neu, ...plan.ersetzt];
  await DB.putAll(put, photos);
  photos.forEach(p => { photoURL.set(p.id, URL.createObjectURL(p.blob)); photoMeta.set(p.id, { ts: p.ts, label: p.label }); });
  cases = [...cases.filter(c => !put.some(n => n.id === c.id)), ...put];
  // Einstellungen nur ergänzen, nichts auf diesem Gerät überschreiben
  ['name', 'firma'].forEach(k => { if (!settings[k] && j.settings?.[k]) settings[k] = String(j.settings[k]); }); localStorage.setItem('sn-settings', JSON.stringify(settings));
  let iv = {}; try { iv = JSON.parse(localStorage.getItem('sn-intervals') || '{}'); } catch { }
  localStorage.setItem('sn-intervals', JSON.stringify({ ...(j.intervals || {}), ...iv }));
  if (CHECKLIST.demo && j.checklist?.format === 'servicenotes-checklisten' && j.checklist.fallback?.steps) { CHECKLIST = j.checklist; localStorage.setItem('sn-checklist', JSON.stringify(CHECKLIST)); }
  if (wasEmpty) { bk = { at: j.at, cases: j.cases.length, photos: j.photos.length }; saveBk(); } else if (put.length) markDirty();
  return missing;
}
function busy(text) { const m = $('#modal'); m.onclick = null; m.innerHTML = `<div class="sheet"><h2>${esc(text)}</h2><div class="small muted">Bitte kurz warten und die App offen lassen.</div></div>`; m.hidden = false; return () => { m.hidden = true; }; }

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
  if (c.art === 'rep') return c.checklist.repair.steps;
  if (c.art === 'ibn') return c.checklist.commissioning.steps;
  // Schritte mit onlyTyp gelten nur für bestimmte Varianten (z. B. Antriebsrad nur bei CENTERWAVE 1200/1600)
  return famObj(c, d.fam).steps.filter(s => stepInArt(c.art, s)).filter(s => !s.onlyTyp || s.onlyTyp.some(m => normTyp(d.typ).includes(normTyp(m))));
}

/* ------------------------------------------------------------ Fachlogik */
const photoNeed = (step, a) => (step.photo || 0) + (a.st === 'nok' && step.type !== 'check' && !(step.photo > 0) ? 1 : 0);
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
  const need = photoNeed(step, a), have = (a.photos || []).length;
  if (need > have) {
    if (a.noPhoto?.on) { if (!(a.noPhoto.reason || '').trim()) m.push('Grund angeben, warum kein Foto möglich ist'); }
    else m.push(need - have === 1 ? 'Noch 1 Pflichtfoto' : `Noch ${need - have} Pflichtfotos`);
  }
  return m;
}
const partsOf = (c, d) => stepsFor(c, d).filter(s => s.type === 'parts').flatMap(s => d.ans[s.id]?.st === 'ok' ? (d.ans[s.id].parts || []) : []);
const partsTxt = list => list.map(p => `${p.name}${p.qty > 1 ? ' ×' + p.qty : ''}`).join(', ');
const stepsDone = (c, d) => stepsFor(c, d).every(s => d.ans[s.id]?.doneAt);
const anyNok = (c, d) => stepsFor(c, d).some(s => d.ans[s.id]?.st === 'nok');
const critNok = (c, d) => stepsFor(c, d).some(s => s.critical && d.ans[s.id]?.st === 'nok');
const needsPassQ = (c, d) => stepsDone(c, d) && anyNok(c, d) && !critNok(c, d);
function devFail(c, d) { return critNok(c, d) || (needsPassQ(c, d) && d.pass === 'nein'); }
const flowOf = (c, d) => ARTEN[c.art].flow[devFail(c, d) ? 'fail' : 'pass'];
const ceRequired = (c, d) => flowOf(c, d) === 'Device_calibration_failed';
const ceComplete = d => ['desc', 'cause', 'sol'].every(k => (d.ce?.[k] || '').trim());
function devDone(c, d) {
  if (!stepsDone(c, d)) return false;
  if (needsPassQ(c, d) && !d.pass) return false;
  if (ceRequired(c, d) && !ceComplete(d)) return false;
  return true;
}
const devStarted = (c, d) => stepsFor(c, d).some(s => d.ans[s.id]?.st);
function devStatus(c, d) {
  if (!devDone(c, d)) return devStarted(c, d) ? 'run' : 'open';
  if (devFail(c, d)) return 'fail';
  return anyNok(c, d) ? 'note' : 'ok';
}
const STATUS = { ok: ['OK', 'b-ok'], note: ['OK mit Hinweis', 'b-rep'], fail: ['Nicht bestanden', 'b-def'], open: ['Offen', 'b-open'], run: ['In Arbeit', 'b-run'] };
const badge = st => `<span class="badge ${STATUS[st][1]}">${STATUS[st][0]}</span>`;
const tv = t => t ? (t.korr ?? t.t) : null;
// Beginn der Arbeit beim Kunden (times = Zeiterfassung bis v0.4, nur noch für alte Einsätze)
const startOf = c => c.startedAt || tv(c.times?.ankunft) || tv(c.times?.beginn) || null;
const hasReise = c => Object.values(c.reise?.tage || {}).some(t => t.e.length);
const phase = c => c.closed?.at ? 'done' : startOf(c) || hasReise(c) ? 'run' : 'plan';
const unlocked = c => !!startOf(c) && zustandOk(c.zustand.vorher);
/* Reisezeiten: nur für Svens Reisebericht, nie im Kundenbericht.
   c.reise.tage['JJJJ-MM-TT'] = { e: [{ id, a: Ereignis, t: 'HH:MM', kat?: abweichende Zeitart, txt? }], ueber?: true }
   Jedes Ereignis bestimmt, als was die Zeit DANACH zählt, bis zum nächsten Ereignis. */
const KAT = { fahrt: 'Reisezeit Fahrzeugführer', reise: 'Reisezeit', arbeit: 'Arbeit extern' };
const EV = {
  startFirma: ['Start Firma', 'fahrt'], startZuhause: ['Start Zuhause', 'fahrt'], startHotel: ['Start Hotel', 'fahrt'], startFahrt: ['Start Fahren', 'fahrt'],
  anKunde: ['Ankunft Kunde', 'arbeit'], endeKunde: ['Ende Kunde', 'fahrt'],
  anFlug: ['Ankunft Flughafen', 'reise'], anBahn: ['Ankunft Bahnhof', 'reise'],
  anHotel: ['Ankunft Hotel', ''], anFirma: ['Ankunft Firma', ''], anZuhause: ['Ankunft Zuhause', ''],
  pause: ['Pause Anfang', ''], pauseEnde: ['Pause Ende', null], frei: ['Anderes', 'reise']
};
const evName = e => e.a === 'frei' && e.txt ? e.txt : EV[e.a][0];
const minOf = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const std = min => (min / 60).toFixed(2).replace('.', ',');
const wtag = s => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][dayOf(s).getDay()];
const reiseTage = c => Object.keys(c.reise?.tage || {}).filter(d => c.reise.tage[d].e.length || tagKat(c, addDays(d, -1))).sort();
// Punkte des Tages mit Zeitart danach; lief der Vortag über Mitternacht, beginnt der Tag um 00:00
function tagPunkte(c, day) {
  const T = c.reise?.tage || {}, carry = tagKat(c, addDays(day, -1)), out = carry ? [{ t: '00:00', kat: carry, n: 'Mitternacht' }] : []; let vorPause = 'arbeit';
  [...(T[day]?.e || [])].sort((a, b) => a.t < b.t ? -1 : a.t > b.t ? 1 : 0).forEach(e => {
    if (e.a === 'pause') vorPause = out.length ? out[out.length - 1].kat : 'arbeit';
    out.push({ t: e.t, kat: e.kat ?? (e.a === 'pauseEnde' ? vorPause : EV[e.a][1]), n: evName(e), e });
  });
  return out;
}
// Zeitart, die über Mitternacht in den nächsten Tag weiterläuft ('' = keine)
function tagKat(c, day) { const t = c.reise?.tage?.[day]; return t?.ueber ? tagPunkte(c, day).pop()?.kat || '' : ''; }
function tagCalc(c, day) {
  const p = tagPunkte(c, day), sum = { fahrt: 0, reise: 0, arbeit: 0 }, last = p[p.length - 1];
  p.forEach((x, i) => { x.bis = p[i + 1]?.t || (x.kat && c.reise.tage[day]?.ueber ? '24:00' : null); x.min = x.bis ? minOf(x.bis) - minOf(x.t) : 0; if (x.kat && x.bis) sum[x.kat] += x.min; });
  return { p, sum, offen: last?.kat && !last.bis ? last.kat : '' };
}
// Was kommt als Nächstes? Passend zur letzten Zeitart
function evNext(c, day) {
  const p = tagPunkte(c, day), l = p[p.length - 1];
  if (!l) return ['startFirma', 'startZuhause', 'startHotel', 'anKunde'];
  if (l.e?.a === 'pause') return ['pauseEnde'];
  return { fahrt: ['anKunde', 'anHotel', 'anFlug', 'anFirma', 'anZuhause'], reise: ['startFahrt', 'anKunde', 'anHotel', 'anZuhause'], arbeit: ['endeKunde', 'pause'], '': ['startHotel', 'startFirma', 'startZuhause', 'startFahrt'] }[l.kat];
}
function reiseText(c) {
  return reiseTage(c).map(d => { const r = tagCalc(c, d); return `${wtag(d)} ${dm(d)}\n` + r.p.map(x => `${x.n} ${x.t}`).join('\n') + '\n' + Object.entries(KAT).filter(([k]) => r.sum[k]).map(([k, n]) => `${n}: ${std(r.sum[k])}`).join('\n'); }).join('\n\n');
}

// Adresse und Ansprechpartner (adresse/ap = Textfelder bis v0.4)
const addrLines = c => (c.adr ? [c.adr.str, [c.adr.plz, c.adr.ort].filter(Boolean).join(' ')] : [c.adresse]).filter(Boolean);
const ortOf = c => c.adr?.ort || c.land || '';
const KONTAKTE = [['kontakt', 'Customer Contact'], ['resp', 'Responsible Contact']];
const kontaktOf = (c, k) => c[k] || (k === 'kontakt' && c.ap ? { name: c.ap, tel: '' } : { name: '', tel: '' });
const kontaktHtml = c => KONTAKTE.map(([k, l]) => [l, kontaktOf(c, k)]).filter(([, x]) => x.name || x.tel).map(([l, x]) => `<div class="row"><div class="grow"><div class="small muted">${l}</div><b>${esc(x.name || '–')}</b></div>${x.tel ? `<a class="btn sec" href="tel:${esc(x.tel.replace(/[^\d+]/g, ''))}">${esc(x.tel)}</a>` : ''}</div>`).join('');
const ivKey = (kunde, art) => (kunde || '').toLowerCase() + (art === 'w' ? '|wartung' : '');   // Wartung hat eigene Intervalle
function loadIntervals(kunde, art) { let all = {}; try { all = JSON.parse(localStorage.getItem('sn-intervals') || '{}'); } catch { } return clone(all[ivKey(kunde, art)] || { def: CHECKLIST.interval || 12, byFam: {} }); }
function saveIntervals(c) { if (!c.kunde) return; let all = {}; try { all = JSON.parse(localStorage.getItem('sn-intervals') || '{}'); } catch { } all[ivKey(c.kunde, c.art)] = c.intervals; localStorage.setItem('sn-intervals', JSON.stringify(all)); }
const famInterval = (c, fam) => c.intervals?.byFam?.[fam] ?? c.intervals?.def ?? 12;
const intervalFor = (c, d) => d.interval ?? famInterval(c, d.fam);
const lastDone = d => Math.max(0, ...Object.values(d.ans).map(a => a.doneAt || 0));
function nextDue(c, d) { const b = new Date(lastDone(d) || startOf(c) || Date.now()); b.setDate(1); b.setMonth(b.getMonth() + intervalFor(c, d)); return `${pad(b.getMonth() + 1)}/${b.getFullYear()}`; }
const IV_OPTS = [1, 3, 6, 12, 18, 24, 36];
const ivSelect = (key, val, locked, inherit) => `<select class="inp" style="min-height:44px;width:auto" data-iv="${key}" ${locked ? 'disabled' : ''}>${inherit ? `<option value="" ${val == null ? 'selected' : ''}>${inherit}</option>` : ''}${IV_OPTS.map(m => `<option value="${m}" ${val === m ? 'selected' : ''}>${m} Monat${m === 1 ? '' : 'e'}</option>`).join('')}</select>`;
const zustandOk = z => (z?.photos || []).length > 0 || (z?.noPhoto?.on && (z.noPhoto.reason || '').trim());
function stage(c) {
  if (c.closed?.at) return 4;
  if (c.ue?.doneAt) return 3;
  if (c.devices.length && c.devices.every(d => devDone(c, d)) && zustandOk(c.zustand.nachher)) return 2;
  return 1;
}
function ueMissing(u) {
  const m = [];
  if (!u.funk) m.push('Funktionstest: Ja oder Nein');
  if (u.funk === 'nein' && !(u.funkText || '').trim()) m.push('Grund, warum kein Funktionstest');
  if (!u.prod) m.push('Produktionsbedingungen: Ja oder Nein');
  if (u.prod === 'nein') {
    if (!u.prodReason) m.push('Grund wählen, warum kein Produktionstest');
    else if (u.prodReason === 'Sonstiges' && !(u.prodText || '').trim()) m.push('„Sonstiges“ beschreiben');
    if (!(u.ersatz || '').trim()) m.push('Beschreiben, wie ersatzweise getestet wurde');
  }
  if (!(u.photos || []).length) {
    if (u.noPhoto?.on) { if (!(u.noPhoto.reason || '').trim()) m.push('Grund angeben, warum kein Foto möglich ist'); }
    else m.push('Pflichtfoto vom laufenden Gerät');
  }
  return m;
}
function ueSentence(c) {
  const u = c.ue || {}; if (c.closed?.at && u.sentence) return u.sentence;
  const d = fmtD(u.doneAt || Date.now()); const p = [];
  if (u.funk === 'ja') p.push('Ein Funktionstest wurde durchgeführt.');
  if (u.funk === 'nein') p.push(`Ein Funktionstest war nicht möglich: ${u.funkText || '…'}.`);
  if (u.prod === 'ja') p.push(`Die Geräte wurden am ${d} unter realen Produktionsbedingungen getestet.`);
  if (u.prod === 'nein') { const g = u.prodReason === 'Sonstiges' ? (u.prodText || '…') : (u.prodReason || '…'); p.push(`Ein Test unter realen Produktionsbedingungen war am ${d} nicht möglich (Grund: ${g}). Ersatzweise: ${u.ersatz || '…'}.`); }
  p.push('Die Geräte wurden im dokumentierten Zustand übergeben.');
  return p.join(' ');
}

/* ------------------------------------------------------------ Fotos */
async function addPhoto(file, label) {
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
  await DB.put('photos', { id, blob, ts, label, caseId: ui.caseId });
  photoURL.set(id, URL.createObjectURL(blob)); photoMeta.set(id, { ts, label });
  return id;
}
async function loadPhotos() { for (const p of await DB.all('photos')) { photoURL.set(p.id, URL.createObjectURL(p.blob)); photoMeta.set(p.id, { ts: p.ts, label: p.label }); } }
function photoGrid(list, need, ctx, locked) {
  const items = (list || []).map(id => `<div class="ph"><img src="${photoURL.get(id) || ''}" alt="Foto ${esc(photoMeta.get(id)?.label)}">${locked ? '' : `<button class="x" data-act="delPhoto" data-ctx="${ctx}" data-id="${id}" aria-label="Foto löschen">×</button>`}</div>`);
  if (!locked) {
    const missing = Math.max(0, need - (list || []).length);
    for (let i = 0; i < Math.max(missing, 1); i++) {
      const req = i < missing;
      items.push(`<label class="slot ${req ? 'req' : ''}">${ICON.cam}${req ? 'Pflichtfoto' : 'weiteres Foto'}<input type="file" accept="image/*" capture="environment" data-photo="${ctx}"></label>`);
    }
  }
  return `<div class="photos">${items.join('')}</div>`;
}
function noPhotoBox(obj, ctx) {
  if (!obj?.on) return `<button class="btn ghost small" data-act="noPhoto" data-ctx="${ctx}">Foto nicht möglich?</button>`;
  return `<div class="followup"><div class="h">Foto nicht möglich – wird im Bericht markiert</div>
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
  return null;
}

/* ------------------------------------------------------------ Views */
// Hauptseiten haben links das Menü, Einsatz-Seiten einen Zurück-Knopf (zurück zur zuletzt benutzten Hauptseite)
const TABS = { home: ['Übersicht', 'plan'], erledigt: ['Erledigt', 'done'], zeiten: ['Zeiten', 'clock'], kunden: ['Kunden', 'people'], settings: ['Einstellungen', 'gear'] };
const topbar = (title, back) => `<header class="top">${back ? `<button class="back" data-act="go" data-view="${back === 'home' ? ui.tab : back}">‹ Zurück</button>` : ''}<div class="title">${esc(title)}</div><div class="net ${navigator.onLine ? 'on' : ''}"><i></i><span>${navigator.onLine ? 'Online' : 'Offline'}</span></div></header>`;
const shell = html => topbar('ServiceNotes') + `<div class="shell"><nav class="side">${Object.entries(TABS).map(([k, [n, i]]) => `<button class="${ui.view === k ? 'on' : ''}" data-act="go" data-view="${k}">${ICON[i]}<span>${n}</span></button>`).join('')}</nav><main class="wrap">${html}</main></div>`;
const V = {};

function caseCard(c) {
  if (c.v !== 2) return `<div class="card case"><div class="main"><b>${esc(c.kunde)}</b><div class="small muted">Testeinsatz aus Version 0.1 – nicht mehr bearbeitbar</div></div><button class="btn sec small" data-act="delOld" data-id="${c.id}">Löschen</button></div>`;
  const ph = phase(c), n = c.devices.length, done = c.devices.filter(d => devDone(c, d)).length;
  const st = ph === 'done' ? `<span class="small muted">${fmtD(c.closed.at)}</span>` : ph === 'run' ? '<span class="badge b-run">In Arbeit</span>' : '<span class="badge b-open">Geplant</span>';
  const info = [ortOf(c), ARTEN[c.art].name, ph === 'run' && n ? `${done}/${n} Geräte` : n ? nOf(n, 'Gerät', 'Geräte') : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="card case" data-act="open" data-id="${c.id}"><div class="main"><b>${esc(c.kunde || 'Kunde noch offen')}</b><div class="small muted">${info}</div><div class="small muted">${esc(c.parent || 'ohne Parent-Case')}</div></div>${st}</div>`;
}
const secHead = (t, cls = '') => `<h2 class="sec ${cls}">${t}</h2>`;

// Übersicht: nur was läuft und was ansteht. Erledigtes liegt unter „Erledigt“.
V.home = () => {
  const v2 = cases.filter(c => c.v === 2), old = cases.filter(c => c.v !== 2);
  const run = v2.filter(c => phase(c) === 'run').sort((a, b) => (startOf(b) || b.createdAt) - (startOf(a) || a.createdAt));
  const plan = v2.filter(c => phase(c) === 'plan').sort((a, b) => (a.woche || '9') < (b.woche || '9') ? -1 : 1);
  const now = monday(today()), groups = new Map();
  plan.forEach(c => { const k = !c.woche ? 'Ohne Termin' : c.woche < now ? 'Termin vorbei, noch nicht gestartet' : (c.woche === now ? 'Diese Woche · ' : c.woche === addDays(now, 7) ? 'Nächste Woche · ' : '') + kwLabel(c.woche); groups.set(k, [...(groups.get(k) || []), c]); });
  return shell(`<div class="row"><div class="grow"><h1>Übersicht</h1><div class="small muted">Heute ${fmtD(Date.now())} · ${kwName(now)}</div></div><button class="btn pri" data-act="newCase">+ Neuer Einsatz</button></div>
    ${CHECKLIST.demo ? `<div class="lockinfo" style="background:var(--warnbg);color:var(--warnfg)">${ICON.warn}<span>Es ist nur die <b>Demo-Checkliste</b> aktiv. Importiere deine Checklisten-Datei in den Einstellungen.</span></div>` : ''}
    ${bkBanner()}
    ${run.length ? secHead('In Bearbeitung') + run.map(caseCard).join('') : ''}
    ${[...groups].map(([k, l]) => secHead(esc(k), k.startsWith('Termin') ? 'late' : '') + l.map(caseCard).join('')).join('')}
    ${old.map(caseCard).join('')}
    ${run.length || plan.length || old.length ? '' : `<div class="card muted">${cases.length ? 'Gerade steht nichts an.' : 'Noch keine Einsätze.'} Leg deinen nächsten Einsatz ruhig schon mit Kalenderwoche an.</div>`}`);
};

const searchBox = ph => `<div class="search">${ICON.search}<input placeholder="${ph}" data-bind="search" value="${esc(ui.search)}"></div>`;
const hit = (...txt) => txt.join(' ').toLowerCase().includes(ui.search.trim().toLowerCase());
V.erledigt = () => {
  const all = cases.filter(c => c.v === 2 && phase(c) === 'done').sort((a, b) => b.closed.at - a.closed.at);
  const list = all.filter(c => hit(c.kunde, c.parent, ortOf(c), ARTEN[c.art].name, ...c.devices.map(d => d.sn)));
  let y = 0;
  return shell(`<div><h1>Erledigt</h1><div class="small muted">${nOf(all.length, 'abgeschlossener Einsatz', 'abgeschlossene Einsätze')}</div></div>
    ${all.length ? searchBox('Kunde, Case oder Seriennummer') : ''}
    ${list.map(c => { const j = new Date(c.closed.at).getFullYear(); const h = j !== y ? secHead(j) : ''; y = j; return h + caseCard(c); }).join('') || `<div class="card muted">${all.length ? 'Keine Treffer.' : 'Abgeschlossene Einsätze landen automatisch hier.'}</div>`}`);
};

V.zeiten = () => {
  const rang = { run: 0, plan: 1, done: 2 };
  const list = cases.filter(c => c.v === 2 && (phase(c) !== 'done' || hasReise(c))).sort((a, b) => rang[phase(a)] - rang[phase(b)] || (phase(a) === 'plan' ? ((a.woche || '9') < (b.woche || '9') ? -1 : 1) : stand(b) - stand(a)));
  return shell(`<div><h1>Zeiten</h1><div class="small muted">Nur für deinen Reisebericht. Steht nie im Kundenbericht.</div></div>
    ${list.map(c => { const t = reiseTage(c); return `<div class="card case" data-act="openZeiten" data-id="${c.id}"><div class="main"><b>${esc(c.kunde || 'Kunde noch offen')}</b><div class="small muted">${t.length ? `${dm(t[0])}${t.length > 1 ? '–' + dm(t[t.length - 1]) : ''} · ${nOf(t.length, 'Tag', 'Tage')}` : 'Noch keine Zeiten'} · ${esc(c.parent || 'ohne Parent-Case')}</div></div>${phase(c) === 'run' ? '<span class="badge b-run">In Arbeit</span>' : phase(c) === 'plan' ? `<span class="badge b-open">${c.woche ? kwName(c.woche) : 'Geplant'}</span>` : '<span class="badge b-ok">Erledigt</span>'}</div>`; }).join('') || '<div class="card muted">Zeiten gehören immer zu einem Einsatz. Leg zuerst einen an.</div>'}`);
};
V.reise = () => {
  const c = cur(), heute = today(), tage = reiseTage(c), zeigen = [...new Set([heute, ...tage])].sort().reverse();
  const karte = d => {
    const r = tagCalc(c, d), next = evNext(c, d);
    return `<div class="card stack"><div class="row"><h2 class="grow">${d === heute ? 'Heute · ' : ''}${wtag(d)} ${dm(d)}</h2></div>
      ${r.p.length ? `<div class="zt">${r.p.map(x => `${x.e ? `<button class="zt-e" data-act="evEdit" data-d="${d}" data-id="${esc(x.e.id)}"><b>${x.t}</b><span class="grow">${esc(x.n)}</span><span class="small muted">ändern</span></button>` : `<div class="zt-e"><b>${x.t}</b><span class="grow">Weiter vom Vortag</span></div>`}
        ${x.bis ? `<div class="zt-s ${x.kat || 'null'}"><span class="grow">${x.kat ? KAT[x.kat] : 'zählt nicht'}</span>${x.kat ? `<b>${std(x.min)}</b>` : ''}</div>` : ''}`).join('')}${c.reise.tage[d]?.ueber && r.p[r.p.length - 1].kat ? `<div class="zt-e"><b>24:00</b><span class="grow">Geht am nächsten Tag weiter</span><button class="btn ghost small" data-act="ueber" data-d="${d}">aufheben</button></div>` : ''}</div>` : ''}
      ${c.reise?.tage?.[d]?.ueber ? '' : `<div class="field">${r.p.length ? 'Als Nächstes' : 'Womit geht der Tag los?'}<div class="chips">${next.map((a, i) => `<button class="chip ${i === 0 && (r.offen || !r.p.length) ? 'on' : ''}" data-act="evAdd" data-d="${d}" data-a="${a}">${EV[a][0]}</button>`).join('')}<button class="chip" data-act="evAdd" data-d="${d}" data-a="">Anderes …</button></div></div>`}
      ${r.offen && d !== heute ? `<div class="lockinfo" style="background:var(--warnbg);color:var(--warnfg)">${ICON.warn}<span class="grow">Der Tag hat noch kein Ende. Die Zeit nach ${r.p[r.p.length - 1].t} zählt noch nicht.</span></div>` : ''}
      ${r.offen ? `<button class="btn ghost small" data-act="ueber" data-d="${d}">Geht über Mitternacht weiter (z. B. Nachtflug)</button>` : ''}</div>`;
  };
  const ges = { fahrt: 0, reise: 0, arbeit: 0 };
  const zeilen = tage.map(d => { const { sum } = tagCalc(c, d); Object.keys(ges).forEach(k => ges[k] += sum[k]); return `<tr><td>${wtag(d)} ${dm(d)}</td>${Object.keys(KAT).map(k => `<td>${sum[k] ? std(sum[k]) : '–'}</td>`).join('')}</tr>`; }).join('');
  return topbar('Zeiten · ' + (c.kunde || 'Einsatz'), ui.tab === 'zeiten' ? 'home' : 'case') + `<main class="wrap">
    <div class="small muted">Nur für deinen Reisebericht. Steht nie im Kundenbericht und lässt sich auch nach dem Abschluss noch ändern.</div>
    ${karte(zeigen.includes(heute) ? heute : zeigen[0])}
    ${tage.length ? `<div class="card stack"><h2>Stunden zum Abschreiben</h2><table class="ztab"><thead><tr><th>Tag</th>${Object.values(KAT).map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${zeilen}</tbody><tfoot><tr><td>Gesamt</td>${Object.keys(KAT).map(k => `<td>${std(ges[k])}</td>`).join('')}</tr></tfoot></table>
      <pre id="zt-text" hidden>${esc(reiseText(c))}</pre><button class="btn sec" data-act="copy" data-target="zt-text">${ICON.copy} Alles als Text kopieren</button></div>` : ''}
    ${zeigen.filter(d => d !== heute).map(karte).join('')}
    <button class="btn sec" data-act="tagAdd">+ Anderer Tag</button></main>`;
};

// Kunden ergeben sich aus den Einsätzen, es gibt keine zweite Datenhaltung. Der neueste Einsatz mit Angaben zählt.
function kundenListe() {
  const m = new Map();
  cases.filter(c => c.v === 2 && c.kunde).sort((a, b) => b.createdAt - a.createdAt).forEach(c => { const k = c.kunde.trim().toLowerCase(); if (!m.has(k)) m.set(k, []); m.get(k).push(c); });
  return [...m.values()].map(list => {
    const first = f => list.find(f), a = first(c => addrLines(c).length), o = { list, kunde: list[0].kunde, land: first(c => c.land)?.land || '' };
    if (a) o.adr = a.adr || { str: a.adresse, plz: '', ort: '' };
    KONTAKTE.forEach(([k]) => { const c = first(c => kontaktOf(c, k).name || kontaktOf(c, k).tel); if (c) o[k] = kontaktOf(c, k); });
    return o;
  }).sort((a, b) => a.kunde.localeCompare(b.kunde, 'de'));
}
V.kunden = () => {
  const all = kundenListe(), list = all.filter(k => hit(k.kunde, ...addrLines(k), k.land, k.kontakt?.name, k.resp?.name));
  const dueKey = s => s.slice(3) + s.slice(0, 2);
  return shell(`<div><h1>Kunden</h1><div class="small muted">Entsteht automatisch aus deinen Einsätzen.</div></div>
    ${all.length ? searchBox('Kunde, Ort oder Ansprechpartner') : ''}
    ${list.map(k => { const l = k.list.find(c => c.closed?.at && c.devices.length), due = l && l.devices.map(d => nextDue(l, d)).sort((a, b) => dueKey(a) < dueKey(b) ? -1 : 1)[0];
      return `<div class="card stack"><div class="row"><div class="grow"><h2>${esc(k.kunde)}</h2><div class="small muted">${[...addrLines(k), k.land].filter(Boolean).map(esc).join(', ') || 'Noch keine Adresse'}</div></div>${due ? `<span class="badge b-open">${ARTEN[l.art].next.split(' ')[1]} ${due}</span>` : ''}</div>
      ${kontaktHtml(k)}
      <details><summary>${nOf(k.list.length, 'Einsatz', 'Einsätze')}</summary><div class="stack" style="margin-top:10px">${k.list.map(c => `<button class="btn sec" style="justify-content:space-between" data-act="open" data-id="${c.id}"><span>${esc(ARTEN[c.art].name)}</span><span class="small muted">${{ done: 'erledigt ' + fmtD(c.closed?.at || 0), run: 'in Arbeit', plan: c.woche ? kwName(c.woche) : 'geplant' }[phase(c)]}</span></button>`).join('')}</div></details>
      <button class="btn ghost" data-act="newCase" data-id="${k.list[0].id}">Neuer Einsatz bei diesem Kunden</button></div>`; }).join('') || `<div class="card muted">${all.length ? 'Keine Treffer.' : 'Sobald du einen Einsatz mit Kundennamen anlegst, steht der Kunde hier.'}</div>`}`);
};

V.settings = () => { const cl = CHECKLIST; return shell(`<h1>Einstellungen</h1>
    ${bkCard()}
    <div class="card stack"><div class="lbl">Checklisten</div>
      <div class="small"><b>${esc(cl.name)}</b>${cl.demo ? '' : ` · Stand ${esc(cl.version)} · ${(cl.families || []).length} Gerätefamilien`}</div>
      ${cl.importedAt ? `<div class="small muted">Importiert am ${fmtDT(cl.importedAt)}. Liegt nur auf diesem Gerät.</div>` : ''}
      <label class="btn sec">Checklisten-Datei importieren (.json)<input type="file" accept=".json,application/json" data-checklist hidden></label>
    </div>
    <div class="card stack"><div class="lbl">Bericht</div>
      <label class="field">Dein Name (steht im Bericht)<input class="inp" data-bind="set.name" value="${esc(settings.name)}" placeholder="Vorname Nachname"></label>
      <label class="field">Firma<input class="inp" data-bind="set.firma" value="${esc(settings.firma)}" placeholder="Firmenname"></label>
    </div>
    <div class="muted small">ServiceNotes Version ${APP_VERSION} · Alles bleibt auf diesem Gerät.</div>`);
};

// Ein Formular für Anlegen und Bearbeiten
function caseForm(c) {
  const t = (id, label, val, ph = '', attr = '') => `<label class="field">${label}<input class="inp" id="nc-${id}" value="${esc(val)}" placeholder="${ph}" autocomplete="off" ${attr}></label>`;
  const adr = c.adr || { str: c.adresse, plz: '', ort: '' }, now = monday(today());
  const wochen = Array.from({ length: 53 }, (_, i) => addDays(now, i * 7)); if (c.woche && !wochen.includes(c.woche)) wochen.unshift(c.woche);
  return `<div class="card stack">
    <div class="field">Einsatzart<div class="chips" id="nc-art">${Object.entries(ARTEN).map(([k, a]) => `<button class="chip ${k === (c.art || 'wk') ? 'on' : ''}" data-act="pickArt" data-k="${k}">${a.name}</button>`).join('')}</div></div>
    <div class="grid2"><label class="field">Geplant für<select class="inp" id="nc-woche"><option value="">Noch kein Termin</option>${wochen.map(w => `<option value="${esc(w)}" ${w === c.woche ? 'selected' : ''}>${kwLabel(w)}</option>`).join('')}</select></label>
      ${t('parent', 'Parent-Case-Nr.', c.parent, 'z. B. CAS43000-2026')}</div></div>
  <div class="card stack"><div class="lbl" style="margin:0">Kunde</div>
    ${t('kunde', 'Firma', c.kunde, 'Wird beim Excel-Import automatisch übernommen', 'list="nc-kunden" data-kunde')}<datalist id="nc-kunden">${kundenListe().map(k => `<option value="${esc(k.kunde)}">`).join('')}</datalist>
    ${t('str', 'Straße und Hausnummer', adr.str)}
    <div class="grid-ort">${t('plz', 'Postleitzahl', adr.plz)}${t('ort', 'Stadt', adr.ort)}${t('land', 'Land', c.land)}</div></div>
  ${KONTAKTE.map(([k, l]) => { const x = kontaktOf(c, k); return `<div class="card stack"><div class="lbl" style="margin:0">${l}</div><div class="grid2">${t(k + '-name', 'Name', x.name)}${t(k + '-tel', 'Telefon', x.tel, '', 'type="tel"')}</div></div>`; }).join('')}`;
}
function readForm() {
  const v = id => $('#nc-' + id).value.trim();
  return { art: document.querySelector('#nc-art .chip.on').dataset.k, woche: v('woche'), parent: v('parent'), kunde: v('kunde'), land: v('land'),
    adr: { str: v('str'), plz: v('plz'), ort: v('ort') }, ...Object.fromEntries(KONTAKTE.map(([k]) => [k, { name: v(k + '-name'), tel: v(k + '-tel') }])) };
}
V.newcase = () => topbar('Neuer Einsatz', 'home') + `<main class="wrap">${caseForm(ui.prefill || {})}
  <button class="btn pri big" data-act="createCase">Einsatz anlegen</button></main>`;
V.edit = () => topbar('Einsatz bearbeiten', 'case') + `<main class="wrap">${caseForm(cur())}
  <button class="btn pri big" data-act="saveCase">Änderungen speichern</button></main>`;

function zustandCard(c, which) {
  const z = c.zustand[which]; const ok = zustandOk(z); const locked = !!c.closed?.at;
  const title = which === 'vorher' ? 'Kundenzustand vorher' : 'Kundenzustand nachher';
  const sub = which === 'vorher' ? 'Verkabelung, Einstellungen, Produkt – so wie du es vorgefunden hast. Pro Linie reicht ein Foto.' : 'Derselbe Blick: alles wieder so wie vorgefunden.';
  return `<div class="card stack" ${ok ? '' : 'style="outline:2px solid var(--bad)"'}><div class="row"><h2 class="grow">${title}</h2>${ok ? `<span class="badge b-ok">✓ erledigt</span>` : '<span class="badge b-def">Pflicht</span>'}</div>
    <div class="small muted">${sub}</div>${photoGrid(z.photos, z.noPhoto?.on ? 0 : 1, which, locked)}${!locked && (!(z.photos || []).length || z.noPhoto?.on) ? noPhotoBox(z.noPhoto, which) : ''}</div>`;
}

V.case = () => {
  const c = cur(); const sg = stage(c); const locked = !!c.closed?.at;
  const done = c.devices.filter(d => devDone(c, d)).length, n = c.devices.length;
  const started = !!startOf(c);
  const st = (i, name, sub) => { const cls = sg > i ? 'done' : sg === i ? 'now' : 'lock';
    return `<button class="stage ${cls}" ${cls === 'lock' ? 'disabled' : ''} data-act="${i === 1 ? 'noop' : i === 2 ? 'goUe' : 'goSign'}"><b>${cls === 'lock' ? ICON.lock + ' ' : cls === 'done' ? '✓ ' : ''}${name}</b><span>${sub}</span></button>`; };
  const q = ui.search.trim(), qd = digits(q);
  let devs = c.devices.filter(d => !q || (qd && digits(d.sn).includes(qd)) || d.sn.toLowerCase().includes(q.toLowerCase()) || (d.typ || '').toLowerCase().includes(q.toLowerCase()));
  if (ui.filter === 'offen') devs = devs.filter(d => !devDone(c, d));
  if (ui.filter === 'erledigt') devs = devs.filter(d => devDone(c, d));
  if (ui.filter === 'probleme') devs = devs.filter(d => devDone(c, d) && devStatus(c, d) !== 'ok');
  const groups = {};
  const byLine = ui.group === 'linie';
  const keyOf = d => byLine ? (d.linie || '~') : (mitFam(c) ? d.fam : 'alle');
  devs.forEach(d => { const k = keyOf(d); (groups[k] = groups[k] || []).push(d); });
  const famOrder = [...(c.checklist.families || []).map(f => f.id), c.checklist.fallback?.id, 'alle'];
  const sortKeys = byLine ? (a, b) => (a === '~') - (b === '~') || a.localeCompare(b, 'de', { numeric: true }) : (a, b) => famOrder.indexOf(a) - famOrder.indexOf(b);
  const rows = Object.keys(groups).sort(sortKeys).map(k => {
    const all = c.devices.filter(d => keyOf(d) === k);
    const name = byLine ? (k === '~' ? 'Noch keiner Linie zugeordnet' : k) : (famObj(c, k)?.name || k);
    const head = (byLine || mitFam(c)) ? `<div class="lbl" style="margin:12px 0 2px">${esc(name)} · ${all.filter(d => devDone(c, d)).length} / ${all.length} erledigt</div>` : '';
    return head + groups[k].map(d => {
      const s = devStatus(c, d); const sel = ui.selected.has(d.id);
      return `<div class="dev">${ui.selecting ? `<button class="cb ${sel ? 'on' : ''}" data-act="sel" data-id="${d.id}" aria-label="auswählen">${sel ? '<span style="color:#111">' + ICON.check + '</span>' : ''}</button>` : ''}
        <div class="main" data-act="openDev" data-id="${d.id}"><div class="sn">${esc(d.sn)}</div><div class="meta">${esc(d.typ || 'ohne Typ')}${d.linie && !byLine ? ' · ' + esc(d.linie) : ''}${d.child ? ' · ' + esc(d.child) : ''}${d.bulk ? ' · Sammel-Abschluss' : ''}</div></div>${badge(s)}</div>`;
    }).join('');
  }).join('');
  const nextHint = !n ? 'Noch keine Geräte' : done < n ? `Noch ${n - done} Gerät${n - done === 1 ? '' : 'e'} offen` : 'Noch: Kundenzustand nachher';
  return topbar(c.kunde || 'Einsatz', 'home') + `<main class="wrap">
    ${bkBanner()}
    <div class="card stack"><div class="row" style="align-items:flex-start"><div class="grow"><h2>${esc(c.kunde || 'Kunde noch offen')}</h2><div class="small muted">${[...addrLines(c), c.land].filter(Boolean).map(esc).join(', ')}</div>
        <div class="small muted">${[ARTEN[c.art].name, c.parent || 'ohne Parent-Case', c.woche ? kwLabel(c.woche) : ''].filter(Boolean).map(esc).join(' · ')}</div></div>${locked ? '' : '<button class="btn sec" data-act="go" data-view="edit">Bearbeiten</button>'}</div>
      ${kontaktHtml(c)}</div>
    ${started ? zustandCard(c, 'vorher') : `<div class="card stack"><button class="btn pri big" data-act="startCase">Beim Kunden angekommen – Einsatz starten</button><div class="small muted">Danach: Kundenzustand fotografieren, dann sind die Checklisten frei. Die Geräteliste kannst du jetzt schon laden.</div></div>`}
    ${(() => { const r = tagCalc(c, today()), l = r.p[r.p.length - 1]; return `<div class="card row"><div class="grow"><b>Meine Zeiten</b><div class="small muted">${l ? `Heute zuletzt: ${esc(l.n)} ${l.t}` : 'Heute noch nichts eingetragen'}</div></div><button class="btn sec" data-act="go" data-view="reise">${ICON.clock} Öffnen</button></div>`; })()}
    <div class="stages">${st(1, 'Geräte', `${done} / ${n} erledigt`)}${st(2, 'Übergabe-Check', sg >= 2 ? (c.ue?.doneAt ? 'erledigt' : 'jetzt dran') : 'nach allen Geräten')}${st(3, 'Abschluss', sg >= 3 ? (c.closed?.at ? 'erledigt' : 'jetzt dran') : 'nach Übergabe')}</div>
    ${locked ? `<button class="btn ok big" data-act="go" data-view="done">Bericht &amp; CE-Übertragung</button>` : ''}
    <div class="card stack">
      <div class="row"><h2 class="grow">Geräte</h2>${locked ? '' : `<button class="btn sec small" data-act="addDev">+ Gerät</button>`}</div>
      ${!unlocked(c) && !locked ? `<div class="lockinfo">${ICON.lock}<span>Checklisten sind gesperrt, bis der Einsatz gestartet und der Kundenzustand vorher fotografiert ist.</span></div>` : ''}
      ${n ? `<div class="progress"><i style="width:${Math.round(done / n * 100)}%"></i></div>` : ''}
      ${n === 0 ? `<div class="stack"><div class="muted small">${mitFam(c) ? 'Lade die Geräteliste aus CE (Excel, unbearbeitet) oder füg Geräte einzeln hinzu.' : 'Füg das Gerät mit „+ Gerät“ hinzu.'}</div>
        <label class="btn pri">CE-Geräteliste importieren (Excel)<input type="file" accept=".xlsx,.csv,text/csv" data-import hidden></label></div>` : `
      <div class="search">${ICON.search}<input inputmode="numeric" placeholder="Ziffern der Seriennummer, z. B. 0091 oder 580" data-bind="search" value="${esc(ui.search)}"></div>
      <div class="row wrap-r"><span class="small muted">Ansicht:</span>${[['typ', 'nach Typ'], ['linie', 'nach Linie']].map(([g, l]) => `<button class="chip ${ui.group === g ? 'on' : ''}" data-act="group" data-g="${g}">${l}</button>`).join('')}</div>
      <div class="row wrap-r">${['alle', 'offen', 'erledigt', 'probleme'].map(f => `<button class="chip ${ui.filter === f ? 'on' : ''}" data-act="filter" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}<span class="grow"></span>
        ${locked ? '' : `<button class="btn ghost" data-act="selMode">${ui.selecting ? 'Fertig' : 'Auswählen'}</button>`}</div>
      ${ui.selecting ? `<div class="followup" style="background:var(--accentbg)"><b style="color:var(--accentfg)">${ui.selected.size} ausgewählt</b>
        <div class="small">Sammel-Abschluss „Alles OK“ für die ausgewählten Geräte. Nur machen, wenn du jedes davon tatsächlich geprüft hast. Steht so im Bericht. Geht nicht bei Checklisten mit Pflichtfotos.</div>
        <div class="grid2"><button class="btn sec" data-act="bulkLinie" ${ui.selected.size ? '' : 'disabled'}>Linie zuweisen</button><button class="btn ok" data-act="bulk" ${ui.selected.size ? '' : 'disabled'}>Alles OK für Auswahl</button></div></div>` : ''}
      <div id="devlist">${rows || '<div class="muted small">Keine Treffer.</div>'}</div>`}
    </div>
    ${n ? (() => { const fams = [...new Set(c.devices.map(d => d.fam))];
      return `<div class="card stack"><div class="row"><h2 class="grow">${ARTEN[c.art].next}</h2></div>
      <div class="small muted">Steht bei jedem Gerät im Bericht. Wird für ${esc(c.kunde || 'diesen Kunden')} gemerkt.</div>
      <div class="row wrap-r"><b class="grow">Standard</b>${ivSelect('def', c.intervals?.def ?? 12, locked)}</div>
      ${mitFam(c) ? fams.map(f => `<div class="row wrap-r"><span class="grow">${esc(famObj(c, f)?.name || f)}</span>${ivSelect('fam:' + f, c.intervals?.byFam?.[f], locked, 'wie Standard')}</div>`).join('') : ''}</div>`; })() : ''}
    ${c.devices.length && c.devices.every(d => devDone(c, d)) ? zustandCard(c, 'nachher') : ''}
    ${locked ? '' : `<button class="btn ghost" style="color:var(--bad)" data-act="delCase">Einsatz löschen</button>`}
  </main>
  ${sg === 1 ? `<div class="bar"><div class="in"><span class="hint bad">${ICON.warn} ${nextHint}</span><button class="btn" disabled>${ICON.lock} Übergabe</button></div></div>`
    : !locked ? `<div class="bar"><div class="in"><span class="hint ok">${ICON.check} Alle Geräte erledigt</span><button class="btn pri" data-act="${sg === 2 ? 'goUe' : 'goSign'}">${sg === 2 ? 'Zum Übergabe-Check' : 'Zum Abschluss'}</button></div></div>` : ''}`;
};

function chipsField(label, list, field, val, ctxAct) {
  return `<div class="field">${label}<div class="chips">${list.map(r => `<button class="chip ${val === r ? 'on' : ''}" data-act="${ctxAct}" data-f="${field}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>`;
}
function partsBody(step, a) {
  const list = a.parts || [];
  return `<div class="field">Schnellauswahl (tippen = +1)<div class="chips">${(step.presets || []).map(p => `<button class="chip" data-act="partAdd" data-v="${esc(p)}">+ ${esc(p)}</button>`).join('')}</div></div>
    <div class="row"><input class="inp grow" id="part-free" placeholder="Anderes Teil (z. B. mit Artikelnummer)"><button class="btn sec" data-act="partFree">Hinzufügen</button></div>
    ${list.length ? `<div class="stack">${list.map((p, i) => `<div class="row" style="border:1px solid var(--line);border-radius:10px;padding:6px 10px"><b class="grow">${esc(p.name)}</b>
      <button class="btn ghost" style="min-height:40px" data-act="partQty" data-i="${i}" data-d="-1">−</button><b style="min-width:28px;text-align:center">${p.qty}</b><button class="btn ghost" style="min-height:40px" data-act="partQty" data-i="${i}" data-d="1">+</button>
      <button class="btn ghost" style="min-height:40px" data-act="partDel" data-i="${i}">✕</button></div>`).join('')}</div>` : ''}
    <div class="yn"><button class="btn ${a.st === 'ok' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="ok">Teile verbaut</button><button class="btn ${a.st === 'none' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="none">Keine Teile</button></div>`;
}
function stepBody(c, d, step, idx, a) {
  const isCheck = step.type === 'check';
  let h = `<div class="row"><span class="dot now">${idx + 1}</span><h2 class="grow">${esc(step.q)}</h2>${step.critical ? '<span class="badge b-run">entscheidet Bestanden</span>' : ''}</div>`;
  if (step.hint) h += `<div class="small muted" style="background:#F4F4F4;border-radius:10px;padding:8px 12px"><b>Hinweis (intern, nicht im Bericht):</b> ${esc(step.hint)}</div>`;
  if (step.type === 'parts') { h += partsBody(step, a); const miss = stepMissing(step, a);
    return h + `<div class="row" style="border-top:1px solid var(--line);padding-top:12px"><div class="missing grow ${miss.length ? '' : 'okk'}">${miss.length ? miss.map(x => `<span>${ICON.warn} ${esc(x)}</span>`).join('') : `<span>${ICON.check} Vollständig</span>`}</div>
    <button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="doneStep">${miss.length ? ICON.lock : ICON.check} Schritt abschließen</button></div>`; }
  if (step.photo) h += `<div class="field">Pflichtfoto${photoGrid(a.photos, a.noPhoto?.on ? 0 : step.photo, 'ans', false)}</div>${(a.photos || []).length < step.photo || a.noPhoto?.on ? noPhotoBox(a.noPhoto, 'ans') : ''}`;
  h += `<div class="yn"><button class="btn ${a.st === 'ok' ? 'ok' : 'sec'}" data-act="ans" data-f="st" data-v="ok">${isCheck ? 'Ja, erledigt' : 'OK'}</button><button class="btn ${a.st === 'nok' ? 'bad' : 'sec'}" data-act="ans" data-f="st" data-v="nok">${isCheck ? 'Nein' : 'Nicht OK'}</button></div>`;
  if (a.st === 'nok') {
    h += `<div class="followup"><div class="h">${step.critical ? 'Dieser Punkt entscheidet: Gerät gilt als nicht bestanden' : 'Auffälligkeit notieren'}</div>
      ${step.reasons ? chipsField('Was ist los?', step.reasons, 'reason', a.reason, 'ans') : ''}
      <label class="field">Notiz${step.reasons ? ' (optional, bei „Sonstiges“ Pflicht)' : ' (Pflicht)'}<input class="inp" data-bind="ans.note" value="${esc(a.note)}" placeholder="kurz und knapp"></label></div>`;
    if (!isCheck && !step.photo) h += `<div class="field">Foto vom Befund · Pflicht${photoGrid(a.photos, a.noPhoto?.on ? 0 : 1, 'ans', false)}</div>${!(a.photos || []).length || a.noPhoto?.on ? noPhotoBox(a.noPhoto, 'ans') : ''}`;
  }
  const miss = stepMissing(step, a);
  h += `<div class="row" style="border-top:1px solid var(--line);padding-top:12px"><div class="missing grow ${miss.length ? '' : 'okk'}">${miss.length ? miss.map(x => `<span>${ICON.warn} ${esc(x)}</span>`).join('') : `<span>${ICON.check} Vollständig</span>`}</div>
    <button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="doneStep">${miss.length ? ICON.lock : ICON.check} Schritt abschließen</button></div>`;
  return h;
}
function stepSummary(s, a) {
  if (s.type === 'parts') return a.st === 'none' ? 'Keine Teile' : partsTxt(a.parts || []);
  if (a.st === 'ok') return s.type === 'check' ? 'Ja' : 'OK';
  return `${s.type === 'check' ? 'Nein' : 'Nicht OK'}${a.reason ? ' · ' + a.reason : ''}${a.note ? ' · ' + a.note : ''}`;
}
function ceCard(c, d, locked) {
  const L = c.checklist.ce || DEMO_CHECKLIST.ce; const req = ceRequired(c, d);
  const f = (k, label, list) => `<div class="field">${label}${req ? ' (Pflicht)' : ''}${locked ? '' : `<div class="chips">${list.map(r => `<button class="chip" data-act="ceAdd" data-k="${k}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>`}
    <textarea class="inp" data-bind="ce.${k}" ${locked ? 'disabled' : ''} placeholder="Tippen oder oben auswählen">${esc(d.ce?.[k])}</textarea></div>`;
  return `<div class="card stack" style="outline:2px solid var(--bad)"><div class="row"><h2 class="grow">Texte für CE</h2><span class="badge b-def">${esc(flowOf(c, d))}</span></div>
    <div class="small muted">Genau diese drei Felder brauchst du später in CE. Kurz halten, du tippst sie ab.</div>
    ${f('desc', 'Description of Problem', L.description || [])}${f('cause', 'Cause of Problem', L.cause || [])}${f('sol', 'Solution of Problem', L.solution || [])}</div>`;
}

V.device = () => {
  const c = cur(), d = curDev(); const steps = stepsFor(c, d); const locked = !!c.closed?.at;
  const idx = steps.findIndex(s => !d.ans[s.id]?.doneAt);
  const pills = steps.map((s, i) => `<span class="pill ${d.ans[s.id]?.doneAt ? 'done' : i === idx ? 'now' : ''}"></span>`).join('');
  const lastDone = idx === -1 ? steps.length - 1 : idx - 1;
  const fam = mitFam(c) ? famObj(c, d.fam).name : ARTEN[c.art].name;
  const nextPhotoStep = idx === -1 ? -1 : steps.findIndex((s, i) => i >= idx && !d.ans[s.id]?.doneAt && ((s.photo && (d.ans[s.id]?.photos || []).length < s.photo && !d.ans[s.id]?.noPhoto?.on) || s.type === 'parts'));
  const allOkLabel = nextPhotoStep === idx ? '' : nextPhotoStep > idx ? `Alles OK bis Schritt ${nextPhotoStep + 1} (${steps[nextPhotoStep].type === 'parts' ? 'Teile' : 'Foto'})` : 'Alles OK';
  const cards = steps.map((s, i) => {
    const a = d.ans[s.id] || {};
    if (a.doneAt) return `<div class="card step-done"><span class="dot ${a.st === 'nok' ? '' : 'ok'}" style="${a.st === 'nok' ? 'background:var(--bad)' : ''}">${a.st === 'nok' ? '!' : ICON.check}</span><div class="grow"><b>${i + 1} · ${esc(s.q)}</b><div class="small muted">${esc(stepSummary(s, a))}${(a.photos || []).length ? ` · ${a.photos.length} Foto(s)` : ''}${a.noPhoto?.on ? ' · Foto nicht möglich' : ''}</div></div>
      <div class="small muted" style="text-align:right">${fmtT(a.doneAt)}${i === lastDone && !locked && !d.bulk ? `<br><button class="btn ghost small" style="min-height:34px;padding:0" data-act="undoStep" data-id="${s.id}">rückgängig</button>` : ''}</div></div>`;
    if (i === idx) return `<div class="card step-now">${stepBody(c, d, s, i, a)}</div>`;
    return `<div class="card step-lock">${ICON.lock}<span>${i + 1} · ${esc(s.q)}</span></div>`;
  }).join('');
  let tail = '';
  if (idx === -1) {
    if (needsPassQ(c, d)) tail += `<div class="card stack" style="outline:2px solid var(--warn)"><h2>Auffälligkeit notiert. Gerät trotzdem bestanden?</h2><div class="small muted">Z. B. gerissene Isolierplatte, aber Kalibrierung in Ordnung → „Ja“. Die Notiz bleibt für den Travel Report.</div>
      <div class="yn"><button class="btn ${d.pass === 'ja' ? 'ok' : 'sec'}" ${locked ? 'disabled' : ''} data-act="pass" data-v="ja">Ja, bestanden</button><button class="btn ${d.pass === 'nein' ? 'bad' : 'sec'}" ${locked ? 'disabled' : ''} data-act="pass" data-v="nein">Nein, durchgefallen</button></div></div>`;
    if ((!needsPassQ(c, d) || d.pass) && devFail(c, d)) tail += ceCard(c, d, locked);
    if (devDone(c, d)) {
      const nextOpen = c.devices.find(x => !devDone(c, x) && x.id !== d.id);
      tail += `<div class="card stack"><div class="row"><b class="grow">Ergebnis</b>${badge(devStatus(c, d))}</div><div class="small">Flow in CE: <b>${esc(flowOf(c, d))}</b></div>
        ${nextOpen ? `<button class="btn pri" data-act="openDev" data-id="${nextOpen.id}">Nächstes offenes Gerät: ${esc(nextOpen.sn)}</button>` : ''}<button class="btn sec" data-act="go" data-view="case">Zur Geräteliste</button></div>`;
    } else if (devFail(c, d) && ceRequired(c, d)) tail += `<div class="lockinfo">${ICON.warn}<span>Bitte die drei CE-Texte ausfüllen, dann ist das Gerät erledigt.</span></div>`;
  }
  return topbar(`SN ${d.sn}`, 'case') + `<main class="wrap">
    <div class="card stack"><div class="row"><div class="grow"><h2>${esc(d.sn)}</h2><div class="small muted">${esc(d.typ || '')}${d.child ? ' · Child-Case ' + esc(d.child) : ''}</div></div><span class="badge b-run">${esc(fam)}</span></div>
      ${locked ? (d.linie ? `<div class="small muted">${esc(d.linie)}</div>` : '') : `<div class="row wrap-r"><span class="small muted">Linie:</span>${[...new Set(c.devices.map(x => x.linie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true })).map(l => `<button class="chip ${d.linie === l ? 'on' : ''}" data-act="setLinie" data-v="${esc(l)}">${esc(l)}</button>`).join('')}<button class="chip" data-act="newLinie">+ Linie</button></div>`}
      <div class="row wrap-r"><span class="small muted grow">${ARTEN[c.art].next}: <b style="color:var(--text)">${nextDue(c, d)}</b> (${intervalFor(c, d)} Monate)</span>${ivSelect('dev', d.interval, locked, 'wie Gerätetyp (' + famInterval(c, d.fam) + ')')}</div>
      <div class="pills">${pills}</div><div class="small muted">${idx === -1 ? 'Alle Schritte erledigt' : `Schritt ${idx + 1} von ${steps.length}`}</div>
      ${idx !== -1 && !locked && allOkLabel ? `<button class="btn ok big" data-act="allOk">${ICON.check} ${allOkLabel}</button>` : ''}</div>
    ${d.bulk ? `<div class="lockinfo">${ICON.lock}<span>Per Sammel-Abschluss „Alles OK“ erledigt (${fmtDT(d.bulk)}). Steht so im Bericht.</span></div>` : ''}
    ${cards}
    <div class="card stack"><div class="row"><h2 class="grow">Weitere Fotos zum Gerät</h2><span class="small muted">optional, erscheinen im Bericht</span></div>${photoGrid(d.photos, 0, 'dev', locked)}</div>
    ${tail}
  </main>`;
};

V.ue = () => {
  const c = cur(); const u = c.ue; const locked = !!u.doneAt;
  const yn = (f, val) => `<div class="yn"><button class="btn ${val === 'ja' ? 'ok' : 'sec'}" ${locked ? 'disabled' : ''} data-act="ue" data-f="${f}" data-v="ja">Ja</button><button class="btn ${val === 'nein' ? 'warn' : 'sec'}" ${locked ? 'disabled' : ''} data-act="ue" data-f="${f}" data-v="nein">Nein</button></div>`;
  const miss = ueMissing(u);
  return topbar('Übergabe-Check', 'case') + `<main class="wrap">
    <div><h1>Übergabe-Check</h1><div class="muted small">Daraus wird der Satz, den der Kunde bestätigt.</div></div>
    <div class="card stack"><h2>Funktionstest durchgeführt?</h2>${yn('funk', u.funk)}
      ${u.funk === 'nein' ? `<label class="field">Warum nicht? (Pflicht)<input class="inp" data-bind="ue.funkText" value="${esc(u.funkText)}" ${locked ? 'disabled' : ''}></label>` : ''}</div>
    <div class="card stack" style="outline:2px solid var(--warn)"><h2>Unter realen Produktionsbedingungen getestet?</h2>${yn('prod', u.prod)}
      ${u.prod === 'nein' ? `<div class="field">Warum nicht? (Pflicht)<div class="chips">${PROD_REASONS.map(r => `<button class="chip ${u.prodReason === r ? 'on' : ''}" ${locked ? 'disabled' : ''} data-act="ue" data-f="prodReason" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>
      ${u.prodReason === 'Sonstiges' ? `<label class="field">Beschreibung<input class="inp" data-bind="ue.prodText" value="${esc(u.prodText)}"></label>` : ''}
      <label class="field">Ersatzweise getestet als (Pflicht)<input class="inp" data-bind="ue.ersatz" value="${esc(u.ersatz)}" placeholder="z. B. Probelauf im Leerlauf, 15 Min., ohne Störung" ${locked ? 'disabled' : ''}></label>` : ''}</div>
    <div class="card stack"><h2>Nachweis vom laufenden Gerät</h2><div class="small muted">Am besten mit Display oder Messwerten im Bild.</div>
      ${photoGrid(u.photos, u.noPhoto?.on ? 0 : 1, 'ue', locked)}${!locked && (!(u.photos || []).length || u.noPhoto?.on) ? noPhotoBox(u.noPhoto, 'ue') : ''}</div>
    <div class="card stack"><div class="lbl" style="color:var(--accentfg)">So steht's im Bericht</div><div class="quote" id="ue-sentence">„${esc(ueSentence(c))}“</div></div>
  </main>
  <div class="bar"><div class="in"><span class="hint ${miss.length ? 'bad' : 'ok'}" id="ue-hint">${locked ? ICON.check + ' Abgeschlossen ' + fmtT(u.doneAt) : miss.length ? ICON.warn + ' ' + esc(miss[0]) + (miss.length > 1 ? ` (+${miss.length - 1})` : '') : ICON.check + ' Alles vollständig'}</span>
    ${locked ? `${c.closed?.at ? '' : '<button class="btn sec" data-act="ueReopen">Bearbeiten</button>'}<button class="btn pri" data-act="goSign">Zum Abschluss</button>` : `<button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="ueDone" id="ue-btn">Übergabe abschließen</button>`}</div></div>`;
};

function counts(c) { const r = { ok: 0, note: 0, fail: 0 }; c.devices.forEach(d => r[devStatus(c, d)] = (r[devStatus(c, d)] || 0) + 1); return r; }

V.sign = () => {
  const c = cur(); const k = counts(c);
  if (c.closed?.at) return V.done();
  return topbar('Abschluss', 'case') + `<main class="wrap">
    <div><h1>Einsatz abschließen</h1><div class="muted small">Danach ist der Bericht gesperrt. Korrekturen gehen nur noch als Nachtrag.</div></div>
    <div class="card stack"><div class="lbl">Zusammenfassung</div>
      <div class="grid3"><div class="val ok" style="outline:0"><b>${k.ok}</b><small>OK</small></div><div class="val" style="background:var(--warnbg)"><b style="color:var(--warnfg)">${k.note}</b><small>OK mit Hinweis</small></div><div class="val bad" style="outline:0"><b>${k.fail}</b><small>nicht bestanden</small></div></div>
      <div class="quote small">${esc(ueSentence(c))}</div></div>
  </main>
  <div class="bar"><div class="in"><span class="hint muted small">Danach: PDF + CE-Übertragung</span><button class="btn ok" data-act="doClose">Einsatz abschließen</button></div></div>`;
};

function copyField(label, text, id) {
  return `<div class="field">${label}<div class="row" style="align-items:flex-start"><div class="quote grow" style="font-size:19px;font-weight:600;color:var(--text);white-space:pre-wrap" id="${id}">${esc(text)}</div>
    <button class="btn sec" data-act="copy" data-target="${id}" aria-label="${label} kopieren">${ICON.copy} Kopieren</button></div></div>`;
}
V.done = () => {
  const c = cur(); const k = counts(c);
  const byFlow = {}; c.devices.forEach(d => (byFlow[flowOf(c, d)] = byFlow[flowOf(c, d)] || []).push(d));
  const fails = c.devices.filter(d => devFail(c, d));
  return topbar('Bericht', 'case') + `<main class="wrap">
    <div class="card stack" style="outline:2px solid var(--ok)"><div class="row"><span class="dot ok">${ICON.check}</span><h2 class="grow">Abgeschlossen &amp; gesperrt</h2></div>
      <div class="small muted">Abgeschlossen am ${fmtDT(c.closed.at)} · ${k.ok} OK, ${k.note} mit Hinweis, ${k.fail} nicht bestanden</div></div>
    <button class="btn pri big" data-act="pdf">PDF-Bericht teilen / speichern</button>
    ${bk.dirtySince ? `<div class="card stack" style="outline:2px solid var(--warn)"><h2>Einsatz sichern</h2><div class="small muted">Dieser Stand liegt bisher nur auf dem iPad. Am besten jetzt gleich sichern.</div><button class="btn sec" data-act="backup">Alles sichern (eine Datei)</button></div>` : ''}
    <div class="card stack"><h2>CE-Übertragung</h2>
      ${Object.entries(byFlow).map(([f, list]) => `<div class="row"><b class="grow" style="font-family:ui-monospace,Menlo,monospace">${esc(f)}</b><span class="badge ${f.includes('failed') || f.includes('defective') ? 'b-def' : 'b-ok'}">${list.length} Gerät${list.length === 1 ? '' : 'e'}</span></div>`).join('')}
      <div class="small muted">Die Geräte ohne Texte jagst du einfach über den passenden Flow. Für die Geräte unten trägst du die drei Felder ein.</div>
      <button class="btn sec" data-act="csv">Liste als CSV (Excel) teilen</button></div>
    ${fails.map((d, i) => `<div class="card stack" style="outline:2px solid var(--bad)">
      <div class="row"><div class="grow"><div style="font-size:22px;font-weight:700">${esc(d.child || 'ohne Child-Case')}</div><div class="small muted">SN ${esc(d.sn)} · ${esc(d.typ || '')}</div></div><span class="badge b-def">${esc(flowOf(c, d))}</span></div>
      ${copyField('Description of Problem', d.ce?.desc || '–', 'cd' + i)}${copyField('Cause of Problem', d.ce?.cause || '–', 'cc' + i)}${copyField('Solution of Problem', d.ce?.sol || '–', 'cs' + i)}</div>`).join('')}
    <div class="card stack"><div class="lbl">Nachträge</div>
      ${(c.nachtraege || []).map(n => `<div class="small"><b>${fmtDT(n.at)}</b> · ${esc(n.text)}</div>`).join('') || '<div class="small muted">Keine. Nachträge erscheinen im PDF mit eigenem Zeitstempel.</div>'}
      <button class="btn sec" data-act="nachtrag">+ Nachtrag hinzufügen</button></div>
  </main>`;
};

/* ------------------------------------------------------------ Render */
function render() {
  if (!TABS[ui.view] && ui.view !== 'newcase' && (!cur() || cur().v !== 2)) ui.view = 'home';
  if (ui.view === 'edit' && cur().closed?.at) ui.view = 'case';
  if (TABS[ui.view]) ui.tab = ui.view;
  if (ui.view === 'device' && !curDev()) ui.view = 'case';
  $('#app').innerHTML = V[ui.view]();
}
function go(view) { ui.view = view; render(); window.scrollTo(0, 0); }

function modal(html) {
  const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false;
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

/* ------------------------------------------------------------ Aktionen */
function stepAns() { const c = cur(), d = curDev(); const s = stepsFor(c, d).find(x => !d.ans[x.id]?.doneAt); return s ? (d.ans[s.id] = d.ans[s.id] || {}) : {}; }
function curStep() { const c = cur(), d = curDev(); return stepsFor(c, d).find(x => !d.ans[x.id]?.doneAt); }
function newDevice(c, sn, typ, child) { return { id: uid(), sn, typ, fam: familyOf(c, typ), child: child || '', ans: {} }; }

const evOpts = sel => Object.entries(EV).map(([k, [n]]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${n}</option>`).join('');
function evPush(c, day, e) { c.reise = c.reise || { tage: {} }; const t = c.reise.tage[day] = c.reise.tage[day] || { e: [] }; t.e.push({ id: uid(), ...e }); }
// Liefert { a, t, kat?, txt? }, 'del' oder null. nurZeit: Ereignis steht schon fest
async function evModal(titel, e, nurZeit, loeschen) {
  const r = await modal(`<h2>${titel}</h2>
    ${nurZeit ? '' : `<label class="field">Was<select class="inp" name="a">${evOpts(e.a)}</select></label>`}
    <label class="field">Uhrzeit<input class="inp" type="time" name="t" value="${esc(e.t)}"></label>
    ${nurZeit ? '' : `<label class="field">Zeit danach zählt als<select class="inp" name="kat"><option value="auto">Automatisch (passend zum Eintrag)</option>${[...Object.entries(KAT), ['', 'Zählt nicht']].map(([k, n]) => `<option value="${k}" ${e.kat === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="field">Eigener Text (nur bei „Anderes“)<input class="inp" name="txt" value="${esc(e.txt)}" placeholder="z. B. Ankunft Werkstatt"></label>`}
    <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="t">Übernehmen</button></div>
    ${loeschen ? '<button class="btn ghost" style="color:var(--bad)" data-m="del">Eintrag löschen</button>' : ''}`);
  if (!r || r.action === 'del') return r && 'del';
  const a = r.a || e.a, out = { a, t: r.t.slice(0, 5) };
  if (r.kat !== undefined && r.kat !== 'auto') out.kat = r.kat;
  if (a === 'frei' && r.txt?.trim()) out.txt = r.txt.trim();
  return out;
}

const ACT = {
  noop() { },
  go(ds) { if (ds.view === 'case') ui.devId = null; if (TABS[ds.view]) ui.search = ''; go(ds.view); },
  open(ds) { ui.caseId = ds.id; ui.search = ''; ui.filter = 'alle'; ui.selecting = false; ui.selected.clear(); go('case'); },
  async delOld(ds) { if (!confirm('Testeinsatz aus Version 0.1 löschen?')) return; for (const p of await DB.all('photos')) if (p.caseId === ds.id) await DB.del('photos', p.id); await DB.del('cases', ds.id); cases = cases.filter(x => x.id !== ds.id); render(); },
  pickArt(ds) { document.querySelectorAll('#nc-art .chip').forEach(b => b.classList.toggle('on', b.dataset.k === ds.k)); },
  newCase(ds) { const k = ds.id && kundenListe().find(k => k.list[0].id === ds.id); ui.prefill = k ? { kunde: k.kunde, land: k.land, adr: k.adr, kontakt: k.kontakt, resp: k.resp } : null; go('newcase'); },
  async createCase() {
    const f = readForm();
    const c = { v: 2, id: uid(), createdAt: Date.now(), ...f, checklist: clone(CHECKLIST), times: {}, zustand: { vorher: {}, nachher: {} }, devices: [], ue: {}, closed: null, korrekturen: [], nachtraege: [], intervals: loadIntervals(f.kunde, f.art) };
    cases.push(c); await save(c, true); ui.caseId = c.id; ui.search = ''; ui.filter = 'alle'; go('case');
  },
  async saveCase() {
    const c = cur(), f = readForm(), artNeu = f.art !== c.art;
    if (artNeu && c.devices.some(d => devStarted(c, d))) {
      const r = await modal(`<h2>Einsatzart ändern?</h2><div>Es gibt schon bearbeitete Geräte. „${ARTEN[f.art].name}“ hat andere Prüfschritte: Gleiche Schritte bleiben erledigt, neue kommen offen dazu, weggefallene stehen nicht mehr im Bericht. Wechselst du zurück, sind sie wieder da.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Ändern</button></div>`);
      if (!r) return;
    }
    if ((f.kunde && !c.kunde) || (f.art === 'w') !== (c.art === 'w')) c.intervals = loadIntervals(f.kunde, f.art);
    if (artNeu) { delete c.ue.doneAt; c.devices.forEach(d => delete d.pass); }
    Object.assign(c, f); delete c.adresse; delete c.ap;
    await save(c, true); go('case'); toast('Gespeichert');
  },
  startCase() {
    const c = cur(); c.startedAt = Date.now(); save(c, true);
    if (!c.reise?.tage?.[today()]?.e.some(e => e.a === 'anKunde')) { evPush(c, today(), { a: 'anKunde', t: fmtT(Date.now()) }); saveReise(); toast('Gestartet. „Ankunft Kunde“ steht in deinen Zeiten.'); }
    render();
  },
  openZeiten(ds) { ui.caseId = ds.id; go('reise'); },
  async evAdd(ds) {
    // Heute: ein Tipp stempelt sofort. Andere Tage und „Anderes“: Uhrzeit abfragen.
    if (ds.a && ds.d === today()) { evPush(cur(), ds.d, { a: ds.a, t: fmtT(Date.now()) }); saveReise(); render(); return; }
    const r = await evModal(`${ds.a ? EV[ds.a][0] : 'Eintrag'} · ${wtag(ds.d)} ${dm(ds.d)}`, { a: ds.a || 'startFahrt', t: ds.d === today() ? fmtT(Date.now()) : '' }, !!ds.a);
    if (r) { evPush(cur(), ds.d, r); saveReise(); render(); }
  },
  async evEdit(ds) {
    const c = cur(), tag = c.reise.tage[ds.d], e = tag.e.find(x => x.id === ds.id); if (!e) return;
    const r = await evModal(`Eintrag ändern · ${wtag(ds.d)} ${dm(ds.d)}`, e, false, true); if (!r) return;
    tag.e = tag.e.filter(x => x !== e); if (r !== 'del') tag.e.push({ ...r, id: e.id });
    if (!tag.e.length) delete c.reise.tage[ds.d];
    saveReise(); render();
  },
  ueber(ds) {
    const T = cur().reise.tage, n = addDays(ds.d, 1);
    if (T[ds.d].ueber) delete T[ds.d].ueber; else { T[ds.d].ueber = true; T[n] = T[n] || { e: [] }; }
    saveReise(); render();
  },
  async tagAdd() {
    const r = await modal(`<h2>Anderer Tag</h2><label class="field">Datum<input class="inp" type="date" name="d" value="${addDays(today(), -1)}"></label>
      <label class="field">Erster Eintrag<select class="inp" name="a">${evOpts('startFirma')}</select></label><label class="field">Uhrzeit<input class="inp" type="time" name="t"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="d,t">Hinzufügen</button></div>`);
    if (r) { evPush(cur(), r.d, { a: r.a, t: r.t.slice(0, 5) }); saveReise(); render(); }
  },
  async addDev() {
    const c = cur();
    const known = [...new Set([...c.devices.map(d => d.typ), ...(c.checklist.families || []).map(f => f.match?.[0])].filter(Boolean))];
    const r = await modal(`<h2>Gerät hinzufügen</h2>
      <label class="field">Gerätetyp<input class="inp" name="typ" list="typen" placeholder="z. B. SPARK 6030 HF"><datalist id="typen">${known.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
      <label class="field">Seriennummer (Pflicht)<input class="inp" name="sn" placeholder="z. B. SN-2168-0094 oder 7533/1845-0611"></label>
      <label class="field">Child-Case (optional)<input class="inp" name="child"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="sn">Hinzufügen</button></div>`);
    if (!r) return;
    const sn = r.sn.trim().toUpperCase().startsWith('SN') ? r.sn.trim().toUpperCase() : r.sn.trim();
    if (!SN_RE.test(sn) && !confirm(`„${sn}“ passt zu keinem bekannten Seriennummer-Format (SN-2042-0091 oder 13053/580-0211). Trotzdem übernehmen?`)) return;
    if (c.devices.some(d => d.sn === sn)) { toast('Seriennummer gibt es schon'); return; }
    c.devices.push(newDevice(c, sn, r.typ.trim(), r.child.trim())); save(); render();
  },
  filter(ds) { ui.filter = ds.f; render(); },
  group(ds) { ui.group = ds.g; render(); },
  async bulkLinie() {
    const c = cur(); const lines = [...new Set(c.devices.map(d => d.linie).filter(Boolean))];
    const r = await modal(`<h2>Linie für ${ui.selected.size} Gerät(e)</h2><label class="field">Linie<input class="inp" name="name" list="linien" value="${esc(c.lastLinie || 'Linie ' + (lines.length + 1))}"><datalist id="linien">${lines.map(l => `<option value="${esc(l)}">`).join('')}</datalist></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="name">Zuweisen</button></div>`);
    if (!r) return; c.devices.forEach(d => { if (ui.selected.has(d.id)) d.linie = r.name.trim(); }); c.lastLinie = r.name.trim();
    ui.selecting = false; ui.selected.clear(); save(); render();
  },
  setLinie(ds) { const c = cur(), d = curDev(); d.linie = ds.v; c.lastLinie = ds.v; save(); render(); },
  async newLinie() {
    const c = cur(); const n = new Set(c.devices.map(d => d.linie).filter(Boolean)).size + 1;
    const r = await modal(`<h2>Neue Linie</h2><label class="field">Name<input class="inp" name="name" value="Linie ${n}"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="name">Übernehmen</button></div>`);
    if (!r) return; ACT.setLinie({ v: r.name.trim() });
  },
  selMode() { ui.selecting = !ui.selecting; ui.selected.clear(); render(); },
  sel(ds) { ui.selected.has(ds.id) ? ui.selected.delete(ds.id) : ui.selected.add(ds.id); render(); },
  async bulk() {
    const c = cur(); const sel = c.devices.filter(d => ui.selected.has(d.id) && !devStarted(c, d));
    if (!sel.length) { toast('Nur Geräte auswählen, die noch nicht angefangen sind'); return; }
    if (sel.some(d => stepsFor(c, d).some(s => s.photo))) { toast('Mindestens ein Gerät hat Pflichtfotos in der Checkliste – bitte einzeln'); return; }
    const r = await modal(`<h2>Alles OK für ${sel.length} Gerät(e)?</h2><div>Alle Prüfpunkte werden mit „OK“ abgeschlossen und im Bericht als Sammel-Abschluss markiert. Nur machen, wenn du jedes Gerät tatsächlich geprüft hast.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn ok" data-m="ok">Alles OK</button></div>`);
    if (!r) return; const now = Date.now();
    sel.forEach(d => { d.bulk = now; stepsFor(c, d).forEach(s => d.ans[s.id] = { st: 'ok', doneAt: now }); });
    ui.selecting = false; ui.selected.clear(); save(); render(); toast(`${sel.length} Gerät(e) abgeschlossen`);
  },
  openDev(ds) {
    const c = cur();
    if (!c.closed?.at && !unlocked(c)) { toast('Erst „Einsatz starten“ und Foto „Kundenzustand vorher“'); return; }
    if (ui.selecting) { ACT.sel(ds); return; }
    ui.devId = ds.id; const d = curDev(); if (!d.linie && c.lastLinie && !c.closed?.at) { d.linie = c.lastLinie; save(); }
    ui.search = ''; go('device');
  },
  ans(ds) {
    const s = curStep(); if (!s) return; const a = stepAns();
    if (ds.f === 'st') {
      a.st = ds.v;
      if (ds.v === 'none') delete a.parts;
      if (ds.v === 'ok') { delete a.reason; delete a.note; if (!s.photo) { delete a.noPhoto; } }
      // OK ohne weitere Pflichtangaben → Schritt sofort abschließen (spart einen Tipper)
      if (ds.v === 'ok' && !stepMissing(s, a).length) { a.doneAt = Date.now(); save(); render(); scrollToNow(); return; }
    } else a[ds.f] = ds.v;
    save(); render();
  },
  doneStep() { const s = curStep(); const a = stepAns(); if (!s || stepMissing(s, a).length) return; a.doneAt = Date.now(); save(); render(); scrollToNow(); },
  allOk() {
    const c = cur(), d = curDev(); const now = Date.now(); let n = 0;
    for (const s of stepsFor(c, d)) {
      const a = d.ans[s.id] = d.ans[s.id] || {};
      if (a.doneAt) continue;
      if (s.type === 'parts') break;
      if (s.photo && (a.photos || []).length < s.photo && !(a.noPhoto?.on && (a.noPhoto.reason || '').trim())) break;
      a.st = 'ok'; a.doneAt = now; n++;
    }
    save(); render(); scrollToNow(); if (n) toast(`${n} Punkt(e) als OK abgeschlossen`);
  },
  partAdd(ds) { const a = stepAns(); a.parts = a.parts || []; const p = a.parts.find(x => x.name === ds.v); if (p) p.qty++; else a.parts.push({ name: ds.v, qty: 1 }); a.st = 'ok'; save(); render(); },
  partFree() { const v = ($('#part-free')?.value || '').trim(); if (!v) return; ACT.partAdd({ v }); },
  partQty(ds) { const a = stepAns(); const p = a.parts[+ds.i]; p.qty = Math.max(1, p.qty + +ds.d); save(); render(); },
  partDel(ds) { const a = stepAns(); a.parts.splice(+ds.i, 1); save(); render(); },
  undoStep(ds) { const d = curDev(); delete d.ans[ds.id].doneAt; delete d.pass; save(); render(); },
  pass(ds) { curDev().pass = ds.v; save(); render(); },
  ceAdd(ds) { const d = curDev(); d.ce = d.ce || {}; d.ce[ds.k] = d.ce[ds.k] ? d.ce[ds.k].replace(/\s*$/, '') + (/[.!?]$/.test(d.ce[ds.k].trim()) ? ' ' : '. ') + ds.v : ds.v; save(); render(); },
  async delPhoto(ds) {
    if (!confirm('Foto löschen?')) return;
    const list = ctxObj(ds.ctx).photos; list.splice(list.indexOf(ds.id), 1); await DB.del('photos', ds.id); save(); render();
  },
  noPhoto(ds) { const o = ctxObj(ds.ctx); o.noPhoto = o.noPhoto?.on ? { on: false, reason: '' } : { on: true, reason: '' }; save(); render(); },
  goUe() { if (stage(cur()) < 2) return; go('ue'); },
  goSign() { if (stage(cur()) < 3) return; go('sign'); },
  ue(ds) { cur().ue[ds.f] = ds.v; save(); render(); },
  ueDone() { const u = cur().ue; if (ueMissing(u).length) return; u.doneAt = Date.now(); u.sentence = ueSentence(cur()); save(); go('sign'); },
  ueReopen() { if (cur().closed?.at) return; delete cur().ue.doneAt; save(); render(); },
  async doClose() {
    const c = cur();
    const r = await modal(`<h2>Einsatz abschließen?</h2><div>Danach kann der Bericht nicht mehr geändert werden. Korrekturen gehen nur noch als Nachtrag.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Zurück</button><button class="btn ok" data-m="ok">Abschließen</button></div>`);
    if (!r) return; c.closed = { at: Date.now() }; await save(c, true); go('done');
  },
  async backup() {
    const end = busy('Sicherung wird erstellt …'); let b;
    try { b = await buildBackup(); } catch (e) { console.error(e); end(); alert('Sicherung fehlgeschlagen: ' + e.message); return; }
    // Zweiter Tipp nötig: Safari öffnet das Teilen-Menü nur direkt nach einer Berührung
    const r = await modal(`<h2>Sicherung ist bereit</h2><div>${nOf(b.cases, 'Einsatz', 'Einsätze')}, ${nOf(b.photos, 'Foto', 'Fotos')} · ${fmtMB(b.blob.size)}</div>
      ${b.missing ? `<div class="lockinfo" style="background:var(--warnbg);color:var(--warnfg)">${ICON.warn}<span>${nOf(b.missing, 'Foto fehlt', 'Fotos fehlen')} schon im Speicher des Geräts und ${b.missing === 1 ? 'ist' : 'sind'} nicht in der Sicherung.</span></div>` : ''}
      <div class="small muted">Gleich im Teilen-Menü: „In Dateien sichern“ oder per AirDrop auf den Mac. Erst danach gilt die Sicherung als gemacht.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Datei speichern</button></div>`);
    const d = new Date(b.at), name = `ServiceNotes-Sicherung_${fmtD(b.at).split('.').reverse().join('-')}_${pad(d.getHours())}${pad(d.getMinutes())}.zip`;
    if (!r || !(await shareFile(b.blob, name, 'application/zip'))) { toast('Nicht gesichert'); return; }
    bk = { at: b.at, cases: b.cases, photos: b.photos, dirtySince: cases.some(c => stand(c) > b.at) ? Date.now() : null }; saveBk();
    render(); toast('Sicherung gemacht');
  },
  async pdf() { try { const blob = await buildPdf(cur()); await shareFile(blob, pdfName(cur()), 'application/pdf'); } catch (e) { console.error(e); alert('PDF-Fehler: ' + e.message); } },
  async csv() { const c = cur(); await shareFile(new Blob([buildCsv(c)], { type: 'text/csv' }), `CE_${(c.parent || 'Einsatz').replace(/[^\w-]/g, '_')}.csv`, 'text/csv'); },
  async copy(ds, b) {
    const txt = document.getElementById(ds.target)?.textContent || '';
    try { await navigator.clipboard.writeText(txt); b.innerHTML = ICON.check + ' Kopiert'; setTimeout(() => b.innerHTML = ICON.copy + ' Kopieren', 1800); }
    catch { toast('Kopieren nicht möglich – Text lange antippen'); }
  },
  async nachtrag() {
    const r = await modal(`<h2>Nachtrag</h2><div class="small muted">Wird mit Datum und Uhrzeit angehängt. Der abgeschlossene Teil bleibt unverändert.</div>
      <label class="field">Text (Pflicht)<textarea class="inp" name="text"></textarea></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="text">Hinzufügen</button></div>`);
    if (!r) return; const c = cur(); c.nachtraege.push({ at: Date.now(), text: r.text.trim() }); save(); render();
  },
  async delCase() {
    const c = cur();
    const r = await modal(`<h2>Einsatz löschen?</h2><div>„${esc(c.kunde || 'Einsatz')}“ wird mit allen Fotos endgültig von diesem Gerät gelöscht.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Endgültig löschen</button></div>`);
    if (!r) return;
    for (const p of await DB.all('photos')) if (p.caseId === c.id) await DB.del('photos', p.id);
    await DB.del('cases', c.id); cases = cases.filter(x => x.id !== c.id); go(ui.tab);
  }
};
function scrollToNow() { const el = document.querySelector('.step-now') || document.querySelector('main .card:last-of-type'); el && el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

/* ------------------------------------------------------------ Eingaben */
function setBind(path, value, el) {
  const [root, ...rest] = path.split('.');
  if (root === 'set') { settings[rest[0]] = value; localStorage.setItem('sn-settings', JSON.stringify(settings)); return; }
  if (root === 'search') { ui.search = value; const pos = el.selectionStart; render(); const i = document.querySelector('[data-bind=search]'); i.focus(); i.setSelectionRange(pos, pos); return; }
  let obj = root === 'ce' ? (curDev().ce = curDev().ce || {}) : ctxObj(root);
  rest.slice(0, -1).forEach(k => obj = obj[k] = obj[k] || {});
  obj[rest[rest.length - 1]] = value; save();
  if (root === 'ans') {
    const s = curStep(); if (!s) return; const miss = stepMissing(s, stepAns());
    const box = document.querySelector('.step-now .missing'), btn = document.querySelector('[data-act=doneStep]');
    if (box) { box.className = 'missing grow ' + (miss.length ? '' : 'okk'); box.innerHTML = miss.length ? miss.map(x => `<span>${ICON.warn} ${esc(x)}</span>`).join('') : `<span>${ICON.check} Vollständig</span>`; }
    if (btn) { btn.disabled = !!miss.length; btn.className = 'btn ' + (miss.length ? '' : 'ok'); btn.innerHTML = `${miss.length ? ICON.lock : ICON.check} Schritt abschließen`; }
  }
  if (root === 'ue') {
    const u = cur().ue, miss = ueMissing(u); const h = $('#ue-hint'), b = $('#ue-btn'), q = $('#ue-sentence');
    if (q) q.textContent = `„${ueSentence(cur())}“`;
    if (h) { h.className = 'hint ' + (miss.length ? 'bad' : 'ok'); h.innerHTML = miss.length ? ICON.warn + ' ' + esc(miss[0]) + (miss.length > 1 ? ` (+${miss.length - 1})` : '') : ICON.check + ' Alles vollständig'; }
    if (b) { b.disabled = !!miss.length; b.className = 'btn ' + (miss.length ? '' : 'ok'); }
  }
  if (root === 'vorher' || root === 'nachher') { clearTimeout(setBind.t); setBind.t = setTimeout(() => { const y = scrollY; render(); scrollTo(0, y); const i = document.querySelector(`[data-bind="${path}"]`); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 700); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; e.preventDefault(); ACT[b.dataset.act]?.(b.dataset, b); });
document.addEventListener('input', e => { const el = e.target; if (el.dataset.bind) setBind(el.dataset.bind, el.value, el); });
document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.kunde !== undefined) {
    const k = kundenListe().find(k => k.kunde.toLowerCase() === el.value.trim().toLowerCase()); if (!k) return; el.value = k.kunde;
    const set = (id, v) => { const i = $('#nc-' + id); if (v && !i.value.trim()) i.value = v; };
    ['str', 'plz', 'ort'].forEach(f => set(f, k.adr?.[f])); set('land', k.land); KONTAKTE.forEach(([n]) => ['name', 'tel'].forEach(f => set(`${n}-${f}`, k[n]?.[f]))); return;
  }
  if (el.dataset.iv) {
    const c = cur(), v = el.value === '' ? null : +el.value; c.intervals = c.intervals || { def: 12, byFam: {} };
    if (el.dataset.iv === 'def') c.intervals.def = v ?? 12;
    else if (el.dataset.iv === 'dev') { const d = curDev(); if (v == null) delete d.interval; else d.interval = v; }
    else { const f = el.dataset.iv.slice(4); if (v == null) delete c.intervals.byFam[f]; else c.intervals.byFam[f] = v; }
    if (el.dataset.iv !== 'dev') saveIntervals(c); save(); render(); return;
  }
  if (el.dataset.photo && el.files?.[0]) {
    const ctx = el.dataset.photo, d = curDev();
    const label = ctx === 'dev' ? `SN ${d?.sn || ''}` : ctx === 'ue' ? 'Übergabe' : ctx === 'vorher' ? 'Zustand vorher' : ctx === 'nachher' ? 'Zustand nachher' : `SN ${d?.sn || ''}`;
    try { const id = await addPhoto(el.files[0], label); const o = ctxObj(ctx); (o.photos = o.photos || []).push(id); if (o.noPhoto) o.noPhoto.on = false; save(); render(); }
    catch (err) { alert('Foto konnte nicht gespeichert werden: ' + err); }
  }
  if (el.dataset.import !== undefined && el.files?.[0]) {
    try {
      const res = await importCE(el.files[0]); const c = cur(); let added = 0;
      res.devices.forEach(r => { if (r.sn && !c.devices.some(d => d.sn === r.sn)) { c.devices.push(newDevice(c, r.sn, r.typ, r.child)); added++; } });
      if (!c.kunde && res.kunde) { c.kunde = res.kunde; c.intervals = loadIntervals(c.kunde, c.art); } if (!c.land && res.land) c.land = res.land;
      save(); render(); toast(`${added} Geräte importiert`);
    } catch (err) { alert('Import fehlgeschlagen: ' + err.message); }
  }
  if (el.dataset.restore !== undefined && el.files?.[0]) {
    let end = busy('Sicherung wird geprüft …');
    try {
      const b = await readBackup(el.files[0]), p = planRestore(b.j); end();
      const li = (n, t) => n ? `<li>${t}</li>` : '';
      const r = await modal(`<h2>Sicherung vom ${fmtDT(b.j.at)}</h2><ul style="margin:0;padding-left:20px">
        ${li(p.neu.length, `${nOf(p.neu.length, 'Einsatz wird', 'Einsätze werden')} hinzugefügt`)}
        ${li(p.ersetzt.length, `${nOf(p.ersetzt.length, 'Einsatz wird', 'Einsätze werden')} durch den neueren Stand ersetzt: ${p.ersetzt.map(c => esc(c.kunde || c.parent || 'ohne Namen')).join(', ')}`)}
        ${li(p.gleich.length, `${nOf(p.gleich.length, 'Einsatz ist', 'Einsätze sind')} schon auf demselben Stand`)}
        ${li(p.behalten.length, `${nOf(p.behalten.length, 'Einsatz bleibt', 'Einsätze bleiben')} wie auf dem Gerät (dort neuer)`)}
        ${li(p.photos.length, `${nOf(p.photos.length, 'Foto wird', 'Fotos werden')} übernommen`)}</ul>
        <div class="small muted">Es wird nichts gelöscht.</div>
        <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok">Einspielen</button></div>`);
      if (r) { end = busy('Sicherung wird eingespielt …'); const miss = await applyRestore(b, p); end(); toast(miss ? `Eingespielt, aber ${nOf(miss, 'Foto fehlte', 'Fotos fehlten')} in der Datei` : 'Sicherung eingespielt'); }
    } catch (err) { end(); alert('Sicherung nicht eingespielt: ' + err.message); }
    render();
  }
  if (el.dataset.checklist !== undefined && el.files?.[0]) {
    try {
      const j = JSON.parse(await el.files[0].text());
      if (j.format !== 'servicenotes-checklisten' || !j.fallback?.steps) throw new Error('Das ist keine ServiceNotes-Checklisten-Datei.');
      j.importedAt = Date.now(); localStorage.setItem('sn-checklist', JSON.stringify(j)); CHECKLIST = j; render();
      toast(`Checklisten „${j.name}“ importiert. Gilt für neue Einsätze.`);
    } catch (err) { alert('Checklisten-Import fehlgeschlagen: ' + err.message); }
  }
});

/* ------------------------------------------------------------ CE-Import (Excel/CSV) */
async function readTable(file) {
  if (/\.csv$/i.test(file.name)) {
    const txt = await file.text(); const first = txt.split('\n')[0]; const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
    return txt.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(x => x.replace(/^"|"$/g, '').trim()));
  }
  const zip = await JSZip.loadAsync(file); const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const ss = zip.file('xl/sharedStrings.xml') ? [...P(await zip.file('xl/sharedStrings.xml').async('string')).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheet = Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  const doc = P(await zip.file(sheet).async('string'));
  return [...doc.getElementsByTagName('row')].map(row => {
    const out = [];
    [...row.getElementsByTagName('c')].forEach(cell => {
      const ref = cell.getAttribute('r') || ''; const col = ref.replace(/\d/g, '').split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const v = cell.getElementsByTagName('v')[0]?.textContent ?? [...cell.getElementsByTagName('t')].map(t => t.textContent).join('');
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
    iAcc = col(h => h === 'account'), iLand = col(h => h.includes('country')), iCase = col(h => h === 'case number' || h.includes('case number'));
  if (iDev < 0 && iSn < 0) throw new Error('Spalten „Device“ / „Serial No.“ nicht gefunden. Ist das ein CE-Export?');
  const devices = []; let kunde = '', land = '';
  t.slice(1).forEach(r => {
    let devTxt = (r[iDev] || '').replace(/^messkopf\s+/i, '').replace(/\s+/g, ' ').trim(); let sn = (iSn >= 0 ? r[iSn] : '') || '';
    if (!sn) { const m = devTxt.match(SN_RE); if (m) sn = m[1]; }
    if (!sn) return;
    let typ = devTxt; if (typ.toUpperCase().endsWith(sn.toUpperCase())) typ = typ.slice(0, typ.length - sn.length).trim();
    devices.push({ sn: sn.trim(), typ, child: iCase >= 0 ? r[iCase] || '' : '' });
    if (!kunde && iAcc >= 0 && r[iAcc]) kunde = r[iAcc]; if (!land && iLand >= 0 && r[iLand]) land = r[iLand];
  });
  return { devices, kunde, land };
}

/* ------------------------------------------------------------ Teilen */
async function shareFile(blob, name, type) {
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return true;
}
const pdfName = c => `ServiceNotes_${(c.parent || c.kunde || 'Einsatz').replace(/[^\wäöüÄÖÜß-]/g, '_')}_${fmtD(startOf(c) || c.createdAt).split('.').reverse().join('-')}.pdf`;
function buildCsv(c) {
  const rows = [['Child-Case', 'Seriennummer', 'Typ', 'Ergebnis', 'Flow', 'Description of Problem', 'Cause of Problem', 'Solution of Problem', 'Ersatz-/Wartungsteile']];
  c.devices.forEach(d => rows.push([d.child, d.sn, d.typ, STATUS[devStatus(c, d)][0], flowOf(c, d), d.ce?.desc || '', d.ce?.cause || '', d.ce?.sol || '', partsTxt(partsOf(c, d))]));
  return '\uFEFF' + rows.map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

/* ------------------------------------------------------------ PDF (Design D: Deckblatt + Linien, Liste, Gerätekarten) */
async function docId(c) {
  const { reise, reiseAt, ...rest } = c;   // Reisezeiten gehören nicht zum Bericht
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rest)));
  return [...new Uint8Array(h)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-');
}
const W1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const pdfTxt = s => String(s ?? '').replace(/→/g, '->').replace(/[✓✔]/g, 'OK').replace(/×/g, 'x').replace(/≥/g, '>=').replace(/[\u2009\u202F]/g, ' ').split('').map(ch => (ch.charCodeAt(0) < 256 || W1252.includes(ch)) ? ch : '?').join('');
const isIssue = a => a?.st === 'nok' || a?.noPhoto?.on;
function devPhotos(c, d) {
  const st = stepsFor(c, d); const issue = [], routine = [];
  st.forEach(s => { const a = d.ans[s.id]; (a?.photos || []).forEach(p => (isIssue(a) ? issue : routine).push(p)); });
  return [...issue, ...routine, ...(d.photos || [])];
}
function devFinding(c, d) {
  const parts = stepsFor(c, d).filter(s => d.ans[s.id]?.st === 'nok').map(s => { const a = d.ans[s.id]; const rec = a.reason && s.rec?.[a.reason]; return `${s.q.split(' (')[0]}: ${[a.reason, a.note].filter(Boolean).join(' – ') || 'nicht OK'}${rec ? '. Empfehlung: ' + rec.replace(/\.$/, '') : ''}`; });
  stepsFor(c, d).filter(s => d.ans[s.id]?.noPhoto?.on).forEach(s => parts.push(`Kein Foto bei „${s.q}“ (${d.ans[s.id].noPhoto.reason})`));
  return parts.join('. ');
}
const needsBigCard = (c, d) => devStatus(c, d) !== 'ok' || (mitFam(c) && famObj(c, d.fam)?.detail) || !mitFam(c);

async function buildPdf(c) {
  const pass1 = await renderPdf(c, null);          // Probelauf: ermittelt die Seitenzahlen der Gerätekarten
  return renderPdf(c, pass1.pageOf);
}

async function renderPdf(c, pageRef) {
  const dry = !pageRef;
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(`${ARTEN[c.art].name} ${c.kunde || ''} ${c.parent || ''}`); doc.setCreator('ServiceNotes ' + APP_VERSION); doc.setProducer('ServiceNotes');
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4 = [595.28, 841.89], M = 40, CW = A4[0] - 2 * M, BOT = 46;
  const hex = h => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const C = { k: hex('#111111'), y: hex('#FAB600'), g: hex('#565656'), l: hex('#E2E2E2'), s: hex('#F4F4F4'), red: hex('#C8102E'), w: hex('#FFFFFF'), mid: hex('#CFCFCF'), ph: hex('#D9D9D9') };
  const STC = { ok: C.k, note: C.y, fail: C.red };
  const STL = { ok: 'Bestanden', note: 'Bestanden mit Hinweis', fail: 'Nicht bestanden' };
  const pageOf = {}; let page, y;
  const dates = [...new Set([...(c.startedAt ? [c.startedAt] : [c.createdAt, tv(c.times.ankunft)]), c.closed?.at].filter(Boolean).map(fmtD))];
  const dateStr = dates.length > 1 ? `${dates[0]} – ${dates[dates.length - 1]}` : dates[0];
  const brand = (settings.firma || 'SIKORA').toUpperCase();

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
    T(`Parent-Case ${c.parent || '–'}`, A4[0] - M, y - 6, { right: true, s: 8.5, b: true }); T(dateStr, A4[0] - M, y - 17, { right: true, s: 8.5, c: C.g });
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
  const badge = (st, xr, yy) => { const t = STL[st].toUpperCase(), w = FB.widthOfTextAtSize(t, 7.5) + 12; R(xr - w, yy, w, 14, STC[st]); T(t, xr - w + 6, yy + 4.2, { b: true, s: 7.5, c: st === 'note' ? C.k : C.w }); };
  const lineBar = (label, right) => { const w = FB.widthOfTextAtSize(pdfTxt(label), 9) + 14; R(M, y - 15, w, 15, C.k); T(label, M + 7, y - 11, { b: true, s: 9, c: C.y });
    R(M + w + 6, y - 8, CW - w - 6 - (right ? F.widthOfTextAtSize(right, 7.5) + 10 : 0), 1.2, C.l); if (right) T(right, A4[0] - M, y - 10.5, { right: true, s: 7.5, c: C.g }); y -= 23; };
  const sectionTitle = (t) => { T(t, M, y - 13, { b: true, s: 13 }); y -= 24; };

  const k = counts(c); const devs = c.devices;
  const groupKey = d => d.linie || (mitFam(c) ? famObj(c, d.fam)?.name : 'Geräte') || 'Geräte';
  const hasLines = devs.some(d => d.linie);
  const groups = []; devs.forEach(d => { const g = hasLines ? (d.linie || 'Ohne Linie') : groupKey(d); let e = groups.find(x => x.name === g); if (!e) groups.push(e = { name: g, devs: [] }); e.devs.push(d); });
  groups.sort((a, b) => (a.name === 'Ohne Linie') - (b.name === 'Ohne Linie') || (hasLines ? a.name.localeCompare(b.name, 'de', { numeric: true }) : 0));
  const ordered = groups.flatMap(g => g.devs); const num = new Map(ordered.map((d, i) => [d.id, String(i + 1).padStart(2, '0')]));
  const pRef = d => pageRef?.[d.id] ? `S. ${pageRef[d.id]}` : '';
  const SUB1 = ARTEN[c.art].bericht;

  /* ---------- Seite 1: Deckblatt */
  newPage(SUB1);
  T(ARTEN[c.art].name, M, y - 24, { b: true, s: 25 }); y -= 40;
  T(`Zustand Ihrer Messtechnik · ${c.kunde || ''} · ${dateStr}`, M, y - 2, { s: 10.5, c: C.g }); y -= 26;
  const kp = [[devs.length, 'Geräte geprüft', null, C.k], [k.ok, 'Bestanden', 'ok', C.k], [k.note || 0, 'Mit Hinweis', 'note', C.y], [k.fail || 0, 'Nicht bestanden', 'fail', C.red]];
  const kw = (CW - 3 * 16) / 4;
  kp.forEach(([n, l, ic, col], i) => { const x = M + i * (kw + 16); R(x, y - 3, kw, 3, col); T(String(n || 0), x, y - 30, { b: true, s: 24 }); if (ic) icon(ic, x, y - 45, 8); T(l, x + (ic ? 12 : 0), y - 44, { s: 8.5, c: C.g }); });
  y -= 62;
  // Infobox
  const colW = (CW - 32) / 3; const u = c.ue || {};
  const infoCols = [
    ['KUNDE', [[c.kunde || '–', true], ...addrLines(c).map(l => [l]), [c.land], ...(c.ap ? [['Ansprechpartner: ' + c.ap]] : KONTAKTE.filter(([k]) => c[k]?.name).map(([k, l]) => [`${l}: ${c[k].name}`]))]],
    ['EINSATZ', [[ARTEN[c.art].name], [dateStr], [c.times.ende ? `Ankunft ${fmtT(tv(c.times.ankunft))} · Ende ${fmtT(tv(c.times.ende))}` : ''], ['Techniker: ' + (settings.name || '–')]]],
    ['ÜBERGABE', [[u.funk === 'ja' ? 'Funktionstest durchgeführt' : 'Kein Funktionstest: ' + (u.funkText || '')], [u.prod === 'ja' ? 'Test unter Produktionsbedingungen: Ja' : 'Test unter Produktionsbedingungen: Nein'], ...(u.prod === 'nein' ? [['Grund: ' + (u.prodReason === 'Sonstiges' ? u.prodText : u.prodReason)], ['Ersatzweise: ' + (u.ersatz || '')]] : []), ['Kundenzustand vorher / nachher dokumentiert']]]];
  const infoLines = infoCols.map(([, ls]) => ls.filter(l => l[0]).flatMap(([t, b]) => wrap(t, b ? FB : F, b ? 10.5 : 8.5, colW).map(w => [w, b])));
  const ih = 30 + Math.max(...infoLines.map(l => l.length)) * 12.5;
  R(M, y - ih, CW, ih, C.s);
  infoCols.forEach(([h], i) => { const x = M + 12 + i * (colW + 4); T(h, x, y - 17, { b: true, s: 7, c: C.g }); infoLines[i].forEach(([t, b], j) => T(t, x, y - 31 - j * 12.5, { b, s: b ? 10.5 : 8.5 })); });
  y -= ih + 20;
  // Anlage nach Linien: eine Zeile pro Linie, Auffälliges direkt sichtbar
  sectionTitle(hasLines ? 'Ihre Anlage nach Linien' : 'Ihre Geräte');
  for (const g of groups) {
    const cnt = { ok: 0, note: 0, fail: 0 }; g.devs.forEach(d => cnt[devStatus(c, d)]++);
    const probs = g.devs.filter(d => devStatus(c, d) !== 'ok');
    const pl = probs.map(d => [devStatus(c, d), `${d.typ} · SN ${d.sn}`, pRef(d)]);
    const h = 26 + pl.length * 13;
    ensure(h + 4, SUB1);
    const worst = cnt.fail ? 'fail' : cnt.note ? 'note' : 'ok';
    R(M, y - h, CW, h, C.s); R(M, y - h, 4, h, STC[worst]);
    T(g.name, M + 12, y - 16, { b: true, s: 10.5, max: 110 });
    T(`${g.devs.length} ${g.devs.length === 1 ? 'Gerät' : 'Geräte'}`, M + 130, y - 16, { s: 9, c: C.g });
    let x = M + 200; icon('ok', x, y - 17, 8.5); x += 13; x += T(`${cnt.ok} bestanden`, x, y - 16, { s: 9 }) + 14;
    if (cnt.note) { icon('note', x, y - 17, 8.5); x += 13; x += T(`${cnt.note} mit Hinweis`, x, y - 16, { s: 9 }) + 14; }
    if (cnt.fail) { icon('fail', x, y - 17, 8.5); x += 13; T(`${cnt.fail} nicht bestanden`, x, y - 16, { s: 9, b: true, c: C.red }); }
    if (!probs.length) T('Alles in Ordnung', A4[0] - M - 10, y - 16, { right: true, s: 8.5, c: C.g });
    pl.forEach(([st, t, ref], i) => { const yy = y - 30 - i * 13; T('->', M + 130, yy, { s: 8, c: C.g }); T(t, M + 146, yy, { s: 8.5, b: true, c: st === 'fail' ? C.red : C.k, max: CW - 200 }); if (ref) T(ref.replace('S.', 'Details S.'), A4[0] - M - 10, yy, { right: true, s: 8, c: C.g }); });
    y -= h + 4;
  }
  // Nächste Prüfung zusammengefasst
  const due = new Map(); devs.forEach(d => { const n = nextDue(c, d); const f = famObj(c, d.fam)?.name || d.typ || 'Geräte'; if (!due.has(n)) due.set(n, new Set()); due.get(n).add(f); });
  const dueSorted = [...due.entries()].sort((a, b) => { const v = s => { const [m, j] = s.split('/'); return +j * 12 + +m; }; return v(a[0]) - v(b[0]); });
  y -= 8; ensure(40, SUB1); T('NÄCHSTE PRÜFUNG', M, y - 8, { b: true, s: 7, c: C.g }); y -= 14;
  const dueTxt = dueSorted.length === 1 ? `Alle Geräte: ${dueSorted[0][0]}` : dueSorted.map(([n, fs]) => `${n}: ${[...fs].join(', ')}`).join('   ·   ');
  wrap(dueTxt, FB, 10, CW).forEach(l => { ensure(14, SUB1); T(l, M, y - 10, { b: true, s: 10 }); y -= 14; }); y -= 10;
  // Handlungsbedarf
  const todo = ordered.filter(d => devStatus(c, d) !== 'ok');
  ensure(60, SUB1); sectionTitle('Handlungsbedarf & Empfehlungen');
  if (!todo.length) { icon('ok', M, y - 10, 9); T('Keine Auffälligkeiten. Alle Geräte in funktionsfähigem Zustand übergeben.', M + 16, y - 9, { s: 9 }); y -= 22; }
  for (const d of todo) {
    const st = devStatus(c, d); const lines = wrap(devFinding(c, d), F, 8.5, CW - 70); const h = 18 + lines.length * 11;
    ensure(h, SUB1); icon(st, M, y - 12, 10);
    let x = M + 18; x += T(d.typ, x, y - 10, { b: true, s: 9 }); T(` · SN ${d.sn}${d.linie ? ' · ' + d.linie : ''}`, x, y - 10, { s: 9 });
    T(pRef(d).replace('S.', 'Seite'), A4[0] - M, y - 10, { right: true, s: 8, c: C.g });
    lines.forEach((l, i) => T(l, M + 18, y - 23 - i * 11, { s: 8.5, c: C.g }));
    y -= h; page.drawLine({ start: { x: M, y: y + 4 }, end: { x: A4[0] - M, y: y + 4 }, thickness: .6, color: C.l }); y -= 4;
  }

  /* ---------- Gerätedetails: nur Auffälliges und Geräte mit erweitertem Umfang */
  const bigDevs = ordered.filter(d => needsBigCard(c, d));
  const SUBD = 'Gerätedetails'; let lastGroup = null;
  const metaRow = (d, x, w) => { const items = [['LINIE', d.linie || '–'], ['CHILD-CASE', d.child || '–'], ['ABGESCHLOSSEN', fmtT(lastDone(d)) + ' Uhr'], ['NÄCHSTE PRÜFUNG', nextDue(c, d)]]; const cw = w / 4;
    items.forEach(([l, v], i) => { T(l, x + i * cw, y, { b: true, s: 6.3, c: C.g }); T(v, x + i * cw, y - 11, { s: 8.5, b: i === 3, max: cw - 4 }); }); };
  const cardHead = (d, st, h) => { R(M, y - h, CW, h, C.k); const nb = num.get(d.id); R(M + 8, y - h + (h - 14) / 2, 22, 14, C.y); T(nb, M + 19, y - h + (h - 14) / 2 + 4, { center: true, b: true, s: 8.5 });
    let x = M + 38; x += T(d.typ || 'Gerät', x, y - h / 2 - 4, { b: true, s: h > 22 ? 11 : 10, c: C.w }); T(`SN ${d.sn}`, x + 8, y - h / 2 - 3.5, { s: 8.5, c: C.mid }); badge(st, A4[0] - M - 8, y - h / 2 - 7); };
  if (bigDevs.length) { newPage(SUBD); sectionTitle('Gerätedetails'); T('Geräte mit Hinweis oder Befund sowie Geräte mit erweitertem Prüfumfang. Alle übrigen Geräte: siehe Geräteliste.', M, y - 2, { s: 8, c: C.g }); y -= 16; }
  for (const d of bigDevs) {
    const gName = groups.find(g => g.devs.includes(d)).name;
    const st = devStatus(c, d); const photos = devPhotos(c, d); const steps = stepsFor(c, d);
    const lw = photos.length ? 190 : 0, rx = M + 10 + (lw ? lw + 14 : 0), rw = A4[0] - M - 10 - rx;
    const checkRows = Math.ceil(steps.length / 2);
    const finding = st === 'ok' ? 'Keine Auffälligkeiten. Gerät in funktionsfähigem Zustand übergeben.' : devFinding(c, d);
    const pl = partsOf(c, d); const hasPartsStep = steps.some(s => s.type === 'parts');
    const fLines = wrap((st === 'fail' ? 'Handlungsbedarf: ' : st === 'note' ? 'Hinweis: ' : '') + finding + (hasPartsStep ? '\nErsatz- und Wartungsteile: ' + (pl.length ? partsTxt(pl) : 'keine') : ''), F, 8.5, rw - 20);
    const rightH = 26 + checkRows * 12.5 + 10 + fLines.length * 11 + 14;
    const leftH = photos.length ? (photos.length > 1 ? 110 + 6 + 66 : 140) : 0;
    const h = 24 + 10 + Math.max(leftH, rightH) + 10;
    const gh = gName !== lastGroup ? 23 : 0;
    if (ensure(h + gh + 10, SUBD)) lastGroup = null;
    if (gName !== lastGroup) { lineBar(gName); lastGroup = gName; }
    pageOf[d.id] = doc.getPageCount();
    const top = y; R(M, y - h, CW, h, undefined, C.l); cardHead(d, st, 24); y -= 34;
    if (photos.length) { const x0 = M + 10;
      if (photos.length > 1) { await photoBox(photos[0], x0, y - 110, lw, 110); await photoBox(photos[1], x0, y - 182, (lw - 6) / 2, 66); if (photos[2]) await photoBox(photos[2], x0 + (lw + 6) / 2, y - 182, (lw - 6) / 2, 66);
        if (photos.length > 3) T(`+ ${photos.length - 3} weitere Foto(s) in der Fotodokumentation`, x0, y - 192, { s: 7, c: C.g }); }
      else await photoBox(photos[0], x0, y - 140, lw, 140); }
    const yr = y; metaRow(d, rx, rw); y = yr - 20; page.drawLine({ start: { x: rx, y }, end: { x: rx + rw, y }, thickness: .6, color: C.l }); y -= 14;
    const cw = rw / 2;
    steps.forEach((s, i) => { const a = d.ans[s.id] || {}; const x = rx + (i % 2) * cw, yy = y - Math.floor(i / 2) * 12.5;
      const ic = s.type === 'parts' ? 'ok' : a.st === 'nok' ? (s.critical || (needsPassQ(c, d) && d.pass === 'nein') ? 'fail' : 'note') : 'ok';
      icon(ic, x, yy - 2, 8); T(s.q.split(' (')[0], x + 12, yy, { s: 8, b: a.st === 'nok', max: cw - 16 }); });
    const fy = top - h + 10; const fh = fLines.length * 11 + 10;
    R(rx, fy, rw, fh, C.s); R(rx, fy, 3, fh, st === 'fail' ? C.red : st === 'note' ? C.y : C.k);
    if (st === 'ok') icon('ok', rx + 9, fy + fh / 2 - 4, 8);
    fLines.forEach((l, i) => T(l, rx + (st === 'ok' ? 22 : 10), fy + fh - 13 - i * 11, { s: 8.5 }));
    y = top - h - 10;
  }

  /* ---------- Geräteliste (alle Geräte) */
  const SUBL = 'Geräteliste'; newPage(SUBL); sectionTitle('Geräteliste');
  const cols = [['#', 20], ['Gerät', 118], ['Seriennummer', 92], ['Child-Case', 82], ['Ergebnis', 100], ['Nächste Prüfung', 70], ['Details', 33]];
  const head = () => { R(M, y - 16, CW, 16, C.k); let x = M + 5; cols.forEach(([h, w], i) => { if (i === cols.length - 1) T(h, M + CW - 5, y - 11, { right: true, b: true, s: 7.5, c: C.w }); else T(h, x, y - 11, { b: true, s: 7.5, c: C.w }); x += w; }); y -= 16; };
  head();
  for (const g of groups) {
    if (ensure(36, SUBL)) head();
    T(g.name, M + 5, y - 13, { b: true, s: 8.5 }); R(M, y - 18, CW, 1.5, C.y); y -= 20;
    g.devs.forEach((d, i) => {
      if (ensure(15, SUBL)) head();
      const st = devStatus(c, d); if (st !== 'ok') R(M, y - 15, CW, 15, st === 'fail' ? hex('#FBE7EA') : hex('#FFF4D6')); else if (i % 2) R(M, y - 15, CW, 15, C.s);
      const vals = [num.get(d.id), d.typ, d.sn, d.child || '–', null, nextDue(c, d), pRef(d)]; let x = M + 5;
      cols.forEach(([, w], j) => { const yy = y - 10.5;
        if (j === 4) { icon(st, x, yy - 1, 7.5); T(STL[st], x + 11, yy, { s: 8, b: st === 'fail', c: st === 'fail' ? C.red : C.k }); }
        else if (j === cols.length - 1) T(vals[j], M + CW - 5, yy, { right: true, s: 8, c: C.g });
        else T(vals[j], x, yy, { s: 8, b: j === 1, c: j === 0 || j === 3 ? C.g : C.k, max: w - 6 }); x += w; });
      y -= 15; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: .4, color: C.l });
    });
    y -= 6;
  }
  y -= 6; ensure(14, SUBL); if (c.art !== 'w') T('Messwerte und Prüfmittel stehen in den Kalibrier-Zertifikaten der jeweiligen Geräte.', M, y - 8, { s: 7.5, c: C.g }); y -= 16;

  /* ---------- Fotodokumentation der übrigen Geräte (kompaktes Raster) */
  const SUBF = 'Fotodokumentation';
  const fotoItems = ordered.flatMap(d => { const all = devPhotos(c, d); return all.map((p, i) => [p, d, i, all.length]).slice(needsBigCard(c, d) ? (all.length > 1 ? 3 : 1) : 0); });
  if (fotoItems.length) {
    y -= 8; ensure(150, SUBF); sectionTitle('Fotodokumentation');
    T('Alle weiteren Fotos, sortiert nach Linie.', M, y - 2, { s: 8, c: C.g }); y -= 16;
    const per = 6, gap = 6, fw = (CW - gap * (per - 1)) / per, fh = fw * 0.75, rowH = fh + 22;
    let lastG = null, col = 0;
    for (const [pid, d, i, n] of fotoItems) {
      const gName = groups.find(g => g.devs.includes(d)).name;
      if (gName !== lastG) { if (col) { y -= rowH; col = 0; } ensure(23 + rowH, SUBF); lineBar(gName); lastG = gName; }
      if (col === 0 && ensure(rowH, SUBF)) { lineBar(gName); }
      const x = M + col * (fw + gap);
      await photoBox(pid, x, y - fh, fw, fh);
      T(`${num.get(d.id)} ${d.typ}`, x, y - fh - 9, { s: 6.8, b: true, max: fw });
      T(`SN ${d.sn}${n > 1 ? ` (${i + 1}/${n})` : ''}`, x, y - fh - 17, { s: 6.3, c: C.g, max: fw });
      if (++col === per) { col = 0; y -= rowH; }
    }
    if (col) y -= rowH;
    y -= 6;
  }

  /* ---------- Übergabe & Protokoll */
  const SUBU = 'Übergabe & Dokumentation'; y -= 8; ensure(200, SUBU); sectionTitle('Übergabe & Kundenzustand');
  const ul = wrap(ueSentence(c), F, 9, CW); ul.forEach(l => { ensure(13, SUBU); T(l, M, y - 9, { s: 9 }); y -= 13; }); y -= 6;
  const zs = [...(c.zustand.vorher.photos || []).map(p => [p, 'Vorher']), ...(c.zustand.nachher.photos || []).map(p => [p, 'Nachher']), ...(u.photos || []).map(p => [p, 'Übergabe'])];
  const zn = [['Vorher', c.zustand.vorher], ['Nachher', c.zustand.nachher], ['Übergabe', u]].filter(([, z]) => !(z.photos || []).length && z.noPhoto?.on).map(([l, z]) => `${l}: kein Foto – ${z.noPhoto.reason}`);
  zn.forEach(t => { ensure(13, SUBU); T(t, M, y - 9, { s: 8.5, c: C.g }); y -= 13; });
  for (let i = 0; i < zs.length; i += 4) { ensure(100, SUBU); const w = (CW - 18) / 4; for (let j = 0; j < 4 && i + j < zs.length; j++) await photoBox(zs[i + j][0], M + j * (w + 6), y - 84, w, 84); y -= 92; }
  const log = [...(c.times.ende ? c.korrekturen || [] : []).map(x => `${fmtDT(x.at)} · Zeitkorrektur ${x.feld}: ${fmtT(x.von)} -> ${fmtT(x.auf)} (${x.grund})`), ...(c.nachtraege || []).map(n => `${fmtDT(n.at)} · Nachtrag: ${n.text}`)];
  if (log.length) { y -= 8; ensure(40, SUBU); sectionTitle('Änderungsprotokoll'); log.forEach(l => wrap(l, F, 8.5, CW).forEach(w => { ensure(12, SUBU); T(w, M, y - 9, { s: 8.5 }); y -= 12; })); }

  /* ---------- Fußzeilen */
  const id = dry ? '' : await docId(c); const pages = doc.getPages();
  pages.forEach((p, i) => { page = p;
    p.drawLine({ start: { x: M, y: 30 }, end: { x: A4[0] - M, y: 30 }, thickness: .5, color: C.l });
    T(`${ARTEN[c.art].name} · ${c.kunde || ''} · Parent-Case ${c.parent || '–'}`, M, 19, { s: 7, c: C.g, max: CW - 120 });
    T(`Seite ${i + 1} von ${pages.length}`, A4[0] - M, 19, { right: true, s: 7, c: C.g });
    T(`Erstellt mit ServiceNotes ${APP_VERSION}${c.closed ? ' · abgeschlossen ' + fmtDT(c.closed.at) : ' · ENTWURF'}${id ? ' · Dokument-ID ' + id : ''}`, M, 10, { s: 6, c: C.mid }); });
  if (dry) return { pageOf };
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ------------------------------------------------------------ Start */
(async function init() {
  try { await DB.open(); cases = await DB.all('cases'); await loadPhotos(); if (!bk.at && !bk.dirtySince && cases.length) { bk.dirtySince = Math.min(...cases.map(c => c.createdAt || Date.now())); saveBk(); } if (navigator.storage?.persist) navigator.storage.persist(); }
  catch (e) { $('#app').innerHTML = `<div class="boot">Speicher nicht verfügbar: ${esc(e.message)}<br>Bitte nicht im privaten Modus öffnen.</div>`; return; }
  render();
  const net = () => { const n = document.querySelector('.top .net'); if (n) { n.classList.toggle('on', navigator.onLine); n.querySelector('span').textContent = navigator.onLine ? 'Online' : 'Offline'; } };
  window.addEventListener('online', net); window.addEventListener('offline', net);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
