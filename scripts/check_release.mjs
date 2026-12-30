// C16 放行模拟：用 SIMULATE_RELEASE=1 构建到 build/release-check，检查“如果放行”时的索引配置。不改闸门，不影响 dist，结束后删除自己的临时目录。
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const out = 'build/release-check', site = JSON.parse(readFileSync('data/site.json', 'utf8')), bad = [];
rmSync(out, { recursive: true, force: true });
execFileSync(process.execPath, ['node_modules/@11ty/eleventy/cmd.cjs', '--quiet', `--output=${out}`], { env: { ...process.env, SIMULATE_RELEASE: '1' }, stdio: 'pipe' });
const HOLD = ['/404.html', '/about/', '/editors/', '/ranking/']; // 信息未齐，放行后仍不索引
const pages = readdirSync(out, { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.html')).map((f) => ({ url: '/' + f.replace(/index\.html$/, ''), d: new JSDOM(readFileSync(`${out}/${f}`, 'utf8')).window.document }));
const xml = readFileSync(`${out}/sitemap.xml`, 'utf8'), locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), mods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
const open = pages.filter((p) => !HOLD.includes(p.url));
for (const p of pages) {
  const robots = p.d.querySelector('meta[name=robots]')?.content || '';
  if (HOLD.includes(p.url) !== robots.includes('noindex')) bad.push(`${p.url} 索引标记不对：${robots || '无'}`);
  if (p.d.querySelector('link[rel=canonical]').getAttribute('href') !== site.url + p.url) bad.push(`${p.url} canonical`);
  if (p.d.querySelector('meta[property="og:url"]').content !== site.url + p.url || !p.d.querySelector('meta[property="og:image"]').content.startsWith(site.url)) bad.push(`${p.url} OG 地址`);
  const types = JSON.parse(p.d.querySelector('script[type="application/ld+json"]').textContent)['@graph'].map((x) => x['@type']);
  if (p.d.querySelector('article.story') && !types.includes('Article')) bad.push(`${p.url} 缺 Article`);
  if (!['/', '/404.html'].includes(p.url) && !types.includes('BreadcrumbList')) bad.push(`${p.url} 缺面包屑`);
}
const want = open.map((p) => site.url + p.url).sort();
if (JSON.stringify([...locs].sort()) !== JSON.stringify(want)) bad.push(`sitemap 与可索引页面不一致：${want.filter((u) => !locs.includes(u)).concat(locs.filter((u) => !want.includes(u))).join('、')}`);
if (mods.length !== locs.length || mods.some((m) => !/^\d{4}-\d\d-\d\d$/.test(m) || m > new Date().toISOString().slice(0, 10) && m > site.updated)) bad.push('lastmod 缺失或晚于今天');
for (const p of open) if (p.url !== '/' && !open.some((q) => q !== p && [...q.d.querySelectorAll('main a[href^="/"]')].some((a) => a.getAttribute('href').split('#')[0] === p.url))) bad.push(`${p.url} 没有正文内链指向它`);
const robots = readFileSync(`${out}/robots.txt`, 'utf8');
if (/Disallow:\s*\/\s*$/m.test(robots) || !robots.includes(`${site.url}/sitemap.xml`)) bad.push('robots.txt 放行后仍禁爬，或没有 sitemap 地址');
rmSync(out, { recursive: true, force: true });
console.log(bad.length ? 'C16 未通过\n  ' + bad.join('\n  ') : `C16 通过：放行后可索引 ${open.length} 页，保持不索引 ${HOLD.length} 页，sitemap ${locs.length} 条`);
process.exitCode = bad.length ? 1 : 0;
