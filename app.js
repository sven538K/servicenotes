/* ServiceNotes v0.2 – Offline-Doku für den Außendienst.
   Alle Daten bleiben lokal auf dem Gerät (IndexedDB + localStorage). Kein Server, keine Cloud.
   Checklisten werden als eigene Datei importiert und liegen nur auf dem Gerät. */
'use strict';
const APP_VERSION = '0.2.0';

/* ------------------------------------------------------------ Helfer */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmtT = ts => { if (!ts) return '–'; const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtD = ts => { const d = new Date(ts); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`; };
const fmtDT = ts => `${fmtD(ts)}, ${fmtT(ts)}`;
const fmtDur = ms => { if (ms == null || ms < 0) return '–'; const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}:${pad(m % 60)} h`; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const digits = s => String(s || '').replace(/\D/g, '');
const clone = o => JSON.parse(JSON.stringify(o));
const ICON = {
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
  lock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  cam: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5"/><path d="M12 18v.5"/></svg>',
  copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>'
};
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }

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
      t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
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

const ARTEN = {
  wk: { name: 'Wartung & Kalibrierung', flow: { pass: 'Device_calibration_done', fail: 'Device_calibration_failed' } },
  ibn: { name: 'Inbetriebnahme', flow: { pass: 'Device_commissioning', fail: 'Device_seen_defective' } },
  rep: { name: 'Reparatur', flow: { pass: 'Device_seen_working', fail: 'Device_seen_defective' } }
};
const PROD_REASONS = ['Keine Produktion am Einsatztag', 'Produktionsmaterial fehlte', 'Kunde wollte nicht warten', 'Sonstiges'];
const CONFIRM = 'Ich bestätige die in diesem Bericht aufgeführten Arbeiten und Zeiten sowie den beschriebenen Zustand der Geräte bei Übergabe.';

/* ------------------------------------------------------------ Zustand */
let cases = [];
const photoURL = new Map(), photoMeta = new Map();
const ui = { view: 'home', caseId: null, devId: null, search: '', filter: 'alle', group: 'typ', selecting: false, selected: new Set() };
const settings = JSON.parse(localStorage.getItem('sn-settings') || '{"name":"","firma":""}');
const cur = () => cases.find(c => c.id === ui.caseId);
const curDev = () => cur()?.devices.find(d => d.id === ui.devId);

let saveTimer = null;
function save(c = cur(), now = false) {
  if (!c) return;
  c.updatedAt = Date.now(); clearTimeout(saveTimer);
  const doIt = () => DB.put('cases', clone(c)).catch(e => alert('Speichern fehlgeschlagen: ' + e));
  if (now) return doIt();
  saveTimer = setTimeout(doIt, 250);
}

/* ------------------------------------------------------------ Gerätetyp / Familie */
const SN_RE = /(SN-\d{3,5}-\d{3,5}|\d{2,6}\/\d{2,6}-\d{3,5})\s*$/i;
function familyOf(c, typ) {
  const T = String(typ || '').toUpperCase().replace(/^MESSKOPF\s+/, '');
  const f = (c.checklist.families || []).find(f => (f.match || []).some(m => T.startsWith(m.toUpperCase()) || T.includes(m.toUpperCase())));
  return f ? f.id : (c.checklist.fallback?.id || 'allgemein');
}
function famObj(c, id) { return (c.checklist.families || []).find(f => f.id === id) || c.checklist.fallback; }
function stepsFor(c, d) {
  if (c.art === 'rep') return c.checklist.repair.steps;
  if (c.art === 'ibn') return c.checklist.commissioning.steps;
  return famObj(c, d.fam).steps;
}

/* ------------------------------------------------------------ Fachlogik */
const photoNeed = (step, a) => (step.photo || 0) + (a.st === 'nok' && step.type !== 'check' && !(step.photo > 0) ? 1 : 0);
function stepMissing(step, a) {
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
function workMs(c) {
  const b = tv(c.times.beginn), e = tv(c.times.ende); if (!b || !e) return null;
  return e - b - (c.times.pausen || []).reduce((s, x) => s + (x.ende ? x.ende - x.start : 0), 0);
}
const zustandOk = z => (z?.photos || []).length > 0 || (z?.noPhoto?.on && (z.noPhoto.reason || '').trim());
function stage(c) {
  if (c.sign?.at) return 4;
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
  const u = c.ue || {}; const d = fmtD(c.createdAt); const p = [];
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
  return null;
}

/* ------------------------------------------------------------ Views */
const topbar = (title, back) => `<header class="top">${back ? `<button class="back" data-act="go" data-view="${back}">‹ Zurück</button>` : ''}<div class="title">${esc(title)}</div><div class="net ${navigator.onLine ? 'on' : ''}"><i></i>${navigator.onLine ? 'Online' : 'Offline'} · lokal gespeichert</div></header>`;
const V = {};

V.home = () => {
  const list = [...cases].sort((a, b) => b.createdAt - a.createdAt).map(c => {
    if (c.v !== 2) return `<div class="card case"><div class="main"><b>${esc(c.kunde)}</b><div class="small muted">Testeinsatz aus Version 0.1 – nicht mehr bearbeitbar</div></div><button class="btn sec small" data-act="delOld" data-id="${c.id}">Löschen</button></div>`;
    const st = c.sign?.at ? '<span class="badge b-ok">Abgeschlossen</span>' : '<span class="badge b-run">In Arbeit</span>';
    const done = c.devices.filter(d => devDone(c, d)).length;
    return `<div class="card case" data-act="open" data-id="${c.id}"><div class="main"><b>${esc(c.kunde)}</b><div class="small muted">${esc(c.parent || 'ohne Parent-Case')} · ${ARTEN[c.art].name} · ${fmtD(c.createdAt)} · ${done}/${c.devices.length} Geräte</div></div>${st}</div>`;
  }).join('');
  const cl = CHECKLIST;
  return topbar('ServiceNotes') + `<main class="wrap">
    <div><h1>Einsätze</h1><div class="muted small">Alles bleibt auf diesem Gerät. Version ${APP_VERSION}</div></div>
    ${cl.demo ? `<div class="lockinfo" style="background:var(--warnbg);color:var(--warnfg)">${ICON.warn}<span>Es ist nur die <b>Demo-Checkliste</b> aktiv. Importiere unten deine Checklisten-Datei.</span></div>` : ''}
    <button class="btn pri big" data-act="go" data-view="newcase">+ Neuer Einsatz</button>
    ${list || '<div class="card muted">Noch keine Einsätze.</div>'}
    <div class="card stack"><div class="lbl">Checklisten</div>
      <div class="small"><b>${esc(cl.name)}</b>${cl.demo ? '' : ` · Stand ${esc(cl.version)} · ${(cl.families || []).length} Gerätefamilien`}</div>
      ${cl.importedAt ? `<div class="small muted">Importiert am ${fmtDT(cl.importedAt)}. Liegt nur auf diesem Gerät.</div>` : ''}
      <label class="btn sec">Checklisten-Datei importieren (.json)<input type="file" accept=".json,application/json" data-checklist hidden></label>
    </div>
    <div class="card stack"><div class="lbl">Einstellungen</div>
      <label class="field">Dein Name (steht im Bericht)<input class="inp" data-bind="set.name" value="${esc(settings.name)}" placeholder="Vorname Nachname"></label>
      <label class="field">Firma<input class="inp" data-bind="set.firma" value="${esc(settings.firma)}" placeholder="Firmenname"></label>
    </div></main>`;
};

V.newcase = () => topbar('Neuer Einsatz', 'home') + `<main class="wrap">
  <div class="card stack">
    <div class="field">Einsatzart<div class="chips" id="nc-art">${Object.entries(ARTEN).map(([k, a], i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-act="pickArt" data-k="${k}">${a.name}</button>`).join('')}</div></div>
    <label class="field">Parent-Case-Nr.<input class="inp" id="nc-parent" placeholder="z. B. CAS43000-2026"></label>
    <label class="field">Kunde<input class="inp" id="nc-kunde" placeholder="Wird beim Excel-Import automatisch übernommen"></label>
    <div class="grid2"><label class="field">Land<input class="inp" id="nc-land"></label><label class="field">Ansprechpartner vor Ort<input class="inp" id="nc-ap"></label></div>
    <label class="field">Adresse<input class="inp" id="nc-adr"></label>
  </div>
  <button class="btn pri big" data-act="createCase">Einsatz anlegen</button></main>`;

function timeTile(c, key, label) {
  const t = c.times[key];
  const btnLbl = { ankunft: 'Angekommen', beginn: 'Arbeit beginnen', ende: 'Arbeit beenden' }[key];
  const can = !c.sign?.at && (key !== 'beginn' || c.times.ankunft) && (key !== 'ende' || stage(c) >= 3);
  return `<div class="time"><span class="k">${label}</span>${t ? `<span class="v">${fmtT(tv(t))}</span>${t.korr != null ? `<span class="c">korrigiert · erfasst ${fmtT(t.t)}</span>` : ''}${c.sign?.at ? '' : `<button class="btn ghost small" style="min-height:36px;justify-content:flex-start;padding:0" data-act="korr" data-k="${key}">korrigieren</button>`}`
    : `<button class="btn ${can ? 'pri' : ''}" ${can ? '' : 'disabled'} data-act="stamp" data-k="${key}">${btnLbl}</button>`}</div>`;
}
function zustandCard(c, which) {
  const z = c.zustand[which]; const ok = zustandOk(z); const locked = !!c.sign?.at;
  const title = which === 'vorher' ? 'Kundenzustand vorher' : 'Kundenzustand nachher';
  const sub = which === 'vorher' ? 'Verkabelung, Einstellungen, Produkt – so wie du es vorgefunden hast. Pro Linie reicht ein Foto.' : 'Derselbe Blick: alles wieder so wie vorgefunden.';
  return `<div class="card stack" ${ok ? '' : 'style="outline:2px solid var(--bad)"'}><div class="row"><h2 class="grow">${title}</h2>${ok ? `<span class="badge b-ok">✓ erledigt</span>` : '<span class="badge b-def">Pflicht</span>'}</div>
    <div class="small muted">${sub}</div>${photoGrid(z.photos, z.noPhoto?.on ? 0 : 1, which, locked)}${!locked && (!(z.photos || []).length || z.noPhoto?.on) ? noPhotoBox(z.noPhoto, which) : ''}</div>`;
}

V.case = () => {
  const c = cur(); const sg = stage(c); const locked = !!c.sign?.at;
  const pausen = c.times.pausen || []; const inPause = pausen.length && !pausen[pausen.length - 1].ende;
  const pauseMs = pausen.reduce((s, p) => s + (p.ende ? p.ende - p.start : 0), 0);
  const done = c.devices.filter(d => devDone(c, d)).length, n = c.devices.length;
  const unlocked = c.times.beginn && zustandOk(c.zustand.vorher);
  const st = (i, name, sub) => { const cls = sg > i ? 'done' : sg === i ? 'now' : 'lock';
    return `<button class="stage ${cls}" ${cls === 'lock' ? 'disabled' : ''} data-act="${i === 1 ? 'noop' : i === 2 ? 'goUe' : 'goSign'}"><b>${cls === 'lock' ? ICON.lock + ' ' : cls === 'done' ? '✓ ' : ''}${name}</b><span>${sub}</span></button>`; };
  const q = ui.search.trim(), qd = digits(q);
  let devs = c.devices.filter(d => !q || (qd && digits(d.sn).includes(qd)) || d.sn.toLowerCase().includes(q.toLowerCase()) || (d.typ || '').toLowerCase().includes(q.toLowerCase()));
  if (ui.filter === 'offen') devs = devs.filter(d => !devDone(c, d));
  if (ui.filter === 'erledigt') devs = devs.filter(d => devDone(c, d));
  if (ui.filter === 'probleme') devs = devs.filter(d => devDone(c, d) && devStatus(c, d) !== 'ok');
  const groups = {};
  const byLine = ui.group === 'linie';
  const keyOf = d => byLine ? (d.linie || '~') : (c.art === 'wk' ? d.fam : 'alle');
  devs.forEach(d => { const k = keyOf(d); (groups[k] = groups[k] || []).push(d); });
  const famOrder = [...(c.checklist.families || []).map(f => f.id), c.checklist.fallback?.id, 'alle'];
  const sortKeys = byLine ? (a, b) => (a === '~') - (b === '~') || a.localeCompare(b, 'de', { numeric: true }) : (a, b) => famOrder.indexOf(a) - famOrder.indexOf(b);
  const rows = Object.keys(groups).sort(sortKeys).map(k => {
    const all = c.devices.filter(d => keyOf(d) === k);
    const name = byLine ? (k === '~' ? 'Noch keiner Linie zugeordnet' : k) : (famObj(c, k)?.name || k);
    const head = (byLine || c.art === 'wk') ? `<div class="lbl" style="margin:12px 0 2px">${esc(name)} · ${all.filter(d => devDone(c, d)).length} / ${all.length} erledigt</div>` : '';
    return head + groups[k].map(d => {
      const s = devStatus(c, d); const sel = ui.selected.has(d.id);
      return `<div class="dev">${ui.selecting ? `<button class="cb ${sel ? 'on' : ''}" data-act="sel" data-id="${d.id}" aria-label="auswählen">${sel ? '<span style="color:#fff">' + ICON.check + '</span>' : ''}</button>` : ''}
        <div class="main" data-act="openDev" data-id="${d.id}"><div class="sn">${esc(d.sn)}</div><div class="meta">${esc(d.typ || 'ohne Typ')}${d.linie && !byLine ? ' · ' + esc(d.linie) : ''}${d.child ? ' · ' + esc(d.child) : ''}${d.bulk ? ' · Sammel-Abschluss' : ''}</div></div>${badge(s)}</div>`;
    }).join('');
  }).join('');
  const nextHint = !n ? 'Noch keine Geräte' : done < n ? `Noch ${n - done} Gerät${n - done === 1 ? '' : 'e'} offen` : 'Noch: Kundenzustand nachher';
  return topbar(c.kunde || 'Einsatz', 'home') + `<main class="wrap">
    <div class="card stack"><div class="row"><div class="grow"><h2>${esc(c.kunde || 'Kunde noch offen')}</h2><div class="small muted">${[c.land, c.adresse, c.ap].filter(Boolean).map(esc).join(' · ')}</div></div><span class="badge b-open">${esc(c.parent || 'ohne Parent-Case')}</span></div>
      <div class="small muted">${ARTEN[c.art].name}</div></div>
    <div class="card"><div class="lbl">Zeiten · automatisch erfasst</div><div class="times">
      ${timeTile(c, 'ankunft', 'Ankunft')}${timeTile(c, 'beginn', 'Arbeitsbeginn')}
      <div class="time"><span class="k">Pausen</span><span class="v">${pausen.length ? fmtDur(pauseMs) : '–'}</span>${c.times.beginn && !locked && !c.times.ende ? `<button class="btn ${inPause ? 'warn' : 'sec'}" data-act="pause">${inPause ? 'Pause beenden' : 'Pause starten'}</button>` : ''}</div>
      ${timeTile(c, 'ende', 'Arbeitsende')}</div></div>
    ${c.times.beginn ? zustandCard(c, 'vorher') : ''}
    <div class="stages">${st(1, 'Geräte', `${done} / ${n} erledigt`)}${st(2, 'Übergabe-Check', sg >= 2 ? (c.ue?.doneAt ? 'erledigt' : 'jetzt dran') : 'nach allen Geräten')}${st(3, 'Unterschrift', sg >= 3 ? (c.sign?.at ? 'erledigt' : 'jetzt dran') : 'nach Übergabe')}</div>
    ${locked ? `<button class="btn ok big" data-act="go" data-view="done">Bericht &amp; CE-Übertragung</button>` : ''}
    <div class="card stack">
      <div class="row"><h2 class="grow">Geräte</h2>${locked ? '' : `<button class="btn sec small" data-act="addDev">+ Gerät</button>`}</div>
      ${!unlocked && !locked ? `<div class="lockinfo">${ICON.lock}<span>Checklisten sind gesperrt, bis „Angekommen“, „Arbeit beginnen“ und das Foto vom Kundenzustand vorher erledigt sind.</span></div>` : ''}
      ${n ? `<div class="progress"><i style="width:${Math.round(done / n * 100)}%"></i></div>` : ''}
      ${n === 0 ? `<div class="stack"><div class="muted small">${c.art === 'wk' ? 'Lade die Geräteliste aus CE (Excel, unbearbeitet) oder füg Geräte einzeln hinzu.' : 'Füg das Gerät mit „+ Gerät“ hinzu.'}</div>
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
    ${c.devices.length && c.devices.every(d => devDone(c, d)) ? zustandCard(c, 'nachher') : ''}
    ${locked ? '' : `<button class="btn ghost" style="color:var(--bad)" data-act="delCase">Einsatz löschen</button>`}
  </main>
  ${sg === 1 ? `<div class="bar"><div class="in"><span class="hint bad">${ICON.warn} ${nextHint}</span><button class="btn" disabled>${ICON.lock} Übergabe</button></div></div>`
    : !locked ? `<div class="bar"><div class="in"><span class="hint ok">${ICON.check} Alle Geräte erledigt</span><button class="btn pri" data-act="${sg === 2 ? 'goUe' : 'goSign'}">${sg === 2 ? 'Zum Übergabe-Check' : 'Zur Unterschrift'}</button></div></div>` : ''}`;
};

