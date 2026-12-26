const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { accountSchema } = require('../src/validation');
const { requireAdmin, requireOwner, requireUser } = require('../src/auth');

test('الحساب: اسم مستخدم موحّد وكلمة مرور آمنة بلا بريد إلكتروني', () => {
  const valid = accountSchema.safeParse({ username: '  My_Phone7 ', password: 'a secure password' });
  assert.strictEqual(valid.success, true);
  assert.deepStrictEqual(valid.data, { username: 'my_phone7', password: 'a secure password' });
  assert.strictEqual(accountSchema.safeParse({ username: 'ab', password: '12345678' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'اسم مستخدم', password: '12345678' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'valid_name', password: '1234567' }).success, false);
  assert.strictEqual(accountSchema.safeParse({ username: 'valid_name', password: 'é'.repeat(40) }).success, false);
});

test('رمز المستخدم لا يمنح صلاحيات الأدمن، والمالك وحده يدير الحسابات', () => {
  const secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-thirty-two-characters';
  const invoke = (middleware, role, sid) => {
    let status, body, next = false;
    const token = jwt.sign({ sub: '000000000000000000000001', u: 'sample', role, sid }, process.env.JWT_SECRET, { algorithm: 'HS256' });
    const req = { headers: { authorization: `Bearer ${token}` }, admin: { role } };
    const res = {
      status(code) { status = code; return this; },
      json(value) { body = value; return this; }
    };
    middleware(req, res, () => { next = true; });
    return { status, body, next };
  };
  try {
    assert.strictEqual(invoke(requireAdmin, 'user').status, 401);
    assert.strictEqual(invoke(requireUser, 'admin').status, 401);
    assert.strictEqual(invoke(requireOwner, 'editor').status, 403);
    assert.strictEqual(invoke(requireOwner, 'owner').next, true);
    assert.strictEqual(invoke(requireUser, 'user').next, true);
  } finally {
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  }
});
