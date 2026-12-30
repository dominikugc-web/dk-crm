import { lies } from './notiz.js';
import { Speicher } from './speicher.js';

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
  if (e.code === 401) abmelden(e.message); else melde(e.message, true);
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

// Anmeldung: Der Schlüssel bleibt nur in diesem Browser und geht nur an api.github.com
const MERKER = 'dk-crm-schluessel';
function abmelden(hinweis = '') {
  localStorage.removeItem(MERKER); speicher = null; betriebe = []; offen = null; filter = '';
  for (const id of ['liste', 'karte', 'zollstock']) $(id).replaceChildren();
  $('suche').value = ''; zeige(false); $('hinweis').textContent = hinweis; $('hinweis').hidden = !hinweis;
}
function zeige(drin) {
  document.body.classList.toggle('gesperrt', !drin);
  $('anmeldung').hidden = drin;
  for (const id of ['kopf', 'zollstock', 'flaeche']) $(id).hidden = !drin;
}
async function anmelden(schluessel) {
  speicher = new Speicher(schluessel);
  await laden();
  localStorage.setItem(MERKER, schluessel);
  zeige(true);
  if (betriebe.length && innerWidth > 820) { offen = sichtbar()[0].id; zeichne(true); }
}
$('anmelde-form').onsubmit = async e => {
  e.preventDefault();
  const knopf = e.target.querySelector('button'); knopf.disabled = true;
  try { await anmelden(e.target.schluessel.value.trim()); e.target.reset(); }
  catch (f) { abmelden(f.message); }
  finally { knopf.disabled = false; }
};
$('abmelden').onclick = () => abmelden();

// Änderungen von Claude oder vom anderen Gerät beim Zurückkommen übernehmen, laufende Eingaben nicht stören
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && speicher && !offeneSpeicherungen)
    laden(!$('karte').contains(document.activeElement)).catch(stoerung);
});
addEventListener('beforeunload', e => { if (offeneSpeicherungen) e.preventDefault(); });

const gemerkt = localStorage.getItem(MERKER);
zeige(!!gemerkt);
if (gemerkt) anmelden(gemerkt).catch(stoerung);
