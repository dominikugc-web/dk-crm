import * as n from './notiz.js?v=32';
import { Speicher, dateiname } from './speicher.js?v=32';
import * as konto from './konto.js?v=32';
import { FastBill, ANGEBOT, RECHNUNG, einmalig, anschrift } from './fastbill.js?v=32';

const DATEN = { ansprechperson: 'Ansprechperson', telefon: 'Telefon', mobil: 'Handy', whatsapp: 'WhatsApp-Nummer', email: 'E-Mail', webseite: 'Webseite', instagram: 'Instagram (Link)', facebook: 'Facebook (Link)', weitere_kontakte: 'Weitere (Fax, LinkedIn …)', branche: 'Branche', ort: 'Ort', adresse: 'Adresse', quelle: 'Quelle' };
const $ = id => document.getElementById(id);
let betriebe = [], filter = '', monat = '', zielAn, speicher = null, offeneSpeicherungen = 0, listenHoehe = 0;
const OHNE = { zugang: null, stand: null, leistungen: null, preise: '', fehler: '', zeit: 0, bereit: false };
let fb = { ...OHNE }, anfragen = [], anfragenFehler = '';

// Kein Zoom beim Doppeltippen; touch-action allein ändert das in Safari auf dem iPhone nicht. Zwei Finger zoomen weiter.
addEventListener('dblclick', e => e.preventDefault());

// Kleiner Baukasten: Text wird immer als Text gesetzt, nie als HTML
function el(tag, eig = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (k in e && !k.startsWith('aria')) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kinder.flat().filter(k => k != null && k !== '' && k !== false));
  return e;
}
function svg(tag, eig = {}, ...kinder) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(eig)) e.setAttribute(k, v);
  e.append(...kinder); return e;
}
const zeichen = name => svg('svg', { 'aria-hidden': 'true' }, svg('use', { href: '#i-' + name }));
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
    catch (e) { return { ...basis, status: 'gefunden', befund: [], verbessern: [], automatisieren: [], verlauf: [], einnahmen: [], leads: [], leistungen: {}, fehler: e.message }; }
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
const entfernen = (b, titel, zeile) => sichern(b.id, t => n.ersetze(t, titel, zeile), titel, {
  fertig: 'Entfernt', zurueck: () => sichern(b.id, t => n.anhaengen(t, titel, zeile), titel) });

// Inhalt austauschen, ohne angefangene Eingaben und den Fokus zu verlieren
function tausche(ziel, schluessel, ...kinder) {
  const gleich = ziel.dataset.von === schluessel, an = ziel.contains(document.activeElement) && document.activeElement.dataset.k;
  const entwurf = !gleich ? [] : [...ziel.querySelectorAll('input[data-k]:not([type=checkbox],[type=radio]), select[data-k]')].filter(i => i.value !== (i.defaultValue ?? '')).map(i => [i.dataset.k, i.value]);
  const klappen = !gleich ? [] : [...ziel.querySelectorAll('details[data-k]')].map(d => [d.dataset.k, d.open]);
  ziel.replaceChildren(...kinder.flat().filter(Boolean)); ziel.dataset.von = schluessel;
  const finde = k => ziel.querySelector(`[data-k="${CSS.escape(k)}"]`);
  for (const [k, v] of entwurf) { const i = finde(k); if (i) i.value = v; }
  for (const [k, auf] of klappen) { const d = finde(k); if (d) d.open = auf; }
  if (gleich && an) finde(an)?.focus({ preventScroll: true });
}

function weg() {
  const [, seite = '', id = ''] = location.hash.split('/');
  if (['betrieb', 'rechner', 'ueberblick'].includes(seite)) { try { return { seite, id: decodeURIComponent(id) }; } catch { return { seite: 'betriebe' }; } }
  return { seite: seite === 'betriebe' ? seite : 'uebersicht' };
}
const zuBetrieb = id => '#/betrieb/' + encodeURIComponent(id), zuRechner = id => '#/rechner/' + encodeURIComponent(id), zuUeberblick = id => '#/ueberblick/' + encodeURIComponent(id);
const ohneMenue = seite => seite === 'rechner' || seite === 'ueberblick'; // ganze Breite, der Kunde kann mitsehen

function zeichne() {
  if (!monat) return; // noch nichts geladen
  const { seite, id } = weg(), offen = betriebe.find(b => b.id === id);
  $('uebersicht').hidden = seite !== 'uebersicht'; $('betriebe').hidden = !seite.startsWith('betrieb'); $('rechner').hidden = seite !== 'rechner'; $('ueberblick').hidden = seite !== 'ueberblick';
  document.body.classList.toggle('vorfuehren', ohneMenue(seite));
  $('betriebe').classList.toggle('offen', !!offen);
  for (const s of ['uebersicht', 'betriebe']) $('nav-' + s).setAttribute('aria-current', (seite === 'uebersicht') === (s === 'uebersicht') ? 'page' : 'false');
  document.title = seite === 'rechner' ? 'DK Visuals' : offen ? `${offen.name}, DK Visuals CRM` : 'DK Visuals CRM';
  if (seite === 'uebersicht') uebersicht(); else if (seite === 'ueberblick') ueberblick(offen); else if (seite === 'rechner') rechner(id ? offen : { id: '', rechner: localStorage.getItem(RECHNER_HIER) || '' }); else { liste(offen); karte(offen); }
}

/* ---------- Übersicht ---------- */
const BRANCHEN = [[/maler|lackier/i, 'paint-roller', 3], [/schrein|tischler|zimmer/i, 'hammer', 2], [/friseur|barber/i, 'scissors', 1], [/kfz|auto/i, 'car', 4], [/garten|landschaft/i, 'leaf', 4], [/kosmetik/i, 'sparkles', 3], [/massage|wellness/i, 'flower-2', 1], [/elektr/i, 'zap', 2]];
function branchenbild(b) {
  const [, icon, farbe] = BRANCHEN.find(([muster]) => muster.test(b.branche || '')) || [0, 'store', 1];
  return el('span', { className: 'bild f' + farbe }, zeichen(icon));
}
const punkteVon = p => el('span', { className: 'punkte', role: 'img', 'aria-label': `Potenzial ${p} von 5`, title: `Potenzial ${p} von 5` }, ...[1, 2, 3, 4, 5].map(i => el('i', { className: i <= p ? 'an' : '' })));
const zurStufe = s => ({ href: '#/betriebe', onclick: () => { filter = s; $('suche').value = ''; } });
const kopfzeile = (id, titel, ...rest) => el('div', { className: 'kartenkopf' }, el('h2', { id }, titel), ...rest);
const felderKarte = (klasse, id, ...inhalt) => el('section', { className: 'feldkarte ' + klasse, 'aria-labelledby': id }, ...inhalt);
function balken(anteil, name) {
  const b = el('div', { className: 'balken', role: 'img', 'aria-label': name }, el('i')); b.firstChild.style.width = Math.min(100, Math.max(0, anteil * 100)) + '%'; return b;
}
function kachel(icon, titel, wert, zusatz, { ziel, extra } = {}) {
  return el(ziel ? 'a' : 'div', { className: 'kachel', ...ziel }, el('span', { className: 'titel' }, titel, zeichen(icon)), el('strong', {}, wert), el('small', {}, ...[zusatz].flat()), extra);
}

function uebersicht() {
  const jetzt = heute().slice(0, 7), jahr = monat.slice(0, 4), ziel = Number(speicher.ziele()[monat]) || 0;
  const e = n.einnahmenIm(betriebe, monat), vor = n.einnahmenIm(betriebe, monatPlus(monat, -1)).summe;
  const imJahr = Array.from({ length: Number(monat.slice(5)) }, (_, i) => n.einnahmenIm(betriebe, `${jahr}-${String(i + 1).padStart(2, '0')}`).summe).reduce((x, y) => x + y, 0);
  const in_ = s => betriebe.filter(b => b.status === s);
  const fest = betriebe.filter(b => n.betreutIm(b, jetzt)), angebote = in_('angebot'), ohneBetrag = angebote.filter(b => !Number(b.angebotswert)).length;
  const leads = betriebe.flatMap(b => b.leads).filter(l => l.monat === monat).reduce((x, l) => x + l.anzahl, 0);
  const kurz = new Date(monat + '-15').toLocaleDateString('de-DE', { month: 'long' }), std = new Date().getHours();
  const diff = e.summe - vor, frei = in_('gefunden').length;

  tausche($('uebersicht'), 'uebersicht',
    el('header', { className: 'gruss' },
      el('div', {}, el('h1', {}, `${std < 11 && std > 3 ? 'Guten Morgen' : std < 18 && std > 3 ? 'Guten Tag' : 'Guten Abend'}, Dominik`),
        el('p', {}, `${new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}. ${anfragen.length ? mehrzahl(anfragen.length, 'neue Anfrage', 'neue Anfragen') + '. ' : ''}`)),
      el('button', { type: 'button', className: 'knopf mit-bild nur-pc', onclick: anlegen }, zeichen('plus'), 'Betrieb anlegen')),
    neueAnfragen(), meldeHinweis(),
    el('div', { className: 'kacheln' },
      kachel('euro', `Einnahmen im ${kurz}`, euro(e.summe), [ziel ? `von ${euro(ziel)}` : 'kein Ziel gesetzt', vor ? el('span', { className: diff < 0 ? 'minus' : 'plus' }, `${diff < 0 ? '−' : '+'}${euro(Math.abs(diff))} zum Vormonat`) : ''], ziel ? { extra: balken(e.summe / ziel, `${Math.round(e.summe / ziel * 100)} Prozent des Ziels`) } : {}),
      kachel('trending-up', `Einnahmen ${jahr}`, euro(imJahr), monat.endsWith('-01') ? 'nur Januar' : `Januar bis ${kurz}`),
      kachel('repeat', 'Feste Betreuung', euro(fest.reduce((x, b) => x + n.betreutIm(b, jetzt), 0)), fest.length ? `im Monat von ${mehrzahl(fest.length, 'Kunde', 'Kunden')}` : 'noch kein Kunde in Betreuung'),
      kachel('file-text', 'Offene Angebote', euro(angebote.reduce((x, b) => x + (Number(b.angebotswert) || 0), 0)), angebote.length ? mehrzahl(angebote.length, 'Angebot', 'Angebote') + (ohneBetrag ? `, ${ohneBetrag} ohne Betrag` : '') : 'keins offen', { ziel: zurStufe('angebot') }),
      kachel('megaphone', `Leads im ${kurz}`, String(leads), leads ? `${euro(e.leads)} für dich` : 'noch keine eingetragen'),
      kachel('user-round-search', 'Noch zu kontaktieren', String(frei), frei ? 'Betriebe ansehen' : 'alle kontaktiert', { ziel: zurStufe('gefunden') })),
    felderKarte('gross', 't-kurve', ...kurve(jahr, e, ziel)),
    felderKarte('haelfte', 't-beste', kopfzeile('t-beste', 'Beste Betriebe', el('a', zurStufe('gefunden'), 'Alle ansehen')), ...besteBetriebe()),
    felderKarte('haelfte', 't-ring', kopfzeile('t-ring', 'Kunden und Stufen'), ...ring()));
}

/* ---------- Anfragen von der Webseite ---------- */
function neueAnfragen() {
  if (!anfragen.length) return anfragenFehler ? el('p', { className: 'anfragen spaet' }, anfragenFehler) : null;
  return felderKarte('anfragen', 't-anfragen', kopfzeile('t-anfragen', anfragen.length === 1 ? 'Neue Anfrage' : `Neue Anfragen (${anfragen.length})`), el('ul', {}, ...anfragen.map(a => el('li', {},
    el('div', {}, el('strong', {}, a.betrieb), el('small', {}, `${a.name}, ${new Date(a.zeit).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} Uhr`)),
    el('p', {}, a.wunsch),
    el('p', { className: 'wege' }, a.telefon ? el('a', { href: 'tel:' + a.telefon.replace(/[^+\d]/g, '') }, zeichen('phone'), a.telefon) : null, a.email ? el('a', { href: 'mailto:' + encodeURIComponent(a.email).replace('%40', '@') }, zeichen('mail'), a.email) : null),
    el('div', { className: 'reihe' }, el('button', { type: 'button', className: 'knopf leise', onclick: () => verwirf(a) }, 'Löschen'), el('button', { type: 'button', className: 'knopf', onclick: ev => { ev.target.disabled = true; uebernimm(a); } }, 'Als Betrieb übernehmen'))))));
}
async function ladeAnfragen() {
  const lauf = speicher;
  try { const l = await konto.ladeAnfragen(); if (lauf !== speicher) return; anfragen = l; anfragenFehler = ''; }
  catch { if (lauf !== speicher) return; anfragenFehler = 'Neue Anfragen lassen sich gerade nicht laden.'; }
  zeichne();
}
async function uebernimm(a) {
  const id = dateiname(a.betrieb) || dateiname(a.name), da = betriebe.find(b => b.id.toLowerCase() === id.toLowerCase()), an = { ...a, tag: new Date(a.zeit).toLocaleDateString('sv-SE') };
  const eintragen = t => n.trageAnfrageEin(t, an, heute()); let ziel = da?.id;
  if (await speichere(async () => {
    if (da) await speicher.aendern(da.id, eintragen, 'Anfrage'); else ziel = await speicher.anlegen(id.slice(0, -3), eintragen);
    await konto.loescheAnfrage(a.id); anfragen = anfragen.filter(x => x.id !== a.id);
  }, { fertig: da ? 'Beim vorhandenen Betrieb eingetragen' : 'Betrieb angelegt' })) location.hash = zuBetrieb(ziel);
}
function verwirf(a) {
  frage(`Anfrage von ${a.betrieb} löschen?`, 'Die Anfrage ist danach endgültig weg.', () => speichere(async () => { await konto.loescheAnfrage(a.id); anfragen = anfragen.filter(x => x.id !== a.id); }, { fertig: 'Anfrage gelöscht' }));
}

/* ---------- Meldung aufs Handy bei neuen Anfragen ---------- */
const PUSH_KEY = 'BOu1bdZ9nV-wJfRYVEYRPb9F8I6spsdJ84Nol7hixg3dP1Kha6nJy2JFMDkb1wiYZ9VtzL_3bYOdpfw8NY56CNc'; // öffentlicher Teil, der geheime liegt bei Cloudflare
function meldeHinweis() {
  if (!matchMedia('(pointer: coarse)').matches) return null;
  if (self.Notification && self.PushManager) return Notification.permission === 'default' ? el('div', { className: 'feldkarte melden' }, el('p', {}, 'Soll dein Handy sich melden, wenn eine neue Anfrage kommt?'), el('button', { type: 'button', className: 'knopf', onclick: () => meldungenAn(false) }, 'Meldungen einschalten')) : null;
  return navigator.standalone === false ? el('div', { className: 'feldkarte melden' }, el('p', {}, 'Dein iPhone meldet neue Anfragen nur, wenn das CRM auf dem Home-Bildschirm liegt: in Safari auf Teilen tippen, dann auf „Zum Home-Bildschirm“. Öffne es danach von dort und melde dich einmal an.')) : null;
}
async function meldungenAn(leise) {
  if (!leise && await Notification.requestPermission() !== 'granted') { zeichne(); return melde('Meldungen sind nicht erlaubt. Du kannst sie in den Einstellungen deines Handys einschalten.', { schlecht: true }); }
  try {
    await navigator.serviceWorker.register('sw.js');
    const { pushManager: pm } = await navigator.serviceWorker.ready;
    const sub = await pm.getSubscription() || await pm.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(PUSH_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) });
    await konto.merkeGeraet(sub.toJSON(), !leise);
    if (!leise) melde('Meldungen sind an');
  } catch { if (!leise) melde('Das hat noch nicht geklappt. Beim nächsten Öffnen versucht es das CRM noch einmal.', { schlecht: true }); }
  if (!leise) zeichne();
}

