// Skilar skólalista og leiðarvísi (afkóðað). Middleware tryggir innskráningu.
import { decryptBundle } from './_crypto.js';

let cache = null;

export async function GET(request) {
  try {
    if (!cache) {
      const res = await fetch(new URL('/_usa/data.enc.json', request.url), { cache: 'no-store' });
      if (!res.ok) throw new Error('Fann ekki _usa/data.enc.json (' + res.status + ')');
      cache = await decryptBundle(await res.json(), process.env.USA_SECRET);
    }
    return new Response(cache, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    });
  }
}
