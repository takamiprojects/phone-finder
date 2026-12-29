require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Favorite, Phone, PhonePriceHistory, PriceWatch, User, UserNotification } = require('../src/models');
const { notifyPriceTarget } = require('../src/api/notifications/services/notifications.service');

const API_URL = process.env.API_URL;
const enabled = process.env.TEST_ACCOUNT_FLOW === '1' && Boolean(API_URL && process.env.MONGODB_URI);
const username = `pf${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
const password = 'PhoneFinder_Test_8';

const call = async (method, path, body, token) => {
  const response = await fetch(API_URL + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
};

test('الحساب: تسجيل وإنشاء، صلاحيات، حفظ المفضلة وحذفها', { skip: !enabled }, async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  let currentUsername = username;
  try {
    assert.strictEqual((await call('GET', '/account/favorites')).status, 401);
    const registered = await call('POST', '/account/register', { username, password });
    assert.strictEqual(registered.status, 201);
    assert.strictEqual(registered.data.username, username);
    assert.ok(registered.data.token);

    const { token } = registered.data;
    assert.strictEqual((await call('GET', '/admin/phones', null, token)).status, 401);
    assert.strictEqual((await call('POST', '/account/register', { username, password })).status, 409);
    assert.strictEqual((await call('POST', '/account/login', { username, password: 'wrong-password' })).status, 401);
    assert.strictEqual((await call('POST', '/account/login', { username, password })).status, 200);

    const accountSettings = await call('GET', '/account/settings', null, token);
    assert.deepStrictEqual(accountSettings.data.notificationPreferences, { newPhones: false, priceDrops: false });
    const preferences = await call('PATCH', '/account/notifications/preferences', { newPhones: true, priceDrops: true }, token);
    assert.strictEqual(preferences.status, 200);
    assert.deepStrictEqual(preferences.data.notificationPreferences, { newPhones: true, priceDrops: true });

    const empty = await call('GET', '/account/favorites', null, token);
    assert.deepStrictEqual(empty.data.favorites, []);
    const phones = await call('GET', '/phones');
    assert.ok(phones.data.length);
    const phone = phones.data[0];
    assert.strictEqual((await call('PUT', `/account/favorites/${phone.id}`, null, token)).status, 200);
    assert.strictEqual((await call('PUT', `/account/favorites/${phone.id}`, null, token)).status, 200);
    const list = await call('GET', '/account/favorites', null, token);
    assert.strictEqual(list.data.favorites.length, 1);
    assert.strictEqual(list.data.favorites[0].id, phone.id);
    assert.strictEqual((await call('PUT', '/account/favorites/invalid', null, token)).status, 400);
    assert.strictEqual((await call('DELETE', `/account/favorites/${phone.id}`, null, token)).status, 200);
    assert.deepStrictEqual((await call('GET', '/account/favorites', null, token)).data.favorites, []);

    const updatedUsername = `${username}Next`;
    const changed = await call('PATCH', '/account/settings', {
      currentPassword: password,
      username: updatedUsername,
      recoveryEmail: 'recovery@example.com',
      newPassword: 'Updated_Password_9'
    }, token);
    assert.strictEqual(changed.status, 200);
    assert.strictEqual(changed.data.username, updatedUsername.toLowerCase());
    assert.strictEqual(changed.data.recoveryEmail, 'recovery@example.com');
    currentUsername = updatedUsername.toLowerCase();
    assert.strictEqual((await call('GET', '/account/settings', null, changed.data.token)).data.recoveryEmail, 'recovery@example.com');
    const notices = await call('GET', '/account/notifications', null, changed.data.token);
    assert.strictEqual(notices.data.unreadCount, 1);
    assert.strictEqual(notices.data.notifications.length, 1);
    assert.strictEqual((await call('PATCH', `/account/notifications/${notices.data.notifications[0]._id}/read`, {}, changed.data.token)).status, 200);
    assert.strictEqual((await call('GET', '/account/notifications', null, changed.data.token)).data.unreadCount, 0);
    assert.strictEqual((await call('POST', '/account/login', { username: currentUsername, password: 'Updated_Password_9' })).status, 200);
    assert.strictEqual((await call('PATCH', '/account/settings', {
      currentPassword: password,
      recoveryEmail: 'other@example.com'
    }, changed.data.token)).status, 400);
  } finally {
    const user = await User.findOne({ username: currentUsername }).select('_id').lean();
    if (user) {
      await Favorite.deleteMany({ user: user._id });
      await UserNotification.deleteMany({ user: user._id });
      await User.deleteOne({ _id: user._id });
    }
    await mongoose.disconnect();
  }
});

test('مرصد السعر: يقتصر على الداعم ويحفظ الهدف والمخطط ويصدر إشعاراً عند بلوغ الهدف', { skip: !enabled }, async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const testUsername = `watch${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
  let userId;
  const phones = [];
  try {
    const registered = await call('POST', '/account/register', { username: testUsername, password });
    assert.strictEqual(registered.status, 201);
    const { token } = registered.data;
    const createdUser = await User.findOne({ username: testUsername }).select('_id').lean();
    userId = createdUser._id;
    for (let i = 0; i < 6; i++) {
      phones.push(await Phone.create({
        brand: 'Test',
        name: `Watch ${Date.now()} ${i}`,
        year: 2025,
        price: 250,
        chip: 'Test Chip',
        ram: 8,
        storage: 128,
        battery: 5000,
        charging: 30,
        screen: '6.5 inch test',
        cameras: '50MP test',
        status: 'approved',
        source: 'admin'
      }));
    }

    assert.strictEqual((await call('PUT', `/account/price-watches/${phones[0]._id}`, { targetPrice: 200 }, token)).status, 403);
    await User.updateOne({ _id: userId }, { $set: { supporterExpiresAt: new Date(Date.now() + 86400000) } });

    for (let i = 0; i < 5; i++) {
      const saved = await call('PUT', `/account/price-watches/${phones[i]._id}`, { targetPrice: 200 }, token);
      assert.strictEqual(saved.status, 200);
      assert.strictEqual(saved.data.reached, false);
    }
    assert.strictEqual((await call('PUT', `/account/price-watches/${phones[5]._id}`, { targetPrice: 200 }, token)).status, 409);

    assert.strictEqual(await notifyPriceTarget({ ...phones[0].toObject(), price: 190 }, phones[0].price), 1);
    const reached = await call('PUT', `/account/price-watches/${phones[0]._id}`, { targetPrice: 250 }, token);
    assert.strictEqual(reached.status, 200);
    assert.strictEqual(reached.data.reached, true);

    const listed = await call('GET', '/account/price-watches', null, token);
    assert.strictEqual(listed.status, 200);
    assert.strictEqual(listed.data.watches.length, 5);
    const firstWatch = listed.data.watches.find(watch => watch.id === String(phones[0]._id));
    assert.strictEqual(firstWatch.history[0].price, 250);
    const notifications = await call('GET', '/account/notifications', null, token);
    assert.strictEqual(notifications.data.notifications.filter(item => item.type === 'price_target').length, 2);

    assert.strictEqual((await call('DELETE', `/account/price-watches/${phones[0]._id}`, null, token)).status, 200);
  } finally {
    if (userId) {
      await Promise.all([
        PriceWatch.deleteMany({ user: userId }),
        UserNotification.deleteMany({ user: userId }),
        User.deleteOne({ _id: userId })
      ]);
    }
    await Promise.all(phones.map(async phone => {
      await PhonePriceHistory.deleteMany({ phone: phone._id });
      await Phone.deleteOne({ _id: phone._id });
    }));
    await mongoose.disconnect();
  }
});
