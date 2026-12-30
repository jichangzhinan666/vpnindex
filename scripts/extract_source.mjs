// 用法：node scripts/extract_source.mjs <verified-base.json> <输出目录>
// 从资料库原文抽取字段（保留行号），与手工录入的基础字段逐项核对，生成标准数据。
import { readFileSync, writeFileSync } from 'node:fs';
import { files, lines } from './source_lines.mjs';
import { join } from 'node:path';

const [basePath = 'data/verified-base.json', out = 'data'] = process.argv.slice(2);
const at = (n) => lines[n - 1] ?? '';
const base = JSON.parse(readFileSync(basePath, 'utf8')).brands;

// 排名表：只取名称与推广链接，供 C3 核对
const table = {};
lines.forEach((l, i) => {
  const m = l.match(/^\|\s*(\d{2})\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*(https:\S+)\s*\|/);
  if (m) table[m[2]] = { order: +m[1], link: m[4], line: i + 1 };
});

// 按 “标题 + ======” 切品牌
const heads = [];
for (let n = 1; n < lines.length; n++) if (/^={10,}$/.test(at(n + 1))) heads.push(n);
const blocks = heads.map((h, i) => ({ start: h, end: (heads[i + 1] ?? lines.length + 1) - 1 }))
  .filter((b) => lines.slice(b.start, b.end).some((l) => l.startsWith('- 中文名：')));

const CYCLES = { 月付: 'month', 季付: 'quarter', 半年付: 'half', 年付: 'year', 两年付: 'y2', 二年付: 'y2', 三年付: 'y3' };
const num = (s) => parseFloat(s);
const gbOf = (s) => { const m = s.match(/([\d.]+)\s*(GB|TB)/); return m ? { gb: m[2] === 'TB' ? Math.round(num(m[1]) * 1000) : num(m[1]), text: `${m[1]} ${m[2]}` } : { gb: null, text: null }; };
const pricesOf = (s) => {
  const p = {};
  for (const m of s.matchAll(/(月付|季付|半年付|两年付|二年付|三年付|(?<![半两二三])年付)\s*¥([\d.]+)/g)) p[CYCLES[m[1]]] = num(m[2]);
  return p;
};
const splitName = (s) => { const i = s.indexOf('：'); return [s.slice(0, i), s.slice(i + 1)]; };

