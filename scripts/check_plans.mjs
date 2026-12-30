// 用法：node scripts/check_plans.mjs <brands.json> <source-fields.json>
// C1 套餐双向核对 + C3 推广链接核对。不复用抽取脚本的解析逻辑。
import { readFileSync, writeFileSync } from 'node:fs';
import { lines as L } from './source_lines.mjs';
const [bp = 'data/brands.json', sp = 'data/source-fields.json'] = process.argv.slice(2);
const at = (n) => L[n - 1];
const brands = JSON.parse(readFileSync(bp, 'utf8')); const sf = JSON.parse(readFileSync(sp, 'utf8'));
const label = { month: '月付', quarter: '季付', half: '半年付', year: '年付', y2: '两年付', y3: '三年付' };
const out = []; let bad = 0, links = 0, priceCount = 0;
for (const b of brands) {
  const d = [];
  // 正向：每个价格都能在所标行号中找到
  for (const p of b.plans) {
    const txt = at(p.line) + (p.priceLine ? '｜' + at(p.priceLine) : '');
    if (!txt.includes(p.name) || !txt.includes(p.traffic)) d.push(`${p.name} 名称或流量不在 L${p.line}`);
    for (const [k, v] of Object.entries(p.prices)) { priceCount++; const re = new RegExp(`(^|[｜，：])${label[k]} ¥${String(v).replace('.', '\\.')}(?![\\d.])`); if (!re.test(txt) && !(k === 'month' && txt.includes(`¥${v}/月`))) d.push(`${p.name} ${label[k]} ${v} 不在 L${p.line}`); }
  }
  for (const p of [...b.yearly, ...b.packs, ...b.custom]) { priceCount++; if (!at(p.line).includes(p.name) || !new RegExp(`¥${String(p.price).replace('.', '\\.')}(?![\\d.])`).test(at(p.line))) d.push(`${p.name} ${p.price} 不在 L${p.line}`); }
  // 反向：第三节列表中的每个 ¥ 数字都进入了标准数据
  const known = new Map(); const add = (l, v) => known.set(l, [...(known.get(l) ?? []), v]);
  for (const p of b.plans) { for (const l of [p.line, p.priceLine]) if (l) Object.values(p.prices).forEach((v) => add(l, v)); }
  for (const p of [...b.yearly, ...b.packs, ...b.custom]) add(p.line, p.price);
  for (const f of sf[b.name].filter((x) => x.section.startsWith('三、') && x.parent)) for (const m of at(f.line).replace(/（[^（）]*）\s*$/, '').matchAll(/¥([\d.]+)/g)) if (!(known.get(f.line) ?? []).includes(parseFloat(m[1]))) d.push(`L${f.line} 的 ¥${m[1]} 未进入标准数据`);
  // 单独补充的品牌不在排名表里，只核对它自己的推广链接一行
  if ((!b.tableLine || at(b.tableLine).split('|').map((s) => s.trim()).includes(b.link)) && at(b.linkLine) === `- 推广链接：${b.link}`) links++; else d.push('推广链接与资料不一致');
  if (d.length) bad++;
  out.push(`- ${b.name}：${d.length ? d.join('；') : `一致（周期 ${b.plans.length}、年付小包 ${b.yearly.length}、不限时 ${b.packs.length}、定制 ${b.custom.length}）`}`);
}
writeFileSync('reports/套餐核对.md', `# 套餐核对（C1、C3）\n\n核对价格 ${priceCount} 个；有差异的机场 ${bad}；推广链接 ${links}/${brands.length} 逐字一致。\n\n${out.join('\n')}\n`);
console.log(`C1 有差异的机场：${bad}（价格 ${priceCount} 个）\nC3 推广链接：${links}/${brands.length}`); if (bad) console.log(out.filter((x) => !x.includes('一致（')).join('\n'));
process.exitCode = bad || links !== brands.length ? 1 : 0;
