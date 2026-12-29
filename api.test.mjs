import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { handleApi } from './api.mjs';
import { openDB } from './dev-db.mjs';

const validIds = Array.from({ length: 30 }, (_, i) => 'snack-' + i);
const key = randomBytes(32).toString('hex');
const entry = { first: 'Sam', last: 'Lee', ranks: { 'snack-0': 'S', 'snack-2': 'C' } };
const listPath = () => '/api/lists/' + randomUUID();

function fixture(t) {
  const db = openDB();
  t.after(() => db.close());
  async function call(path, method = 'GET', body, editKey = key, ip = '192.0.2.1') {
    const headers = { 'CF-Connecting-IP': ip };
    if (editKey && method !== 'GET') headers['X-Edit-Key'] = editKey;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const req = new Request('https://office.test' + path, {
      method,
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const response = await handleApi(req, db, validIds);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
    const data = await response.json();
    if (!response.ok) assert.equal(typeof data.error, 'string');
    return { status: response.status, data, headers: response.headers };
  }
  return { db, call };
}

test('publish, read publicly, update, delete and confirm removal', async t => {
  const { db, call } = fixture(t);
  const path = listPath();
  assert.deepEqual((await call('/api/lists')).data, { lists: [], next: null });
  assert.equal((await call(path)).status, 404);
  const published = await call(path, 'PUT', { ...entry, first: '  Sam ', last: ' Lee  ' });
  assert.equal(published.status, 201);
  const { updated } = published.data;
  assert.ok(Number.isSafeInteger(updated) && updated > 0);
  assert.deepEqual(published.data, { id: path.split('/').at(-1), ...entry, updated });
  assert.deepEqual((await call(path)).data, published.data);
  assert.deepEqual((await call('/api/lists')).data, { lists: [published.data], next: null });
  assert.equal(db.prepare('SELECT edit_hash FROM lists').first().edit_hash,
    createHash('sha256').update(key).digest('hex'));
  const edited = await call(path, 'PUT', { ...entry, last: 'Wu', ranks: { 'snack-1': 'D' } });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.last, 'Wu');
  assert.deepEqual(edited.data.ranks, { 'snack-1': 'D' });
  assert.deepEqual((await call(path)).data, edited.data);
  assert.equal((await call(path, 'DELETE')).status, 200);
  assert.equal((await call(path)).status, 404);
  assert.equal((await call(path, 'DELETE')).status, 404);
  assert.deepEqual((await call('/api/lists')).data.lists, []);
});

test('vote counts reflect only current published rankings and omit personal details', async t => {
  const { call } = fixture(t);
  const snapshot = async () => (await call('/api/votes')).data;
  assert.deepEqual(await snapshot(), { votes: {} });
  const path = listPath();
  await call(path, 'PUT', entry);
  await call(listPath(), 'PUT', { ...entry, ranks: { 'snack-0': 'S', 'snack-2': 'N' } });
  assert.deepEqual(await snapshot(), {
    votes: { 'snack-0': { S: 2 }, 'snack-2': { C: 1, N: 1 } },
  });
  await call(path, 'PUT', { ...entry, ranks: { 'snack-1': 'A' } });
  assert.deepEqual(await snapshot(), {
    votes: { 'snack-0': { S: 1 }, 'snack-1': { A: 1 }, 'snack-2': { N: 1 } },
  });
  await call(path, 'DELETE');
  assert.deepEqual(await snapshot(), {
    votes: { 'snack-0': { S: 1 }, 'snack-2': { N: 1 } },
  });
});

test('votes span all pages and are read-only', async t => {
  const { call } = fixture(t);
  await Promise.all(Array.from({ length: 41 }, () => call(listPath(), 'PUT', entry)));
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const rejected = await call('/api/votes', method);
    assert.equal(rejected.status, 405);
    assert.equal(rejected.headers.get('Allow'), 'GET');
  }
  const { status, data } = await call('/api/votes');
  assert.equal(status, 200);
  assert.deepEqual(data, { votes: { 'snack-0': { S: 41 }, 'snack-2': { C: 41 } } });
});

test('Haven’t tried round-trips publicly and requires the owner key to change', async t => {
  const { call } = fixture(t);
  const path = listPath();
  const untried = { ...entry, ranks: { 'snack-0': 'N' } };
  const published = await call(path, 'PUT', untried);
  assert.equal(published.status, 201);
  assert.deepEqual(published.data.ranks, untried.ranks);
  assert.deepEqual((await call('/api/lists')).data.lists[0].ranks, untried.ranks);
  const wrongKey = randomBytes(32).toString('hex');
  assert.equal((await call(path, 'PUT', entry, wrongKey)).status, 403);
  assert.deepEqual((await call(path)).data.ranks, untried.ranks);
  assert.equal((await call(path, 'PUT', entry)).status, 200);
  assert.equal((await call(path, 'PUT', untried, wrongKey)).status, 403);
  assert.deepEqual((await call(path)).data.ranks, entry.ranks);
  assert.equal((await call(path, 'PUT', untried)).status, 200);
  assert.deepEqual((await call(path)).data.ranks, untried.ranks);
});

