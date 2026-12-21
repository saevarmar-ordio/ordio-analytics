// Sameiginleg föll fyrir innskráningu (Node.js runtime, Web Crypto).
// Kakan er "<gildistími>.<HMAC>" undirrituð með USA_SECRET.

export const COOKIE = 'usa_session';
export const MAX_AGE = 60 * 60 * 24 * 30; // 30 dagar

const enc = new TextEncoder();

function b64url(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode('session|' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export async function makeToken() {
  const secret = process.env.USA_SECRET;
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return exp + '.' + (await hmac(secret, exp));
}

export async function isAuthed(request) {
  const secret = process.env.USA_SECRET;
  if (!secret) return false;
  const token = readCookie(request, COOKIE);
  if (!token) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(secret, exp));
}

export function checkPassword(input) {
  const pw = process.env.USA_PASSWORD || '';
  if (!pw || typeof input !== 'string') return false;
  return safeEqual(input, pw);
}

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}
