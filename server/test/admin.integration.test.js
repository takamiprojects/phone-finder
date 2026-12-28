require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Admin, AdminSession, AnalyticsDaily, Favorite, Feedback, Phone, User, UserNotification } = require('../src/models');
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

async function accountCall(method, path, body, token) {
  const response = await fetch(`${API_URL}/api/account${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

test('admin tools: creation, paged lists, bulk actions, exports and revocable roles/sessions', { skip: !enabled }, async () => {
  await mongoose.connect(MONGODB_URI);
  const notificationUsername = `nt${suffix}`;
  let ownerToken, ownerSessionId, editorId, editorSessionId, phoneId, notificationPhoneId, feedbackId, previousAllowSubmissions;
  try {
    const login = await call('POST', '/login', { username: TEST_ADMIN_USER, password: TEST_ADMIN_PASS });
    assert.equal(login.status, 200);
    assert.equal(login.data.role, 'owner');
    ownerToken = login.data.token;
    ownerSessionId = login.data.sessionId;

    const siteSettings = await call('GET', '/settings', null, ownerToken);
    assert.equal(siteSettings.status, 200);
    previousAllowSubmissions = siteSettings.data.allowSubmissions;
    assert.equal((await call('PATCH', '/settings', { allowSubmissions: false }, ownerToken)).data.allowSubmissions, false);
    const publicSettings = await fetch(`${API_URL}/api/settings`);
    assert.equal((await publicSettings.json()).allowSubmissions, false);
    const blockedSubmission = await fetch(`${API_URL}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(example)
    });
    assert.equal(blockedSubmission.status, 403);

    const notificationUser = await accountCall('POST', '/register', {
      username: notificationUsername,
      password: 'PhoneFinder_Notice_8'
    });
    assert.equal(notificationUser.status, 201);
    const notificationToken = notificationUser.data.token;
    const userList = await call('GET', `/users?q=${encodeURIComponent(notificationUsername)}`, null, ownerToken);
    const managedUser = userList.data.items.find(item => item.username === notificationUsername);
    assert.ok(managedUser);
    assert.equal(Object.prototype.hasOwnProperty.call(managedUser, 'passwordHash'), false);
    assert.equal((await call('PATCH', `/users/${managedUser._id}/supporter`, { active: true }, ownerToken)).status, 200);
    const supporterProfile = await accountCall('GET', '/favorites', null, notificationToken);
    assert.equal(supporterProfile.data.supporter.active, true);
    assert.ok(new Date(supporterProfile.data.supporter.expiresAt).getTime() > Date.now());
    assert.equal((await call('PATCH', `/users/${managedUser._id}/supporter`, { active: false }, ownerToken)).status, 200);
    assert.equal((await accountCall('GET', '/favorites', null, notificationToken)).data.supporter.active, false);
    assert.equal((await accountCall('PATCH', '/notifications/preferences', { newPhones: true, priceDrops: true }, notificationToken)).status, 200);
    assert.equal((await accountCall('POST', '/feedback', { type: 'idea', text: 'أضيفوا مقارنة مباشرة بين الهواتف' })).status, 401);
    const feedback = await accountCall('POST', '/feedback', { type: 'idea', text: `مقارنة مباشرة ${suffix}` }, notificationToken);
    assert.equal(feedback.status, 201);
    feedbackId = feedback.data.id;
    const feedbackList = await call('GET', `/feedback?q=${encodeURIComponent(notificationUsername)}`, null, ownerToken);
    const feedbackItem = feedbackList.data.items.find(item => item._id === feedbackId);
    assert.deepEqual([feedbackItem.username, feedbackItem.type, feedbackItem.status], [notificationUsername, 'idea', 'new']);
    assert.equal((await call('PATCH', `/feedback/${feedbackId}/resolve`, null, ownerToken)).data.status, 'resolved');
    assert.equal((await call('DELETE', `/feedback/${feedbackId}`, null, ownerToken)).status, 200);
    feedbackId = null;

    const approvedPhone = await call('POST', '/phones?approve=1', { ...example, name: `Notification ${suffix}`, price: 399 }, ownerToken);
    assert.equal(approvedPhone.status, 201);
    assert.equal(approvedPhone.data.status, 'approved');
    notificationPhoneId = approvedPhone.data.id;
    assert.equal((await accountCall('PUT', `/favorites/${notificationPhoneId}`, null, notificationToken)).status, 200);
    const lowerPrice = await call('PUT', `/phones/${notificationPhoneId}`, {
      ...example,
      name: `Notification ${suffix}`,
      price: 350
    }, ownerToken);
    assert.equal(lowerPrice.status, 200);
    const notificationFeed = await accountCall('GET', '/notifications', null, notificationToken);
    assert.deepEqual(notificationFeed.data.notifications.map(item => item.type).sort(), ['new_phone', 'price_drop']);
    assert.ok(notificationFeed.data.notifications.every(item => item.phone === notificationPhoneId));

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
    assert.equal((await call('GET', '/users', null, editorLogin.data.token)).status, 403);
    assert.equal((await call('PATCH', '/settings', { allowSubmissions: true }, editorLogin.data.token)).status, 403);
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
    if (ownerToken && typeof previousAllowSubmissions === 'boolean') {
      await call('PATCH', '/settings', { allowSubmissions: previousAllowSubmissions }, ownerToken);
    }
    if (phoneId) {
      await AnalyticsDaily.deleteMany({ key: phoneId });
      await Phone.deleteOne({ _id: phoneId });
    }
    if (feedbackId) await Feedback.deleteOne({ _id: feedbackId });
    if (notificationPhoneId) {
      await Favorite.deleteMany({ phone: notificationPhoneId });
      await Phone.deleteOne({ _id: notificationPhoneId });
    }
    const notificationUser = await User.findOne({ username: notificationUsername }).select('_id').lean();
    if (notificationUser) {
      await Favorite.deleteMany({ user: notificationUser._id });
      await UserNotification.deleteMany({ user: notificationUser._id });
      await User.deleteOne({ _id: notificationUser._id });
    }
    if (editorId) {
      await AdminSession.deleteMany({ admin: editorId });
      await Admin.deleteOne({ _id: editorId });
    }
    if (ownerSessionId) await AdminSession.deleteOne({ _id: ownerSessionId });
    await mongoose.disconnect();
  }
});
