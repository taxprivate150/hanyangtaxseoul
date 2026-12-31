import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDate, parsePeriod, findRegion, eligible, safeUrl, clean, fromKstartup, fromBizinfo, merge } from '../scripts/lib.mjs';
import { prepare, select, calendar, kstToday, daysLeft, deadline } from '../site/logic.js';

const B = { pblancId: 'P1', pblancNm: '[경남] 수출 &amp; 물류 <b>지원</b>', pblancUrl: '/a.do?id=1&amp;x=2', excInsttNm: '기관', trgetNm: '중소기업,소상공인', reqstBeginEndDe: '20270101 ~ 20270131', pldirSportRealmLclasCodeNm: '수출' };
const K = { pbanc_sn: 7, biz_pbanc_nm: '창업 공고', pbanc_ntrp_nm: '기관', supt_regin: '서울특별시', supt_biz_clsfc: '사업화', aply_trgt: '대학생,일반기업', biz_enyy: '예비창업자,3년미만', pbanc_rcpt_end_dt: '20270110', detl_pg_url: 'https://www.k-startup.go.kr/x', rcrt_prgs_yn: 'Y' };

test('날짜 형식', () => {
  for (const s of ['20270105', '2027-01-05', '2027.1.5', '2027. 01. 05']) assert.equal(parseDate(s), '2027-01-05');
  for (const s of ['', null, '20270231', '상시']) assert.equal(parseDate(s), null);
  assert.deepEqual(parsePeriod('2027-01-01 ~ 예산 소진시까지'), { start: '2027-01-01', due: null });
  assert.deepEqual(parsePeriod('상시 접수'), { start: null, due: null });
});
test('지역', () => {
  assert.equal(findRegion('경상남도'), '경남'); assert.equal(findRegion('서울,부산'), '전국'); assert.equal(findRegion(''), '원문 확인');
});
test('법인이 신청할 수 없는 공고만 제외', () => {
  assert.equal(eligible(['농업인']), false); assert.equal(eligible(['대학생', '일반기업']), true);
  assert.equal(eligible([]), true); assert.equal(eligible(['일반기업'], ['예비창업자']), false);
});
test('HTML과 위험한 링크 제거', () => {
  assert.equal(clean('<script>x</script> A&amp;B'), 'x A&B');
  assert.equal(safeUrl('javascript:alert(1)', 'https://www.bizinfo.go.kr'), null);
  assert.equal(safeUrl('https://evil.com/bizinfo.go.kr'), null);
  assert.equal(safeUrl('https://evilbizinfo.go.kr/'), null);
});
test('출처별 변환', () => {
  const b = fromBizinfo(B), k = fromKstartup(K);
  assert.deepEqual([b.title, b.region, b.due, b.url], ['[경남] 수출 & 물류 지원', '경남', '2027-01-31', 'https://www.bizinfo.go.kr/a.do?id=1&x=2']);
  assert.deepEqual([k.region, k.due, k.target], ['서울', '2027-01-10', '대학생, 일반기업']);
});
test('중복·마감 제거, 실패한 출처는 직전 목록 유지', () => {
  const b = fromBizinfo(B), k = fromKstartup(K), prev = { demo: false, sources: { 'K-Startup': { ok: true, at: 'old' } }, items: [k] };
  const r = merge(prev, [{ source: '기업마당', items: [b, { ...b, id: 'b-2' }, { ...b, title: '지난 공고', due: '2026-01-01' }] }, { source: 'K-Startup', error: true }], '2026-12-23', 'now');
  assert.deepEqual(r.items.map(p => p.id), ['k-7', 'b-P1']);
  assert.deepEqual(r.sources['K-Startup'], { ok: false, at: 'old' });
  assert.equal(merge({ demo: true, items: [k] }, [{ source: 'K-Startup', error: true }], '2026-12-23', 'n').items.length, 0);
});
test('화면: 마감 숨김, 필터, 달력', () => {
  const t = '2026-12-23', items = prepare([{ title: 'A 수출', org: '', target: '', field: '수출', region: '서울', source: 'x', dueIn: 3 }, { title: 'B', org: '', target: '', field: '기술', region: '전국', source: 'x', dueIn: null }, { title: 'C', due: '2026-12-22' }], t);
  assert.equal(items.length, 2);
  assert.equal(select(items, { region: '부산' }).length, 1);
  assert.equal(select(items, { q: '수출' })[0].due, '2026-12-26');
  const c = calendar(items, t); assert.equal(c[0].date, '2026-12-21'); assert.equal(c.find(d => d.date === '2026-12-26').n, 1);
  assert.equal(kstToday(Date.parse('2026-12-23T15:30:00Z')), '2026-12-24'); assert.equal(daysLeft('2027-01-01', '2026-12-31'), 1);
});

