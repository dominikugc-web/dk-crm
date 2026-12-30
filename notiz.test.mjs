// Prüfen: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { lies, setze, protokolliere } from './notiz.js';

const N = '---\ntags: [crm]\nstatus: gefunden\ntelefon: "02689 1"\nfaellig:\n---\n\n# A\n\n## Befund\n- x: "y"\n\n## Kontaktverlauf\n\n## Projekt\n- z\n';

test('Feld ändern lässt den Rest unberührt', () => {
  const t = setze(N, 'status', 'gespräch');
  assert.equal(t, N.replace('status: gefunden', 'status: gespräch'));
  assert.equal(setze(setze(N, 'faellig', '2027-01-05'), 'faellig', ''), N);
});
test('Sonderzeichen überleben Speichern und Lesen', () => {
  const s = 'Anrufen: "Chef" \\ #1';
  assert.equal(lies(setze(N, 'naechster_schritt', s)).naechster_schritt, s);
  assert.equal(lies(setze(N, 'ort', 'A\n---\nstatus: kunde')).status, 'gefunden');
});
test('Ungültige Werte werden abgelehnt', () => {
  for (const [f, w] of [['status', 'x'], ['potenzial', '9'], ['faellig', 'morgen'], ['tags', 'x']])
    assert.throws(() => setze(N, f, w));
});
test('Verlauf landet im richtigen Abschnitt, in Reihenfolge', () => {
  const t = protokolliere(protokolliere(N, 'eins', '2027-01-01'), 'zwei', '2027-01-02');
  const a = lies(t).abschnitte;
  assert.equal(a[1].text, '- 2027-01-01: eins\n- 2027-01-02: zwei');
  assert.equal(a[2].text, '- z');
});
