// 生成仓库首页 README.md：二十一家的资料、适用用户与推广链接，全部取自 data/。
// node scripts/build_readme.mjs 写入；加 --check（C19）只核对 README 是否与数据一致，并检查链接、披露与禁用词。
import { readFileSync, writeFileSync } from 'node:fs';
import matter from 'gray-matter';
import { cardModel } from './card_model.mjs';
const json = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8'));
const brands = json('brands'), cards = json('cards'), ranking = json('ranking'), rel = json('relations'), site = json('site');
const bare = (s) => s.replace(/\s*\[\[[^\]]+\]\]/g, ''), cell = (s) => String(s ?? '资料未公布').replace(/\|/g, '\\|').replace(/~/g, '\\~'), yuan = (v) => (v == null ? '—' : `¥${v}`);
const anchor = (n) => n.toLowerCase().replace(/\s+/g, '-');
const list = ranking.order.map((r) => { const b = brands.find((x) => x.name === r.name); return { rank: r.rank, b, c: cardModel(b, cards[b.slug]) }; });
const yes = (l) => l.filter((x) => x.ok).map((x) => (/^(官方客户端|品牌声明|资料写明可导入|资料写明支持)$/.test(x.v) ? x.n : `${x.n}（${x.v}）`)).join('、'), no = (l) => l.filter((x) => !x.ok).map((x) => (x.v === '待确认' || x.v === '未核实' ? x.n : `${x.n}（${x.v}）`)).join('、');
const status = (l, word) => [yes(l), no(l) && `${word}：${no(l)}`].filter(Boolean).join('。');
const promo = (b) => `[前往${b.name}结算页](${b.link})（推广链接）`;

const brand = ({ rank, b, c }) => {
  const rows = [
    ['推广关系', rel.owned.includes(b.name) ? rel.ownedText : rel.affiliate], ['运营时间', b.founded.v], ['核实日期', b.checked.v],
    ['节点', b.regions.v], ['线路', b.lineType.v], ['协议', b.protocol.v], ['倍率', b.rate.v], ['设备数', b.devices.v],
    ['官方客户端与系统', status(c.systems, '待确认')], ['第三方客户端', status(c.clients, '待确认')], ['流媒体与 AI（品牌声明，未实测）', status(c.apps, '未核实')],
    ['流量规则', b.rules.map((r) => r.v).join('；')], ['付款方式', b.payments.v], ['退款', b.refund.v], ['试用', b.trial.v], ['客服', [b.support?.v, b.supportTime?.v].filter(Boolean).join('；')],
  ];
  const plans = b.plans.map((p) => `| ${cell(p.name)}${p.limited ? '（限时开放）' : ''} | ${p.traffic} | ${['month', 'quarter', 'half', 'year'].map((k) => yuan(p.prices[k])).join(' | ')} |`);
  const extra = [...b.yearly.map((x) => ['年付小包', x]), ...b.packs.map((x) => ['流量包', x]), ...b.custom.map((x) => ['定制', x])].map(([k, x]) => `- ${k}「${x.name}」：${cell(x.raw)}`);
  return `### ${b.name}

**${c.pos}**　编辑推荐顺序第 ${rank} 位

${bare(c.reason)}

| 最低月付 | 最低年付 | 用码后 |
|---|---|---|
| ¥${c.month.price}，每月 ${c.month.traffic} | ¥${c.year.price}，每月 ${c.year.gb} GB。折合 ¥${c.year.per}/月，需一次性支付 ¥${c.year.price}，非月付套餐 | ${cell(c.after.text)} |

**适合哪些用户**

${c.fit.map((s) => `- ${bare(s)}`).join('\n')}

**哪些用户需要谨慎选择**

${c.care.map((s) => `- ${bare(s)}`).join('\n')}

**优惠码**：\`${b.coupon.code.v}\`，${b.coupon.discount.v}。适用：${b.coupon.scope.v}。${b.coupon.exclude ? `不适用：${b.coupon.exclude.v}。` : ''}${c.limit.v}。资料未公布截止日期，以结算页为准。${c.offer.note ?? ''}

**购买**：${promo(b)}

<details>
<summary>${b.name}的完整套餐与资料</summary>

| 套餐 | 每月流量 | 月付 | 季付 | 半年付 | 年付 |
|---|---|---|---|---|---|
${plans.join('\n')}

${extra.join('\n')}

| 项目 | 资料 |
|---|---|
${rows.map(([k, v]) => `| ${k} | ${cell(v)} |`).join('\n')}

</details>
`;
};
const topics = ['vpn-nodes', 'tizi', 'airports', 'subscription'].map((f) => { const d = matter(readFileSync(`content/topics/${f}.md`, 'utf8')).data; return `- **[${d.crumb}](content/topics/${f}.md)**：${d.description}`; });

