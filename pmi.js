/* ServiceNotes – PMI (Preventive Maintenance Inspection).
   Hier steht nur der Baukasten. Der Inhalt (Abschnitte, Prüfpunkte, Sollwerte) kommt aus der privaten Checklisten-Datei unter `pmi`:
   [{ id, name, fams: [Gerätearten], rev, hinweis, abschnitte: [{ id, nr, name, hinweis, steht, k, cols, punkte: [{ id, q, k, soll, einheit, min, max, cols, opts, auto, merken, pflicht }] }] }]
   k: 'rate' Bewertung · 'wert' Messwert mit Bewertung · 'text' · 'lang' mehrzeilig · 'datum' · 'wahl' (opts) · Abschnitt 'tab' freie Tabelle (cols: [{ id, q, opts }]) · 'fazit' Zusammenfassung aus allen NOK */
'use strict';

const PMI_R = { ok: ['OK', 'ok'], nok: ['Not OK', 'nok'], na: ['N.A.', 'na'], nt: ['Not tested', 'na'] };
const pmiDefs = c => c?.checklist?.pmi || [];
const pmiDef = (c, d) => pmiDefs(c).find(p => p.id === d.pmi?.def) || pmiDefs(c).find(p => (p.fams || []).includes(d.fam));
const pmiOf = d => { const p = d.pmi ||= {}; p.a ||= {}; p.tab ||= {}; return p; };
const istRate = p => !p.k || p.k === 'rate' || p.k === 'wert';
const pmiPunkte = def => (def?.abschnitte || []).flatMap(s => (s.punkte || []).map(p => ({ ...p, s })));
const pmiZahl = v => { const s = String(v ?? '').trim().replace(',', '.'); return /^[-+]?\d+(\.\d+)?$/.test(s) ? +s : null; };
const pmiWerte = (p, a) => p.cols ? p.cols.map((_, i) => a?.v?.[i] || '') : [a?.v?.[0] || ''];
// Letzte PMI desselben Geräts (andere Einsätze), für „Letztes Mal“
function pmiVorher(c, d) {
  let best = null; cases.forEach(x => { if (x.id === c.id || x.art !== 'pmi') return; x.devices.forEach(e => { if (gross(e.sn) === gross(d.sn) && e.pmi && (startOf(x) || x.createdAt) < (startOf(c) || c.createdAt) && !((best?.at || 0) > lastDone(e))) best = { p: e.pmi, at: lastDone(e) || x.createdAt }; }); });
  return best;
}
// Beim ersten Öffnen: was sich selten ändert (z. B. das Messgerät), aus der letzten PMI übernehmen
function pmiStart(c, d) {
  const def = pmiDef(c, d), p = pmiOf(d); if (p.start || !def || c.closed?.at) return; p.start = Date.now(); p.def = def.id;
  const alle = cases.filter(x => x.id !== c.id && x.art === 'pmi').flatMap(x => x.devices).filter(e => e.pmi?.def === def.id).sort((a, b) => lastDone(b) - lastDone(a));
  pmiPunkte(def).filter(x => x.merken).forEach(x => { const t = alle.map(e => e.pmi.a?.[x.id]?.t).find(Boolean); if (t) p.a[x.id] = { t, vor: 1 }; });
}
// Vorschlag aus dem Sollbereich: alle Werte drin = OK, einer draußen = NOK, sonst keiner
function pmiVorschlag(p, a) {
  if (p.min == null && p.max == null) return ''; const z = pmiWerte(p, a).filter(x => x.trim()).map(pmiZahl); if (!z.length || z.includes(null)) return '';
  return z.every(x => (p.min == null || x >= p.min) && (p.max == null || x <= p.max)) ? 'ok' : 'nok';
}
const pmiAuto = (c, d, k) => ({ kunde: c.kunde, ort: [addrLines(c).join(', '), c.land, d.linie].filter(Boolean).join(' · '), kontakt: KONTAKTE.map(([k]) => c[k]?.name).filter(Boolean).join(', '), datum: fmtD(startOf(c) || Date.now()), typ: d.typ, sn: d.sn, ich: settings.name, case: d.child || c.parent })[k] || '';
const pmiText = (c, d, p) => { const a = d.pmi?.a?.[p.id]; return (a?.t ?? (p.auto ? pmiAuto(c, d, p.auto) : '')) || ''; };
// Was fehlt an einem Punkt? Werte bei OK/NOK, Begründung bei NOK und „n. tested“
function pmiPunktFehlt(c, d, p) {
  const a = d.pmi?.a?.[p.id];
  if (!istRate(p)) return p.pflicht && !pmiText(c, d, p).trim() ? 'fehlt' : '';
  if (!a?.st) return 'offen'; if (a.st === 'nok' || a.st === 'nt') if (!(a.n || '').trim()) return 'Befund oder Begründung fehlt';
  return p.k === 'wert' && ['ok', 'nok'].includes(a.st) && !pmiWerte(p, a).some(x => x.trim()) ? 'Wert fehlt' : '';
}
const pmiOffen = (c, d, s) => (s.punkte || []).filter(p => pmiPunktFehlt(c, d, p)).length;
const pmiNok = (c, d) => pmiPunkte(pmiDef(c, d)).filter(p => d.pmi?.a?.[p.id]?.st === 'nok');
const pmiFreigabe = (c, d) => { const p = pmiPunkte(pmiDef(c, d)).find(p => p.freigabe); return p ? d.pmi?.a?.[p.id]?.t : ''; };
const PMI = {
  missing: (c, d) => { const def = pmiDef(c, d); if (!def) return ['Keine PMI für diesen Gerätetyp']; return def.abschnitte.map(s => [s, pmiOffen(c, d, s)]).filter(([, n]) => n).map(([s, n]) => `${s.nr} ${s.name}: ${nOf(n, 'Punkt', 'Punkte')}`); },
  started: d => Object.values(d.pmi?.a || {}).some(a => a.st || a.n || a.photos?.length || (a.t && !a.vor)) || Object.values(d.pmi?.tab || {}).some(l => l.length),
  st: (c, d) => { const f = pmiPunkte(pmiDef(c, d)).find(p => p.freigabe); return f && pmiFreigabe(c, d) === f.opts?.[1] ? 'fail' : pmiNok(c, d).length ? 'note' : 'ok'; },
  teile: () => [],
  finding: (c, d) => pmiNok(c, d).map(p => `${p.q}: ${ohnePunkt(d.pmi.a[p.id].n || 'Not OK')}`).join('. '),
  body(c, d, locked) {
    const def = pmiDef(c, d);
    if (!def) return L`<div class="card stack"><h2>Für ${esc(d.typ || 'diesen Typ')} gibt es noch keine PMI</h2>${locked ? '' : L`<div class="chips">${pmiDefs(c).map(p => L`<button class="chip" data-act="pmiDef" data-v="${esc(p.id)}">Wie ${esc(p.name)}</button>`).join('')}</div>`}</div>`;
    pmiStart(c, d);
    const S = def.abschnitte; if (ui.pmiDev !== d.id || !S.some(s => s.id === ui.ps)) { ui.pmiDev = d.id; ui.ps = (S.find(s => pmiOffen(c, d, s)) || S[0]).id; }
    const s = S.find(x => x.id === ui.ps), alt = pmiVorher(c, d), zu = s => !pmiOffen(c, d, s) && (s.punkte?.some(p => istRate(p) || p.pflicht) || (s.k === 'tab' && d.pmi?.tab?.[s.id]?.length));
    const nok = x => (x.punkte || []).some(p => d.pmi.a[p.id]?.st === 'nok');
    const liste = S.map(x => L`<button class="st ${x === s ? 'now' : ''}" data-act="pmiGo" data-k="${x.id}"><span class="dot ${x === s ? 'now' : nok(x) ? 'bad' : zu(x) ? 'ok' : 'leer_'}">${x !== s && nok(x) ? '!' : x !== s && zu(x) ? ICON.check : esc(x.nr)}</span><div class="main"><div>${esc(x.name)}</div></div>${pmiOffen(c, d, x) ? L`<span class="small muted">${pmiOffen(c, d, x)}</span>` : ''}</button>`).join('');
    const rest = !locked && (s.punkte || []).filter(p => (!p.k || p.k === 'rate') && !d.pmi.a[p.id]?.st).length;
    const kopf = L`<div class="row wrap-r"><h2 class="grow">${esc(s.nr)} ${esc(s.name)}</h2>${s.steht ? L`<span class="badge b-rep">Nur bei Stillstand</span>` : ''}${rest > 1 ? L`<button class="btn sec kl" data-act="pmiRest">${ICON.check} Rest OK</button>` : ''}</div>${s.hinweis ? L`<div class="small muted">${esc(s.hinweis)}</div>` : ''}`;
    return L`<div class="row wrap-r card pmi-k"><b>${esc(d.typ)}</b><span class="muted grow">${esc(snTxt(d))}</span>${locked ? '' : L`<button class="trash" data-act="delDev" data-id="${d.id}" aria-label="Gerät löschen">${ICON.trash}</button>`}</div><div class="pmi"><label class="pmi-w"><select class="inp" data-wahl="ps" aria-label="Abschnitt">${S.map(x => opt(x.id, `${x.nr} ${x.name}${pmiOffen(c, d, x) ? L` (${pmiOffen(c, d, x)} offen)` : ''}`, s.id)).join('')}</select></label>
      <div class="card gl pmi-l">${pg('pmi-l-' + d.id, liste, 'sts')}</div>
      <div class="card stack fill">${kopf}${pg('pmi-' + d.id + s.id, s.k === 'fazit' ? pmiFazit(c, d, s, locked) : (s.punkte || []).map((p, i, l) => pmiZeile(c, d, p, alt, locked, pmiAllein(l, i))).join('') + (s.k === 'tab' ? pmiTab(d, s, alt, locked) : ''), 'pp-l')}</div></div>`;
  },
  foot(c, d) {
    const def = pmiDef(c, d); if (!def) return L`<span class="grow"></span><button class="btn sec" data-act="go" data-view="case">Zur Geräteliste</button>`;
    const S = def.abschnitte, i = S.findIndex(s => s.id === ui.ps), s = S[i], n = s ? pmiOffen(c, d, s) : 0, alle = S.reduce((x, s) => x + pmiOffen(c, d, s), 0);
    const t = n ? L`<span class="hint bad">${ICON.warn} Noch ${nOf(n, 'Punkt', 'Punkte')} hier</span>` : alle ? L`<span class="hint ok">${ICON.check} Abschnitt fertig</span>` : L`<span class="hint ok">${ICON.check} Vollständig</span>`;
    const weiter = S[i + 1] || (alle && S.find(s => pmiOffen(c, d, s)));
    return `${t}${!alle ? L`<button class="btn ${S[i + 1] ? 'sec' : 'pri'}" data-act="go" data-view="case">Zur Geräteliste</button>` : ''}${weiter && weiter !== s ? L`<button class="btn ${n ? 'sec' : 'pri'}" data-act="pmiGo" data-k="${weiter.id}">${S[i + 1] ? 'Weiter' : 'Zum offenen Punkt'}</button>` : ''}`;
  }
};
// Felder stehen zu zweit nebeneinander; bleibt links eins allein, bekommt es die ganze Breite
const pmiHalb = p => !!p && !istRate(p) && !['lang', 'wahl'].includes(p.k) && p.auto !== 'ort';
const pmiAllein = (l, i) => { let n = 0; while (pmiHalb(l[i - n - 1])) n++; return pmiHalb(l[i]) && n % 2 === 0 && !pmiHalb(l[i + 1]); };
function pmiZeile(c, d, p, alt, locked, ganz) {
  const a = d.pmi.a[p.id] || {}, va = alt?.p.a?.[p.id], dis = locked ? 'disabled' : '', b = `pmi.a.${p.id}.`;
  const vor = va && (p.k === 'wert' ? pmiWerte(p, va).some(Boolean) && pmiWerte(p, va).join(' / ') : !istRate(p) && !p.auto && !p.merken && va.t), vorTxt = vor ? L`<div class="small muted">Letztes Mal (${fmtD(alt.at)}): ${esc(vor)}</div>` : '';
  if (!istRate(p)) {
    const t = pmiText(c, d, p);
    if (p.k === 'wahl') return L`<div class="field pp breit"><span>${esc(p.q)}</span><div class="chips">${(p.opts || []).map(o => L`<button class="chip ${t === o ? 'on' : ''}" ${dis} data-act="pmiWahl" data-k="${p.id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`;
    return L`<label class="field pp ${pmiHalb(p) && !ganz ? '' : 'breit'}"><span>${esc(p.q)}</span><div class="pp-f">${p.k === 'lang' ? L`<textarea class="inp" data-bind="${b}t" ${dis}>${esc(t)}</textarea>` : L`<input class="inp" ${p.k === 'datum' ? 'type="date"' : ''} data-bind="${b}t" value="${esc(t)}" ${dis}>`}${vorTxt}</div></label>`;
  }
  const ziel = [p.soll, p.einheit].filter(Boolean).join(' ');
  return L`<div class="pp breit" data-pp="${p.id}"><div class="pp-k"><div class="grow"><div>${esc(p.q)}</div>${ziel ? L`<div class="small muted">Target: ${esc(ziel)}</div>` : ''}${vorTxt}</div>
      ${p.k === 'wert' ? L`<div class="pp-v">${(p.cols || ['']).map((n, i) => L`<label class="field">${esc(n)}<input class="inp" inputmode="decimal" data-bind="${b}v.${i}" value="${esc(a.v?.[i])}" ${dis} aria-label="${esc(p.q + ' ' + n)}"></label>`).join('')}</div>` : ''}</div>
    <div class="pp-r"><div class="pmi-r">${Object.entries(PMI_R).map(([k, [n, cls]]) => L`<button class="gr ${a.st === k ? cls : ''}" ${dis} data-act="pmiRate" data-k="${p.id}" data-v="${k}">${n}</button>`).join('')}</div>${locked ? '' : L`<label class="btn sec eck" aria-label="Foto zu ${esc(p.q)}">${ICON.cam}<input type="file" accept="image/*" capture="environment" data-photo="pmi:${p.id}" hidden></label>${a.st === 'nok' || a.st === 'nt' || a.n ? '' : L`<button class="btn sec eck" data-act="pmiNotiz" data-k="${p.id}" aria-label="Notiz zu ${esc(p.q)}">${ICON.stift}</button>`}`}</div>
    ${a.st === 'nok' || a.st === 'nt' || a.n ? L`<input class="inp" data-bind="${b}n" value="${esc(a.n)}" ${dis} placeholder="${a.st === 'nok' ? 'Finding / Measure (Pflicht)' : a.st === 'nt' ? 'Justification (Pflicht)' : 'Remark'}" aria-label="Befund zu ${esc(p.q)}">` : ''}
    ${(a.photos || []).length ? L`<div class="photos klein_">${a.photos.map(id => L`<div class="ph"><img src="${photoURL.get(id) || ''}" alt="Foto">${locked ? '' : L`<button class="x" data-act="delPhoto" data-ctx="pmi:${p.id}" data-id="${id}" aria-label="Foto löschen">×</button>`}</div>`).join('')}</div>` : ''}</div>`;
}
const pmiReihe = (cols, r) => L`<div class="main">${cols.map((x, i) => r[x.id] ? i ? L`<div class="small muted">${esc(x.q)}: ${esc(r[x.id])}</div>` : L`<b>${esc(r[x.id])}</b>` : '').join('')}</div>`;
function pmiTab(d, s, alt, locked) {
  const l = d.pmi.tab[s.id] || [], v = alt?.p.tab?.[s.id] || [];
  return L`<div class="breit stack eng">${l.map(r => L`<div class="row part">${pmiReihe(s.cols, r)}${locked ? '' : L`<button class="btn sec kl" data-act="pmiReihe" data-s="${s.id}" data-id="${r.id}">Bearbeiten</button>`}</div>`).join('')}
    ${locked ? l.length ? '' : L`<div class="small muted">Leer</div>` : L`<div class="row wrap-r"><button class="btn sec" data-act="pmiReihe" data-s="${s.id}">+ Zeile</button>${!l.length && v.length ? L`<button class="btn sec" data-act="pmiAlt" data-s="${s.id}">${nOf(v.length, 'Zeile', 'Zeilen')} vom letzten Mal übernehmen</button>` : ''}</div>`}</div>`;
}
// Zusammenfassung: jedes NOK steht schon drin, dazu eigene Punkte; danach die Gesamtbewertung
const pmiFazitL = (c, d, s) => [...pmiNok(c, d).map(p => ({ nok: p.id, [s.cols[0].id]: `${p.s.nr} ${p.q}`, [s.cols[1].id]: d.pmi.a[p.id].n || '', ...(d.pmi.a[p.id].f || {}) })), ...(d.pmi.tab[s.id] || [])];
function pmiFazit(c, d, s, locked) {
  const l = pmiFazitL(c, d, s);
  return L`<div class="breit stack eng">${l.map(r => L`<div class="row part">${pmiReihe(s.cols, r)}${locked ? '' : L`<button class="btn sec kl" data-act="pmiReihe" data-s="${s.id}" data-id="${r.id || ''}" data-nok="${r.nok || ''}">Bearbeiten</button>`}</div>`).join('') || L`<div class="small muted">Nichts „Not OK“</div>`}${locked ? '' : L`<div class="row"><button class="btn sec" data-act="pmiReihe" data-s="${s.id}">+ Punkt</button></div>`}</div>${(s.punkte || []).map(p => pmiZeile(c, d, p, null, locked)).join('')}`;
}
// Nach dem Tippen: Bewertung aus dem Sollbereich setzen, solange nicht von Hand gewählt. Knöpfe ohne Neuzeichnen umschalten
function pmiGetippt(rest) {
  const c = cur(), d = curDev(), id = rest[1], a = d?.pmi?.a?.[id]; if (!a) return; if (rest[2] === 't') { delete a.vor; stempeln(c, d); return; }
  const p = pmiPunkte(pmiDef(c, d)).find(x => x.id === id);
  if (p && rest[2] === 'v' && !a.hand) { const st = pmiVorschlag(p, a); if (st) a.st = st; else delete a.st; document.querySelectorAll(`[data-pp="${id}"] .pmi-r .gr`).forEach(b => { b.className = 'gr ' + (b.dataset.v === a.st ? PMI_R[a.st][1] : ''); }); }
  stempeln(c, d);
}
const pmiSave = () => { stempeln(cur(), curDev()); save(); render(); };
Object.assign(ACT, {
  pmiDef(ds) { pmiOf(curDev()).def = ds.v; pmiSave(); },
  pmiGo(ds) { ui.ps = ds.k; render(); },
  pmiRate(ds) { const a = pmiOf(curDev()).a[ds.k] ||= {}; if (a.st === ds.v) { delete a.st; delete a.hand; } else { a.st = ds.v; a.hand = 1; } pmiSave(); if (['nok', 'nt'].includes(a.st) && !a.n) document.querySelector(`[data-bind="pmi.a.${ds.k}.n"]`)?.focus(); },
  pmiNotiz(ds) { const b = document.querySelector(`[data-pp="${ds.k}"] [data-act=pmiNotiz]`); b.closest('.pp-r').insertAdjacentHTML('afterend', L`<input class="inp" data-bind="pmi.a.${ds.k}.n" placeholder="Remark" aria-label="Notiz">`); b.remove(); document.querySelector(`[data-bind="pmi.a.${ds.k}.n"]`)?.focus(); },
  pmiWahl(ds) { const a = pmiOf(curDev()).a[ds.k] ||= {}; a.t = a.t === ds.v ? '' : ds.v; pmiSave(); },
  pmiRest() { const c = cur(), d = curDev(), s = pmiDef(c, d).abschnitte.find(s => s.id === ui.ps); let n = 0; s.punkte.forEach(p => { const a = pmiOf(d).a[p.id] ||= {}; if ((!p.k || p.k === 'rate') && !a.st) { a.st = 'ok'; a.hand = 1; n++; } }); pmiSave(); toast(L`${nOf(n, 'Punkt', 'Punkte')} OK`); },
  pmiAlt(ds) { const c = cur(), d = curDev(), s = pmiDef(c, d).abschnitte.find(s => s.id === ds.s); pmiOf(d).tab[ds.s] = (pmiVorher(c, d)?.p.tab?.[ds.s] || []).map(r => { const x = { ...r, id: uid() }; s.cols.filter(k => k.neu).forEach(k => delete x[k.id]); return x; }); pmiSave(); },
  async pmiReihe(ds) {
    const c = cur(), d = curDev(), s = pmiDef(c, d).abschnitte.find(s => s.id === ds.s), l = pmiOf(d).tab[ds.s] ||= [], alt = ds.nok ? pmiFazitL(c, d, s).find(r => r.nok === ds.nok) : l.find(r => r.id === ds.id);
    const r = await modal(L`<h2>${alt ? 'Bearbeiten' : 'Neu'}</h2>${s.cols.map((x, i) => L`<label class="field">${esc(x.q)}${x.opts ? L`<select class="inp" name="${x.id}">${['', ...x.opts].map(o => opt(o, o || '–', alt?.[x.id] || '')).join('')}</select>` : L`<input class="inp" name="${x.id}" value="${esc(alt?.[x.id])}" ${ds.nok && i < 2 ? 'readonly' : ''}>`}</label>`).join('')}
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="${s.cols[0].id}">Übernehmen</button></div>${alt && !ds.nok ? L`<button class="btn sec bad-l" data-m="del">Löschen</button>` : ''}`);
    if (!r) return; const w = Object.fromEntries(s.cols.map(x => [x.id, (r[x.id] || '').trim()]));
    if (r.action === 'del') l.splice(l.indexOf(alt), 1);
    else if (ds.nok) pmiOf(d).a[ds.nok].f = Object.fromEntries(s.cols.slice(2).map(x => [x.id, w[x.id]]));
    else if (alt) Object.assign(alt, w); else l.push({ id: uid(), ...w });
    pmiSave();
  }
});