async function run(handler, env, prev) {
  const dir = await mkdtemp(join(tmpdir(), 'tax-'));
  await cp('scripts', join(dir, 'scripts'), { recursive: true });
  await cp('site/data', join(dir, 'site/data'), { recursive: true });
  const f = join(dir, 'site/data/programs.json'); await writeFile(f, JSON.stringify(prev));
  const s = createServer(handler).listen(0, '127.0.0.1'); await new Promise(r => s.once('listening', r));
  const u = `http://127.0.0.1:${s.address().port}`;
  const p = spawn(process.execPath, [join(dir, 'scripts/collect.mjs')], { env: { PATH: process.env.PATH, BIZINFO_URL: u + '/b', KSTARTUP_URL: u + '/k', ...env } });
  let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
  const code = await new Promise(r => p.on('close', r)); s.close();
  const out = JSON.parse(await readFile(f, 'utf8')); await rm(dir, { recursive: true });
  return { code, log, out };
}
const prev = { demo: false, sources: {}, items: [{ id: 'b-old', title: '기존', due: null, url: 'https://www.bizinfo.go.kr/', source: '기업마당' }] };
const far = { ...B, reqstBeginEndDe: '20990101 ~ 20990131' }, kfar = { ...K, pbanc_rcpt_end_dt: '20990110' };

test('수집 전체 과정: 여러 쪽을 이어 받는다', async () => {
  const r = await run((q, s) => {
    const u = new URL(q.url, 'http://x'), p = +(u.searchParams.get('pageIndex') || u.searchParams.get('page'));
    s.end(JSON.stringify(u.pathname === '/b' ? { jsonArray: p === 1 ? Array.from({ length: 100 }, (_, i) => ({ ...far, pblancId: i, pblancNm: '공고' + i })) : [far] } : { data: [kfar] }));
  }, { BIZINFO_API_KEY: 'k1', DATA_GO_KR_API_KEY: 'k2' }, prev);
  assert.equal(r.code, 0, r.log); assert.equal(r.out.items.length, 102);
});
test('한쪽 실패·0건·키 없음이면 기존 목록을 보존하고 키를 출력하지 않는다', async () => {
  const half = await run((q, s) => { if (q.url.startsWith('/b')) { s.statusCode = 500; s.end(); } else s.end(JSON.stringify({ data: [kfar] })); }, { BIZINFO_API_KEY: 'SECRET+1', DATA_GO_KR_API_KEY: 'k' }, prev);
  assert.equal(half.code, 1); assert.deepEqual(half.out.items.map(p => p.id).sort(), ['b-old', 'k-7']); assert.ok(!/SECRET/.test(half.log));
  const zero = await run((q, s) => s.end('{"jsonArray":[]}'), { BIZINFO_API_KEY: 'k' }, prev);
  assert.equal(zero.code, 1); assert.deepEqual(zero.out, prev);
  const none = await run((q, s) => s.end(), {}, prev);
  assert.equal(none.code, 1); assert.deepEqual(none.out, prev);
});

test('신고기한', () => {
  const d = (...a) => deadline(...a).due;
  assert.equal(d('상속', '2026-08-15'), '2027-03-02'); assert.equal(d('상속', '2026-02-03'), '2026-08-31');
  assert.equal(d('상속', '2026-03-31', { abroad: true }), '2026-12-31'); assert.equal(d('증여', '2026-11-30'), '2027-03-02');
  assert.equal(d('양도', '2027-12-01'), '2028-02-29'); assert.equal(d('양도', '2026-01-10', { asset: '국내주식' }), '2026-08-31');
  assert.equal(d('양도', '2026-07-01', { asset: '국내주식' }), '2027-03-02'); assert.equal(d('양도', '2026-01-10', { debt: true }), '2026-04-30');
  assert.equal(d('양도', '2026-01-10', { asset: '해외주식' }), null); assert.equal(deadline('상속', ''), null);
});
