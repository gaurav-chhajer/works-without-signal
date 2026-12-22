const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createVisitStore, createStub, isToday } = require('../src/visits');

function memoryStorage() {
  const data = new Map();
  return {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => data.set(key, value),
  };
}
const entry = {
  id: 'visit-1',
  shop: 'Corner Shop',
  outcome: 'Order placed',
  note: '10 boxes',
};

test('offline visit survives restart, waits for backoff, then syncs', async () => {
  const storage = memoryStorage();
  let now = 1000;
  let online = false;
  const send = createStub(storage, () => online);
  let store = createVisitStore(storage, send, () => now);
  await store.load();
  await store.add(entry);
  await store.sync();
  assert.equal(store.getVisits()[0].attempts, 1);
  assert.equal(store.getVisits()[0].syncedAt, null);
  store = createVisitStore(storage, send, () => now);
  await store.load();
  assert.equal(store.getVisits()[0].shop, entry.shop);
  online = true;
  await store.sync();
  assert.equal(store.getVisits()[0].syncedAt, null);
  now += 2000;
  await store.sync();
  assert.equal(store.getVisits()[0].syncedAt, now);
  assert.equal(
    JSON.parse(await storage.getItem('fieldnote.stub.receipts.v1'))[entry.id]
      .note,
    entry.note
  );
});

test('lost acknowledgement and concurrent sync requests replay a single receipt', async () => {
  const storage = memoryStorage();
  const stub = createStub(storage, () => true);
  let calls = 0;
  const store = createVisitStore(storage, async (visit) => {
    await stub(visit);
    if (++calls === 1) throw new Error('Acknowledgement lost');
  });
  await store.load();
  await Promise.all([store.add(entry), store.add({ ...entry, id: 'visit-2' })]);
  await Promise.all([store.sync(), store.sync()]);
  assert.equal(calls, 2);
  await store.sync(true);
  assert.equal(calls, 3);
  assert.ok(store.getVisits().every((visit) => visit.syncedAt));
  assert.equal(
    Object.keys(JSON.parse(await storage.getItem('fieldnote.stub.receipts.v1')))
      .length,
    2
  );
});

test('today uses the local calendar date', () => {
  const today = new Date(2026, 11, 21, 12);
  assert.equal(isToday(new Date(2026, 11, 21, 0, 1).getTime(), today), true);
  assert.equal(isToday(new Date(2026, 11, 20, 23, 59).getTime(), today), false);
});

test('photo sync retries and acknowledges only after the attachment is copied', async () => {
  const storage = memoryStorage();
  const photoId = entry.id;
  let online = false;
  let failCopy = true;
  let now = 1000;
  await storage.setItem(`photo.${photoId}`, 'shop-photo-bytes');
  const stub = createStub(
    storage,
    () => online,
    async (id) => {
      if (failCopy) throw new Error('Photo upload interrupted');
      await storage.setItem(
        `receipt-photo.${id}`,
        await storage.getItem(`photo.${id}`)
      );
    }
  );
  let store = createVisitStore(storage, stub, () => now);
  await store.load();
  await store.add({ ...entry, photoId });
  await store.sync();
  store = createVisitStore(storage, stub, () => now);
  await store.load();
  assert.equal(store.getVisits()[0].photoId, photoId);
  online = true;
  now += 2000;
  await store.sync();
  assert.equal(store.getVisits()[0].syncedAt, null);
  assert.equal(await storage.getItem('fieldnote.stub.receipts.v1'), null);
  failCopy = false;
  now += 4000;
  await store.sync();
  assert.equal(store.getVisits()[0].syncedAt, now);
  assert.equal(
    await storage.getItem(`receipt-photo.${photoId}`),
    'shop-photo-bytes'
  );
  assert.equal(
    JSON.parse(await storage.getItem('fieldnote.stub.receipts.v1'))[entry.id]
      .photoId,
    photoId
  );
});
