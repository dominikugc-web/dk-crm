import * as n from './notiz.js?v=6';
import { Speicher } from './speicher.js?v=6';
import * as konto from './konto.js?v=6';

const DATEN = { ansprechperson: 'Ansprechperson', telefon: 'Telefon', email: 'E-Mail', webseite: 'Webseite', branche: 'Branche', ort: 'Ort', adresse: 'Adresse', quelle: 'Quelle' };
const $ = id => document.getElementById(id);
let betriebe = [], filter = '', monat = '', speicher = null, offeneSpeicherungen = 0, listenHoehe = 0;

// Kleiner Baukasten: Text wird immer als Text gesetzt, nie als HTML
function el(tag, eig = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kinder.flat().filter(k => k != null && k !== '' && k !== false));
  return e;
}
function zeichen(name) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
  s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + name); s.append(u); return s;
}
const heute = () => new Date().toLocaleDateString('sv-SE');
const inTagen = t => { const d = new Date(); d.setDate(d.getDate() + t); return d.toLocaleDateString('sv-SE'); };
const datum = s => s.split('-').reverse().join('.');
const euro = b => b.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: b % 1 ? 2 : 0, maximumFractionDigits: b % 1 ? 2 : 0 });
const monatName = m => new Date(m + '-15').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
const monatPlus = (m, d) => { const [j, k] = m.split('-').map(Number); const x = new Date(Date.UTC(j, k - 1 + d, 15)); return x.toISOString().slice(0, 7); };
const mehrzahl = (z, eins, viele) => `${z} ${z === 1 ? eins : viele}`;

let uhr;
function melde(text, { schlecht = false, zurueck } = {}) {
  const m = $('meldung'), k = m.querySelector('button');
  m.firstElementChild.textContent = text; m.className = schlecht ? 'schlecht' : ''; m.hidden = false;
  k.hidden = !zurueck; k.onclick = () => { m.hidden = true; zurueck(); };
  clearTimeout(uhr); if (text.endsWith('…')) return;
  uhr = setTimeout(() => m.hidden = true, schlecht || zurueck ? 7000 : 1800);
}

async function laden() {
  await speicher.laden(); uebernehmen();
}
function uebernehmen() {
  betriebe = speicher.liste().map(({ id, text }) => {
    const basis = { id, name: id.slice(0, -3).normalize('NFC') };
    try { return { ...basis, ...n.lies(text) }; }
    catch (e) { return { ...basis, status: 'gefunden', befund: [], ideen: [], verlauf: [], aufgaben: [], checkliste: [], einnahmen: [], leads: [], fehler: e.message }; }
  });
  if (!monat) { // läuft der Monat ohne Ziel, aber das nächste Ziel steht schon: dort beginnen
    const jetzt = heute().slice(0, 7), ziele = Object.keys(speicher.ziele()).sort();
    monat = ziele.includes(jetzt) ? jetzt : ziele.find(m => m > jetzt) || jetzt;
  }
  delete document.body.dataset.lage;
  if (!$('kopf').hidden) zeichne();
}
function stoerung(e) {
  if (e.code === 'anmeldung') abmelden(e.message);
  else if ([401, 403, 404].includes(e.code)) frageSchluessel(e.message);
  else if (!monat) document.body.dataset.lage = `${e.message} Lade danach die Seite neu.`;
  else melde(e.message, { schlecht: true });
}
async function speichere(tun, { form, fertig = 'Gespeichert', zurueck } = {}) {
  offeneSpeicherungen++; melde('Speichert …');
  try { await tun(); form?.reset(); uebernehmen(); melde(fertig, { zurueck }); return true; }
  catch (e) { if (speicher) zeichne(); stoerung(e); return false; }
  finally { offeneSpeicherungen--; }
}
const sichern = (id, neu, was, opt) => speichere(() => speicher.aendern(id, neu, was), opt);
const entfernen = (b, titel, zeile, gruppe) => sichern(b.id, t => n.ersetze(t, titel, zeile), titel, {
  fertig: 'Entfernt', zurueck: () => sichern(b.id, t => n.anhaengen(t, titel, zeile, gruppe), titel) });

