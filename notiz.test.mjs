// Prüfen: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as n from './notiz.js';
import { einmalig, anschrift } from './fastbill.js';

const N = '---\ntags: [crm]\nstatus: gefunden\ntelefon: "02689 1"\npotenzial:\n---\n\n# A\n\n## Befund\n- x: "y"\n\n## Kontaktverlauf\n\n## Ende\n- z\n';

test('Feld ändern lässt den Rest unberührt', () => {
  assert.equal(n.setze(N, 'status', 'kunde'), N.replace('status: gefunden', 'status: kunde'));
  assert.equal(n.setze(n.setze(N, 'potenzial', '3'), 'potenzial', ''), N);
});
test('Sonderzeichen überleben Speichern und Lesen', () => {
  const s = 'Zum "Chef" \\ #1';
  assert.equal(n.lies(n.setze(N, 'ansprechperson', s)).ansprechperson, s);
  assert.equal(n.lies(n.setze(N, 'ort', 'A\n---\nstatus: kunde')).status, 'gefunden');
});
test('Rechner: Werte speichern und rechnen', () => {
  const w = { einmalig: 3000, monatlich: 200, werbung: 200, auftrag: 4000, anteil: 25, mehr: 1.5 };
  const mit = n.lies(n.setze(N, 'rechner', n.rechnerText(w)));
  assert.deepEqual(n.rechnerWerte(mit), w);
  assert.deepEqual(n.rechnerWerte(n.lies(N)), n.RECHNER);
  assert.deepEqual(n.rechnerWerte(n.lies(n.setze(N, 'angebotswert', '2000')), mit), { ...n.RECHNER, einmalig: 2000, monatlich: 200, werbung: 200 }); // Preise ja, Zahlen des anderen Kunden nie
  const r = n.rechne(w);
  assert.deepEqual([r.gewinn, r.kosten, r.noetig, r.umsatz, r.plus, r.monat, r.jahr1, r.jahr2], [1000, 7800, 8, 6000, 1500, 1100, 10200, 13200]);
  assert.deepEqual(r.monate[11], { verdient: 18000, gezahlt: 7800 });
  const wenig = n.rechne({ ...w, mehr: .4 }), leer = n.rechne(n.RECHNER);
  assert.deepEqual([wenig.monat, wenig.jahr1, wenig.jahr2, leer.noetig, leer.jahr1], [0, -3000, 0, 0, 0]);
});
test('Kontaktwege: neue Felder in alten Notizen, Nummer für WhatsApp', () => {
  assert.equal(n.lies(n.setze(N, 'mobil', '0171 23')).mobil, '0171 23');
  for (const s of ['0171 23', '+49 171 23', '0049 (0)171 23', '+49 (0) 171/23']) assert.equal(n.international(s), '4917123');
  assert.equal(n.international('+43 660 1'), '436601');
});
test('Ungültige Werte werden abgelehnt', () => {
  for (const [f, w] of [['status', 'x'], ['status', 'toString'], ['potenzial', '9'], ['betreuung_ab', '2027-02-30'], ['betreuung', '-5'], ['tags', 'x']])
    assert.throws(() => n.setze(N, f, w));
  assert.throws(() => n.neueEinnahme(N, '0', '2027-01-01', ''));
  assert.throws(() => n.setzeLeads(N, '2027-13', '1', 5)); assert.throws(() => n.setzeLeads(N, '2027-01', '1.5', 5));
});
test('Frühere Stufen werden zugeordnet', () => {
  for (const [alt, neu] of [['angefragt', 'kontaktiert'], ['gespräch', 'kontaktiert'], ['onboarding', 'kunde']])
    assert.equal(n.lies(N.replace('gefunden', alt)).status, neu);
});
test('Verlauf landet im richtigen Abschnitt, in Reihenfolge', () => {
  const t = n.protokolliere(n.protokolliere(N, 'eins', '2027-01-01'), 'zwei', '2027-01-02');
  assert.deepEqual(n.lies(t).verlauf, ['- 2027-01-01: eins', '- 2027-01-02: zwei']);
  assert.ok(t.endsWith('\n\n## Ende\n- z\n'));
});
test('Alte Notizen mit Phase und Checkliste bleiben lesbar und unverändert', () => {
  const alt = N.replace('status: gefunden', 'status: gefunden\nphase: "Webseite nachbauen"') + '\n## Checkliste\n### Plan festlegen\n- [x] A\n';
  assert.equal(n.lies(alt).status, 'gefunden');
  assert.equal(n.setzeStatus(alt, 'kunde', '2027-01-01'), alt.replace('status: gefunden', 'status: kunde'));
});
test('Einnahmen im Monat: Umsetzung, Betreuung und Leads', () => {
  let t = n.neueEinnahme(N, '1900.50', '2027-01-15', 'Webseite');
  t = n.setze(n.setze(t, 'betreuung', '149'), 'betreuung_ab', '2027-01-20');
  t = n.setzeLeads(n.setzeLeads(t, '2027-01', 3, 25), '2027-01', 4, '25');
  const im = m => n.einnahmenIm([n.lies(t)], m);
  assert.deepEqual(im('2027-01'), { umsetzung: 1900.5, betreuung: 149, leads: 100, summe: 2149.5 });
  assert.equal(im('2026-12').summe, 0); assert.equal(im('2027-02').summe, 149);
  t = n.setzeStatus(t, 'verloren', '2027-02-10');
  assert.equal(im('2027-02').summe, 149); assert.equal(im('2027-03').summe, 0);
});
test('Neue Notiz ist lesbar', () => assert.equal(n.lies(n.neueNotiz('B')).status, 'gefunden'));
test('Bezahlte Rechnung zählt genau einmal, auch nach dem Entfernen', () => {
  let t = n.bucheRechnung(N, '12', 2000, '2027-01-15', 'Rechnung 1');
  assert.deepEqual(n.lies(t).einnahmen.map(e => [e.betrag, e.text]), [[2000, 'Rechnung 1']]);
  assert.equal(n.bucheRechnung(t, '12', 2000, '2027-01-15', 'Rechnung 1'), t);
  t = n.ersetze(t, 'Einnahmen', n.lies(t).einnahmen[0].zeile);
  assert.equal(n.bucheRechnung(t, '12', 2000, '2027-01-15', 'Rechnung 1'), t);
  t = n.bucheRechnung(t, '1', 0, '2027-01-15', 'nur Betreuung');
  assert.deepEqual([n.lies(t).einnahmen.length, n.lies(t).fastbill_gebucht], [0, '12 1']);
});
test('Betreuung und Leads aus der Rechnung zählen nicht doppelt', () => {
  const p = (DESCRIPTION, COMPLETE_NET) => ({ DESCRIPTION, COMPLETE_NET });
  assert.equal(einmalig({ SUB_TOTAL: 2099.5, ITEMS: [p('Neue Webseite', 2000), p('Betreuung Basis', 99.5)] }), 2000);
  assert.equal(einmalig({ SUB_TOTAL: 900, ITEMS: [p('Webseite', '1000')] }), 900); // Rabatt auf die ganze Rechnung
  assert.equal(einmalig({ SUB_TOTAL: 100, ITEMS: [p('Leads Januar', 100)] }), 0);
  assert.equal(einmalig({ SUB_TOTAL: 50, ITEMS: [p('Leadsystem', 50)] }), 50);
});
test('Adresse wird in Straße, Postleitzahl und Ort zerlegt', () => {
  assert.deepEqual(anschrift('Hauptstr. 1a, 56307 Dernbach'), { strasse: 'Hauptstr. 1a', plz: '56307', ort: 'Dernbach' });
  assert.deepEqual(anschrift('Hauptstr. 1', 'Puderbach'), { strasse: 'Hauptstr. 1', plz: '', ort: 'Puderbach' });
  assert.deepEqual(anschrift(undefined, undefined), { strasse: '', plz: '', ort: '' });
});
test('Anfrage von der Webseite: ergänzt, überschreibt nichts, zählt nur einmal', () => {
  const a = { id: 'x1', name: 'Eva\n## Leads', betrieb: 'B', telefon: '0171 2', email: 'a@example.com', wunsch: 'Neue Webseite', tag: '2027-01-03' };
  const t = n.trageAnfrageEin(N, a, '2027-01-04'), b = n.lies(t);
  assert.deepEqual([b.status, b.telefon, b.email, b.quelle, b.leads.length], ['kontaktiert', '02689 1', 'a@example.com', 'Webseite', 0]);
  assert.deepEqual([b.verlauf.length, b.verlauf[0]], [1, '- 2027-01-03: Anfrage über die Webseite: Neue Webseite. Eva ## Leads, 0171 2, a@example.com (Nr. x1)']);
  assert.equal(n.trageAnfrageEin(t, a, '2027-01-05'), t);
  assert.equal(n.lies(n.trageAnfrageEin(n.setze(N, 'status', 'kunde'), a, '2027-01-04')).status, 'kunde');
});
test('Leistungen: Angebot und Rechnung setzen den Stand, Pakete mit Inhalt, nie rückwärts', () => {
  const stand = t => Object.fromEntries(Object.values(n.lies(t).leistungen).map(l => [l.name, l.stand]));
  assert.equal(n.naechsteLeistung(n.lies(N)).name, 'Neue Webseite');
  let t = n.merkeLeistungen(N, ['Neukunden-Paket: Mit Webseite\nText: mehr', 'Etwas Eigenes'], 'angeboten', '2027-01-05');
  assert.deepEqual(stand(t), { 'Neue Webseite': 'angeboten', Werbevideos: 'angeboten', 'Planbare Anfragen': 'angeboten', 'Google-Profil': 'angeboten' });
  assert.equal(n.naechsteLeistung(n.lies(t)).name, 'Online-Terminbuchung');
  t = n.merkeLeistungen(t, ['Neue Webseite: Kunden verstehen Ihr Angebot'], 'hat', '2027-02-01');
  assert.equal(n.merkeLeistungen(t, ['Neue Webseite'], 'angeboten', '2027-03-01'), t);
  assert.equal(n.naechsteLeistung(n.lies(t)).name, 'Betreuung');
  assert.equal(stand(n.merkeLeistungen(t, ['Betreuung mit Anzeigen'], 'hat', '2027-02-01')).Betreuung, 'hat');
  assert.equal(stand(n.setzeLeistung(t, 'Werbevideos', '', '2027-02-01')).Werbevideos, undefined);
  assert.throws(() => n.setzeLeistung(t, 'x', 'hat', '2027-02-01'));
});
test('Überblick: Punkte gehen in Leistungen auf, Eingebautes steht im Verlauf und lässt sich zurücknehmen', () => {
  let t = N; for (const [a, p] of [['Was wir verbessern', 'Neue, mobiltaugliche Webseite mit Galerie'], ['Was wir verbessern', 'Webseite schneller machen'], ['Was wir automatisieren', 'Terminerinnerungen'], ['Was wir automatisieren', 'Terminkalender immer voll']]) t = n.neuerStrich(t, a, p);
  const k = (t, name) => n.ueberblick(n.lies(t)).find(k => k.name === name), vorher = n.lies(t);
  assert.equal(k(t, 'Neue Webseite').text, 'Neue, mobiltaugliche Webseite mit Galerie');
  assert.equal(n.ueberblick(vorher).length, n.LEISTUNGEN.length + 2); // Ziel und neue Webseite sind keine eigenen Karten
  assert.deepEqual([k(t, 'Webseite schneller machen').spalte, k(t, 'Terminerinnerungen').spalte], ['Webseite', 'Termine']);
  for (const x of n.ueberblick(vorher)) for (const ziel of Object.keys(x.geht || {})) assert.ok(k(t, ziel), ziel);
  for (const name of ['Terminerinnerungen', 'Neue Webseite', 'Betreuung mit Anzeigen']) {
    const neu = n.baueEin(t, name, 'hat', '2027-02-01');
    assert.deepEqual([k(neu, name).stand, k(neu, name).datum, n.lies(neu).verlauf.at(-1)], ['hat', '2027-02-01', '- 2027-02-01: Eingebaut: ' + name]);
    const alt = n.lies(n.nimmZurueck(neu, vorher, name));
    assert.deepEqual([alt.leistungen, alt.verlauf, alt.automatisieren], [vorher.leistungen, vorher.verlauf, vorher.automatisieren]);
  }
  for (const s of Object.keys(n.ANGEBOTEN).filter(Boolean)) assert.equal(k(n.setzeLeistung(t, 'Werbevideos', s, '2027-01-05'), 'Werbevideos').stand, s);
  const entwurf = n.setzeLeistung(t, 'Neue Webseite', 'arbeit', '2027-01-01');
  assert.equal(n.naechsteLeistung(n.lies(entwurf)).name, 'Neue Webseite');
  assert.equal(k(n.merkeLeistungen(entwurf, ['Neue Webseite: x'], 'angeboten', '2027-01-05'), 'Neue Webseite').stand, 'angeboten');
  const angeboten = n.setzeLeistung(t, 'Werbevideos', 'angeboten', '2027-01-05');
  assert.equal(k(n.nimmZurueck(n.baueEin(angeboten, 'Werbevideos', 'hat', '2027-02-01'), n.lies(angeboten), 'Werbevideos'), 'Werbevideos').stand, 'angeboten');
  assert.throws(() => n.baueEin(t, 'gibt es nicht', 'hat', '2027-02-01'));
});
test('Preise: einmalig und Retainer getrennt, ohne Eintrag kein Preis', () => {
  const p = n.preise([{ TITLE: 'Neue Webseite: Text', UNIT_PRICE: '20.00' }, { TITLE: 'Betreuung: Text', UNIT_PRICE: '3.50' }, { TITLE: 'Google-Profil', UNIT_PRICE: 4 }]);
  assert.deepEqual(p('Neue Webseite'), { einmalig: 20, retainer: 3.5, danach: 'Betreuung' });
  assert.deepEqual(p('Betreuung'), { einmalig: 0, retainer: 3.5, danach: '' });
  assert.deepEqual(p('Google-Profil'), { einmalig: 4, retainer: 0, danach: '' });
  assert.deepEqual(p('Foto-Upload'), { einmalig: 0, retainer: 0, danach: '' });
  assert.equal(p('Planbare Anfragen').einmalig, 0);
});
test('Social Media: eine Kachel, drei Stufen aus FastBill', () => {
  const name = 'Betreuung Social Media', p = n.preise([{ TITLE: name + ' Start: Text', UNIT_PRICE: '5.00' }, { TITLE: name + ' Premium', UNIT_PRICE: 9 }, { TITLE: 'Betreuung', UNIT_PRICE: 2 }]);
  assert.deepEqual(p(name).stufen, [['Start', 5], ['Premium', 9]]);
  assert.equal(p('Betreuung').stufen, undefined);
  const b = n.lies(n.merkeLeistungen(N, [name + ' Mix: Text\nmehr', 'Imagefilm: Text'], 'angeboten', '2027-01-05'));
  assert.deepEqual(Object.values(b.leistungen).map(l => [l.name, l.stand]), [[name, 'angeboten'], ['Imagefilm', 'angeboten']]);
});
test('Webseite und Google-Profil werden zusammen angeboten, bis der Betrieb eins davon hat', () => {
  const b = (...l) => ({ leistungen: Object.fromEntries(l.map(([name, stand]) => [name, { stand }])) });
  assert.equal(n.zusammenMit(b(), 'Neue Webseite'), 'Google-Profil');
  assert.equal(n.zusammenMit(b(['Neue Webseite', 'arbeit']), 'Google-Profil'), 'Neue Webseite');
  assert.equal(n.zusammenMit(b(['Google-Profil', 'hat']), 'Neue Webseite'), '');
  assert.equal(n.zusammenMit(b(['Google-Profil', 'nein']), 'Neue Webseite'), '');
  assert.equal(n.zusammenMit(b(), 'Werbevideos'), '');
  assert.equal(n.naechsteLeistung(b(['Neue Webseite', 'angeboten'])).name, 'Google-Profil');
});
test('Jede Leistung führt irgendwohin, der Betrieb zuerst', () => {
  const leer = { name: 'A & B', ort: 'Ort', verlauf: [] }, b = { ...leer, adresse: 'Weg 1', webseite: 'http://a.de', verlauf: ['- 2027-01-01: Entwurf online gestellt: https://x.de/alt/', '- 2027-01-02: Entwurf online gestellt: https://x.de/neu/'] };
  for (const x of [leer, b]) for (const l of n.LEISTUNGEN) { const z = n.wohin(x, l.name, 'a@b.de'); assert.ok(z.length, l.name); for (const [, u] of z) assert.match(new URL(u).protocol, /^https?:$/); }
  assert.deepEqual(n.wohin(b, 'Neue Webseite'), [['Entwurf ansehen', 'https://x.de/neu/'], ['Jetzige Webseite', 'http://a.de']]);
  assert.equal(n.entwurfVon({ verlauf: ['- 2027-01-02: Entwurf freigegeben und online gestellt: https://x.de/frei/ Erste Mail wartet'] }), 'https://x.de/frei/');
  assert.equal(n.entwurfVon({ verlauf: ['- 2027-01-02: Entwurf fertig, noch nicht online', '- 2027-01-02: Entwurf online gestellt: javascript:1'] }), '');
  assert.equal(new URL(n.wohin(b, 'Google-Profil')[0][1]).searchParams.get('query'), 'A & B, Weg 1');
  assert.equal(n.wohin({ ...leer, webseite: 'javascript:1' }, 'Neue Webseite')[0][0], 'Bei Google suchen');
});
