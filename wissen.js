/* ServiceNotes – Reparatur mit lernenden Knöpfen, Nachschlagewerk, Tipps, Werkzeug und Packliste.
   Alles entsteht aus den eigenen Einträgen: gezählt und gesucht wird nur auf dem Gerät, ohne KI und ohne Server.
   Tipps, Werkzeug und Nachschlagewerk sind intern und stehen nie im Bericht. */
'use strict';

/* ------------------------------------------------------------ Speicher: localStorage sn-wissen, Fotos in IndexedDB mit caseId 'wissen'
   tipps: { id, at, titel, text, fams, problem, photos }   werkzeug: { id, at, name, groesse, notiz, fams, arten, bis, photos }
   faelle (von Hand nachgetragen): { id, at, tag, typ, sn, problem, ursache, mass, teile, erg, photos }
   ersatz (eigene Ersatzteile zum Auswählen): { id, at, name, nr, notiz, fams, photos }
   alias: 'feld|text' → neuer Text (umbenannt/zusammengelegt) oder '' (als Knopf gelöscht). Einträge in Einsätzen ändern sich dadurch nie. */
const WIS_LISTEN = ['tipps', 'werkzeug', 'faelle', 'ersatz'];
const txt_ = v => typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
const liste_ = v => (Array.isArray(v) ? v : []).map(txt_).filter(Boolean);
// Im Wissen zählt nur die Produktreihe: alle CENTERWAVE sind ein Gerätetyp, auch wenn sie eigene Checklisten haben
const wisFam = id => /^centerwave/.test(id || '') ? 'centerwave' : id;
const fams_ = v => [...new Set(liste_(v).map(wisFam))];
const teile_ = v => (Array.isArray(v) ? v : []).filter(p => p && txt_(p.name)).map(p => ({ name: txt_(p.name), qty: Math.max(1, +p.qty || 1) }));
// Fremde oder kaputte Dateien: nur bekannte Felder in der richtigen Form übernehmen
const WIS_FORM = {
  tipps: x => ({ titel: txt_(x.titel), text: txt_(x.text), fams: fams_(x.fams), problem: txt_(x.problem) }),
  werkzeug: x => ({ name: txt_(x.name), groesse: txt_(x.groesse), notiz: txt_(x.notiz), fams: fams_(x.fams), arten: liste_(x.arten), bis: /^\d{4}-\d\d-\d\d$/.test(x.bis) ? x.bis : '' }),
  ersatz: x => ({ name: txt_(x.name), nr: txt_(x.nr), notiz: txt_(x.notiz), fams: fams_(x.fams) }),
  faelle: x => ({ tag: /^\d{4}-\d\d-\d\d$/.test(x.tag) ? x.tag : today(), typ: txt_(x.typ), sn: txt_(x.sn), problem: txt_(x.problem), ursache: txt_(x.ursache), mass: liste_(x.mass), teile: teile_(x.teile), erg: ['ok', 'note', 'fail'].includes(x.erg) ? x.erg : 'ok' })
};
const wisForm = (k, x) => ({ id: x.id, at: +x.at || 1, ...WIS_FORM[k](x), photos: liste_(x.photos) });
const aliasForm = a => Object.fromEntries(Object.entries(a && typeof a === 'object' ? a : {}).filter(([k, v]) => k.includes('|') && typeof v === 'string'));
let wissen = (() => { let j = {}; try { j = JSON.parse(localStorage.getItem('sn-wissen') || '{}') || {}; } catch { } return { ...Object.fromEntries(WIS_LISTEN.map(k => [k, (Array.isArray(j[k]) ? j[k] : []).filter(x => x?.id).map(x => wisForm(k, x))])), alias: aliasForm(j.alias) }; })();
const saveWissen = () => { localStorage.setItem('sn-wissen', JSON.stringify(wissen)); markDirty(); };
const wissenDa = () => WIS_LISTEN.some(k => wissen[k].length) || Object.keys(wissen.alias).length > 0;
// Einspielen: wie bei den Einsätzen gewinnt der neuere Stand, gelöscht wird nie etwas
function wissenPlan(w) {
  const p = {}; WIS_LISTEN.forEach(k => { p[k] = (Array.isArray(w?.[k]) ? w[k] : []).map(x => wisForm(k, x)).filter(x => !((wissen[k].find(y => y.id === x.id)?.at || 0) >= x.at)); });
  p.n = WIS_LISTEN.reduce((n, k) => n + p[k].length, 0); return p;
}
function wissenEinspielen(p, w) {
  const alias = { ...aliasForm(w?.alias), ...wissen.alias }; if (!p.n && Object.keys(alias).length === Object.keys(wissen.alias).length) return;
  WIS_LISTEN.forEach(k => { wissen[k] = [...wissen[k].filter(x => !p[k].some(y => y.id === x.id)), ...p[k]]; }); wissen.alias = alias;
  localStorage.setItem('sn-wissen', JSON.stringify(wissen));
}

/* ------------------------------------------------------------ Fälle zählen, Knöpfe ableiten */
// Gerätetypen ohne eigene Checkliste, nur für Wissen, Tipps und Werkzeug
const FAM_EXTRA = [{ id: 'purityscanner', name: 'PURITY SCANNER', match: 'PURITY' }, { id: 'glasscontrol', name: 'GLASS CONTROL', match: 'GLASS' }];
const famJetzt = typ => FAM_EXTRA.find(f => String(typ || '').toUpperCase().includes(f.match))?.id || wisFam(familyOf({ checklist: CHECKLIST }, typ));
function famListe() {
  const m = new Map();
  (CHECKLIST.families?.length ? CHECKLIST.families : [CHECKLIST.fallback]).filter(Boolean).forEach(f => {
    const id = wisFam(f.id), e = m.get(id);
    if (e) e.steps = [...e.steps, ...(f.steps || [])]; else m.set(id, { id, name: id === 'centerwave' ? 'CENTERWAVE' : f.name, steps: f.steps || [] });
  });
  return [...m.values(), ...FAM_EXTRA];
}
const famName = id => famListe().find(f => f.id === wisFam(id))?.name || (CHECKLIST.fallback?.id === id && CHECKLIST.fallback.name) || 'Andere Geräte';
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const kurz = s => String(s || '').trim().replace(/\s+/g, ' ');
function kanon(feld, t) { t = kurz(t); for (let i = 0; i < 5; i++) { const n = wissen.alias[feld + '|' + norm(t)]; if (!n || norm(n) === norm(t)) return n || t; t = n; } return t; }
const versteckt = (feld, t) => wissen.alias[feld + '|' + norm(t)] === '';
function alleFaelle() {
  return [...cases.filter(c => c.v === 2 && c.art === 'rep').flatMap(c => c.devices.filter(d => d.rep?.problem && istRep(c, d)).map(d => ({ ...d.rep, id: d.id, cid: c.id, typ: d.typ, sn: d.sn, kunde: c.kunde, at: lastDone(d) || startOf(c) || c.createdAt }))),
    ...wissen.faelle.map(f => ({ ...f, hand: true, at: dayOf(f.tag).getTime() }))].map(f => ({ ...f, fam: famJetzt(f.typ) })).sort((a, b) => b.at - a.at);
}
// Was steht in einem Fall unter diesem Feld? Immer als Liste
const feldWerte = (f, feld) => (feld === 'suche' ? (f.suche || []).map(x => x.t) : feld === 'teil' ? (f.teile || []).map(p => p.name) : feld === 'mass' ? f.mass || [] : [f[feld]]).filter(Boolean);
// Startwerte, solange noch nichts eingetragen ist: Gründe und Teile aus der Checklisten-Datei
function startWerte(feld, fam) {
  const st = famListe().find(f => f.id === fam)?.steps || [];
  return [...new Set(feld === 'problem' ? st.flatMap(s => s.reasons || []) : feld === 'teil' ? st.flatMap(s => s.presets || []) : [])].filter(x => x !== 'Sonstiges').map(tr);   // freie Texte: werden in der Sprache gespeichert, in der man sie antippt
}
// [{ t, n, w }]: gleicher Typ und gleiches Problem zuerst, dann gleicher Typ, dann die Startwerte
function lernen(feld, fam, problem, suche) {
  const m = new Map(), q = norm(suche).split(' ').filter(Boolean), pk = problem && norm(kanon('problem', problem));
  const dazu = (t, w, n) => { if (versteckt(feld, t)) return; const x = kanon(feld, t), k = norm(x), e = m.get(k) || { t: x, n: 0, w: 0 }; e.n += n; e.w += w; m.set(k, e); };
  alleFaelle().forEach(f => feldWerte(f, feld).forEach(t => { const gleich = f.fam === fam; if (!gleich && !q.length) return; dazu(t, !gleich ? .01 : feld !== 'problem' && pk && norm(kanon('problem', f.problem)) === pk ? 100 : 1, 1); }));
  startWerte(feld, fam).forEach((t, i) => dazu(t, .001 / (i + 1), 0));
  return [...m.values()].filter(e => q.every(x => norm(e.t).includes(x))).sort((a, b) => b.w - a.w || b.n - a.n);
}
const zaehlen = (faelle, feld) => { const m = new Map(); faelle.forEach(f => [...new Set(feldWerte(f, feld).map(t => kanon(feld, t)))].forEach(t => { const k = norm(t), e = m.get(k) || { t, n: 0 }; e.n++; m.set(k, e); })); return [...m.values()].sort((a, b) => b.n - a.n); };
const gleichesProblem = (fam, problem) => { const p = norm(kanon('problem', problem)); return p ? alleFaelle().filter(f => f.fam === fam && norm(kanon('problem', f.problem)) === p) : []; };
const mal = n => L`${n}-mal`;

/* ------------------------------------------------------------ Reparatur: Problem → Fehlersuche → Ursache → Maßnahme & Teile → Ergebnis */
// Reparaturen aus früheren Versionen haben Antworten auf Schritte und laufen weiter wie bisher
const istRep = (c, d) => c.art === 'rep' && !Object.values(d.ans || {}).some(a => a.st || a.doneAt);
const repOf = d => { const r = d.rep ||= {}; r.suche ||= []; r.mass ||= []; r.teile ||= []; return r; };
const NICHT_GEFUNDEN = 'Nicht gefunden';
const REP_SCHRITTE = [['problem', 'Problem'], ['suche', 'Fehlersuche'], ['ursache', 'Ursache'], ['mass', 'Maßnahme & Teile'], ['erg', 'Ergebnis']];
// Vollständig? Merkt sich den Tag, an dem das Gerät fertig war (bleibt beim Wiederöffnen stehen)
const stempeln = (c, d) => { const e = eigene_(c, d), o = c.art === 'pmi' ? d.pmi : d.rep; if (e && o && !o.at && !e.missing(c, d).length) o.at = Date.now(); };
function repFehlt(k, d) {
  const r = d.rep || {}, t = x => (x || '').trim();
  if (k === 'problem') return [!t(r.problem) && 'Problem eintragen', !(r.photos || []).length && !(r.noPhoto?.on && t(r.noPhoto.reason)) && (r.noPhoto?.on ? 'Grund angeben, warum kein Foto möglich ist' : 'Noch 1 Pflichtfoto')].filter(Boolean);
  if (k === 'ursache') return t(r.ursache) ? [] : ['Ursache eintragen'];
  if (k === 'mass') return (r.mass || []).length || r.erg === 'fail' ? [] : ['Maßnahme eintragen'];
  if (k === 'erg') return !r.erg ? ['Ergebnis wählen'] : [r.erg !== 'fail' && !t(r.test) && 'Eintragen, wie getestet wurde', r.erg !== 'ok' && !t(r.rest) && 'Eintragen, was noch zu tun ist'].filter(Boolean);
  return [];
}
const REP = {
  missing: (c, d) => REP_SCHRITTE.flatMap(([k]) => repFehlt(k, d)),
  started: d => { const r = d.rep; return !!r && !!(r.problem || r.ursache || r.erg || r.suche?.length || r.mass?.length || r.teile?.length || r.photos?.length); },
  st: (c, d) => d.rep?.erg || 'ok',
  teile: d => d.rep?.teile || [],
  // Für den Bericht: das feste Gerüst, Fehlersuche nur auf Wunsch
  zeilen(d) {
    const r = repOf(d);
    return [['Problem', r.problem], ['Fehlersuche', r.imBericht && r.suche.map(x => `${tr(x.t)} (${tr(x.ok ? 'in Ordnung' : 'nicht in Ordnung')})`).join(', ')], ['Ursache', r.ursache], ['Maßnahme', r.mass.map(tr).join(', ')], ['Ersatzteile', r.teile.length ? partsTxt(r.teile) : 'keine'],
      ['Ergebnis', [tr(REP_STATUS[r.erg]), r.erg !== 'fail' && r.test && L`getestet: ${r.test}`].filter(Boolean).join(', ')], [r.erg === 'fail' ? 'Handlungsbedarf' : 'Hinweis', r.erg !== 'ok' && r.rest], ['Kein Foto', !(r.photos || []).length && r.noPhoto?.on && r.noPhoto.reason]].filter(([, v]) => v).map(([l, v]) => `${tr(l)}: ${tr(v)}`);
  },
  finding: (c, d) => { const r = repOf(d); return [tr(r.problem), r.ursache && tr('Ursache: ') + tr(r.ursache), r.erg !== 'ok' && tr(r.rest)].filter(Boolean).map(ohnePunkt).join('. '); },
  body(c, d, locked) {
    const r = repOf(d), fam = famJetzt(d.typ), k = REP_SCHRITTE.some(([x]) => x === ui.rs) && ui.rsDev === d.id ? ui.rs : (ui.rsDev = d.id, ui.rs = (REP_SCHRITTE.find(([x]) => x !== 'suche' && repFehlt(x, d).length) || ['erg'])[0]), i = REP_SCHRITTE.findIndex(([x]) => x === k);
    const kurzTxt = { problem: r.problem, suche: r.suche.length ? nOf(r.suche.length, 'Punkt', 'Punkte') : 'Freiwillig', ursache: r.ursache, mass: [...r.mass, ...(r.teile.length ? [partsTxt(r.teile)] : [])].join(' · '), erg: REP_STATUS[r.erg] };
    const liste = REP_SCHRITTE.map(([x, n], j) => { const fertig = x === 'suche' ? r.suche.length : !repFehlt(x, d).length;
      return L`<button class="st ${x === k ? 'now' : ''}" data-act="repGo" data-k="${x}"><span class="dot ${x === k ? 'now' : fertig ? 'ok' : 'leer_'}">${x === k || !fertig ? j + 1 : ICON.check}</span><div class="main"><div>${n}</div>${kurzTxt[x] ? L`<div class="small muted">${esc(kurzTxt[x])}</div>` : ''}</div></button>`; }).join('');
    const TEILE_R = { problem: () => { const g = gleichesProblem(fam, r.problem).filter(f => f.id !== d.id), urs = zaehlen(g, 'ursache')[0];
        return '<div class="rp"><div class="stack">' + lernFeld('problem', 'Was ist das Problem?', r.problem, d, locked)
          + (g.length ? L`<div class="row hinweisbox"><div class="grow"><b>Schon ${mal(g.length)} gehabt</b>${urs ? L`<div class="small">Meistens: ${esc(urs.t)}</div>` : ''}</div><button class="btn sec kl" data-act="problemAuf" data-fam="${fam}" data-p="${esc(kanon('problem', r.problem))}">Ansehen</button></div>` : '')
          + L`</div><div class="stack"><div class="field">Foto vom Ist-Zustand (Pflicht)${r.noPhoto?.on && !(r.photos || []).length ? '' : photoGrid(r.photos, r.noPhoto?.on ? 0 : 1, 'rep', locked)}</div>${!locked && !(r.photos || []).length ? noPhotoBox(r.noPhoto, 'rep') : ''}</div></div>`; },
      suche: () => `${locked ? '' : L`<div class="small muted">Nur, was dich weitergebracht hat.</div>`}${r.suche.length ? L`<div class="stack eng">${r.suche.map((x, n) => L`<div class="row part"><b class="grow">${esc(x.t)}</b><button class="gr ${x.ok ? 'ok' : 'nok'}" ${locked ? 'disabled' : ''} data-act="sucheUm" data-i="${n}">${x.ok ? ICON.check + tr('In Ordnung') : ICON.x + tr('Nicht i. O.')}</button>${locked ? '' : L`<button class="btn sec eck" data-act="repWeg" data-f="suche" data-i="${n}" aria-label="Entfernen">✕</button>`}</div>`).join('')}</div>` : ''}
        ${lernListe('suche', 'Was hast du geprüft?', d, locked)}${r.suche.length ? L`<div class="row"><b class="grow">Fehlersuche im Bericht</b><button class="sw ${r.imBericht ? 'on' : ''}" ${locked ? 'disabled' : ''} data-act="sucheBericht" role="switch" aria-checked="${!!r.imBericht}" aria-label="Fehlersuche im Bericht"></button></div>` : ''}`,
      ursache: () => lernFeld('ursache', 'Was war die Ursache?', r.ursache, d, locked, [tr(NICHT_GEFUNDEN)]),
      mass: () => L`${r.mass.length ? L`<div class="stack eng">${r.mass.map((x, n) => L`<div class="row part"><b class="grow">${esc(x)}</b>${locked ? '' : L`<button class="btn sec eck" data-act="repWeg" data-f="mass" data-i="${n}" aria-label="Entfernen">✕</button>`}</div>`).join('')}</div>` : ''}${lernListe('mass', 'Was hast du gemacht?', d, locked)}
        <h2>Ersatzteile</h2>${r.teile.length ? L`<div class="stack eng">${r.teile.map((p, n) => L`<div class="row part">${teilName(p)}${locked ? L`<b>${p.qty}</b>` : L`<button class="btn sec eck" data-act="repQty" data-i="${n}" data-d="-1" aria-label="Weniger">−</button><b class="anz">${p.qty}</b><button class="btn sec eck" data-act="repQty" data-i="${n}" data-d="1" aria-label="Mehr">+</button><button class="btn sec eck" data-act="repWeg" data-f="teile" data-i="${n}" aria-label="Entfernen">✕</button>`}</div>`).join('')}</div>` : ''}${lernListe('teil', 'Welche Teile? (optional)', d, locked)}`,
      erg: () => L`<div class="erg">${['ok', 'note', 'fail'].map(x => L`<button class="gr ${r.erg === x ? PILLE[x][0] : ''}" ${locked ? 'disabled' : ''} data-act="repErg" data-v="${x}">${ICON[PILLE[x][1]]}${REP_STATUS[x]}</button>`).join('')}</div>
        ${r.erg && r.erg !== 'fail' ? lernFeld('test', 'Wie hast du getestet?', r.test, d, locked) : ''}${r.erg && r.erg !== 'ok' ? lernFeld('rest', r.erg === 'fail' ? 'Wie geht es weiter?' : 'Was ist noch eingeschränkt?', r.rest, d, locked) : ''}` };
    return L`<div class="geraet rep"><div class="card gh"><div class="row"><div class="grow"><h2>${esc(d.sn)}</h2><div class="small muted">${[d.typ, d.linie, caseTxt(c, d)].filter(Boolean).map(esc).join(' · ')}</div></div>${locked ? badge(devStatus(c, d), c) : L`<button class="trash" data-act="delDev" aria-label="Gerät löschen">${ICON.trash}</button>`}</div></div>
      <div class="mitte"><div class="card step-now"><div class="row"><span class="dot now">${i + 1}</span><h2 class="grow">${REP_SCHRITTE[i][1]}</h2></div>${TEILE_R[k]()}</div>${extra(c, d)}</div><div class="card gl">${pg(`rep-${d.id}`, liste, 'sts')}</div></div>`;
  },
  foot(c, d) {
    const i = REP_SCHRITTE.findIndex(([x]) => x === ui.rs), miss = repFehlt(ui.rs, d), alle = REP.missing(c, d), next = REP_SCHRITTE[i + 1];
    if (!alle.length && !next) { const n = c.devices.find(x => !devDone(c, x) && x.id !== d.id); return L`<span class="hint ok">${ICON.check} Vollständig</span><button class="btn sec" data-act="go" data-view="case">Zur Geräteliste</button>${n ? L`<button class="btn pri" data-act="openDev" data-id="${n.id}">Nächstes Gerät</button>` : ''}`; }
    const t = miss[0] || (!next && alle[0]);
    return L`<span class="hint ${t ? 'bad' : 'ok'}">${t ? ICON.warn + ' ' + esc(tr(t)) : ICON.check + tr(' Passt')}</span>${next ? L`<button class="btn ${miss.length ? 'sec' : 'pri'}" data-act="repGo" data-k="${next[0]}">Weiter</button>` : L`<button class="btn pri" data-act="repGo" data-k="${REP_SCHRITTE.find(([x]) => repFehlt(x, d).length)?.[0] || 'erg'}">Zum offenen Punkt</button>`}`;
  }
};
// Ein Feld mit einem Wert: tippen oder einen eigenen früheren Eintrag antippen
const MAX_KN = () => innerWidth < 600 ? 6 : 8;
function lernChips(feld, d, wert, fest = []) {
  const r = d.rep || {}, voll = lernen(feld, famJetzt(d.typ), r.problem, ''), exakt = voll.some(e => norm(e.t) === norm(wert)) || fest.includes(wert);
  const l = (wert && !exakt ? lernen(feld, famJetzt(d.typ), r.problem, wert) : voll).filter(e => !fest.includes(e.t)).slice(0, MAX_KN() - fest.length).map(e => e.t);
  return [...l, ...(wert && !exakt ? [] : fest)].map(t => L`<button class="chip ${norm(t) === norm(wert) ? 'on' : ''}" data-act="repSet" data-f="${feld}" data-v="${esc(t)}">${esc(t)}</button>`).join('');
}
const lernFeld = (feld, label, wert, d, locked, fest = []) => locked ? L`<div class="field">${label}<div class="quote">${esc(wert) || '–'}</div></div>`
  : L`<label class="field">${label}<input class="inp" data-bind="rep.${feld}" data-lern="${feld}" data-fest="${esc(fest.join('|'))}" value="${esc(wert)}" placeholder="Tippen oder unten auswählen" autocomplete="off"></label><div class="chips" data-kn="${feld}">${lernChips(feld, d, wert || '', fest)}</div>`;
