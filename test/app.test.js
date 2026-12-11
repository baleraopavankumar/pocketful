const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

async function withServer(app, run) {
  const server = app.listen(0);
  try {
    await new Promise((resolve) => server.once('listening', resolve));
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test('serves the shared matcher from the public asset path', async () => {
  await withServer(createApp(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/shared/matcher.js`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /root\.Matcher = factory/);
  });
});

test('runs the request initializer before dispatching routes', async () => {
  let initialized = false;
  const app = createApp({
    beforeRequests: async () => {
      initialized = true;
    },
  });

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/not-found`);
    assert.equal(response.status, 404);
    assert.equal(initialized, true);
  });
});
