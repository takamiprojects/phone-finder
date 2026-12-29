require('dotenv').config();
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Phone, Review, User, Vote } = require('../src/models');
const { accountVoter, deviceOf } = require('../src/api/phones/controllers/phone.controller');

const { API_URL, MONGODB_URI } = process.env;
const enabled = Boolean(API_URL && MONGODB_URI);
const username = `link${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`.slice(0, 24);
const password = 'PhoneFinder_Link_8';

async function call(method, path, body, token, device) {
  const response = await fetch(`${API_URL}/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(device ? { 'X-Device': device } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

test('signed-in votes and reviews follow the account across devices while guest votes remain device-based', { skip: !enabled }, async () => {
  await mongoose.connect(MONGODB_URI);
  let userId;
  let phone;
  let guestDevice;
  try {
    phone = await Phone.findOne({ status: 'approved' }).select('_id upCount downCount').lean();
    assert.ok(phone, 'integration database must contain an approved phone');
    const initialVoteCount = await Vote.countDocuments({ phone: phone._id });
    const initialGuestVotes = await Vote.countDocuments({ phone: phone._id, user: null });

    const registered = await call('POST', '/account/register', { username, password });
    assert.equal(registered.status, 201);
    const user = await User.findOne({ username }).select('_id').lean();
    assert.ok(user);
    userId = user._id;

    const phoneId = String(phone._id);
    const firstDevice = crypto.randomBytes(16).toString('hex');
    const secondDevice = crypto.randomBytes(16).toString('hex');
    guestDevice = crypto.randomBytes(16).toString('hex');
    const token = registered.data.token;

    const firstVote = await call('PUT', `/phones/${phoneId}/vote`, { vote: 1 }, token, firstDevice);
    assert.equal(firstVote.status, 200);
    assert.equal(firstVote.data.myVote, 1);
    const changedVote = await call('PUT', `/phones/${phoneId}/vote`, { vote: -1, reason: 'battery' }, token, secondDevice);
    assert.equal(changedVote.status, 200);
    assert.equal(changedVote.data.myVote, -1);
    assert.equal(await Vote.countDocuments({ phone: phoneId, user: userId }), 1);

    const accountDetail = await call('GET', `/phones/${phoneId}`, undefined, token);
    assert.equal(accountDetail.status, 200);
    assert.equal(accountDetail.data.myVote, -1);
    assert.equal(accountDetail.data.down, phone.downCount + 1);

    const guestVote = await call('PUT', `/phones/${phoneId}/vote`, { vote: 1 }, undefined, guestDevice);
    assert.equal(guestVote.status, 200);
    assert.equal(await Vote.countDocuments({ phone: phoneId }), initialVoteCount + 2);
    assert.equal(await Vote.countDocuments({ phone: phoneId, user: null }), initialGuestVotes + 1);

    const review = await call('POST', `/phones/${phoneId}/reviews`, {
      name: 'visitor_name',
      text: 'تعليق تجريبي يثبت ارتباط المراجعة بالحساب'
    }, token, firstDevice);
    assert.equal(review.status, 201);
    assert.equal(review.data.review.name, username);
    const duplicateReview = await call('POST', `/phones/${phoneId}/reviews`, {
      text: 'محاولة تعليق ثانية من الحساب نفسه'
    }, token, secondDevice);
    assert.equal(duplicateReview.status, 409);

    const storedReview = await Review.findOne({ phone: phoneId, user: userId }).lean();
    assert.equal(storedReview.name, username);
  } finally {
    if (phone && (userId || guestDevice)) {
      const voters = [
        userId && accountVoter(String(userId)),
        guestDevice && deviceOf({ headers: { 'x-device': guestDevice } })
      ].filter(Boolean);
      const votes = await Vote.find({ phone: phone._id, voter: { $in: voters } }).select('_id vote').lean();
      const upCount = votes.filter(item => item.vote === 1).length;
      const downCount = votes.filter(item => item.vote === -1).length;
      await Promise.all([
        Vote.deleteMany({ _id: { $in: votes.map(item => item._id) } }),
        ...(userId ? [Review.deleteMany({ phone: phone._id, user: userId })] : []),
        Phone.updateOne({ _id: phone._id }, { $inc: { upCount: -upCount, downCount: -downCount } })
      ]);
    }
    if (userId) await User.deleteOne({ _id: userId });
    await mongoose.disconnect();
  }
});
