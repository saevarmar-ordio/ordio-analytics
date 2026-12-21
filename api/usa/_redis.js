// Lítill Upstash Redis REST client (engir npm pakkar).
// Vercel Marketplace setur KV_REST_API_URL / KV_REST_API_TOKEN
// (eða UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).

function conf() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis er ekki tengt (vantar KV_REST_API_URL / KV_REST_API_TOKEN)');
  return { url: url.replace(/\/$/, ''), token };
}

export async function redis(...command) {
  const { url, token } = conf();
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(command),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

export async function pipeline(commands) {
  const { url, token } = conf();
  const res = await fetch(url + '/pipeline', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
  });
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error(data.error || 'Redis villa');
  return data.map((d) => {
    if (d.error) throw new Error(d.error);
    return d.result;
  });
}

// HGETALL skilar [field, value, field, value, ...]
export function hashToObject(arr) {
  const out = {};
  if (!arr) return out;
  for (let i = 0; i < arr.length; i += 2) {
    try { out[arr[i]] = JSON.parse(arr[i + 1]); } catch { out[arr[i]] = arr[i + 1]; }
  }
  return out;
}
