// Sameiginleg staða: eftirfylgni skóla, verkefni, hök í leiðarvísi og virkniskrá.
import { pipeline, hashToObject } from './_redis.js';
import { json } from './_auth.js';

const KEYS = { school: 'usa:schools', todo: 'usa:todos', check: 'usa:checks', meta: 'usa:meta' };
const LOG = 'usa:log';

export async function GET() {
  try {
    const [schools, todos, checks, meta, log] = await pipeline([
      ['HGETALL', KEYS.school],
      ['HGETALL', KEYS.todo],
      ['HGETALL', KEYS.check],
      ['HGETALL', KEYS.meta],
      ['LRANGE', LOG, '0', '199'],
    ]);
    return json({
      schools: hashToObject(schools),
      todos: hashToObject(todos),
      checks: hashToObject(checks),
      meta: hashToObject(meta),
      log: (log || []).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean),
      serverTime: Date.now(),
    });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const key = KEYS[body.kind];
    const id = String(body.id || '');
    if (!key || !id || id.length > 120) return json({ error: 'Ógild beiðni' }, 400);
    const cmds = [];
    if (body.value === null) {
      cmds.push(['HDEL', key, id]);
    } else {
      const v = JSON.stringify(body.value);
      if (v.length > 100000) return json({ error: 'Of stórt' }, 413);
      cmds.push(['HSET', key, id, v]);
    }
    if (body.log && typeof body.log === 'object') {
      const entry = JSON.stringify({
        t: Date.now(),
        by: String(body.log.by || '').slice(0, 40),
        kind: body.kind,
        id,
        text: String(body.log.text || '').slice(0, 300),
      });
      cmds.push(['LPUSH', LOG, entry], ['LTRIM', LOG, '0', '499']);
    }
    await pipeline(cmds);
    return json({ ok: true });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
}
