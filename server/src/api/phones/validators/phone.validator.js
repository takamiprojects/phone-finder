const { z } = require('zod');
const { REASONS } = require('../../../shared/constants');
const { STORAGES, DATE, txt, score } = require('../../../shared/validators/common');

const evidenceItem = z.object({
  field: z.enum(['price', 'cpu', 'camera', 'display', 'specs']),
  label: txt(2, 80),
  url: z.string().trim().max(300).refine(value => value === '' || /^https?:\/\/[^\s<>"']+$/.test(value), 'رابط غير صالح').nullable().optional(),
  asOf: z.string().regex(DATE, 'التاريخ بصيغة YYYY-MM-DD')
});

const buyLink = z.object({
  store: txt(2, 40),
  url: z.string().trim().max(300).refine(value => /^https?:\/\/[^\s<>"']+$/.test(value), 'رابط غير صالح'),
  affiliate: z.boolean().optional()
});

const phoneSchema = z.object({
  brand: txt(2, 30),
  name: txt(2, 60),
  year: z.number().int().min(2015).max(new Date().getFullYear() + 1),
  price: z.number().min(50).max(5000),
  priceAsOf: z.string().regex(DATE, 'التاريخ بصيغة YYYY-MM-DD').nullable().optional(),
  chip: txt(2, 60),
  ram: z.number().int().min(1).max(32),
  storage: z.number().int().refine(value => STORAGES.includes(value), 'قيمة تخزين غير معتادة'),
  battery: z.number().int().min(1000).max(10000),
  charging: z.number().min(0).max(300),
  weight: z.number().min(80).max(600).nullable().optional(),
  updateYears: z.number().min(0).max(10).nullable().optional(),
  screen: txt(3, 80),
  cameras: txt(3, 120),
  cpuScore: score(100),
  cameraScore: score(100),
  displayScore: score(100),
  buyLinks: z.array(buyLink).max(5).optional(),
  evidence: z.array(evidenceItem).max(12).optional()
});

const submissionSchema = phoneSchema;
const reviewSchema = z.object({
  name: z.string().trim().max(30).optional(),
  text: txt(10, 400)
});
const specReportSchema = z.object({
  field: z.enum(['chip', 'ram', 'storage', 'battery', 'charging', 'screen', 'cameras', 'weight', 'updateYears'])
}).strict();
const voteSchema = z.object({
  vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
  reason: z.enum(REASONS).optional()
}).refine(data => data.reason === undefined || data.vote === -1, {
  message: 'السبب لعدم التأييد فقط',
  path: ['reason']
});

module.exports = { phoneSchema, submissionSchema, reviewSchema, specReportSchema, voteSchema };
