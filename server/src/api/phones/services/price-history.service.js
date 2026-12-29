const { PhonePriceHistory } = require('../../../models');

async function recordPhonePrice(phone, recordedAt = new Date()) {
  const latest = await PhonePriceHistory.findOne({ phone: phone._id }).sort({ recordedAt: -1 }).lean();
  if (latest && latest.price === phone.price) return latest;
  return PhonePriceHistory.create({ phone: phone._id, price: phone.price, recordedAt });
}

async function tryRecordPhonePrice(phone, recordedAt) {
  try {
    await recordPhonePrice(phone, recordedAt);
    return '';
  } catch (error) {
    console.error('تعذّر تسجيل تاريخ سعر الهاتف:', error);
    return 'تم حفظ الهاتف، لكن تعذّر تحديث سجل السعر.';
  }
}

module.exports = { recordPhonePrice, tryRecordPhonePrice };