// Ersatzteile: eigene Liste zuerst (oft verbaute vorn), dann Gelerntes und die Vorschläge aus der Checklisten-Datei.
// feld 'teil' = Reparatur, 'part' = Teile-Schritt der Checkliste
const teilKey = p => norm(p.name) + '|' + norm(p.nr);
const teilZahl = () => { const m = new Map(); [...cases.filter(c => c.v === 2).flatMap(c => c.devices.flatMap(d => partsOf(c, d))), ...wissen.faelle.flatMap(f => f.teile)].forEach(p => m.set(teilKey(p), (m.get(teilKey(p)) || 0) + 1)); return m; };
const ersatzFuer = fam => { const z = teilZahl(); return wissen.ersatz.filter(e => !e.fams.length || e.fams.includes(fam)).sort((a, b) => (z.get(teilKey(b)) || 0) - (z.get(teilKey(a)) || 0) || a.name.localeCompare(b.name, 'de', { numeric: true })); };
function teilChips(feld, d, q) {
  const fam = famJetzt(d.typ), ws = norm(q).split(' ').filter(Boolean), eig = ersatzFuer(fam), da = new Set(wissen.ersatz.map(e => norm(e.name)));
  const l = [...eig.filter(e => { const t = norm([e.name, e.nr, e.notiz].join(' ')); return ws.every(w => t.includes(w)); }), ...lernen('teil', fam, d.rep?.problem, q).filter(e => !da.has(norm(e.t))).map(e => ({ name: e.t, nr: '' }))];
  const alle = ui.teilAlle === d.id, n = alle || l.length <= MAX_KN() ? l.length : MAX_KN() - 1;
  return l.slice(0, n).map(e => L`<button class="chip" data-act="${feld === 'part' ? 'partAdd' : 'repAdd'}" data-f="${feld}" data-v="${esc(e.name)}" data-nr="${esc(e.nr)}">+ ${esc(e.name)}${e.nr ? L`<small>${esc(e.nr)}</small>` : ''}</button>`).join('') + (n < l.length ? L`<button class="chip" data-act="teilAlle" data-f="${feld}">Alle ${l.length} zeigen</button>` : '');
}
// Antippen oder eintippen: gleiches Teil zählt hoch. Frei Getipptes kommt von selbst in die eigene Liste
function teilDazu(list, name, nr, neu) {
  name = kurz(name); const fam = famJetzt(curDev().typ);
  if (neu) {
    const e = wissen.ersatz.find(x => norm(x.name) === norm(name)) || wissen.ersatz.find(x => x.nr && [norm(x.nr), norm(`${x.name} ${x.nr}`)].includes(norm(name)));
    if (!e) { wissen.ersatz.push({ id: uid(), at: Date.now(), name, nr: '', notiz: '', fams: fam ? [fam] : [], photos: [] }); saveWissen(); toast('Unter Ersatzteile gemerkt'); }
    else { name = e.name; nr = e.nr; if (e.fams.length && fam && !e.fams.includes(fam)) { e.fams.push(fam); e.at = Date.now(); saveWissen(); } }
  }
  const p = list.find(x => teilKey(x) === teilKey({ name, nr })); if (p) p.qty++; else list.push({ name, qty: 1, ...(nr ? { nr } : {}) });
}
const teilName = p => L`<div class="grow"><b>${esc(p.name)}</b>${p.nr ? L`<div class="small muted">${esc(p.nr)}</div>` : ''}</div>`;
// Eine Liste: antippen fügt hinzu
function listChips(feld, d, q) {
  if (feld === 'teil' || feld === 'part') return teilChips(feld, d, q);
  const r = repOf(d), da = new Set((feld === 'suche' ? r.suche.map(x => x.t) : feld === 'mass' ? r.mass : []).map(norm));
  return lernen(feld, famJetzt(d.typ), r.problem, q).filter(e => !da.has(norm(e.t))).slice(0, MAX_KN()).map(e => L`<button class="chip" data-act="repAdd" data-f="${feld}" data-v="${esc(e.t)}">+ ${esc(e.t)}</button>`).join('');
}
const lernListe = (feld, label, d, locked) => locked ? '' : L`<div class="field">${label}<div class="row"><input class="inp grow" id="ln-${feld}" data-neu="${feld}" placeholder="Tippen oder unten auswählen" aria-label="${label}" autocomplete="off" enterkeyhint="done"><button class="btn sec" data-act="repFrei" data-f="${feld}">Hinzufügen</button></div></div><div class="chips" data-kn="${feld}">${listChips(feld, d, '')}</div>`;
document.addEventListener('input', e => {
  const i = e.target, f = i.dataset.lern || i.dataset.neu, b = f && document.querySelector(`[data-kn="${f}"]`); if (!b) return;
  b.innerHTML = i.dataset.neu ? listChips(f, curDev(), i.value) : lernChips(f, i.closest('#modal,main') && curDev() || {}, i.value.trim(), (i.dataset.fest || '').split('|').filter(Boolean)); zeilen();
});
document.addEventListener('keydown', e => { const f = e.target.dataset?.neu; if (f && e.key === 'Enter') { e.preventDefault(); ACT.repFrei({ f }); } });
const repSave = () => { const c = cur(), d = curDev(); stempeln(c, d); save(); render(); };
Object.assign(ACT, {
  repGo(ds) { ui.rs = ds.k; ui.rsDev = ui.devId; render(); },
  repSet(ds) { const r = repOf(curDev()); r[ds.f] = r[ds.f] === ds.v ? '' : ds.v; repSave(); },
  repErg(ds) { const r = repOf(curDev()); r.erg = ds.v; if (ds.v === 'ok') delete r.rest; if (ds.v === 'fail') delete r.test; repSave(); },
  repAdd(ds) {
    const r = repOf(curDev()), t = kurz(ds.v); if (!t) return;
    if (versteckt(ds.f, t)) { delete wissen.alias[ds.f + '|' + norm(t)]; saveWissen(); }   // wieder benutzt: Knopf ist wieder da
    if (ds.f === 'teil') teilDazu(r.teile, t, ds.nr, ds.neu);
    else if (ds.f === 'suche') { if (!r.suche.some(x => norm(x.t) === norm(t))) r.suche.push({ t, ok: true }); }
    else if (!r.mass.some(x => norm(x) === norm(t))) r.mass.push(t);
    repSave();
  },
  repFrei(ds) { const v = $('#ln-' + ds.f)?.value || ''; if (!v.trim()) return; if (ds.f === 'part') ACT.partAdd({ v, neu: 1 }); else ACT.repAdd({ f: ds.f, v, neu: 1 }); $('#ln-' + ds.f)?.focus(); },
  teilAlle(ds) { const d = curDev(); ui.teilAlle = d.id; document.querySelector(`[data-kn="${ds.f}"]`).innerHTML = teilChips(ds.f, d, $('#ln-' + ds.f)?.value || ''); zeilen(); },
  repWeg(ds) { repOf(curDev())[ds.f].splice(+ds.i, 1); repSave(); },
  repQty(ds) { const p = repOf(curDev()).teile[+ds.i]; p.qty = Math.max(1, p.qty + +ds.d); repSave(); },
  sucheUm(ds) { const x = repOf(curDev()).suche[+ds.i]; x.ok = !x.ok; repSave(); },
  sucheBericht() { const r = repOf(curDev()); r.imBericht = !r.imBericht; repSave(); }
});

