require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { Admin } = require('../src/models');

(async () => {
  const [username, password] = process.argv.slice(2);
  if (!username || !password || password.length < 10) {
    console.error('الاستخدام: npm run create-admin -- <username> <password>  (كلمة السر 10 أحرف على الأقل)');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const passwordHash = await bcrypt.hash(password, 12);
  await Admin.findOneAndUpdate({ username: username.toLowerCase() }, { passwordHash }, { upsert: true, new: true });
  console.log(`تم حفظ الأدمن: ${username.toLowerCase()}`);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