// Inhalt austauschen, ohne angefangene Eingaben und den Fokus zu verlieren
function tausche(ziel, schluessel, ...kinder) {
  const gleich = ziel.dataset.von === schluessel, an = ziel.contains(document.activeElement) && document.activeElement.dataset.k;
  const entwurf = !gleich ? [] : [...ziel.querySelectorAll('input[data-k]:not([type=checkbox],[type=radio])')].filter(i => i.value !== i.defaultValue).map(i => [i.dataset.k, i.value]);
  const klappen = !gleich ? [] : [...ziel.querySelectorAll('details[data-k]')].map(d => [d.dataset.k, d.open]);
  ziel.replaceChildren(...kinder.flat().filter(Boolean)); ziel.dataset.von = schluessel;
  const finde = k => ziel.querySelector(`[data-k="${CSS.escape(k)}"]`);
  for (const [k, v] of entwurf) { const i = finde(k); if (i) i.value = v; }
  for (const [k, auf] of klappen) { const d = finde(k); if (d) d.open = auf; }
  if (gleich && an) finde(an)?.focus({ preventScroll: true });
}

function weg() {
  const [, seite = '', id = ''] = location.hash.split('/');
  if (seite === 'betrieb') { try { return { seite, id: decodeURIComponent(id) }; } catch { return { seite: 'betriebe' }; } }
  return { seite: seite === 'betriebe' ? seite : 'uebersicht' };
}
const zuBetrieb = id => '#/betrieb/' + encodeURIComponent(id);

function zeichne() {
  if (!monat) return; // noch nichts geladen
  const { seite, id } = weg(), offen = betriebe.find(b => b.id === id);
  $('uebersicht').hidden = seite !== 'uebersicht'; $('betriebe').hidden = seite === 'uebersicht';
  $('betriebe').classList.toggle('offen', !!offen);
  for (const s of ['uebersicht', 'betriebe']) $('nav-' + s).setAttribute('aria-current', (seite === 'uebersicht') === (s === 'uebersicht') ? 'page' : 'false');
  document.title = offen ? `${offen.name}, DK Visuals CRM` : 'DK Visuals CRM';
  if (seite === 'uebersicht') uebersicht(); else { liste(offen); karte(offen); }
}

