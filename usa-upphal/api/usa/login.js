import { checkPassword, makeToken, json, COOKIE, MAX_AGE } from './_auth.js';

export async function POST(request) {
  if (!process.env.USA_SECRET || !process.env.USA_PASSWORD) {
    return json({ error: 'Vantar USA_SECRET eða USA_PASSWORD í Vercel' }, 500);
  }
  let body = {};
  try { body = await request.json(); } catch {}
  // Smá töf gerir ágiskanir hægari
  await new Promise((r) => setTimeout(r, 400));
  if (!checkPassword(body.password)) return json({ error: 'Rangt lykilorð' }, 401);
  const token = await makeToken();
  return json({ ok: true }, 200, {
    'set-cookie': `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
  });
}
