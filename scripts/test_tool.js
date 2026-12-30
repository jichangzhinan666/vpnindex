// 用法：node scripts/test_tool.js dist/tools/index.html（同时测试 dist/index.html 的首页小工具）
// 在 jsdom 里真实操作页面控件，与指令第 6 节写明的期望值比较，并记录网络与存储调用。
const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const file = process.argv[2] || 'dist/tools/index.html';
const calls = []; const errors = [];
const vc = new VirtualConsole(); vc.on('jsdomError', (e) => errors.push(e.message));
const dom = new JSDOM(readFileSync(file, 'utf8'), {
  runScripts: 'dangerously', url: 'http://localhost/tools/', virtualConsole: vc,
  beforeParse(w) {
    w.fetch = () => { calls.push('fetch'); }; w.XMLHttpRequest = function () { calls.push('XHR'); }; w.WebSocket = function () { calls.push('WebSocket'); };
    w.navigator.sendBeacon = () => { calls.push('beacon'); };
    const set = w.Storage.prototype.setItem; w.Storage.prototype.setItem = function (...a) { if (a[0] !== 'vpnindex-check' || !/^\[[\d,]*\]$/.test(a[1])) calls.push('storage ' + a[0]); return set.apply(this, a); };
  },
});
const { document: doc, Event } = dom.window; const $ = (id) => doc.getElementById(id);
const fire = (e) => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
const set = (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; fire(e); };
const box = (name, vals) => { doc.querySelectorAll(`input[name="${name}"]`).forEach((i) => { i.checked = vals.includes(i.value); }); fire(doc.querySelector(`input[name="${name}"]`)); };
const names = (id) => [...$(id).querySelectorAll('.result')].map((r) => r.dataset.brand);
const filter = ({ need = 150, budget = '', pay = [], ai = [], sys = [], cycle = 'month', unknown = false, refund = false, sort = 'month' }) => { set('f-cycle', cycle); set('f-unknown', unknown); box('f-sys', sys); set('f-need', String(need)); set('f-budget', String(budget)); set('f-refund', refund); set('f-sort', sort); box('f-pay', pay); box('f-ai', ai); return names('f-out'); };
const log = []; let fail = 0;
const eq = (label, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++; log.push(`${ok ? '通过' : '未通过'} | ${label} | ${JSON.stringify(got)}${ok ? '' : ` ≠ ${JSON.stringify(want)}`}`); };

const D = JSON.parse($('tool-data').textContent);
eq('品牌总数', D.brands.length, 21);
eq('需要 150 GB', filter({}).length, 21);
eq('付款含微信与 USDT', filter({ need: 1, pay: ['微信', 'USDT'] }).length, 15);
for (const [k, n] of [['ChatGPT', 21], ['Claude', 13], ['Gemini', 12], ['Midjourney', 4]]) eq(`AI 含 ${k}`, filter({ need: 1, ai: [k] }).length, n);
eq('仅看可退款', filter({ refund: true }), ['暮光加速', '隐形人', '灵动云']);
const cheap = filter({ budget: 30, sort: 'unit' }); eq('预算 30 元且 150 GB', cheap.length, 14);
const units = [...$('f-out').querySelectorAll('.price')].map((p) => +p.textContent.match(/约 ¥([\d.]+)\/GB/)[1]);
eq('按单价升序', units, [...units].sort((a, b) => a - b)); log.push(`记录 | 顺序 | ${cheap.join('、')}`);
eq('每家只出现一次', new Set(filter({})).size, 21);
eq('排除定制类套餐', D.brands.some((b) => b.plans.some((p) => /定制|独享|私人|专属|王者|不限时/.test(p.n))), false);
eq('推广链接 rel', [...$('f-out').querySelectorAll('a[href^="http"]')].every((a) => a.rel.includes('sponsored')), true);
const src = JSON.parse(readFileSync('data/brands.json', 'utf8')); eq('推广链接逐字一致', [...$('f-out').querySelectorAll('.result')].every((r) => r.querySelector('a.btn').getAttribute('href') === src.find((b) => b.name === r.dataset.brand).link), true);
filter({ need: 0 }); eq('流量为 0 时提示', $('f-error').textContent.length > 0 && names('f-out').length === 0, true);
eq('超出最大流量', filter({ need: 99999 }).length, 0);
eq('空结果有说明', $('f-out').textContent.includes('没有符合全部条件'), true);
filter({ need: '' }); eq('流量留空时提示', $('f-error').textContent.length > 0, true);
eq('预算为 0', filter({ budget: 0 }).length, 0);
const src0 = JSON.parse(readFileSync('data/brands.json', 'utf8'));
const withHalf = src0.filter((b) => b.plans.some((p) => p.gb >= 150 && p.prices.half != null)).length;
eq('半年付只列有标价的', filter({ cycle: 'half' }).length, withHalf);
eq('半年付包括未写明', filter({ cycle: 'half', unknown: true }).length, 21);
eq('未写明的排在后面并说明', [...$('f-out').querySelectorAll('.result')].slice(withHalf).every((r) => r.textContent.includes('资料没有写半年付价格')), true);
eq('年付显示总价与折合', (() => { filter({ cycle: 'year' }); const r = [...$('f-out').querySelectorAll('.result')].find((x) => x.dataset.brand === '灵猫网络').querySelector('.price').textContent; return r.includes('¥195') && r.includes('折合约 ¥16.25/月'); })(), true);
eq('Linux 客户端', filter({ sys: ['Linux'] }).sort(), src0.filter((b) => b.systems.v.includes('Linux')).map((b) => b.name).sort());
eq('微信包括未写明时含需联系客服的', filter({ pay: ['微信'], unknown: true }).length, 19);
eq('匹配原因', (() => { filter({ budget: 30, pay: ['支付宝'] }); const t = $('f-out').querySelector('.why').textContent; return t.includes('不超过 ¥30') && t.includes('可直接用支付宝'); })(), true);

