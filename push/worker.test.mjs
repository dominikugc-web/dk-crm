// Prüft den ganzen Dienst ohne Netz: Anmeldung, Verschlüsselung (wird hier wie auf dem Handy entschlüsselt), Bremse, abgemeldete Geräte
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import worker from './worker.js';
const { subtle } = crypto, enc = new TextEncoder(), b = x => Buffer.from(x).toString('base64url');
const W = 'https://dominikugc-web.github.io';
const geheim = new URL('.dev.vars', import.meta.url);
test('Meldedienst', { skip: !existsSync(geheim) }, async () => {
  const rsa = await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const jwk = { ...await subtle.exportKey('jwk', rsa.publicKey), kid: 'k' };
  const ausweis = async (mehr = {}) => { const t = b(JSON.stringify({ alg: 'RS256', kid: 'k' })) + '.' + b(JSON.stringify({ aud: 'dk-visuals-crm', iss: 'https://securetoken.google.com/dk-visuals-crm', sub: 'dominik-crm', exp: Date.now() / 1000 + 99, ...mehr })); return t + '.' + b(await subtle.sign('RSASSA-PKCS1-v1_5', rsa.privateKey, enc.encode(t))); };
  const geraet = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), ua = new Uint8Array(await subtle.exportKey('raw', geraet.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://push.example/1', keys: { p256dh: b(ua), auth: b(auth) } };
  const kv = new Map(), post = []; let antwort = 201;
  const env = { VAPID_PRIVATE: readFileSync(geheim, 'utf8').match(/"(.+)"/)[1], SUBS: { get: async k => kv.get(k) ?? null, put: async (k, v) => void kv.set(k, v) } };
  globalThis.fetch = async (u, o) => { if (String(u).includes('/jwk/')) return Response.json({ keys: [jwk] }); post.push({ u, ...o }); return new Response(null, { status: antwort }); };
  const ruf = async (p, { t, body, origin = W } = {}) => (await worker.fetch(new Request('https://x' + p, { method: 'POST', headers: { Origin: origin, ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: body && JSON.stringify(body) }), env)).status;
  const hk = async (salt, ikm, info, n) => new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const lies = async d => { const salt = d.slice(0, 16), as = d.slice(21, 86), z = await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, geraet.privateKey, 256);
    const ikm = await hk(auth, z, Buffer.concat([enc.encode('WebPush: info\0'), ua, as]), 32), k = await subtle.importKey('raw', await hk(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
    return JSON.parse(Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: await hk(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12) }, k, d.slice(86))).subarray(0, -1).toString()); };

  assert.equal(await ruf('/anmelden', { body: { sub } }), 401);
  assert.equal(await ruf('/anmelden', { t: await ausweis({ sub: 'fremd' }), body: { sub } }), 401);
  assert.equal(await ruf('/anmelden', { t: await ausweis({ exp: 1 }), body: { sub } }), 401);
  assert.equal(await ruf('/anmelden', { t: await ausweis({ aud: 'anderes' }), body: { sub } }), 401);
  assert.equal(await ruf('/anmelden', { t: (await ausweis()).slice(0, -8) + 'AAAAAAAA', body: { sub } }), 401);
  assert.equal(await ruf('/neu', { origin: 'https://fremd.example' }), 403);
  assert.equal(kv.size, 0);
  const t = await ausweis();
  assert.equal(await ruf('/anmelden', { t, body: {} }), 400);
  assert.equal(await ruf('/anmelden', { t, body: { sub, neu: true } }), 200);
  assert.equal((await lies(post[0].body)).title, 'Meldungen sind an');
  assert.equal(await ruf('/anmelden', { t, body: { sub } }), 200);
  assert.equal(JSON.parse(kv.get('geraete')).length, 1); assert.equal(post.length, 1);
  assert.equal(await ruf('/neu'), 200); assert.equal((await lies(post[1].body)).title, 'Neue Anfrage');
  const [, tok, k] = post[1].headers.Authorization.match(/^vapid t=(.+), k=(.+)$/), [h, p, s] = tok.split('.');
  assert.equal(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await subtle.importKey('raw', Buffer.from(k, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), Buffer.from(s, 'base64url'), enc.encode(h + '.' + p)), true);
  assert.equal(await ruf('/neu'), 200); assert.equal(post.length, 2);   // Bremse
  kv.delete('pause'); antwort = 410; await ruf('/neu'); assert.equal(kv.get('geraete'), '[]');
  assert.equal(await ruf('/sonst'), 404);
});