const sourceFields = {}, brands = [], diffs = [];
for (const b of blocks) {
  const fields = []; let section = '', parent = null;
  for (let n = b.start + 2; n <= b.end; n++) {
    const l = at(n);
    if (/^-{10,}$/.test(at(n + 1)) && l.trim()) { section = l.trim(); parent = null; continue; }
    let m;
    if ((m = l.match(/^ {2}- (.+)$/))) { fields.push({ section, parent, label: null, value: m[1], line: n }); continue; }
    if ((m = l.match(/^- ([^：:]+)[：:]\s*(.*)$/))) {
      if (!m[2]) parent = m[1]; else parent = null;
      fields.push({ section, parent: null, label: m[1], value: m[2], line: n }); continue;
    }
    if ((m = l.match(/^- (.+)$/))) { parent = null; fields.push({ section, parent: null, label: null, value: m[1], line: n }); }
  }
  const inSec = (p) => fields.filter((f) => f.section.startsWith(p));
  // 第八节先有说明段落、后有字段；取最后一次出现的同名标签即字段
  const get = (p, label) => { const f = inSec(p).filter((x) => x.label === label && x.value).pop(); return f ? { v: f.value, l: f.line } : null; };
  const kids = (p, starts) => inSec(p).filter((x) => x.parent && starts.some((s) => x.parent.startsWith(s)));
  const name = get('一、', '中文名').v.replace(/（[^）]*）$/, '');
  const bs = base.find((x) => x.name === name);
  if (!bs) { diffs.push(`${name}：基础字段中没有该品牌`); continue; }
  sourceFields[name] = fields;

  const plans = kids('三、', ['周期套餐']).map((k) => {
    const [n, rest] = splitName(k.value); const t = gbOf(rest); const prices = pricesOf(rest);
    const m = rest.match(/¥([\d.]+)\/月/); if (m && prices.month == null) prices.month = num(m[1]);
    return { name: n, gb: t.gb, traffic: t.text, prices, line: k.line, limited: /限时开放/.test(rest) };
  });
  // 飞V：季付以上的价格写在“长周期”下，按套餐名合并
  const longKids = kids('三、', ['长周期']);
  for (const k of longKids) {
    const p = plans.find((x) => k.value.startsWith(x.name + '：'));
    if (p) { Object.assign(p.prices, pricesOf(k.value)); p.priceLine = k.line; }
  }
  const discounts = {};
  for (const k of longKids) {
    if (plans.some((x) => k.value.startsWith(x.name + '：'))) continue;
    for (const m of k.value.matchAll(/(季付|半年付|两年付|二年付|三年付|(?<![半两二三])年付)\s*([\d.]+)\s*折/g)) { const v = num(m[2]); discounts[CYCLES[m[1]]] = { v: v >= 10 ? v / 100 : v / 10, l: k.line }; }
    const pct = k.value.match(/^(季付|半年付|年付)约为月付总价的\s*([\d.]+)%/); if (pct) discounts[CYCLES[pct[1]]] = { v: num(pct[2]) / 100, l: k.line, approx: true };
  }
  const other = (starts) => kids('三、', starts).map((k) => {
    const [n, rest] = splitName(k.value); const t = gbOf(rest.split('¥')[0]); const pr = rest.match(/¥([\d.]+)(\/[年月])?/);
    return { name: n, gb: t.gb, traffic: t.text, price: pr ? num(pr[1]) : null, raw: rest, line: k.line };
  });

  const listOf = (f) => (f ? f.v.replace(/\s*等$/, '').split('、').map((s) => s.trim()) : []);
  const checkedLine = Array.from({ length: 10 }, (_, i) => b.start + i).find((n) => at(n).startsWith('资料核实：'));
  const introLine = b.start + 3;
  const regionKids = kids('二、', ['各地区线路类型']);
  const lineKids = kids('二、', ['线路类型（按套餐档位）']);
  const joined = (ks) => (ks.length ? { v: ks.map((k) => k.value).join('；'), l: ks[0].line, l2: ks[ks.length - 1].line } : null);
  const regions = get('二、', '节点地区');
  const nodes = regions.v.match(/(\d+\+?)\s*个?节点$/) || regions.v.match(/(\d+\+?)\s*个节点/);
  const payRaw = get('八、', '付款方式');
  // 付款方式：带“需联系客服”的不算直接支持
  const direct = [], contact = [];
  for (const seg of payRaw.v.replace(/（[^）]*）/g, '').split('；')) for (const w of ['支付宝', '微信', 'USDT']) if (seg.includes(w)) (/需(联系|先)/.test(seg) ? contact : direct).push(w);

  const brand = {
    name, slug: bs.slug, en: (get('一、', '英文名') ?? get('一、', '英文品牌')), alias: get('一、', '别名'),
    founded: get('一、', '成立时间'), introLine,
    link: get('一、', '推广链接').v, linkLine: get('一、', '推广链接').l, tableLine: table[name]?.line ?? null,
    checked: { v: at(checkedLine).match(/(\d{4}-\d{2}-\d{2}) 核对/)[1], l: checkedLine }, updated: { v: at(checkedLine).match(/更新日期：(\S+)/)[1], l: checkedLine },
    nodes: { v: nodes ? nodes[1] : null, l: regions.l }, regions,
    regionNodes: get('二、', '各地区节点数') ?? joined(regionKids),
    lineType: get('二、', '线路类型') ?? joined(lineKids) ?? joined(regionKids),
    protocol: get('二、', '协议') ?? (get('二、', '线路特点')), rate: get('二、', '倍率'),
    plans, yearly: other(['年付小包', '年付轻量版']), packs: other(['不限时流量包']), custom: other(['独享']),
    discounts, noHalf: longKids.find((k) => k.value.includes('没有半年付'))?.line ?? null,
    rules: inSec('四、').filter((f) => f.line).map((f) => ({ v: f.label ? `${f.label}：${f.value}` : f.value, l: f.line })),
    devices: get('五、', '设备数'), systems: get('五、', '支持系统'), thirdParty: get('五、', '第三方客户端'), subscription: get('五、', '订阅链接获取'),
    streaming: { list: listOf(get('六、', '流媒体')), ...get('六、', '流媒体') }, ai: { list: listOf(get('六、', 'AI 工具')), ...get('六、', 'AI 工具') }, mediaNote: get('六、', '说明'),
    coupon: { code: get('七、', '优惠码'), discount: get('七、', '折扣'), scope: get('七、', '适用套餐'), exclude: get('七、', '不适用'), limit: get('七、', '使用限制') },
    support: get('八、', '客服渠道'), supportTime: get('八、', '客服时间'),
    payments: { direct, contact, ...payRaw },
    refund: { level: bs.refund, ...get('八、', '退款') }, trial: { level: bs.trial, ...get('八、', '试用') },
    antiFraud: inSec('八、').filter((f) => f.label === '防骗提醒').map((f) => ({ v: f.value, l: f.line })),
    fit: fields.filter((f) => f.label === '适合谁' || (f.label === '适合人群' && !fields.some((x) => x.label === '适合谁'))).map((f) => ({ v: f.value, l: f.line }))[0],
    notFit: fields.filter((f) => f.label === '不太适合谁').map((f) => ({ v: f.value, l: f.line }))[0],
  };
  brands.push(brand);

  // 与手工录入逐项核对
  const eq = (k, a, c) => { if (JSON.stringify(a) !== JSON.stringify(c)) diffs.push(`${name} ${k}：抽取 ${JSON.stringify(a)} ≠ 录入 ${JSON.stringify(c)}`); };
  eq('推广链接', brand.link, bs.link); eq('付款（直接）', direct, bs.pay); eq('付款（需联系）', contact, bs.payContact);
  eq('AI', brand.ai.list, bs.ai); eq('套餐', plans.map((p) => `${p.name}|${p.gb}|${p.prices.month}`), bs.plans);
  for (const k of ['founded', 'regions', 'regionNodes', 'lineType', 'protocol', 'rate', 'devices', 'systems', 'support', 'fit', 'notFit']) if (!brand[k] && !bs.missing?.includes(k)) diffs.push(`${name} ${k}：未抽取到`);
  for (const k of ['payments', 'refund', 'trial', 'ai', 'streaming']) if (!brand[k].l) diffs.push(`${name} ${k}：未抽取到`);
}
if (brands.length !== base.length) diffs.push(`品牌数 ${brands.length} ≠ ${base.length}`);

