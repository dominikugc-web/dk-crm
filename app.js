import { lies } from './notiz.js';
import { Speicher } from './speicher.js';
import * as konto from './konto.js?v=4';

const STATUS = { gefunden: 'Gefunden', angefragt: 'Angefragt', kontaktiert: 'Kontaktiert', 'gespräch': 'Gespräch', angebot: 'Angebot', onboarding: 'Onboarding', kunde: 'Kunde', verloren: 'Verloren' };
const DATEN = { ansprechperson: 'Ansprechperson', telefon: 'Telefon', email: 'E-Mail', webseite: 'Webseite', branche: 'Branche', ort: 'Ort', adresse: 'Adresse', quelle: 'Quelle' };
const $ = id => document.getElementById(id);
let betriebe = [], filter = '', offen = null;

// Kleiner Baukasten: Text wird immer als Text gesetzt, nie als HTML
function el(tag, eig = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kinder.filter(k => k != null && k !== ''));
  return e;
}
const heute = () => new Date().toLocaleDateString('sv-SE');
const datum = s => s.split('-').reverse().join('.');
const euro = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

let uhr;
function melde(text, schlecht = false) {
  $('meldung').textContent = text; $('meldung').className = schlecht ? 'schlecht' : ''; $('meldung').hidden = false;
  clearTimeout(uhr); if (text.endsWith('…')) return; uhr = setTimeout(() => $('meldung').hidden = true, schlecht ? 7000 : 1800);
}
let speicher = null, offeneSpeicherungen = 0;
async function laden(karteAuch = true) {
  document.body.classList.toggle('laedt', !betriebe.length);
  try { await speicher.laden(); uebernehmen(karteAuch); }
  finally { document.body.classList.remove('laedt'); }
}
function uebernehmen(karteAuch) {
  betriebe = speicher.liste().map(({ id, text }) => {
    const basis = { id, name: id.slice(0, -3).normalize('NFC') };
    try { return { ...basis, ...lies(text) }; } catch (e) { return { ...basis, status: 'gefunden', abschnitte: [], fehler: e.message }; }
  });
  if (!betriebe.some(b => b.id === offen)) offen = null;
  zeichne(karteAuch);
}
function stoerung(e) {
  if (e.code === 'anmeldung') abmelden(e.message);
  else if (e.code === 401 || e.code === 403 || e.code === 404) frageSchluessel(e.message);
  else melde(e.message, true);
}
async function sichern(daten, karteAuch = false) {
  const id = offen;
  offeneSpeicherungen++; melde('Speichert …');
  try { await speicher.aendern(id, daten); uebernehmen(karteAuch && offen === id); melde('Gespeichert'); return true; }
  catch (e) { stoerung(e); return false; }
  finally { offeneSpeicherungen--; }
}

