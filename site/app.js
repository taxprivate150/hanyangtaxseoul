import { kstToday, daysLeft, prepare, select, calendar, deadline, corpYear } from './logic.js';

// 접수 프로그램(접수/설치방법.md)의 /exec 주소를 넣는다. 비어 있으면 신청 내용을 문자로 보내도록 안내한다.
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbwkjnKkMZWVEyH4-tNhmJT6nVZJ9pB7NiAI2HfheV-DKV6nqE17SvcLIJLZcSQRRMaF/exec';
const PAGE = 30;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
const today = kstToday();
document.querySelectorAll('.on').forEach(e => { e.hidden = !ENDPOINT; });
if (!ENDPOINT) $('send').textContent = '문자로 신청하기';
let items = [], demo = true, date = '', picked = '', shown = PAGE;

const row = p => {
  const n = p.due ? daysLeft(p.due, today) : null;
  const d = n === null ? '<div class="dday ask">기한 확인</div>'
    : `<div class="dday ${n <= 7 ? 'hot' : ''}">${n === 0 ? '오늘' : 'D-' + n}<small>${md(p.due)}</small></div>`;
  const link = /^https?:\/\//.test(p.url ?? '') ? `<a class="go" href="${esc(p.url)}" target="_blank" rel="noopener">공고 원문</a>` : `<span class="go note">${demo ? '예시 공고' : ''}</span>`;
  return `<li>${d}<div><h3>${esc(p.title)}</h3><p>${[p.org, p.region === '원문 확인' ? '지역 원문 확인' : p.region, p.field, p.target].filter(Boolean).map(esc).join(' · ')}</p></div>${link}</li>`;
};

function drawAll() {
  const f = { q: $('f-q').value, region: $('f-region').value, field: $('f-field').value, source: $('f-source').value, date };
  const hit = select(items, f);
  $('count').textContent = `${date ? md(date) + ' 마감 ' : ''}공고 ${hit.length.toLocaleString()}건`;
  $('reset').hidden = !Object.values(f).some(Boolean);
  $('all').innerHTML = hit.slice(0, shown).map(row).join('') || '<li style="display:block">조건에 맞는 공고가 없습니다. 지역이나 분야를 넓혀 보세요.</li>';
  $('more').hidden = hit.length <= shown;
}
const refilter = () => { shown = PAGE; drawAll(); };

function drawCalendar() {
  $('cal').innerHTML = [...'월화수목금토일'].map(d => `<span>${d}</span>`).join('') + calendar(items, today).map(c =>
    `<button type="button" data-d="${c.date}" ${c.n ? '' : 'disabled'} class="${c.n > 1 ? 'n2' : c.n ? 'n1' : ''} ${c.past ? 'past' : ''} ${c.date === today ? 'now' : ''}" aria-pressed="${c.date === picked}" aria-label="${md(c.date)} 마감 ${c.n}건">${+c.date.slice(8) === 1 ? +c.date.slice(5, 7) + '/1' : +c.date.slice(8)}${c.n ? `<b>${c.n}건</b>` : ''}</button>`).join('');
}

// 달력에서 고른 날짜의 공고를 옆에 보여준다. 고르지 않았으면 마감이 가까운 순서대로 5건
function drawSoon() {
  const hit = picked ? select(items, { date: picked }) : select(items, {}).slice(0, 5);
  $('soonhead').textContent = picked ? `${md(picked)}에 마감하는 공고 ${hit.length}건` : '마감이 가까운 공고';
  $('soon').innerHTML = hit.slice(0, 5).map(row).join('') || '<li style="display:block">표시할 공고가 없습니다.</li>';
  if (hit.length > 5) $('soon').insertAdjacentHTML('beforeend', `<li style="display:block"><button type="button" class="btn sub" id="dayall">${hit.length}건 모두 보기</button></li>`);
}

