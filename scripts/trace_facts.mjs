// C13 事实追踪：检查 dist 中每个可见数字都能在它标注的依据里找到。输出 reports/facts-trace.csv
// 依据写法：L12 / L12-15 资料行（L4001 起是补充的单品牌资料，见 source_lines.mjs）；S:id 截图；E:id data/evidence.json 或 data/sources.json 中的记录；N:key 由 brands.json 统计；=算式；META 站点日期与更新日志的日期；COUNT:x 条数，COUNT:x.y 只数 kind 为 y 的；R:n 编辑排名第 n 位；Q:n 说明性数字（人工设定的例子）
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { lines as src } from './source_lines.mjs';
const json = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8'));
const site = json('site'), stats = json('stats'), snaps = json('snapshots'), evidence = [...json('evidence'), ...json('sources').map((s) => ({ id: s.id, values: s })), { id: 'ranking', values: json('ranking').date }];
const NUM = /\d+(?:\.\d+)?/g; const nums = (s) => (String(s).match(NUM) || []).map(Number);
const FREE = new Set([1, 2, 3, 6, 10, 12, 24, 36, 100]);
// 算式里的数可以是原文的十倍、百倍换算（85 折写成 0.85），或 TB 换成 GB（1.8 TB 写成 1800）
const near = (a, b) => Math.abs(a - b) < 1e-9;
function pool(spec) {
  const items = []; const errors = [];
  const add = (type, ref, list) => list.forEach((n) => items.push({ n, type, ref }));
  const exprs = [];
  for (const t of spec.split(';').map((x) => x.trim()).filter(Boolean)) {
    let m;
    if ((m = t.match(/^L(\d+)(?:-(\d+))?$/))) { for (let l = +m[1]; l <= +(m[2] || m[1]); l++) { if (!src[l - 1]?.trim() && !m[2]) errors.push(`${t} 是空行`); add('资料', `L${l}`, nums(src[l - 1])); } }
    else if ((m = t.match(/^S:([\w-]+)$/))) { const s = snaps.find((x) => x.id === m[1]); if (!s) errors.push(`${t} 不存在`); else add('截图', t, nums(JSON.stringify([s.rows, s.total, s.ok, s.miss, s.compiled]))); }
    else if ((m = t.match(/^E:([\w-]+)$/))) { const s = evidence.find((x) => x.id === m[1]); if (!s) errors.push(`${t} 不存在`); else add('其他记录', t, nums(JSON.stringify(s.values))); }
    else if ((m = t.match(/^N:(\w+)$/))) { if (!(m[1] in stats)) errors.push(`${t} 不存在`); else add('统计', t, [stats[m[1]]]); }
    else if ((m = t.match(/^COUNT:(\w+)(?:\.(\w+))?$/))) add('统计', t, [json(m[1]).filter((x) => !m[2] || x.kind === m[2]).length]);
    else if ((m = t.match(/^R:(\d+)$/))) { const r = json('ranking').order.find((x) => x.rank === +m[1]); if (!r) errors.push(`${t} 不存在`); else add('编辑排名', t, nums(`${r.rank} ${r.name}`)); }
    else if ((m = t.match(/^Q:([\d.]+)$/))) add('说明性数字', t, [+m[1]]);
    else if (t === 'META') add('站点数据', 'site.json', nums([site.updated, site.checked, site.checkedWuyou, site.sourceUpdated, site.snapshotDate, ...json('changelog').map((x) => x.date)].join(' ')));
    else if (t.startsWith('=')) exprs.push(t.slice(1));
    else errors.push(`无法识别的依据 ${t}`);
  }
  for (const e of exprs) {
    if (!/^[\d.\s+\-*/()a-z]+$/.test(e) || /[a-z]/.test(e.replace(/floor|ceil/g, ''))) { errors.push(`算式不合法 ${e}`); continue; }
    for (const n of nums(e)) if (!FREE.has(n) && !items.some((i) => near(i.n, n) || near(i.n, n * 10) || near(i.n, n * 100) || near(i.n * 1000, n))) errors.push(`算式 ${e} 的 ${n} 没有出处`);
    const v = Function('floor', 'ceil', `return ${e}`)(Math.floor, Math.ceil);
    add('计算', `=${e}`, [...new Set([0, 1, 2, 3].map((d) => +(Math.round((v + 1e-9) * 10 ** d) / 10 ** d).toFixed(d)))].filter((r) => Math.abs(r - v) <= Math.max(0.005, Math.abs(v) * 0.005)));
  }
  return { items, errors };
}
const pages = readdirSync('dist', { recursive: true }).map(String).filter((f) => f.endsWith('.html'));
const rows = []; const problems = pages.length ? [] : ['dist 中没有页面，请先构建']; const cache = new Map();
for (const f of pages) {
  const url = '/' + f.replace(/\\/g, '/').replace(/index\.html$/, '');
  const { document } = new JSDOM(readFileSync(`dist/${f}`, 'utf8')).window; // 不执行脚本，只看静态正文
  document.querySelectorAll('script,style,noscript').forEach((e) => e.remove());
  document.querySelectorAll('[data-src]').forEach((e) => { const s = e.getAttribute('data-src'); if (!cache.has(s)) cache.set(s, pool(s)); cache.get(s).errors.forEach((x) => problems.push(`${url} ${x}`)); });
  const w = document.createTreeWalker(document.body, 4);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const text = n.textContent.replace(/U1S1|v2rayNG?/g, '名称'); /* 名称里的数字不当作数据 */ if (!/\d/.test(text)) continue;
    const holder = n.parentElement.closest('[data-src]'); const p = holder ? cache.get(holder.getAttribute('data-src')) : { items: [] };
    for (const v of nums(text)) {
      const hit = p.items.find((i) => near(i.n, v));
      rows.push([url, v, hit?.type ?? '未映射', hit?.ref ?? '', text.trim().replace(/\s+/g, ' ').slice(0, 60)]);
      if (!hit) problems.push(`${url} 数字 ${v} 未映射：${text.trim().slice(0, 50)}`);
    }
  }
}
writeFileSync('reports/facts-trace.csv', '\uFEFF页面,数字,依据类型,依据,原文片段\r\n' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n');
const by = {}; rows.forEach((r) => { by[r[2]] = (by[r[2]] ?? 0) + 1; });
console.log(`C13 数字 ${rows.length} 个，${pages.length} 页：${JSON.stringify(by)}\n${[...new Set(problems)].join('\n') || '未映射 0'}`);
process.exitCode = problems.length ? 1 : 0;
