// Lesen und Ändern einer Betriebsnotiz (Markdown mit Kopfbereich). Reine Funktionen, siehe notiz.test.mjs
export const STATUS = { gefunden: 'Gefunden', kontaktiert: 'Kontaktiert', angebot: 'Angebot', kunde: 'Kunde', verloren: 'Verloren' };
const FRUEHER = { angefragt: 'kontaktiert', 'gespräch': 'kontaktiert', onboarding: 'kunde' };
const DATUM = ['betreuung_ab', 'betreuung_bis'], ZAHL = ['angebotswert', 'betreuung', 'lead_preis'];
export const FELDER = ['status', 'branche', 'ort', 'adresse', 'ansprechperson', 'telefon', 'email', 'webseite',
  'potenzial', 'quelle', ...ZAHL, ...DATUM];
export const CHECKLISTE = {
  'Start und Unterlagen': ['Angebot bestätigt', 'Vertrag zur Datenverarbeitung unterschrieben', 'Logo und Bilder erhalten', 'Texte und Leistungen erhalten', 'Zugänge zu Domain und Webseite geklärt'],
  'Webseite': ['Entwurf gezeigt', 'Rückmeldung eingearbeitet', 'Impressum und Datenschutz geprüft', 'Freigabe erhalten', 'Webseite online'],
  'Termine und Automatik': ['Terminbuchung eingerichtet', 'Anfrageformular eingerichtet', 'Bestätigungen und Erinnerungen eingerichtet', 'Alles einmal durchgetestet'],
  'Werbung und Leads': ['Zugriff auf das Meta-Werbekonto', 'Messung der Anfragen getestet', 'Anzeigen freigegeben', 'Anzeigen gestartet', 'Erste Monatsabrechnung geschickt'],
};

const fehler = (code, text) => Object.assign(new Error(text), { code });
const glatt = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const istDatum = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const istZahl = s => /^\d{1,9}(\.\d{1,2})?$/.test(s);

function teile(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw fehler(422, 'Die Notiz hat keinen lesbaren Kopfbereich.');
  return { kopf: m[1].split(/\r?\n/), rumpf: m[2].replace(/\r\n/g, '\n') };
}
function wert(roh) {
  const s = roh.trim();
  if (s.startsWith('"')) { try { return JSON.parse(s); } catch { return s.replace(/^"|"$/g, ''); } }
  return s.replace(/^'(.*)'$/, '$1');
}