function route() {
  let h = location.hash.slice(1) || 'home';
  if (h === 'support' && demo) h = 'home';                       // 실제 공고가 없으면 지원사업 화면을 열지 않는다
  const support = h === 'support', privacy = h === 'privacy';
  // 지원사업 화면은 정보만 보여주므로 상담 신청과 질문을 함께 띄우지 않는다
  $('v-support').hidden = !support; $('privacy').hidden = !privacy;
  for (const id of ['v-home', 'contact', 'faq']) $(id).hidden = support || privacy;
  document.querySelectorAll('.top nav a').forEach(a => a.hash === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (h === 'home' || support || privacy) scrollTo(0, 0); else $(h)?.scrollIntoView();
  overlay(); quick();
}

// 휴대전화 아래쪽 전화·상담 버튼: 같은 버튼이나 상담 양식이 화면에 보이는 동안에는 숨긴다
const seen = new Set();
function quick() { $('quick').hidden = seen.size > 0 || $('v-home').hidden; }
const watch = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); quick(); });
[document.querySelector('.hero .acts'), $('contact')].forEach(e => watch.observe(e));

const options = (id, name, list) => $(id).innerHTML = `<option value="">${name}</option>` + [...new Set(list)].filter(Boolean).sort().map(v => `<option>${esc(v)}</option>`).join('');

