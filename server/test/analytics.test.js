const test = require('node:test');
const assert = require('node:assert/strict');
const { analyticsEventSchema } = require('../src/api/analytics/validators/analytics.validator');

test('anonymous analytics accepts only bounded phone ids and recommendation priorities', () => {
  const phoneId = '0123456789abcdef01234567';
  assert.equal(analyticsEventSchema.safeParse({ type: 'search', phoneIds: [phoneId] }).success, true);
  assert.equal(analyticsEventSchema.safeParse({
    type: 'recommendation',
    phoneIds: [],
    priorities: [{ key: 'camera', weight: 5 }, { key: 'battery', weight: 3 }]
  }).success, true);
  assert.equal(analyticsEventSchema.safeParse({ type: 'search', phoneIds: [phoneId], query: 'private text' }).success, false);
  assert.equal(analyticsEventSchema.safeParse({ type: 'comparison', phoneIds: [phoneId] }).success, false);
  assert.equal(analyticsEventSchema.safeParse({ type: 'recommendation', priorities: [{ key: 'unknown', weight: 9 }] }).success, false);
});