/* ------------------------------------------------------------ Nachschlagewerk */
const FELDER_KN = { problem: 'Problem', suche: 'Fehlersuche', ursache: 'Ursache', mass: 'Maßnahme', teil: 'Teile', test: 'Getestet mit', rest: 'Offen' };
const famSelect = (act, val, alle) => L`<select class="inp" data-wahl="${act}" aria-label="Gerätetyp">${alle ? opt('', alle, val) : ''}${famListe().map(f => opt(f.id, f.name, val)).join('')}</select>`;
const fallZeile = f => L`<button class="card case" data-act="fallAuf" data-id="${f.id}"><div class="main"><b>${esc(f.problem)}</b><div class="small muted">${[f.typ, f.sn, fmtD(f.at)].filter(Boolean).map(esc).join(' · ')}</div>${f.ursache ? L`<div class="small muted">Ursache: ${esc(f.ursache)}</div>` : ''}</div><span class="badge ${STATUS[f.erg || 'open'][1]}">${f.erg ? REP_STATUS[f.erg] : 'Offen'}</span></button>`;
const W = {
  nach() {
    const q = ui.search.trim(), alle = alleFaelle(), w = norm(q).split(' ').filter(Boolean);
    const kopf = L`<div class="row">${alle.length ? L`<div class="grow">${searchBox('Problem, Ursache, Teil oder Seriennummer')}</div>` : '<span class="grow"></span>'}<button class="btn sec" data-act="neuEdit" data-k="faelle">+ Fall</button></div>`;
    if (!alle.length) return kopf + leer('book', 'Noch keine Reparaturen');
    if (w.length) { const l = alle.filter(f => { const t = norm([f.typ, f.sn, f.kunde, famName(f.fam), ...Object.keys(FELDER_KN).flatMap(k => feldWerte(f, k))].join(' ')); return w.every(x => t.includes(x)); }); return kopf + pg('wis-s', l.map(fallZeile).join('') || L`<div class="card muted">Keine Treffer.</div>`, 'cols'); }
    const g = new Map(); alle.forEach(f => { const p = kanon('problem', f.problem), k = f.fam + '|' + norm(p), e = g.get(k) || { fam: f.fam, p, n: 0, at: 0 }; e.n++; e.at = Math.max(e.at, f.at); g.set(k, e); });
    const fams = [...new Set(alle.map(f => f.fam))].sort((a, b) => famName(a).localeCompare(famName(b), 'de'));
    return kopf + pg('wis-n', fams.map(fam => secHead(esc(famName(fam))) + [...g.values()].filter(e => e.fam === fam).sort((a, b) => b.n - a.n || b.at - a.at).map(e => L`<button class="card case" data-act="problemAuf" data-fam="${esc(fam)}" data-p="${esc(e.p)}"><div class="main"><b>${esc(e.p)}</b><div class="small muted">Zuletzt ${fmtD(e.at)}</div></div><span class="badge b-open">${mal(e.n)}</span><span class="pfeil">›</span></button>`).join('')).join(''), 'cols');
  },
  tipps() {
    const alle = wissen.tipps, l = alle.filter(t => (!ui.wfam || !t.fams.length || t.fams.includes(ui.wfam)) && hit(t.titel, t.text, t.problem));
    return L`<div class="row wrap-r suchzeile">${alle.length ? L`<div class="grow">${searchBox('Tipp suchen')}</div><div class="fsel">${famSelect('wfam', ui.wfam, 'Alle Geräte')}</div>` : '<span class="grow"></span>'}<button class="btn sec" data-act="neuEdit" data-k="tipps" data-fam="${ui.wfam || ''}">+ Tipp</button></div>
      ${!alle.length ? leer('book', 'Noch keine Tipps') : pg('wis-t', l.sort((a, b) => b.at - a.at).map(tippKarte).join('') || L`<div class="card muted">Keine Treffer.</div>`, 'cols')}`;
  },
  knopf() {
    const fam = ui.kfam = famListe().some(f => f.id === ui.kfam) ? ui.kfam : famListe()[0]?.id, f = FELDER_KN[ui.kfeld] ? ui.kfeld : 'problem', l = lernen(f, fam, '', '');
    return L`<div class="grid2"><label class="field">Gerätetyp${famSelect('kfam', fam)}</label><label class="field">Bereich<select class="inp" data-wahl="kfeld">${Object.entries(FELDER_KN).map(([k, n]) => opt(k, n, f)).join('')}</select></label></div>
      ${l.length ? L`<div class="card stack fill">${pg('wis-k', l.map(e => L`<div class="dev"><div class="main"><b>${esc(e.t)}</b><div class="meta">${e.n ? mal(e.n) + tr(' benutzt') : 'Aus der Checkliste'}</div></div><button class="btn sec kl" data-act="knopfEdit" data-f="${f}" data-v="${esc(e.t)}">Bearbeiten</button></div>`).join(''), 'devs')}</div>` : leer('book', 'Leer')}`;
  }
};
V.wissen = () => { const t = W[ui.wtab] ? ui.wtab : 'nach'; return shell(L`<h1>Wissen</h1>${tabs('wtab', [['nach', 'Nachschlagen'], ['tipps', 'Tipps'], ['knopf', 'Buttons']], t)}${W[t]()}`); };
const tippKarte = t => L`<button class="card case tipp_" data-act="edit" data-k="tipps" data-id="${t.id}"><div class="main"><b>${esc(t.titel)}</b>${t.text ? L`<div class="small txt">${esc(t.text)}</div>` : ''}<div class="small muted">${[t.fams.length ? t.fams.map(famName).join(', ') : 'Alle Geräte', t.problem].filter(Boolean).map(esc).join(' · ')}</div></div>${t.photos.length && photoURL.get(t.photos[0]) ? L`<img class="klein" src="${photoURL.get(t.photos[0])}" alt="">` : ''}</button>`;
// Tipps zum Gerät: passend zum Problem zuerst
const tippsFuer = (fam, problem) => { const p = problem && norm(kanon('problem', problem)), passt = t => p && t.problem && norm(kanon('problem', t.problem)) === p ? 1 : 0; return wissen.tipps.filter(t => !t.fams.length || t.fams.includes(fam)).sort((a, b) => passt(b) - passt(a) || b.at - a.at); };
function tippSeite(d) {
  const fam = famJetzt(d.typ), l = tippsFuer(fam, d.rep?.problem);
  return L`<div class="row"><div class="small muted grow">Nur für dich, nie im Bericht.</div><button class="btn sec" data-act="neuEdit" data-k="tipps" data-fam="${fam}" data-p="${esc(d.rep?.problem || '')}">+ Tipp</button></div>${l.length ? pg('dev-t', l.map(tippKarte).join(''), 'cols') : leer('book', 'Noch keine Tipps')}`;
}
// Eine Seite für ein Problem (alle Fälle zusammengezählt) oder für einen einzelnen Fall
V.fall = () => {
  const u = ui.fall, zur = u.back?.view === 'device' ? 'device' : 'wissen', kopf = t => L`<header class="top"><div class="left"><button class="back" data-act="fallZu" aria-label="Zurück">‹<span> Zurück</span></button><div class="title">${esc(t)}</div></div><div class="brand">${logo()}</div>${netz()}</header>`;
  if (u.id) {
    const f = alleFaelle().find(x => x.id === u.id); if (!f) { ui.fall = null; ui.view = zur; return V[zur](); }
    const z = [['Gerät', [f.typ, f.sn].filter(Boolean).join(' · ')], ['Kunde', f.kunde], ['Datum', fmtD(f.at)], ['Ursache', f.ursache], ['Fehlersuche', (f.suche || []).map(x => `${x.t} (${tr(x.ok ? 'i. O.' : 'nicht i. O.')})`).join(', ')], ['Maßnahme', f.mass.join(', ')], ['Ersatzteile', partsTxt(f.teile)], ['Getestet mit', f.test], ['Offen', f.rest]].filter(([, v]) => v);
    return kopf('Reparatur') + L`<main class="wrap"><div class="two"><div class="card stack"><div class="row"><h2 class="grow">${esc(f.problem)}</h2><span class="badge ${STATUS[f.erg || 'open'][1]}">${f.erg ? REP_STATUS[f.erg] : 'Offen'}</span></div><dl class="daten">${z.map(([l, v]) => L`<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
      <div class="card stack"><h2>Fotos</h2>${(f.photos || []).length ? photoGrid(f.photos, 0, '', true) : L`<div class="small muted">Keine Fotos.</div>`}</div></div></main><div class="bar"><span class="grow"></span>${f.hand ? L`<button class="btn pri" data-act="edit" data-k="faelle" data-id="${f.id}">Bearbeiten</button>` : L`<button class="btn pri" data-act="fallEinsatz" data-c="${f.cid}" data-d="${f.id}">Einsatz öffnen</button>`}</div>`;
  }
  const l = gleichesProblem(u.fam, u.p), bl = (feld, n) => { const z = zaehlen(l, feld); return z.length ? L`<div class="stack eng"><div class="lbl">${n}</div>${z.slice(0, 6).map(e => L`<div class="row zz"><span class="grow">${esc(e.t)}</span><b>${mal(e.n)}</b></div>`).join('')}</div>` : ''; };
  const t = tippsFuer(u.fam, u.p).filter(x => x.problem && norm(kanon('problem', x.problem)) === norm(u.p));
  return kopf(famName(u.fam)) + L`<main class="wrap"><div class="halb2"><div class="card stack"><div class="row"><h2 class="grow">${esc(u.p)}</h2><span class="badge b-open">${mal(l.length)} gehabt</span></div>${bl('ursache', 'Ursachen')}${bl('mass', 'Maßnahmen')}${bl('teil', 'Ersatzteile')}</div>
    ${pg('fall', (t.length ? secHead('Tipps') + t.map(tippKarte).join('') : '') + secHead('Reparaturen') + l.map(fallZeile).join(''))}</div></main>`;
};
Object.assign(ACT, {
  wtab(ds) { ui.wtab = ds.k; ui.search = ''; render(); },
  problemAuf(ds) { ui.fall = { fam: ds.fam, p: ds.p, back: { view: ui.view, fall: ui.fall } }; go('fall'); },
  fallAuf(ds) { ui.fall = { id: ds.id, back: { view: ui.view, fall: ui.fall } }; go('fall'); },
  fallZu() { const b = ui.fall?.back; ui.fall = b?.fall || null; go(b?.view === 'fall' && !b.fall ? 'wissen' : b?.view || 'wissen'); },
  fallEinsatz(ds) { ui.fall = null; ui.caseId = ds.c; ui.devId = ds.d; ui.dtab = 'check'; ui.ctab = 'dev'; ui.search = ''; go('device'); },
  // Umbenennen, zusammenlegen (gleicher Name wie ein anderer) oder löschen. Frühere Einsätze und Berichte bleiben, wie sie sind
  async knopfEdit(ds) {
    const r = await modal(L`<h2>Button bearbeiten</h2><label class="field">Name<input class="inp" name="n" value="${esc(ds.v)}"></label><div class="small muted">Gibt es den Namen schon, werden beide zusammengelegt. Frühere Einsätze ändern sich nicht.</div>
      <div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn pri" data-m="ok" data-req="n">Übernehmen</button></div><button class="btn sec bad-l" data-m="del">Button löschen</button>`);
    if (!r) return; const n = kurz(r.n), k = ds.f + '|', alt = norm(ds.v);
    if (r.action === 'del') { Object.keys(wissen.alias).forEach(x => { if (x.startsWith(k) && norm(wissen.alias[x]) === alt) wissen.alias[x] = ''; }); wissen.alias[k + alt] = ''; }
    else { if (n === ds.v) return; delete wissen.alias[k + norm(n)]; wissen.alias[k + alt] = n; if (norm(n) === alt) wissen.alias[k + alt] = n; }
    saveWissen(); render(); toast(r.action === 'del' ? 'Button gelöscht' : 'Übernommen');
  }
});
document.addEventListener('change', e => { const w = e.target.dataset.wahl; if (w) { ui[w] = e.target.value; render(); } });

