// Anmeldung mit E-Mail und Passwort (Firebase, Projekt dk-visuals-crm). Im geschützten Bereich liegen die Zugänge zu GitHub und FastBill und neue Anfragen von der Webseite.
// API ist eine öffentliche Projektkennung, kein Geheimnis. Den Schutz machen Passwort und Datenbankregeln.
const API = 'AIzaSyD4WdZhbV2fqa2zEoK7xXLxBcSz4-OJgSA';
const DOKUMENTE = 'https://firestore.googleapis.com/v1/projects/dk-visuals-crm/databases/(default)/documents/';
const MELDEN = 'https://dk-visuals-melden.stempeluhr.workers.dev/';
const MERKER = 'dk-crm-sitzung';
const fehler = (code, text) => Object.assign(new Error(text), { code });

const TEXTE = {
  INVALID_LOGIN_CREDENTIALS: 'E-Mail oder Passwort stimmt nicht.', EMAIL_NOT_FOUND: 'E-Mail oder Passwort stimmt nicht.',
  INVALID_PASSWORD: 'E-Mail oder Passwort stimmt nicht.', INVALID_EMAIL: 'Diese E-Mail-Adresse ist nicht gültig.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Warte ein paar Minuten oder setze das Passwort neu.',
  TOKEN_EXPIRED: 'Bitte melde dich neu an.', INVALID_REFRESH_TOKEN: 'Bitte melde dich neu an.',
  EXPIRED_OOB_CODE: 'Der Link aus der Mail ist abgelaufen. Fordere einen neuen an.', INVALID_OOB_CODE: 'Der Link aus der Mail wurde schon benutzt oder ist ungültig. Fordere einen neuen an.',
  WEAK_PASSWORD: 'Das Passwort ist zu kurz.',
  USER_NOT_FOUND: 'Bitte melde dich neu an.', USER_DISABLED: 'Dieses Konto ist gesperrt.',
};

async function ruf(adresse, opt) {
  let r;
  try { r = await fetch(adresse, { cache: 'no-store', ...opt }); }
  catch { throw fehler(0, 'Keine Verbindung. Prüfe dein Internet.'); }
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const grund = String(j.error?.message || '').split(' ')[0];
  throw Object.assign(fehler(TEXTE[grund] ? 'anmeldung' : r.status, TEXTE[grund] || `Die Anmeldung antwortet nicht richtig (${r.status}).`), { status: r.status });
}
const post = (pfad, daten) => ruf(`https://identitytoolkit.googleapis.com/v1/accounts:${pfad}?key=${API}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'de' }, body: JSON.stringify(daten),
});

let ausweis = '';
export const gemerkt = () => !!localStorage.getItem(MERKER);
export const email = () => { try { return JSON.parse(atob(ausweis.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch { return ''; } };
export function abmelden() { ausweis = ''; localStorage.removeItem(MERKER); }

export async function anmelden(email, passwort) {
  const j = await post('signInWithPassword', { email, password: passwort, returnSecureToken: true });
  ausweis = j.idToken; localStorage.setItem(MERKER, j.refreshToken);
}
export async function fortsetzen() {
  const j = await ruf(`https://securetoken.googleapis.com/v1/token?key=${API}`, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: localStorage.getItem(MERKER) || '' }),
  });
  ausweis = j.id_token; localStorage.setItem(MERKER, j.refresh_token);
}
export const passwortMail = email => post('sendOobCode', { requestType: 'PASSWORD_RESET', email, continueUrl: 'https://dominikugc-web.github.io/dk-crm/' });
export const setzePasswort = async (oobCode, newPassword) => (await post('resetPassword', { oobCode, newPassword })).email;

const kopf = () => ({ Authorization: `Bearer ${ausweis}` });
// name: 'github' oder 'fastbill'. Ergebnis ist null, solange nichts hinterlegt ist
export async function ladeZugang(name) {
  try { return Object.fromEntries(Object.entries((await ruf(DOKUMENTE + 'zugang/' + name, { headers: kopf() })).fields || {}).map(([k, v]) => [k, v.stringValue])); }
  catch (e) {
    if (e.status === 404) return null;
    if (e.status === 403) throw fehler('anmeldung', 'Dieses Konto hat keinen Zugriff auf das CRM.');
    throw e;
  }
}
export async function merkeZugang(name, werte) {
  await fortsetzen(); // der Ausweis gilt nur eine Stunde
  await ruf(DOKUMENTE + 'zugang/' + name, { method: 'PATCH', headers: { ...kopf(), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(werte).map(([k, v]) => [k, { stringValue: v }])) }) });
}

// Neue Anfragen von der Webseite, die neueste zuerst
export async function ladeAnfragen() {
  await fortsetzen();
  const j = await ruf(DOKUMENTE + 'anfragen?pageSize=300', { headers: kopf() });
  return (j.documents || []).map(d => ({ ...Object.fromEntries(['name', 'betrieb', 'telefon', 'email', 'wunsch'].map(f => [f, d.fields?.[f]?.stringValue || ''])), id: d.name.split('/').pop(), zeit: d.createTime }))
    .sort((a, b) => b.zeit.localeCompare(a.zeit));
}
export async function loescheAnfrage(id) {
  await fortsetzen();
  await ruf(DOKUMENTE + 'anfragen/' + encodeURIComponent(id), { method: 'DELETE', headers: kopf() });
}

// Dieses Gerät für Meldungen bei neuen Anfragen merken (Dienst in push/). neu: gleich eine Probemeldung schicken
export async function merkeGeraet(sub, neu) {
  await fortsetzen();
  await ruf(MELDEN + 'anmelden', { method: 'POST', headers: { ...kopf(), 'Content-Type': 'application/json' }, body: JSON.stringify({ sub, neu }) });
}
