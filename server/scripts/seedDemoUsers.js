require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { Phone, Review, User, Vote } = require('../src/models');
const { accountVoter } = require('../src/api/phones/controllers/phone.controller');

const USER_COUNT = 20;
const USER_PREFIX = 'demo_pf_20261229_';
const REVIEW_TEXTS = [
  'تعليق تجريبي: الهاتف سريع في التطبيقات اليومية، والواجهة سهلة الاستخدام.',
  'تعليق تجريبي: الشاشة واضحة، والسطوع مناسب للقراءة ومشاهدة الفيديو.',
  'تعليق تجريبي: البطارية مناسبة لاستخدامي المعتدل خلال اليوم.',
  'تعليق تجريبي: الكاميرا جيدة في الإضاءة المناسبة، والتخزين يلبي احتياجي.',
  'تعليق تجريبي: الأداء جيد مقابل السعر، مع ملاحظة أن الشحن قد يكون أسرع.',
  'تعليق تجريبي: الهاتف مريح في الاستخدام اليومي، ومواصفاته متوازنة.',
  'تعليق تجريبي: جودة الشاشة ممتازة، لكن السعر أعلى مما توقعت.',
  'تعليق تجريبي: التطبيقات تعمل بسلاسة، والهاتف مناسب للاستخدام العادي.',
  'تعليق تجريبي: أعجبني عمر البطارية وسرعة التنقل بين التطبيقات.',
  'تعليق تجريبي: تجربة متوازنة، مع مساحة تخزين كافية لاحتياجاتي.'
];

function assertLocalDevelopmentDatabase(uri) {
  const target = new URL(uri);
  if (!['localhost', '127.0.0.1'].includes(target.hostname) || target.pathname !== '/phone_finder') {
    throw new Error('Demo users can only be seeded into the local phone_finder database.');
  }
}

function countDelta(vote) {
  return vote === 1 ? { upCount: 1 } : { downCount: 1 };
}

async function seedDemoUsers() {
  const { MONGODB_URI, JWT_SECRET, DEMO_USER_PASSWORD } = process.env;
  if (!MONGODB_URI) throw new Error('MONGODB_URI is required.');
  assertLocalDevelopmentDatabase(MONGODB_URI);
  if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters long.');
  if (!DEMO_USER_PASSWORD || DEMO_USER_PASSWORD.length < 8) throw new Error('Set DEMO_USER_PASSWORD to a password of at least 8 characters.');

  await mongoose.connect(MONGODB_URI);
  try {
    const phones = await Phone.find({ status: 'approved' }).sort({ brand: 1, name: 1 }).lean();
    if (phones.length < 3) throw new Error('At least three approved phones are required.');

    await Promise.all([User.init(), Vote.init(), Review.init()]);
    const passwordHash = await bcrypt.hash(DEMO_USER_PASSWORD, 12);
    const deltas = new Map();
    let usersCreated = 0;
    let votesCreated = 0;
    let reviewsCreated = 0;

    for (let userIndex = 0; userIndex < USER_COUNT; userIndex++) {
      const username = `${USER_PREFIX}${String(userIndex + 1).padStart(2, '0')}`;
      let user = await User.findOne({ username });
      if (!user) {
        user = await User.create({ username, passwordHash });
        usersCreated++;
      }

      const voter = accountVoter(String(user._id));
      const interactions = [0, 1, 2].map(offset => phones[(userIndex * 3 + offset * 11) % phones.length]);
      for (let interactionIndex = 0; interactionIndex < interactions.length; interactionIndex++) {
        const phone = interactions[interactionIndex];
        const vote = interactionIndex === 2 && userIndex % 4 === 0 ? -1 : 1;
        const previous = await Vote.findOne({ phone: phone._id, voter });
        if (previous) {
          const before = previous.vote;
          previous.user = user._id;
          previous.vote = vote;
          previous.reason = vote === -1 ? 'price' : undefined;
          await previous.save();
          if (before !== vote) {
            const delta = deltas.get(String(phone._id)) || { upCount: 0, downCount: 0 };
            if (before === 1) delta.upCount--;
            else delta.downCount--;
            if (vote === 1) delta.upCount++;
            else delta.downCount++;
            deltas.set(String(phone._id), delta);
          }
        } else {
          await Vote.create({ phone: phone._id, user: user._id, voter, vote, reason: vote === -1 ? 'price' : undefined });
          const delta = deltas.get(String(phone._id)) || { upCount: 0, downCount: 0 };
          Object.assign(delta, Object.fromEntries(Object.entries(countDelta(vote)).map(([key, value]) => [key, delta[key] + value])));
          deltas.set(String(phone._id), delta);
          votesCreated++;
        }
      }

      const reviewPhone = interactions[0];
      const existingReview = await Review.findOne({ phone: reviewPhone._id, voter });
      if (existingReview) {
        existingReview.user = user._id;
        existingReview.name = username;
        existingReview.text = REVIEW_TEXTS[userIndex % REVIEW_TEXTS.length];
        await existingReview.save();
      } else {
        await Review.create({
          phone: reviewPhone._id,
          user: user._id,
          voter,
          name: username,
          text: REVIEW_TEXTS[userIndex % REVIEW_TEXTS.length]
        });
        reviewsCreated++;
      }
    }

    for (const [phoneId, delta] of deltas) {
      if (delta.upCount || delta.downCount) {
        await Phone.updateOne({ _id: phoneId }, { $inc: delta });
      }
    }

    console.log(`Created ${usersCreated} of ${USER_COUNT} demo users; added ${votesCreated} votes and ${reviewsCreated} reviews.`);
    console.log(`Usernames: ${USER_PREFIX}01 through ${USER_PREFIX}${String(USER_COUNT).padStart(2, '0')}`);
    console.log('Demo interactions are linked to these accounts and marked as test content.');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seedDemoUsers().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { seedDemoUsers };