/* ---------- Übersicht ---------- */
function zollstock(summe, ziel) {
  const latte = el('div', { className: 'zollstock', role: 'img', 'aria-label': `${Math.round(summe / ziel * 100)} Prozent des Ziels erreicht` }, el('i'));
  latte.firstChild.style.width = Math.min(100, summe / ziel * 100) + '%';
  return el('div', {}, latte, el('div', { className: 'skala', 'aria-hidden': 'true' }, ...[0, .25, .5, .75, 1].map(t => el('span', {}, euro(Math.round(ziel * t))))));
}
function uebersicht() {
  const e = n.einnahmenIm(betriebe, monat), ziel = Number(speicher.ziele()[monat]) || 0, jetzt = heute().slice(0, 7);
  const blaettern = (d, name, text) => el('button', { type: 'button', className: 'rund', 'aria-label': text, 'data-k': name, onclick: () => { monat = monatPlus(monat, d); zeichne(); } }, zeichen(name));
  const fest = betriebe.filter(b => n.betreutIm(b, jetzt)), angebote = betriebe.filter(b => b.status === 'angebot');
  const ohneBetrag = angebote.filter(b => !Number(b.angebotswert)).length;
  const zurStufe = s => () => { filter = s; };
  const zahl = (titel, betrag, zusatz) => el('div', {}, el('dt', {}, titel, zusatz && el('small', {}, zusatz)), el('dd', {}, betrag));
  const groesste = Math.max(1, ...Object.keys(n.STATUS).map(s => betriebe.filter(b => b.status === s).length));

  tausche($('uebersicht'), monat,
    el('section', { className: 'ziel', 'aria-labelledby': 'monat' },
      el('div', { className: 'monat' }, blaettern(-1, 'chevron-left', 'Vorheriger Monat'), el('h1', { id: 'monat' }, monatName(monat)), blaettern(1, 'chevron-right', 'Nächster Monat')),
      el('p', { className: 'stand' }, el('strong', {}, euro(e.summe)), ziel ? ` von ${euro(ziel)}` : ' eingenommen'),
      ziel ? zollstock(e.summe, ziel) : null,
      el('p', { className: 'rest' }, !ziel ? 'Für diesen Monat ist kein Ziel gesetzt.' : e.summe >= ziel ? 'Ziel erreicht.' : `Es fehlen noch ${euro(ziel - e.summe)}.`),
      el('dl', { className: 'posten' }, zahl('Umsetzungen', euro(e.umsetzung)), zahl('Betreuung', euro(e.betreuung)), zahl('Anteil aus Leads', euro(e.leads))),
      el('details', { 'data-k': 'ziel' }, el('summary', {}, ziel ? 'Ziel ändern' : 'Ziel setzen'),
        el('form', { className: 'form zeile-form', onsubmit: ev => { ev.preventDefault(); const f = ev.target, m = monat, w = Number(f.ziel.value); speichere(() => speicher.setzeZiel(m, w)).then(ok => { if (ok) $('uebersicht').querySelector('details').open = false; }); } },
          el('label', {}, `Ziel für ${monatName(monat)} in €`, el('input', { name: 'ziel', type: 'number', min: 0, max: 9999999, step: 1, required: true, defaultValue: ziel || '' })), el('button', { className: 'knopf' }, 'Ziel speichern')))),
    el('div', { className: 'zweier' },
      el('section', { 'aria-labelledby': 't-aufgaben' }, el('h2', { id: 't-aufgaben' }, 'Zu tun'), ...aufgabenHeute()),
      el('section', { 'aria-labelledby': 't-stand' }, el('h2', { id: 't-stand' }, 'Stand heute'),
        el('dl', { className: 'posten' },
          zahl('Feste Betreuung', euro(fest.reduce((s, b) => s + n.betreutIm(b, jetzt), 0)), fest.length ? `im Monat von ${mehrzahl(fest.length, 'Kunde', 'Kunden')}` : 'noch kein Kunde in Betreuung'),
          zahl('Offene Angebote', euro(angebote.reduce((s, b) => s + (Number(b.angebotswert) || 0), 0)), angebote.length ? mehrzahl(angebote.length, 'Angebot', 'Angebote') + (ohneBetrag ? `, ${ohneBetrag} ohne Betrag` : '') : 'keins offen')),
        el('ul', { className: 'stufen' }, ...Object.entries(n.STATUS).map(([s, t]) => {
          const z = betriebe.filter(b => b.status === s).length, balken = el('i'); balken.style.width = z / groesste * 100 + '%';
          return el('li', {}, el('a', { href: '#/betriebe', onclick: zurStufe(s) }, el('span', {}, t), el('span', { className: 'bahn' }, balken), el('b', {}, String(z))));
        })))));
}
function aufgabenHeute() {
  const alle = betriebe.filter(b => b.status !== 'verloren').flatMap(b => b.aufgaben.filter(a => !a.fertig).map(a => ({ ...a, b })))
    .sort((x, y) => (x.datum || '9').localeCompare(y.datum || '9') || (y.b.potenzial || 0) - (x.b.potenzial || 0) || x.b.name.localeCompare(y.b.name, 'de'));
  const h = heute(), woche = inTagen(7);
  const zeile = a => el('li', { className: 'aufgabe' }, haken(a.b, 'Aufgaben', a, `${a.text}, ${a.b.name}`),
    el('a', { href: zuBetrieb(a.b.id) }, el('strong', {}, a.text), el('small', {}, a.b.name)),
    a.datum && a.datum !== h ? el('time', { className: a.datum < h ? 'spaet' : '' }, datum(a.datum)) : null);
  const block = (titel, l) => l.length ? [el('h3', {}, titel), el('ul', { className: 'aufgaben' }, ...l.map(zeile))] : [];
  const faellig = alle.filter(a => a.datum && a.datum <= h), bald = alle.filter(a => a.datum > h && a.datum <= woche), rest = alle.filter(a => !a.datum || a.datum > woche);
  return [
    faellig.length ? null : el('p', { className: 'nichts' }, 'Heute ist nichts fällig.'),
    ...block('Überfällig', faellig.filter(a => a.datum < h)), ...block('Heute', faellig.filter(a => a.datum === h)), ...block('Nächste 7 Tage', bald),
    rest.length ? el('details', { 'data-k': 'rest' }, el('summary', {}, `Später oder ohne Datum (${rest.length})`), el('ul', { className: 'aufgaben' }, ...rest.map(zeile))) : null,
  ].filter(Boolean);
}
function haken(b, titel, a, name) {
  const ohne = a.zeile.replace(/^- \[[ x]\]/, '');
  return el('input', { type: 'checkbox', checked: a.fertig, 'aria-label': name || a.text, 'data-k': b.id + titel + ohne, onchange: ev => {
    const an = ev.target.checked; ev.target.disabled = true;
    sichern(b.id, t => n.hake(t, titel, a.zeile, an), titel, { fertig: an ? 'Erledigt' : 'Wieder offen',
      zurueck: () => sichern(b.id, t => n.hake(t, titel, (an ? '- [x]' : '- [ ]') + ohne, !an), titel) });
  } });
}

