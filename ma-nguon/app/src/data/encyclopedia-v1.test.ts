import assert from 'node:assert/strict';
import test from 'node:test';
import { ENCYCLOPEDIA_V1, normalizeVietnamese } from './encyclopedia-v1';

test('bách khoa demo có đủ 15 mục và nguồn tham khảo', () => {
  assert.equal(ENCYCLOPEDIA_V1.length, 15);
  for (const entry of ENCYCLOPEDIA_V1) {
    assert.ok(entry.sourceName.length > 0);
    assert.match(entry.sourceUrl, /^https:\/\//);
    assert.ok(entry.generalActions.length >= 3);
  }
});

test('tìm kiếm tiếng Việt hoạt động khi người dùng không gõ dấu', () => {
  assert.equal(normalizeVietnamese('Thối rễ'), 'thoi re');
  assert.equal(normalizeVietnamese('Xì mủ'), 'xi mu');
});
