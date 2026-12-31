export const kstToday = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysLeft = (due, today) => Math.round((Date.parse(due) - Date.parse(today)) / 864e5);

// 예시 공고는 dueIn(오늘부터 며칠 뒤)으로 적어 두고 실제 날짜로 바꾼다
export const prepare = (items, today) => items
  .map(p => 'dueIn' in p ? { ...p, due: p.dueIn === null ? null : addDays(today, p.dueIn) } : p)
  .filter(p => !p.due || p.due >= today);

export function select(items, { q = '', region = '', field = '', source = '', date = '' }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(p => {
    const text = `${p.title} ${p.org} ${p.target} ${p.field}`.toLowerCase();
    return words.every(w => text.includes(w))
      && (!region || p.region === region || p.region === '전국' || p.region === '원문 확인')
      && (!field || p.field === field) && (!source || p.source === source) && (!date || p.due === date);
  }).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}

// 이번 주 월요일부터 5주
export function calendar(items, today) {
  const first = addDays(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
  return Array.from({ length: 35 }, (_, i) => {
    const date = addDays(first, i);
    return { date, past: date < today, n: items.filter(p => p.due === date).length };
  });
}

// 평일인 공휴일과 대체공휴일(월일). 근거: 공휴일에 관한 법률 제2조·제3조, 관공서의 공휴일에 관한 규정 제2조·제3조 (2026-12-31 확인)
// 선거일과 임시공휴일은 정해지면 해당 연도에 더한다
const HOLIDAYS = {
  2026: '0101 0216 0217 0218 0302 0501 0505 0525 0717 0817 0924 0925 1005 1009 1225',
  2027: '0101 0208 0209 0301 0503 0505 0513 0719 0816 0914 0915 0916 1004 1011 1227',
  2028: '0126 0127 0128 0301 0501 0502 0505 0606 0717 0815 1002 1003 1004 1005 1009 1225',
  2029: '0101 0212 0213 0214 0301 0501 0507 0521 0606 0717 0815 0921 0924 1003 1009 1225',
  2030: '0101 0204 0205 0301 0501 0506 0509 0606 0717 0815 0911 0912 0913 1003 1009 1225',
  2031: '0101 0122 0123 0124 0303 0501 0505 0528 0606 0717 0815 0930 1001 1002 1003 1009 1225',
  2032: '0101 0210 0211 0212 0301 0503 0505 0517 0719 0816 0920 0921 1004 1011 1227',
  2033: '0131 0201 0202 0301 0502 0505 0506 0606 0718 0815 0907 0908 0909 1003 1010 1226',
  2034: '0220 0221 0301 0501 0505 0525 0606 0717 0815 0926 0927 0928 1003 1009 1225',
  2035: '0101 0207 0208 0209 0301 0501 0507 0515 0606 0717 0815 0917 0918 1003 1009 1225',
};
// 기한이 토·일·공휴일이면 다음 평일로 옮긴다. 근거: 국세기본법 제5조, 지방세기본법 제24조 (2026-12-31 확인)
export function rollover(date) {
  if (!HOLIDAYS[date.slice(0, 4)]) return date;
  const off = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay()) || HOLIDAYS[d.slice(0, 4)]?.split(' ').includes(d.slice(5).replace('-', ''));
  while (off(date)) date = addDays(date, 1);
  return date;
}

// 신고기한. 근거: 상속세 및 증여세법 제67조·제68조, 소득세법 제105조 (2026-12-23 확인)
// kind: 상속 | 증여 | 양도,  opt: { abroad, asset, debt }
export function deadline(kind, date, opt = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return null;
  let [y, m] = date.split('-').map(Number), months, basis;
  if (kind === '상속') [months, basis] = opt.abroad ? [9, '상속개시일이 속하는 달의 말일부터 9개월'] : [6, '상속개시일이 속하는 달의 말일부터 6개월'];
  else if (kind === '증여') [months, basis] = [3, '증여받은 날이 속하는 달의 말일부터 3개월'];
  else if (opt.asset === '해외주식') return { due: null, basis: '해외주식은 예정신고 대상이 아닙니다. 확정신고 일정은 상담 때 안내해 드립니다.' };
  else if (opt.asset === '국내주식') { m = m <= 6 ? 6 : 12; [months, basis] = [2, '양도일이 속하는 반기의 말일부터 2개월']; }
  else if (opt.debt) [months, basis] = [3, '부담부증여의 양도분은 양도일이 속하는 달의 말일부터 3개월'];
  else [months, basis] = [2, '양도일이 속하는 달의 말일부터 2개월'];
  const base = new Date(Date.UTC(y, m + months, 0)).toISOString().slice(0, 10), due = rollover(base);
  return due === base ? { due, basis } : { due, base, basis };
}

// 결산월별 법인 정기 신고 일정(오늘부터 1년, 9건). 근거: 법인세법 제60조·제63조, 지방세법 제103조의23,
// 부가가치세법 제48조·제49조, 소득세법 제164조 (2026-12-26 확인, 법인세법·부가가치세법은 2027-01-01 시행본)
export function corpYear(fy, today) {
  const wrap = n => (n - 1) % 12 + 1;
  // [월, 일(0은 말일), 이름, 설명]
  const RULES = [
    [wrap(fy + 3), 0, '법인세 신고·납부', '결산과 세무조정'],
    [wrap(fy + 4), 0, '법인지방소득세 신고·납부', '지방자치단체에 신고'],
    [wrap(fy + 8), 0, '법인세 중간예납', '사업연도 앞 6개월분'],
    [1, 25, '부가가치세 확정신고', '7~12월분'], [4, 25, '부가가치세 예정신고', '1~3월분'],
    [7, 25, '부가가치세 확정신고', '1~6월분'], [10, 25, '부가가치세 예정신고', '7~9월분'],
    [2, 0, '지급명세서 제출', '이자·배당·기타소득'], [3, 10, '지급명세서 제출', '급여·퇴직금·사업소득'],
  ];
  const y = +today.slice(0, 4);
  return [y - 1, y, y + 1].flatMap(yy => RULES.map(([m, day, name, note]) => {
    const base = new Date(Date.UTC(yy, day ? m - 1 : m, day)).toISOString().slice(0, 10), date = rollover(base);
    return date === base ? { date, name, note } : { date, base, name, note };
  }))
    .filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, RULES.length);
}
