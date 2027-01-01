// Betriebe im privaten GitHub-Repo lesen und schreiben. Jede Änderung ist dort ein eigener Stand und lässt sich zurückholen.
import { neueNotiz } from './notiz.js?v=13';

const REPO = 'dominikugc-web/dk-crm-daten', ZWEIG = 'main', ORDNER = 'betriebe';
const fehler = (code, text) => Object.assign(new Error(text), { code });

const ausB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const inB64 = t => btoa(Array.from(new TextEncoder().encode(t), b => String.fromCharCode(b)).join(''));

export const dateiname = name => { const s = String(name).replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').normalize('NFC'); return s && s + '.md'; };

export class Speicher {
  #schluessel; #notizen = new Map(); #ziele = { sha: undefined, werte: {} }; #schlange = Promise.resolve();
  constructor(schluessel) { this.#schluessel = schluessel; }

  async #ruf(pfad, opt = {}) {
    let r;
    try {
      r = await fetch(`https://api.github.com/repos/${REPO}/${pfad}`, {
        cache: 'no-store', ...opt,
        headers: { Authorization: `Bearer ${this.#schluessel}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch { throw fehler(0, 'Keine Verbindung. Prüfe dein Internet, nichts wurde gespeichert.'); }
    if (r.ok) return r.json();
    if (r.status === 401) throw fehler(401, 'Der Zugangsschlüssel ist ungültig oder abgelaufen.');
    if (r.status === 409 || r.status === 422) throw fehler(409, 'Der Betrieb wurde gerade woanders geändert. Lade die Seite neu.');
    if (r.status === 429 || r.headers.get('x-ratelimit-remaining') === '0') throw fehler(429, 'Zu viele Zugriffe. Warte ein paar Minuten.');
    if (r.status === 403 || r.status === 404) throw fehler(r.status, 'Der Schlüssel darf nicht auf dk-crm-daten zugreifen. Prüfe das ausgewählte Repository und das Schreibrecht für „Contents“.');
    throw fehler(r.status, `GitHub antwortet nicht richtig (${r.status}). Versuche es gleich noch einmal.`);
  }

  liste() { return [...this.#notizen].map(([id, n]) => ({ id, text: n.text })); }

  ziele() { return this.#ziele.werte; }

  async #ladeZiele() {
    try {
      const d = await this.#ruf(`contents/ziele.json?ref=${ZWEIG}`);
      this.#ziele = { sha: d.sha, werte: JSON.parse(ausB64(d.content)) };
    } catch (e) { if (e.code !== 404) throw e; this.#ziele = { sha: undefined, werte: {} }; } // noch kein Ziel gesetzt
  }

  async laden() {
    const [baum] = await Promise.all([this.#ruf(`git/trees/${ZWEIG}:${ORDNER}`), this.#ladeZiele()]);
    const eintraege = baum.tree.filter(e => e.type === 'blob' && e.path.endsWith('.md'));
    const neu = new Map();
    // Nur Geändertes holen, in Paketen von 20
    for (let i = 0; i < eintraege.length; i += 20)
      await Promise.all(eintraege.slice(i, i + 20).map(async e => {
        const alt = this.#notizen.get(e.path);
        neu.set(e.path, alt?.sha === e.sha ? alt : { sha: e.sha, text: ausB64((await this.#ruf(`git/blobs/${e.sha}`)).content) });
      }));
    this.#notizen = neu;
  }

  async #schreibe(id, text, sha, meldung) {
    const r = await this.#ruf(`contents/${ORDNER}/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify({ message: meldung, content: inB64(text), sha, branch: ZWEIG }),
    });
    this.#notizen.set(id, { sha: r.content.sha, text });
  }

  // Nacheinander, damit sich zwei schnelle Eingaben nicht überholen
  #nacheinander(f) { return (this.#schlange = this.#schlange.catch(() => {}).then(f)); }

  // neu: Funktion, die aus dem alten Text den neuen macht. So lässt sie sich auf einen frischeren Stand erneut anwenden
  aendern(id, neu, was) {
    const meldung = `${id.slice(0, -3)}: ${was}`;
    return this.#nacheinander(async () => {
      const n = this.#notizen.get(id);
      if (!n) throw fehler(404, 'Betrieb nicht gefunden. Lade die Seite neu.');
      const text = neu(n.text);
      if (text === n.text) return;
      try { await this.#schreibe(id, text, n.sha, meldung); }
      catch (e) {
        if (e.code !== 409) throw e;
        // Inzwischen woanders geändert: neuen Stand holen und nur diese Änderung erneut anwenden
        const d = await this.#ruf(`contents/${ORDNER}/${encodeURIComponent(id)}?ref=${ZWEIG}`);
        await this.#schreibe(id, neu(ausB64(d.content)), d.sha, meldung);
      }
    });
  }

  // Gibt den letzten Text zurück, damit sich das Löschen rückgängig machen lässt
  loeschen(id) {
    return this.#nacheinander(async () => {
      const n = this.#notizen.get(id);
      if (!n) throw fehler(404, 'Betrieb nicht gefunden. Lade die Seite neu.');
      try { await this.#ruf(`contents/${ORDNER}/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ message: `${id.slice(0, -3)}: gelöscht`, sha: n.sha, branch: ZWEIG }) }); }
      catch (e) { if (e.code !== 404) throw e; } // schon woanders gelöscht
      this.#notizen.delete(id);
      return n.text;
    });
  }
  wiederherstellen(id, text) { return this.#nacheinander(() => this.#schreibe(id, text, undefined, `${id.slice(0, -3)}: wiederhergestellt`)); }

  setzeZiel(monat, betrag) {
    return this.#nacheinander(async () => {
      const schreibe = async () => {
        const werte = { ...this.#ziele.werte, [monat]: betrag };
        if (!betrag) delete werte[monat];
        const r = await this.#ruf('contents/ziele.json', {
          method: 'PUT', body: JSON.stringify({ message: `Ziel ${monat}`, content: inB64(JSON.stringify(werte, null, 2) + '\n'), sha: this.#ziele.sha, branch: ZWEIG }),
        });
        this.#ziele = { sha: r.content.sha, werte };
      };
      try { await schreibe(); } catch (e) { if (e.code !== 409) throw e; await this.#ladeZiele(); await schreibe(); }
    });
  }

  anlegen(name, fuelle = t => t) {
    const id = dateiname(name), sauber = id.slice(0, -3);
    if (!id) return Promise.reject(fehler(400, 'Bitte einen Namen eingeben.'));
    return this.#nacheinander(async () => {
      if ([...this.#notizen.keys()].some(k => k.toLowerCase() === id.toLowerCase())) throw fehler(400, 'Diesen Betrieb gibt es schon.');
      await this.#schreibe(id, fuelle(neueNotiz(sauber)), undefined, `${sauber}: angelegt`);
      return id;
    });
  }
}
