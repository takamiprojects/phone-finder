const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const router = require('express').Router();
const { Favorite, Phone, User } = require('../models');
const { accountSchema } = require('../validation');
const { ah, checkId, validate } = require('../util');
const { loginLimiter } = require('../limits');
const { requireUser } = require('../auth');

router.param('id', checkId);

const DUMMY = bcrypt.hashSync('dummy-password', 10);
const tokenFor = user => jwt.sign({ u: user.username, role: 'user' }, process.env.JWT_SECRET, {
  subject: String(user._id),
  algorithm: 'HS256',
  expiresIn: process.env.JWT_EXPIRES_IN || '8h'
});

router.post('/register', loginLimiter, validate(accountSchema), ah(async (req, res) => {
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  let user;
  try {
    user = await User.create({ username: req.body.username, passwordHash });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
    throw e;
  }
  res.status(201).json({ token: tokenFor(user), username: user.username });
}));

router.post('/login', loginLimiter, validate(accountSchema), ah(async (req, res) => {
  const user = await User.findOne({ username: req.body.username });
  const valid = await bcrypt.compare(req.body.password, user ? user.passwordHash : DUMMY);
  if (!user || !valid) return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
  res.json({ token: tokenFor(user), username: user.username });
}));

router.use(requireUser);

router.get('/favorites', ah(async (req, res) => {
  const rows = await Favorite.find({ user: req.user.sub }).sort({ createdAt: -1 })
    .populate({ path: 'phone', match: { status: 'approved' }, select: 'brand name year price chip' }).lean();
  const favorites = rows.filter(row => row.phone).map(({ phone }) => ({
    id: String(phone._id), brand: phone.brand, name: phone.name, year: phone.year, price: phone.price, chip: phone.chip
  }));
  res.json({ username: req.user.u, favorites });
}));

router.put('/favorites/:id', ah(async (req, res) => {
  const phone = await Phone.exists({ _id: req.params.id, status: 'approved' });
  if (!phone) return res.status(404).json({ error: 'الهاتف غير موجود' });
  try {
    await Favorite.updateOne(
      { user: req.user.sub, phone: req.params.id },
      { $setOnInsert: { user: req.user.sub, phone: req.params.id } },
      { upsert: true }
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  res.json({ favorite: true });
}));

router.delete('/favorites/:id', ah(async (req, res) => {
  await Favorite.deleteOne({ user: req.user.sub, phone: req.params.id });
  res.json({ favorite: false });
}));

module.exports = router;
