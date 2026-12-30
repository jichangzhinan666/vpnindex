// C6 有效正文字数：文章看 Markdown 原稿，品牌页与首页看生成的页面（含资料字段，不含导航、页脚、披露与相关链接）
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const han = (s) => (s.match(/\p{Script=Han}/gu) || []).length, rows = []; let bad = 0;
const put = (name, n, min, max) => { const ok = n >= min && n <= max; if (!ok) bad++; rows.push(`| ${name} | ${n} | ${min}–${max} | ${ok ? '通过' : '未通过'} |`); };
for (const f of readdirSync('content/guides').filter((x) => x.endsWith('.md'))) put(f, han(readFileSync(`content/guides/${f}`, 'utf8').replace(/\r\n/g, '\n').replace(/^---[\s\S]*?\n---\n/, '').replace(/\[\[[^\]]+\]\]/g, '')), 1200, 2700);
const page = (f, sel, drop) => { const d = new JSDOM(readFileSync(f, 'utf8')).window.document, e = d.querySelector(sel); e.querySelectorAll('script,style,' + drop).forEach((x) => x.remove()); return han(e.textContent); };
for (const b of JSON.parse(readFileSync('data/brands.json', 'utf8'))) put(`/brands/${b.slug}/`, page(`dist/brands/${b.slug}/index.html`, '.prose', 'nav'), 800, 3200);
put('/（首页，不含比较表、矛盾卡片与品牌卡片的折叠面板）', page('dist/index.html', 'main', '.cmp,.three,.links,.card details,figcaption,label,option'), 2000, 4000);
writeFileSync('reports/字数报告.md', `# 字数报告（C6）\n\n文章 1,200 汉字起，品牌页 800 汉字起，首页 2,000 汉字起。字数只用来发现过薄的页面，不代表质量。\n\n| 页面 | 汉字 | 范围 | 结果 |\n|---|---|---|---|\n${rows.join('\n')}\n`);
console.log(rows.join('\n') + `\nC6 不达标：${bad}`); process.exitCode = bad ? 1 : 0;