/* ------------------------------------------------------------ Bericht: Englisch, Reihenfolge wie im Formular, Aussehen wie der Kundenbericht */
async function buildPmiPdf(c) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib, doc = await PDFDocument.create();
  doc.setTitle(L`PMI ${c.kunde || ''} ${c.parent || ''}`); doc.setCreator(tr('ServiceNotes ') + APP_VERSION); doc.setProducer('ServiceNotes');
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold), W = 595.28, H = 841.89, M = 40, CW = W - 80, BOT = 46, SUB = ARTEN.pmi.bericht;
  const hex = h => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), C = { k: hex('#111111'), y: hex('#FAB600'), g: hex('#565656'), l: hex('#E2E2E2'), s: hex('#F4F4F4'), red: hex('#C8102E'), w: hex('#FFFFFF'), mid: hex('#CFCFCF') };
  const brand = (settings.firma || 'SIKORA').toUpperCase().replace(/\s+(GMBH|AG|KG)\b.*$/, ''), dat = [...new Set([startOf(c) || c.createdAt, c.closed?.tag || c.closed?.at].filter(Boolean).map(fmtD))].join(' – ');
  let page, y;
  const T = (s, x, yy, o = {}) => { const f = o.b ? FB : F, size = o.s || 8.5; let t = pdfTxt(s); if (o.max) while (t.length > 1 && f.widthOfTextAtSize(t, size) > o.max) t = t.slice(0, -2) + '…'; const w = f.widthOfTextAtSize(t, size); page.drawText(t, { x: o.right ? x - w : x, y: yy, size, font: f, color: o.c || C.k }); return w; };
  const R = (x, yy, w, h, color) => page.drawRectangle({ x, y: yy, width: w, height: h, color });
  // Umbruch; überlange Wörter (z. B. Dateinamen) werden geteilt, damit nichts in die Nachbarspalte läuft
  const wrap = (s, w, f = F, z = 8.5) => { const out = []; pdfTxt(s).split('\n').forEach(a => { let l = ''; a.split(' ').forEach(x => { while (f.widthOfTextAtSize(x, z) > w) { let n = x.length; while (n > 1 && f.widthOfTextAtSize(x.slice(0, n), z) > w) n--; if (l) { out.push(l); l = ''; } out.push(x.slice(0, n)); x = x.slice(n); } const t = l ? l + ' ' + x : x; if (f.widthOfTextAtSize(t, z) <= w) l = t; else { out.push(l); l = x; } }); out.push(l); }); return out; };
  const neu = () => { page = doc.addPage([W, H]); y = H - 30; T(brand, M, y - 14, { b: true, s: 15 }); T(SUB, M + FB.widthOfTextAtSize(pdfTxt(brand), 15) + 14, y - 13, { s: 9.5, c: C.g }); T(L`Order ${c.parent || '–'}`, W - M, y - 6, { right: true, s: 8.5, b: true }); T(dat, W - M, y - 17, { right: true, c: C.g }); y -= 28; R(0, y - 3, W, 3, C.y); y -= 22; };
  const platz = h => { if (y - h < BOT) { neu(); return true; } return false; };
  const titel = t => { platz(100); y -= 6; T(t, M, y - 13, { b: true, s: 12.5, max: CW }); y -= 24; };
  // Tabelle: cols = [[Titel, Breite]], Zellen Text oder { st }. Kopf wiederholt sich auf jeder Seite
  const tabelle = (cols, rows) => {
    const sum = cols.reduce((n, x) => n + x[1], 0), X = []; let x0 = M; cols.forEach(x => { x[2] = x[1] / sum * CW; X.push(x0); x0 += x[2]; });
    const K = cols.map(([t, , w]) => wrap(t, w - 8, FB, 7.5)), kh = 7 + 9 * Math.max(...K.map(l => l.length));
    const kopf = () => { if (!cols.some(c => c[0])) { R(M, y - 1, CW, 1, C.k); y -= 1; return; } R(M, y - kh, CW, kh, C.k); K.forEach((l, i) => l.forEach((t, j) => T(t, X[i] + 5, y - 11 - j * 9, { b: true, s: 7.5, c: C.y }))); y -= kh; };
    platz(kh + 41); kopf();
    rows.forEach((r, n) => {
      const z = r.map((v, i) => v?.st ? [''] : wrap(v || '', cols[i][2] - 10)), alle = Math.max(1, ...z.map(l => l.length)); let von = 0;
      while (von < alle) { if (y - Math.min(alle - von, 3) * 11 - 8 < BOT) { neu(); kopf(); } const k = Math.max(1, Math.min(alle - von, Math.floor((y - BOT - 8) / 11))), h = k * 11 + 8; if (n % 2) R(M, y - h, CW, h, C.s);
        r.forEach((v, i) => { if (v?.st) { if (von) return; const [t] = PMI_R[v.st], w = FB.widthOfTextAtSize(t, 7.5) + 10; R(X[i] + 4, y - 16, w, 13, v.st === 'nok' ? C.red : v.st === 'ok' ? C.k : C.l); T(t, X[i] + 9, y - 12.3, { b: true, s: 7.5, c: ['na', 'nt'].includes(v.st) ? C.k : C.w }); } else z[i].slice(von, von + k).forEach((l, j) => T(l, X[i] + 5, y - 12 - j * 11, {})); });
        y -= h; von += k; }
      R(M, y, CW, .5, C.l);
    }); y -= 12;
  };
  const alle = await DB.all('photos'), bild = async (id, x, yy, w, h) => { R(x, yy, w, h, C.l); const p = alle.find(p => p.id === id); if (!p) return; const im = await doc.embedJpg(new Uint8Array(await p.blob.arrayBuffer())), k = Math.min(w / im.width, h / im.height); page.drawImage(im, { x: x + (w - im.width * k) / 2, y: yy + (h - im.height * k) / 2, width: im.width * k, height: im.height * k }); };
  for (const d of c.devices) {
    const def = pmiDef(c, d), p = pmiOf(d); if (!def) continue; neu();
    T(SUB, M, y - 20, { b: true, s: 20 }); y -= 34; T(`${d.typ} · ${snTxt(d)}`, M, y - 4, { s: 10.5, c: C.g }); y -= 18;
    const pk = pmiPunkte(def).filter(istRate), kw = (CW - 48) / 4; [['Checkpoints', pk.length, C.k], ['OK', pk.filter(x => p.a[x.id]?.st === 'ok').length, C.k], ['Not OK', pk.filter(x => p.a[x.id]?.st === 'nok').length, C.red], ['N.A. / Not tested', pk.filter(x => ['na', 'nt'].includes(p.a[x.id]?.st)).length, C.mid]].forEach(([t, n, col], i) => { const x = M + i * (kw + 16); R(x, y - 3, kw, 3, col); T(String(n), x, y - 26, { b: true, s: 20 }); T(t, x, y - 38, { c: C.g }); }); y -= 54;
    if (def.hinweis) { wrap(def.hinweis.replace('n. tested', 'Not tested'), CW, F, 7.5).forEach(l => { T(l, M, y - 8, { s: 7.5, c: C.g }); y -= 10; }); y -= 4; }
    const nr = []; let n = 0;
    for (const s of def.abschnitte) {
      const P = s.punkte || [], rate = P.filter(istRate), text = P.filter(x => !istRate(x)); titel(`${s.nr} ${s.name}`);
      if (s.hinweis) { wrap(s.hinweis, CW, F, 7.5).forEach(l => { platz(12); T(l, M, y - 8, { s: 7.5, c: C.g }); y -= 10; }); y -= 4; }
      const fot = x => (p.a[x.id]?.photos || []).map(id => { nr.push([id, `${s.nr} ${x.q}`]); return ++n; }), bem = x => { const f = fot(x); return [p.a[x.id]?.n, f.length && L`Photo ${f.join(', ')}`].filter(Boolean).join(' · '); };
      if (rate.length) {
        const wert = rate.some(x => x.k === 'wert'), soll = rate.some(x => x.soll || x.einheit), sp = rate.find(x => x.cols)?.cols || (wert ? ['Actual value'] : []);
        // Summe immer 100, vor „Rating“ immer 62: so steht die Bewertung in allen Tabellen genau untereinander
        const bs = soll ? (sp.length > 1 ? 19 : 22) : 0, bw = sp.length > 1 ? 9 : 12;
        tabelle([['Checkpoint', 62 - bs - bw * sp.length], ...(soll ? [['Target value', bs]] : []), ...sp.map(x => [x, bw]), ['Rating', 12], ['Finding / Measure', 26]], rate.map(x => [x.q, ...(soll ? [[x.soll, x.einheit].filter(Boolean).join(' ')] : []), ...sp.map((_, i) => p.a[x.id]?.v?.[i] || (x.k === 'wert' ? '–' : '')), p.a[x.id]?.st ? { st: p.a[x.id].st } : '–', bem(x)]));
      }
      if (s.k === 'fazit' || s.k === 'tab') { const l = s.k === 'fazit' ? pmiFazitL(c, d, s) : p.tab[s.id] || []; tabelle(s.cols.map(x => [x.q, x.b || 10]), l.length ? l.map(r => s.cols.map(x => r[x.id] || '')) : [s.cols.map((_, i) => i ? '' : s.k === 'fazit' ? 'No findings' : '–')]); }
      if (text.length) tabelle(s.kopf ? s.kopf.map((x, i) => [x, i ? 60 : 40]) : [['', 35], ['', 65]], text.map(x => [x.q, (x.k === 'datum' && /^\d{4}-/.test(pmiText(c, d, x)) ? fmtD(dayOf(pmiText(c, d, x))) : pmiText(c, d, x)) || '–']));
    }
    // Bestätigung wie im Formular: leere Linien zum Unterschreiben auf Papier, in der App wird nicht unterschrieben
    platz(110); titel('Confirmation'); [['Inspector', settings.name || ''], ['Approver', pmiText(c, d, pmiPunkte(def).find(x => x.genehmigt) || { id: '' })]].forEach(([t, name]) => { T(t, M, y - 24, { c: C.g }); [['Name', 70, 150], ['Signature', 235, 170], ['Date', 420, CW - 420]].forEach(([l, x, w], i) => { if (!i) T(name, M + x, y - 24, { max: w }); R(M + x, y - 28, w, .6, C.k); T(l, M + x, y - 37, { s: 6.5, c: C.g }); }); y -= 44; });
    (d.photos || []).forEach(id => nr.push([id, 'Device']));
    if (nr.length) { const w = (CW - 12) / 2, h = w * .75, reihe = h + 24; if (y - 30 - reihe < BOT) neu(); titel('Photos'); for (let i = 0; i < nr.length; i += 2) { platz(reihe); for (let j = 0; j < 2 && nr[i + j]; j++) { const x = M + j * (w + 12); await bild(nr[i + j][0], x, y - h, w, h); T(`${i + j + 1} · ${nr[i + j][1]}`, x, y - h - 11, { s: 7.5, c: C.g, max: w }); } y -= reihe; } }
  }
  if (!doc.getPageCount()) neu();
  const id = await docId(c), S = doc.getPages();
  S.forEach((p, i) => { page = p; R(M, 30, CW, .5, C.l); T(L`PMI · ${c.kunde || ''} · ${c.parent || '–'}`, M, 19, { s: 7, c: C.g, max: CW - 120 }); T(L`Page ${i + 1} of ${S.length}`, W - M, 19, { right: true, s: 7, c: C.g }); T(L`Created with ServiceNotes ${APP_VERSION}${c.closed?.at ? tr(' · completed ') + fmtDT(c.closed.at) + (c.wieder ? tr(' (replaces ') + fmtDT(c.wieder.at) + ')' : '') : ' · DRAFT'} · Document ID ${id}`, M, 10, { s: 6, c: C.mid }); });
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
