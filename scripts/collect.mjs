// 하루 한 번 공고를 받아 site/data/programs.json 을 갱신한다.
// 인증키: BIZINFO_API_KEY(기업마당), DATA_GO_KR_API_KEY(공공데이터포털, "디코딩" 키)
import { readFile, writeFile, rename } from 'node:fs/promises';
import { fromBizinfo, fromKstartup, merge } from './lib.mjs';

const FILE = new URL('../site/data/programs.json', import.meta.url);
const KS = process.env.KSTARTUP_URL || 'https://apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01';
const BZ = process.env.BIZINFO_URL || 'https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do';

async function getJson(base, params) {
  const res = await fetch(`${base}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`응답 코드 ${res.status}`);
  try { return await res.json(); } catch { throw new Error('JSON이 아닌 응답(인증키 또는 접속 제한 확인)'); }
}

async function pages(load, size, max) {
  const all = [];
  for (let page = 1; page <= max; page++) {
    const rows = await load(page, size);
    if (!Array.isArray(rows)) throw new Error('예상과 다른 응답 형식');
    all.push(...rows);
    if (rows.length < size) break;
  }
  if (!all.length) throw new Error('응답이 0건');
  return all;
}

const jobs = [
  { source: '기업마당', key: process.env.BIZINFO_API_KEY, map: fromBizinfo,
    load: k => pages(async (p, n) => (await getJson(BZ, { crtfcKey: k, dataType: 'json', pageUnit: n, pageIndex: p })).jsonArray, 100, 30) },
  { source: 'K-Startup', key: process.env.DATA_GO_KR_API_KEY, map: fromKstartup,
    load: k => pages(async (p, n) => (await getJson(KS, { serviceKey: k, returnType: 'json', perPage: n, page: p, 'cond[rcrt_prgs_yn::EQ]': 'Y' })).data, 100, 20) },
].filter(j => j.key?.trim());

if (!jobs.length) { console.error('인증키가 없어 수집하지 않았습니다. 기존 목록을 유지합니다.'); process.exit(1); }

const results = await Promise.all(jobs.map(async j => {
  try {
    const items = (await j.load(j.key.trim())).map(j.map).filter(Boolean);
    if (!items.some(p => p.title && p.url)) throw new Error('쓸 수 있는 공고가 0건(제공 항목 이름 확인)');
    return { source: j.source, items };
  } catch (e) {
    // 원래 오류에는 인증키가 든 주소가 섞일 수 있으므로 키를 지우고 출력한다
    const k = j.key.trim();
    const msg = String(e.message).replaceAll(k, '***').replaceAll(encodeURIComponent(k), '***');
    console.error(`${j.source} 수집 실패: ${msg}`);
    return { source: j.source, error: true };
  }
}));

if (results.some(r => !r.error)) {
  const prev = JSON.parse(await readFile(FILE, 'utf8').catch(() => 'null'));
  const now = new Date().toISOString();
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const out = merge(prev, results, today, now);
  const tmp = new URL('programs.json.tmp', FILE);
  await writeFile(tmp, JSON.stringify(out, null, 1) + '\n');
  await rename(tmp, FILE);
  console.log(`공고 ${out.items.length}건 저장`);
}
process.exit(results.some(r => r.error) ? 1 : 0);
