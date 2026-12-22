const KEY = 'fieldnote.visits.v1';
const RECEIPTS = 'fieldnote.stub.receipts.v1';

function createVisitStore(storage, send, now = Date.now) {
  let visits = [];
  let tail = Promise.resolve();
  let activeSync = null;
  const listeners = new Set();
  const serialize = (work) => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  const publish = (next) => {
    visits = next;
    listeners.forEach((listener) => listener(visits));
  };
  const persist = async (next) => {
    await storage.setItem(KEY, JSON.stringify(next));
    publish(next);
  };
  const update = (id, changes) =>
    serialize(() =>
      persist(
        visits.map((visit) =>
          visit.id === id ? { ...visit, ...changes } : visit
        )
      )
    );
  const runSync = async (force) => {
    const pending = visits.filter(
      (visit) => !visit.syncedAt && (force || visit.nextAttemptAt <= now())
    );
    for (const visit of pending) {
      try {
        await send(visit);
      } catch {
        const attempts = visit.attempts + 1;
        await update(visit.id, {
          attempts,
          nextAttemptAt:
            now() + Math.min(60000, 2000 * 2 ** Math.min(attempts - 1, 5)),
        });
        continue;
      }
      await update(visit.id, { syncedAt: now(), nextAttemptAt: 0 });
    }
  };
  return {
    getVisits: () => visits,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: () =>
      serialize(async () => {
        const saved = await storage.getItem(KEY);
        publish(saved ? JSON.parse(saved) : []);
      }),
    add: (entry) =>
      serialize(async () => {
        const visit = {
          ...entry,
          createdAt: now(),
          syncedAt: null,
          attempts: 0,
          nextAttemptAt: 0,
        };
        await persist([visit, ...visits]);
        return visit;
      }),
    sync(force = false) {
      if (!activeSync) {
        activeSync = runSync(force).finally(() => {
          activeSync = null;
        });
      }
      return activeSync;
    },
  };
}

// A durable fake server with idempotency by visit ID. The transport can fail
// before a receipt is written, and replays after a lost acknowledgement are safe.
function createStub(storage, isOnline, copyPhoto) {
  return async (visit) => {
    if (!isOnline()) throw new Error('Offline');
    const receipts = JSON.parse((await storage.getItem(RECEIPTS)) || '{}');
    if (Object.hasOwn(receipts, visit.id)) return;
    if (visit.photoId) {
      if (!copyPhoto) throw new Error('Photo transport unavailable');
      await copyPhoto(visit.photoId);
    }
    if (!isOnline()) throw new Error('Offline');
    receipts[visit.id] = {
      id: visit.id,
      shop: visit.shop,
      outcome: visit.outcome,
      note: visit.note,
      createdAt: visit.createdAt,
      photoId: visit.photoId ?? null,
    };
    await storage.setItem(RECEIPTS, JSON.stringify(receipts));
  };
}

function isToday(timestamp, date = new Date()) {
  return new Date(timestamp).toDateString() === date.toDateString();
}

module.exports = { createVisitStore, createStub, isToday };
