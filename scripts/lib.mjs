// 공고 데이터를 화면용 형식으로 정리하는 규칙
const REGIONS = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const LONG = { 충청북도:'충북', 충청남도:'충남', 전라북도:'전북', 전북특별자치도:'전북', 전라남도:'전남', 경상북도:'경북', 경상남도:'경남' };
// 이 대상만 적혀 있으면 법인이 신청할 수 없는 공고로 본다
const NOT_COMPANY = new Set(['예비창업자','일반인','대학생','청소년','청년','여성','농업인','어업인','대학','연구기관']);

const ENTITIES = { amp:'&', lt:'<', gt:'>', quot:'"', '#39':"'", nbsp:' ' };
export const clean = v => String(v ?? '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENTITIES[k])
  .replace(/\s+/g, ' ').trim();

const split = v => clean(v).split(/[,|·/]/).map(s => s.trim()).filter(Boolean);

export function parseDate(v) {
  const m = String(v ?? '').match(/(20\d{2})[-./]?\s?(\d{1,2})[-./]?\s?(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}

// "20260101 ~ 20260131", "2026-01-01 ~ 예산 소진시까지" 등
export function parsePeriod(v) {
  const [a, b] = String(v ?? '').split('~');
  return b === undefined ? { start: null, due: null } : { start: parseDate(a), due: parseDate(b) };
}

export function findRegion(text) {
  let s = String(text ?? '');
  for (const [k, r] of Object.entries(LONG)) s = s.replaceAll(k, r);
  const hit = REGIONS.filter(r => s.includes(r));
  if (hit.length === 1) return hit[0];
  if (hit.length > 1 || s.includes('전국')) return '전국';
  return '원문 확인';
}

export function eligible(targets, years = []) {
  if (targets.length && targets.every(t => NOT_COMPANY.has(t))) return false;
  return !(years.length && years.every(y => y === '예비창업자'));
}

export function safeUrl(v, base) {
  try {
    const u = new URL(String(v ?? '').replaceAll('&amp;', '&'), base);
    const ok = ['bizinfo.go.kr', 'k-startup.go.kr'].some(h => u.hostname === h || u.hostname.endsWith('.' + h));
    return ok && /^https?:$/.test(u.protocol) ? u.href : null;
  } catch { return null; }
}

export function fromKstartup(x) {
  const targets = split(x.aply_trgt);
  if (!eligible(targets, split(x.biz_enyy)) || x.rcrt_prgs_yn === 'N') return null;
  return {
    id: 'k-' + x.pbanc_sn, title: clean(x.biz_pbanc_nm), org: clean(x.pbanc_ntrp_nm || x.sprv_inst),
    region: findRegion(x.supt_regin), field: clean(x.supt_biz_clsfc) || '기타', target: targets.join(', '),
    start: parseDate(x.pbanc_rcpt_bgng_dt), due: parseDate(x.pbanc_rcpt_end_dt),
    url: safeUrl(x.detl_pg_url, 'https://www.k-startup.go.kr'), source: 'K-Startup',
  };
}

export function fromBizinfo(x) {
  const targets = split(x.trgetNm);
  if (!eligible(targets)) return null;
  const head = clean(x.pblancNm).match(/^\[([^\]]+)\]/)?.[1];
  return {
    id: 'b-' + x.pblancId, title: clean(x.pblancNm), org: clean(x.excInsttNm || x.jrsdInsttNm),
    region: findRegion(head || x.hashtags), field: clean(x.pldirSportRealmLclasCodeNm) || '기타', target: targets.join(', '),
    ...parsePeriod(x.reqstBeginEndDe),
    url: safeUrl(x.pblancUrl, 'https://www.bizinfo.go.kr'), source: '기업마당',
  };
}

const usable = p => p && p.title && p.url && !p.id.endsWith('-undefined');
const key = p => p.title.replace(/[^가-힣a-z0-9]/gi, '').toLowerCase() + '|' + (p.due ?? '');

// results: [{source, items}] 또는 [{source, error}]. 실패한 출처는 직전 목록을 유지한다.
export function merge(prev, results, today, now) {
  const old = prev?.demo ? [] : prev?.items ?? [];
  const seen = new Set(), items = [], sources = {};
  for (const r of results) {
    const list = r.error ? old.filter(p => p.source === r.source) : r.items.filter(usable);
    sources[r.source] = r.error ? { ok: false, at: prev?.sources?.[r.source]?.at ?? null } : { ok: true, at: now };
    for (const p of list) {
      if ((p.due && p.due < today) || seen.has(key(p))) continue;
      seen.add(key(p)); items.push(p);
    }
  }
  items.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.title.localeCompare(b.title));
  return { demo: false, sources, items };
}
