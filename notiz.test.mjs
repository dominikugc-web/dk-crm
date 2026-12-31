// Prüfen: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as n from './notiz.js';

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
test('Kunde bekommt die Checkliste genau einmal', () => {
  let t = n.setzeStatus(N, 'kunde', '2027-01-01');
  const anzahl = Object.values(n.CHECKLISTE).flat().length;
  assert.equal(n.lies(t).checkliste.length, anzahl);
  t = n.neuerPunkt(n.setzeStatus(t, 'kunde', '2027-01-01'), 'Extra', 'Webseite');
  const c = n.lies(t).checkliste;
  assert.equal(c.length, anzahl + 1);
  assert.equal(c.find(p => p.text === 'Extra').gruppe, 'Webseite');
  assert.equal(c.at(-1).gruppe, 'Werbung und Leads');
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
