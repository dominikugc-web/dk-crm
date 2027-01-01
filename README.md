# DK Visuals CRM

Oberfläche ohne Daten. Die Betriebe liegen im privaten Repo `dk-crm-daten` und sind nur nach Anmeldung lesbar. Die Anmeldung (E-Mail und Passwort) läuft über Firebase, Projekt `dk-visuals-crm`, Regeln in `firebase/`.
**Niemals Kundendaten oder Schlüssel in dieses Repo legen, es ist öffentlich.**

Angebote und Rechnungsentwürfe gehen direkt vom Browser an FastBill (`fastbill.js`). Der Zugang liegt wie der GitHub-Schlüssel in Firestore unter `zugang/`. Abschließen und verschicken passiert nur in FastBill.

Prüfen: `npm test`

Adressen: `#/` Übersicht, `#/betriebe`, `#/betrieb/<Datei>`, `#/rechner` und `#/rechner/<Datei>` (fürs Kundengespräch, ohne Menü). Das Format der Notizen steht in `notiz.js`, die Monatsziele in `ziele.json` im Datenrepo.

Nach Änderungen an einer `.js`-Datei oder `style.css` die Nummer hinter `?v=` in `index.html`, `app.js` und `speicher.js` erhöhen, sonst zeigen Browser bis zu 10 Minuten die alte Fassung.

Anfragen vom Formular auf der DK-Visuals-Webseite landen in Firestore unter `anfragen/`: einschicken darf jeder, lesen und löschen nur Dominik. „Als Betrieb übernehmen“ macht daraus eine Datei im Datenrepo und löscht den Eintrag.

Meldung aufs Handy bei neuen Anfragen: `push/` (Cloudflare Worker `dk-visuals-melden`) und `sw.js`. Die Webseite stößt ihn nach dem Absenden ohne Inhalte an. Hochladen mit `bash push/einrichten.sh`, der geheime Schlüssel liegt in `push/.dev.vars` (nicht im Repo) und bei Cloudflare.