const out = `<!-- 本文件由 scripts/build_readme.mjs 根据 data/ 生成，请不要手改 -->
# vpnindex.blog：机场推荐与资料解读

这是 vpnindex.blog 的公开资料页，整理了二十一家机场的套餐价格、适用用户、优惠条件和推广链接。网站还在准备，目前没有开放访问。

> **推广关系**：${rel.owned.length ? '以下品牌中有本站自营品牌，已在各家资料中标明。' : '以下二十一家都是推广合作。'}你通过本页链接购买，本站可能获得佣金，但不会因此向你加收费用。价格、优惠与退款条件都以结算页为准。

**阅读前请知道**

- 顺序依据编辑的使用经验，没有评分，也没有测试数据，不代表测速结果。
- 价格与条款来自品牌资料，核对于 ${site.checked}（无忧连接为 ${site.checkedWuyou}），本站没有独立复测。
- “待确认”“未核实”表示资料没有写明，不等于不支持。
- ${site.legal}

**目录**：[二十一家速览](#二十一家速览)　[逐家资料](#逐家资料)　[四个专题](#四个专题)　[开发说明](docs/开发说明.md)

## 二十一家速览

价格为各家起步档；“折合每月”只用来比较，年付要一次付清。

| 顺序 | 机场 | 定位 | 最低月付 | 用码后 | 最低年付 | 折合每月 | 优惠码 | 推广链接 |
|---|---|---|---|---|---|---|---|---|
${list.map(({ rank, b, c }) => `| ${rank} | [${b.name}](#${anchor(b.name)}) | ${c.pos} | ¥${c.month.price}，${c.month.traffic} | ${c.after.short} | ¥${c.year.price} | ¥${c.year.per} | \`${b.coupon.code.v}\` | [前往结算页](${b.link}) |`).join('\n')}

优惠码只对资料写明的套餐有效，适用范围见各家说明。

## 逐家资料

${list.map(brand).join('\n')}
## 四个专题

${topics.join('\n')}

链接打开的是文章源文件，里面的 \`[[L219]]\` 一类标记是数字的资料出处，网站页面上不会显示。

## 关于本仓库

这里是网站的源码。构建方法、目录与写作规则见[开发说明](docs/开发说明.md)。资料有误，请以各家结算页为准。
`;
if (process.argv.includes('--check')) {
  const bad = [], now = readFileSync('README.md', 'utf8').replace(/\r\n/g, '\n');
  if (now !== out) bad.push('README.md 与数据不一致，请运行 npm run readme');
  for (const { b } of list) { if (now.split(`](${b.link})`).length !== 3) bad.push(`${b.name} 推广链接应出现两次`); if (!now.includes(`\n### ${b.name}\n`)) bad.push(`${b.name} 缺少章节`); }
  const promoSet = new Set(brands.map((b) => b.link)); for (const m of now.matchAll(/\]\((https?:[^)]+)\)/g)) if (!promoSet.has(m[1])) bad.push(`未登记的外链 ${m[1]}`);
  const ban = now.match(/.{0,10}(最佳|第一(?!时间)|首选|最快|最稳|零风险|永久稳定|保证可用|最便宜|最划算|必得|已上线|已排名|已收录|undefined|NaN|\[\[L\d+-).{0,10}/); if (ban) bad.push(`不应出现：${ban[0]}`);
  if (!/推广关系/.test(now) || !/没有测试数据/.test(now)) bad.push('缺少推广或排序说明');
  console.log(bad.length ? 'C19 未通过\n  ' + bad.join('\n  ') : `C19 通过：README 与数据一致，${list.length} 家，推广链接 ${promoSet.size} 条`); process.exitCode = bad.length ? 1 : 0;
} else { writeFileSync('README.md', out); console.log(`README.md 已生成，${list.length} 家，${Math.round(Buffer.byteLength(out) / 1024)} KB`); }
