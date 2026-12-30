// 由 data/ 生成 audit/data-conflicts.md：资料矛盾，以及与资料原文的逐项复核结果。用法：node scripts/write_conflicts.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { lines as src } from './source_lines.mjs';
const json = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8'));
const list = json('discrepancies'), brands = json('brands'), snaps = json('snapshots');
// 逐家复核：价格、优惠码、推广链接、协议是否仍与资料原文一致（飞V 的长周期总价写在 priceLine 那一行）
const rows = brands.map((b) => {
  const has = (l, v) => src[l - 1]?.includes(String(v)); const bad = [];
  for (const p of b.plans) for (const [k, v] of Object.entries(p.prices)) if (!has(p.line, v) && !(p.priceLine && has(p.priceLine, v))) bad.push(`${p.name} ${k} ${v}`);
  if (b.coupon?.code && !has(b.coupon.code.l, b.coupon.code.v)) bad.push('优惠码');
  if (!has(b.linkLine, b.link)) bad.push('推广链接');
  if (!has(b.protocol.l, b.protocol.v)) bad.push('协议');
  return { b, n: b.plans.reduce((s, p) => s + Object.keys(p.prices).length, 0), bad };
});
const block = (d) => `### ${d.brand}：${d.topic}\n\n- 写法一：${d.a}\n- 写法二：${d.b}\n- ${d.kind === 'open' ? '目前能确定的' : '处理'}：${d.answer}${d.need ? `\n- 还缺：${d.need}` : ''}\n- 依据：\`${d.src}\`\n- 核实日期：${d.decided}\n`;
const done = list.filter((d) => d.kind === 'resolved'), open = list.filter((d) => d.kind === 'open');
mkdirSync('audit', { recursive: true });
writeFileSync('audit/data-conflicts.md', `# 资料矛盾与复核

由 \`scripts/write_conflicts.mjs\` 从 \`data/\` 生成。依据里的 L 是资料库行号，S 是截图，E 是其他记录，等号后是算式。

共 ${list.length} 处：${done.length} 处已有答案，${open.length} 处待品牌确认。已有答案不等于品牌正式答复。

## 价格、优惠码、推广链接、协议与资料原文的复核

| 品牌 | 核对的周期价格 | 结果 |
|---|---|---|
${rows.map((r) => `| ${r.b.name} | ${r.n} | ${r.bad.length ? '不一致：' + r.bad.join('、') : '一致'} |`).join('\n')}

## 待品牌确认

${open.map(block).join('\n')}
## 已有答案

${done.map(block).join('\n')}
## 普遍缺失的资料

- 测速截图：${brands.length - snaps.length} 家没有（${brands.filter((b) => !snaps.some((s) => s.brand === b.name)).map((b) => b.name).join('、')}）。
- 已有的 ${snaps.length} 张图都没有写测试日期、地点和本地宽带。
- 商业关系：运营者于 2026-12-29 确认灵动云不是自营，只是推广合作（\`data/relations.json\`）。
`);
const bad = rows.filter((r) => r.bad.length); console.log(`矛盾 ${list.length}，复核 ${rows.length} 家，不一致 ${bad.length}`); bad.forEach((r) => console.log(r.b.name, r.bad.join('、'))); process.exitCode = bad.length ? 1 : 0;