function chipsField(label, list, field, val, ctxAct) {
  return `<div class="field">${label}<div class="chips">${list.map(r => `<button class="chip ${val === r ? 'on' : ''}" data-act="${ctxAct}" data-f="${field}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>`;
}
function stepBody(c, d, step, idx, a) {
  const isCheck = step.type === 'check';
  let h = `<div class="row"><span class="dot now">${idx + 1}</span><h2 class="grow">${esc(step.q)}</h2>${step.critical ? '<span class="badge b-run">entscheidet Bestanden</span>' : ''}</div>`;
  if (step.hint) h += `<div class="small muted" style="background:#F4F6F8;border-radius:10px;padding:8px 12px"><b>Hinweis (intern, nicht im Bericht):</b> ${esc(step.hint)}</div>`;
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
  const c = cur(), d = curDev(); const steps = stepsFor(c, d); const locked = !!c.sign?.at;
  const idx = steps.findIndex(s => !d.ans[s.id]?.doneAt);
  const pills = steps.map((s, i) => `<span class="pill ${d.ans[s.id]?.doneAt ? 'done' : i === idx ? 'now' : ''}"></span>`).join('');
  const lastDone = idx === -1 ? steps.length - 1 : idx - 1;
  const fam = c.art === 'wk' ? famObj(c, d.fam).name : ARTEN[c.art].name;
  const nextPhotoStep = idx === -1 ? -1 : steps.findIndex((s, i) => i >= idx && s.photo && !(d.ans[s.id]?.photos || []).length && !d.ans[s.id]?.doneAt);
  const allOkLabel = nextPhotoStep === idx ? '' : nextPhotoStep > idx ? `Alles OK bis Schritt ${nextPhotoStep + 1} (Foto)` : 'Alles OK';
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
      <div class="pills">${pills}</div><div class="small muted">${idx === -1 ? 'Alle Schritte erledigt' : `Schritt ${idx + 1} von ${steps.length}`}</div>
      ${idx !== -1 && !locked && allOkLabel ? `<button class="btn ok big" data-act="allOk">${ICON.check} ${allOkLabel}</button>` : ''}</div>
    ${d.bulk ? `<div class="lockinfo">${ICON.lock}<span>Per Sammel-Abschluss „Alles OK“ erledigt (${fmtDT(d.bulk)}). Steht so im Bericht.</span></div>` : ''}
    ${cards}${tail}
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
    ${locked ? `${c.sign?.at ? '' : '<button class="btn sec" data-act="ueReopen">Bearbeiten</button>'}<button class="btn pri" data-act="goSign">Zur Unterschrift</button>` : `<button class="btn ${miss.length ? '' : 'ok'}" ${miss.length ? 'disabled' : ''} data-act="ueDone" id="ue-btn">Übergabe abschließen</button>`}</div></div>`;
};

function counts(c) { const r = { ok: 0, note: 0, fail: 0 }; c.devices.forEach(d => r[devStatus(c, d)] = (r[devStatus(c, d)] || 0) + 1); return r; }

V.sign = () => {
  const c = cur(); const k = counts(c); const needEnd = !c.times.ende;
  if (c.sign?.at) return V.done();
  return topbar('Unterschrift', 'case') + `<main class="wrap">
    <div><h1>Abschluss beim Kunden</h1><div class="muted small">Bitte dem Kunden zeigen. Danach ist der Bericht gesperrt.</div></div>
    <div class="card stack"><div class="lbl">Zusammenfassung</div>
      <div class="grid3"><div class="val ok" style="outline:0"><b>${k.ok}</b><small>OK</small></div><div class="val" style="background:var(--warnbg)"><b style="color:var(--warnfg)">${k.note}</b><small>OK mit Hinweis</small></div><div class="val bad" style="outline:0"><b>${k.fail}</b><small>nicht bestanden</small></div></div>
      <div class="small">Ankunft ${fmtT(tv(c.times.ankunft))} · Arbeit ${fmtT(tv(c.times.beginn))}–${fmtT(tv(c.times.ende))} · Arbeitszeit <b>${fmtDur(workMs(c))}</b></div>
      <div class="quote small">${esc(ueSentence(c))}</div></div>
    ${needEnd ? `<div class="card stack"><div class="lockinfo">${ICON.lock}<span>Vor der Unterschrift muss das Arbeitsende gestempelt sein.</span></div><button class="btn pri" data-act="stamp" data-k="ende">Arbeit jetzt beenden</button></div>` : `
    <div class="card stack" style="outline:2px solid var(--accent)"><h2>Bestätigung durch den Kunden</h2><div class="quote">${CONFIRM}</div>
      <label class="field">Name in Druckbuchstaben (Pflicht)<input class="inp" id="sig-name" value="${esc(c.ap || '')}"></label>
      <div class="sig"><canvas id="sig"></canvas><span class="hint">Hier mit Finger oder Stift unterschreiben</span></div>
      <div class="row"><button class="btn ghost" data-act="sigClear">Unterschrift löschen</button><span class="grow"></span></div></div>`}
  </main>
  ${needEnd ? '' : `<div class="bar"><div class="in"><span class="hint muted small">Danach: PDF + CE-Übertragung</span><button class="btn ok" data-act="doSign">Unterschreiben &amp; sperren</button></div></div>`}`;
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
    <div class="card stack" style="outline:2px solid var(--ok)"><div class="row"><span class="dot ok">${ICON.check}</span><h2 class="grow">Unterschrieben &amp; gesperrt</h2></div>
      <div class="small muted">${esc(c.sign.name)} · ${fmtDT(c.sign.at)} · ${k.ok} OK, ${k.note} mit Hinweis, ${k.fail} nicht bestanden</div></div>
    <button class="btn pri big" data-act="pdf">PDF-Bericht teilen / speichern</button>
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
  if (!['home', 'newcase'].includes(ui.view) && (!cur() || cur().v !== 2)) ui.view = 'home';
  if (ui.view === 'device' && !curDev()) ui.view = 'case';
  $('#app').innerHTML = V[ui.view]();
  if (ui.view === 'sign') setupSig();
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

const ACT = {
  noop() { },
  go(ds) { if (ds.view === 'case') ui.devId = null; go(ds.view); },
  open(ds) { ui.caseId = ds.id; ui.search = ''; ui.filter = 'alle'; ui.selecting = false; ui.selected.clear(); go('case'); },
  async delOld(ds) { if (!confirm('Testeinsatz aus Version 0.1 löschen?')) return; for (const p of await DB.all('photos')) if (p.caseId === ds.id) await DB.del('photos', p.id); await DB.del('cases', ds.id); cases = cases.filter(x => x.id !== ds.id); render(); },
  pickArt(ds) { document.querySelectorAll('#nc-art .chip').forEach(b => b.classList.toggle('on', b.dataset.k === ds.k)); },
  async createCase() {
    const c = { v: 2, id: uid(), createdAt: Date.now(), art: document.querySelector('#nc-art .chip.on').dataset.k,
      parent: $('#nc-parent').value.trim(), kunde: $('#nc-kunde').value.trim(), land: $('#nc-land').value.trim(), ap: $('#nc-ap').value.trim(), adresse: $('#nc-adr').value.trim(),
      checklist: clone(CHECKLIST), times: { pausen: [] }, zustand: { vorher: {}, nachher: {} }, devices: [], ue: {}, sign: null, korrekturen: [], nachtraege: [] };
    cases.push(c); await save(c, true); ui.caseId = c.id; go('case');
  },
  stamp(ds) { cur().times[ds.k] = { t: Date.now() }; save(); render(); },
  pause() { const p = cur().times.pausen; const l = p[p.length - 1]; if (l && !l.ende) l.ende = Date.now(); else p.push({ start: Date.now() }); save(); render(); },
  async korr(ds) {
    const c = cur(); const t = c.times[ds.k];
    const r = await modal(`<h2>Zeit korrigieren</h2><div class="small muted">Erfasst: ${fmtT(t.t)}. Die erfasste Zeit bleibt erhalten und steht mit Grund im Bericht.</div>
      <label class="field">Neue Uhrzeit<input class="inp" type="time" name="time" value="${fmtT(tv(t))}"></label>
      <label class="field">Grund (Pflicht)<input class="inp" name="grund" placeholder="z. B. Knopf vergessen"></label>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="time,grund">Speichern</button></div>`);
    if (!r) return;
    const [h, m] = r.time.split(':').map(Number); const d = new Date(t.t); d.setHours(h, m, 0, 0);
    t.korr = d.getTime(); t.grund = r.grund.trim(); c.korrekturen.push({ at: Date.now(), feld: ds.k, von: t.t, auf: t.korr, grund: t.grund }); save(); render();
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
    if (!c.sign?.at && !(c.times.beginn && zustandOk(c.zustand.vorher))) { toast('Erst „Angekommen“, „Arbeit beginnen“ und Foto „Kundenzustand vorher“'); return; }
    if (ui.selecting) { ACT.sel(ds); return; }
    ui.devId = ds.id; const d = curDev(); if (!d.linie && c.lastLinie && !c.sign?.at) { d.linie = c.lastLinie; save(); }
    ui.search = ''; go('device');
  },
  ans(ds) {
    const s = curStep(); if (!s) return; const a = stepAns();
    if (ds.f === 'st') {
      a.st = ds.v;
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
      if (s.photo && (a.photos || []).length < s.photo && !(a.noPhoto?.on && (a.noPhoto.reason || '').trim())) break;
      a.st = 'ok'; a.doneAt = now; n++;
    }
    save(); render(); scrollToNow(); if (n) toast(`${n} Punkt(e) als OK abgeschlossen`);
  },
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
  ueReopen() { if (cur().sign?.at) return; delete cur().ue.doneAt; save(); render(); },
  sigClear() { setupSig(true); },
  async doSign() {
    const c = cur(); const name = $('#sig-name').value.trim();
    if (!name) { $('#sig-name').focus(); toast('Bitte Namen in Druckbuchstaben eintragen'); return; }
    if (!sigState.strokes) { toast('Bitte unterschreiben lassen'); return; }
    const r = await modal(`<h2>Jetzt sperren?</h2><div>Danach kann der Bericht nicht mehr geändert werden. Korrekturen gehen nur noch als Nachtrag.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Zurück</button><button class="btn ok" data-m="ok">Unterschreiben &amp; sperren</button></div>`);
    if (!r) return;
    c.sign = { name, png: sigState.canvas.toDataURL('image/png'), at: Date.now(), text: CONFIRM };
    await save(c, true); go('done');
  },
  async pdf() { try { const blob = await buildPdf(cur()); await shareFile(blob, pdfName(cur()), 'application/pdf'); } catch (e) { console.error(e); alert('PDF-Fehler: ' + e.message); } },
  async csv() { const c = cur(); await shareFile(new Blob([buildCsv(c)], { type: 'text/csv' }), `CE_${(c.parent || 'Einsatz').replace(/[^\w-]/g, '_')}.csv`, 'text/csv'); },
  async copy(ds, b) {
    const txt = document.getElementById(ds.target)?.textContent || '';
    try { await navigator.clipboard.writeText(txt); b.innerHTML = ICON.check + ' Kopiert'; setTimeout(() => b.innerHTML = ICON.copy + ' Kopieren', 1800); }
    catch { toast('Kopieren nicht möglich – Text lange antippen'); }
  },
  async nachtrag() {
    const r = await modal(`<h2>Nachtrag</h2><div class="small muted">Wird mit Datum und Uhrzeit angehängt. Der unterschriebene Teil bleibt unverändert.</div>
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
    await DB.del('cases', c.id); cases = cases.filter(x => x.id !== c.id); go('home');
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
  if (el.dataset.photo && el.files?.[0]) {
    const ctx = el.dataset.photo, d = curDev();
    const label = ctx === 'ue' ? 'Übergabe' : ctx === 'vorher' ? 'Zustand vorher' : ctx === 'nachher' ? 'Zustand nachher' : `SN ${d?.sn || ''}`;
    try { const id = await addPhoto(el.files[0], label); const o = ctxObj(ctx); (o.photos = o.photos || []).push(id); if (o.noPhoto) o.noPhoto.on = false; save(); render(); }
    catch (err) { alert('Foto konnte nicht gespeichert werden: ' + err); }
  }
  if (el.dataset.import !== undefined && el.files?.[0]) {
    try {
      const res = await importCE(el.files[0]); const c = cur(); let added = 0;
      res.devices.forEach(r => { if (r.sn && !c.devices.some(d => d.sn === r.sn)) { c.devices.push(newDevice(c, r.sn, r.typ, r.child)); added++; } });
      if (!c.kunde && res.kunde) c.kunde = res.kunde; if (!c.land && res.land) c.land = res.land;
      save(); render(); toast(`${added} Geräte importiert`);
    } catch (err) { alert('Import fehlgeschlagen: ' + err.message); }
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

/* ------------------------------------------------------------ Unterschrift */
const sigState = { canvas: null, strokes: 0 };
function setupSig(clear) {
  const cv = $('#sig'); if (!cv) return;
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  cv.width = r.width * dpr; cv.height = r.height * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#14212E';
  sigState.canvas = cv; sigState.strokes = 0; if (clear) g.clearRect(0, 0, r.width, r.height);
  let drawing = false; const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { drawing = true; cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.1, y + 0.1); g.stroke(); sigState.strokes++; };
  cv.onpointermove = e => { if (!drawing) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); };
  cv.onpointerup = cv.onpointercancel = () => { drawing = false; };
}