/* ---------- Betriebe ---------- */
function liste(offen) {
  const q = $('suche').value.trim().toLowerCase();
  const naechste = b => b.aufgaben.filter(a => !a.fertig && a.datum).map(a => a.datum).sort()[0] || '';
  const s = betriebe
    .filter(b => (!filter || b.status === filter) && (!q || [b.name, b.ort, b.branche, b.ansprechperson].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.potenzial || 0) - (a.potenzial || 0) || a.name.localeCompare(b.name, 'de'));
  tausche($('filter'), 'filter', [['', 'Alle'], ...Object.entries(n.STATUS)].map(([k, t]) =>
    el('button', { type: 'button', 'data-k': 'f' + k, 'aria-pressed': String(filter === k), onclick: () => { filter = k; if (weg().id && innerWidth <= 900) location.hash = '#/betriebe'; else zeichne(); } },
      t, el('b', {}, String(k ? betriebe.filter(b => b.status === k).length : betriebe.length)))));
  tausche($('liste'), 'liste', s.length ? s.map(b => {
    const d = naechste(b), p = Number(b.potenzial || 0);
    return el('li', {}, el('a', { href: zuBetrieb(b.id), 'data-k': b.id, 'aria-current': String(b === offen) },
      el('strong', {}, b.name), el('span', { className: 'punkte', role: 'img', 'aria-label': `Potenzial ${p} von 5`, title: `Potenzial ${p} von 5` }, ...[1, 2, 3, 4, 5].map(i => el('i', { className: i <= p ? 'an' : '' }))),
      el('small', {}, [b.branche, b.ort].filter(Boolean).join(', ')),
      el('small', { className: d && d <= heute() && b.status !== 'verloren' ? 'spaet' : '' }, d && b.status !== 'verloren' ? datum(d) : n.STATUS[b.status])));
  }) : [el('li', { className: 'nichts' }, q ? 'Kein Betrieb passt zur Suche.' : filter ? `Noch kein Betrieb in der Stufe „${n.STATUS[filter]}“.` : 'Noch kein Betrieb. Lege oben den ersten an.')]);
}

function punkte(zeilen) {
  if (!zeilen.length) return el('p', { className: 'nichts' }, 'Noch nichts eingetragen.');
  return el('ul', { className: 'text' }, ...zeilen.map(z => el('li', {}, z.replace(/^\s*- /, '').replace(/^(\d{4}-\d{2}-\d{2}):/, (_, d) => datum(d) + ':'))));
}
const block = (titel, ...inhalt) => el('section', {}, el('h3', {}, titel), ...inhalt);
const entferner = (b, titel, zeile, name, gruppe) => el('button', { type: 'button', className: 'rund', 'aria-label': `${name} entfernen`, title: 'Entfernen', onclick: () => entfernen(b, titel, zeile, gruppe) }, zeichen('x'));

