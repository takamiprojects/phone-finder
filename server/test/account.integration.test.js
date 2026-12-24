require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Favorite, User } = require('../src/models');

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

  } finally {
    const user = await User.findOne({ username }).select('_id').lean();
    if (user) {
      await Favorite.deleteMany({ user: user._id });
      await User.deleteOne({ _id: user._id });
    }
    await mongoose.disconnect();
  }
});
