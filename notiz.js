// Lesen und Ändern einer Betriebsnotiz (Markdown mit Kopfbereich). Reine Funktionen, siehe notiz.test.mjs
export const STATUS = { gefunden: 'Gefunden', kontaktiert: 'Kontaktiert', angebot: 'Angebot', kunde: 'Kunde', verloren: 'Verloren' };
const FRUEHER = { angefragt: 'kontaktiert', 'gespräch': 'kontaktiert', onboarding: 'kunde' };
const DATUM = ['betreuung_ab', 'betreuung_bis'], ZAHL = ['angebotswert', 'betreuung', 'lead_preis'];
export const FELDER = ['status', 'phase', 'branche', 'ort', 'adresse', 'ansprechperson', 'telefon', 'mobil', 'whatsapp', 'email', 'webseite', 'instagram', 'facebook', 'weitere_kontakte',
  'potenzial', 'quelle', ...ZAHL, ...DATUM, 'fastbill_kunde', 'fastbill_gebucht', 'rechner'];
// Der Weg eines Betriebs. Jede Phase hat ihre eigene Checkliste und gehört zu einer oder zwei Stufen
export const PHASEN = [
  { name: 'Plan festlegen', stufen: ['gefunden'], punkte: ['Betrieb und Webseite angesehen', 'Festgelegt, was wir verbessern', 'Festgelegt, was wir automatisieren', 'Weg zu planbaren Anfragen festgelegt'] },
  { name: 'Webseite nachbauen', stufen: ['gefunden'], punkte: ['Aufbau und Leistungen der alten Seite übernommen', 'Neuen Entwurf gebaut', 'Terminbuchung oder Anfrageformular eingebaut', 'Am Handy und am PC geprüft', 'Entwurf zum Vorzeigen bereit'] },
  { name: 'Kontakt aufnehmen', stufen: ['gefunden'], punkte: ['Brief mit kurzem Website-Check geschickt', 'Vorbeigegangen und vorgestellt', 'Gespräch vereinbart'] },
  { name: 'Gespräch und Angebot', stufen: ['kontaktiert', 'angebot'], punkte: ['Entwurf gezeigt', 'Ziele und Wünsche besprochen', 'Angebot geschickt', 'Nachgefasst', 'Angebot bestätigt'] },
  { name: 'Start und Unterlagen', stufen: ['kunde'], punkte: ['Vertrag zur Datenverarbeitung unterschrieben', 'Logo und Bilder erhalten', 'Texte und Leistungen abgestimmt', 'Zugänge zu Domain und Webseite geklärt'] },
  { name: 'Webseite online bringen', stufen: ['kunde'], punkte: ['Rückmeldung eingearbeitet', 'Impressum und Datenschutz geprüft', 'Freigabe erhalten', 'Webseite online'] },
  { name: 'Automatisierung einrichten', stufen: ['kunde'], punkte: ['Terminbuchung eingerichtet', 'Anfrageformular mit automatischer Antwort eingerichtet', 'Terminerinnerungen eingerichtet', 'Alles einmal durchgetestet'] },
  { name: 'Planbare Anfragen', stufen: ['kunde'], punkte: ['Zugriff auf das Meta-Werbekonto', 'Messung der Anfragen getestet', 'Anzeigen freigegeben', 'Anzeigen gestartet', 'Erste Monatsabrechnung geschickt'] },
];
// Was Dominik anbieten kann, in der Reihenfolge zum Nachverkaufen. Der Name steht in FastBill vor dem Doppelpunkt, daran erkennt das CRM die Leistung wieder.
// „nach“: erst sinnvoll, wenn der Betrieb das andere schon hat. Keine Preise eintragen, dieses Repo ist öffentlich
export const LEISTUNGEN = [
  { name: 'Neue Webseite', icon: 'globe', nutzen: 'Kunden verstehen das Angebot und fragen direkt an' },
  { name: 'Betreuung', icon: 'repeat', nutzen: 'Die Webseite läuft, jeden Monat', nach: 'Neue Webseite' },
  { name: 'Werbevideos', icon: 'clapperboard', nutzen: 'Kunden sehen, was der Betrieb kann' },
  { name: 'Planbare Anfragen', icon: 'megaphone', nutzen: 'Start mit eigener Werbung in der Region' },
  { name: 'Betreuung mit Anzeigen', icon: 'trending-up', nutzen: 'Die Werbung wird jeden Monat verbessert', nach: 'Planbare Anfragen' },
  { name: 'Google-Profil', icon: 'map-pin', nutzen: 'Neue Kunden aus der Umgebung finden ihn leichter' },
  { name: 'Online-Terminbuchung', icon: 'calendar-check', nutzen: 'Kunden buchen rund um die Uhr' },
  { name: 'Automatische Anfragen', icon: 'message-circle', nutzen: 'Jede Anfrage wird sofort beantwortet' },
];
const ENTHAELT = {
  'Komplettpaket': ['Neue Webseite', 'Online-Terminbuchung', 'Automatische Anfragen', 'Google-Profil'],
  'Neukunden-Paket': ['Neue Webseite', 'Werbevideos', 'Planbare Anfragen', 'Google-Profil'],
  'Betreuung mit Anzeigen': ['Betreuung', 'Betreuung mit Anzeigen'],
};
export const ANGEBOTEN = { '': 'Noch offen', angeboten: 'Angeboten', hat: 'Hat er schon', nein: 'Passt nicht' };
const ZIELE = ['Anfragen kommen automatisch rein', 'Planbar neue Kunden jeden Monat', 'Terminkalender immer voll'];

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