const row = (k) => [...doc.querySelectorAll(`#c-out tr[data-cycle="${k}"] td`)].map((t) => t.textContent);
set('c-brand', ''); set('c-price', '25'); set('c-gb', '150');
for (const [k, v] of [['month', '¥25'], ['quarter', '¥71.25'], ['half', '¥135'], ['year', '¥255'], ['y2', '¥480'], ['y3', '¥675']]) eq(`示例折扣 ${k}`, row(k)[0], v);
eq('示例年付折合', row('year')[1], '折合约 ¥21.25'); eq('示例折扣已标注', $('c-mode').textContent.includes('示例，非资料规则'), true);
set('c-brand', '大佬云'); eq('大佬云福利版季付未公布', row('quarter')[0], '资料未公布');
set('c-brand', '飞猫云'); eq('飞猫云两年付按资料 7 折', row('y2')[0], '¥420');
set('c-brand', '飞V'); eq('飞V 二年付未公布', row('y2')[0], '资料未公布');
eq('年付总流量', (() => { set('c-brand', '灵动云'); return row('year')[2]; })(), '1200 GB');
set('c-plan', 's0'); eq('年付小包只有一种周期', [doc.querySelectorAll('#c-out tr').length, row('year')[0], row('year')[2]], [1, '¥99', '840 GB']);
set('c-plan', 's1'); eq('流量包没有月价', [doc.querySelectorAll('#c-out tr').length, row('pack')[1], row('pack')[3]], [1, '不适用', '约 ¥1.327/GB']);
set('c-brand', ''); set('c-price', '0'); eq('价格为 0 时提示', $('c-error').textContent.length > 0, true); set('c-price', '25'); set('c-gb', '150');

set('m-1', 'lingdong'); eq('只选一家时提示', [$('m-count').textContent.startsWith('请选两到四家'), $('m-copy').disabled], [true, true]);
set('m-2', 'dalao'); const cell = (k) => [...[...doc.querySelectorAll('#m-out tbody tr')].find((r) => r.querySelector('th').textContent === k).querySelectorAll('td')].map((t) => t.textContent);
eq('对比两家', [...doc.querySelectorAll('#m-out thead th')].map((t) => t.textContent), ['字段', '灵动云', '大佬云']);
eq('缺字段明确标注', cell('起步档年付，一次付清'), ['¥204，折合约 ¥17/月', '资料未公布']);
eq('起步流量不同有提示', $('m-count').textContent.includes('不能直接比'), true);
set('m-3', 'lingdong'); eq('重复选择只算一次', doc.querySelectorAll('#m-out thead th').length, 3);
set('m-3', 'firefly'); set('m-4', 'sogo'); eq('最多四家', doc.querySelectorAll('#m-out thead th').length, 5);