/* ------------------------------------------------------------ Anlegen und Bearbeiten: Tipp, Werkzeug, nachgetragener Fall
   ui.edit = { k: Liste, o: Entwurf, alt: gespeicherter Stand, neu: hier aufgenommene Fotos, back }. Gespeichert wird erst mit „Speichern“. */
const WIS_NAME = { tipps: ['Tipp', 'titel'], werkzeug: ['Werkzeug', 'name'], faelle: ['Reparatur', 'problem'], ersatz: ['Ersatzteil', 'name'] };
const famChips = o => L`<div class="field">Für welche Geräte?<div class="chips"><button class="chip ${o.fams.length ? '' : 'on'}" data-act="editMulti" data-f="fams" data-v="">Alle Geräte</button>${famListe().map(f => L`<button class="chip ${o.fams.includes(f.id) ? 'on' : ''}" data-act="editMulti" data-f="fams" data-v="${esc(f.id)}">${esc(f.name)}</button>`).join('')}</div></div>`;
const eInp = (f, l, o, x = '') => L`<label class="field">${l}<input class="inp" data-bind="edit.${f}" value="${esc(o[f])}" ${x}></label>`;
const eText = (f, l, o, ph = '') => L`<label class="field">${l}<textarea class="inp" data-bind="edit.${f}" placeholder="${ph}">${esc(o[f])}</textarea></label>`;
const EF = {
  tipps: o => [`${eInp('titel', 'Überschrift (Pflicht)', o)}${eText('text', 'Tipp', o)}${famChips(o)}`, `${eInp('problem', 'Nur bei diesem Problem (optional)', o)}${o.fams.length === 1 && lernen('problem', o.fams[0], '', '').length ? L`<div class="chips">${lernen('problem', o.fams[0], '', '').slice(0, MAX_KN()).map(e => L`<button class="chip ${norm(e.t) === norm(o.problem) ? 'on' : ''}" data-act="editWert" data-f="problem" data-v="${esc(e.t)}">${esc(e.t)}</button>`).join('')}</div>` : ''}`],
  werkzeug: o => [L`<div class="grid2 kf">${eInp('name', 'Name (Pflicht)', o)}${eInp('groesse', 'Größe oder Nummer', o)}</div>${eText('notiz', 'Notiz', o)}`, L`${famChips(o)}<div class="field">Für welche Einsätze?<div class="chips"><button class="chip ${o.arten.length ? '' : 'on'}" data-act="editMulti" data-f="arten" data-v="">Alle Einsätze</button>${Object.entries(ARTEN).filter(([k]) => artWaehlbar(k)).map(([k, a]) => L`<button class="chip ${o.arten.includes(k) ? 'on' : ''}" data-act="editMulti" data-f="arten" data-v="${k}">${a.name}</button>`).join('')}</div></div>
    ${eInp('bis', 'Kalibriert bis (nur Prüfmittel)', o, 'type="date"')}`],
  ersatz: o => [L`<div class="grid2 kf">${eInp('name', 'Name (Pflicht)', o)}${eInp('nr', 'Artikelnummer', o)}</div>${eText('notiz', 'Notiz', o)}`, famChips(o)],
  faelle: o => [L`<div class="grid2">${eInp('typ', 'Gerätetyp (Pflicht)', o, `${GROSS} list="typen-l"`)}${eInp('sn', 'Seriennummer', o, `${GROSS} inputmode="numeric"`)}</div><datalist id="typen-l">${typListe().map(t => L`<option value="${esc(t)}">`).join('')}</datalist>${eInp('tag', 'Datum', o, 'type="date"')}${eInp('problem', 'Problem (Pflicht)', o)}${eInp('ursache', 'Ursache', o)}`,
    L`${eText('massT', 'Maßnahmen, eine pro Zeile', o)}${eText('teileT', 'Ersatzteile, eins pro Zeile', o)}<div class="field">Ergebnis<div class="erg">${['ok', 'note', 'fail'].map(x => L`<button class="gr ${o.erg === x ? PILLE[x][0] : ''}" data-act="editWert" data-f="erg" data-v="${x}">${ICON[PILLE[x][1]]}${REP_STATUS[x]}</button>`).join('')}</div></div>`]
};
const editFehlt = () => { const { k, o } = ui.edit; return !(o[WIS_NAME[k][1]] || '').trim() ? L`${k === 'faelle' ? 'Problem' : k === 'tipps' ? 'Überschrift' : 'Name'} fehlt` : k === 'faelle' && !(o.typ || '').trim() ? 'Gerätetyp fehlt' : ''; };
const editBarHtml = () => { const f = editFehlt(); return L`<span class="hint ${f ? 'bad' : ''}">${f ? ICON.warn + ' ' + f : ''}</span>${ui.edit.alt ? L`<button class="btn sec bad-l" data-act="editWeg">Löschen</button>` : ''}<button class="btn pri" data-act="editOk" ${f ? 'disabled' : ''}>Speichern</button>`; };
const editBar = () => { const b = document.querySelector('.bar'); if (b) b.innerHTML = editBarHtml(); };
V.editor = () => {
  const { k, o, alt } = ui.edit, [a, b] = EF[k](o), n = WIS_NAME[k][0], links = k === 'werkzeug' || k === 'ersatz', foto = L`<div class="field">Fotos (optional)${photoGrid(o.photos, 0, 'edit', false)}</div>`;
  return L`<header class="top"><div class="left"><button class="back" data-act="editZu" aria-label="Zurück">‹<span> Zurück</span></button><div class="title">${alt ? n : `${k === 'tipps' ? 'Neuer' : k === 'faelle' ? 'Frühere' : 'Neues'} ${n}`}</div></div><div class="brand">${logo()}</div>${netz()}</header>
    <main class="wrap"><div class="two"><div class="card stack">${a}${links ? foto : ''}</div><div class="card stack">${b}${links ? '' : foto}</div></div></main><div class="bar">${editBarHtml()}</div>`;
};
function editStart(k, o, alt) { o = clone(o); if (k === 'faelle') { o.massT = (o.mass || []).join('\n'); o.teileT = (o.teile || []).map(p => `${p.qty > 1 ? p.qty + ' x ' : ''}${p.name}`).join('\n'); } ui.edit = { k, o, alt, neu: [], dirty: false, back: { view: ui.view, tab: ui.tab } }; go('editor'); }
const editEnde = () => { const b = ui.edit.back; ui.edit = null; go(b.view); };
// true = Seite darf verlassen werden. Hier aufgenommene, nicht gespeicherte Fotos werden wieder gelöscht
async function editVerlassen() {
  const e = ui.edit;
  if (e.dirty && !await modal(L`<h2>Nicht gespeichert</h2><div>Deine Änderungen gehen verloren.</div><div class="grid2"><button class="btn sec" data-m="cancel">Weiter bearbeiten</button><button class="btn bad" data-m="ok">Verwerfen</button></div>`)) return false;
  for (const id of e.neu) await DB.del('photos', id); ui.edit = null; return true;
}
// Fragt nach und löscht einen Eintrag samt Fotos. true = gelöscht
async function wisWeg(k, x, fotos = []) {
  if (!await modal(L`<h2>${WIS_NAME[k][0]} löschen?</h2><div><b>${esc([x[WIS_NAME[k][1]], x.groesse].filter(Boolean).join(' · '))}</b></div><div class="small muted">Das lässt sich nicht rückgängig machen.</div><div class="grid2"><button class="btn sec" data-m="cancel">Abbrechen</button><button class="btn bad" data-m="ok">Löschen</button></div>`)) return false;
  wissen[k] = wissen[k].filter(y => y.id !== x.id); saveWissen();
  for (const id of new Set([...x.photos, ...fotos])) await DB.del('photos', id);
  return true;
}
Object.assign(ACT, {
  // Lange drücken auf Werkzeug oder Ersatzteil
  async wisHold(ds) { const x = wissen[ds.k].find(x => x.id === ds.id); if (x && await wisWeg(ds.k, x)) { render(); toast('Gelöscht'); } },
  neuEdit(ds) {
    const c = ui.view === 'pack' && cur(), fams = c ? packFams(c) : ds.fam ? [ds.fam] : [], basis = { id: uid(), photos: [] };
    editStart(ds.k, ds.k === 'tipps' ? { ...basis, titel: '', text: '', fams, problem: ds.p || '' } : ds.k === 'werkzeug' ? { ...basis, name: '', groesse: '', notiz: '', fams, arten: [], bis: '' } : ds.k === 'ersatz' ? { ...basis, name: '', nr: '', notiz: '', fams } : { ...basis, tag: today(), typ: '', sn: '', problem: '', ursache: '', mass: [], teile: [], erg: 'ok' }, null);
  },
  edit(ds) { const x = wissen[ds.k].find(x => x.id === ds.id); if (x) editStart(ds.k, x, x); },
  editWert(ds) { const o = ui.edit.o; o[ds.f] = o[ds.f] === ds.v && ds.f !== 'erg' ? '' : ds.v; ui.edit.dirty = true; render(); },
  editMulti(ds) { const l = ui.edit.o[ds.f]; if (!ds.v) l.length = 0; else l.includes(ds.v) ? l.splice(l.indexOf(ds.v), 1) : l.push(ds.v); ui.edit.dirty = true; render(); },
  async editZu() { const b = ui.edit.back; if (await editVerlassen()) go(b.view); },
  async editOk() {
    const { k, o, alt } = ui.edit; if (editFehlt()) return;
    if (k === 'faelle') {
      o.mass = (o.massT || '').split('\n').map(kurz).filter(Boolean); o.typ = typText(o.typ); o.sn = gross(o.sn); o.tag ||= today();
      o.teile = (o.teileT || '').split('\n').map(kurz).filter(Boolean).map(t => { const m = t.match(/^(\d+)\s*[x×]\s+(.+)$/i); return m ? { name: m[2], qty: +m[1] || 1 } : { name: t, qty: 1 }; });
    }
    Object.keys(o).forEach(f => { if (typeof o[f] === 'string') o[f] = o[f].trim(); }); o.at = Date.now();
    const x = wisForm(k, o); wissen[k] = [...wissen[k].filter(y => y.id !== x.id), x]; saveWissen();
    for (const id of new Set([...(alt?.photos || []), ...ui.edit.neu])) if (!x.photos.includes(id)) await DB.del('photos', id);
    if (k === 'werkzeug' && ui.edit.back.view === 'pack' && !alt) { const p = packOf(cur()); if (!packListe(cur()).some(w => w.id === x.id)) p.dazu.push(x.id); savePack(); }
    editEnde(); toast('Gespeichert');
  },
  async editWeg() {
    const { k, alt, o, neu } = ui.edit; if (!await wisWeg(k, alt, [...o.photos, ...neu])) return;
    const b = ui.edit.back; ui.edit = null; if (b.view === 'fall') { ui.fall = null; go('wissen'); } else go(b.view); toast('Gelöscht');
  }
});

