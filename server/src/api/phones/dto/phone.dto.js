const { valuePicks, segmentOf, trustScore, MIN_VOTES } = require('../services/scoring.service');

function withVotes(phone) {
  const { _id, key, rejectReason, source, __v, upCount, downCount, ...rest } = phone;
  const up = upCount || 0;
  const down = downCount || 0;
  const votes = up + down;
  return {
    ...rest,
    id: String(_id),
    up,
    down,
    votes,
    approval: votes >= MIN_VOTES ? Math.round(up / votes * 100) : null,
    trust: trustScore(up, down)
  };
}

function annotatePhones(phones) {
  const picks = valuePicks(phones);
  return phones.map(phone => ({
    ...phone,
    segment: segmentOf(phone.price).label,
    valueTier: picks.get(phone.id) || null
  }));
}

module.exports = { withVotes, annotatePhones };