box('l-pay', ['微信', 'USDT']); eq('速查 微信与 USDT', names('l-out').length, 15); box('l-pay', []);
set('l-q', 'firefly'); eq('速查 品牌名搜索', names('l-out'), ['Firefly']); set('l-q', '');
box('l-ai', ['Claude']); box('l-st', ['TikTok']); const both = names('l-out'); eq('速查 Claude 与 TikTok', both.length, src.filter((b) => b.ai.list.includes('Claude') && b.streaming.list.includes('TikTok')).length); box('l-ai', []); box('l-st', []);
eq('检查项数量', doc.querySelectorAll('input[name="k"]').length, 9);
box('k', []); doc.querySelectorAll('input[name="k"]').forEach((i) => { i.checked = true; }); fire(doc.querySelector('input[name="k"]')); eq('全部勾选提示', $('k-count').textContent.startsWith('全部 9 项都已勾选'), true);
eq('勾选只存在本机', dom.window.localStorage.getItem('vpnindex-check'), '[0,1,2,3,4,5,6,7,8]');
doc.querySelectorAll('input[name="k"]').forEach((i) => { i.checked = false; }); fire(doc.querySelector('input[name="k"]')); eq('清空后不留记录', [dom.window.localStorage.length, $('k-count').textContent], [0, '已勾选 0 项，还有 9 项。']);
const at = (hash) => new JSDOM(readFileSync(file, 'utf8'), { runScripts: 'dangerously', url: 'http://localhost/tools/' + hash, virtualConsole: vc }).window.document;
eq('从链接打开对比', [...at('#compare=twilight,flyv').querySelectorAll('#m-out thead th')].map((t) => t.textContent), ['字段', '暮光加速', '飞V']);
eq('链接里有不存在的品牌', at('#compare=nobody,flyv').querySelectorAll('#m-out thead th').length, 0);
const home = new JSDOM(readFileSync('dist/index.html', 'utf8').replace('<script src="/assets/home.js" defer></script>', () => `<script>${readFileSync('tools/home.js', 'utf8')}</script>`), { runScripts: 'dangerously', url: 'http://localhost/', virtualConsole: vc }).window;
const H = (id) => home.document.getElementById(id), hset = (id, v) => { H(id).value = v; H(id).dispatchEvent(new home.Event('input', { bubbles: true })); return [...H('h-out').querySelectorAll('a')].map((a) => a.textContent); };
eq('首页 150 GB', [H('h-out').children.length, H('h-out').querySelector('a').textContent], [5, '唯兔云 普通版']);
eq('首页与比较表顺序一致', [...H('h-out').querySelectorAll('a')].map((a) => a.textContent.split(' ')[0]), [...home.document.querySelectorAll('.cmp tbody th')].slice(0, 5).map((t) => t.textContent));
eq('首页流量为 0', [hset('h-need', '0').length, H('h-count').textContent], [0, '请填写大于 0 的流量。']);
hset('h-need', '150'); eq('首页预算过低', [hset('h-budget', '5').length, H('h-out').textContent.includes('没有符合条件')], [0, true]);
hset('h-budget', ''); hset('h-cycle', 'half'); eq('首页说明缺半年付', H('h-count').textContent.includes('资料没有写半年付价格'), true);
eq('网络与存储调用', calls, []); eq('脚本错误', errors, []);
eq('外部资源', [...doc.querySelectorAll('script[src],img[src],link[href]')].map((e) => e.getAttribute('src') || e.getAttribute('href')).filter((u) => /^(https?:)?\/\//.test(u) && !u.startsWith('https://vpnindex.blog/')), []);

const text = log.join('\n') + '\n'; console.log(text + (fail ? `未通过 ${fail} 项` : `C5 全部通过：${log.length} 项`));
const base = 'reports/tool-test-baseline.txt';
if (process.argv.includes('--write-baseline') && !fail) writeFileSync(base, text);
else if (existsSync(base)) { const same = readFileSync(base, 'utf8') === text; console.log(same ? '与基线相同' : '与基线不同'); if (!same) fail++; }
process.exitCode = fail ? 1 : 0;
