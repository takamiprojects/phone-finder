const { Phone } = require('../../../models');

const badScoreQuery = {
  status: 'approved',
  $or: ['cpuScore', 'cameraScore', 'displayScore'].flatMap(key => [
    { [key]: { $gt: 100 } },
    { [key]: { $lt: 0 } }
  ])
};

function findApprovedPhones() {
  return Phone.find({ status: 'approved' }).lean();
}

function findApprovedBrands() {
  return Phone.distinct('brand', { status: 'approved' });
}

module.exports = { badScoreQuery, findApprovedPhones, findApprovedBrands };
