// Lesen und Ändern einer Betriebsnotiz (Markdown mit Kopfbereich). Reine Funktionen, siehe notiz.test.mjs
export const STATUS = { gefunden: 'Gefunden', kontaktiert: 'Kontaktiert', angebot: 'Angebot', kunde: 'Kunde', verloren: 'Verloren' };
const FRUEHER = { angefragt: 'kontaktiert', 'gespräch': 'kontaktiert', onboarding: 'kunde' };
const DATUM = ['betreuung_ab', 'betreuung_bis'], ZAHL = ['angebotswert', 'betreuung', 'lead_preis'];
export const FELDER = ['status', 'branche', 'ort', 'adresse', 'ansprechperson', 'telefon', 'mobil', 'whatsapp', 'email', 'webseite', 'instagram', 'facebook', 'weitere_kontakte',
  'potenzial', 'quelle', ...ZAHL, ...DATUM, 'fastbill_kunde', 'fastbill_gebucht', 'rechner'];
// Was Dominik anbieten kann, in der Reihenfolge zum Nachverkaufen. Der Name steht in FastBill vor dem Doppelpunkt, daran erkennt das CRM die Leistung wieder.
// „geht“: wohin es im Überblick führt. „wie“: Punkte aus den Listen, die dasselbe meinen. „mit“: wird immer zusammen angeboten. „nach“: erst sinnvoll, wenn der Betrieb das andere schon hat. „stufen“: gibt es in mehreren Größen, in FastBill steht die Stufe hinter dem Namen. Keine Preise eintragen, dieses Repo ist öffentlich
export const LEISTUNGEN = [
  { name: 'Neue Webseite', icon: 'globe', mit: 'Google-Profil', nutzen: 'Kunden verstehen das Angebot und fragen direkt an', wie: /^(neue|einfache|überarbeitete)[, ].*webseite/i, geht: { 'Automatische Anfragen': 'schickt Anfragen an', 'Online-Terminbuchung': 'bietet Termine über' } },
  { name: 'Google-Profil', icon: 'map-pin', nutzen: 'Neue Kunden aus der Umgebung finden ihn leichter', geht: { 'Neue Webseite': 'führt auf' } },
  { name: 'Betreuung', icon: 'repeat', nutzen: 'Die Webseite läuft, jeden Monat', nach: 'Neue Webseite', geht: { 'Neue Webseite': 'hält aktuell' } },
  { name: 'Werbevideos', icon: 'clapperboard', nutzen: 'Kunden sehen, was der Betrieb kann', geht: { 'Planbare Anfragen': 'laufen in' } },
  { name: 'Planbare Anfragen', icon: 'megaphone', nutzen: 'Start mit eigener Werbung in der Region', geht: { 'Neue Webseite': 'bringt Besucher auf' } },
  { name: 'Betreuung mit Anzeigen', icon: 'trending-up', nutzen: 'Die Werbung wird jeden Monat verbessert', nach: 'Planbare Anfragen', geht: { 'Planbare Anfragen': 'verbessert' } },
  { name: 'Betreuung Social Media', icon: 'thumbs-up', nutzen: 'Jeden Monat neue Videos auf Instagram und Facebook', nach: 'Planbare Anfragen', stufen: ['Start', 'Mix', 'Premium'], geht: { 'Planbare Anfragen': 'liefert Videos für' } },
  { name: 'Online-Terminbuchung', icon: 'calendar-check', nutzen: 'Kunden buchen rund um die Uhr', wie: /^(online-)?terminbuchung/i },
  { name: 'Automatische Anfragen', icon: 'message-circle', nutzen: 'Jede Anfrage wird sofort beantwortet', geht: { 'Online-Terminbuchung': 'schickt Link zu' } },
  { name: 'Imagefilm', icon: 'film', nutzen: 'Zeigt den Betrieb in ein bis zwei Minuten', geht: { 'Neue Webseite': 'läuft auf' } },
];
const ENTHAELT = {
  'Komplettpaket': ['Neue Webseite', 'Online-Terminbuchung', 'Automatische Anfragen', 'Google-Profil'],
  'Neukunden-Paket': ['Neue Webseite', 'Werbevideos', 'Planbare Anfragen', 'Google-Profil'],
  'Betreuung mit Anzeigen': ['Betreuung', 'Betreuung mit Anzeigen'],
  ...Object.fromEntries(LEISTUNGEN.flatMap(l => (l.stufen || []).map(s => [`${l.name} ${s}`, [l.name]]))),
};
export const ANGEBOTEN = { '': 'Noch offen', arbeit: 'In Arbeit', angeboten: 'Angeboten', hat: 'Hat er schon', nein: 'Passt nicht' };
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
  return {
    ...felder,
    befund: zeilen('Befund'), verbessern: zeilen('Was wir verbessern'), automatisieren: zeilen('Was wir automatisieren'), verlauf: zeilen('Kontaktverlauf'),
    einnahmen: finde('Einnahmen', /^- (\d{4}-\d{2}-\d{2}): (\d+(?:\.\d{1,2})?) €(?: (.*))?$/, m => ({ datum: m[1], betrag: Number(m[2]), text: m[3] || '' })),
    leistungen: Object.fromEntries(finde('Leistungen', /^- (.+): (arbeit|angeboten|hat|nein) (\d{4}-\d{2}-\d{2})$/, m => ({ name: m[1], stand: m[2], datum: m[3] })).map(l => [l.name, l])),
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

// Bereich eines Abschnitts ohne Leerzeilen am Ende
function bereich(zeilen, titel) {
  let start = zeilen.findIndex(z => z.startsWith('## ' + titel));
  if (start < 0) return null;
  let ende = zeilen.findIndex((z, i) => i > start && z.startsWith('## '));
  if (ende < 0) ende = zeilen.length;
  while (ende > start + 1 && !zeilen[ende - 1].trim()) ende--;
  return [start, ende];
}
export function anhaengen(text, titel, zeile) {
  const zeilen = text.replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (!bereich(zeilen, titel)) zeilen.push('', '## ' + titel);
  zeilen.splice(bereich(zeilen, titel)[1], 0, zeile);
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
export const neuerStrich = (text, titel, punkt) => anhaengen(text, titel, `- ${pflicht(punkt, 'Der Punkt ist leer.')}`);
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
  const rang = ['nein', 'arbeit', 'angeboten', 'hat'];
  for (const name of new Set(positionen.map(p => glatt(p).split(':')[0].trim()).flatMap(p => ENTHAELT[p] || p)))
    if (LEISTUNGEN.some(l => l.name === name) && rang.indexOf(stand) > rang.indexOf(lies(text).leistungen[name]?.stand)) text = setzeLeistung(text, name, stand, datum);
  return text;
}
// Was immer zusammen angeboten wird, gilt in beide Richtungen. Leer, sobald der Betrieb das andere schon hat oder es nicht passt
export function zusammenMit(b, name) {
  const x = LEISTUNGEN.find(l => l.name === name)?.mit || LEISTUNGEN.find(l => l.mit === name)?.name;
  return x && ![name, x].some(l => ['hat', 'nein'].includes(b.leistungen[l]?.stand)) ? x : '';
}
// Link zum neuesten Webseiten-Entwurf aus dem Verlauf, leer ohne Entwurf
export const entwurfVon = b => (b.verlauf || []).map(z => /Entwurf .*?online gestellt: (https:\/\/\S+)/.exec(z)?.[1]).filter(Boolean).at(-1) || '';
// Wohin Dominik für eine Leistung muss. Was zum Betrieb gehört, öffnet direkt dessen Seite, sonst das Werkzeug
export function wohin(b, name, konto = '') {
  const u = encodeURIComponent, url = s => /^https?:\/\//i.test(s || '') ? s : '', als = '?authuser=' + u(konto);
  const entwurf = entwurfVon(b), web = url(b.webseite), suche = u([b.name, b.adresse || b.ort].filter(Boolean).join(', '));
  const werbung = ['Werbeanzeigenmanager', 'https://adsmanager.facebook.com/adsmanager/manage/campaigns'];
  return ({
    'Neue Webseite': [entwurf && ['Entwurf ansehen', entwurf], web && ['Jetzige Webseite', web], !entwurf && !web && ['Bei Google suchen', 'https://www.google.com/search?q=' + suche]],
    'Google-Profil': [['Profil ansehen', 'https://www.google.com/maps/search/?api=1&query=' + suche], ['Profile verwalten', 'https://business.google.com/locations' + als]],
    'Betreuung': [['Webseite prüfen', 'https://pagespeed.web.dev/' + (web || entwurf ? 'analysis?url=' + u(web || entwurf) : '')]],
    'Werbevideos': [['Beispiele aus der Branche', 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=DE&search_type=keyword_unordered&q=' + u((b.branche || 'Handwerk').split(/[,/(&]/)[0].trim())]],
    'Planbare Anfragen': [werbung],
    'Betreuung mit Anzeigen': [werbung, ['Meta Business Suite', 'https://business.facebook.com/latest/home']],
    'Betreuung Social Media': [['Meta Business Suite', 'https://business.facebook.com/latest/home']],
    'Imagefilm': [['Beispiele ansehen', 'https://www.youtube.com/results?search_query=' + u('Imagefilm ' + (b.branche || 'Handwerk').split(/[,/(&]/)[0].trim())]],
    'Online-Terminbuchung': [['Calendly', 'https://calendly.com/app/scheduling/meeting_types']],
    'Automatische Anfragen': [['Google Apps Script', 'https://script.google.com/home' + als]],
  }[name] || []).filter(Boolean);
}
export const naechsteLeistung = b => LEISTUNGEN.find(l => ['', 'arbeit'].includes(b.leistungen[l.name]?.stand || '') && (!l.nach || b.leistungen[l.nach]?.stand === 'hat'));

// Überblick je Betrieb: alle Leistungen und eigenen Punkte als Karten mit Stand und Verbindungen
export const SPALTEN = [
  { name: 'Webseite', icon: 'globe', hat: ['Neue Webseite', 'Betreuung'] },
  { name: 'Werbung und Google', icon: 'megaphone', hat: ['Google-Profil', 'Werbevideos', 'Imagefilm', 'Planbare Anfragen', 'Betreuung mit Anzeigen', 'Betreuung Social Media'] },
  { name: 'Anfragen', icon: 'message-circle', hat: ['Automatische Anfragen'] },
  { name: 'Termine', icon: 'calendar-check', hat: ['Online-Terminbuchung'] },
];
// Ein Punkt aus „Was wir verbessern“ oder „Was wir automatisieren“, eingebaut als „- [x] 2027-01-31 Text“
export function punkt(zeile) {
  const m = /^\s*- (?:\[x\] (\d{4}-\d{2}-\d{2}) )?(.*)$/.exec(zeile);
  return { text: m ? m[2] : zeile, datum: m?.[1] || '', stand: m?.[1] ? 'hat' : '' };
}
export function ueberblick(b) {
  const punkte = [['Was wir verbessern', b.verbessern], ['Was wir automatisieren', b.automatisieren]].flatMap(([titel, l]) => l.map(zeile => ({ titel, zeile, ...punkt(zeile) })));
  const meint = (l, p) => p.text === l.name || l.wie?.test(p.text);
  const karten = LEISTUNGEN.map(l => ({ name: l.name, icon: l.icon, text: punkte.find(p => meint(l, p) && p.text !== l.name)?.text || l.nutzen, geht: l.geht, stand: '', datum: '', ...b.leistungen[l.name],
    spalte: SPALTEN.find(s => s.hat.includes(l.name)).name, art: ['Anfragen', 'Termine'].includes(SPALTEN.find(s => s.hat.includes(l.name)).name) ? 'automatisiert' : 'verbessert' }));
  for (const p of punkte) {
    if (ZIELE.includes(p.text) || LEISTUNGEN.some(l => meint(l, p)) || karten.some(k => k.name === p.text)) continue;
    const auto = p.titel === 'Was wir automatisieren', termin = auto && /termin|erinner/i.test(p.text);
    karten.push({ ...p, name: p.text, text: '', icon: auto ? 'zap' : 'sparkles', art: auto ? 'automatisiert' : 'verbessert', spalte: termin ? 'Termine' : auto ? 'Anfragen' : 'Webseite', geht: termin ? { 'Online-Terminbuchung': 'gehört zu' } : { 'Neue Webseite': 'gehört zu' } });
  }
  return karten;
}
// Preise aus der Leistungsliste in FastBill. Alles, was mit „Betreuung“ beginnt, ist ein Retainer, der Rest kostet einmalig
export function preise(artikel) {
  const liste = Object.fromEntries(artikel.map(a => [glatt(a.TITLE).split(':')[0].trim(), Number(a.UNIT_PRICE)]).filter(([, p]) => p > 0));
  return name => {
    const retainer = /^betreuung/i.test(name) ? name : LEISTUNGEN.find(l => l.nach === name)?.name;
    const stufen = LEISTUNGEN.find(l => l.name === name)?.stufen?.map(s => [s, liste[`${name} ${s}`]]).filter(([, p]) => p);
    return { ...(stufen && { stufen }), einmalig: retainer === name ? 0 : liste[name] || 0, retainer: liste[retainer] || 0, danach: retainer === name ? '' : retainer || '' };
  };
}
// Stand einer Karte setzen. Eingebautes steht danach mit Datum im Verlauf, beim Zurücknehmen verschwindet der Eintrag wieder
export function baueEin(text, name, stand, datum) {
  const k = ueberblick(lies(text)).find(k => k.name === name), eintrag = 'Eingebaut: ' + name;
  if (!k) throw fehler(400, 'Der Eintrag wurde inzwischen woanders geändert. Lade die Seite neu.');
  if (k.stand === stand) return text;
  if (k.titel) text = ersetze(text, k.titel, k.zeile, stand === 'hat' ? `- [x] ${datum} ${name}` : '- ' + name);
  else text = stand === 'hat' ? merkeLeistungen(text, [name], stand, datum) : setzeLeistung(text, name, stand, datum);
  if (stand === 'hat') return protokolliere(text, eintrag, datum);
  const alt = `- ${k.datum}: ${eintrag}`;
  return k.stand === 'hat' && lies(text).verlauf.includes(alt) ? ersetze(text, 'Kontaktverlauf', alt) : text;
}
// Zurück auf den Stand von vorher (b), auch bei Leistungen, die eine andere mitbringen
export const nimmZurueck = (text, b, name) => (ENTHAELT[name] || [name]).reduce((t, x) => { const k = ueberblick(b).find(k => k.name === x); return baueEin(t, x, k.stand, k.datum); }, text);
export function setzeStatus(text, status, heute) {
  const t = setze(text, 'status', status), b = lies(t);
  return status === 'verloren' && b.betreuung_ab && !b.betreuung_bis ? setze(t, 'betreuung_bis', heute) : t;
}

// Anfrage von der Webseite eintragen. Vorhandene Angaben bleiben stehen, dieselbe Anfrage zählt nur einmal
export function trageAnfrageEin(text, a, heute) {
  const eintrag = glatt(`Anfrage über die Webseite: ${a.wunsch}. ${[a.name, a.telefon, a.email].filter(Boolean).join(', ')} (Nr. ${a.id})`);
  if (text.includes(eintrag)) return text;
  const b = lies(text);
  for (const [feld, neu] of [['ansprechperson', a.name], ['telefon', a.telefon], ['email', a.email], ['quelle', 'Webseite']]) if (neu && !b[feld]) text = setze(text, feld, neu);
  if (['gefunden', 'verloren'].includes(b.status)) text = setzeStatus(text, 'kontaktiert', heute);
  return protokolliere(text, eintrag, a.tag);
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
  f === 'status' ? 'status: gefunden' : f + ':').join('\n')}\n---\n\n# ${name}\n\n## Befund (was fehlt oder veraltet ist)\n\n## Was wir verbessern\n\n## Was wir automatisieren\n${ZIELE.map(z => '- ' + z).join('\n')}\n\n## Kontaktverlauf\n`;
