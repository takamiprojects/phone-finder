const test = require('node:test');
const assert = require('node:assert/strict');
const { pagination, searchRegex, csvCell } = require('../src/api/admin/services/admin-tools.service');

test('pagination applies defaults and bounds page size', () => {
  assert.deepStrictEqual(pagination({}), { page: 1, pageSize: 20, skip: 0 });
  assert.deepStrictEqual(pagination({ page: '3', pageSize: '10' }), { page: 3, pageSize: 10, skip: 20 });
  assert.deepStrictEqual(pagination({ page: '-2', pageSize: '500' }), { page: 1, pageSize: 100, skip: 0 });
});

test('search text is literal rather than a regular expression', () => {
  assert.equal(searchRegex('Pixel.9').test('Pixel 9'), false);
  assert.equal(searchRegex('Pixel.9').test('Pixel.9'), true);
  assert.equal(searchRegex('  '), null);
});

test('CSV cells quote delimiters and neutralize spreadsheet formulas', () => {
  assert.equal(csvCell('A,"B"'), '"A,""B"""');
  assert.equal(csvCell('=HYPERLINK("https://example.com")'), `"'=HYPERLINK(""https://example.com"")"`);
  assert.equal(csvCell({ field: 'price' }), '"{""field"":""price""}"');
});
