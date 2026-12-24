const mongoose = require('mongoose');

exports.ah = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

exports.validate = schema => (req, res, next) => {
  const r = schema.safeParse(req.body);
  if (!r.success) {
    return res.status(400).json({
      error: 'validation',
      details: r.error.issues.map(i => ({ field: i.path.join('.'), message: i.message }))
    });
  }
  req.body = r.data;
  next();
};

// هواتف مقبولة بدرجات خارج 0-100 (غالباً بيانات قديمة بوحدة مختلفة)
exports.badScoreQuery = { status: 'approved', $or: ['cpuScore', 'cameraScore', 'displayScore'].flatMap(k => [{ [k]: { $gt: 100 } }, { [k]: { $lt: 0 } }]) };

exports.checkId = (req, res, next, id) =>
  mongoose.isValidObjectId(id) ? next() : res.status(400).json({ error: 'معرّف غير صالح' });
