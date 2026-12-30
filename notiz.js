// Lesen und Ändern einer Betriebsnotiz (Markdown mit Kopfbereich). Reine Funktionen, siehe notiz.test.mjs
export const STATUS = ['gefunden', 'angefragt', 'kontaktiert', 'gespräch', 'angebot', 'onboarding', 'kunde', 'verloren'];
export const FELDER = ['status', 'branche', 'ort', 'adresse', 'ansprechperson', 'telefon', 'email', 'webseite',
  'potenzial', 'naechster_schritt', 'faellig', 'angebotswert', 'quelle'];

const fehler = (code, text) => Object.assign(new Error(text), { code });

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
  const abschnitte = [];
  for (const z of rumpf.split('\n')) {
    if (z.startsWith('## ')) abschnitte.push({ titel: z.slice(3).trim(), text: '' });
    else if (abschnitte.length) abschnitte.at(-1).text += z + '\n';
  }
  return { ...felder, abschnitte: abschnitte.map(a => ({ ...a, text: a.text.trim() })) };
}

export function setze(text, feld, neu) {
  if (!FELDER.includes(feld)) throw fehler(400, 'Unbekanntes Feld.');
  neu = String(neu ?? '').replace(/\s+/g, ' ').trim();
  if (feld === 'status' && !STATUS.includes(neu)) throw fehler(400, 'Unbekannter Status.');
  if (feld === 'potenzial' && neu && !/^[1-5]$/.test(neu)) throw fehler(400, 'Potenzial geht von 1 bis 5.');
  if (feld === 'faellig' && neu && !/^\d{4}-\d{2}-\d{2}$/.test(neu)) throw fehler(400, 'Bitte ein gültiges Datum wählen.');
  if (feld === 'angebotswert' && neu && !/^\d+(\.\d{1,2})?$/.test(neu)) throw fehler(400, 'Der Angebotswert muss eine Zahl sein.');
  const { kopf, rumpf } = teile(text);
  const roh = ['status', 'potenzial', 'faellig', 'angebotswert'].includes(feld);
  const zeile = `${feld}:${neu ? ' ' + (roh ? neu : JSON.stringify(neu)) : ''}`;
  const i = kopf.findIndex(z => z.startsWith(feld + ':'));
  if (i < 0) kopf.push(zeile); else kopf[i] = zeile;
  return `---\n${kopf.join('\n')}\n---\n${rumpf}`;
}

export function protokolliere(text, eintrag, datum) {
  eintrag = String(eintrag ?? '').replace(/\s+/g, ' ').trim();
  if (!eintrag) throw fehler(400, 'Der Eintrag ist leer.');
  const zeilen = text.replace(/\r\n/g, '\n').split('\n');
  let start = zeilen.indexOf('## Kontaktverlauf');
  if (start < 0) { zeilen.push('', '## Kontaktverlauf'); start = zeilen.length - 1; }
  let ende = zeilen.findIndex((z, i) => i > start && z.startsWith('## '));
  if (ende < 0) ende = zeilen.length;
  while (ende > start + 1 && !zeilen[ende - 1].trim()) ende--;
  zeilen.splice(ende, 0, `- ${datum}: ${eintrag}`);
  return zeilen.join('\n');
}

export const neueNotiz = name => `---\ntags: [crm, dk-visuals]\n${FELDER.map(f =>
  f === 'status' ? 'status: gefunden' : f + ':').join('\n')}\n---\n\n# ${name}\n\n## Befund (was fehlt oder veraltet ist)\n\n## Was wir anbieten könnten\n\n## Kontaktverlauf\n\n## Projekt (ab Onboarding)\n- Leistungen:\n- Zugänge: liegen nicht im Vault\n- Termine:\n- Angebote und Rechnungen (Lexware-Nummer):\n`;
