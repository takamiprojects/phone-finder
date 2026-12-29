function notFound(req, res) {
  res.status(404).json({ error: 'المسار غير موجود' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'صيغة JSON غير صحيحة' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'حجم الطلب كبير' });
  }
  if (error.code === 11000) {
    return res.status(409).json({ error: 'هذا الهاتف موجود مسبقاً (نفس الشركة والاسم والسنة)' });
  }

  console.error(error);
  return res.status(500).json({ error: 'خطأ في السيرفر' });
}

module.exports = { notFound, errorHandler };
