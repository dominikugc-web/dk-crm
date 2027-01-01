import * as n from './notiz.js?v=20';
import { Speicher, dateiname } from './speicher.js?v=20';
import * as konto from './konto.js?v=20';
import { FastBill, ANGEBOT, RECHNUNG, einmalig, anschrift } from './fastbill.js?v=20';

const DATEN = { ansprechperson: 'Ansprechperson', telefon: 'Telefon', mobil: 'Handy', whatsapp: 'WhatsApp-Nummer', email: 'E-Mail', webseite: 'Webseite', instagram: 'Instagram (Link)', facebook: 'Facebook (Link)', weitere_kontakte: 'Weitere (Fax, LinkedIn …)', branche: 'Branche', ort: 'Ort', adresse: 'Adresse', quelle: 'Quelle' };
const $ = id => document.getElementById(id);
let betriebe = [], filter = '', monat = '', zielAn, speicher = null, offeneSpeicherungen = 0, listenHoehe = 0;
const OHNE = { zugang: null, stand: null, leistungen: null, fehler: '', zeit: 0, bereit: false };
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
    catch (e) { return { ...basis, status: 'gefunden', befund: [], verbessern: [], automatisieren: [], verlauf: [], aufgaben: [], phasen: [], einnahmen: [], leads: [], leistungen: {}, fehler: e.message }; }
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
  if (seite === 'betrieb' || seite === 'rechner') { try { return { seite, id: decodeURIComponent(id) }; } catch { return { seite: 'betriebe' }; } }
  return { seite: seite === 'betriebe' ? seite : 'uebersicht' };
}
const zuBetrieb = id => '#/betrieb/' + encodeURIComponent(id), zuRechner = id => '#/rechner/' + encodeURIComponent(id);

