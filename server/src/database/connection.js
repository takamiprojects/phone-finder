const mongoose = require('mongoose');

async function warnAboutLegacyData() {
  try {
    const { Phone, Review } = require('../models');
    const { badScoreQuery } = require('../api/phones/repositories/phone.repository');
    const badScores = await Phone.countDocuments(badScoreQuery);
    const legacyReviews = await Review.collection.countDocuments({ rating: { $exists: true } });

    if (legacyReviews) {
      console.warn(`تحذير: ${legacyReviews} تعليقاً قديماً بنجوم. شغّل: npm run migrate:votes لتحويلها إلى أصوات تأييد.`);
    }
    if (badScores) {
      console.warn(`تحذير: ${badScores} هاتفاً مقبولاً بدرجات خارج المدى 0-100 (بيانات قديمة؟). شغّل: npm run seed أو صحّحها من لوحة الأدمن، وإلا تُعامل كـ"لا بيانات".`);
    }
  } catch (error) {
    console.warn('تعذّر إكمال فحوصات بيانات التشغيل الأولي:', error.message);
  }
}

async function connectDatabase(config) {
  await mongoose.connect(config.mongoUri);
  await warnAboutLegacyData();
}

function disconnectDatabase() {
  return mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };
