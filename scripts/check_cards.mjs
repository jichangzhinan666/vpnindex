// C17 品牌卡片：推荐理由字数与重复、适用人群、优惠码适用范围、折后价、卡片字段是否齐全
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const json = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8'));
const brands = json('brands'), cards = json('cards'), bad = [], counts = [];
const plain = (s) => s.replace(/\s*\[\[[^\]]+\]\]/g, ''), han = (s) => (plain(s).match(/\p{Script=Han}/gu) || []).length;
const grams = (s) => { const t = plain(s).replace(/[^\p{Script=Han}]/gu, ''), g = new Set(); for (let i = 0; i + 4 <= t.length; i++) g.add(t.slice(i, i + 4)); return g; };
const like = (a, b) => { let n = 0; a.forEach((x) => { if (b.has(x)) n++; }); return n / Math.min(a.size, b.size); };
const cent = (v) => +(Math.round((v + 1e-9) * 100) / 100).toFixed(2);
for (const b of brands) {
  const c = cards[b.slug]; if (!c) { bad.push(`${b.name} 没有卡片文案`); continue; }
  const n = han(c.reason); counts.push(`${b.name} ${n}`);
  if (n < 80 || n > 100) bad.push(`${b.name} 推荐理由 ${n} 个汉字，应为 80–100`);
  if (c.fit.length < 2 || c.care.length < 2) bad.push(`${b.name} 适合或谨慎人群不足两条`);
  for (const s of [c.reason, ...c.fit, ...c.care]) if (/\d/.test(plain(s)) && !/\[\[/.test(s)) bad.push(`${b.name} 数字没有依据：${s.slice(0, 20)}`);
  // 优惠：折扣率、适用套餐、不适用项目都要与资料一致
  const o = c.offer, k = b.coupon, names = b.plans.map((p) => p.name);
  if (`${o.rate * 10}` !== k.discount.v.match(/^(\d)/)[1]) bad.push(`${b.name} 折扣率与资料不符`);
  for (const p of o.plans) { if (!names.includes(p)) bad.push(`${b.name} 没有套餐 ${p}`); const s = p.replace(/^神行·/, '').replace(/（.*$/, '').split(' ')[0], word = k.scope.v; if (!word.includes(s) && !/周期套餐|所有套餐|全部套餐/.test(word)) bad.push(`${b.name} 资料没有写 ${p} 可以用码`); if (k.exclude?.v.split(/[、；]/).includes(p)) bad.push(`${b.name} ${p} 被资料排除`); }
  for (const p of b.plans) if (!p.limited && !o.plans.includes(p.name) && /周期套餐|所有套餐|全部套餐/.test(k.scope.v)) bad.push(`${b.name} 漏掉可用码的 ${p.name}`);
  if (o.plans.length === 1 && o.cycles === 'all') bad.push(`${b.name} 只写明单一套餐，不应推算长周期折扣`);
  if (o.yearly === 'yes' && (k.exclude || !/所有套餐|全部套餐/.test(k.scope.v))) bad.push(`${b.name} 年付小包能否用码没有依据`);
  if (/月付/.test(k.exclude?.v || '') && (o.cycles === 'all' || o.cycles.includes('month'))) bad.push(`${b.name} 资料写明月付不能用码`);
}
const keys = Object.keys(cards), g = keys.map((k) => grams(cards[k].reason)); let top = [0];
for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const v = like(g[i], g[j]); if (v > top[0]) top = [v, keys[i], keys[j]]; if (v > 0.2) bad.push(`推荐理由过于相似：${keys[i]} 与 ${keys[j]} ${(v * 100).toFixed(0)}%`); }
const lists = Object.values(cards).flatMap((c) => [...c.fit, ...c.care].map(plain)), seen = new Set(); let same = 0; lists.forEach((s) => { if (seen.has(s)) same++; seen.add(s); });
// 生成后的页面：21 张卡片字段齐全，折后价与独立计算一致
if (existsSync('dist/brands/index.html')) {
  const d = new JSDOM(readFileSync('dist/brands/index.html', 'utf8')).window.document;
  const need = ['定位', '推荐顺序', '运营时间', '推广关系', '核实日期', '最低月付', '最低年付', '年付折算月价', '优惠前价格', '优惠后价格', '流量重置', '退款', '试用', '线路类型', '节点地区', '协议', 'Windows', 'macOS', 'Android', 'iOS', 'Linux', '路由器', 'Clash Verge Rev', 'FLClash', 'Shadowrocket', 'v2rayN', 'v2rayNG', 'sing-box', 'Hiddify', 'Mihomo', 'Netflix', 'YouTube', 'Disney+', 'TikTok', 'Twitch', 'Spotify', 'X', 'ChatGPT', 'Claude', 'Gemini', '当前优惠码', '优惠比例', '适用套餐', '新老用户限制', '活动有效期'];
  for (const b of brands) {
    const e = d.getElementById(`card-${b.slug}`); if (!e) { bad.push(`品牌库缺卡片 ${b.name}`); continue; }
    const f = new Map([...e.querySelectorAll('dl > div')].map((x) => [x.querySelector('dt').textContent.trim(), x.querySelector('dd').textContent.replace(/\s+/g, ' ').trim()]));
    for (const x of need) if (!f.get(x)) bad.push(`${b.name} 卡片缺字段 ${x}`);
    const m = b.plans.filter((p) => !p.limited).sort((x, y) => x.prices.month - y.prices.month)[0], o = cards[b.slug].offer, can = o.plans.includes(m.name) && (o.cycles === 'all' || o.cycles.includes('month'));
    const y = [...b.plans.filter((p) => !p.limited && p.prices.year).map((p) => p.prices.year), ...b.yearly.map((p) => p.price)].sort((x, z) => x - z)[0];
    if (!f.get('最低月付').includes(`¥${m.prices.month}`)) bad.push(`${b.name} 最低月付不符`);
    if (!f.get('最低年付').includes(`¥${y}`) || !f.get('年付折算月价').includes(`¥${cent(y / 12)}/月`) || !f.get('年付折算月价').includes(`需一次性支付 ¥${y}，非月付套餐`)) bad.push(`${b.name} 年付或折算月价不符`);
    if (can ? !f.get('优惠后价格').includes(`¥${cent(m.prices.month * o.rate)}`) : !/不适用/.test(f.get('优惠后价格'))) bad.push(`${b.name} 折后价不符：${f.get('优惠后价格')}`);
    if (!f.get('当前优惠码').includes(b.coupon.code.v)) bad.push(`${b.name} 优惠码不符`);
    for (const s of ['查看完整品牌档案', '复制优惠码', '加入品牌对比', '查看品牌优惠']) if (!e.textContent.includes(s)) bad.push(`${b.name} 卡片缺按钮 ${s}`);
    if (!e.querySelector(`a[href="${b.link}"][rel="sponsored nofollow noopener"]`)) bad.push(`${b.name} 推广链接或 rel 不符`);
    if (!/品牌声明/.test(f.get('Netflix')) || /已测试/.test([...f.values()].join())) bad.push(`${b.name} 流媒体状态写法不对`);
  }
}
if (same) bad.push(`适用人群有 ${same} 条重复`);
console.log(`推荐理由字数：${counts.join('，')}\n最相似的一对 ${top[1]}/${top[2]} ${(top[0] * 100).toFixed(0)}%`);
console.log(bad.length ? 'C17 未通过\n  ' + bad.join('\n  ') : `C17 通过：${brands.length} 张卡片字段、折后价与适用范围一致`);
process.exitCode = bad.length ? 1 : 0;