// 상담 분야별 질문. [종류, 이름, 선택지 또는 예시]  one: 하나 선택, many: 여러 개 선택
const SALES = ['매출 없음', '1억 원 미만', '1억~5억 원', '5억~10억 원', '10억~50억 원', '50억 원 이상'];
const STAFF = ['없음', '1~4명', '5~9명', '10~29명', '30명 이상'];
const SIZE = ['5억 원 미만', '5억~10억 원', '10억~30억 원', '30억~50억 원', '50억 원 이상', '잘 모르겠음'];
const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}월`);
const STATE = ['one', '현재 기장 상태', ['처음 맡깁니다', '세무대리인을 바꾸려 합니다', '직접 신고해 왔습니다']];
const TOPICS = [
  ['개인 기장', '세무대리', [['one', '사업 상태', ['운영 중', '창업 예정']], ['text', '상호', '예: ○○상사'], ['text', '업종', '예: 음식점, 온라인 쇼핑몰'], ['select', '연 매출 규모', SALES], ['select', '직원 수', STAFF], STATE]],
  ['법인 기장', '세무대리', [['text', '법인명', '예: ○○ 주식회사'], ['text', '업종', '예: 전자부품 제조'], ['select', '결산월', MONTHS], ['select', '연 매출 규모', SALES], ['select', '직원 수', STAFF], STATE]],
  ['법인설립', '준비, 사업자등록', [['one', '진행 단계', ['알아보는 중', '설립 준비 중', '등기를 마침']], ['one', '현재 사업', ['없음', '개인사업자', '다른 법인 운영']], ['text', '업종', '예: 온라인 쇼핑몰, 소프트웨어 개발'], ['text', '본점 예정 지역', '예: 서울 광진구'], ['select', '예상 자본금', ['1천만 원 미만', '1천만~5천만 원', '5천만~1억 원', '1억 원 이상', '아직 모르겠음']], ['one', '주주 구성', ['1인', '2인 이상', '미정']]]],
  ['세무 자문', '사전 검토', [['one', '의뢰인 구분', ['법인', '개인사업자', '개인']], ['many', '자문 주제', ['가지급금', '임원 급여·배당', '가업승계', '기타']], ['one', '검토 시점', ['진행하기 전', '이미 진행함']]]],
  ['공익법인', '기장, 공시', [['one', '법인 형태', ['재단법인', '사단법인', '종교단체', '학교·의료', '기타']], ['select', '결산월', MONTHS], ['select', '총자산 규모', SIZE], ['many', '필요한 업무', ['기장', '결산 공시', '출연재산 보고', '설립 전 검토', '기타']]]],
  ['세무조사', '대응, 소명', [['one', '의뢰인 구분', ['법인', '개인사업자', '개인']], ['one', '진행 단계', ['조사 전', '조사 진행 중', '결과 통지 받음']], ['one', '통지서', ['받았습니다', '아직 받지 않았습니다']], ['date', '통지서 받은 날'], ['one', '조사 기관', ['세무서', '지방국세청', '모름']], ['many', '대상 세목', ['법인세', '종합소득세', '부가가치세', '상속세', '증여세', '양도소득세', '자금출처', '잘 모르겠음']]]],
  ['상속세', '신고', [['date', '상속개시일 (사망일)'], ['one', '고인 또는 상속인의 해외 거주', ['없음', '있음']], ['one', '배우자', ['있음', '없음']], ['select', '자녀 수', ['없음', '1명', '2명', '3명', '4명 이상']], ['many', '상속재산 종류', ['주택', '토지·상가', '예금·보험', '주식', '사업체', '해외 재산', '채무']], ['select', '상속재산 대략 규모', SIZE], ['one', '최근 10년 내 사전 증여', ['있음', '없음', '모름']]]],
  ['증여세', '신고', [['one', '진행 단계', ['이미 증여했습니다', '증여할 예정입니다', '검토 중입니다']], ['date', '증여일 (예정일)'], ['select', '누가 누구에게', ['부모 → 자녀', '조부모 → 손자녀', '배우자 간', '자녀 → 부모', '형제자매·기타 친족', '그 밖의 관계']], ['many', '증여재산 종류', ['현금', '주택', '토지·상가', '주식', '기타']], ['select', '증여재산 대략 규모', ['5천만 원 미만', '5천만~1억 원', '1억~5억 원', '5억~10억 원', '10억 원 이상', '잘 모르겠음']], ['one', '같은 분께 10년 내 받은 증여', ['있음', '없음']], ['one', '대출·전세보증금 함께 넘김 (부담부증여)', ['예', '아니오']]]],
  ['양도소득세', '신고', [['one', '진행 단계', ['잔금까지 끝났습니다', '계약만 했습니다', '검토 중입니다']], ['one', '양도 자산', ['주택', '분양권·입주권', '토지', '상가·건물', '국내주식', '해외주식']], ['date', '양도일 (잔금일, 예정일)'], ['text', '취득 시기', '예: 2015년 3월'], ['text', '양도가액 (파는 금액)', '예: 12억 원'], ['text', '취득가액 (산 금액)', '예: 7억 원, 상속받음'], ['select', '세대 기준 보유 주택 수', ['해당 없음', '1채', '2채', '3채 이상']], ['one', '해당 주택 실제 거주', ['2년 이상', '2년 미만', '안 함']]]],
];
const pills = (type, name, list, checked) => `<div class="pick">${list.map(v => `<label><input type="${type}" name="${name}" value="${v}" ${v === checked ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>`;
const field = (t, [kind, name, arg]) => {
  const n = `${t}:${name}`;
  if (kind === 'one') return `<fieldset><legend>${name}</legend>${pills('radio', n, arg)}</fieldset>`;
  if (kind === 'many') return `<fieldset class="full"><legend>${name} <small class="opt">해당하는 것 모두</small></legend>${pills('checkbox', n, arg)}</fieldset>`;
  if (kind === 'select') return `<label>${name}<select name="${n}"><option value="">선택해 주세요</option>${arg.map(v => `<option>${v}</option>`).join('')}</select></label>`;
  return `<label>${name}<input type="${kind}" name="${n}" ${kind === 'date' ? 'max="2034-12-31"' : `placeholder="${arg}"`}></label>`;
};
$('topics').innerHTML = TOPICS.map(([t, sub], i) => `<label><input type="radio" id="t-${i}" name="상담 분야" value="${t}"><strong>${t}</strong><small>${sub}</small></label>`).join('');
$('panels').innerHTML = TOPICS.map(([t, , fs]) => `<fieldset class="panel" data-panel="${t}" disabled hidden>${fs.map(f => field(t, f)).join('')}${/세$/.test(t) ? '<p class="due full" role="status" hidden></p>' : ''}</fieldset>`).join('');
$('how').outerHTML = pills('radio', '희망 상담 방법', ['전화', '문자·카톡', '사무실 방문'], '전화');

function showPanel() {
  const t = document.querySelector('#topics :checked')?.value;
  $('pickfirst').hidden = !!t;
  document.querySelectorAll('.panel').forEach(p => { p.hidden = p.disabled = p.dataset.panel !== t; });
}
function showDue() {
  const p = document.querySelector('.panel:not([hidden])'), box = p?.querySelector('.due');
  if (!box) return;
  const t = p.dataset.panel, v = n => new FormData($('ask')).get(`${t}:${n}`);
  const r = deadline(t.slice(0, 2), p.querySelector('[type=date]').value, { abroad: v('고인 또는 상속인의 해외 거주') === '있음', asset: v('양도 자산') });
  box.hidden = !r; if (!r) return;
  const n = r.due && daysLeft(r.due, today);
  const debt = t === '증여세' && v('대출·전세보증금 함께 넘김 (부담부증여)') === '예' ? ' 증여자의 양도소득세 신고도 필요할 수 있습니다.' : '';
  box.innerHTML = r.due ? `<strong>신고기한 ${r.due.slice(0, 4)}년 ${md(r.due)}</strong> ${n < 0 ? '기한이 지났습니다. 먼저 전화해 주세요.' : n === 0 ? '오늘까지입니다.' : `${n}일 남았습니다.`}<br><small>${r.basis}${r.base ? `인 ${md(r.base)}이 휴일이라 다음 평일까지` : ''}입니다. 참고용이며 상담 때 다시 확인해 드립니다.${debt}</small>` : r.basis;
}
$('ask').addEventListener('change', () => { showPanel(); showDue(); });

$('f-q').addEventListener('input', refilter);
for (const id of ['f-region', 'f-field', 'f-source']) $(id).addEventListener('change', refilter);
$('more').addEventListener('click', () => { shown += PAGE; drawAll(); });
$('reset').addEventListener('click', () => { date = ''; for (const id of ['f-q', 'f-region', 'f-field', 'f-source']) $(id).value = ''; refilter(); });
$('cal').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  picked = picked === b.dataset.d ? '' : b.dataset.d;
  $('cal').querySelectorAll('[data-d]').forEach(x => x.setAttribute('aria-pressed', x.dataset.d === picked));
  drawSoon();
});
$('soon').addEventListener('click', e => { if (e.target.id === 'dayall') { $('reset').click(); date = picked; refilter(); location.hash = 'support'; } });
document.querySelectorAll('[data-topic]').forEach(a => a.addEventListener('click', () => {
  document.querySelectorAll('#topics input').forEach(x => { x.checked = x.value === a.dataset.topic; });
  showPanel(); showDue();
}));
const head = document.querySelector('.top');
const overlay = () => head.classList.toggle('over', !$('v-home').hidden && scrollY < 40);
addEventListener('scroll', overlay, { passive: true });

