// C7 禁用词、C8 链接、C9 结构化数据、C10 静态资源、C12 对比度、C15 闸门，以及标题、描述、H1、图片等页面规则
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const json = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8'));
const site = json('site'), gates = json('gates'), brands = json('brands');
const files = readdirSync('dist', { recursive: true }).map((f) => String(f).replace(/\\/g, '/'));
const res = {}; const put = (c, msg) => (res[c] ??= []).push(msg); ['C7', 'C8', 'C9', 'C10', 'C12', 'C15', '页面规则'].forEach((c) => { res[c] = []; });
const sources = json('sources'), refs = new Set(sources.map((s) => s.url)), slugs = new Set(brands.map((b) => b.slug)); let outLinks = 0;
const promo = new Set(brands.map((b) => b.link)); const hosts = [...new Set(brands.map((b) => new URL(b.link).host)), 'flyv.site', 'jichangtuijian2027.tech'];
const BAN = /最佳|第一(?!时间)|首选|最快|最稳|零风险|永久稳定|保证可用|最便宜|最划算|必得|已上线|已排名|已收录/;
const pages = files.filter((f) => f.endsWith('.html')).map((f) => ({ f, url: '/' + f.replace(/index\.html$/, ''), html: readFileSync(`dist/${f}`, 'utf8') }));
const docs = new Map(pages.map((p) => [p.url, new JSDOM(p.html).window.document]));
const titles = new Map(), descs = new Map(); let links = 0, promoLinks = 0;
for (const p of pages) {
  const d = docs.get(p.url), U = p.url;
  const visible = [d.title, d.querySelector('meta[property="og:title"]')?.content, d.querySelector('meta[name=description]')?.content, ...[...d.querySelectorAll('img')].map((i) => i.alt), d.body.textContent].join('\n');
  const m = visible.match(new RegExp(`.{0,12}(${BAN.source}).{0,12}`)); if (m) put('C7', `${U} ${m[0].trim()}`);
  for (const a of d.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href'); links++;
    if (/^https?:/.test(h)) { if (promo.has(h)) { promoLinks++; if (!/\bsponsored\b/.test(a.rel)) put('C8', `${U} 推广链接缺 sponsored`); if (!a.parentElement.textContent.includes('推广链接')) put('C8', `${U} 推广链接旁无标注`); } else if (refs.has(h)) { outLinks++; if (!/\bnoopener\b/.test(a.rel)) put('C8', `${U} 外链缺 noopener`); } else put('C8', `${U} 未登记的外链 ${h}`); continue; }
    const [path, hash] = h.split('#'); if (path.startsWith('/assets/')) { if (!files.includes(path.slice(1))) put('C8', `${U} 失效资源 ${h}`); continue; }
    const t = docs.get(path || U);
    if (!t) put('C8', `${U} 失效链接 ${h}`); else if (/^compare=/.test(hash || '')) { if (hash.slice(8).split(',').some((x) => !slugs.has(x))) put('C8', `${U} 对比链接品牌不存在 ${h}`); } else if (hash && !t.getElementById(hash)) put('C8', `${U} 失效锚点 ${h}`);
  }
  for (const s of d.querySelectorAll('script[type="application/ld+json"]')) {
    try { const g = JSON.parse(s.textContent); if (g['@context'] !== 'https://schema.org' || !g['@graph'].length && U !== '/404.html') put('C9', `${U} 结构不完整`); if (/Review|AggregateRating|ratingValue|"offers"/.test(s.textContent)) put('C9', `${U} 含评分或价格标记`); g['@graph'].filter((x) => x['@type'] === 'Article').forEach((x) => ['headline', 'author', 'dateModified', 'description'].forEach((k) => { if (!x[k]) put('C9', `${U} Article 缺 ${k}`); })); } catch (e) { put('C9', `${U} JSON 语法错误`); }
  }
  for (const e of d.querySelectorAll('script[src],img[src],link[rel=stylesheet],link[rel=icon],iframe,source,video,audio,object,embed')) { const u = e.getAttribute('src') || e.getAttribute('href') || ''; if (!u.startsWith('/') || u.startsWith('//')) put('C10', `${U} 外部资源 ${u}`); else if (!files.includes(u.slice(1))) put('C10', `${U} 资源不存在 ${u}`); }
  if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|sessionStorage\.|document\.cookie|\bimport\s*\(/.test([...d.querySelectorAll('script:not([type])')].map((s) => s.textContent).join())) put('C10', `${U} 脚本含网络或存储调用`);
  if (U !== '/tools/' && /localStorage/.test([...d.querySelectorAll('script:not([type])')].map((s) => s.textContent).join())) put('C10', `${U} 不应使用本地存储`);
  const robots = d.querySelector('meta[name=robots]')?.content || ''; const open = site.released && gates.every((g) => g.passed);
  if (!open && !robots.includes('noindex')) put('C15', `${U} 缺 noindex`);
  const R = '页面规则', desc = d.querySelector('meta[name=description]').content, len = [...desc].length;
  if (len < 80 || len > 120) put(R, `${U} 描述 ${len} 字`);
  if (d.querySelectorAll('h1').length !== 1) put(R, `${U} H1 数量 ${d.querySelectorAll('h1').length}`);
  if (!d.title.endsWith('｜' + site.name)) put(R, `${U} 标题格式`); const tw = [...d.title].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0); if (tw > 60) put(R, `${U} 标题过宽 ${tw}`);
  if (titles.has(d.title)) put(R, `${U} 标题重复`); titles.set(d.title, U); if (descs.has(desc)) put(R, `${U} 描述重复`); descs.set(desc, U);
  if (d.querySelector('link[rel=canonical]').getAttribute('href') !== site.url + U) put(R, `${U} canonical 不符`);
  for (const i of d.querySelectorAll('img')) if (!i.alt || !i.width || !i.height) put(R, `${U} 图片缺 alt 或宽高`);
  if (!d.querySelector('.foot').textContent.includes(site.disclosure)) put(R, `${U} 页脚缺披露`);
  if (d.querySelector('article.story') && (!d.querySelector('.disclosure').textContent.includes(site.disclosure) || !d.querySelector('.evidence').textContent.includes('本站未独立复测'))) put(R, `${U} 文末缺披露或依据`);
  let last = 1; for (const h of d.querySelectorAll('main h1,main h2,main h3')) { const n = +h.tagName[1]; if (n - last > 1) put(R, `${U} 标题层级跳级 ${h.textContent}`); last = n; }
  for (const i of d.querySelectorAll('input:not([type=hidden]),select')) if (!i.closest('label') && !d.querySelector(`label[for="${i.id}"]`)) put(R, `${U} 控件缺标签 ${i.id}`);
}
// C8 补充：脚本与文本中不得出现推广链接以外的机场网址
for (const f of files.filter((x) => /\.(html|js|xml|txt|css)$/.test(x))) for (const m of readFileSync(`dist/${f}`, 'utf8').matchAll(/https?:\/\/[^\s"'<>\\]+/g)) { if (promo.has(m[0])) continue; const h = new URL(m[0]).host; if (hosts.includes(h)) put('C8', `${f} 出现机场网址 ${m[0]}`); }
for (const f of files) if (/资料库|verified-base|source-fields|\.md$|snapshots\/.*\.png$/.test(f)) put('C15', `原始资料进入公开目录 ${f}`);
const sm = readFileSync('dist/sitemap.xml', 'utf8'); if (!(site.released && gates.every((g) => g.passed)) && /<url>/.test(sm)) put('C15', 'sitemap 含未放行页面');
if (!existsSync('dist/robots.txt') || /Disallow:\s*\//.test(readFileSync('dist/robots.txt', 'utf8'))) put('页面规则', 'robots.txt 异常');
const lum = (h) => { const c = h.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
// 背景图上的正文底：按图片全黑的极端情况合成，--sheet 的透明度从样式表读取
const css = readFileSync('dist/assets/site.css', 'utf8'), over = (c, a) => c.map((v) => Math.floor(v * a).toString(16).padStart(2, '0')).join(''), muted = css.match(/--muted: #(\w{6})/)[1];
const sheet = over([255, 255, 255], +css.match(/--sheet: rgb\(255 255 255 \/ (\.\d+)\)/)[1]), toolSheet = over([243, 246, 252], +css.match(/body\.tool main \{ background: rgb\(243 246 252 \/ (\.\d+)\)/)[1]);
const pairs = [['正文/背景图', '111111', sheet], ['辅助灰/背景图', muted, sheet], ['次级灰/背景图', '4b5563', sheet], ['蓝/背景图', '1d4ed8', sheet], ['红/背景图', 'b91c1c', sheet], ['辅助灰/工具背景图', muted, toolSheet], ['正文/白', '111111', 'ffffff'], ['辅助灰/白', muted, 'ffffff'], ['次级灰/白', '4b5563', 'ffffff'], ['导语/白', '374151', 'ffffff'], ['蓝/白', '1d4ed8', 'ffffff'], ['白/蓝按钮', 'ffffff', '1d4ed8'], ['红/白', 'b91c1c', 'ffffff'], ['正文/工具底', '111111', 'f3f6fc'], ['导语/工具底', '374151', 'f3f6fc'], ['面包屑灰/工具底', '4b5563', 'f3f6fc']];
const cr = pairs.map(([n, a, b]) => { const r = ratio(a, b); if (r < 4.5) put('C12', `${n} ${r.toFixed(2)}`); return `${n} ${r.toFixed(2)}`; });
let bad = 0; for (const [c, v] of Object.entries(res)) { bad += v.length; console.log(`${c} ${v.length ? '未通过\n  ' + v.join('\n  ') : '通过'}`); }
console.log(`页面 ${pages.length}，链接 ${links}（推广 ${promoLinks}，官方来源 ${outLinks}）；对比度 ${cr.join('，')}`); process.exitCode = bad ? 1 : 0;
