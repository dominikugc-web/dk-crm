# DK Visuals CRM

Oberfläche ohne Daten. Die Betriebe liegen im privaten Repo `dk-crm-daten` und sind nur nach Anmeldung lesbar. Die Anmeldung (E-Mail und Passwort) läuft über Firebase, Projekt `dk-visuals-crm`, Regeln in `firebase/`.
**Niemals Kundendaten oder Schlüssel in dieses Repo legen, es ist öffentlich.**

Prüfen: `npm test`

Nach Änderungen an `app.js`, `konto.js` oder `style.css` die Nummer hinter `?v=` in `index.html` und `app.js` erhöhen, sonst zeigen Browser bis zu 10 Minuten die alte Fassung.
