import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corpYear } from '../site/logic.js';
const dates = (fy, today, name) => corpYear(fy, today).filter(e => e.name.startsWith(name)).map(e => e.date);

test('12월 결산법인의 1년 일정', () => {
  const d = '2026-12-26';
  assert.deepEqual([corpYear(12, d)[0].date, corpYear(12, d)[0].name], ['2027-01-25', '부가가치세 확정신고']);
  assert.deepEqual(dates(12, d, '법인세 신고'), ['2027-03-31']);
  assert.deepEqual(dates(12, d, '법인지방소득세'), ['2027-04-30']);
  assert.deepEqual(dates(12, d, '법인세 중간예납'), ['2027-08-31']);
  assert.deepEqual(dates(12, d, '부가가치세'), ['2027-01-25', '2027-04-25', '2027-07-25', '2027-10-25']);
  assert.deepEqual(dates(12, d, '지급명세서'), ['2027-02-28', '2027-03-10']);
});
test('결산월이 다르면 법인세 일정만 옮겨진다', () => {
  assert.deepEqual(dates(6, '2026-12-26', '법인세 신고'), ['2027-09-30']);
  assert.deepEqual(dates(6, '2026-12-26', '법인세 중간예납'), ['2027-02-28']);
  assert.deepEqual(dates(8, '2027-01-02', '법인세 중간예납'), ['2027-04-30']);
  assert.deepEqual(dates(10, '2027-01-02', '법인세 신고'), ['2027-01-31']);
  assert.deepEqual(dates(6, '2026-12-26', '부가가치세'), dates(12, '2026-12-26', '부가가치세'));
});
test('열두 결산월 모두 9건이고 서로 다른 신고이며 기한 당일도 포함한다', () => {
  for (let fy = 1; fy <= 12; fy++) for (const d of ['2026-12-26', '2027-01-25', '2028-02-29', '2027-10-26', '2027-12-31']) {
    const r = corpYear(fy, d); assert.equal(r.length, 9); assert.ok(r[0].date >= d);
    assert.equal(new Set(r.map(e => e.name + e.note)).size, 9);
  }
  assert.equal(corpYear(12, '2027-01-25')[0].date, '2027-01-25');
  assert.equal(corpYear(12, '2027-01-26')[0].date, '2027-02-28');
});
