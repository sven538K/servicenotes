# ServiceNotes

Offline-Einsatzdokumentation für den Außendienst. Läuft im Browser (iPad, Surface, Laptop) und lässt sich als App auf den Home-Bildschirm legen.

**Alle Daten bleiben lokal auf dem Gerät.** In diesem Repo liegt nur der Programmcode: keine Kundendaten, keine Fotos, keine Berichte und **keine firmeninternen Checklisten**.

## Auf dem iPad installieren
1. Die GitHub-Pages-Adresse dieses Repos in **Safari** öffnen (nicht im privaten Modus).
2. **Teilen → „Zum Home-Bildschirm“** tippen.
3. ServiceNotes über das Icon starten. Funktioniert danach auch ohne Internet.

## Checklisten
Eingebaut ist nur eine neutrale Demo-Checkliste. Die echten Checklisten sind eine eigene JSON-Datei
(`"format": "servicenotes-checklisten"`), die unter **Einsätze → Checklisten → Checklisten-Datei importieren**
geladen wird. Sie wird nur im Speicher des Geräts abgelegt und gehört **nicht** in dieses Repo.

## Ablauf
Einsatz anlegen (Parent-Case) → CE-Excel unbearbeitet importieren → Ankunft / Arbeitsbeginn stempeln → Foto Kundenzustand vorher →
Checkliste pro Gerät (OK / nicht OK, „Alles OK“, Pflichtfotos) → Foto Kundenzustand nachher → Übergabe-Check → Einsatz abschließen →
PDF-Bericht + CE-Übertragung (Flow pro Gerät, Texte für `Device_calibration_failed`).

## Datensicherung
**Einsätze → Datensicherung → Alles sichern** packt alle Einsätze, Fotos, Checklisten und Einstellungen in eine ZIP-Datei und öffnet das Teilen-Menü.
**Sicherung einspielen** liest sie wieder ein: Der neuere Stand eines Einsatzes gewinnt, gelöscht wird nichts. Liegen Änderungen länger als 24 Stunden ungesichert, erinnert die App daran.
Die Datei enthält Kundendaten und gehört **nicht** in dieses Repo.

## Update einspielen
Bei Änderungen `VERSION` in `sw.js` erhöhen, sonst zeigt das iPad weiter die alte Version aus dem Offline-Speicher.

Verwendete Bibliotheken: [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT), [JSZip](https://github.com/Stuk/jszip) (MIT/GPLv3).