function karte(b) {
  const id = weg().id;
  if (!b) return tausche($('karte'), '', el('p', { className: 'nichts' }, id && betriebe.length ? 'Diesen Betrieb gibt es nicht mehr.' : 'Wähle links einen Betrieb aus.'));
  const web = /^https?:\/\//i.test(b.webseite || '') ? b.webseite : '', extern = { target: '_blank', rel: 'noopener noreferrer' };
  const kontakt = (icon, text, href, mehr = {}) => el('a', { href, ...mehr }, zeichen(icon), el('span', {}, text));
  const setzen = (name, wert) => sichern(b.id, t => n.setze(t, name, wert), name);
  // Beim Tippen eines Jahres entstehen kurz Daten wie 0002, die nicht speichern
  const fertigesDatum = i => !i.value || i.value >= '2020';
  const feld = (name, titel, eig = {}) => el('label', {}, titel, el('input', { defaultValue: b[name] || '', 'data-k': name, autocomplete: 'off', ...eig, onchange: e => { if (e.target.type !== 'date' || fertigesDatum(e.target)) if (e.target.reportValidity()) setzen(name, e.target.value); } }));
  const geld = { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' };
  const formular = (klasse, tun, ...kinder) => el('form', { className: 'form zeile-form ' + klasse, onsubmit: e => { e.preventDefault(); tun(e.target); } }, ...kinder);
  const wahl = (name, titel, optionen, wert, tun) => el('fieldset', { className: 'wahl' }, el('legend', {}, titel), el('div', {}, ...optionen.map(([k, t]) => el('label', {},
    el('input', { type: 'radio', name, value: k, checked: String(wert || '') === k, 'data-k': name + k, onchange: () => tun(k) }), el('span', {}, t)))));

  const offeneA = b.aufgaben.filter(a => !a.fertig).sort((x, y) => (x.datum || '9').localeCompare(y.datum || '9')), fertigeA = b.aufgaben.filter(a => a.fertig);
  const aufgabe = a => el('li', { className: 'aufgabe' }, haken(b, 'Aufgaben', a), el('span', {}, a.text),
    a.fertig ? null : el('input', { type: 'date', defaultValue: a.datum, 'data-k': 'd' + a.zeile, 'aria-label': `Datum für ${a.text}`, className: a.datum && a.datum < heute() ? 'spaet' : '',
      onchange: e => { const w = e.target.value; if (fertigesDatum(e.target)) sichern(b.id, t => n.ersetze(t, 'Aufgaben', a.zeile, `- [ ] ${w ? w + ' ' : ''}${a.text}`), 'Aufgaben'); } }),
    entferner(b, 'Aufgaben', a.zeile, a.text));

  const istKunde = b.status === 'kunde' || b.einnahmen.length || b.leads.length || b.betreuung;
  const jetzt = heute().slice(0, 7), gruppen = [...new Set(b.checkliste.map(p => p.gruppe))];

  tausche($('karte'), b.id,
    el('a', { href: '#/betriebe', className: 'zurueck' }, zeichen('chevron-left'), 'Alle Betriebe'),
    el('header', {}, el('h2', { tabIndex: -1 }, b.name), el('p', {}, [b.branche, b.ort, b.ansprechperson].filter(Boolean).join(', '))),
    b.fehler ? el('p', { className: 'spaet' }, b.fehler) : null,
    el('div', { className: 'kontakt' },
      b.telefon && kontakt('phone', b.telefon, 'tel:' + b.telefon.replace(/[^\d+]/g, '')),
      b.email && kontakt('mail', b.email, 'mailto:' + b.email),
      web && kontakt('globe', web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), web, extern),
      b.adresse && kontakt('map-pin', b.adresse, 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.name + ', ' + b.adresse), extern)),
    el('div', { className: 'lage' },
      wahl('status', 'Stufe', Object.entries(n.STATUS), b.status, k => sichern(b.id, t => n.setzeStatus(t, k, heute()), 'status')),
      wahl('potenzial', 'Potenzial', ['1', '2', '3', '4', '5'].map(i => [i, i]), b.potenzial, k => setzen('potenzial', k))),
    el('div', { className: 'arbeit' },
      el('div', {},
        block('Aufgaben',
          offeneA.length ? el('ul', { className: 'aufgaben' }, ...offeneA.map(aufgabe)) : el('p', { className: 'nichts' }, 'Keine offene Aufgabe.'),
          formular('mit-datum', f => sichern(b.id, t => n.neueAufgabe(t, f.text.value, f.datum.value), 'Aufgaben', { form: f, fertig: 'Aufgabe angelegt' }),
            el('label', {}, 'Neue Aufgabe', el('input', { name: 'text', required: true, maxLength: 200, autocomplete: 'off', 'data-k': 'neu-aufgabe' })),
            el('label', {}, 'Fällig am', el('input', { name: 'datum', type: 'date', 'data-k': 'neu-datum' })), el('button', { className: 'knopf' }, 'Anlegen')),
          fertigeA.length ? el('details', { 'data-k': 'erledigt' }, el('summary', {}, `Erledigt (${fertigeA.length})`), el('ul', { className: 'aufgaben' }, ...fertigeA.map(aufgabe))) : null),
        b.checkliste.length ? block('Projekt',
          ...gruppen.map(g => { const p = b.checkliste.filter(x => x.gruppe === g), f = p.filter(x => x.fertig).length;
            return el('details', { 'data-k': 'g' + g, open: f < p.length && g === gruppen.find(x => b.checkliste.some(y => y.gruppe === x && !y.fertig)) }, el('summary', {}, g, el('small', {}, `${f} von ${p.length}`)),
              el('ul', { className: 'aufgaben' }, ...p.map(x => el('li', { className: 'aufgabe' }, haken(b, 'Checkliste', x), el('span', {}, x.text), entferner(b, 'Checkliste', x.zeile, x.text, g)))),
              formular('', fo => sichern(b.id, t => n.neuerPunkt(t, fo.punkt.value, g), 'Checkliste', { form: fo }), el('label', {}, 'Weiterer Schritt', el('input', { name: 'punkt', required: true, maxLength: 200, autocomplete: 'off', 'data-k': 'p' + g })), el('button', { className: 'knopf leise' }, 'Hinzufügen'))); })) : null,
        block('Verlauf', punkte([...b.verlauf].reverse()),
          formular('', f => sichern(b.id, t => n.protokolliere(t, f.eintrag.value, heute()), 'Kontaktverlauf', { form: f, fertig: 'Eingetragen' }),
            el('label', {}, 'Neuer Eintrag mit heutigem Datum', el('input', { name: 'eintrag', required: true, maxLength: 500, autocomplete: 'off', 'data-k': 'neu-eintrag' })), el('button', { className: 'knopf' }, 'Eintragen')))),
      el('div', {},
        block('Geld',
          el('div', { className: 'form paar' }, feld('angebotswert', 'Angebot in €', geld),
            ...(istKunde ? [feld('lead_preis', 'Preis pro Lead in €', geld), feld('betreuung', 'Betreuung im Monat in €', geld), feld('betreuung_ab', 'Betreuung ab', { type: 'date' }), feld('betreuung_bis', 'Betreuung bis (leer: läuft weiter)', { type: 'date' })] : [])),
          !istKunde ? el('p', { className: 'nichts' }, 'Betreuung, Leads und Einnahmen erscheinen hier, sobald der Betrieb Kunde ist.') : null,
          istKunde && b.betreuung && !b.betreuung_ab ? el('p', { className: 'spaet' }, 'Trage ein, ab wann die Betreuung läuft. Vorher zählt sie nicht mit.') : null),
        ...(istKunde ? [
          block('Einmalige Einnahmen',
            b.einnahmen.length ? el('ul', { className: 'buchung' }, ...b.einnahmen.map(x => el('li', {}, el('time', {}, datum(x.datum)), el('span', {}, x.text || 'Umsetzung'), el('b', {}, euro(x.betrag)), entferner(b, 'Einnahmen', x.zeile, `${euro(x.betrag)} vom ${datum(x.datum)}`)))) : null,
            formular('drei', f => sichern(b.id, t => n.neueEinnahme(t, f.betrag.value, f.datum.value, f.wofuer.value), 'Einnahmen', { form: f }),
              el('label', {}, 'Betrag in €', el('input', { name: 'betrag', required: true, ...geld, min: 0.01, 'data-k': 'neu-betrag' })), el('label', {}, 'Datum', el('input', { name: 'datum', type: 'date', required: true, defaultValue: heute(), 'data-k': 'neu-tag' })),
              el('label', {}, 'Wofür', el('input', { name: 'wofuer', maxLength: 100, autocomplete: 'off', 'data-k': 'neu-wofuer' })), el('button', { className: 'knopf' }, 'Eintragen'))),
          block('Leads',
            b.leads.length ? el('ul', { className: 'buchung' }, ...[...b.leads].sort((x, y) => y.monat.localeCompare(x.monat)).map(l => el('li', {}, el('span', {}, monatName(l.monat)), el('span', {}, `${mehrzahl(l.anzahl, 'Lead', 'Leads')} zu ${euro(l.preis)}`), el('b', {}, euro(l.anzahl * l.preis)), entferner(b, 'Leads', l.zeile, 'Leads ' + monatName(l.monat))))) : null,
            Number(b.lead_preis) ? null : el('p', { className: 'nichts' }, 'Ohne Preis pro Lead zählen neue Einträge mit 0 €.'),
            formular('mit-datum', f => sichern(b.id, t => n.setzeLeads(t, f.monat.value, f.anzahl.value, b.lead_preis), 'Leads', { form: f }),
              el('label', {}, 'Monat', el('select', { name: 'monat' }, ...[0, -1, -2, -3, -4, -5].map(d => el('option', { value: monatPlus(jetzt, d) }, monatName(monatPlus(jetzt, d)))))),
              el('label', {}, 'Anzahl gesamt', el('input', { name: 'anzahl', type: 'number', min: 0, max: 99999, step: 1, required: true, inputMode: 'numeric', 'data-k': 'neu-leads' })), el('button', { className: 'knopf' }, 'Eintragen')))] : []),
        block('Was fehlt oder veraltet ist', punkte(b.befund)),
        block('Was wir anbieten könnten', punkte(b.ideen)),
        el('details', { 'data-k': 'daten' }, el('summary', {}, 'Kontaktdaten bearbeiten'), el('div', { className: 'form paar' }, ...Object.entries(DATEN).map(([k, t]) => feld(k, t)))))));
}