function sichtbar() {
  const q = $('suche').value.trim().toLowerCase();
  const rang = b => b.faellig && b.faellig <= heute() && b.status !== 'verloren' ? 0 : 1;
  return betriebe
    .filter(b => (!filter || b.status === filter) && (!q || [b.name, b.ort, b.branche, b.ansprechperson].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => rang(a) - rang(b) || (b.potenzial || 0) - (a.potenzial || 0) || a.name.localeCompare(b.name, 'de'));
}

function zeichne(karteAuch) {
  const faellig = betriebe.filter(b => b.faellig && b.faellig <= heute() && b.status !== 'verloren').length;
  const wert = betriebe.filter(b => b.status === 'angebot').reduce((s, b) => s + Number(b.angebotswert || 0), 0);
  $('stand').textContent = `${betriebe.length} Betriebe, ${faellig ? faellig + ' heute fällig' : 'nichts fällig'}${wert ? ', offene Angebote ' + euro(wert) : ''}`;

  $('zollstock').replaceChildren(...[['', 'Alle'], ...Object.entries(STATUS)].map(([k, t]) =>
    el('button', { type: 'button', className: 'latte', 'aria-pressed': String(filter === k), onclick: () => { filter = k; $('flaeche').classList.remove('offen'); zeichne(false); $('zollstock').querySelector('[aria-pressed=true]').focus(); } },
      el('b', {}, String(k ? betriebe.filter(b => b.status === k).length : betriebe.length)), el('span', {}, t))));

  const s = sichtbar();
  $('liste').replaceChildren(...(s.length ? s.map(zeile) : [el('li', { className: 'leer' },
    $('suche').value ? 'Kein Betrieb passt zur Suche.' : 'Hier ist noch kein Betrieb. Ändere bei einem Betrieb den Status, dann erscheint er hier.')]));
  if (karteAuch) karte();
}

function zeile(b) {
  const p = Number(b.potenzial || 0);
  const spaet = b.faellig && b.faellig <= heute();
  return el('li', {}, el('button', { type: 'button', className: 'zeile', 'aria-current': String(b.id === offen), onclick: () => oeffne(b.id) },
    el('strong', {}, b.name),
    el('span', { className: 'punkte', role: 'img', 'aria-label': `Potenzial ${p} von 5`, title: `Potenzial ${p} von 5` }, ...[1, 2, 3, 4, 5].map(n => el('i', { className: n <= p ? 'an' : '' }))),
    el('small', {}, [b.branche, b.ort].filter(Boolean).join(', ')),
    el('small', { className: spaet ? 'spaet' : '' }, b.faellig ? datum(b.faellig) : STATUS[b.status] || b.status)));
}
function oeffne(id) {
  offen = id; zeichne(true); $('flaeche').classList.add('offen'); $('karte').scrollTop = 0;
  $('liste').querySelector('[aria-current=true]')?.focus({ preventScroll: true });
}

function feld(b, name, titel, eig = {}) {
  const { klasse = '', ...rest } = eig;
  return el('label', { className: klasse }, titel, el('input', { value: b[name] || '', ...rest, onchange: e => sichern({ feld: name, wert: e.target.value }, name in DATEN) }));
}
function text(t) {
  if (!t) return [el('p', { className: 'nichts' }, 'Noch nichts eingetragen.')];
  return [el('ul', {}, ...t.split('\n').filter(z => z.trim()).map(z => el('li', {}, z.replace(/^\s*- /, '').replace(/^(\d{4}-\d{2}-\d{2}):/, (_, d) => datum(d) + ':'))))];
}

function karte() {
  const b = betriebe.find(x => x.id === offen);
  if (!b) return $('karte').replaceChildren(el('p', { className: 'nichts' }, 'Wähle links einen Betrieb aus.'));
  const web = /^https?:\/\//i.test(b.webseite || '') ? b.webseite : '';
  const extern = { target: '_blank', rel: 'noopener noreferrer' };
  const abschnitt = t => b.abschnitte.find(a => a.titel.startsWith(t))?.text || '';
  const status = el('select', { onchange: e => sichern({ feld: 'status', wert: e.target.value }) }, ...Object.entries(STATUS).map(([k, t]) => el('option', { value: k }, t)));
  status.value = b.status;
  const notiz = el('input', { name: 'eintrag', maxLength: 500, required: true, autocomplete: 'off' });

  $('karte').replaceChildren(...[
    el('button', { type: 'button', className: 'knopf leise zurueck', onclick: () => $('flaeche').classList.remove('offen') }, 'Zurück zur Liste'),
    el('h2', {}, b.name),
    el('p', { className: 'unter' }, [b.branche, b.ort, b.ansprechperson].filter(Boolean).join(', ')),
    b.fehler ? el('p', {}, b.fehler) : null,
    el('div', { className: 'kontakt' }, ...[
      b.telefon && el('a', { href: 'tel:' + b.telefon.replace(/[^\d+]/g, '') }, b.telefon),
      b.email && el('a', { href: 'mailto:' + b.email }, b.email),
      web ? el('a', { href: web, ...extern }, web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : el('span', {}, 'Keine Webseite eingetragen'),
      b.adresse && el('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.name + ', ' + b.adresse), ...extern }, b.adresse)]),
    el('div', { className: 'form arbeit' },
      el('label', {}, 'Status', status),
      el('fieldset', {}, el('legend', {}, 'Potenzial'), el('div', { className: 'stufen' }, ...[1, 2, 3, 4, 5].map(n => el('label', {},
        el('input', { type: 'radio', name: 'potenzial', value: String(n), checked: Number(b.potenzial) === n, onchange: () => sichern({ feld: 'potenzial', wert: n }) }), el('span', {}, String(n)))))),
      feld(b, 'angebotswert', 'Angebotswert in €', { type: 'number', min: 0, step: 'any' }),
      feld(b, 'naechster_schritt', 'Nächster Schritt', { klasse: 'schritt' }),
      feld(b, 'faellig', 'Fällig am', { type: 'date' })),
    el('h3', {}, 'Was fehlt oder veraltet ist'), ...text(abschnitt('Befund')),
    el('h3', {}, 'Was wir anbieten könnten'), ...text(abschnitt('Was wir')),
    el('h3', {}, 'Kontaktverlauf'), ...text(abschnitt('Kontaktverlauf')),
    el('form', { className: 'form eintrag', onsubmit: async e => { e.preventDefault(); await sichern({ eintrag: notiz.value }, true); } },
      el('label', {}, 'Neuer Eintrag mit heutigem Datum', notiz), el('button', { className: 'knopf' }, 'Eintragen')),
    el('h3', {}, 'Projekt'), ...text(abschnitt('Projekt')),
    el('details', {}, el('summary', {}, 'Kontaktdaten bearbeiten'), el('div', { className: 'form daten' }, ...Object.entries(DATEN).map(([k, t]) => feld(b, k, t)))),
  ].filter(Boolean));
}

$('suche').oninput = () => { $('flaeche').classList.remove('offen'); zeichne(false); };
$('neu').onclick = () => { $('anlegen-form').reset(); $('anlegen').showModal(); };
$('abbrechen').onclick = () => $('anlegen').close();
$('anlegen-form').onsubmit = async e => {
  e.preventDefault();
  try {
    const id = await speicher.anlegen(e.target.name.value);
    $('anlegen').close(); filter = ''; $('suche').value = ''; uebernehmen(false); oeffne(id); melde('Betrieb angelegt');
  } catch (f) { $('anlegen').close(); stoerung(f); }
};

// Anmeldung mit E-Mail und Passwort. Der GitHub-Schlüssel liegt im geschützten Konto und hier nur im Arbeitsspeicher
const ALT = 'dk-crm-schluessel'; // frühere Anmeldung direkt mit Schlüssel, wird einmalig ins Konto übernommen
function leeren() {
  speicher = null; betriebe = []; offen = null; filter = ''; $('suche').value = '';
  for (const id of ['liste', 'karte', 'zollstock']) $(id).replaceChildren();
}
function zeige(ansicht, hinweis = '') { // 'crm' oder eine der Seiten davor
  document.body.classList.toggle('gesperrt', ansicht !== 'crm');
  for (const id of ['anmeldung', 'schluessel', 'neupasswort']) $(id).hidden = id !== ansicht;
  for (const id of ['kopf', 'zollstock', 'flaeche']) $(id).hidden = ansicht !== 'crm';
  if (ansicht !== 'crm') { const h = $(ansicht).querySelector('.hinweis'); h.textContent = hinweis; h.hidden = !hinweis; $('meldung').hidden = true; }
}
function abmelden(hinweis = '') { konto.abmelden(); leeren(); zeige('anmeldung', hinweis); }
function frageSchluessel(hinweis = '') { leeren(); zeige('schluessel', hinweis); }

async function oeffneCrm(schluessel) {
  speicher = new Speicher(schluessel);
  await laden();
  zeige('crm');
  if (betriebe.length && innerWidth > 820) { offen = sichtbar()[0].id; zeichne(true); }
}
async function einsteigen() {
  const schluessel = await konto.ladeSchluessel();
  if (schluessel) await oeffneCrm(schluessel);
  else if (localStorage.getItem(ALT)) {
    await oeffneCrm(localStorage.getItem(ALT));
    await konto.merkeSchluessel(localStorage.getItem(ALT));
  } else return frageSchluessel();
  localStorage.removeItem(ALT);
}
const absenden = (form, tun) => $(form).onsubmit = async e => {
  e.preventDefault();
  const knopf = e.submitter || e.target.querySelector('button'); knopf.disabled = true;
  try { await tun(e.target); } finally { knopf.disabled = false; }
};
absenden('anmelde-form', async f => {
  try { await konto.anmelden(f.email.value.trim(), f.passwort.value); f.passwort.value = ''; await einsteigen(); }
  catch (e) { if (gesperrtWegen(e)) return; zeige('anmeldung', e.message); }
});
absenden('schluessel-form', async f => {
  const s = f.schluessel.value.trim();
  try { await oeffneCrm(s); await konto.merkeSchluessel(s); f.reset(); }
  catch (e) { if (e.code === 'anmeldung') abmelden(e.message); else frageSchluessel(e.message); }
});
// Anmeldung stimmt, aber der hinterlegte GitHub-Schlüssel nicht mehr
function gesperrtWegen(e) { if (![401, 403, 404].includes(e.code)) return false; frageSchluessel(e.message); return true; }
$('vergessen').onclick = async () => {
  const feld = $('anmelde-form').email;
  if (!feld.reportValidity()) return;
  try { await konto.passwortMail(feld.value.trim()); neuesPasswort('', 'Wenn es das Konto gibt, ist die Mail unterwegs. Schau auch im Spam-Ordner nach.'); }
  catch (e) { zeige('anmeldung', e.message); }
};
$('abmelden').onclick = () => abmelden();
$('schluessel-abmelden').onclick = () => abmelden();

// Änderungen von Claude oder vom anderen Gerät beim Zurückkommen übernehmen, laufende Eingaben nicht stören
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && speicher && !offeneSpeicherungen)
    laden(!$('karte').contains(document.activeElement)).catch(stoerung);
});
addEventListener('beforeunload', e => { if (offeneSpeicherungen) e.preventDefault(); });

// Passwort setzen: mit Code aus der Adresse oder mit eingefügtem Link aus der Mail
let code = '';
function neuesPasswort(c, hinweis) {
  code = c; $('mail-link').hidden = !!c; $('neupasswort-form').link.required = !c; zeige('neupasswort', hinweis);
}
const codeAus = link => { try { return new URL(link.trim()).searchParams.get('oobCode') || ''; } catch { return ''; } };
$('zurueck-anmeldung').onclick = () => zeige('anmeldung');
const adresse = new URLSearchParams(location.search);
const ausAdresse = adresse.get('mode') === 'resetPassword' ? adresse.get('oobCode') : '';
if (location.search) history.replaceState(null, '', location.pathname);
absenden('neupasswort-form', async f => {
  if (f.passwort.value !== f.nochmal.value) return zeige('neupasswort', 'Die beiden Passwörter sind nicht gleich.');
  const c = code || codeAus(f.link.value);
  if (!c) return zeige('neupasswort', 'Das ist nicht der Link aus der Mail. Kopiere ihn vollständig.');
  try {
    const email = await konto.setzePasswort(c, f.passwort.value);
    await konto.anmelden(email, f.passwort.value); f.reset(); await einsteigen();
  } catch (e) { if (!gesperrtWegen(e)) zeige(e.code === 'anmeldung' ? 'anmeldung' : 'neupasswort', e.message); }
});

if (ausAdresse) neuesPasswort(ausAdresse);
else if (konto.gemerkt()) { zeige('crm'); konto.fortsetzen().then(einsteigen).catch(stoerung); }
else zeige('anmeldung');
