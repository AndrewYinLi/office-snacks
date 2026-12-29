import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';

const source = readFileSync(new URL('./sync.js', import.meta.url), 'utf8');
const load = () => vm.runInNewContext(source + '\n({ createPublisher, officeScores })', {
  crypto, AbortSignal, clearTimeout, setTimeout,
});
const snapshot = value => JSON.parse(JSON.stringify(value));

function fixture({ respond, writable = true } = {}) {
  const state = { first: 'Sam', last: 'Lee', auto: true, ranks: { chips: 'A' } };
  const calls = [];
  let saved;
  const publisher = load().createPublisher({
    read: () => state,
    write() {
      if (writable) saved = snapshot(state);
      return writable;
    },
    request(path, { method, headers, body }) {
      calls.push({ path, method, key: headers['X-Edit-Key'], body: body && JSON.parse(body), saved });
      return respond?.(calls.length);
    },
    notify() {},
  });
  function change(fields) {
    Object.assign(state, fields);
    return publisher.change();
  }
  return { calls, publisher, change, saved: () => saved };
}

test('anonymous edits and legacy names remain private until a full name and autosave are set', async () => {
  const { change, calls, saved } = fixture();
  await change({ first: '', last: '' });
  await change({ first: 'Sam' });
  await change({ last: 'Lee', auto: undefined });
  await change({ ranks: { nuts: 'N' } });
  assert.deepEqual(saved().ranks, { nuts: 'N' });
  assert.equal(saved().publicId, undefined);
  assert.equal(calls.length, 0);
  await change({ auto: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PUT');
  assert.deepEqual(calls[0].body, { first: 'Sam', last: 'Lee', ranks: { nuts: 'N' } });
  assert.match(calls[0].key, /^[a-f0-9]{64}$/);
  assert.equal(calls[0].saved.editKey, calls[0].key);
  assert.equal(calls[0].path, '/' + calls[0].saved.publicId);
});

test('rapid edits serialize and publish the latest name and rankings on the same list', async () => {
  const hold = Promise.withResolvers();
  const { change, calls, saved } = fixture({ respond: n => n === 1 && hold.promise });
  const first = change();
  await setImmediate();
  const edits = [change({ ranks: { chips: 'C' } }), change({ last: 'Wu', ranks: { chips: 'S' } })];
  await setImmediate();
  assert.equal(calls.length, 1);
  assert.ok(saved().pending);
  hold.resolve();
  await Promise.all([first, ...edits]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, calls[0].path);
  assert.equal(calls[1].key, calls[0].key);
  assert.deepEqual(calls[1].body, { first: 'Sam', last: 'Wu', ranks: { chips: 'S' } });
  assert.deepEqual(JSON.parse(saved().published), calls[1].body);
  assert.equal(saved().pending, undefined);
});

test('empty lists stay private and resetting a published list deletes it', async () => {
  const { change, calls, saved } = fixture();
  await change({ ranks: {} });
  assert.equal(calls.length, 0);
  await change({ ranks: { chips: 'B' } });
  await change({ ranks: {} });
  assert.deepEqual(calls.map(c => c.method), ['PUT', 'DELETE']);
  assert.equal(calls[1].path, calls[0].path);
  assert.equal(calls[1].key, calls[0].key);
  assert.deepEqual(saved(), { first: 'Sam', last: 'Lee', auto: true, ranks: {} });
});

test('a failed PUT retains the pending edit and automatically retries with the same key', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { publisher, change, calls, saved } = fixture({
    respond(n) { if (n === 1) throw new Error('Offline'); },
  });
  await change();
  assert.ok(publisher.error);
  assert.ok(saved().pending);
  assert.equal(saved().editKey, calls[0].key);
  t.mock.timers.tick(2000);
  await setImmediate();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(saved().pending, undefined);
  assert.equal(publisher.error, '');
});

test('blocked storage cannot expose a list without a durable edit key on a later flush', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { publisher, change, calls } = fixture({ writable: false });
  await change();
  assert.ok(publisher.error);
  await publisher.flush();
  assert.equal(calls.length, 0);
});

test('removal supersedes an in-flight PUT and later private edits cannot resurrect the list', async () => {
  const hold = Promise.withResolvers();
  const { publisher, change, calls, saved } = fixture({
    respond(n) {
      if (n === 1) return hold.promise;
      throw Object.assign(new Error('Already removed'), { status: 404 });
    },
  });
  const first = change();
  await setImmediate();
  const removal = change({ auto: false, removing: true });
  hold.resolve();
  await Promise.all([first, removal]);
  assert.equal(publisher.error, '');
  assert.deepEqual(saved(), { first: 'Sam', last: 'Lee', auto: false, ranks: { chips: 'A' } });
  await change({ ranks: { chips: 'D' } });
  await publisher.flush();
  assert.deepEqual(calls.map(c => c.method), ['PUT', 'DELETE']);
});

test('office scores omit untried votes, round grades and sort by mean, count, brand and flavor', () => {
  const items = ['tea', 'nut', 'fig', 'gum', 'bar', 'oat', 'jam', 'pea', 'rye', 'pie']
    .map(id => ({ id, brand: id === 'fig' ? 'nut' : id, flavor: id }));
  const scores = load().officeScores(items, {
    tea: { N: 4 }, fig: { C: 1 }, gum: { C: 1 }, nut: { C: 1 },
    bar: { A: 3, S: 1, N: 9 }, oat: { S: 2 }, jam: { F: 1 },
    pea: { D: 1 }, rye: { C: 1, B: 1 }, pie: { D: 2, B: 2 },
  });
  assert.deepEqual(snapshot(scores).map(s => [s.item.id, s.count, s.mean, s.grade]), [
    ['oat', 2, 5, 'S'], ['bar', 4, 4.25, 'A'], ['rye', 2, 2.5, 'B'],
    ['pie', 4, 2, 'C'], ['gum', 1, 2, 'C'], ['fig', 1, 2, 'C'], ['nut', 1, 2, 'C'],
    ['pea', 1, 1, 'D'], ['jam', 1, 0, 'F'], ['tea', 0, null, null],
  ]);
});