// Ohne eigene Checkliste gilt die Vorlage. In der Notiz steht sie erst, wenn dort etwas geändert wird
const mitCheckliste = text => /^## Checkliste/m.test(text) ? text
  : `${text.trimEnd()}\n\n## Checkliste\n${PHASEN.map(p => [`### ${p.name}`, ...p.punkte.map(x => '- [ ] ' + x)].join('\n')).join('\n')}\n`;
const passt = (name, status) => !!PHASEN.find(p => p.name === name)?.stufen.includes(status);

export function lies(text) {
  const { kopf, rumpf } = teile(mitCheckliste(text));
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
  const checkliste = finde('Checkliste', /^(?:### (.+)|- \[([ x])\] (.+))$/, m => { if (m[1]) gruppe = m[1]; return { gruppe, fertig: m[2] === 'x', text: m[3] }; }).filter(p => p.text);
  const phasen = [...new Set([...PHASEN.map(p => p.name), ...checkliste.map(p => p.gruppe)])].map(name => ({ name, punkte: checkliste.filter(p => p.gruppe === name) }));
  if (!phasen.some(p => p.name === felder.phase)) felder.phase = PHASEN.find(p => p.stufen.includes(felder.status))?.name || PHASEN[0].name;
  return {
    ...felder, phasen,
    befund: zeilen('Befund'), verbessern: zeilen('Was wir verbessern'), automatisieren: zeilen('Was wir automatisieren'), verlauf: zeilen('Kontaktverlauf'),
    aufgaben: finde('Aufgaben', /^- \[([ x])\] (?:(\d{4}-\d{2}-\d{2}) )?(.+)$/, m => ({ fertig: m[1] === 'x', datum: m[2] || '', text: m[3] })),
    einnahmen: finde('Einnahmen', /^- (\d{4}-\d{2}-\d{2}): (\d+(?:\.\d{1,2})?) €(?: (.*))?$/, m => ({ datum: m[1], betrag: Number(m[2]), text: m[3] || '' })),
    leistungen: Object.fromEntries(finde('Leistungen', /^- (.+): (angeboten|hat|nein) (\d{4}-\d{2}-\d{2})$/, m => ({ name: m[1], stand: m[2], datum: m[3] })).map(l => [l.name, l])),
    leads: finde('Leads', /^- (\d{4}-\d{2}): (\d+) x (\d+(?:\.\d{1,2})?) €$/, m => ({ monat: m[1], anzahl: Number(m[2]), preis: Number(m[3]) })),
  };
}

// 0171 23, +49 171 23 und 0049 (0)171 23 werden zu 4917123, so verlangt es der WhatsApp-Link
export const international = nr => nr.replace(/\(0\)/g, '').replace(/[^\d+]/g, '').replace(/^(\+|00)/, '#').replace(/^0/, '49').replace('#', '');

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
  if (titel === 'Checkliste') text = mitCheckliste(text);
  const zeilen = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (!bereich(zeilen, titel)) zeilen.push('', '## ' + titel);
  zeilen.splice(bereich(zeilen, titel, gruppe)[1], 0, zeile);
  return zeilen.join('\n') + '\n';
}
// Zeile ersetzen, ohne neue Zeile entfernen. Gesucht wird der Inhalt, nicht die Position
export function ersetze(text, titel, alt, neu) {
  if (titel === 'Checkliste') text = mitCheckliste(text);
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
export const neuerStrich = (text, titel, punkt) => anhaengen(text, titel, `- ${pflicht(punkt, 'Der Punkt ist leer.')}`);
export const hake = (text, titel, zeile, fertig) => ersetze(text, titel, zeile, zeile.replace(/^- \[[ x]\]/, fertig ? '- [x]' : '- [ ]'));
export function neueEinnahme(text, betrag, datum, wofuer) {
  if (!istZahl(String(betrag)) || !Number(betrag)) throw fehler(400, 'Bitte einen Betrag über 0 eingeben.');
  if (!istDatum(datum)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  return anhaengen(text, 'Einnahmen', `- ${datum}: ${betrag} € ${glatt(wofuer)}`.trimEnd());
}
// Bezahlte Rechnung aus FastBill, jede nur einmal. Entfernt Dominik die Einnahme wieder, bleibt sie weg
export function bucheRechnung(text, id, betrag, datum, wofuer) {
  const gebucht = (lies(text).fastbill_gebucht || '').split(' ').filter(Boolean);
  if (gebucht.includes(id)) return text;
  return setze(betrag ? neueEinnahme(text, betrag, datum, wofuer) : text, 'fastbill_gebucht', [...gebucht, id].join(' '));
}
// Der Preis steht mit in der Zeile, damit eine spätere Preisänderung alte Monate nicht verändert
export function setzeLeads(text, monat, anzahl, preis) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monat) || !/^\d{1,5}$/.test(String(anzahl))) throw fehler(400, 'Bitte eine ganze Zahl ab 0 eingeben.');
  const alt = lies(text).leads.find(l => l.monat === monat);
  const neu = `- ${monat}: ${anzahl} x ${Number(preis) || 0} €`;
  return alt ? ersetze(text, 'Leads', alt.zeile, neu) : anhaengen(text, 'Leads', neu);
}
export function setzeLeistung(text, name, stand, datum) {
  if (!LEISTUNGEN.some(l => l.name === name) || !Object.hasOwn(ANGEBOTEN, stand)) throw fehler(400, 'Unbekannte Leistung.');
  if (stand && !istDatum(datum)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  const alt = lies(text).leistungen[name], neu = stand ? `- ${name}: ${stand} ${datum}` : undefined;
  return alt ? ersetze(text, 'Leistungen', alt.zeile, neu) : neu ? anhaengen(text, 'Leistungen', neu) : text;
}
// Positionen aus einem Angebot oder einer Rechnung eintragen, Pakete mit allem, was drin ist. Geht nur vorwärts: was er hat, wird nie wieder „angeboten“
export function merkeLeistungen(text, positionen, stand, datum) {
  const rang = ['nein', 'angeboten', 'hat'];
  for (const name of new Set(positionen.map(p => glatt(p).split(':')[0].trim()).flatMap(p => ENTHAELT[p] || p)))
    if (LEISTUNGEN.some(l => l.name === name) && rang.indexOf(stand) > rang.indexOf(lies(text).leistungen[name]?.stand)) text = setzeLeistung(text, name, stand, datum);
  return text;
}
export const naechsteLeistung = b => LEISTUNGEN.find(l => !b.leistungen[l.name] && (!l.nach || b.leistungen[l.nach]?.stand === 'hat'));
export function setzeStatus(text, status, heute) {
  let t = setze(text, 'status', status);
  const b = lies(t);
  if (status !== 'verloren' && !passt(b.phase, status)) {
    const p = b.phasen.filter(x => passt(x.name, status));
    t = setze(t, 'phase', (p.find(x => x.punkte.some(y => !y.fertig)) || p[0]).name);
  }
  if (status === 'verloren' && b.betreuung_ab && !b.betreuung_bis) t = setze(t, 'betreuung_bis', heute);
  return t;
}

// Anfrage von der Webseite eintragen. Vorhandene Angaben bleiben stehen, dieselbe Anfrage zählt nur einmal
export function trageAnfrageEin(text, a, heute) {
  const eintrag = glatt(`Anfrage über die Webseite: ${a.wunsch}. ${[a.name, a.telefon, a.email].filter(Boolean).join(', ')} (Nr. ${a.id})`);
  if (text.includes(eintrag)) return text;
  const b = lies(text);
  for (const [feld, neu] of [['ansprechperson', a.name], ['telefon', a.telefon], ['email', a.email], ['quelle', 'Webseite']]) if (neu && !b[feld]) text = setze(text, feld, neu);
  if (['gefunden', 'verloren'].includes(b.status)) text = setzeStatus(text, 'kontaktiert', heute);
  return neueAufgabe(protokolliere(text, eintrag, a.tag), `${a.telefon ? 'Zurückrufen' : 'Antworten'}: ${a.name}`, heute);
}

// Eine Phase weiter vorn hebt die Stufe an. Zurückblättern stuft einen Betrieb nie herunter
export function stufeBei(b, phase) {
  const ziel = PHASEN.find(p => p.name === phase)?.stufen[0], rang = Object.keys(STATUS);
  return ziel && b.status !== 'verloren' && rang.indexOf(ziel) > rang.indexOf(b.status) ? ziel : b.status;
}
export function setzePhase(text, phase) {
  const b = lies(text);
  if (!b.phasen.some(p => p.name === phase)) throw fehler(400, 'Unbekannte Phase.');
  return setze(setze(text, 'phase', phase), 'status', stufeBei(b, phase));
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

// Rechner für das Kundengespräch. Die Werte stehen als „einmalig=… monatlich=… “ in einem Feld der Notiz.
// Hier keine echten Preise eintragen, dieses Repo ist öffentlich
export const RECHNER = { einmalig: 0, monatlich: 0, werbung: 0, auftrag: 0, anteil: 30, mehr: 1 };
export const rechnerText = w => Object.keys(RECHNER).map(k => `${k}=${Math.max(0, Number(w[k]) || 0)}`).join(' ');
const rechnerAus = b => Object.fromEntries([...(b?.rechner || '').matchAll(/([a-z]+)=(\d+(?:\.\d+)?)/g)].filter(m => Object.hasOwn(RECHNER, m[1])).map(m => [m[1], Number(m[2])]));
// Ohne eigene Zahlen gelten die Preise aus dem Vorbild, einem anderen Betrieb mit gespeichertem Rechner
export function rechnerWerte(b, vorbild) {
  const { einmalig = 0, monatlich = 0, werbung = 0 } = rechnerAus(vorbild);
  return { ...RECHNER, einmalig: Number(b.angebotswert) || einmalig, monatlich: Number(b.betreuung) || monatlich, werbung, ...rechnerAus(b) };
}
export function rechne({ einmalig, monatlich, werbung, auftrag, anteil, mehr }) {
  const gewinn = Math.round(auftrag * anteil) / 100, laufend = monatlich + werbung, kosten = einmalig + 12 * laufend, imMonat = mehr * gewinn;
  return {
    gewinn, laufend, kosten, umsatz: mehr * auftrag, plus: imMonat, monat: imMonat - laufend, jahr1: 12 * imMonat - kosten, jahr2: 12 * (imMonat - laufend),
    noetig: gewinn ? Math.ceil(kosten / gewinn) : 0, // neue Kunden, bis das erste Jahr bezahlt ist
    monate: Array.from({ length: 12 }, (_, i) => ({ verdient: (i + 1) * imMonat, gezahlt: einmalig + (i + 1) * laufend })),
  };
}

export const neueNotiz = name => `---\ntags: [crm, dk-visuals]\n${FELDER.map(f =>
  f === 'status' ? 'status: gefunden' : f + ':').join('\n')}\n---\n\n# ${name}\n\n## Aufgaben\n\n## Befund (was fehlt oder veraltet ist)\n\n## Was wir verbessern\n\n## Was wir automatisieren\n${ZIELE.map(z => '- ' + z).join('\n')}\n\n## Kontaktverlauf\n`;
