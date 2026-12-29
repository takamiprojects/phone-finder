const test = require('node:test');
const assert = require('node:assert/strict');
const loadConfig = require('../src/config/env');
const createApp = require('../src/core/app');

test('server config validates required values before startup', () => {
  assert.throws(() => loadConfig({}), /MONGODB_URI is required/);
  assert.throws(() => loadConfig({ MONGODB_URI: 'mongodb://localhost/test' }), /JWT_SECRET is required/);

  const config = loadConfig({
    PORT: '4100',
    MONGODB_URI: 'mongodb://localhost/test',
    JWT_SECRET: 'x'.repeat(32),
    CLIENT_ORIGIN: 'http://localhost:3000'
  });

  assert.equal(config.port, 4100);
  assert.equal(config.clientOrigin, 'http://localhost:3000');
});

test('core app keeps health, malformed JSON, and not-found responses', async t => {
  const server = createApp({
    trustProxy: '',
    clientOrigin: '',
    adminOrigin: ''
  }).listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const health = await fetch(`${baseUrl}/api/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });

  const accountLogin = await fetch(`${baseUrl}/api/account/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(accountLogin.status, 400);
  assert.equal((await accountLogin.json()).error, 'validation');

  const adminLogin = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(adminLogin.status, 400);

  const notifications = await fetch(`${baseUrl}/api/account/notifications`);
  assert.equal(notifications.status, 401);

  const analytics = await fetch(`${baseUrl}/api/analytics/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  assert.equal(analytics.status, 204);

  const criteria = await fetch(`${baseUrl}/api/criteria`);
  assert.equal(criteria.status, 200);
  assert.ok(Array.isArray(await criteria.json()));

  const malformed = await fetch(`${baseUrl}/api/account/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{'
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: 'صيغة JSON غير صحيحة' });

  const missing = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { error: 'المسار غير موجود' });
});