/* ------------------------------------------------------------ Werkzeug und Packliste */
// Prüfmittel: wie lange noch kalibriert (am Stichtag)? ['cls', Text] oder null
function kalStand(w, tag = today()) { if (!w.bis) return null; const t = Math.round((dayOf(w.bis) - dayOf(tag)) / 864e5); return t < 0 ? ['b-def', L`Abgelaufen ${dm(w.bis)}${w.bis.slice(0, 4)}`] : t <= 30 ? ['b-rep', L`Bis ${dm(w.bis)}${w.bis.slice(0, 4)}`] : ['b-ok', L`Bis ${dm(w.bis)}${w.bis.slice(0, 4)}`]; }
function pruefBanner() {
  const l = wissen.werkzeug.filter(w => w.bis && kalStand(w)[0] !== 'b-ok'); if (!l.length) return '';
  return L`<div class="card row warnbox">${ICON.warn}<div class="grow"><b>Prüfmittel kalibrieren</b><div class="small">${l.slice(0, 3).map(w => `${esc(w.name)}: ${kalStand(w)[1].replace('Bis', 'bis').replace('Abgelaufen', 'abgelaufen')}`).join(' · ')}${l.length > 3 ? L` · und ${l.length - 3} weitere` : ''}</div></div><button class="btn warn" data-act="go" data-view="werkzeug">Ansehen</button></div>`;
}
// Eigenes Foto zuerst, sonst beim Werkzeug das gezeichnete Symbol (symbole.js)
const symKlein = (name, icon = 'tool') => L`<span class="klein leer2">${icon === 'tool' && werkSym(symName(name)) || ICON[icon]}</span>`;
const bildKlein = (w, icon = 'tool') => w.photos[0] && photoURL.get(w.photos[0]) ? L`<img class="klein" src="${photoURL.get(w.photos[0])}" alt="">` : symKlein(w.name, icon);
const werkSort = l => [...l].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }) || a.groesse.localeCompare(b.groesse, 'de', { numeric: true }));
V.werkzeug = () => {
  const alle = wissen.werkzeug, l = werkSort(alle.filter(w => (!ui.wfam || !w.fams.length || w.fams.includes(ui.wfam)) && hit(w.name, w.groesse, w.notiz)));
  return shell(L`<div class="row"><h1 class="grow">Werkzeug</h1><button class="btn sec" data-act="kat">Katalog</button><button class="btn pri" data-act="neuEdit" data-k="werkzeug" data-fam="${ui.wfam || ''}">+ Werkzeug</button></div>
    ${alle.length ? L`<div class="row suchzeile"><div class="grow">${searchBox('Werkzeug suchen')}</div><div class="fsel">${famSelect('wfam', ui.wfam, 'Alle Geräte')}</div></div>
    ${pg('werk', l.map(w => { const s = kalStand(w); return L`<button class="card case" data-act="edit" data-hold="wisHold" data-k="werkzeug" data-id="${w.id}">${bildKlein(w)}<div class="main"><b>${esc(w.name)}</b>${w.groesse ? L`<div class="small">${esc(w.groesse)}</div>` : ''}<div class="small muted">${esc(w.fams.length ? w.fams.map(famName).join(', ') : 'Alle Geräte')}</div></div>${s ? L`<span class="badge ${s[0]}">${s[1]}</span>` : ''}</button>`; }).join('') || L`<div class="card muted">Keine Treffer.</div>`, 'cols')}` : leer('tool', 'Noch kein Werkzeug')}`);
};
// Ersatzteile: eigene Liste, beim Eintragen am Gerät nur noch antippen
V.ersatz = () => {
  const alle = wissen.ersatz, z = teilZahl(), l = [...alle].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).filter(e => (!ui.efam || !e.fams.length || e.fams.includes(ui.efam)) && hit(e.name, e.nr, e.notiz));
  return shell(L`<div class="row"><h1 class="grow">Ersatzteile</h1><button class="btn pri" data-act="neuEdit" data-k="ersatz" data-fam="${ui.efam || ''}">+ Ersatzteil</button></div>
    ${alle.length ? L`<div class="row suchzeile"><div class="grow">${searchBox('Name oder Nummer')}</div><div class="fsel">${famSelect('efam', ui.efam, 'Alle Geräte')}</div></div>
    ${pg('ersatz', l.map(e => { const n = z.get(teilKey(e)); return L`<button class="card case" data-act="edit" data-hold="wisHold" data-k="ersatz" data-id="${e.id}">${bildKlein(e, 'teil')}<div class="main"><b>${esc(e.name)}</b>${e.nr ? L`<div class="small">${esc(e.nr)}</div>` : ''}<div class="small muted">${esc(e.fams.length ? e.fams.map(famName).join(', ') : 'Alle Geräte')}</div></div>${n ? L`<span class="badge b-open">${mal(n)} verbaut</span>` : ''}</button>`; }).join('') || L`<div class="card muted">Keine Treffer.</div>`, 'cols')}` : leer('teil', 'Noch keine Ersatzteile')}`);
};
/* Katalog KNIPEX/Wera (katalog.js): nur zum Aussuchen, ins eigene Werkzeug kommt erst, was gespeichert wird.
   Keine Herstellerfotos (Urheberrecht), dafür der Link zur Produktseite. KATALOG = { knipex | wera: [[Name, Adresse, [[Nummer, Größe]]]] } */
