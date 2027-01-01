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
  assert.throws(() => n.neueAufgabe(N, ' ', '')); assert.throws(() => n.neueEinnahme(N, '0', '2027-01-01', ''));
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
test('Aufgaben anlegen, abhaken, entfernen', () => {
  let t = n.neueAufgabe(n.neueAufgabe(N, 'Anrufen', '2027-01-04'), 'Ohne Datum');
  const [a, b] = n.lies(t).aufgaben;
  assert.deepEqual([a.datum, a.text, a.fertig, b.datum], ['2027-01-04', 'Anrufen', false, '']);
  t = n.hake(t, 'Aufgaben', a.zeile, true);
  assert.equal(n.lies(t).aufgaben[0].fertig, true);
  assert.throws(() => n.hake(t, 'Aufgaben', a.zeile, true)); // woanders geändert
  assert.equal(n.lies(n.ersetze(t, 'Aufgaben', b.zeile)).aufgaben.length, 1);
});
test('Checkliste: Vorlage gilt, bis etwas geändert wird', () => {
  const alle = n.PHASEN.flatMap(p => p.punkte), b = n.lies(N);
  assert.deepEqual(b.phasen.flatMap(p => p.punkte.map(x => x.text)), alle);
  assert.equal(b.phase, 'Plan festlegen');
  let t = n.hake(N, 'Checkliste', b.phasen[0].punkte[0].zeile, true);
  t = n.neuerPunkt(t, 'Extra', 'Webseite nachbauen');
  const c = n.lies(t).phasen;
  assert.equal(t.match(/## Checkliste/g).length, 1);
  assert.equal(c[0].punkte[0].fertig, true);
  assert.equal(c[1].punkte.at(-1).text, 'Extra');
  assert.equal(c.flatMap(p => p.punkte).length, alle.length + 1);
  for (const p of n.lies(t).phasen[0].punkte) t = n.ersetze(t, 'Checkliste', p.zeile);
  assert.equal(n.lies(t).phasen[0].punkte.length, 0); // Entferntes kommt nicht zurück
});
test('Phase und Stufe gehen zusammen', () => {
  const p = (t, name) => n.lies(n.setzePhase(t, name)), s = (t, st) => n.lies(n.setzeStatus(t, st, '2027-01-01'));
  assert.equal(p(N, 'Webseite nachbauen').status, 'gefunden');
  assert.equal(p(N, 'Gespräch und Angebot').status, 'kontaktiert');
  const kunde = n.setzeStatus(N, 'kunde', '2027-01-01');
  assert.equal(n.lies(kunde).phase, 'Start und Unterlagen');
  assert.equal(p(kunde, 'Webseite nachbauen').status, 'kunde'); // nie herunterstufen
  assert.equal(s(kunde, 'gefunden').phase, 'Plan festlegen');
  assert.equal(s(n.setzePhase(kunde, 'Planbare Anfragen'), 'verloren').phase, 'Planbare Anfragen');
  assert.equal(s(n.setzePhase(N, 'Gespräch und Angebot'), 'angebot').phase, 'Gespräch und Angebot');
  assert.throws(() => n.setzePhase(N, 'x'));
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
  assert.deepEqual([b.status, b.phase, b.telefon, b.email, b.quelle, b.leads.length], ['kontaktiert', 'Gespräch und Angebot', '02689 1', 'a@example.com', 'Webseite', 0]);
  assert.deepEqual([b.verlauf.length, b.aufgaben[0].datum, b.aufgaben[0].text], [1, '2027-01-04', 'Zurückrufen: Eva ## Leads']);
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
