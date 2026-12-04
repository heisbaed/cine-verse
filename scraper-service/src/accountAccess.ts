import type { Context, Next } from 'hono';
import type { Env } from './types';

const project = 'cine-verse-231ad';
export const ACCOUNT_CUTOFF = Date.parse('2026-12-06T23:59:00+03:00');
let keyCache: { until: number; keys: (JsonWebKey & { kid?: string })[] } | undefined;
const tokenCache = new Map<string, number>();
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));

export async function registeredToken(token: string): Promise<boolean> {
  if (!token || token.length > 12000) return false;
  const now = Date.now();
  if ((tokenCache.get(token) ?? 0) > now) return true;
  try {
    const [head, body, signature, extra] = token.split('.');
    if (!head || !body || !signature || extra) return false;
    const header = JSON.parse(new TextDecoder().decode(bytes(head))) as { alg: string; kid: string };
    const claims = JSON.parse(new TextDecoder().decode(bytes(body))) as {
      aud: string; iss: string; sub: string; exp: number; iat: number; auth_time: number;
      firebase?: { sign_in_provider?: string };
    };
    if (header.alg !== 'RS256' || !header.kid || claims.aud !== project ||
        claims.iss !== 'https://securetoken.google.com/' + project || !claims.sub || claims.sub.length > 128 ||
        !Number.isFinite(claims.exp) || claims.exp * 1000 <= now || !Number.isFinite(claims.iat) || claims.iat * 1000 > now + 300000 ||
        !Number.isFinite(claims.auth_time) || claims.auth_time * 1000 > now + 300000 ||
        !claims.firebase?.sign_in_provider || claims.firebase.sign_in_provider === 'anonymous') return false;
    if (!keyCache || keyCache.until <= now || !keyCache.keys.some(key => key.kid === header.kid)) {
      const response = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(5000) });
      if (!response.ok) return false;
      const data = await response.json<{ keys: (JsonWebKey & { kid?: string })[] }>();
      keyCache = { until: now + 3600000, keys: data.keys };
    }
    const jwk = keyCache.keys.find(key => key.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), new TextEncoder().encode(head + '.' + body))) return false;
    tokenCache.set(token, Math.min(claims.exp * 1000, now + 60000));
    if (tokenCache.size > 256) tokenCache.delete(tokenCache.keys().next().value!);
    return true;
  } catch { return false; }
}

export async function requireAccount(c: Context<{ Bindings: Env }>, next: Next) {
  if (c.req.method === 'OPTIONS' || Date.now() < ACCOUNT_CUTOFF) return next();
  const token = c.req.header('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';
  if (!await registeredToken(token)) return c.json({ error: 'Sign in to your Cineverse account to continue.' }, 401);
  return next();
}
