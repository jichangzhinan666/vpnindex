// 品牌卡片的数据模型：把 brands.json 的资料与 cards.json 的文案合成卡片字段。
// 每个字段都带 src，供 trace_facts.mjs 核对。只计算，不补资料；没有写明的统一写“待确认”或“资料未公布”。
// 套餐名里的括号改成空格，避免页面上出现两层括号
const label = (n) => n.replace(/（([^）]+)）/, ' $1');
const cent = (v) => String(+(Math.round((v + 1e-9) * 100) / 100).toFixed(2));
export const APPS = ['Netflix', 'YouTube', 'Disney+', 'TikTok', 'Twitch', 'Spotify', 'X', 'ChatGPT', 'Claude', 'Gemini'];
export const CLIENTS = ['Clash Verge Rev', 'FLClash', 'Shadowrocket', 'v2rayN', 'v2rayNG', 'sing-box', 'Hiddify', 'Mihomo'];
const SYSTEMS = ['Windows', 'macOS', 'Android', 'iOS', 'Linux', '路由器'];
const CYCLE = [['month', '月付'], ['quarter', '季付'], ['half', '半年付'], ['year', '年付']];

export function cardModel(b, c) {
  const L = (f) => (f?.l ? `L${f.l}${f.l2 ? `-${f.l2}` : ''}` : ''), o = c.offer, k = b.coupon, dsrc = L(k.discount);
  const covers = (name, cycle) => o.plans.includes(name) && (o.cycles === 'all' || o.cycles.includes(cycle));
  const p = b.plans.filter((x) => !x.limited).sort((x, y) => x.prices.month - y.prices.month)[0];
  const psrc = `L${p.line}${p.priceLine ? `; L${p.priceLine}` : ''}`;
  const yearly = [...b.plans.filter((x) => !x.limited && x.prices.year).map((x) => ({ name: x.name, gb: x.gb, price: x.prices.year, line: x.priceLine || x.line, small: false })), ...b.yearly.map((x) => ({ name: x.name, gb: x.gb, price: x.price, line: x.line, small: true }))].sort((x, y) => x.price - y.price)[0];
  const month = { name: label(p.name), gb: p.gb, traffic: p.traffic, price: p.prices.month, src: psrc };
  const after = covers(p.name, 'month')
    ? { text: `¥${cent(p.prices.month * o.rate)}（${label(p.name).replace(/([\x21-\x7e])$/, '$1 ')}月付，用码 ${k.code.v}）`, short: `¥${cent(p.prices.month * o.rate)}`, src: `${psrc}; ${dsrc}; ${L(k.code)}; =${p.prices.month}*${o.rate}` }
    : { text: `月付不适用优惠码，仍为 ¥${p.prices.month}；季付用码后约 ¥${cent(p.prices.quarter * o.rate)}（原价 ¥${p.prices.quarter}）`, short: `月付不适用`, src: `${psrc}; ${dsrc}; ${L(k.exclude)}; =${p.prices.quarter}*${o.rate}` };
  const year = yearly && {
    ...yearly, name: label(yearly.name), src: `L${yearly.line}; =${yearly.price}/12`, per: cent(yearly.price / 12),
    after: { no: `不适用，仍按 ¥${yearly.price} 支付`, ask: '资料没有写明能否使用，先问客服，这里不作计算', yes: `可以使用，约 ¥${cent(yearly.price * o.rate)}（一次付清）` }[o.yearly],
    afterSrc: o.yearly === 'yes' ? `L${yearly.line}; ${dsrc}; =${yearly.price}*${o.rate}` : `L${yearly.line}`,
  };
  const reset = b.rules.find((r) => /重置|刷新/.test(r.v) && !/重置包/.test(r.v));
  const limit = !k.limit ? { v: '资料未写明是否限新用户' } : /新/.test(k.limit.v) ? k.limit : { v: `${k.limit.v}；资料未写明是否限新用户`, l: k.limit.l };
  // 优惠前后对照：只列资料写明可用的套餐与周期
  const cycles = CYCLE.filter(([key]) => (o.cycles === 'all' || o.cycles.includes(key)) && b.plans.some((x) => o.plans.includes(x.name) && x.prices[key]));
  const rows = b.plans.filter((x) => o.plans.includes(x.name)).map((x) => ({
    name: x.name, traffic: x.traffic, cells: cycles.map(([key]) => (x.prices[key] ? { before: x.prices[key], after: cent(x.prices[key] * o.rate) } : null)),
    src: [`L${x.line}`, x.priceLine && `L${x.priceLine}`, dsrc, ...cycles.filter(([key]) => x.prices[key]).map(([key]) => `=${x.prices[key]}*${o.rate}`)].filter(Boolean).join('; '),
  }));
  const systems = SYSTEMS.map((n) => {
    if (c.systems?.[n]) return { n, v: c.systems[n].v, src: `L${c.systems[n].l}`, ok: false };
    if (n === '路由器') return /路由/.test(b.systems.v + b.devices.v) ? { n, v: '资料写明支持', src: L(/路由/.test(b.systems.v) ? b.systems : b.devices), ok: true } : { n, v: '待确认' };
    if (!b.systems.v.includes(n)) return { n, v: '待确认' };
    const ver = b.systems.v.match(new RegExp(`${n} (\\d+(?:\\.\\d+)?) 及以上`));
    return { n, v: (n === 'iOS' && /Nextin/.test(b.systems.v) ? '通过 Nextin 登录' : '官方客户端') + (ver ? `，${ver[1]} 及以上` : ''), src: L(b.systems), ok: true };
  });
  const clients = CLIENTS.map((n) => {
    if (c.clients?.[n]) return { n, v: c.clients[n].v, src: `L${c.clients[n].l}`, ok: true };
    return n === 'Shadowrocket' && /Shadowrocket/.test(b.thirdParty.v) ? { n, v: '资料写明可导入', src: L(b.thirdParty), ok: true } : { n, v: '待确认' };
  });
  const said = [...b.streaming.list, ...b.ai.list];
  const apps = APPS.map((n) => {
    if (c.apps?.[n]) return { n, v: c.apps[n].v, src: `L${c.apps[n].l}`, ok: true };
    if (said.includes(n)) return { n, v: '品牌声明', src: b.ai.list.includes(n) ? L(b.ai) : L(b.streaming), ok: true };
    return n === 'YouTube' && said.includes('YouTube Premium') ? { n, v: '品牌声明（写作 YouTube Premium）', src: L(b.streaming), ok: true } : { n, v: '未核实' };
  });
  return { ...c, month, after, year, reset, limit, cycles: cycles.map((x) => x[1]), rows, single: o.cycles !== 'all' && o.cycles.length === 1, systems, clients, apps, psrc };
}