// 신고기한 화면: 법인 정기 신고와 상속·증여·양도를 같은 모양의 목록으로 보여 준다
const wd = d => '일월화수목금토'[new Date(d + 'T00:00:00Z').getUTCDay()];
const left = d => { const n = daysLeft(d, today); return n < 0 ? '지남' : n === 0 ? '오늘' : `${n}일`; };
const dueRow = ({ date, base, name, note }, i) => `<li${i ? '' : ' class="on"'}><time datetime="${date}">${date.replaceAll('-', '.')} <span>${wd(date)}</span></time><p><strong>${name}</strong><span>${note}${base ? ` · 원래 ${md(base)}` : ''}</span></p><b>${left(date)}</b></li>`;
$('fy').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}"${i === 11 ? ' selected' : ''}>${m}</option>`).join('');
function drawYear() {
  const list = corpYear(+$('fy').value, today), n = daysLeft(list[0].date, today);
  $('next').innerHTML = `<strong>${n || '오늘'}${n ? '<small>일</small>' : ''}</strong><span>${list[0].name}${n ? '까지 남았습니다' : ' 마감일입니다'}</span>`;
  $('year').innerHTML = list.map(dueRow).join('');
}
$('fy').addEventListener('change', drawYear); drawYear();
const ONE = [['양도소득세', '부동산 등', '양도', {}], ['증여세', '증여받은 분이 신고', '증여', {}], ['상속세', '상속인 등이 신고', '상속', {}], ['상속세', '외국에 주소를 둔 경우', '상속', { abroad: true }]];
function drawOne() {
  const base = $('r-date').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(base) || base < '1950') return;
  $('rail').innerHTML = ONE.map(([name, note, kind, opt]) => { const r = deadline(kind, base, opt); return { name, note, date: r.due, base: r.base }; }).map(dueRow).join('');
}
$('r-date').value = today; $('r-date').addEventListener('input', drawOne); drawOne();
const tabs = [...document.querySelectorAll('[role=tab]')];
const openTab = t => tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; });
tabs.forEach((t, i) => {
  t.addEventListener('click', () => openTab(t));
  t.addEventListener('keydown', e => { if (/^Arrow(Left|Right)$/.test(e.key)) { const n = tabs[1 - i]; openTab(n); n.focus(); } });
});
addEventListener('hashchange', route);

