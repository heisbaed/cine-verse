import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_CUTOFF, registeredToken, requireAccount } from '../src/accountAccess';
import { Hono } from 'hono';
let keys: CryptoKeyPair;
let jwk: JsonWebKey;
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const json = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));
beforeAll(async () => {
  keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
async function token(provider: string, aud = 'cine-verse-231ad') {
  const now = Math.floor(Date.now() / 1000);
  const data = json({ alg: 'RS256', kid: 'migration-test' }) + '.' + json({
    aud, iss: 'https://securetoken.google.com/cine-verse-231ad', sub: 'test-user', iat: now,
    auth_time: now, exp: now + 3600, firebase: { sign_in_provider: provider },
  });
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(data));
  return data + '.' + encode(new Uint8Array(signature));
}
describe('account access at the announced cutoff', () => {
  it('allows the grace period and requires a registered signed token exactly at cutoff', async () => {
    vi.useFakeTimers(); vi.setSystemTime(ACCOUNT_CUTOFF - 1);
    const app = new Hono(); app.use('*', requireAccount); app.get('/', c => c.text('ok'));
    expect((await app.request('/')).status).toBe(200);
    vi.setSystemTime(ACCOUNT_CUTOFF);
    expect((await app.request('/')).status).toBe(401);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ keys: [{ ...jwk, kid: 'migration-test' }] })));
    const guest = await token('anonymous');
    expect(await registeredToken(guest)).toBe(false);
    expect(await registeredToken(await token('password', 'another-project'))).toBe(false);
    const signed = await token('password');
    expect((await app.request('/', { headers: { Authorization: 'Bearer ' + signed } })).status).toBe(200);
    const [head, body, signature] = signed.split('.');
    expect(await registeredToken(head + '.' + body + '.' + (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1))).toBe(false);
    vi.setSystemTime(ACCOUNT_CUTOFF + 3601000);
    expect(await registeredToken(signed)).toBe(false);
  });
});
