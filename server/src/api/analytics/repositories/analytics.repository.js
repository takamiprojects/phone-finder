const { AnalyticsDaily, Phone } = require('../../../models');

function incrementDaily(filter, update, options = {}) {
  return AnalyticsDaily.updateOne(filter, update, options);
}

function findApprovedPhones(ids) {
  return Phone.find({ _id: { $in: ids }, status: 'approved' }).select('_id').lean();
}

function findApprovedBrands() {
  return Phone.distinct('brand', { status: 'approved' });
}

function aggregateDaily(from) {
  return AnalyticsDaily.aggregate([
    { $match: { day: { $gte: from } } },
    { $group: { _id: { metric: '$metric', key: '$key' }, count: { $sum: '$count' } } },
    { $sort: { count: -1 } }
  ]);
}

function findPhones(ids) {
  return Phone.find({ _id: { $in: ids } }).select('brand name').lean();
}

module.exports = { incrementDaily, findApprovedPhones, findApprovedBrands, aggregateDaily, findPhones };