addEventListener('hashchange', ev => {
  if ($('kopf').hidden) return;
  const schmal = innerWidth <= 900, id = weg().id, vorher = ev.oldURL.includes('#/betrieb/');
  if (schmal && id && ev.oldURL.endsWith('#/betriebe')) listenHoehe = scrollY;
  zeichne();
  if (schmal || !id) scrollTo(0, schmal && vorher && weg().seite === 'betriebe' ? listenHoehe : 0); else $('karte').scrollTop = 0;
  if (id && schmal) $('karte').querySelector('h2')?.focus({ preventScroll: true });
});
$('nav-betriebe').onclick = () => { filter = ''; $('suche').value = ''; if (weg().seite === 'betriebe') zeichne(); };
$('suche').oninput = () => zeichne();
$('neu').onclick = () => { if (!monat) return; $('anlegen-form').reset(); $('anlegen').showModal(); };
$('abbrechen').onclick = () => $('anlegen').close();
$('anlegen-form').onsubmit = async e => {
  e.preventDefault(); const name = e.target.name.value; $('anlegen').close(); let id;
  if (await speichere(async () => { id = await speicher.anlegen(name); }, { fertig: 'Betrieb angelegt' })) { filter = ''; $('suche').value = ''; location.hash = zuBetrieb(id); }
};