function zeichne() {
  if (!monat) return; // noch nichts geladen
  const { seite, id } = weg(), offen = betriebe.find(b => b.id === id);
  $('uebersicht').hidden = seite !== 'uebersicht'; $('betriebe').hidden = !seite.startsWith('betrieb'); $('rechner').hidden = seite !== 'rechner';
  document.body.classList.toggle('vorfuehren', seite === 'rechner'); // ohne Menü, der Kunde sieht mit
  $('betriebe').classList.toggle('offen', !!offen);
  for (const s of ['uebersicht', 'betriebe']) $('nav-' + s).setAttribute('aria-current', (seite === 'uebersicht') === (s === 'uebersicht') ? 'page' : 'false');
  document.title = seite === 'rechner' ? 'DK Visuals' : offen ? `${offen.name}, DK Visuals CRM` : 'DK Visuals CRM';
  if (seite === 'uebersicht') uebersicht(); else if (seite === 'rechner') rechner(id ? offen : { id: '', rechner: localStorage.getItem(RECHNER_HIER) || '' }); else { liste(offen); karte(offen); }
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
  const auf = offeneAufgaben(), faellig = auf.filter(a => a.datum && a.datum <= heute()), spaet = faellig.filter(a => a.datum < heute()).length;
  const kurz = new Date(monat + '-15').toLocaleDateString('de-DE', { month: 'long' }), std = new Date().getHours();
  const diff = e.summe - vor, frei = in_('gefunden').length;

  tausche($('uebersicht'), 'uebersicht',
    el('header', { className: 'gruss' },
      el('div', {}, el('h1', {}, `${std < 11 && std > 3 ? 'Guten Morgen' : std < 18 && std > 3 ? 'Guten Tag' : 'Guten Abend'}, Dominik`),
        el('p', {}, `${new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}. ${anfragen.length ? mehrzahl(anfragen.length, 'neue Anfrage', 'neue Anfragen') + '. ' : ''}${faellig.length ? mehrzahl(faellig.length, 'Aufgabe ist', 'Aufgaben sind') + ' fällig.' : 'Heute ist nichts fällig.'}`)),
      el('button', { type: 'button', className: 'knopf mit-bild nur-pc', onclick: anlegen }, zeichen('plus'), 'Betrieb anlegen')),
    neueAnfragen(), meldeHinweis(),
    el('div', { className: 'kacheln' },
      kachel('euro', `Einnahmen im ${kurz}`, euro(e.summe), [ziel ? `von ${euro(ziel)}` : 'kein Ziel gesetzt', vor ? el('span', { className: diff < 0 ? 'minus' : 'plus' }, `${diff < 0 ? '−' : '+'}${euro(Math.abs(diff))} zum Vormonat`) : ''], ziel ? { extra: balken(e.summe / ziel, `${Math.round(e.summe / ziel * 100)} Prozent des Ziels`) } : {}),
      kachel('trending-up', `Einnahmen ${jahr}`, euro(imJahr), monat.endsWith('-01') ? 'nur Januar' : `Januar bis ${kurz}`),
      kachel('repeat', 'Feste Betreuung', euro(fest.reduce((x, b) => x + n.betreutIm(b, jetzt), 0)), fest.length ? `im Monat von ${mehrzahl(fest.length, 'Kunde', 'Kunden')}` : 'noch kein Kunde in Betreuung'),
      kachel('file-text', 'Offene Angebote', euro(angebote.reduce((x, b) => x + (Number(b.angebotswert) || 0), 0)), angebote.length ? mehrzahl(angebote.length, 'Angebot', 'Angebote') + (ohneBetrag ? `, ${ohneBetrag} ohne Betrag` : '') : 'keins offen', { ziel: zurStufe('angebot') }),
      kachel('megaphone', `Leads im ${kurz}`, String(leads), leads ? `${euro(e.leads)} für dich` : 'noch keine eingetragen'),
      kachel('calendar-check', 'Fällige Aufgaben', String(faellig.length), spaet ? el('span', { className: 'minus' }, `${spaet} überfällig`) : faellig.length ? 'alle für heute' : 'heute nichts offen'),
      kachel('user-round-search', 'Noch zu kontaktieren', String(frei), frei ? 'Betriebe ansehen' : 'alle kontaktiert', { ziel: zurStufe('gefunden') })),
    felderKarte('gross', 't-kurve', ...kurve(jahr, e, ziel)),
    felderKarte('schmal todo', 't-todo', kopfzeile('t-todo', 'Zu tun'), el('div', { className: 'rolle' }, ...aufgabenHeute(auf)), neueAufgabe()),
    felderKarte('drittel', 't-beste', kopfzeile('t-beste', 'Beste Betriebe', el('a', zurStufe('gefunden'), 'Alle ansehen')), ...besteBetriebe()),
    felderKarte('drittel', 't-projekte', kopfzeile('t-projekte', 'Laufende Projekte'), ...projekte()),
    felderKarte('drittel', 't-ring', kopfzeile('t-ring', 'Kunden und Stufen'), ...ring()));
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
function projekte() {
  const l = betriebe.filter(b => b.status !== 'verloren').map(b => {
    const i = b.phasen.findIndex(p => p.name === b.phase), p = b.phasen[i], f = p ? p.punkte.filter(x => x.fertig).length : 0;
    return { b, i, p, f, naechster: p?.punkte.find(x => !x.fertig) };
  }).filter(x => x.i > 0 && (x.naechster || x.i < x.b.phasen.length - 1)).sort((x, y) => y.i - x.i || x.b.name.localeCompare(y.b.name, 'de'));
  if (!l.length) return [el('p', { className: 'nichts' }, 'Noch kein Projekt gestartet. Öffne einen Betrieb, leg den Plan fest und klick auf „Projekt starten“.')];
  return [el('ul', { className: 'reihen' }, ...l.slice(0, 6).map(({ b, i, p, f, naechster }) => el('li', {}, el('a', { href: zuBetrieb(b.id) }, branchenbild(b),
    el('span', {}, el('strong', {}, b.name), el('small', {}, `${p.name}: ${naechster ? naechster.text : 'alles erledigt'}`), balken((i + (p.punkte.length ? f / p.punkte.length : 1)) / b.phasen.length, `Phase ${i + 1} von ${b.phasen.length}`)), el('small', {}, `Phase ${i + 1} von ${b.phasen.length}`))))),
    l.length > 6 ? el('p', { className: 'nichts' }, `und ${l.length - 6} weitere`) : null].filter(Boolean);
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

const offeneAufgaben = () => betriebe.filter(b => b.status !== 'verloren').flatMap(b => b.aufgaben.filter(a => !a.fertig).map(a => ({ ...a, b })))
  .sort((x, y) => (x.datum || '9').localeCompare(y.datum || '9') || (y.b.potenzial || 0) - (x.b.potenzial || 0) || x.b.name.localeCompare(y.b.name, 'de'));
function neueAufgabe() {
  return el('form', { className: 'form schnell', onsubmit: ev => { ev.preventDefault(); const f = ev.target; sichern(f.betrieb.value, t => n.neueAufgabe(t, f.text.value, f.datum.value), 'Aufgaben', { form: f, fertig: 'Aufgabe angelegt' }); } },
    el('input', { name: 'text', required: true, maxLength: 200, autocomplete: 'off', placeholder: 'Neue Aufgabe', 'aria-label': 'Neue Aufgabe', 'data-k': 'schnell-text' }),
    el('select', { name: 'betrieb', required: true, 'aria-label': 'Betrieb', 'data-k': 'schnell-betrieb' }, el('option', { value: '' }, 'Betrieb'), ...[...betriebe].sort((a, b) => a.name.localeCompare(b.name, 'de')).map(b => el('option', { value: b.id }, b.name))),
    el('input', { name: 'datum', type: 'date', defaultValue: heute(), 'aria-label': 'Fällig am', 'data-k': 'schnell-datum' }),
    el('button', { className: 'knopf mit-bild', 'aria-label': 'Aufgabe anlegen', title: 'Aufgabe anlegen' }, zeichen('plus')));
}
function aufgabenHeute(alle) {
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
      el('strong', {}, b.name), punkteVon(p),
      el('small', {}, [b.branche, b.ort].filter(Boolean).join(', ')),
      el('small', { className: d && d <= heute() && b.status !== 'verloren' ? 'spaet' : '' }, d && b.status !== 'verloren' ? datum(d) : n.STATUS[b.status])));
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
  const form = el('form', { className: 'rechnung', oninput: neu, onsubmit: e => { e.preventDefault(); const t = n.rechnerText(lies(form)); if (!b.id) { localStorage.setItem(RECHNER_HIER, t); return melde('Auf diesem Gerät gespeichert'); } sichern(b.id, s => n.setze(s, 'rechner', t), 'rechner', { fertig: 'Zahlen gespeichert' }); } },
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

const block = (titel, ...inhalt) => el('section', { className: 'feldkarte' }, el('h3', {}, titel), ...inhalt);
const entferner = (b, titel, zeile, name, gruppe) => el('button', { type: 'button', className: 'rund', 'aria-label': `${name} entfernen`, title: 'Entfernen', onclick: () => entfernen(b, titel, zeile, gruppe) }, zeichen('x'));

// Nur die aktuelle Phase liegt offen. Alles Weitere steht unter „Mehr anzeigen“
function projekt(b, formular) {
  const i = b.phasen.findIndex(p => p.name === b.phase), jetzt = b.phasen[i], danach = b.phasen[i + 1];
  const fertig = p => p.punkte.filter(x => x.fertig).length, stand = p => p.punkte.length ? `${fertig(p)} von ${p.punkte.length}` : 'keine Schritte';
  const wechsle = p => sichern(b.id, t => n.setzePhase(t, p.name), 'phase', { fertig: `Phase: ${p.name}`,
    zurueck: () => sichern(b.id, t => n.setze(n.setze(t, 'phase', b.phase), 'status', b.status), 'phase') });
  const hinweis = p => { const s = n.stufeBei(b, p.name); return s === b.status ? null : el('small', {}, `Die Stufe wechselt dabei auf „${n.STATUS[s]}“.`); };
  const andere = (p, mitPunkten) => el('li', {}, el('div', {}, el('strong', {}, p.name), el('small', {}, stand(p)), el('button', { type: 'button', className: 'textknopf', 'aria-label': `Zu ${p.name} wechseln`, onclick: () => wechsle(p) }, 'Wechseln')),
    mitPunkten && p.punkte.length ? el('ul', { className: 'text' }, ...p.punkte.map(x => el('li', { className: x.fertig ? 'fertig' : '' }, x.text))) : null);
  return el('section', { className: 'feldkarte projekt' },
    el('div', { className: 'kartenkopf' }, el('h3', {}, jetzt.name), el('small', {}, `Phase ${i + 1} von ${b.phasen.length}`)),
    balken(jetzt.punkte.length ? fertig(jetzt) / jetzt.punkte.length : 0, `${stand(jetzt)} erledigt`),
    jetzt.punkte.length ? el('ul', { className: 'aufgaben' }, ...jetzt.punkte.map(x => el('li', { className: 'aufgabe' }, haken(b, 'Checkliste', x), el('span', {}, x.text), entferner(b, 'Checkliste', x.zeile, x.text, jetzt.name)))) : el('p', { className: 'nichts' }, 'Keine Schritte in dieser Phase.'),
    formular('', f => sichern(b.id, t => n.neuerPunkt(t, f.punkt.value, jetzt.name), 'Checkliste', { form: f }), el('label', {}, 'Weiterer Schritt', el('input', { name: 'punkt', required: true, maxLength: 200, autocomplete: 'off', 'data-k': 'p' + jetzt.name })), el('button', { className: 'knopf leise' }, 'Hinzufügen')),
    danach ? el('div', { className: 'weiter' }, el('button', { type: 'button', className: 'knopf' + (fertig(jetzt) < jetzt.punkte.length ? ' leise' : ''), onclick: () => wechsle(danach) }, `${i ? 'Weiter' : 'Projekt starten'}: ${danach.name}`), hinweis(danach)) : null,
    el('details', { 'data-k': 'mehr' }, el('summary', {}, 'Mehr anzeigen'),
      danach ? el('h4', {}, 'Kommt noch') : null, danach ? el('ol', { className: 'phasen', start: i + 2 }, ...b.phasen.slice(i + 1).map(p => andere(p, true))) : null,
      i ? el('h4', {}, 'Liegt hinter dir') : null, i ? el('ol', { className: 'phasen' }, ...b.phasen.slice(0, i).map(p => andere(p, false))) : null));
}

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
    return el('li', { className: 'l-' + (stand || 'offen') }, el('div', {}, zeichen(l.icon), el('strong', {}, l.name)), el('small', {}, l.nutzen), wahl, tag ? el('small', {}, `seit ${datum(tag)}`) : null);
  };
  return el('section', { className: 'feldkarte angebotskarte' },
    el('div', { className: 'kartenkopf' }, el('h3', {}, 'Was du anbieten kannst'), el('small', {}, `${zahl('hat')} hat er, ${zahl('angeboten')} angeboten, ${zahl('')} offen`)),
    naechste ? el('p', {}, 'Als Nächstes anbieten: ', el('strong', {}, naechste.name)) : null,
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
  const link = s => /^https?:\/\//i.test(s || '') ? s : '', web = link(b.webseite), extern = { target: '_blank', rel: 'noopener noreferrer' };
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
  const jetzt = heute().slice(0, 7);

  const sammlung = (titel, zeilen, neu) => block(titel,
    zeilen.length ? el('ul', { className: 'aufgaben' }, ...zeilen.map(z => { const text = z.replace(/^\s*- /, ''); return el('li', { className: 'aufgabe' }, el('span', {}, text), entferner(b, titel, z, text)); })) : el('p', { className: 'nichts' }, 'Noch nichts festgelegt.'),
    formular('', f => sichern(b.id, t => n.neuerStrich(t, titel, f.punkt.value), titel, { form: f }), el('label', {}, neu, el('input', { name: 'punkt', required: true, maxLength: 200, autocomplete: 'off', 'data-k': titel })), el('button', { className: 'knopf leise' }, 'Hinzufügen')));
  const geldblock = block('Geld',
          el('div', { className: 'form paar' }, feld('angebotswert', 'Angebot in €', geld),
            ...(istKunde ? [feld('lead_preis', 'Preis pro Lead in €', geld), feld('betreuung', 'Betreuung im Monat in €', geld), feld('betreuung_ab', 'Betreuung ab', { type: 'date' }), feld('betreuung_bis', 'Betreuung bis (leer: läuft weiter)', { type: 'date' })] : [])),
          !istKunde ? el('p', { className: 'nichts' }, 'Betreuung, Leads und Einnahmen erscheinen hier, sobald der Betrieb Kunde ist.') : null,
          istKunde && b.betreuung && !b.betreuung_ab ? el('p', { className: 'spaet' }, 'Trage ein, ab wann die Betreuung läuft. Vorher zählt sie nicht mit.') : null);

  tausche($('karte'), b.id,
    el('a', { href: '#/betriebe', className: 'zurueck' }, zeichen('chevron-left'), 'Alle Betriebe'),
    el('header', {}, el('h2', { tabIndex: -1 }, b.name), el('p', {}, [b.branche, b.ort, b.ansprechperson].filter(Boolean).join(', '))),
    b.fehler ? el('p', { className: 'spaet' }, b.fehler) : null,
    el('div', { className: 'kontakt' },
      b.telefon && kontakt('phone', b.telefon, 'tel:' + b.telefon.replace(/[^\d+]/g, '')),
      b.mobil && kontakt('smartphone', b.mobil, 'tel:' + b.mobil.replace(/[^\d+]/g, '')),
      b.whatsapp && kontakt('message-circle', 'WhatsApp', 'https://wa.me/' + n.international(b.whatsapp), extern),
      b.email && kontakt('mail', b.email, 'mailto:' + b.email),
      b.email && kontakt('file-text', 'Mail-Entwurf in Gmail', `https://mail.google.com/mail/?authuser=${encodeURIComponent(konto.email())}#search/${encodeURIComponent('in:draft to:' + b.email)}`, extern),
      web && kontakt('globe', web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), web, extern),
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
        block('Aufgaben',
          offeneA.length ? el('ul', { className: 'aufgaben' }, ...offeneA.map(aufgabe)) : el('p', { className: 'nichts' }, 'Keine offene Aufgabe.'),
          formular('mit-datum', f => sichern(b.id, t => n.neueAufgabe(t, f.text.value, f.datum.value), 'Aufgaben', { form: f, fertig: 'Aufgabe angelegt' }),
            el('label', {}, 'Neue Aufgabe', el('input', { name: 'text', required: true, maxLength: 200, autocomplete: 'off', 'data-k': 'neu-aufgabe' })),
            el('label', {}, 'Fällig am', el('input', { name: 'datum', type: 'date', 'data-k': 'neu-datum' })), el('button', { className: 'knopf' }, 'Anlegen')),
          fertigeA.length ? el('details', { 'data-k': 'erledigt' }, el('summary', {}, `Erledigt (${fertigeA.length})`), el('ul', { className: 'aufgaben' }, ...fertigeA.map(aufgabe))) : null),
        b.phasen.length ? projekt(b, formular) : null,
        block('Verlauf', punkte([...b.verlauf].reverse()),
          formular('', f => sichern(b.id, t => n.protokolliere(t, f.eintrag.value, heute()), 'Kontaktverlauf', { form: f, fertig: 'Eingetragen' }),
            el('label', {}, 'Neuer Eintrag mit heutigem Datum', el('input', { name: 'eintrag', required: true, maxLength: 500, autocomplete: 'off', 'data-k': 'neu-eintrag' })), el('button', { className: 'knopf' }, 'Eintragen')))),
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
        block('Was fehlt oder veraltet ist', punkte(b.befund)),
        sammlung('Was wir verbessern', b.verbessern, 'Weitere Verbesserung'),
        sammlung('Was wir automatisieren', b.automatisieren, 'Weitere Automatisierung'),
        ...(istKunde ? [] : [geldblock]),
        el('details', { 'data-k': 'daten' }, el('summary', {}, 'Kontaktdaten bearbeiten'), el('div', { className: 'form paar' }, ...Object.entries(DATEN).map(([k, t]) => feld(k, t)))),
        el('button', { type: 'button', className: 'knopf leise mit-bild weg', onclick: () => frageLoeschen(b) }, zeichen('trash'), 'Betrieb löschen'))));
}

