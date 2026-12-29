const PAGE_SIZE = 40;
const BODY_LIMIT = 8192;
const WINDOW_MS = 10 * 60 * 1000;
const CREATIONS_PER_WINDOW = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TIERS = new Set(['S', 'A', 'B', 'C', 'D', 'F', 'N']);
const FIELDS = 'id, first, last, ranks, updated';

function reply(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

function error(status, message, headers) {
  return reply({ error: message }, status, headers);
}

async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function publicList({ id, first, last, ranks, updated }) {
  return { id, first, last, ranks: JSON.parse(ranks), updated };
}

function cleanName(name) {
  if (typeof name !== 'string' || /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) return null;
  const trimmed = name.trim();
  return [...trimmed].length <= 35 ? trimmed : null;
}

function validRanks(ranks, validIds) {
  if (!ranks || Object.getPrototypeOf(ranks) !== Object.prototype) return false;
  const entries = Object.entries(ranks);
  return entries.length > 0 && entries.length <= 29 &&
    entries.every(([id, tier]) => validIds.includes(id) && TIERS.has(tier));
}

// Limit bytes even when the request doesn't include a Content-Length.
async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return error(400, 'Please send a JSON list.');
  const bytes = new Uint8Array(BODY_LIMIT);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > BODY_LIMIT) {
        await reader.cancel();
        return error(413, 'The list is too large.');
      }
      bytes.set(value, size);
      size += value.length;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return error(400, 'Please send a valid JSON list.');
  }
}

async function browse(db, cursor) {
  // The second sort key keeps pagination stable when timestamps coincide.
  const args = [];
  if (cursor !== null) {
    const [time, id, extra] = cursor.split('.');
    if (!/^\d{1,15}$/.test(time) || !UUID.test(id) || extra !== undefined) {
      return error(400, 'Invalid page cursor.');
    }
    args.push(Number(time), id);
  }
  const where = args.length ? 'WHERE (updated, id) < (?, ?)' : '';
  const { results } = await db.prepare(`
    SELECT ${FIELDS} FROM lists ${where}
    ORDER BY updated DESC, id DESC LIMIT ?
  `).bind(...args, PAGE_SIZE + 1).all();
  const lists = results.slice(0, PAGE_SIZE).map(publicList);
  const last = lists.at(-1);
  const next = results.length > PAGE_SIZE ? `${last.updated}.${last.id}` : null;
  return reply({ lists, next });
}

async function tallyVotes(db) {
  const { results } = await db.prepare(`
    SELECT rank.key AS snack, rank.value AS tier, COUNT(*) AS total
    FROM lists CROSS JOIN json_each(lists.ranks) AS rank
    GROUP BY rank.key, rank.value
  `).all();
  const votes = Object.create(null);
  for (const { snack, tier, total } of results) {
    votes[snack] ??= Object.create(null);
    votes[snack][tier] = total;
  }
  return reply({ votes });
}

async function save(request, db, id, editHash, validIds) {
  const body = await readBody(request);
  if (body instanceof Response) return body;
  const first = cleanName(body?.first);
  const last = cleanName(body?.last);
  if (!first || !last) return error(400, 'Enter a first and last name of 1–35 characters each.');
  if (!validRanks(body.ranks, validIds)) return error(400, 'Choose a valid tier for at least one snack.');

  const now = Date.now();
  const expires = (Math.floor(now / WINDOW_MS) + 1) * WINDOW_MS;
  const address = request.headers.get('CF-Connecting-IP') || 'local';
  const bucket = await digest(`creation:${expires}:${address}`);

  // D1 batches execute as one transaction. Only new IDs count toward the
  // office-wide burst limit. Deleting a list doesn't restore the allowance.
  const [, counter, saved] = await db.batch([
    db.prepare('DELETE FROM creation_limits WHERE expires <= ?').bind(now),
    db.prepare(`
      INSERT INTO creation_limits (bucket, expires, hits)
      SELECT ?, ?, 1 WHERE NOT EXISTS (SELECT 1 FROM lists WHERE id = ?)
      ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1
      RETURNING hits
    `).bind(bucket, expires, id),
    db.prepare(`
      INSERT INTO lists (id, first, last, ranks, updated, edit_hash)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM lists WHERE id = ?)
         OR (SELECT hits FROM creation_limits WHERE bucket = ?) <= ?
      ON CONFLICT(id) DO UPDATE SET
        first = excluded.first, last = excluded.last,
        ranks = excluded.ranks, updated = excluded.updated
      WHERE lists.edit_hash = excluded.edit_hash
      RETURNING ${FIELDS}
    `).bind(id, first, last, JSON.stringify(body.ranks), now, editHash, id, bucket, CREATIONS_PER_WINDOW),
  ]);
  if (counter.results[0]?.hits > CREATIONS_PER_WINDOW) {
    return error(429, 'Too many new lists from this network. Please retry later.', {
      'Retry-After': String(Math.ceil((expires - now) / 1000)),
    });
  }
  if (!saved.results.length) return error(403, 'This edit key does not match the list.');
  return reply(publicList(saved.results[0]), counter.results.length ? 201 : 200);
}

async function route(request, db, validIds) {
  const url = new URL(request.url);
  const { method } = request;
  if (url.pathname === '/api/votes') {
    if (method !== 'GET') return error(405, 'Use GET to view votes.', { Allow: 'GET' });
    return tallyVotes(db);
  }
  if (url.pathname === '/api/lists') {
    if (method !== 'GET') return error(405, 'Use GET to browse lists.', { Allow: 'GET' });
    return browse(db, url.searchParams.get('cursor'));
  }
  const id = url.pathname.match(/^\/api\/lists\/([^/]+)$/)?.[1];
  if (!UUID.test(id)) return error(404, 'List not found.');
  if (method === 'GET') {
    const list = await db.prepare(`SELECT ${FIELDS} FROM lists WHERE id = ?`).bind(id).first();
    return list ? reply(publicList(list)) : error(404, 'List not found.');
  }
  if (method !== 'DELETE' && method !== 'PUT') {
    return error(405, 'Use GET, PUT or DELETE.', { Allow: 'GET, PUT, DELETE' });
  }
  const key = request.headers.get('X-Edit-Key');
  if (!/^[0-9a-f]{64}$/.test(key)) return error(403, 'A valid edit key is required.');
  const editHash = await digest(key);
  if (method === 'PUT') return save(request, db, id, editHash, validIds);

  const deleted = await db.prepare(
    'DELETE FROM lists WHERE id = ? AND edit_hash = ? RETURNING id'
  ).bind(id, editHash).first();
  if (deleted) return reply({ ok: true });
  const exists = await db.prepare('SELECT 1 FROM lists WHERE id = ?').bind(id).first();
  return exists ? error(403, 'This edit key does not match the list.') : error(404, 'List not found.');
}

export async function handleApi(request, db, validIds) {
  try {
    return await route(request, db, validIds);
  } catch {
    return error(503, 'The list service is unavailable. Please try again shortly.');
  }
}
