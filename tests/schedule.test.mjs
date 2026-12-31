import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corpYear, deadline, rollover } from '../site/logic.js';
const dates = (fy, today, name) => corpYear(fy, today).filter(e => e.name.startsWith(name)).map(e => e.date);

test('12월 결산법인의 1년 일정', () => {
  const d = '2026-12-26';
  assert.deepEqual([corpYear(12, d)[0].date, corpYear(12, d)[0].name], ['2027-01-25', '부가가치세 확정신고']);
  assert.deepEqual(dates(12, d, '법인세 신고'), ['2027-03-31']);
  assert.deepEqual(dates(12, d, '법인지방소득세'), ['2027-04-30']);
  assert.deepEqual(dates(12, d, '법인세 중간예납'), ['2027-08-31']);
  assert.deepEqual(dates(12, d, '부가가치세'), ['2027-01-25', '2027-04-26', '2027-07-26', '2027-10-25']);
  assert.deepEqual(dates(12, d, '지급명세서'), ['2027-03-02', '2027-03-10']);
});
test('결산월이 다르면 법인세 일정만 옮겨진다', () => {
  assert.deepEqual(dates(6, '2026-12-26', '법인세 신고'), ['2027-09-30']);
  assert.deepEqual(dates(6, '2026-12-26', '법인세 중간예납'), ['2027-03-02']);
  assert.deepEqual(dates(8, '2027-01-02', '법인세 중간예납'), ['2027-04-30']);
  assert.deepEqual(dates(10, '2027-01-02', '법인세 신고'), ['2027-02-01']);
  assert.deepEqual(dates(6, '2026-12-26', '부가가치세'), dates(12, '2026-12-26', '부가가치세'));
});
test('열두 결산월 모두 9건이고 서로 다른 신고이며 기한 당일도 포함한다', () => {
  for (let fy = 1; fy <= 12; fy++) for (const d of ['2026-12-26', '2027-01-25', '2028-02-29', '2027-10-26', '2027-12-31']) {
    const r = corpYear(fy, d); assert.equal(r.length, 9); assert.ok(r[0].date >= d);
    assert.equal(new Set(r.map(e => e.name + e.note)).size, 9);
  }
  assert.equal(corpYear(12, '2027-01-25')[0].date, '2027-01-25');
  assert.equal(corpYear(12, '2027-01-26')[0].date, '2027-03-02');
});

test('기한일이 토·일·공휴일·대체공휴일이면 다음 평일로 옮긴다', () => {
  for (const [from, to] of [
    ['2027-03-31', '2027-03-31'], ['2027-04-25', '2027-04-26'],
    ['2027-02-28', '2027-03-02'], // 일요일, 삼일절
    ['2026-02-28', '2026-03-03'], // 토요일, 삼일절(일요일), 대체공휴일
    ['2033-01-31', '2033-02-03'], // 설 연휴와 대체공휴일
    ['2033-04-30', '2033-05-03'], // 토요일, 노동절(일요일), 대체공휴일
    ['2028-12-31', '2029-01-02'], // 해를 넘기는 경우
    ['2025-08-31', '2025-08-31'], // 공휴일 자료가 없는 해는 옮기지 않는다
  ]) assert.equal(rollover(from), to);
});
test('옮긴 기한이 아직 남았으면 원래 날짜가 지났어도 보여준다', () => {
  assert.deepEqual([corpYear(12, '2027-03-01')[0].date, corpYear(12, '2027-03-01')[0].base], ['2027-03-02', '2027-02-28']);
  assert.equal(corpYear(4, '2029-01-01')[0].date, '2029-01-02');
  assert.equal(corpYear(12, '2027-03-05')[0].base, undefined);
});
test('상속·증여·양도 기한도 휴일을 반영한다', () => {
  assert.equal(deadline('양도', '2026-12-10').due, '2027-03-02');
  assert.equal(deadline('증여', '2027-01-10').due, '2027-04-30');
  assert.equal(deadline('상속', '2027-01-10').due, '2027-08-02');
  assert.equal(deadline('양도', '2027-01-10', { asset: '해외주식' }).due, null);
});