export function lies(text) {
  const { kopf, rumpf } = teile(text);
  const felder = {};
  for (const z of kopf) {
    const m = /^([a-z_]+):(.*)$/.exec(z);
    if (m && FELDER.includes(m[1])) felder[m[1]] = wert(m[2]).normalize('NFC');
  }
  felder.status = FRUEHER[felder.status] || felder.status;
  if (!(felder.status in STATUS)) felder.status = 'gefunden';
  const abschnitte = {};
  let titel;
  for (const z of rumpf.split('\n')) {
    if (z.startsWith('## ')) abschnitte[titel = z.slice(3).trim()] = [];
    else if (titel && z.trim()) abschnitte[titel].push(z);
  }
  const zeilen = t => abschnitte[Object.keys(abschnitte).find(k => k.startsWith(t))] || [];
  const finde = (t, muster, bau) => zeilen(t).flatMap(z => { const m = muster.exec(z); return m ? [{ zeile: z, ...bau(m) }] : []; });
  let gruppe = '';
  return {
    ...felder,
    befund: zeilen('Befund'), ideen: zeilen('Was wir'), verlauf: zeilen('Kontaktverlauf'),
    aufgaben: finde('Aufgaben', /^- \[([ x])\] (?:(\d{4}-\d{2}-\d{2}) )?(.+)$/, m => ({ fertig: m[1] === 'x', datum: m[2] || '', text: m[3] })),
    checkliste: finde('Checkliste', /^(?:### (.+)|- \[([ x])\] (.+))$/, m => { if (m[1]) gruppe = m[1]; return { gruppe, fertig: m[2] === 'x', text: m[3] }; }).filter(p => p.text),
    einnahmen: finde('Einnahmen', /^- (\d{4}-\d{2}-\d{2}): (\d+(?:\.\d{1,2})?) €(?: (.*))?$/, m => ({ datum: m[1], betrag: Number(m[2]), text: m[3] || '' })),
    leads: finde('Leads', /^- (\d{4}-\d{2}): (\d+) x (\d+(?:\.\d{1,2})?) €$/, m => ({ monat: m[1], anzahl: Number(m[2]), preis: Number(m[3]) })),
  };
}

export function setze(text, feld, neu) {
  if (!FELDER.includes(feld)) throw fehler(400, 'Unbekanntes Feld.');
  neu = glatt(neu);
  if (feld === 'status' && !Object.hasOwn(STATUS, neu)) throw fehler(400, 'Unbekannter Status.');
  if (feld === 'potenzial' && neu && !/^[1-5]$/.test(neu)) throw fehler(400, 'Potenzial geht von 1 bis 5.');
  if (DATUM.includes(feld) && neu && !istDatum(neu)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  if (ZAHL.includes(feld) && neu && !istZahl(neu)) throw fehler(400, 'Bitte einen Betrag ab 0 eingeben, höchstens zwei Nachkommastellen.');
  const { kopf, rumpf } = teile(text);
  const roh = ['status', 'potenzial', ...DATUM, ...ZAHL].includes(feld);
  const zeile = `${feld}:${neu ? ' ' + (roh ? neu : JSON.stringify(neu)) : ''}`;
  const i = kopf.findIndex(z => z.startsWith(feld + ':'));
  if (i < 0) kopf.push(zeile); else kopf[i] = zeile;
  return `---\n${kopf.join('\n')}\n---\n${rumpf}`;
}

// Bereich eines Abschnitts (oder einer Gruppe darin) ohne Leerzeilen am Ende
function bereich(zeilen, titel, gruppe) {
  let start = zeilen.findIndex(z => z.startsWith('## ' + titel));
  if (start < 0) return null;
  let ende = zeilen.findIndex((z, i) => i > start && z.startsWith('## '));
  if (ende < 0) ende = zeilen.length;
  if (gruppe) {
    const g = zeilen.findIndex((z, i) => i > start && i < ende && z === '### ' + gruppe);
    if (g >= 0) { start = g; const n = zeilen.findIndex((z, i) => i > g && i < ende && z.startsWith('### ')); if (n >= 0) ende = n; }
  }
  while (ende > start + 1 && !zeilen[ende - 1].trim()) ende--;
  return [start, ende];
}
export function anhaengen(text, titel, zeile, gruppe) {
  const zeilen = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (!bereich(zeilen, titel)) zeilen.push('', '## ' + titel);
  zeilen.splice(bereich(zeilen, titel, gruppe)[1], 0, zeile);
  return zeilen.join('\n') + '\n';
}
// Zeile ersetzen, ohne neue Zeile entfernen. Gesucht wird der Inhalt, nicht die Position
export function ersetze(text, titel, alt, neu) {
  const zeilen = text.replace(/\r\n/g, '\n').split('\n');
  const [start, ende] = bereich(zeilen, titel) || [0, 0];
  const i = zeilen.findIndex((z, i) => i > start && i < ende && z === alt);
  if (i < 0) throw fehler(400, 'Der Eintrag wurde inzwischen woanders geändert. Lade die Seite neu.');
  zeilen.splice(i, 1, ...(neu === undefined ? [] : [neu]));
  return zeilen.join('\n');
}
const pflicht = (s, meldung) => { s = glatt(s); if (!s) throw fehler(400, meldung); return s; };

export const protokolliere = (text, eintrag, datum) => anhaengen(text, 'Kontaktverlauf', `- ${datum}: ${pflicht(eintrag, 'Der Eintrag ist leer.')}`);
export function neueAufgabe(text, aufgabe, datum) {
  if (datum && !istDatum(datum)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  return anhaengen(text, 'Aufgaben', `- [ ] ${datum ? datum + ' ' : ''}${pflicht(aufgabe, 'Die Aufgabe ist leer.')}`);
}
export const neuerPunkt = (text, punkt, gruppe) => anhaengen(text, 'Checkliste', `- [ ] ${pflicht(punkt, 'Der Punkt ist leer.')}`, gruppe);
export const hake = (text, titel, zeile, fertig) => ersetze(text, titel, zeile, zeile.replace(/^- \[[ x]\]/, fertig ? '- [x]' : '- [ ]'));
export function neueEinnahme(text, betrag, datum, wofuer) {
  if (!istZahl(String(betrag)) || !Number(betrag)) throw fehler(400, 'Bitte einen Betrag über 0 eingeben.');
  if (!istDatum(datum)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  return anhaengen(text, 'Einnahmen', `- ${datum}: ${betrag} € ${glatt(wofuer)}`.trimEnd());
}
// Der Preis steht mit in der Zeile, damit eine spätere Preisänderung alte Monate nicht verändert
export function setzeLeads(text, monat, anzahl, preis) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monat) || !/^\d{1,5}$/.test(String(anzahl))) throw fehler(400, 'Bitte eine ganze Zahl ab 0 eingeben.');
  const alt = lies(text).leads.find(l => l.monat === monat);
  const neu = `- ${monat}: ${anzahl} x ${Number(preis) || 0} €`;
  return alt ? ersetze(text, 'Leads', alt.zeile, neu) : anhaengen(text, 'Leads', neu);
}
export function setzeStatus(text, status, heute) {
  let t = setze(text, 'status', status);
  const b = lies(t);
  if (status === 'kunde' && !bereich(t.split('\n'), 'Checkliste'))
    for (const [gruppe, punkte] of Object.entries(CHECKLISTE)) {
      t = anhaengen(t, 'Checkliste', '### ' + gruppe);
      for (const p of punkte) t = neuerPunkt(t, p, gruppe);
    }
  if (status === 'verloren' && b.betreuung_ab && !b.betreuung_bis) t = setze(t, 'betreuung_bis', heute);
  return t;
}

export const betreutIm = (b, monat) => Number(b.betreuung) && b.betreuung_ab && b.betreuung_ab.slice(0, 7) <= monat && (!b.betreuung_bis || b.betreuung_bis.slice(0, 7) >= monat) ? Number(b.betreuung) : 0;
export function einnahmenIm(betriebe, monat) {
  const s = { umsetzung: 0, betreuung: 0, leads: 0 };
  for (const b of betriebe) {
    for (const e of b.einnahmen) if (e.datum.startsWith(monat)) s.umsetzung += e.betrag;
    for (const l of b.leads) if (l.monat === monat) s.leads += l.anzahl * l.preis;
    s.betreuung += betreutIm(b, monat);
  }
  return { ...s, summe: s.umsetzung + s.betreuung + s.leads };
}

export const neueNotiz = name => `---\ntags: [crm, dk-visuals]\n${FELDER.map(f =>
  f === 'status' ? 'status: gefunden' : f + ':').join('\n')}\n---\n\n# ${name}\n\n## Aufgaben\n\n## Befund (was fehlt oder veraltet ist)\n\n## Was wir anbieten könnten\n\n## Kontaktverlauf\n`;
