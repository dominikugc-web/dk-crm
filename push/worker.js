// Meldet Dominik neue Anfragen von der Webseite aufs Handy (Cloudflare Worker, kostenlos). Bausteine aus dem Dayliner-Dienst.
// Name, Telefon und Anliegen gehen nie hier durch, nur „es gibt etwas Neues“. Die Anfrage selbst liegt in Firestore.
//   POST /neu       ohne Anmeldung, von der Webseite nach dem Absenden. Höchstens eine Meldung in zwei Minuten
//   POST /anmelden  { sub, neu }  Gerät merken, nur mit Dominiks CRM-Anmeldung. neu: gleich eine Probemeldung schicken
// Geheimnis VAPID_PRIVATE: einrichten.sh
const PROJECT = 'dk-visuals-crm', UID = 'dominik-crm';
const VAPID_PUBLIC = 'BOu1bdZ9nV-wJfRYVEYRPb9F8I6spsdJ84Nol7hixg3dP1Kha6nJy2JFMDkb1wiYZ9VtzL_3bYOdpfw8NY56CNc';
const ORIGINS = ['https://dominikugc-web.github.io'];
const PAUSE = 120;

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const concat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

let jwks = null, jwksAt = 0;
async function verifyToken(tok) {
  const [h, p, s] = (tok || '').split('.');
  if (!p) throw new Error('kein Token');
  const head = JSON.parse(new TextDecoder().decode(unb64u(h))), pay = JSON.parse(new TextDecoder().decode(unb64u(p)));
  if (!s) throw new Error('kein Token');
  if (!jwks || Date.now() - jwksAt > 3600e3) {
    jwks = (await (await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')).json()).keys;
    jwksAt = Date.now();
  }
  const jwk = jwks.find(k => k.kid === head.kid);
  if (!jwk || head.alg !== 'RS256') throw new Error('Schlüssel unbekannt');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(h + '.' + p))) throw new Error('Signatur falsch');
  const now = Date.now() / 1000;
  if (pay.aud !== PROJECT || pay.iss !== 'https://securetoken.google.com/' + PROJECT || pay.exp < now || !pay.sub) throw new Error('Token ungültig');
  return pay;
}

// Web Push (RFC 8291 Verschlüsselung, RFC 8292 Absender)
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
async function encrypt(sub, payload) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(enc.encode('WebPush: info\0'), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([as.length]), as, ct);
}
async function vapid(endpoint, env) {
  const pub = unb64u(VAPID_PUBLIC);
  const jwk = { kty: 'EC', crv: 'P-256', d: env.VAPID_PRIVATE, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)) };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://dominikugc-web.github.io/dk-crm/' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${VAPID_PUBLIC}`;
}
async function push(sub, data, env) {
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapid(sub.endpoint, env), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    body: await encrypt(sub, JSON.stringify(data)),
  });
  return r.status;
}

async function melde(env, data) {
  const list = JSON.parse(await env.SUBS.get('geraete') || '[]');
  const stand = await Promise.all(list.map(s => push(s, data, env).catch(() => 0)));
  const keep = list.filter((_, i) => stand[i] !== 404 && stand[i] !== 410);   // abgemeldete Geräte vergessen
  if (keep.length !== list.length) await env.SUBS.put('geraete', JSON.stringify(keep));
  return stand.filter(s => s >= 200 && s < 300).length;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS[0], 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
    const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST' || !ORIGINS.includes(origin)) return out({ error: 'nicht erlaubt' }, 403);
    const path = new URL(req.url).pathname;
    if (path === '/neu') {
      if (await env.SUBS.get('pause')) return out({ ok: true });
      await env.SUBS.put('pause', '1', { expirationTtl: PAUSE });
      await melde(env, { title: 'Neue Anfrage', body: 'Jemand hat das Formular auf deiner Webseite abgeschickt.' });
      return out({ ok: true });
    }
    if (path === '/anmelden') {
      try { if ((await verifyToken((req.headers.get('Authorization') || '').replace('Bearer ', ''))).sub !== UID) throw new Error('fremdes Konto'); }
      catch { return out({ error: 'nicht angemeldet' }, 401); }
      const { sub: s, neu } = await req.json().catch(() => ({}));
      if (!s?.endpoint?.startsWith('https://') || !s.keys?.p256dh || !s.keys?.auth) return out({ error: 'Gerät fehlt' }, 400);
      const geraet = { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
      const list = JSON.parse(await env.SUBS.get('geraete') || '[]');
      if (!list.some(x => x.endpoint === s.endpoint)) await env.SUBS.put('geraete', JSON.stringify([...list, geraet].slice(-6)));
      if (neu && await push(geraet, { title: 'Meldungen sind an', body: 'So sieht es aus, wenn eine neue Anfrage kommt.' }, env).catch(() => 0) >= 300) return out({ error: 'Probemeldung nicht angenommen' }, 502);
      return out({ ok: true });
    }
    return out({ error: 'unbekannt' }, 404);
  },
};
