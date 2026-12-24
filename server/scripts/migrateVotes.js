// يحوّل نظام النجوم القديم إلى أسهم التأييد: 4 و5 نجوم = تأييد، 1 و2 = عدم تأييد، 3 = تعليق بلا صوت. آمن للتكرار.
require('dotenv').config();
const mongoose = require('mongoose');
const { Phone, Review, Vote } = require('../src/models');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const legacy = await Review.collection.find({ rating: { $exists: true } }).toArray();
  let converted = 0, skipped = 0;
  for (const r of legacy) {
    const vote = r.rating >= 4 ? 1 : r.rating <= 2 ? -1 : 0;
    if (vote !== 0) {
      const exists = await Vote.findOne({ phone: r.phone, voter: r.voter });
      if (!exists) { await Vote.create({ phone: r.phone, voter: r.voter, vote }); converted++; } else skipped++;
    }
    await Review.collection.updateOne({ _id: r._id }, { $unset: { rating: '' } });
  }
  // إعادة بناء العدّادات من الأصوات، وحذف حقول النجوم القديمة
  const counts = new Map();
  for (const v of await Vote.find().select('phone vote').lean()) {
    const c = counts.get(String(v.phone)) || { up: 0, down: 0 };
    if (v.vote === 1) c.up++; else c.down++;
    counts.set(String(v.phone), c);
  }
  await Phone.collection.updateMany({}, { $set: { upCount: 0, downCount: 0 }, $unset: { ratingSum: '', ratingCount: '' } });
  for (const [id, c] of counts) await Phone.updateOne({ _id: id }, { $set: { upCount: c.up, downCount: c.down } });
  console.log(`حُوِّل ${converted} صوتاً (تخطّي ${skipped} موجوداً)، وأُعيد بناء العدّادات لـ ${counts.size} هاتفاً`);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
