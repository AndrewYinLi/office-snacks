'use strict';

// Only send a named, nonempty list. "pending" is durable, so closing the
// page in the middle of a write cannot turn a draft into a lost update.
function createPublisher({read, write, request, notify, exclusive = fn => fn()}) {
  let running, failure = '', retry, delay = 2000, unsaved = false;
  const storageError = 'Enable site storage to keep your list and editing access.';

  function change() {
    const state = read();
    const publish = state.auto && state.first && state.last && Object.keys(state.ranks).length;
    if (publish && !state.publicId) {
      state.publicId = crypto.randomUUID();
      state.editKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), b =>
        b.toString(16).padStart(2,'0')).join('');
    }
    // Legacy private names require a fresh save before they can go public.
    if (state.publicId && (state.auto || state.removing)) {
      state.pending = crypto.randomUUID();
    }
    unsaved = !write();
    if (unsaved) {
      failure = storageError;
      notify(failure);
      return;
    }
    return flush();
  }

  async function sendLatest() {
    while (read().pending) {
      if (unsaved) return;
      const {first, last, ranks, publicId, editKey, pending, auto} = read();
      const put = auto && first && last && Object.keys(ranks).length > 0;
      const body = put ? JSON.stringify({first,last,ranks}) : undefined;
      try {
        await request('/'+publicId, {
          method: put ? 'PUT' : 'DELETE', body, keepalive:true,
          headers:{'X-Edit-Key':editKey, ...(put && {'Content-Type':'application/json'})},
          signal: AbortSignal.timeout(15000)
        });
      } catch(err) {
        if (pending !== read().pending) continue;
        // A previous DELETE may have succeeded before the connection dropped.
        if (put || err.status !== 404) throw err;
      }

      const current = read();
      if (current.pending !== pending) continue;
      delete current.pending;
      delete current.removing;
      if (put) current.published = body;
      else {
        delete current.published;
        delete current.publicId;
        delete current.editKey;
      }
      unsaved = !write();
    }
  }

  function flush() {
    if (running) return running;
    clearTimeout(retry);
    if (unsaved && !write()) {
      failure = storageError;
      notify(failure);
      return Promise.resolve();
    }
    unsaved = false;
    failure = '';
    notify('');
    if (!read().pending) return Promise.resolve();
    running = Promise.resolve().then(() => exclusive(sendLatest)).then(() => {
      delay = 2000;
    }).catch(err => {
      failure = err.status ? err.message : 'Couldn’t update your public list. Check your connection.';
      if (!err.status || err.status >= 500 || err.status === 429) {
        retry = setTimeout(flush,delay);
        delay = Math.min(60000, delay*2);
      }
    }).finally(() => {
      running = null;
      if (unsaved) failure = storageError;
      if (!failure && read().pending) return flush();
      notify(failure);
    });
    return running;
  }
  return {change, flush, get error(){return failure;}};
}

const scoreTiers = ['F','D','C','B','A','S'];
function officeScores(items, votes) {
  return items.map(item => {
    const counts = votes[item.id] || {};
    let count = 0, total = 0;
    scoreTiers.forEach((tier, score) => {
      const n = counts[tier] || 0;
      count += n;
      total += n * score;
    });
    const mean = count ? total / count : null;
    return {item, count, mean, grade:count ? scoreTiers[Math.round(mean)] : null};
  }).sort((a,b) => (b.mean ?? -1) - (a.mean ?? -1) || b.count - a.count ||
    a.item.brand.localeCompare(b.item.brand) || a.item.flavor.localeCompare(b.item.flavor));
}