const rund = max => { const r = Math.max(max, 1000) / 4, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 2.5, 5, 10].find(f => f * p >= r) * p * 4; };
function kurve(jahr, e, ziel) {
  const jetzt = heute().slice(0, 7), ziele = speicher.ziele();
  const w = Array.from({ length: 12 }, (_, i) => { const m = `${jahr}-${String(i + 1).padStart(2, '0')}`; return { m, ...n.einnahmenIm(betriebe, m), ziel: Number(ziele[m]) || 0 }; });
  // Ohne eigene Wahl: Ziel nur zeigen, solange es die Kurve nicht platt drückt
  const hoch = Math.max(...w.map(x => x.summe)), hochZiel = Math.max(...w.map(x => x.ziel)), mitZiel = zielAn ?? (!hoch || hochZiel <= hoch * 5);
  const max = rund(mitZiel ? Math.max(hoch, hochZiel) : hoch), hatZiel = w.some(x => x.ziel);
  const x = i => (i + .5) * 100, y = v => 300 - v / max * 300;
  // Waagerechte Tangenten: die Kurve schwingt nie über einen Monatswert hinaus oder unter null
  const linie = (von, bis) => w.slice(von, bis + 1).map((p, i) => i ? `C${x(von + i) - 50} ${y(w[von + i - 1].summe)} ${x(von + i) - 50} ${y(p.summe)} ${x(von + i)} ${y(p.summe)}` : `M${x(von)} ${y(p.summe)}`).join('');
  const bis = w.filter(p => p.m <= jetzt).length - 1;
  const strich = (d, klasse) => svg('path', { d, class: klasse, 'vector-effect': 'non-scaling-stroke' });
  const bild = svg('svg', { viewBox: '0 0 1200 300', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('path', { d: linie(0, 11) + 'L1150 300L50 300Z', class: 'flaeche' }),
    ...(mitZiel ? w.flatMap((p, i) => p.ziel ? [strich(`M${i * 100} ${y(p.ziel)}h100`, 'ziellinie')] : []) : []),
    ...(bis > 0 ? [strich(linie(0, bis), 'linie')] : []), ...(bis < 11 ? [strich(linie(Math.max(0, bis), 11), 'linie geplant')] : []));
  const spalte = (p, i) => {
    const name = new Date(p.m + '-15').toLocaleDateString('de-DE', { month: 'long' }), punkt = el('i', { className: 'punkt' }); punkt.style.bottom = p.summe / max * 100 + '%';
    return el('button', { type: 'button', 'data-k': p.m, 'aria-pressed': String(p.m === monat), 'aria-label': `${name}: ${euro(p.summe)}${p.m > jetzt ? ' geplant' : ''}${p.ziel ? `, Ziel ${euro(p.ziel)}` : ''}`, onclick: () => { monat = p.m; zeichne(); } }, punkt,
      el('span', { className: 'tipp' + (i > 5 ? ' links' : '') }, el('b', {}, euro(p.summe)), el('span', {}, `${name}${p.m > jetzt ? ', geplant' : ''}`), p.ziel ? el('span', {}, `Ziel ${euro(p.ziel)}`) : null),
      el('span', { className: 'monatname' }, name.slice(0, 1), el('span', {}, name.slice(1, 3))));
  };
  const blaettern = (d, name, text) => el('button', { type: 'button', className: 'rund', 'aria-label': text, 'data-k': name, onclick: () => { monat = monatPlus(monat, d); zeichne(); } }, zeichen(name));
  const posten = (t, b) => el('div', {}, el('dt', {}, t), el('dd', {}, euro(b)));
  return [
    kopfzeile('t-kurve', `Einnahmen ${jahr}`, el('div', { className: 'monat' }, blaettern(-1, 'chevron-left', 'Vorheriger Monat'), el('span', { 'aria-live': 'polite' }, monatName(monat)), blaettern(1, 'chevron-right', 'Nächster Monat'))),
    el('div', { className: 'legende' }, bis >= 0 ? el('span', {}, el('i', { className: 'l-ist' }), 'Eingenommen') : null, bis < 11 ? el('span', {}, el('i', { className: 'l-plan' }), 'Schon geplant') : null,
      hatZiel ? el('button', { type: 'button', 'data-k': 'zielan', 'aria-pressed': String(mitZiel), title: 'Ziel ein- oder ausblenden', onclick: () => { zielAn = !mitZiel; zeichne(); } }, el('i', { className: 'l-ziel' }), mitZiel ? 'Ziel ausblenden' : 'Ziel einblenden') : null),
    el('div', { className: 'diagramm' }, el('div', { className: 'skala', 'aria-hidden': 'true' }, ...[4, 3, 2, 1, 0].map(i => el('span', {}, euro(max / 4 * i)))),
      el('div', { className: 'plot' }, bild, el('div', { className: 'monate' }, ...w.map(spalte)))),
    el('dl', { className: 'posten' }, posten('Umsetzungen', e.umsetzung), posten('Betreuung', e.betreuung), posten('Anteil aus Leads', e.leads)),
    el('details', { 'data-k': 'ziel' }, el('summary', {}, ziel ? `Ziel für ${monatName(monat)} ändern` : `Ziel für ${monatName(monat)} setzen`),
      el('form', { className: 'form zeile-form', onsubmit: ev => { ev.preventDefault(); const f = ev.target, m = monat, b = Number(f.ziel.value); speichere(() => speicher.setzeZiel(m, b)).then(ok => { const d = $('uebersicht').querySelector('[data-k=ziel]'); if (ok && d) d.open = false; }); } },
        el('label', {}, 'Betrag in €', el('input', { name: 'ziel', type: 'number', min: 0, max: 9999999, step: 1, required: true, defaultValue: ziel || '' })), el('button', { className: 'knopf' }, 'Ziel speichern'))),
  ];
}

function besteBetriebe() {
  const l = betriebe.filter(b => b.status === 'gefunden').sort((a, b) => (b.potenzial || 0) - (a.potenzial || 0) || a.name.localeCompare(b.name, 'de')).slice(0, 6);
  if (!l.length) return [el('p', { className: 'nichts' }, 'Alle Betriebe sind kontaktiert. Zeit für neue Adressen.')];
  return [el('ul', { className: 'reihen' }, ...l.map(b => el('li', {}, el('a', { href: zuBetrieb(b.id) }, branchenbild(b),
    el('span', {}, el('strong', {}, b.name), el('small', {}, [b.branche, b.ort].filter(Boolean).join(', '))), punkteVon(Number(b.potenzial || 0))))))];
}
function ring() {
  const zahl = Object.fromEntries(Object.keys(n.STATUS).map(s => [s, betriebe.filter(b => b.status === s).length])), alle = betriebe.length;
  let start = 0; const teile = [];
  for (const [s, z] of Object.entries(zahl)) if (z) {
    const teil = z / alle * 100, luecke = z === alle ? 0 : Math.min(1.2, teil / 2);
    teile.push(svg('circle', { cx: 60, cy: 60, r: 50, pathLength: 100, class: 's-' + s, 'stroke-dasharray': `${teil - luecke} ${100 - teil + luecke}`, 'stroke-dashoffset': -start })); start += teil;
  }
  const stufen = ['kunde', 'angebot', 'kontaktiert'], dran = betriebe.filter(b => stufen.includes(b.status)).sort((a, b) => stufen.indexOf(a.status) - stufen.indexOf(b.status) || a.name.localeCompare(b.name, 'de'));
  return [
    el('div', { className: 'ringreihe' },
      el('div', { className: 'ring' }, svg('svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': Object.entries(zahl).map(([s, z]) => `${n.STATUS[s]} ${z}`).join(', ') }, svg('circle', { cx: 60, cy: 60, r: 50, class: 'spur' }), ...teile),
        el('p', {}, el('strong', {}, String(zahl.kunde)), zahl.kunde === 1 ? 'Kunde' : 'Kunden')),
      el('ul', { className: 'legendenliste' }, ...Object.entries(n.STATUS).map(([s, t]) => el('li', {}, el('a', zurStufe(s), el('i', { className: 'b-' + s }), el('span', {}, t), el('b', {}, String(zahl[s]))))))),
    dran.length ? el('ul', { className: 'werwo' }, ...dran.slice(0, 6).map(b => el('li', {}, el('a', { href: zuBetrieb(b.id) }, el('span', {}, b.name), el('small', {}, el('i', { className: 'b-' + b.status }), n.STATUS[b.status])))))
      : el('p', { className: 'nichts' }, 'Sobald du einen Betrieb kontaktierst, steht er hier mit seiner Stufe.'),
    dran.length > 6 ? el('p', { className: 'nichts' }, `und ${dran.length - 6} weitere`) : null,
  ].filter(Boolean);
}

/* ---------- Betriebe ---------- */
function liste(offen) {
  const q = $('suche').value.trim().toLowerCase();
  const s = betriebe
    .filter(b => (!filter || b.status === filter) && (!q || [b.name, b.ort, b.branche, b.ansprechperson].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.potenzial || 0) - (a.potenzial || 0) || a.name.localeCompare(b.name, 'de'));
  tausche($('filter'), 'filter', [['', 'Alle'], ...Object.entries(n.STATUS)].map(([k, t]) =>
    el('button', { type: 'button', 'data-k': 'f' + k, 'aria-pressed': String(filter === k), onclick: () => { filter = k; if (weg().id && innerWidth <= 900) location.hash = '#/betriebe'; else zeichne(); } },
      t, el('b', {}, String(k ? betriebe.filter(b => b.status === k).length : betriebe.length)))));
  tausche($('liste'), 'liste', s.length ? s.map(b => {
    const p = Number(b.potenzial || 0);
    return el('li', {}, el('a', { href: zuBetrieb(b.id), 'data-k': b.id, 'aria-current': String(b === offen) },
      el('strong', {}, b.name), punkteVon(p),
      el('small', {}, [b.branche, b.ort].filter(Boolean).join(', ')),
      el('small', {}, n.STATUS[b.status]), n.entwurfVon(b) && el('small', { className: 'seite-da' }, 'Neue Webseite online')));
  }) : [el('li', { className: 'nichts' }, q ? 'Kein Betrieb passt zur Suche.' : filter ? `Noch kein Betrieb in der Stufe „${n.STATUS[filter]}“.` : 'Noch kein Betrieb. Lege oben den ersten an.')]);
}