test('missing, malformed and wrong keys cannot overwrite or delete', async t => {
  const { call } = fixture(t);
  const path = listPath();
  const initial = await call(path, 'PUT', entry);
  for (const bad of [null, key.slice(1), 'A'.repeat(64), randomBytes(32).toString('hex')]) {
    assert.equal((await call(path, 'PUT', { ...entry, first: 'Other' }, bad)).status, 403);
    assert.equal((await call(path, 'DELETE', undefined, bad)).status, 403);
  }
  assert.deepEqual((await call(path)).data, initial.data);
});

test('rejects invalid routes, methods, names, malformed JSON and unsupported ratings', async t => {
  const { call } = fixture(t);
  const path = listPath();
  assert.equal((await call('/api/lists/not-a-uuid', 'PUT', entry)).status, 404);
  assert.equal((await call('/api/lists?cursor=bad')).status, 400);
  assert.equal((await call('/api/lists?cursor=1.' + randomUUID() + '.extra')).status, 400);
  assert.equal((await call(path, 'POST', entry)).status, 405);
  assert.equal((await call('/api/lists', 'PUT', entry)).status, 405);
  assert.equal((await call(path, 'PUT', undefined)).status, 400);
  assert.equal((await call(path, 'PUT', 'x'.repeat(8193))).status, 413);
  for (const bad of [
    '{', 'null', [], {}, { ...entry, first: 1 }, { ...entry, first: '    ' },
    { ...entry, first: 'x'.repeat(36) }, { ...entry, last: 'One\nTwo' },
    { ...entry, last: 'Two\0' }, { ...entry, last: 'Three\u0080' },
    ...[null, [], {}, 4, 'test', { fake: 'S' }, { 'snack-1': 'a' }, { 'snack-1': 'E' },
      { 'snack-1': ['A'] }, Object.fromEntries(validIds.map(id => [id, 'C']))]
      .map(ranks => ({ ...entry, ranks })),
  ]) {
    assert.equal((await call(path, 'PUT', bad)).status, 400);
  }
  assert.equal((await call('/api/lists')).data.lists.length, 0);
  const ranks = Object.fromEntries(validIds.slice(0, 29).map((id, i) => [id, 'SABCDF'[i % 6]]));
  const valid = await call(path, 'PUT', { first: '李', last: "O'Connell", ranks });
  assert.equal(valid.status, 201);
  assert.deepEqual(valid.data.ranks, ranks);
});

test('keyset pagination is newest first and resolves tied millisecond timestamps', async t => {
  const { call } = fixture(t);
  t.mock.method(Date, 'now', () => 1700000000000);
  const paths = Array.from({ length: 81 }, listPath);
  await Promise.all(paths.map(path => call(path, 'PUT', entry)));
  t.mock.method(Date, 'now', () => 1700000000001);
  await call(paths[0], 'PUT', entry);
  const expected = paths.map(path => path.split('/').pop());
  const latest = expected.shift();
  const found = [];
  let cursor = '';
  for (const count of [40, 40, 1]) {
    const { data } = await call('/api/lists' + cursor);
    assert.equal(data.lists.length, count);
    found.push(...data.lists.map(list => list.id));
    cursor = data.next ? '?cursor=' + encodeURIComponent(data.next) : '';
  }
  assert.equal(cursor, '');
  assert.deepEqual(found, [latest, ...expected.sort().reverse()]);
});

test('bounds creation per network, keeps owner edits available, expires stale buckets', async t => {
  const { call, db } = fixture(t);
  let now = 1700000000000;
  t.mock.method(Date, 'now', () => now);
  const owned = listPath();
  await call(owned, 'PUT', entry);
  const results = await Promise.all(Array.from({ length: 100 }, () => call(listPath(), 'PUT', entry)));
  assert.equal(results.filter(r => r.status === 201).length, 99);
  const blocked = results.find(r => r.status === 429);
  assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
  const bucket = db.prepare('SELECT * FROM creation_limits').first();
  assert.match(bucket.bucket, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(bucket).includes('192.0.2.1'));
  assert.equal((await call(owned, 'PUT', entry)).status, 200);
  assert.equal((await call(owned, 'DELETE')).status, 200);
  assert.equal((await call(listPath(), 'PUT', entry)).status, 429);
  assert.equal((await call(listPath(), 'PUT', entry, key, '192.0.2.2')).status, 201);
  now += 600000;
  assert.equal((await call(listPath(), 'PUT', entry)).status, 201);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM creation_limits').first().n, 1);
});

test('database failures do not expose details, and a failed batch rolls back', async t => {
  const { db } = fixture(t);
  const failed = await handleApi(new Request('https://office.test/api/lists'), {}, validIds);
  assert.equal(failed.status, 503);
  assert.equal(typeof (await failed.json()).error, 'string');
  const insert = db.prepare('INSERT INTO creation_limits VALUES (?, ?, ?)').bind('example', 1, 1);
  assert.throws(() => db.batch([insert, insert]));
  assert.equal(db.prepare('SELECT * FROM creation_limits').first(), null);
});
