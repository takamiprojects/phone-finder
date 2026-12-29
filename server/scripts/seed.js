require('dotenv').config();
const mongoose = require('mongoose');
const { Phone } = require('../src/models');
const phones = require('../seed/phones.json');
const { submissionSchema } = require('../src/api/phones/validators/phone.validator');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const p of phones) {
    const v = submissionSchema.safeParse(p);
    if (!v.success) throw new Error(`بيانات seed غير صالحة (${p.name}): ` + v.error.issues.map(i => `${i.path}: ${i.message}`).join(' | '));
    const key = `${p.brand}|${p.name}|${p.year}`.toLowerCase();
    await Phone.findOneAndUpdate({ key }, { ...p, key, status: 'approved', source: 'seed' }, { upsert: true, setDefaultsOnInsert: true });
  }
  console.log(`تمت إضافة/تحديث ${phones.length} هاتفاً (درجات المعالج الآن من 0 إلى 100)`);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