function punkte(zeilen) {
  if (!zeilen.length) return el('p', { className: 'nichts' }, 'Noch nichts eingetragen.');
  return el('ul', { className: 'text' }, ...zeilen.map(z => el('li', {}, z.replace(/^\s*- /, '').replace(/^(\d{4}-\d{2}-\d{2}):/, (_, d) => datum(d) + ':'))));
}
/* ---------- Rechner fürs Kundengespräch ---------- */
// Safari am iPhone bewegt einen Regler nur, wenn man genau den Knopf trifft. Hier greift die ganze Zeile.
// Ein Wisch nach oben oder unten scrollt weiter die Seite und ändert nichts. Tastatur und Vorlesen bleiben beim Regler selbst
function greifbar(regler) {
  const knopf = 30; // wie --knopf in style.css
  let zug = null;
  const setze = wert => { const alt = regler.value; regler.value = wert; if (regler.value !== alt) regler.dispatchEvent(new Event('input', { bubbles: true })); };
  const folge = e => { const r = regler.getBoundingClientRect(); setze((e.clientX - zug.daneben - r.left - knopf / 2) / (r.width - knopf) * regler.max); };
  return el('div', { className: 'griff',
    onmousedown: e => e.preventDefault(),
    onpointerdown: e => {
      if (zug || e.button) return;
      const r = regler.getBoundingClientRect(), d = e.clientX - (r.left + knopf / 2 + regler.value / regler.max * (r.width - knopf));
      zug = { id: e.pointerId, x: e.clientX, vorher: regler.value, daneben: Math.abs(d) < knopf ? d : 0, los: e.pointerType === 'mouse' };
      e.currentTarget.setPointerCapture(e.pointerId);
      if (zug.los) regler.focus({ preventScroll: true }); else document.activeElement?.blur(); // am Handy geht so die Tastatur zu, ohne Rahmen um den Regler
      if (zug.los) folge(e);
    },
    onpointermove: e => { if (e.pointerId !== zug?.id) return; zug.los ||= Math.abs(e.clientX - zug.x) > 3; if (zug.los) folge(e); },
    onpointerup: e => { if (e.pointerId === zug?.id) { folge(e); zug = null; } },
    onpointercancel: e => { if (e.pointerId === zug?.id) { setze(zug.vorher); zug = null; } } }, regler);
}
// Aus dem Menü geöffnet gehört er zu keinem Betrieb. Seine Zahlen bleiben dann auf diesem Gerät
const RECHNER_HIER = 'dk-crm-rechner';
function rechner(b) {
  if (!b) return tausche($('rechner'), '', el('p', { className: 'nichts' }, 'Diesen Betrieb gibt es nicht mehr. ', el('a', { href: '#/betriebe' }, 'Alle Betriebe')));
  const w = n.rechnerWerte(b, betriebe.find(x => x.rechner) || { rechner: localStorage.getItem(RECHNER_HIER) }), ausgabe = el('div', { className: 'ergebnis' }), stand = el('output', { className: 'stand' });
  const lies = f => Object.fromEntries(Object.keys(n.RECHNER).map(k => [k, Math.max(0, Number(f[k].value) || 0)]));
  // Schieben oder eintippen: gespeichert wird die Zahl, der Regler folgt ihr
  const regler = (name, titel, einheit, max, step) => el('div', { className: 'regler ' + name },
    el('label', {}, el('span', {}, titel), el('span', { className: 'wert' }, el('input', { name, type: 'number', min: 0, max: 9999999, step: 'any', inputMode: 'decimal', autocomplete: 'off', defaultValue: w[name], 'data-k': 'r' + name, onfocus: e => e.target.select() }), einheit)),
    greifbar(el('input', { type: 'range', min: 0, max, step, 'aria-label': titel, 'data-zu': name, oninput: e => { form[name].value = e.target.value; } })));
  const neu = e => {
    const x = lies(form), r = n.rechne(x);
    // Dieser Regler reicht immer deutlich über den Punkt hinaus, ab dem es sich rechnet, auch wenn ein Kunde wenig bringt
    form.querySelector('[data-zu=mehr]').max = Math.max(10, Math.ceil(r.noetig / 12 * 3));
    for (const i of form.querySelectorAll('[data-zu]')) { if (i !== e?.target) i.value = x[i.dataset.zu]; i.style.setProperty('--stand', i.value / i.max); }
    ausgabe.replaceChildren(...ergebnis(x, r));
    stand.hidden = !r.gewinn; stand.replaceChildren(...uebrig(r));
  };
  const form = el('form', { className: 'rechnung', oninput: neu, onsubmit: e => { e.preventDefault(); const t = n.rechnerText(lies(form)); if (!b.id) { localStorage.setItem(RECHNER_HIER, t); for (const i of form.querySelectorAll('[type=number]')) i.defaultValue = i.value; return melde('Auf diesem Gerät gespeichert'); } sichern(b.id, s => n.setze(s, 'rechner', t), 'rechner', { fertig: 'Zahlen gespeichert' }); } },
    el('div', { className: 'eingaben' },
      el('fieldset', { className: 'feldkarte' }, el('legend', {}, 'Ihr Betrieb'),
        regler('mehr', 'Neue Kunden im Monat', '', 10, 1), regler('auftrag', 'Ein Kunde bringt im Schnitt', '€', 20000, 50), regler('anteil', 'Davon bleibt Ihnen nach allen Kosten', '%', 100, 1)),
      el('fieldset', { className: 'feldkarte' }, el('legend', {}, 'Ihre Investition'),
        regler('einmalig', 'Einmalig', '€', 15000, 50), regler('monatlich', 'Betreuung im Monat', '€', 1500, 10), regler('werbung', 'Werbebudget im Monat', '€', 2000, 50))),
    el('div', { className: 'feldkarte' }, ausgabe),
    el('button', { className: 'knopf leise' }, 'Zahlen speichern'), stand);
  tausche($('rechner'), b.id || 'menue',
    el('a', { href: b.id ? zuBetrieb(b.id) : '#/', className: 'zurueck' }, zeichen('chevron-left'), 'Zurück'),
    el('header', {}, el('h1', { tabIndex: -1 }, 'Rechnet sich das für Ihren Betrieb?'), el('p', {}, b.name || 'Mit Ihren eigenen Zahlen')),
    form,
    el('p', { className: 'nichts' }, 'Ein Rechenbeispiel mit Ihren eigenen Angaben, keine Zusage. Gezählt werden nur Kunden, die neu dazukommen. Wie viele das sind, zeigt erst die Messung. Alle Beträge ohne Mehrwertsteuer.'));
  neu(); // erst jetzt, tausche() hat angefangene Eingaben zurückgeholt
}
const ganz = v => euro(Math.round(v) || 0), minus = v => v < 0 ? 'minus' : 'plus';
const uebrig = r => [['Übrig im Monat', r.monat], ['Übrig im ersten Jahr', r.jahr1]].map(([t, v]) => el('div', { className: minus(v) }, el('span', {}, t), el('b', {}, ganz(v))));
function ergebnis(x, r) {
  if (!r.gewinn) return [el('p', { className: 'nichts' }, 'Schieben Sie die Regler auf Ihre Werte, dann sehen Sie hier das Ergebnis.')];
  const monate = m => mehrzahl(m, 'Monat', 'Monaten');
  const zeile = (t, monat, jahr, klasse = '') => el('tr', { className: klasse }, el('th', { scope: 'row' }, t), el('td', {}, monat), el('td', {}, jahr));
  const max = rund(Math.max(r.monate[11].verdient, r.monate[11].gezahlt)), y = v => 300 - v / max * 300;
  const linie = k => svg('path', { d: r.monate.map((m, i) => `${i ? 'L' : 'M'}${i * 100 + 50} ${y(m[k])}`).join(''), class: 'linie ' + k, 'vector-effect': 'non-scaling-stroke' });
  return [
    el('div', { className: 'gross-zahlen' }, ...uebrig(r)),
    el('table', {}, el('thead', {}, el('tr', {}, el('td', {}), el('th', { scope: 'col' }, 'Im Monat'), el('th', { scope: 'col' }, 'Im ersten Jahr'))),
      el('tbody', {}, zeile('Neuer Umsatz', ganz(r.umsatz), ganz(12 * r.umsatz)), zeile('Davon bleibt Ihnen', ganz(r.plus), ganz(12 * r.plus)),
        zeile('Betreuung und Werbung', ganz(-r.laufend), ganz(-12 * r.laufend)), zeile('Einmalig', '', ganz(-x.einmalig)), zeile('Übrig', ganz(r.monat), ganz(r.jahr1), 'strich'))),
    el('p', {}, `Ab dem zweiten Jahr ${r.jahr2 < 0 ? 'fehlen' : 'bleiben'} ${ganz(Math.abs(r.jahr2))} im Jahr${r.jahr2 < 0 ? '' : ' übrig'}.${r.kosten ? ` Mit ${r.noetig} neuen Kunden ist das erste Jahr bezahlt.` : ''}`),
    el('div', { className: 'legende' }, el('span', {}, el('i', { className: 'verdient' }), 'Was Ihnen zusätzlich bleibt'), el('span', {}, el('i', { className: 'gezahlt' }), 'Was Sie gezahlt haben')),
    el('div', { className: 'diagramm' }, el('div', { className: 'skala', 'aria-hidden': 'true' }, ...[4, 3, 2, 1, 0].map(i => el('span', {}, euro(max / 4 * i)))),
      el('div', { className: 'plot' }, svg('svg', { viewBox: '0 0 1200 300', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, linie('gezahlt'), linie('verdient')),
        el('div', { className: 'monate' }, ...r.monate.map((m, i) => el('button', { type: 'button', 'aria-label': `Nach ${monate(i + 1)}: ${ganz(m.verdient)} zusätzlich geblieben, ${ganz(m.gezahlt)} gezahlt` },
          el('span', { className: 'tipp' + (i > 5 ? ' links' : '') }, el('b', {}, `Nach ${monate(i + 1)}`), el('span', {}, `Bleibt zusätzlich ${ganz(m.verdient)}`), el('span', {}, `Gezahlt ${ganz(m.gezahlt)}`)), el('span', { className: 'monatname' }, i + 1)))))),
    el('p', { className: 'nichts achse' }, 'Monate seit dem Start'),
  ];
}

async function ladePreise() {
  const lauf = fb;
  lauf.preise = 'Preis lädt …';
  try { lauf.leistungen ||= await lauf.zugang.leistungen(); lauf.preise = ''; } catch (e) { lauf.preise = e.message; }
  if (lauf === fb) zeichne();
}
// Überblick je Betrieb: oben was eingebaut ist, darunter alle Bereiche mit ihren Verbindungen, Fehlendes grau
function ueberblick(b) {
  if (!b || b.fehler) return tausche($('ueberblick'), '', el('p', { className: 'nichts' }, b ? b.fehler + ' ' : 'Diesen Betrieb gibt es nicht mehr. ', el('a', { href: '#/betriebe' }, 'Alle Betriebe')));
  const karten = n.ueberblick(b).filter(k => k.stand !== 'nein'), an = k => k?.stand === 'hat', kennung = k => 'k-' + karten.indexOf(k);
  const verbunden = k => [...Object.entries(k.geht || {}).map(([name, wie]) => [wie, karten.find(x => x.name === name)]),
    ...karten.filter(x => x.geht?.[k.name]).map(x => ['von', x])].filter(([, x]) => x);
  const fertig = art => karten.filter(k => an(k) && k.art === art).map(k => k.name).join(', ') || 'noch nichts';
  const schalte = (k, ja) => sichern(b.id, t => n.baueEin(t, k.name, ja ? 'hat' : '', heute()), 'Überblick', { fertig: ja ? 'Eingebaut, steht im Verlauf' : 'Nicht mehr eingebaut', zurueck: () => sichern(b.id, t => n.nimmZurueck(t, b, k.name), 'Überblick') });
  const stand = k => an(k) ? `${k.art === 'verbessert' ? 'Verbessert' : 'Automatisiert'} seit ${datum(k.datum)}` : k.stand === 'arbeit' ? 'In Arbeit' : k.stand === 'angeboten' ? 'Angeboten, noch nicht eingebaut' : 'Noch nicht eingebaut';
  const entwurf = n.entwurfVon(b), hatEntwurf = k => entwurf && k.name === 'Neue Webseite' && !an(k);
  const kurz = k => [k.stand === 'arbeit' && 'In Arbeit', hatEntwurf(k) && 'Entwurf online'].filter(Boolean).join(', '), inArbeit = karten.filter(k => k.stand === 'arbeit').length;
  const zeige = k => { const d = $(kennung(k)); d.open = true; d.querySelector('summary').focus(); };
  if (fb.zugang && !fb.leistungen && !fb.preise) ladePreise();
  const preisVon = fb.leistungen && n.preise(fb.leistungen), zeile = (was, betrag) => el('p', { className: 'k-preis' }, was + ' ', el('strong', {}, betrag));
  const preis = k => {
    if (!preisVon) return el('p', { className: 'k-preis' }, !fb.bereit ? 'Preis lädt …' : fb.zugang ? fb.preise : fb.fehler || 'Für den Preis zuerst im Betrieb FastBill verbinden.');
    const { einmalig, retainer, danach, stufen = [] } = preisVon(k.name), mit = n.zusammenMit(b, k.name), dazu = mit && preisVon(mit).einmalig, dabei = retainer && (!danach || karten.some(x => x.name === danach));
    if (stufen.length) return stufen.map(([stufe, betrag]) => zeile(stufe + ':', euro(betrag) + ' im Monat'));
    if (!einmalig && !dabei) return el('p', { className: 'k-preis' }, 'Noch kein eigener Preis in FastBill');
    return [einmalig ? zeile('Einmalig:', euro(einmalig)) : null, einmalig && dazu ? zeile(`Zusammen mit ${mit}:`, euro(einmalig + dazu)) : null, dabei ? zeile(danach ? `Retainer danach, ${danach}:` : 'Retainer:', euro(retainer) + ' im Monat') : null];
  };
  // Zu sehen ist nur die Überschrift, der Rest klappt auf. Immer nur eine Karte ist offen
  const karte = k => el('li', {}, el('details', { id: kennung(k), name: 'karte', 'data-k': 'd' + k.name, className: an(k) ? 'an' : k.stand === 'arbeit' ? 'arbeitet' : 'aus', ontoggle: e => e.target.open && e.target.querySelector('.k-inhalt').scrollIntoView({ block: 'nearest' }) },
    el('summary', { 'aria-label': [k.name, stand(k), hatEntwurf(k) && 'Entwurf online'].filter(Boolean).join(', ') }, zeichen(k.icon), el('strong', {}, k.name, kurz(k) ? el('small', {}, kurz(k)) : null), zeichen('chevron-right')),
    el('div', { className: 'k-inhalt' },
      k.text ? el('p', {}, k.text) : null,
      preis(k),
      el('p', { className: 'k-stand' }, stand(k)),
      hatEntwurf(k) ? el('a', { className: 'knopf mit-bild k-entwurf', href: entwurf, target: '_blank', rel: 'noopener noreferrer' }, zeichen('globe'), 'Entwurf ansehen') : null,
      el('ul', { className: 'k-wege', 'aria-label': 'Verknüpft mit' }, ...verbunden(k).map(([wie, x]) => el('li', {}, el('button', { type: 'button', className: an(k) && an(x) ? 'an' : '', onclick: () => zeige(x) }, el('small', {}, wie), ' ', x.name)))),
      el('label', {}, el('input', { type: 'checkbox', checked: an(k), 'data-k': 'e' + k.name, 'aria-label': `${k.name} eingebaut`, onchange: e => schalte(k, e.target.checked) }), 'Eingebaut'))));
  const spalten = n.SPALTEN.map(s => ({ ...s, karten: karten.filter(k => k.spalte === s.name).sort((x, y) => an(y) - an(x)) })).filter(s => s.karten.length), breite = spalten.length * 100;
  tausche($('ueberblick'), b.id,
    el('a', { href: zuBetrieb(b.id), className: 'zurueck' }, zeichen('chevron-left'), 'Zurück zum Betrieb'),
    el('header', { className: 'wurzel' }, el('h1', { tabIndex: -1 }, b.name),
      el('p', {}, el('b', {}, 'Verbessert: '), fertig('verbessert')), el('p', {}, el('b', {}, 'Automatisiert: '), fertig('automatisiert')),
      el('small', {}, `${karten.filter(an).length} von ${karten.length} eingebaut${inArbeit ? `, ${inArbeit} in Arbeit` : ''}`)),
    svg('svg', { class: 'aeste', viewBox: `0 0 ${breite} 60`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ...spalten.map((s, i) => svg('path', { class: s.karten.some(an) ? 'an' : '', d: `M${breite / 2} 0C${breite / 2} 45 ${i * 100 + 50} 15 ${i * 100 + 50} 60` }))),
    el('div', { className: 'bereiche' }, ...spalten.map(s => el('section', { className: s.karten.some(an) ? 'an' : '' },
      el('h2', {}, zeichen(s.icon), el('span', {}, s.name, el('small', {}, `${s.karten.filter(an).length} von ${s.karten.length}`))), el('ul', { className: 'karten' }, ...s.karten.map(karte))))),
    el('p', { className: 'k-legende' }, el('span', { className: 'an' }, 'Eingebaut'), el('span', { className: 'arbeitet' }, 'In Arbeit'), el('span', {}, 'Noch nicht eingebaut')));
}
$('ueberblick').onclick = e => { if (!e.target.closest('details')) for (const d of $('ueberblick').querySelectorAll('details[open]')) d.open = false; };

const block = (titel, ...inhalt) => el('section', { className: 'feldkarte' }, el('h3', {}, titel), ...inhalt);
const entferner = (b, titel, zeile, name) => el('button', { type: 'button', className: 'rund', 'aria-label': `${name} entfernen`, title: 'Entfernen', onclick: () => entfernen(b, titel, zeile) }, zeichen('x'));

/* ---------- Was er schon hat und was noch offen ist ---------- */
function leistungen(b) {
  const zahl = s => n.LEISTUNGEN.filter(l => (b.leistungen[l.name]?.stand || '') === s).length, naechste = n.naechsteLeistung(b);
  const kachel = l => {
    const { stand = '', datum: tag } = b.leistungen[l.name] || {};
    const wahl = el('select', { 'aria-label': `Stand ${l.name}`, 'data-k': 'l' + l.name, onchange: e => {
      const neu = e.target.value; e.target.defaultValue = neu; // gespeicherter Stand zählt, nicht die Auswahl
      sichern(b.id, t => neu === 'hat' ? n.merkeLeistungen(t, [l.name], neu, heute()) : n.setzeLeistung(t, l.name, neu, heute()), l.name);
    } }, ...Object.entries(n.ANGEBOTEN).map(([k, t]) => el('option', { value: k, selected: k === stand }, t)));
    wahl.defaultValue = stand;
    return el('li', { className: 'l-' + (stand || 'offen') }, el('div', {}, zeichen(l.icon), el('strong', {}, l.name)), el('small', {}, l.nutzen),
      el('div', { className: 'wohin' }, ...n.wohin(b, l.name, konto.email()).map(([text, href]) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${text}, ${l.name}` }, text, zeichen('chevron-right')))), wahl, tag ? el('small', {}, `seit ${datum(tag)}`) : null);
  };
  return el('section', { className: 'feldkarte angebotskarte' },
    el('div', { className: 'kartenkopf' }, el('h3', {}, 'Was du anbieten kannst'), el('small', {}, `${zahl('hat')} hat er, ${zahl('arbeit') ? zahl('arbeit') + ' in Arbeit, ' : ''}${zahl('angeboten')} angeboten, ${zahl('')} offen`)),
    naechste ? el('p', {}, 'Als Nächstes anbieten: ', el('strong', {}, [naechste.name, n.zusammenMit(b, naechste.name)].filter(Boolean).join(' und '))) : null,
    el('ul', {}, ...n.LEISTUNGEN.map(kachel)));
}

/* ---------- Angebote und Rechnungen (FastBill) ---------- */
// Holt Angebote und Rechnungen und trägt neu bezahlte Rechnungen als Einnahme ein. FastBill erlaubt nur wenige Abfragen je Stunde
async function abgleich(sofort) {
  const lauf = fb;
  if (!lauf.zugang || (!sofort && Date.now() - lauf.zeit < 6e5)) return;
  lauf.zeit = Date.now();
  try {
    const stand = await lauf.zugang.belege();
    if (lauf !== fb) return; // inzwischen abgemeldet
    fb.stand = stand; fb.fehler = '';
    for (const r of stand.rechnungen.filter(r => r.TYPE === 'outgoing' && r.STATE === 'paid')) {
      const b = betriebe.find(x => x.fastbill_kunde === String(r.CUSTOMER_ID)), id = String(r.INVOICE_ID);
      if (!b || (b.fastbill_gebucht || '').split(' ').includes(id)) continue;
      const tag = [r.PAID_DATE, r.INVOICE_DATE].map(d => String(d).slice(0, 10)).find(d => d >= '2020');
      await sichern(b.id, t => n.merkeLeistungen(n.bucheRechnung(t, id, einmalig(r), tag, `Rechnung ${r.INVOICE_NUMBER}`), r.ITEMS.map(p => p.DESCRIPTION), 'hat', tag || heute()), 'Rechnung bezahlt', { fertig: `Rechnung ${r.INVOICE_NUMBER} ist bezahlt` });
    }
  } catch (e) { if (lauf !== fb) return; fb.fehler = e.message; fb.zeit = 0; }
  zeichne();
}
async function ladeFastbill() {
  const lauf = fb;
  try { const z = await konto.ladeZugang('fastbill'); if (lauf !== fb) return; if (z?.schluessel) fb.zugang = new FastBill(z); }
  catch (e) { if (lauf !== fb) return; fb.fehler = e.message; }
  fb.bereit = true; zeichne(); await abgleich();
}
function belege(b) {
  const verbinden = text => el('button', { type: 'button', className: 'knopf leise', onclick: frageFastbill }, text);
  if (!fb.bereit) return block('Angebote und Rechnungen', el('p', { className: 'nichts' }, 'Lädt …'));
  if (!fb.zugang) return block('Angebote und Rechnungen', el('p', { className: fb.fehler ? 'spaet' : 'nichts' }, fb.fehler || 'Verbinde einmal dein FastBill-Konto. Danach erstellst du Angebote direkt hier.'), verbinden('FastBill verbinden'));
  const meine = (l, art) => (b.fastbill_kunde && fb.stand ? fb.stand[l] : []).filter(x => String(x.CUSTOMER_ID) === b.fastbill_kunde).map(x => ({ x, ...art(x) }));
  const zeilen = [
    ...meine('angebote', x => ({ tag: x.ESTIMATE_DATE, titel: `Angebot ${x.ESTIMATE_NUMBER}`, stand: ANGEBOT[x.STATE], link: x.DOCUMENT_URL, ziel: 'PDF ansehen', offen: !['invoiced', 'rejected'].includes(x.STATE) })),
    ...meine('rechnungen', x => ({ tag: x.INVOICE_DATE, titel: x.TYPE === 'draft' ? 'Rechnung' : `${x.TYPE === 'credit' ? 'Storno' : 'Rechnung'} ${x.INVOICE_NUMBER}`, stand: RECHNUNG[x.STATE], link: x.DETAILS_URL, ziel: x.TYPE === 'draft' ? 'Prüfen und abschließen' : 'In FastBill öffnen', spaet: x.STATE === 'overdue' })),
  ].sort((p, q) => q.tag.localeCompare(p.tag));
  const inRechnung = async (ev, a) => {
    ev.target.disabled = true; melde('Bereitet Rechnung vor …');
    try { await fb.zugang.rechnung(a); melde('Entwurf liegt in FastBill'); } catch (e) { melde(e.message, { schlecht: true }); }
    await abgleich(true);
  };
  return block('Angebote und Rechnungen',
    fb.fehler ? el('p', { className: 'spaet' }, fb.fehler) : null,
    !fb.stand && !fb.fehler ? el('p', { className: 'nichts' }, 'Lädt …') : null,
    fb.stand && !zeilen.length ? el('p', { className: 'nichts' }, 'Noch kein Angebot für diesen Betrieb.') : null,
    zeilen.length ? el('ul', { className: 'belege' }, ...zeilen.map(z => el('li', {},
      el('div', {}, el('strong', {}, z.titel), el('b', {}, euro(Number(z.x.TOTAL)))),
      el('small', { className: z.spaet ? 'spaet' : '' }, `${z.stand || z.x.STATE}, ${datum(z.tag.slice(0, 10))}`),
      el('div', { className: 'tun' },
        /^https:\/\/my\.fastbill\.com\//.test(z.link) ? el('a', { href: z.link, target: '_blank', rel: 'noopener noreferrer' }, z.ziel) : null,
        z.offen ? el('button', { type: 'button', className: 'textknopf', onclick: ev => inRechnung(ev, z.x) }, 'Rechnung vorbereiten') : null)))) : null,
    el('div', { className: 'weiter' }, el('button', { type: 'button', className: 'knopf', onclick: () => schreibeAngebot(b) }, 'Angebot erstellen'),
      fb.fehler ? verbinden('Neu verbinden') : null,
      el('button', { type: 'button', className: 'textknopf', onclick: ev => { ev.target.disabled = true; melde('Aktualisiert …'); abgleich(true).then(() => fb.fehler ? melde(fb.fehler, { schlecht: true }) : melde('Aktualisiert')); } }, 'Aktualisieren')));
}

const hinweisIn = (form, text) => { const h = form.querySelector('.hinweis'); h.textContent = text; h.hidden = !text; if (text) h.scrollIntoView({ block: 'nearest' }); };
function frageFastbill() {
  const f = $('fastbill-form'); f.reset(); f.email.value = konto.email(); hinweisIn(f, ''); $('fastbill').showModal();
}
async function schreibeAngebot(b) {
  const f = $('angebot-form'), d = $('angebot'), zugang = fb.zugang, geld = { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' };
  $('angebot-titel').textContent = `Angebot für ${b.name}`; hinweisIn(f, ''); $('angebot-senden').disabled = true;
  $('angebot-inhalt').replaceChildren(el('p', { className: 'nichts' }, 'Lädt deine Leistungen …')); d.showModal();
  try { fb.leistungen ||= await zugang.leistungen(); } catch (e) { return hinweisIn(f, e.message); }
  if (zugang !== fb.zugang) return;
  const a = anschrift(b.adresse, b.ort), feld = (name, titel, wert, eig = {}) => el('label', {}, titel, el('input', { name, defaultValue: wert || '', autocomplete: 'off', ...eig }));
  const zeilen = fb.leistungen.map(l => ({ l, an: el('input', { type: 'checkbox' }), menge: el('input', { ...geld, min: 0.01, defaultValue: 1, 'aria-label': `Menge ${l.TITLE}` }), preis: el('input', { ...geld, defaultValue: Number(l.UNIT_PRICE), 'aria-label': `Preis ${l.TITLE} in Euro` }) }));
  const eigen = { text: el('input', { maxLength: 200, autocomplete: 'off' }), preis: el('input', { ...geld }) }, summe = el('strong', { 'aria-live': 'polite' });
  const gewaehlt = () => [
    ...zeilen.filter(z => z.an.checked).map(z => ({ text: [z.l.TITLE, z.l.DESCRIPTION].filter(Boolean).join('\n'), menge: Number(z.menge.value), einheit: z.l.UNIT, preis: Number(z.preis.value) })),
    ...(eigen.text.value.trim() ? [{ text: eigen.text.value.trim(), menge: 1, einheit: 'pauschal', preis: Number(eigen.preis.value) }] : [])];
  const gesamt = () => Math.round(gewaehlt().reduce((x, p) => x + p.menge * p.preis, 0) * 100) / 100;
  const rechne = () => { for (const z of zeilen) z.menge.disabled = z.preis.disabled = !z.an.checked; eigen.preis.required = !!eigen.text.value.trim(); eigen.text.required = !!eigen.preis.value; summe.textContent = euro(gesamt()); };
  $('angebot-inhalt').replaceChildren(...[
    b.fastbill_kunde ? null : el('div', { className: 'form paar' }, feld('firma', 'Firma', b.name, { required: true }), feld('strasse', 'Straße und Hausnummer', a.strasse, { required: true }), feld('plz', 'Postleitzahl', a.plz, { required: true, pattern: '\\d{5}', inputMode: 'numeric' }), feld('ort', 'Ort', a.ort, { required: true }), feld('email', 'E-Mail', b.email, { type: 'email' })),
    el('ul', { className: 'leistungen' }, ...zeilen.map(z => el('li', {}, el('label', {}, z.an, el('span', {}, z.l.TITLE, z.l.UNIT ? el('small', {}, z.l.UNIT) : null)), z.menge, el('span', { 'aria-hidden': 'true' }, '×'), z.preis, el('span', { 'aria-hidden': 'true' }, '€')))),
    fb.leistungen.length ? null : el('p', { className: 'nichts' }, 'In FastBill sind noch keine Leistungen angelegt.'),
    el('div', { className: 'form eigene' }, el('label', {}, 'Eigene Position', eigen.text), el('label', {}, 'Preis in €', eigen.preis)),
    el('p', { className: 'summe' }, 'Gesamt', summe)].filter(Boolean));
  $('angebot-inhalt').oninput = () => { hinweisIn(f, ''); rechne(); }; rechne(); $('angebot-senden').disabled = false;
  f.onsubmit = async ev => {
    ev.preventDefault(); const positionen = gewaehlt(), betrag = gesamt(), knopf = $('angebot-senden');
    if (!betrag) return hinweisIn(f, 'Wähle mindestens eine Leistung mit Preis aus.');
    knopf.disabled = true; hinweisIn(f, '');
    try {
      let kunde = b.fastbill_kunde;
      if (!kunde) {
        kunde = await zugang.kunde(Object.fromEntries(['firma', 'strasse', 'plz', 'ort', 'email'].map(k => [k, f.elements[k].value.trim()])));
        await speicher.aendern(b.id, t => n.setze(t, 'fastbill_kunde', kunde), 'FastBill-Kunde'); b.fastbill_kunde = kunde;
      }
      const nr = await zugang.angebot(kunde, positionen, inTagen(30));
      d.close();
      await sichern(b.id, t => n.merkeLeistungen(n.protokolliere(n.setze(t, 'angebotswert', String(betrag)), `Angebot ${nr} über ${euro(betrag)} erstellt`, heute()), positionen.map(p => p.text), 'angeboten', heute()), `Angebot ${nr}`, { fertig: `Angebot ${nr} erstellt` });
      await abgleich(true);
    } catch (e) { if (d.open) hinweisIn(f, e.message); else melde(e.message, { schlecht: true }); }
    finally { knopf.disabled = false; }
  };
}

function karte(b) {
  const id = weg().id;
  if (!b) return tausche($('karte'), '', el('p', { className: 'nichts' }, id && betriebe.length ? 'Diesen Betrieb gibt es nicht mehr.' : 'Wähle links einen Betrieb aus.'));
  const link = s => /^https?:\/\//i.test(s || '') ? s : '', web = link(b.webseite), entwurf = n.entwurfVon(b), extern = { target: '_blank', rel: 'noopener noreferrer' }, iphone = /iPhone/.test(navigator.userAgent);
  const kontakt = (icon, text, href, mehr = {}) => el('a', { href, ...mehr }, zeichen(icon), el('span', {}, text));
  const setzen = (name, wert) => sichern(b.id, t => n.setze(t, name, wert), name);
  // Beim Tippen eines Jahres entstehen kurz Daten wie 0002, die nicht speichern
  const fertigesDatum = i => !i.value || i.value >= '2020';
  const feld = (name, titel, eig = {}) => el('label', {}, titel, el('input', { defaultValue: b[name] || '', 'data-k': name, autocomplete: 'off', ...eig, onchange: e => { if (e.target.type !== 'date' || fertigesDatum(e.target)) if (e.target.reportValidity()) setzen(name, e.target.value); } }));
  const geld = { type: 'number', min: 0, step: '0.01', inputMode: 'decimal' };
  const formular = (klasse, tun, ...kinder) => el('form', { className: 'form zeile-form ' + klasse, onsubmit: e => { e.preventDefault(); tun(e.target); } }, ...kinder);
  const wahl = (name, titel, optionen, wert, tun) => el('fieldset', { className: 'wahl' }, el('legend', {}, titel), el('div', {}, ...optionen.map(([k, t]) => el('label', {},
    el('input', { type: 'radio', name, value: k, checked: String(wert || '') === k, 'data-k': name + k, onchange: () => tun(k) }), el('span', {}, t)))));

  const istKunde = b.status === 'kunde' || b.einnahmen.length || b.leads.length || b.betreuung;
  const jetzt = heute().slice(0, 7);

  const sammlung = (titel, zeilen, neu) => block(titel,
    zeilen.length ? el('ul', { className: 'aufgaben' }, ...zeilen.map(z => { const { text, datum: tag } = n.punkt(z); return el('li', { className: 'aufgabe' }, el('span', {}, text, tag ? el('small', {}, `eingebaut am ${datum(tag)}`) : null), entferner(b, titel, z, text)); })) : el('p', { className: 'nichts' }, 'Noch nichts festgelegt.'),
    formular('', f => sichern(b.id, t => n.neuerStrich(t, titel, f.punkt.value), titel, { form: f }), el('label', {}, neu, el('input', { name: 'punkt', required: true, maxLength: 200, autocomplete: 'off', 'data-k': titel })), el('button', { className: 'knopf leise' }, 'Hinzufügen')));
  const geldblock = block('Geld',
          el('div', { className: 'form paar' }, feld('angebotswert', 'Angebot in €', geld),
            ...(istKunde ? [feld('lead_preis', 'Preis pro Lead in €', geld), feld('betreuung', 'Betreuung im Monat in €', geld), feld('betreuung_ab', 'Betreuung ab', { type: 'date' }), feld('betreuung_bis', 'Betreuung bis (leer: läuft weiter)', { type: 'date' })] : [])),
          !istKunde ? el('p', { className: 'nichts' }, 'Betreuung, Leads und Einnahmen erscheinen hier, sobald der Betrieb Kunde ist.') : null,
          istKunde && b.betreuung && !b.betreuung_ab ? el('p', { className: 'spaet' }, 'Trage ein, ab wann die Betreuung läuft. Vorher zählt sie nicht mit.') : null);

  tausche($('karte'), b.id,
    el('a', { href: '#/betriebe', className: 'zurueck' }, zeichen('chevron-left'), 'Alle Betriebe'),
    el('header', {}, el('h2', { tabIndex: -1 }, b.name), el('p', {}, [b.branche, b.ort, b.ansprechperson].filter(Boolean).join(', '))),
    b.fehler ? el('p', { className: 'spaet' }, b.fehler) : el('a', { className: 'knopf mit-bild zum-ueberblick', href: zuUeberblick(b.id) }, zeichen('network'), 'Übersicht öffnen'),
    el('div', { className: 'kontakt' },
      entwurf && kontakt('globe', 'Neue Webseite ansehen', entwurf, { ...extern, className: 'neu' }),
      b.telefon && kontakt('phone', b.telefon, 'tel:' + b.telefon.replace(/[^\d+]/g, '')),
      b.mobil && kontakt('smartphone', b.mobil, 'tel:' + b.mobil.replace(/[^\d+]/g, '')),
      b.whatsapp && kontakt('message-circle', 'WhatsApp', 'https://wa.me/' + n.international(b.whatsapp), extern),
      b.email && kontakt('mail', b.email, (iphone ? 'googlegmail:///co?to=' : 'mailto:') + b.email),
      // Die Gmail-App kennt keine Adresse für einzelne Entwürfe, am iPhone öffnet der Knopf deshalb nur die App.
      b.email && iphone ? kontakt('file-text', 'Mail-Entwurf in Gmail', 'googlegmail://') : b.email && kontakt('file-text', 'Mail-Entwurf in Gmail', `https://mail.google.com/mail/?authuser=${encodeURIComponent(konto.email())}#search/${encodeURIComponent('in:draft to:' + b.email)}`, extern),
      web && kontakt('globe', (entwurf ? 'Bisher: ' : '') + web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), web, extern),
      link(b.instagram) && kontakt('instagram', 'Instagram', b.instagram, extern),
      link(b.facebook) && kontakt('facebook', 'Facebook', b.facebook, extern),
      b.adresse && [
        el('button', { type: 'button', popovertarget: 'karten' }, zeichen('map-pin'), el('span', {}, b.adresse)),
        el('div', { id: 'karten', popover: 'auto', role: 'group', 'aria-label': 'Adresse öffnen in', onclick: e => e.target.closest('a') && e.currentTarget.hidePopover() },
          kontakt('map-pin', 'Google Maps', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.name + ', ' + b.adresse), extern),
          kontakt('map-pin', 'Apple Karten', 'https://maps.apple.com/?address=' + encodeURIComponent(b.adresse) + '&q=' + encodeURIComponent(b.name), extern))],
      b.fehler ? null : kontakt('calculator', 'Rechner fürs Gespräch', zuRechner(b.id)),
      b.weitere_kontakte && el('p', {}, b.weitere_kontakte)),
    el('div', { className: 'lage' },
      wahl('status', 'Stufe', Object.entries(n.STATUS), b.status, k => sichern(b.id, t => n.setzeStatus(t, k, heute()), 'status')),
      wahl('potenzial', 'Potenzial', ['1', '2', '3', '4', '5'].map(i => [i, i]), b.potenzial, k => setzen('potenzial', k))),
    b.fehler ? null : leistungen(b),
    el('div', { className: 'arbeit' },
      el('div', {},
        block('Verlauf', punkte([...b.verlauf].reverse()),
          formular('', f => sichern(b.id, t => n.protokolliere(t, f.eintrag.value, heute()), 'Kontaktverlauf', { form: f, fertig: 'Eingetragen' }),
            el('label', {}, 'Neuer Eintrag mit heutigem Datum', el('input', { name: 'eintrag', required: true, maxLength: 500, autocomplete: 'off', 'data-k': 'neu-eintrag' })), el('button', { className: 'knopf' }, 'Eintragen'))),
        block('Was fehlt oder veraltet ist', punkte(b.befund)),
        sammlung('Was wir verbessern', b.verbessern, 'Weitere Verbesserung'),
        sammlung('Was wir automatisieren', b.automatisieren, 'Weitere Automatisierung')),
      el('div', {},
        b.fehler ? null : belege(b),
        ...(istKunde ? [geldblock] : []),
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
        ...(istKunde ? [] : [geldblock]),
        el('details', { 'data-k': 'daten' }, el('summary', {}, 'Kontaktdaten bearbeiten'), el('div', { className: 'form paar' }, ...Object.entries(DATEN).map(([k, t]) => feld(k, t)))),
        el('button', { type: 'button', className: 'knopf leise mit-bild weg', onclick: () => frageLoeschen(b) }, zeichen('trash'), 'Betrieb löschen'))));
}

addEventListener('hashchange', ev => {
  if ($('kopf').hidden) return;
  const schmal = innerWidth <= 900, id = weg().id, vorher = ev.oldURL.includes('#/betrieb/');
  if (schmal && id && ev.oldURL.endsWith('#/betriebe')) listenHoehe = scrollY;
  zeichne();
  if (schmal || !id || ohneMenue(weg().seite)) scrollTo(0, schmal && vorher && weg().seite === 'betriebe' ? listenHoehe : 0); else $('karte').scrollTop = 0;
  if (ohneMenue(weg().seite)) $(weg().seite).querySelector('h1')?.focus({ preventScroll: true });
  else if (id && schmal) $('karte').querySelector('h2')?.focus({ preventScroll: true });
});
$('nav-betriebe').onclick = () => { filter = ''; $('suche').value = ''; if (weg().seite === 'betriebe') zeichne(); };
$('suche').oninput = () => zeichne();
function anlegen() { if (!monat) return; $('anlegen-form').reset(); $('anlegen').showModal(); }
$('neu').onclick = $('neu-liste').onclick = anlegen;
$('abbrechen').onclick = () => $('anlegen').close();
$('anlegen-form').onsubmit = async e => {
  e.preventDefault(); const name = e.target.name.value; $('anlegen').close(); let id;
  if (await speichere(async () => { id = await speicher.anlegen(name); }, { fertig: 'Betrieb angelegt' })) { filter = ''; $('suche').value = ''; location.hash = zuBetrieb(id); }
};

function frage(titel, text, tun) {
  $('loeschen-titel').textContent = titel; $('loeschen-text').textContent = text;
  $('loeschen-form').onsubmit = e => { e.preventDefault(); $('loeschen').close(); tun(); };
  $('loeschen').showModal();
}
function frageLoeschen(b) {
  frage(`${b.name} löschen?`, 'Verlauf und Einnahmen dieses Betriebs verschwinden mit. Direkt danach kannst du es noch rückgängig machen.', async () => {
    let text;
    const zurueck = async () => { if (await speichere(() => speicher.wiederherstellen(b.id, text), { fertig: 'Wieder da' })) location.hash = zuBetrieb(b.id); };
    if (await speichere(async () => { text = await speicher.loeschen(b.id); }, { fertig: 'Betrieb gelöscht', zurueck }) && weg().id === b.id) location.replace('#/betriebe');
  });
}
$('behalten').onclick = () => $('loeschen').close();
$('angebot-abbrechen').onclick = () => $('angebot').close();
$('fastbill-abbrechen').onclick = () => $('fastbill').close();

// Anmeldung mit E-Mail und Passwort. Der GitHub-Schlüssel liegt im geschützten Konto und hier nur im Arbeitsspeicher
const ALT = 'dk-crm-schluessel'; // frühere Anmeldung direkt mit Schlüssel, wird einmalig ins Konto übernommen
function leeren() {
  speicher = null; fb = { ...OHNE }; betriebe = []; anfragen = []; anfragenFehler = ''; filter = monat = ''; $('suche').value = '';
  for (const id of ['uebersicht', 'liste', 'karte', 'rechner', 'ueberblick', 'filter', 'angebot-inhalt']) $(id).replaceChildren();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
}
function zeige(ansicht, hinweis = '') { // 'crm' oder eine der Seiten davor
  document.body.classList.toggle('gesperrt', ansicht !== 'crm');
  for (const id of ['anmeldung', 'schluessel', 'neupasswort']) $(id).hidden = id !== ansicht;
  $('kopf').hidden = ansicht !== 'crm';
  if (ansicht === 'crm') { if (!monat) document.body.dataset.lage = 'Lädt …'; zeichne(); }
  else { delete document.body.dataset.lage; $('uebersicht').hidden = $('betriebe').hidden = $('rechner').hidden = $('ueberblick').hidden = true; const h = $(ansicht).querySelector('.hinweis'); h.textContent = hinweis; h.hidden = !hinweis; $('meldung').hidden = true; }
}
function abmelden(hinweis = '') { konto.abmelden(); leeren(); zeige('anmeldung', hinweis); }
function frageSchluessel(hinweis = '') { leeren(); zeige('schluessel', hinweis); }

async function oeffneCrm(schluessel) {
  speicher = new Speicher(schluessel);
  await laden();
  zeige('crm');
  ladeAnfragen(); ladeFastbill();
  if (self.Notification?.permission === 'granted') meldungenAn(true);
}
async function einsteigen() {
  const schluessel = (await konto.ladeZugang('github'))?.schluessel;
  if (schluessel) await oeffneCrm(schluessel);
  else if (localStorage.getItem(ALT)) {
    await oeffneCrm(localStorage.getItem(ALT));
    await konto.merkeZugang('github', { schluessel: localStorage.getItem(ALT) });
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
  try { await oeffneCrm(s); await konto.merkeZugang('github', { schluessel: s }); f.reset(); }
  catch (e) { if (e.code === 'anmeldung') abmelden(e.message); else frageSchluessel(e.message); }
});
absenden('fastbill-form', async f => {
  const z = { email: f.email.value.trim(), schluessel: f.schluessel.value.trim() };
  try {
    if (!/^[!-~]+$/.test(z.email + z.schluessel)) throw new Error('E-Mail oder Schlüssel enthält Zeichen, die nicht dazugehören.');
    const zugang = new FastBill(z); await zugang.pruefe(); await konto.merkeZugang('fastbill', z);
    fb = { ...OHNE, zugang, bereit: true }; f.reset(); $('fastbill').close(); melde('FastBill ist verbunden'); await abgleich();
  } catch (e) { hinweisIn(f, e.message); }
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
    laden().then(() => { ladeAnfragen(); return abgleich(); }).catch(stoerung);
});
addEventListener('beforeunload', e => { if (offeneSpeicherungen) e.preventDefault(); });

// Oben runterziehen lädt das CRM neu. Browser können das von selbst, nur die App auf dem iPhone-Home-Bildschirm nicht
let zug = null;
const zieheBis = anteil => { $('neuladen').style.setProperty('--zug', Math.min(1, Math.max(0, anteil))); };
const halbGetippt = () => [...document.querySelectorAll('main:not([hidden]) form input:not([type=range])')].some(i => i.value !== i.defaultValue);
addEventListener('touchstart', e => {
  zug = navigator.standalone && e.touches.length === 1 && scrollY <= 0 && !offeneSpeicherungen && !document.querySelector('dialog[open]') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, anteil: 0 } : null;
  if (!zug) zieheBis(0);
}, { passive: true });
addEventListener('touchmove', e => {
  if (!zug) return;
  const x = Math.abs(e.touches[0].clientX - zug.x), y = e.touches[0].clientY - zug.y;
  if (scrollY > 0 || !zug.anteil && x > Math.abs(y)) { zug = null; return zieheBis(0); } // gescrollt oder quer gewischt
  zieheBis(zug.anteil = y / 120);
}, { passive: true });
addEventListener('touchend', () => {
  const los = zug?.anteil >= 1; zug = null;
  if (!los || halbGetippt() && !confirm('Du hast etwas eingetippt und noch nicht gespeichert. Trotzdem neu laden?')) return zieheBis(0);
  $('neuladen').classList.add('dreht'); location.reload();
});
addEventListener('touchcancel', () => { zug = null; zieheBis(0); });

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