const cnt = (f) => brands.filter(f).length;
const has = (...w) => (b) => w.every((x) => b.payments.direct.includes(x));
const cheapest = (b, need) => b.plans.filter((p) => p.gb >= need).sort((x, y) => x.prices.month - y.prices.month)[0];
const stats = {
  brands: brands.length, need150: cnt((b) => cheapest(b, 150)), under30: cnt((b) => cheapest(b, 150)?.prices.month <= 30), over30: cnt((b) => cheapest(b, 150)?.prices.month > 30),
  alipay: cnt(has('支付宝')), wechat: cnt(has('微信')), usdt: cnt(has('USDT')), wechatUsdt: cnt(has('微信', 'USDT')),
  refundYes: cnt((b) => b.refund.level === 'yes'), refundNo: cnt((b) => b.refund.level === 'no'), refundPartial: cnt((b) => b.refund.level === 'partial'), refundAsk: cnt((b) => b.refund.level === 'ask'),
  trialNone: cnt((b) => b.trial.level === 'none'), trialAsk: cnt((b) => b.trial.level === 'ask'), trialUnknown: cnt((b) => b.trial.level === 'unknown'),
  chatgpt: cnt((b) => b.ai.list.includes('ChatGPT')), claude: cnt((b) => b.ai.list.includes('Claude')), gemini: cnt((b) => b.ai.list.includes('Gemini')), midjourney: cnt((b) => b.ai.list.includes('Midjourney')),
  netflix: cnt((b) => b.streaming.list.includes('Netflix')), disney: cnt((b) => b.streaming.list.includes('Disney+')), tiktok: cnt((b) => b.streaming.list.includes('TikTok')),
  tools: 4, snapshots: 6,
};
const w = (f, d) => writeFileSync(join(out, f), JSON.stringify(d, null, 2) + '\n');
w('source-fields.json', sourceFields); w('brands.json', brands); w('stats.json', stats);

const csv = (v) => `"${String(v ?? '资料未公布').replace(/"/g, '""')}"`;
const rows = [['机场', '成立时间', '节点数', '线路', '入门套餐', '月付价', '流量 GB', '付款方式', '退款', '试用', 'AI 工具', '流媒体', '优惠码', '核对日期', '推广链接']];
for (const b of brands) { const p = b.plans.filter((x) => !x.limited).sort((x, y) => x.prices.month - y.prices.month)[0]; rows.push([b.name, b.founded?.v, b.nodes.v, b.lineType?.v, p.name, p.prices.month, p.gb, b.payments.v, b.refund.v, b.trial.v, b.ai.v, b.streaming.v, b.coupon.code?.v, b.checked.v, b.link]); }
writeFileSync('reports/01-整合表.csv', '\uFEFF' + rows.map((r) => r.map(csv).join(',')).join('\r\n') + '\r\n');
writeFileSync('reports/抽取报告.md', `# 抽取报告\n\n资料：${files.join('、')}\n\n品牌 ${brands.length} 家，字段 ${Object.values(sourceFields).flat().length} 条。\n\n${diffs.length ? diffs.map((d) => `- ${d}`).join('\n') : '脚本抽取与手工录入：无差异'}\n`);
console.log(diffs.length ? diffs.join('\n') : `C2 无差异：${brands.length} 家，${Object.values(sourceFields).flat().length} 条字段`);
console.log(JSON.stringify(stats));
process.exitCode = diffs.length ? 1 : 0;
