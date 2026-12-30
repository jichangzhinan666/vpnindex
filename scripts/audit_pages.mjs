// 用法：node scripts/audit_pages.mjs [站点根地址] [dist 目录]   输出每页的状态、标题、描述、H1、索引、canonical、正文字数与内链（Markdown 表）
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const base = process.argv[2] || 'http://localhost:4392', dir = process.argv[3] || 'dist';
const pages = readdirSync(dir, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.html')).map((f) => {
  const d = new JSDOM(readFileSync(`${dir}/${f}`, 'utf8')).window.document, url = '/' + f.replace(/index\.html$/, '');
  const main = d.querySelector('main').cloneNode(true); main.querySelectorAll('script,style,nav,.disclosure,.related').forEach((e) => e.remove());
  const out = [...new Set([...d.querySelectorAll('main a[href^="/"]')].map((a) => a.getAttribute('href').split('#')[0]).filter((h) => h && h !== url))];
  return { url, title: d.title, desc: [...(d.querySelector('meta[name=description]')?.content || '')].length, h1: d.querySelector('h1')?.textContent.trim() || '', robots: d.querySelector('meta[name=robots]')?.content || 'index', canon: d.querySelector('link[rel=canonical]')?.getAttribute('href').replace(/^https:\/\/[^/]+/, '') === url, han: (main.textContent.match(/\p{Script=Han}/gu) || []).length, out };
});
const inbound = (u) => pages.filter((p) => p.url !== u && p.out.includes(u)).length;
const status = await Promise.all(pages.map((p) => fetch(base + p.url).then((r) => r.status, () => '—')));
console.log('| URL | HTTP | Title | 描述字数 | H1 | 索引 | canonical 自引用 | 正文汉字 | 正文内链出 | 正文内链入 |\n|---|---|---|---|---|---|---|---|---|---|');
pages.forEach((p, i) => console.log(`| ${p.url} | ${status[i]} | ${p.title.replace(/\|/g, '/')} | ${p.desc} | ${p.h1} | ${p.robots} | ${p.canon ? '是' : '否'} | ${p.han} | ${p.out.length} | ${inbound(p.url)} |`));
const miss = await fetch(base + '/no-such-page/').then((r) => r.status, () => '—'); console.log(`\n不存在的地址 /no-such-page/ 返回 ${miss}。`);
