const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/create-app');
const snacks = require('../src/seed/snacks');
const Subscriber = require('../src/models/Subscriber');

async function withServer(app, run) {
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

function fakeSubscriberModel({ failCreate = false } = {}) {
  const records = [];
  return {
    records,
    findOne: ({ email, manageToken }) => ({
      lean: async () => records.find((record) =>
        (email && record.email === email) || (manageToken && record.manageToken === manageToken)) || null,
    }),
    create: async (data) => {
      if (failCreate) throw new Error('database unavailable');
      if (records.some((record) => record.email === data.email)) {
        const error = new Error('duplicate key');
        error.code = 11000;
        error.keyPattern = { email: 1 };
        throw error;
      }
      const record = {
        ...data,
        _id: `subscriber-${records.length + 1}`,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      records.push(record);
      return record;
    },
  };
}

function fakeSnackModel() {
  return {
    find: () => ({
      sort() { return this; },
      lean: async () => snacks,
    }),
  };
}

const signup = {
  name: 'Test Subscriber',
  email: 'test@example.com',
  phone: '',
  address: '123 Test Street',
  city: 'Hyderabad',
  pincode: '500001',
  plan: 'classic',
  tastes: { sweet: 2, salty: 3, spicy: 3, crunch: 4 },
  diet: [],
  snacks: [],
  note: '',
};

test('subscription registration persists once and concurrent duplicate attempts return 409', async () => {
  const SubscriberModel = fakeSubscriberModel();
  const app = createApp({
    models: { SubscriberModel, SnackModel: fakeSnackModel() },
  });

  test('subscriber email has a unique database index', () => {
    assert.equal(Subscriber.schema.path('email').options.unique, true);
  });

  await withServer(app, async (baseUrl) => {
    const responses = await Promise.all([1, 2].map(() => fetch(`${baseUrl}/api/subscribe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(signup),
    })));

    assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
    assert.equal(SubscriberModel.records.length, 1);
    assert.equal(SubscriberModel.records[0].email, signup.email);
    assert.ok(SubscriberModel.records[0].createdAt instanceof Date);
    assert.ok(SubscriberModel.records[0].manageToken);
  });
});

test('a database write failure never returns subscription success', async () => {
  const app = createApp({
    models: {
      SubscriberModel: fakeSubscriberModel({ failCreate: true }),
      SnackModel: fakeSnackModel(),
    },
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/subscribe`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...signup, email: 'failure@example.com' }),
    });
    assert.equal(response.status, 500);
    assert.equal((await response.json()).ok, undefined);
  });
});

test('management actions save status and shipment changes on the existing subscriber', async () => {
  const record = {
    _id: 'existing-subscriber',
    name: 'Test Subscriber',
    email: 'test@example.com',
    plan: 'classic',
    tastes: { sweet: 2, salty: 3, spicy: 3, crunch: 4 },
    diet: [],
    snacks: [],
    note: '',
    matchScore: 90,
    status: 'active',
    nextShipDate: new Date('2099-01-05T00:00:00.000Z'),
    skippedFrom: null,
    pausedUntil: null,
    cancelledAt: null,
    cancelReason: '',
    manageToken: 'existing-subscriber-token',
    saves: 0,
    async save() { this.saves += 1; this.updatedAt = new Date(); },
  };
  const SubscriberModel = {
    findOne: async ({ manageToken }) => manageToken === record.manageToken ? record : null,
  };
  const app = createApp({ models: { SubscriberModel } });

  await withServer(app, async (baseUrl) => {
    const request = async (action, extra = {}) => fetch(`${baseUrl}/api/manage/${record.manageToken}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
    });

    assert.equal((await request('skip')).status, 200);
    assert.equal((await (await fetch(`${baseUrl}/api/manage/${record.manageToken}`)).json()).canUndoSkip, true);
    assert.equal((await request('undo-skip')).status, 200);
    assert.equal((await request('pause', { months: 2 })).status, 200);
    assert.equal((await (await fetch(`${baseUrl}/api/manage/${record.manageToken}`)).json()).status, 'paused');
    assert.equal((await request('resume')).status, 200);
    assert.equal((await request('cancel', { reason: 'Testing' })).status, 200);
    assert.equal((await (await fetch(`${baseUrl}/api/manage/${record.manageToken}`)).json()).status, 'cancelled');
    assert.equal(record.cancelReason, 'Testing');
    assert.equal((await request('reactivate')).status, 200);
    assert.equal((await (await fetch(`${baseUrl}/api/manage/${record.manageToken}`)).json()).status, 'active');
  });

  assert.equal(record.saves, 6);
  assert.equal(record._id, 'existing-subscriber');
});

test('private data APIs disable HTTP caching', async () => {
  const record = {
    _id: 'existing-subscriber',
    name: 'Test Subscriber',
    plan: 'classic',
    tastes: { sweet: 2, salty: 3, spicy: 3, crunch: 4 },
    diet: [],
    snacks: [],
    note: '',
    matchScore: 90,
    status: 'active',
    nextShipDate: new Date('2099-01-05T00:00:00.000Z'),
    skippedFrom: null,
    pausedUntil: null,
    cancelledAt: null,
    manageToken: 'existing-subscriber-token',
  };
  const app = createApp({
    models: { SubscriberModel: { findOne: async () => record } },
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/manage/${record.manageToken}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  });
});