addEventListener('hashchange', ev => {
  if ($('kopf').hidden) return;
  const schmal = innerWidth <= 900, id = weg().id, vorher = ev.oldURL.includes('#/betrieb/');
  if (schmal && id && ev.oldURL.endsWith('#/betriebe')) listenHoehe = scrollY;
  zeichne();
  if (schmal || !id || weg().seite === 'rechner') scrollTo(0, schmal && vorher && weg().seite === 'betriebe' ? listenHoehe : 0); else $('karte').scrollTop = 0;
  if (weg().seite === 'rechner') $('rechner').querySelector('h1')?.focus({ preventScroll: true });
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
  frage(`${b.name} löschen?`, 'Aufgaben, Verlauf und Einnahmen dieses Betriebs verschwinden mit. Direkt danach kannst du es noch rückgängig machen.', async () => {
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
  for (const id of ['uebersicht', 'liste', 'karte', 'rechner', 'filter', 'angebot-inhalt']) $(id).replaceChildren();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
}
function zeige(ansicht, hinweis = '') { // 'crm' oder eine der Seiten davor
  document.body.classList.toggle('gesperrt', ansicht !== 'crm');
  for (const id of ['anmeldung', 'schluessel', 'neupasswort']) $(id).hidden = id !== ansicht;
  $('kopf').hidden = ansicht !== 'crm';
  if (ansicht === 'crm') { if (!monat) document.body.dataset.lage = 'Lädt …'; zeichne(); }
  else { delete document.body.dataset.lage; $('uebersicht').hidden = $('betriebe').hidden = $('rechner').hidden = true; const h = $(ansicht).querySelector('.hinweis'); h.textContent = hinweis; h.hidden = !hinweis; $('meldung').hidden = true; }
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
