# ServiceNotes – technische Regeln für dieses Repo

Dieses Repo ist **öffentlich**. Der vollständige Projektkontext (inkl. interner Infos) steht in `../CLAUDE.md` außerhalb des Repos.

- Nur Code und die neutrale Demo-Checkliste (`DEMO_CHECKLIST` in `app.js`) gehören hierher. Echte Checklisten, Unterlagen, Kundendaten liegen in `../privat/` und werden nie committet.
- Offline-PWA ohne Build-Schritt: `index.html`, `style.css`, `app.js`, `sw.js`, `lib/` (pdf-lib, JSZip). Keine externen Server, keine Tracker, keine CDN-Abhängigkeiten zur Laufzeit.
- Bei jeder Änderung `APP_VERSION` (app.js) und `VERSION` (sw.js) hochzählen, sonst lädt das iPad die neue Version nicht.
- Daten nur lokal: IndexedDB (Einsätze, Fotos), localStorage (Einstellungen, Checklisten, Intervalle).
- Zielgerät: iPad mini (744 × 1133), Touch, Safari. Große Tippflächen.
- Lokal testen: `python3 -m http.server 8765` in diesem Ordner, Ende-zu-Ende-Tests in `../privat/tests/`.
