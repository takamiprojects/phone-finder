const { z } = require('zod');

const STORAGES = [16, 32, 64, 128, 256, 512, 1024, 2048];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const txt = (min, max) => z.string().trim().min(min).max(max)
  .refine(value => !/[<>]/.test(value), 'الرمزان < و > غير مسموحين');
const score = max => z.number().min(0).max(max).nullable().optional();

module.exports = { STORAGES, DATE, txt, score };