/* ------------------------------------------------------------ Teilen */
async function shareFile(blob, name, type) {
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
const pdfName = c => `ServiceNotes_${(c.parent || c.kunde || 'Einsatz').replace(/[^\wäöüÄÖÜß-]/g, '_')}_${fmtD(c.createdAt).split('.').reverse().join('-')}.pdf`;
function buildCsv(c) {
  const rows = [['Child-Case', 'Seriennummer', 'Typ', 'Ergebnis', 'Flow', 'Description of Problem', 'Cause of Problem', 'Solution of Problem']];
  c.devices.forEach(d => rows.push([d.child, d.sn, d.typ, STATUS[devStatus(c, d)][0], flowOf(c, d), d.ce?.desc || '', d.ce?.cause || '', d.ce?.sol || '']));
  return '\uFEFF' + rows.map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

/* ------------------------------------------------------------ PDF */
async function docId(c) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ ...c, sign: { ...c.sign, png: (c.sign?.png || '').length } })));
  return [...new Uint8Array(h)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase().match(/.{4}/g).join('-');
}
const W1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const pdfTxt = s => String(s ?? '').replace(/→/g, '->').replace(/[✓✔]/g, 'OK').replace(/×/g, 'x').replace(/[\u2009\u202F]/g, ' ').split('').map(ch => (ch.charCodeAt(0) < 256 || W1252.includes(ch)) ? ch : '?').join('');