const KAT_MARKE = { knipex: 'KNIPEX', wera: 'Wera' }, KAT_URL = { knipex: ['https://www.knipex.de/produkte/', 'https://www.knipex.com/products/'], wera: ['https://www.wera.de/de/werkzeuge/', 'https://www.wera.de/en/tools/'] }, KAT_MAX = 60;
const katText = s => norm(s).normalize('NFD').replace(/[\u0300-\u036f®]/g, '').replace(/ß/g, 'ss').replace(/([aou])e/g, '$1');
const katDe = () => LANG === 'de';
const katG = g => katDe() ? g : g.replace('auf Kundenwunsch voreingestellt auf einen Wert zwischen', 'preset on request between').replace('voreingestellt auf', 'preset to').replace(' und ', ' and ').replace('Klinge', 'blade').replace('-teilig', ' pieces').replace(/(\d),(\d)/g, '$1.$2');
const katGroesse = ([nr, g]) => [katG(g), nr].filter(Boolean).join(' · ');
const katName = (m, p, de = katDe()) => { const n = p[de ? 0 : 3]; return n.toLowerCase().startsWith(m) ? n : `${KAT_MARKE[m]} ${n}`; };
// Symbole hängen am deutschen Namen: englische Katalognamen zurückübersetzen
let katDeutsch; const symName = n => (katDeutsch ||= new Map(Object.keys(KAT_MARKE).flatMap(m => KATALOG[m].map(p => [katName(m, p, false), katName(m, p, true)])))).get(n) || n;
const katDrin = (m, p, v) => wissen.werkzeug.some(w => [katName(m, p, true), katName(m, p, false)].includes(w.name) && w.groesse.endsWith(v[0]));
// Alle Wörter müssen passen, im Namen, in einer Größe oder in der Nummer (mit und ohne Leerzeichen)
function katSuche(q, marke) {
  const ws = katText(q).split(' ').filter(Boolean), eng = ws.join(''), nr = /^\d{4,}$/.test(eng), l = [];
  Object.keys(KAT_MARKE).filter(m => !marke || m === marke).forEach(m => KATALOG[m].forEach((p, i) => {
    const n = p.s ||= katText(katName(m, p, true)) + ' ' + katText(katName(m, p, false)); let vs = p[2];
    if (nr) { if (!n.replace(/ /g, '').includes(eng)) vs = vs.filter(v => v[0].replace(/ /g, '').includes(eng)); }
    else { const rest = ws.filter(w => !n.includes(w)); if (rest.length) vs = vs.filter(v => { const t = katText(v.join(' ')); return rest.every(w => t.includes(w)); }); }
    if (vs.length) l.push({ m, i, p, vs, r: ws.length && n.replace(/^(knipex|wera) /, '').startsWith(ws[0]) ? 0 : 1 });
  }));
  return l.sort((a, b) => a.r - b.r);
}
V.katalog = () => {
  const k = ui.kat, p = k.p && KATALOG[k.p.m][k.p.i], kopf = (t, act) => L`<header class="top"><div class="left"><button class="back" data-act="${act}" aria-label="Zurück">‹<span> Zurück</span></button><div class="title">${t}</div></div><div class="brand">${logo()}</div>${netz()}</header>`;
  if (p) {
    const m = k.p.m;
    return kopf('Katalog', 'katZu') + L`<main class="wrap"><div class="row kat-kopf">${symKlein(katName(m, p))}<h2 class="grow">${esc(katName(m, p))}</h2><a class="btn sec" href="${esc(encodeURI(KAT_URL[m][katDe() ? 0 : 1] + p[katDe() ? 1 : 4]))}" target="_blank" rel="noopener">Fotos bei ${KAT_MARKE[m]}</a></div>
      ${pg('kat-v', p[2].map((v, j) => L`<button class="card case" data-act="katWahl" data-m="${m}" data-i="${k.p.i}" data-j="${j}"><div class="main"><b>${esc(katG(v[1]) || v[0])}</b>${v[1] ? L`<div class="small muted">${esc(v[0])}</div>` : ''}</div>${katDrin(m, p, v) ? L`<span class="badge b-ok">Schon dabei</span>` : ''}</button>`).join(''), 'cols')}</main>`;
  }
  const l = katSuche(ui.search, k.marke);
  return kopf('Katalog', 'katZu') + L`<main class="wrap">${tabs('katMarke', [['', 'Alle'], ...Object.entries(KAT_MARKE)], k.marke)}${searchBox('Name, Größe oder Nummer')}
    ${l.length ? pg('kat', l.slice(0, KAT_MAX).map(({ m, i, p, vs }) => L`<button class="card case" data-act="${vs.length === 1 ? 'katWahl' : 'katAuf'}" data-m="${m}" data-i="${i}" data-j="${p[2].indexOf(vs[0])}">${symKlein(katName(m, p))}<div class="main"><b>${esc(katName(m, p))}</b><div class="small muted">${vs.length === 1 ? esc(katGroesse(vs[0])) : L`${vs.length} Ausführungen`}</div></div>${vs.length === 1 && katDrin(m, p, vs[0]) ? L`<span class="badge b-ok">Schon dabei</span>` : ''}</button>`).join('') + (l.length > KAT_MAX ? L`<div class="small muted">${l.length - KAT_MAX} weitere, such genauer.</div>` : ''), 'cols') : leer('tool', 'Keine Treffer')}</main>`;
};
Object.assign(ACT, {
  kat() { ui.kat = { marke: '', p: null, fam: ui.wfam || '' }; ui.search = ''; go('katalog'); },
  katMarke(ds) { ui.kat.marke = ds.k; letzterOrt = ''; render(); },
  katAuf(ds) { ui.kat.p = { m: ds.m, i: +ds.i }; go('katalog'); },
  katZu() { if (ui.kat.p) { ui.kat.p = null; go('katalog'); } else { ui.search = ''; go('werkzeug'); } },
  katWahl(ds) { const p = KATALOG[ds.m][+ds.i], v = p[2][+ds.j]; editStart('werkzeug', { id: uid(), photos: [], name: katName(ds.m, p), groesse: katGroesse(v), notiz: '', fams: ui.kat.fam ? [ui.kat.fam] : [], arten: [], bis: '' }, null); }
});
// Packliste: Werkzeug, das zu Gerätetypen und Einsatzart passt, plus von Hand Dazugenommenes. c.pack = { ab: gepackt, dazu, ohne }
const packOf = c => { const p = c.pack ||= {}; p.ab ||= []; p.dazu ||= []; p.ohne ||= []; return p; };
const packFams = c => [...new Set(c.devices.map(d => famJetzt(d.typ)))];
const packListe = c => { const f = packFams(c), p = c.pack || {}; return werkSort(wissen.werkzeug.filter(w => !p.ohne?.includes(w.id) && (p.dazu?.includes(w.id) || ((!w.fams.length || w.fams.some(x => f.includes(x))) && (!w.arten.length || w.arten.includes(c.art)))))); };
const savePack = () => save(cur(), true, 'reiseAt');   // gehört wie die Reisezeiten nicht zum Bericht
function packKarte(c) {
  const l = packListe(c), n = l.filter(w => c.pack?.ab?.includes(w.id)).length;
  return L`<div class="card row"><div class="grow"><h2>Packliste</h2><div class="small muted">${l.length ? L`${n} von ${l.length} eingepackt` : wissen.werkzeug.length ? 'Nichts passt zu diesem Einsatz' : 'Noch kein Werkzeug angelegt'}</div></div><button class="btn sec" data-act="go" data-view="pack">Öffnen</button></div>`;
}
V.pack = () => {
  const c = cur(), l = packListe(c), ab = c.pack?.ab || [], n = l.filter(w => ab.includes(w.id)).length, tag = terminEnde(c) > today() ? terminEnde(c) : today();
  return topbar('Packliste', 'case') + L`<main class="wrap"><div class="row"><div class="grow"><h2>${esc(c.kunde || c.parent || 'Einsatz')}</h2><div class="small muted">${[ARTEN[c.art].name, ...packFams(c).map(famName)].map(esc).join(' · ')}</div></div><button class="btn sec" data-act="packDazu">+ Werkzeug</button></div>
    ${l.length ? L`<div class="card stack fill">${pg('pack', l.map(w => { const s = kalStand(w, tag), an = ab.includes(w.id); return L`<div class="dev ${an ? 'gepackt' : ''}"><button class="cb ${an ? 'on' : ''}" data-act="packAb" data-id="${w.id}" aria-label="${esc(w.name)} eingepackt">${an ? ICON.check : ''}</button>${bildKlein(w)}<div class="main" data-act="packAb" data-id="${w.id}"><b>${esc(w.name)}</b><div class="meta">${esc(w.groesse)}</div></div>${s && s[0] !== 'b-ok' ? L`<span class="badge ${s[0]}">${s[1]}</span>` : ''}<button class="trash" data-act="packWeg" data-id="${w.id}" aria-label="${esc(w.name)} von dieser Liste nehmen">${ICON.x}</button></div>`; }).join(''), 'devs')}</div>` : leer('tool', 'Liste leer')}</main>
    <div class="bar"><span class="hint ${l.length && n === l.length ? 'ok' : ''}">${l.length ? n === l.length ? ICON.check + tr(' Alles eingepackt') : L`${n} von ${l.length} eingepackt` : ''}</span>${n ? L`<button class="btn sec" data-act="packLeer">Haken entfernen</button>` : ''}<button class="btn pri" data-act="go" data-view="case">Fertig</button></div>`;
};
Object.assign(ACT, {
  packAb(ds) { const l = packOf(cur()).ab; l.includes(ds.id) ? l.splice(l.indexOf(ds.id), 1) : l.push(ds.id); savePack(); render(); },
  packLeer() { packOf(cur()).ab = []; savePack(); render(); },
  packWeg(ds) { const p = packOf(cur()); ['ab', 'dazu'].forEach(k => { p[k] = p[k].filter(x => x !== ds.id); }); p.ohne.push(ds.id); savePack(); render(); toast('Nur von dieser Packliste genommen'); },
  async packDazu() {
    const c = cur(), da = new Set(packListe(c).map(w => w.id)), l = werkSort(wissen.werkzeug.filter(w => !da.has(w.id)));
    if (!l.length) return ACT.neuEdit({ k: 'werkzeug' });
    const r = await modal(L`<h2>Werkzeug dazunehmen</h2><label class="field">Vorhandenes Werkzeug<select class="inp" name="w">${l.map(w => opt(w.id, [w.name, w.groesse].filter(Boolean).join(' · '))).join('')}</select></label>
      <div class="grid2"><button class="btn sec" data-m="einmal">Nur dieses Mal</button><button class="btn pri" data-m="immer">Immer bei diesen Geräten</button></div><button class="btn sec" data-m="neu">Neues Werkzeug anlegen</button><button class="btn sec" data-m="cancel">Abbrechen</button>`);
    if (!r) return; if (r.action === 'neu') return ACT.neuEdit({ k: 'werkzeug' });
    const p = packOf(c), w = wissen.werkzeug.find(x => x.id === r.w); p.ohne = p.ohne.filter(x => x !== w.id);
    if (r.action === 'immer') { packFams(c).forEach(f => { if (w.fams.length && !w.fams.includes(f)) w.fams.push(f); }); if (w.arten.length && !w.arten.includes(c.art)) w.arten.push(c.art); w.at = Date.now(); saveWissen(); }
    else if (!packListe(c).some(x => x.id === w.id)) p.dazu.push(w.id);
    savePack(); render();
  }
});
