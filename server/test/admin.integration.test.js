require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Admin, AdminSession, AnalyticsDaily, Phone } = require('../src/models');
const example = require('../seed/example-submission.json');

const { API_URL, MONGODB_URI, TEST_ADMIN_USER, TEST_ADMIN_PASS } = process.env;
const enabled = Boolean(API_URL && MONGODB_URI && TEST_ADMIN_USER && TEST_ADMIN_PASS);
const suffix = `${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
const username = `pf${suffix}`;
const password = 'PhoneFinder_Admin_8';

async function call(method, path, body, token) {
  const response = await fetch(`${API_URL}/api/admin${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data, headers: response.headers };
}

test('admin tools: creation, paged lists, bulk actions, exports and revocable roles/sessions', { skip: !enabled }, async () => {
  await mongoose.connect(MONGODB_URI);
  let ownerSessionId, editorId, editorSessionId, phoneId;
  try {
    const login = await call('POST', '/login', { username: TEST_ADMIN_USER, password: TEST_ADMIN_PASS });
    assert.equal(login.status, 200);
    assert.equal(login.data.role, 'owner');
    const ownerToken = login.data.token;
    ownerSessionId = login.data.sessionId;

    const paged = await call('GET', '/phones?status=pending&page=1&pageSize=1', null, ownerToken);
    assert.equal(paged.status, 200);
    assert.equal(paged.data.pageSize, 1);
    assert.ok(paged.data.items.length <= 1);

    const created = await call('POST', '/phones', { ...example, name: `Admin created ${suffix}` }, ownerToken);
    assert.equal(created.status, 201);
    phoneId = created.data.id;
    const bulkAccept = await call('POST', '/phones/bulk', { action: 'accept', ids: [phoneId] }, ownerToken);
    assert.deepEqual(bulkAccept.data.updated, [phoneId]);

    const analyticsEvent = { type: 'search', phoneIds: [phoneId] };
    const ignored = await fetch(`${API_URL}/api/analytics/events`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(analyticsEvent)
    });
    assert.equal(ignored.status, 204);
    const recorded = await fetch(`${API_URL}/api/analytics/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Analytics-Consent': '1' },
      body: JSON.stringify(analyticsEvent)
    });
    assert.equal(recorded.status, 200);
    const insights = await call('GET', '/analytics?days=30', null, ownerToken);
    assert.ok(insights.data.searched.some(p => p.id === phoneId));

    const backup = await call('GET', '/export/phones?format=json', null, ownerToken);
    assert.equal(backup.status, 200);
    assert.ok(backup.data.phones.some(p => String(p._id) === phoneId));
    assert.ok(Array.isArray(backup.data.audit));
    const csv = await call('GET', '/export/phones?format=csv&status=approved', null, ownerToken);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.data, /"brand","name","year"/);

    const addedAdmin = await call('POST', '/admins', { username, password, role: 'editor' }, ownerToken);
    assert.equal(addedAdmin.status, 201);
    editorId = addedAdmin.data.id;
    const editorLogin = await call('POST', '/login', { username, password });
    assert.equal(editorLogin.status, 200);
    editorSessionId = editorLogin.data.sessionId;
    assert.equal((await call('GET', '/admins', null, editorLogin.data.token)).status, 403);
    assert.equal((await call('GET', '/export/phones?format=json', null, editorLogin.data.token)).status, 403);

    const sessions = await call('GET', '/sessions', null, ownerToken);
    assert.ok(sessions.data.items.some(s => s._id === editorSessionId));
    assert.ok(sessions.data.items.some(s => s._id === ownerSessionId && s.current));
    assert.equal((await call('DELETE', `/sessions/${editorSessionId}`, null, ownerToken)).status, 200);
    assert.equal((await call('GET', '/phones?status=pending', null, editorLogin.data.token)).status, 401);
    assert.equal((await call('DELETE', `/admins/${editorId}`, null, ownerToken)).status, 200);
    await AnalyticsDaily.deleteMany({ key: phoneId });
    assert.equal((await call('DELETE', `/phones/${phoneId}`, null, ownerToken)).status, 200);
    phoneId = null;
  } finally {
    if (phoneId) {
      await AnalyticsDaily.deleteMany({ key: phoneId });
      await Phone.deleteOne({ _id: phoneId });
    }
    if (editorId) {
      await AdminSession.deleteMany({ admin: editorId });
      await Admin.deleteOne({ _id: editorId });
    }
    if (ownerSessionId) await AdminSession.deleteOne({ _id: ownerSessionId });
    await mongoose.disconnect();
  }
});
