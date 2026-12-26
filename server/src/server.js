require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const { apiLimiter } = require('./limits');

const { JWT_SECRET, MONGODB_URI, CLIENT_ORIGIN, ADMIN_ORIGIN, PORT = 4000 } = process.env;
if (!MONGODB_URI) { console.error('MONGODB_URI غير مضبوط في ملف .env'); process.exit(1); }
if (!JWT_SECRET || JWT_SECRET.length < 32) { console.error('JWT_SECRET مطلوب ويجب ألا يقل عن 32 حرفاً'); process.exit(1); }

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY)); // خلف Nginx مثلاً
app.use(helmet());
app.use(cors({
  origin: [CLIENT_ORIGIN, ADMIN_ORIGIN].filter(Boolean), // يقيّد المتصفحات فقط، أما سكربتات Node/Axios فلا يقيّدها CORS
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Device', 'X-Analytics-Consent']
}));
// الاستيراد الجماعي يحتاج حجماً أكبر: يُشترط تسجيل الدخول قبل قراءة الجسم
app.use('/api/admin/phones/import', require('./auth').requireAdmin, express.json({ limit: '600kb' }));
app.use(express.json({ limit: '20kb' }));
app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/account', require('./routes/account'));
app.use('/api', require('./routes/public'));

app.use((req, res) => res.status(404).json({ error: 'المسار غير موجود' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'صيغة JSON غير صحيحة' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'حجم الطلب كبير' });
  if (err.code === 11000) return res.status(409).json({ error: 'هذا الهاتف موجود مسبقاً (نفس الشركة والاسم والسنة)' });
  console.error(err);
  res.status(500).json({ error: 'خطأ في السيرفر' });
});

mongoose.connect(MONGODB_URI)
  .then(async () => {
    try {
      const bad = await require('./models').Phone.countDocuments(require('./util').badScoreQuery);
      const legacy = await require('./models').Review.collection.countDocuments({ rating: { $exists: true } });
      if (legacy) console.warn(`تحذير: ${legacy} تعليقاً قديماً بنجوم. شغّل: npm run migrate:votes لتحويلها إلى أصوات تأييد.`);
      if (bad) console.warn(`تحذير: ${bad} هاتفاً مقبولاً بدرجات خارج المدى 0-100 (بيانات قديمة؟). شغّل: npm run seed  أو صحّحها من لوحة الأدمن، وإلا تُعامل كـ"لا بيانات".`);
    } catch (e) { /* لا نمنع التشغيل بسبب الفحص */ }
    app.listen(PORT, () => console.log(`API على http://localhost:${PORT}`));
  })
  .catch(e => { console.error('فشل الاتصال بـ MongoDB:', e.message); process.exit(1); });