let message = '';
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(message); $('copy').textContent = '복사했습니다'; }
  catch { $('done').textContent = '복사하지 못했습니다. 02-454-8288로 전화해 주세요.'; }
});
// 신청 내용을 문자로 보낼 수 있게 정리한다. 온라인 접수가 꺼져 있거나 전송에 실패했을 때 쓴다
function bySms(data) {
  const lines = [...new Set(data.keys())].filter(k => k !== 'website').map(k => `${k}: ${data.getAll(k).join(', ')}`);
  message = ['[홈페이지 상담 신청]', ...lines].join('\n');
  $('smsgo').href = 'sms:01044800335?&body=' + encodeURIComponent(message);
  $('sms').hidden = false; $('smsgo').focus();
}
// 정리한 뒤 내용을 고치면 이전 문자를 보내지 않도록 다시 정리하게 한다
$('ask').addEventListener('input', () => { $('sms').hidden = true; $('done').textContent = ''; $('copy').textContent = '내용 복사'; });
$('ask').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, data = new FormData(), tel = $('a-tel').value.replace(/\D/g, '');
  // 질문 이름 앞의 분야 구분을 떼고, 빈 칸은 보내지 않는다
  for (const [k, v] of new FormData(f)) if (v) data.append(k.replace(/^.*?:/, ''), v);
  $('done').textContent = ''; $('sms').hidden = true;
  const text = [...data.values()].join(' ');
  const bad = !data.get('상담 분야') ? ['어떤 업무인지 골라 주세요.', $('t-0')]
    : /\d{6}\s*-?\s*[1-8]\d{6}/.test(text) ? ['주민등록번호로 보이는 숫자를 지워 주세요.', $('a-text')]
    : !$('a-name').value.trim() ? ['성함을 적어 주세요.', $('a-name')]
    : tel.length < 9 || tel.length > 11 ? ['연락처를 확인해 주세요.', $('a-tel')]
    : !$('a-ok').checked ? ['개인정보 수집·이용에 동의해 주세요.', $('a-ok')] : ENDPOINT && !$('a-abroad').checked ? ['개인정보 국외 이전에 동의해 주세요.', $('a-abroad')] : null;
  $('err').textContent = bad?.[0] ?? '';
  if (bad) return bad[1].focus();
  if (!ENDPOINT) {
    bySms(data); $('done').textContent = '신청 내용을 정리했습니다. 문자로 보내 주시면 접수됩니다.';
    return;
  }
  const btn = f.querySelector('.btn'); btn.disabled = true;
  try {
    // 여러 개 고른 항목도 모두 전달되도록 주소 형식으로 보낸다
    const r = await fetch(ENDPOINT, { method: 'POST', body: new URLSearchParams(data) });
    if (!r.ok || !(await r.json()).ok) throw 0;
    f.reset(); showPanel(); $('done').textContent = '접수되었습니다. 내용을 확인하고 연락드리겠습니다.';
  } catch { bySms(data); $('err').textContent = '전송하지 못했습니다. 아래 버튼을 눌러 문자로 보내시거나 02-454-8288로 전화해 주세요.'; }
  btn.disabled = false;
});

try {
  const r = await fetch('data/programs.json', { cache: 'no-cache' });
  if (!r.ok) throw 0;
  const d = await r.json();
  demo = d.demo; items = demo ? [] : prepare(d.items, today);
  document.querySelectorAll('.prg').forEach(e => { e.hidden = demo; });
  const times = Object.values(d.sources ?? {}).map(s => s.at).filter(Boolean).sort();
  const when = times[0] && new Date(times[0]).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });
  $('fresh').textContent = demo ? '아래 공고는 화면 확인용 예시이며 실제 공고가 아닙니다.' : `마지막 수집: ${when ?? '확인 필요'}`;
  $('calnote').textContent = demo ? '화면 확인용 예시 공고입니다. 색이 있는 날짜를 눌러 보세요.' : '색이 있는 날짜를 누르면 그날 마감하는 공고가 나옵니다.';
} catch { $('fresh').textContent = $('calnote').textContent = '공고를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.'; }
options('f-region', '전체 지역', items.map(p => p.region).filter(r => r !== '전국' && r !== '원문 확인'));
options('f-field', '전체 분야', items.map(p => p.field));
options('f-source', '전체 출처', items.map(p => p.source));
drawCalendar(); drawSoon(); drawAll(); route();
