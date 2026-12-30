// C18 四大专题：正文 1500–1800 汉字（不含 FAQ）、每页 10 组问答且每条 80–150 汉字、跨页不重复、关键词自然出现、FAQPage 与页面一致
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const bad = [], han = (s) => (s.match(/\p{Script=Han}/gu) || []).length, norm = (s) => s.replace(/\s+/g, ' ').trim();
const PAGES = {
  'vpn-nodes': { url: '/vpn-nodes/', words: ['VPN节点', 'VPN推荐', '机场节点', '专线节点', '网络代理', 'IPLC', 'IEPL', 'BGP'] },
  tizi: { url: '/tizi/', words: ['梯子推荐', '稳定梯子', '便宜梯子', '高性价比梯子', '2027梯子推荐'] },
  airports: { url: '/airports/', words: ['机场推荐', '2027机场推荐', 'Clash机场推荐', '高性价比机场', '专线机场', '机场对比'] },
  subscription: { url: '/subscription/', words: ['机场订阅', '机场订阅链接', 'Clash订阅', 'Shadowrocket订阅', '第三方客户端'] },
};
const KEY = ['/brands/lingdong/', '/brands/twilight/', '/brands/breezenet/'], rows = [], texts = {}, answers = [];
for (const [f, p] of Object.entries(PAGES)) {
  const md = readFileSync(`content/topics/${f}.md`, 'utf8').replace(/\r\n/g, '\n').replace(/^---[\s\S]*?\n---\n/, '').replace(/\[\[[^\]]+\]\]/g, '').replace(/\]\([^)]*\)/g, ']');
  const n = han(md); if (n < 1500 || n > 1800) bad.push(`${p.url} 正文 ${n} 汉字，应为 1500–1800`);
  const d = new JSDOM(readFileSync(`dist${p.url}index.html`, 'utf8')).window.document, all = d.querySelector('main').textContent, items = [...d.querySelectorAll('details.qa')];
  texts[f] = md; if (items.length !== 10) bad.push(`${p.url} 问答 ${items.length} 组，应为 10`);
  for (const w of p.words) { const c = all.split(w).length - 1; if (!c) bad.push(`${p.url} 没有出现关键词 ${w}`); if (c > 30) bad.push(`${p.url} ${w} 出现 ${c} 次，偏多`); }
  if (!d.querySelector('h2#faq')) bad.push(`${p.url} 缺少问答总标题`);
  const ld = JSON.parse(d.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find((x) => x['@type'] === 'FAQPage'), ids = new Set(), lens = [];
  if (!ld || ld.mainEntity.length !== items.length) bad.push(`${p.url} FAQPage 条数与页面不符`);
  items.forEach((e, i) => {
    const q = norm(e.querySelector('summary h3').textContent), box = e.querySelector('div').cloneNode(true); box.querySelector('.fine').remove(); const a = norm(box.textContent), k = han(a); lens.push(k);
    if (k < 80 || k > 150) bad.push(`${p.url} ${q} 回答 ${k} 汉字，应为 80–150`);
    if (!e.id || ids.has(e.id)) bad.push(`${p.url} ${q} 缺少独立锚点`); ids.add(e.id);
    if (ld && (ld.mainEntity[i]?.name !== q || norm(ld.mainEntity[i]?.acceptedAnswer.text || '') !== a)) bad.push(`${p.url} ${q} 结构化数据与页面不一致`);
    answers.push([`${p.url}#${e.id}`, a, q]);
  });
  for (const u of KEY) if (![...d.querySelectorAll(`main a[href^="${u}"]`)].length) bad.push(`${p.url} 没有链接 ${u}`);
  const brands = new Set([...d.querySelectorAll('.prose a[href^="/brands/"]')].map((a) => a.getAttribute('href').split('#')[0])); rows.push(`${p.url} 正文 ${n}，问答 ${items.length} 组 ${Math.min(...lens)}–${Math.max(...lens)} 汉字，链接品牌 ${brands.size - (brands.has('/brands/') ? 1 : 0)} 家`);
}
// 重复：任意两段之间不得有 16 个以上连续相同的汉字；问答标题不得重复
const strip = (s) => s.replace(/[^\p{Script=Han}]/gu, ''), shared = (a, b, n = 16) => { const g = new Set(); for (let i = 0; i + n <= a.length; i++) g.add(a.slice(i, i + n)); for (let i = 0; i + n <= b.length; i++) if (g.has(b.slice(i, i + n))) return b.slice(i, i + n); return null; };
const names = Object.keys(texts); for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const s = shared(strip(texts[names[i]]), strip(texts[names[j]])); if (s) bad.push(`正文重复：${names[i]} 与 ${names[j]}：${s}`); }
for (let i = 0; i < answers.length; i++) for (let j = i + 1; j < answers.length; j++) { const s = shared(strip(answers[i][1]), strip(answers[j][1]), 14); if (s) bad.push(`回答重复：${answers[i][0]} 与 ${answers[j][0]}：${s}`); if (answers[i][2] === answers[j][2]) bad.push(`问题重复：${answers[i][2]}`); }
console.log(rows.join('\n')); console.log(bad.length ? 'C18 未通过\n  ' + bad.join('\n  ') : `C18 通过：4 个专题、${answers.length} 组问答`);
process.exitCode = bad.length ? 1 : 0;
