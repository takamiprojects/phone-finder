const mongoose = require('mongoose');

exports.checkId = (req, res, next, id) =>
  mongoose.isValidObjectId(id) ? next() : res.status(400).json({ error: 'معرّف غير صالح' });