// Anmeldung mit E-Mail und Passwort. Der GitHub-Schlüssel liegt im geschützten Konto und hier nur im Arbeitsspeicher
const ALT = 'dk-crm-schluessel'; // frühere Anmeldung direkt mit Schlüssel, wird einmalig ins Konto übernommen
function leeren() {
  speicher = null; betriebe = []; filter = monat = ''; $('suche').value = '';
  for (const id of ['uebersicht', 'liste', 'karte', 'filter']) $(id).replaceChildren();
}
function zeige(ansicht, hinweis = '') { // 'crm' oder eine der Seiten davor
  document.body.classList.toggle('gesperrt', ansicht !== 'crm');
  for (const id of ['anmeldung', 'schluessel', 'neupasswort']) $(id).hidden = id !== ansicht;
  $('kopf').hidden = ansicht !== 'crm';
  if (ansicht === 'crm') { if (!monat) document.body.dataset.lage = 'Lädt …'; zeichne(); }
  else { delete document.body.dataset.lage; $('uebersicht').hidden = $('betriebe').hidden = true; const h = $(ansicht).querySelector('.hinweis'); h.textContent = hinweis; h.hidden = !hinweis; $('meldung').hidden = true; }
}
function abmelden(hinweis = '') { konto.abmelden(); leeren(); zeige('anmeldung', hinweis); }
function frageSchluessel(hinweis = '') { leeren(); zeige('schluessel', hinweis); }

async function oeffneCrm(schluessel) {
  speicher = new Speicher(schluessel);
  await laden();
  zeige('crm');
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
    laden().catch(stoerung);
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
if (location.search) history.replaceState(null, '', location.pathname + location.hash);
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