async function buildPdf(c) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(`ServiceNotes ${c.parent || ''} ${c.kunde}`); doc.setCreator('ServiceNotes ' + APP_VERSION); doc.setProducer('ServiceNotes');
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4 = [595.28, 841.89], M = 42, CW = A4[0] - 2 * M;
  const C = { text: rgb(.106, .141, .188), muted: rgb(.357, .404, .459), line: rgb(.84, .86, .89), dark: rgb(.078, .129, .18),
    ok: rgb(.12, .37, .2), rep: rgb(.54, .29, .03), def: rgb(.61, .11, .08), okbg: rgb(.86, .94, .89), repbg: rgb(.99, .92, .83), defbg: rgb(.98, .88, .87), blue: rgb(.11, .3, .85), warn: rgb(.71, .33, .04), soft: rgb(.96, .97, .98) };
  const id = await docId(c); let page, y;
  const newPage = sub => {
    page = doc.addPage(A4); y = A4[1] - M;
    page.drawText('Servicedokumentation', { x: M, y: y - 16, size: 18, font: FB, color: C.dark });
    page.drawText(pdfTxt(sub), { x: M, y: y - 31, size: 9.5, font: F, color: C.muted });
    [['Parent-Case ', c.parent || '–'], ['Datum ', fmtD(c.createdAt)], ['Einsatz ', ARTEN[c.art].name]].forEach(([k, v], i) => {
      const t = pdfTxt(v), w = FB.widthOfTextAtSize(t, 8.5), kw = F.widthOfTextAtSize(k, 8.5);
      page.drawText(t, { x: A4[0] - M - w, y: y - 10 - i * 11, size: 8.5, font: FB, color: C.text }); page.drawText(k, { x: A4[0] - M - w - kw, y: y - 10 - i * 11, size: 8.5, font: F, color: C.muted }); });
    y -= 42; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 1.5, color: C.dark }); y -= 14;
  };
  const wrap = (s, font, size, w) => { const out = []; pdfTxt(s).split('\n').forEach(par => { let line = ''; par.split(' ').forEach(word => { const t = line ? line + ' ' + word : word; if (font.widthOfTextAtSize(t, size) <= w) line = t; else { if (line) out.push(line); line = word; } }); out.push(line); }); return out; };
  const ensure = (h, sub) => { if (y - h < M + 24) newPage(sub); };
  const text = (s, o = {}) => { const size = o.size || 9.5, font = o.bold ? FB : F, lh = size * 1.35; wrap(s, font, size, o.w ?? CW).forEach(l => { ensure(lh, o.sub); page.drawText(l, { x: o.x ?? M, y: y - size, size, font, color: o.color || C.text }); y -= lh; }); };
  const heading = (s, sub, color) => { ensure(40, sub); y -= 6; page.drawText(pdfTxt(s.toUpperCase()), { x: M, y: y - 10, size: 10, font: FB, color: color || C.dark }); y -= 18; };
  const kv = (rows, kw, sub) => rows.forEach(([k, v]) => { const lines = wrap(v, F, 9.5, CW - kw); const h = lines.length * 13 + 4; ensure(h, sub);
    page.drawText(pdfTxt(k), { x: M, y: y - 9.5, size: 9.5, font: F, color: C.muted }); lines.forEach((l, i) => page.drawText(l, { x: M + kw, y: y - 9.5 - i * 13, size: 9.5, font: F, color: C.text }));
    y -= h; page.drawLine({ start: { x: M, y: y + 1 }, end: { x: A4[0] - M, y: y + 1 }, thickness: .4, color: C.line }); y -= 3; });
  const allPhotos = await DB.all('photos'); const imgCache = new Map();
  const getImg = async pid => { if (imgCache.has(pid)) return imgCache.get(pid); const p = allPhotos.find(x => x.id === pid); if (!p) return null; const im = await doc.embedJpg(new Uint8Array(await p.blob.arrayBuffer())); imgCache.set(pid, im); return im; };
  const photoRow = async (ids, sub, h = 110, per = 3) => { if (!ids?.length) return; const gap = 8, w = (CW - gap * (per - 1)) / per;
    for (let i = 0; i < ids.length; i += per) { ensure(h + 8, sub);
      for (let j = 0; j < per && i + j < ids.length; j++) { const im = await getImg(ids[i + j]); if (!im) continue; const sc = Math.min(w / im.width, h / im.height);
        page.drawImage(im, { x: M + j * (w + gap) + (w - im.width * sc) / 2, y: y - h + (h - im.height * sc) / 2, width: im.width * sc, height: im.height * sc }); }
      y -= h + 8; } };
  const k = counts(c); const SUB1 = ARTEN[c.art].name + ' · ' + (c.kunde || '');

  newPage(SUB1);
  const colW = (CW - 14) / 2, y0 = y;
  const block = (x, title, lines) => { let yy = y0; page.drawText(pdfTxt(title), { x, y: yy - 10, size: 10, font: FB, color: C.dark }); yy -= 24;
    lines.filter(l => l[0]).forEach(([t, b]) => wrap(t, b ? FB : F, b ? 11 : 9.5, colW).forEach(l => { page.drawText(l, { x, y: yy - 10, size: b ? 11 : 9.5, font: b ? FB : F, color: C.text }); yy -= 14; })); return yy; };
  const ya = block(M, 'KUNDE', [[c.kunde || '–', true], [c.adresse], [c.land], [c.ap ? 'Ansprechpartner vor Ort: ' + c.ap : '']]);
  const yb = block(M + colW + 14, 'DURCHGEFÜHRT VON', [[settings.name || '[Name in Einstellungen eintragen]', true], [settings.firma], ['Checklisten: ' + (c.checklist.name || '') + (c.checklist.version ? ' (' + c.checklist.version + ')' : '')]]);
  y = Math.min(ya, yb) - 6;
  heading('Zeiten · automatisch erfasst', SUB1);
  const tRow = (l, key) => { const t = c.times[key]; if (!t) return [l, '–']; return [l, t.korr != null ? `${fmtT(t.korr)} (korrigiert, erfasst ${fmtT(t.t)} – Grund: ${t.grund})` : fmtT(t.t)]; };
  kv([tRow('Ankunft beim Kunden', 'ankunft'), tRow('Arbeitsbeginn', 'beginn'), ['Pausen', (c.times.pausen || []).filter(p => p.ende).map(p => `${fmtT(p.start)}–${fmtT(p.ende)}`).join(', ') || 'keine'], tRow('Arbeitsende', 'ende'), ['Arbeitszeit (ohne Pausen)', fmtDur(workMs(c))]], 170, SUB1);
  heading('Ergebnis', SUB1); ensure(46, SUB1);
  const bw = (CW - 24) / 4;
  [[k.ok, 'OK', C.okbg, C.ok], [k.note, 'OK mit Hinweis', C.repbg, C.rep], [k.fail, 'nicht bestanden', C.defbg, C.def], [c.devices.length, 'Geräte gesamt', C.soft, C.text]].forEach(([n, l, bg, fg], i) => {
    const x = M + i * (bw + 8); page.drawRectangle({ x, y: y - 40, width: bw, height: 40, color: bg });
    page.drawText(String(n || 0), { x: x + 8, y: y - 22, size: 16, font: FB, color: fg }); page.drawText(pdfTxt(l), { x: x + 8, y: y - 34, size: 8.5, font: F, color: fg }); });
  y -= 50; text('Messwerte und Prüfmittel stehen in den Kalibrier-Zertifikaten. Einzelnachweis und Auffälligkeiten im Anhang.', { color: C.muted, size: 8.5, sub: SUB1 });
  heading('Kundenzustand vorher / nachher', SUB1);
  const zText = (lbl, z) => `${lbl}: ${(z.photos || []).length ? z.photos.length + ' Foto(s)' : 'KEIN FOTO – Grund: ' + (z.noPhoto?.reason || '')}`;
  text(zText('Vorher', c.zustand.vorher) + '   ·   ' + zText('Nachher', c.zustand.nachher), { sub: SUB1 });
  await photoRow([...(c.zustand.vorher.photos || []), ...(c.zustand.nachher.photos || [])], SUB1, 70, 5);
  heading('Zustand bei Übergabe', SUB1, C.warn);
  const u = c.ue || {};
  kv([['Funktionstest durchgeführt', u.funk === 'ja' ? 'Ja' : `Nein – ${u.funkText || ''}`], ['Test unter realen Produktionsbedingungen', u.prod === 'ja' ? 'Ja' : 'Nein'],
    ...(u.prod === 'nein' ? [['Grund', u.prodReason === 'Sonstiges' ? u.prodText : u.prodReason], ['Ersatzweise getestet', u.ersatz]] : []),
    ['Nachweis', (u.photos || []).length ? `${u.photos.length} Foto(s), Übergabe ${fmtT(u.doneAt)}` : `KEIN FOTO – Grund: ${u.noPhoto?.reason || ''}`]], 200, SUB1);
  await photoRow(u.photos, SUB1, 70, 5);
  ensure(190, SUB1); heading('Bestätigung durch den Kunden', SUB1, C.blue);
  text(c.sign?.text || CONFIRM, { sub: SUB1 }); if (u.prod === 'nein') text('Dies schließt die Angabe ein, dass ein Test unter realen Produktionsbedingungen nicht möglich war.', { sub: SUB1 });
  y -= 8; const sw = (CW - 28) / 3, base = y - 62;
  if (c.sign?.png) { const sig = await doc.embedPng(await (await fetch(c.sign.png)).arrayBuffer()); const sc = Math.min(sw / sig.width, 58 / sig.height); page.drawImage(sig, { x: M + sw + 14, y: base + 2, width: sig.width * sc, height: sig.height * sc }); }
  [[c.sign?.name || '', 'Name in Druckbuchstaben'], ['', 'Unterschrift Kunde'], [c.sign ? fmtDT(c.sign.at) + ' Uhr' : '', 'Datum, Uhrzeit (automatisch) · vor Ort']].forEach(([v, l], i) => { const x = M + i * (sw + 14);
    if (v) page.drawText(pdfTxt(v), { x, y: base + 4, size: 10.5, font: F, color: C.text }); page.drawLine({ start: { x, y: base }, end: { x: x + sw, y: base }, thickness: .8, color: C.text }); page.drawText(pdfTxt(l), { x, y: base - 10, size: 7.5, font: F, color: C.muted }); });
  y = base - 20;

  const SUB2 = 'Anhang 1 · Einzelnachweis aller Geräte'; newPage(SUB2);
  text('Jede Zeile entspricht einer abgeschlossenen Checkliste. Uhrzeit = Abschluss. * = Sammel-Abschluss „Alles OK“.', { color: C.muted, size: 8.5, sub: SUB2 }); y -= 4;
  const cols = [['#', 18], ['Seriennr.', 78], ['Typ', 104], ['Child-Case', 74], ['Ergebnis', 70], ['Status CE', 112], ['Uhrzeit', 34], ['Fotos', 21]];
  const thead = () => { let x = M; cols.forEach(([h, w]) => { page.drawText(pdfTxt(h.toUpperCase()), { x, y: y - 8, size: 7, font: FB, color: C.muted }); x += w; }); y -= 12; page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: .7, color: C.line }); y -= 2; };
  thead();
  c.devices.forEach((d, i) => {
    const st = devStatus(c, d); const nph = Object.values(d.ans).reduce((s, a) => s + (a.photos || []).length, 0); const last = Math.max(0, ...Object.values(d.ans).map(a => a.doneAt || 0));
    const cells = [String(i + 1), d.sn, (d.typ || '') + (d.linie ? ' · ' + d.linie : ''), d.child, STATUS[st][0] + (d.bulk ? '*' : ''), flowOf(c, d).replace('Device_', ''), last ? fmtT(last) : '', nph ? String(nph) : '–'];
    const lines = cells.map((v, j) => wrap(v || '', j === 1 ? FB : F, 8, cols[j][1] - 4)); const h = Math.max(...lines.map(l => l.length)) * 10 + 5;
    if (y - h < M + 24) { newPage(SUB2); thead(); }
    let x = M; lines.forEach((ls, j) => { ls.forEach((l, li) => page.drawText(l, { x, y: y - 8 - li * 10, size: 8, font: j === 1 ? FB : F, color: j === 4 ? (st === 'ok' ? C.ok : st === 'note' ? C.rep : C.def) : C.text })); x += cols[j][1]; });
    y -= h; page.drawLine({ start: { x: M, y: y + 1 }, end: { x: A4[0] - M, y: y + 1 }, thickness: .3, color: C.line });
  });

  const SUB3 = 'Anhang 2 · Auffälligkeiten, Fotos, Protokoll'; newPage(SUB3);
  const isIssue = a => a?.st === 'nok' || a?.noPhoto?.on;
  const issues = c.devices.filter(d => stepsFor(c, d).some(s => isIssue(d.ans[s.id])));
  if (!issues.length) text('Keine Auffälligkeiten.', { sub: SUB3 });
  for (const d of issues) {
    const st = devStatus(c, d);
    heading(`SN ${d.sn} · ${d.typ || ''}${d.child ? ' · ' + d.child : ''}`, SUB3, st === 'fail' ? C.def : st === 'note' ? C.rep : C.dark);
    for (const s of stepsFor(c, d)) {
      const a = d.ans[s.id] || {}; if (!isIssue(a)) continue;
      const rows = [['Prüfpunkt', s.q], ['Ergebnis', stepSummary(s, a)]]; if (a.noPhoto?.on) rows.push(['Foto', 'NICHT MÖGLICH – ' + (a.noPhoto.reason || '')]); rows.push(['Abgeschlossen', fmtDT(a.doneAt)]);
      kv(rows, 110, SUB3); await photoRow(a.photos, SUB3, 95); y -= 4;
    }
    if (needsPassQ(c, d)) kv([['Bewertung', d.pass === 'ja' ? 'Trotz Auffälligkeit bestanden' : 'Nicht bestanden']], 110, SUB3);
    if (devFail(c, d) && ceComplete(d)) kv([['Problem', d.ce.desc], ['Ursache', d.ce.cause], ['Lösung', d.ce.sol]], 110, SUB3);
  }
  const routine = c.devices.map(d => ({ d, ids: stepsFor(c, d).filter(s => !isIssue(d.ans[s.id])).flatMap(s => d.ans[s.id]?.photos || []) })).filter(x => x.ids.length);
  if (routine.length) {
    const SUB4 = 'Anhang 3 · Fotodokumentation (Routinefotos)'; newPage(SUB4);
    text('Pflichtfotos aus den Checklisten, z. B. Kundeneinstellungen und Verkabelung vor/nach der Kalibrierung. Uhrzeit und Seriennummer stehen im Foto.', { color: C.muted, size: 8.5, sub: SUB4 }); y -= 4;
    for (const { d, ids } of routine) { ensure(80, SUB4); text(`SN ${d.sn} · ${d.typ || ''}`, { bold: true, size: 9, sub: SUB4 }); await photoRow(ids, SUB4, 62, 6); }
  }
  heading('Änderungsprotokoll', routine.length ? 'Anhang 3 · Fotodokumentation (Routinefotos)' : SUB3);
  const log = [...(c.korrekturen || []).map(x => [fmtDT(x.at), `Zeitkorrektur ${x.feld}: ${fmtT(x.von)} -> ${fmtT(x.auf)}. Grund: ${x.grund}`]), ...(c.nachtraege || []).map(n => [fmtDT(n.at), `NACHTRAG nach Unterschrift: ${n.text}`])];
  if (log.length) kv(log, 110, SUB3); else text('Keine Korrekturen, keine Nachträge.', { sub: SUB3 });

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 30 }, end: { x: A4[0] - M, y: 30 }, thickness: .5, color: C.line });
    p.drawText(pdfTxt(`ServiceNotes ${APP_VERSION}${c.sign ? ' · unterschrieben ' + fmtDT(c.sign.at) + ' · danach gesperrt' : ' · ENTWURF'}`), { x: M, y: 19, size: 7, font: F, color: C.muted });
    const r = `Dokument-ID ${id} · Seite ${i + 1} von ${pages.length}`; p.drawText(r, { x: A4[0] - M - F.widthOfTextAtSize(r, 7), y: 19, size: 7, font: F, color: C.muted });
  });
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

/* ------------------------------------------------------------ Start */
(async function init() {
  try { await DB.open(); cases = await DB.all('cases'); await loadPhotos(); if (navigator.storage?.persist) navigator.storage.persist(); }
  catch (e) { $('#app').innerHTML = `<div class="boot">Speicher nicht verfügbar: ${esc(e.message)}<br>Bitte nicht im privaten Modus öffnen.</div>`; return; }
  render();
  window.addEventListener('online', render); window.addEventListener('offline', render);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
