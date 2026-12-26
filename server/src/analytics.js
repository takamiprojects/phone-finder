const { AnalyticsDaily, Phone } = require('./models');
const { CRITERIA } = require('./scoring');

const DAY_MS = 86400000;
const RETENTION_DAYS = 365;

async function increment(metric, key, amount = 1) {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const filter = { day, metric, key };
  const update = { $inc: { count: amount }, $setOnInsert: { expiresAt: new Date(now.getTime() + RETENTION_DAYS * DAY_MS) } };
  try {
    await AnalyticsDaily.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await AnalyticsDaily.updateOne(filter, { $inc: { count: amount } });
  }
}

async function recordEvent(event) {
  const ids = [...new Set(event.phoneIds)];
  const phones = ids.length
    ? await Phone.find({ _id: { $in: ids }, status: 'approved' }).select('_id').lean()
    : [];
  const phoneIds = phones.map(phone => String(phone._id));
  const writes = [];

  if (event.type === 'search') phoneIds.forEach(id => writes.push(increment('search', id)));
  if (event.type === 'recommendation') {
    phoneIds.forEach(id => writes.push(increment('recommendation', id)));
    event.priorities.forEach(({ key, weight }) => writes.push(increment('priority', `${key}:${weight}`)));
    if (event.budgetBand) writes.push(increment('budget', event.budgetBand));
    if (event.os) writes.push(increment('filter', `os:${event.os}`));
    if (event.brands.length) {
      const availableBrands = new Set((await Phone.distinct('brand', { status: 'approved' })).map(brand => brand.toLowerCase()));
      [...new Set(event.brands.map(brand => brand.toLowerCase()).filter(brand => availableBrands.has(brand)))]
        .forEach(brand => writes.push(increment('filter', `brand:${brand}`)));
    }
    if (typeof event.verifiedOnly === 'boolean') writes.push(increment('filter', `verified:${event.verifiedOnly ? 'yes' : 'no'}`));
  }
  if (event.type === 'comparison' && phoneIds.length >= 2) {
    for (let i = 0; i < phoneIds.length; i++) {
      for (let j = i + 1; j < phoneIds.length; j++) {
        writes.push(increment('comparison', [phoneIds[i], phoneIds[j]].sort().join(':')));
      }
    }
  }
  await Promise.all(writes);
  return { tracked: writes.length };
}

async function summary(days) {
  const from = new Date(Date.now() - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  const grouped = await AnalyticsDaily.aggregate([
    { $match: { day: { $gte: from } } },
    { $group: { _id: { metric: '$metric', key: '$key' }, count: { $sum: '$count' } } },
    { $sort: { count: -1 } }
  ]);
  const ids = new Set();
  grouped.forEach(row => {
    if (['search', 'view', 'recommendation'].includes(row._id.metric)) ids.add(row._id.key);
    if (row._id.metric === 'comparison') row._id.key.split(':').forEach(id => ids.add(id));
  });
  const phones = ids.size ? await Phone.find({ _id: { $in: [...ids] } }).select('brand name').lean() : [];
  const phoneById = new Map(phones.map(phone => [String(phone._id), { id: String(phone._id), brand: phone.brand, name: phone.name }]));
  const rankedPhones = metric => grouped
    .filter(row => row._id.metric === metric)
    .slice(0, 10)
    .map(row => ({ ...phoneById.get(row._id.key), id: row._id.key, count: row.count }));
  const priorities = new Map();
  grouped.filter(row => row._id.metric === 'priority').forEach(row => {
    const [key, weightText] = row._id.key.split(':');
    const weight = Number(weightText);
    if (!CRITERIA[key] || !Number.isInteger(weight)) return;
    if (!priorities.has(key)) priorities.set(key, { key, label: CRITERIA[key].label, count: 0, weights: [0, 0, 0, 0, 0] });
    const item = priorities.get(key);
    item.count += row.count;
    item.weights[weight - 1] += row.count;
  });
  const comparisons = grouped.filter(row => row._id.metric === 'comparison').slice(0, 10).map(row => {
    const [left, right] = row._id.key.split(':');
    return { phones: [phoneById.get(left), phoneById.get(right)], count: row.count };
  });
  const budgetLabels = { under_150: 'أقل من 150$', '150_300': '150–300$', '300_600': '300–600$', '600_1000': '600–1000$', over_1000: 'أكثر من 1000$' };
  const budgets = grouped.filter(row => row._id.metric === 'budget')
    .map(row => ({ key: row._id.key, label: budgetLabels[row._id.key] || row._id.key, count: row.count }));
  const filters = grouped.filter(row => row._id.metric === 'filter').map(row => {
    const [kind, value] = row._id.key.split(':');
    const label = kind === 'os' ? `النظام: ${value === 'ios' ? 'iOS' : value === 'android' ? 'Android' : 'الكل'}`
      : kind === 'brand' ? `الشركة: ${value}`
        : `الموثّق فقط: ${value === 'yes' ? 'نعم' : 'لا'}`;
    return { key: row._id.key, label, count: row.count };
  });

  return {
    days,
    from,
    totalEvents: grouped.reduce((sum, row) => sum + row.count, 0),
    distinctPhones: {
      searched: grouped.filter(row => row._id.metric === 'search').length,
      viewed: grouped.filter(row => row._id.metric === 'view').length,
      recommended: grouped.filter(row => row._id.metric === 'recommendation').length
    },
    searched: rankedPhones('search'),
    viewed: rankedPhones('view'),
    recommended: rankedPhones('recommendation'),
    priorities: [...priorities.values()].sort((a, b) => b.count - a.count),
    comparisons,
    budgets,
    filters
  };
}

module.exports = { increment, recordEvent, summary };
