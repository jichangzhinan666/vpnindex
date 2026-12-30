import { readFileSync } from 'node:fs';
import MarkdownIt from 'markdown-it';
import { cardModel } from './scripts/card_model.mjs';

// Markdown 段末的 [[L219; =20/100]] 是事实依据，编译成 data-src，供 scripts/trace_facts.mjs 逐个数字核对。
function sourcePlugin(md) {
  md.core.ruler.after('block', 'sources', (state) => {
    let tr = null, n = 0;
    state.tokens.forEach((t, i) => {
      if (t.type === 'tr_open') tr = t;
      if (t.type !== 'inline') return;
      const opener = tr && /^t[dh]_open$/.test(state.tokens[i - 1].type) ? tr : state.tokens[i - 1];
      const holder = opener.hidden ? state.tokens[i - 2] : opener;
      const found = [];
      t.content = t.content.replace(/\s*\[\[([^\]]+)\]\]/g, (_, s) => { found.push(s.trim()); return ''; });
      if (found.length) holder.attrSet('data-src', [holder.attrGet('data-src'), ...found].filter(Boolean).join('; '));
      if (opener.type === 'heading_open' && opener.tag === 'h2') opener.attrSet('id', `s${++n}`);
    });
  });
  md.renderer.rules.link_open = (t, i, o, e, self) => { if (/^https?:/.test(t[i].attrGet('href'))) { t[i].attrSet('rel', 'noopener'); t[i].attrSet('target', '_blank'); } return self.renderToken(t, i, o); };
  md.renderer.rules.table_open = () => '<div class="table-wrap" tabindex="0" role="region" aria-label="数据表，可横向滚动"><table>';
  md.renderer.rules.table_close = () => '</table></div>';
}

// 按月流量取每家最低的可满足档；首页比较表、精选规则与工具使用同一口径
const lowest = (b, gb) => b.plans.filter((p) => p.gb >= gb && !p.limited).sort((x, y) => x.prices.month - y.prices.month || y.gb - x.gb)[0];
const REFUND = { yes: '写明可退，有条件', no: '写明不支持', partial: '部分商品不退', ask: '需问客服' };
const plat = (b) => ['Windows', 'macOS', 'iOS', 'Android', 'Linux', '路由'].filter((x) => (x === '路由' ? b.systems.v + b.devices.v : b.systems.v).includes(x)).map((x) => (x === '路由' ? '路由器' : x));
const BASIS = [[/(^|; )L\d/, '资料原文'], [/S:/, '截图读数'], [/(^|; )=/, '计算'], [/E:invisible/, '较早的记录'], [/E:operator/, '资料整理方说明']];

export default function (cfg) {
  const md = new MarkdownIt({ html: true }).use(sourcePlugin);
  cfg.setLibrary('md', md);
  cfg.addPairedShortcode('md', (s) => md.render(s.trim()));
  cfg.addFilter('mdText', (s) => md.render(String(s)));
  cfg.addFilter('needTable', (brands, gb) => brands.map((b) => ({ b, p: lowest(b, gb) })).filter((r) => r.p).sort((x, y) => x.p.prices.month - y.p.prices.month || x.p.prices.month / x.p.gb - y.p.prices.month / y.p.gb || x.b.name.localeCompare(y.b.name, 'zh-Hans-CN')));
  cfg.addFilter('platforms', plat);
  // 飞V 的长周期总价写在另一行
  cfg.addFilter('extraLine', (p) => (p.priceLine ? `; L${p.priceLine}` : ''));
  cfg.addFilter('homeData', (brands) => brands.map((b) => ({ name: b.name, slug: b.slug, plans: b.plans.filter((p) => !p.limited).map((p) => ({ n: p.name, gb: p.gb, p: p.prices })) })));
  cfg.addFilter('refundLabel', (b) => REFUND[b.refund.level]);
  cfg.addFilter('basis', (src) => BASIS.filter(([r]) => r.test(src)).map((x) => x[1]).join('、'));
  cfg.addFilter('fixed', (v, n) => (Math.round((v + 1e-9) * 10 ** n) / 10 ** n).toFixed(n));
  cfg.addFilter('srcOf', (s) => [...String(s).matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]).join('; '));
  cfg.addFilter('bare', (s) => String(s).replace(/\s*\[\[[^\]]+\]\]/g, ''));
  cfg.addFilter('card', (b, cards) => { if (!cards[b.slug]) throw new Error('缺少卡片文案：' + b.name); return cardModel(b, cards[b.slug]); });
  // 把“适合哪些用户 / 谨慎选择”两张清单放进品牌正文的适合小节，标题只出现一次
  cfg.addFilter('withWho', (html, lists) => { const out = String(html).replace(/(<h2 id="s\d+">)(?:适合与不适合|适不适合你)(<\/h2>)/, (_, a, z) => `${a}适合哪些用户，谁要谨慎${z}${lists}`); if (out === String(html)) throw new Error('品牌正文缺少“适合与不适合”小节'); return out; });
  // 品牌名接在汉字旁边时，英文或数字的一端补空格：没有 U1S1、前往 Sogo云结算页
  cfg.addFilter('gapEnd', (v) => v.replace(/([\x21-\x7e])$/, '$1 '));
  cfg.addFilter('gap', (v) => v.replace(/^([\x21-\x7e])/, ' $1').replace(/([\x21-\x7e])$/, '$1 '));
  cfg.addFilter('yuan', (v) => String(+(Math.round((v + 1e-9) * 100) / 100).toFixed(2)));
  // 按编辑排名取品牌；没有资料的品牌 b 为空
  cfg.addFilter('ranked', (order, brands) => order.map((r) => ({ ...r, b: brands.find((b) => b.name === r.name) })));
  cfg.addPassthroughCopy({ styles: 'assets', 'build/snapshots': 'assets/snapshots', 'build/bg': 'assets/bg', 'build/og.png': 'assets/og.png', 'tools/progress.js': 'assets/progress.js', 'tools/home.js': 'assets/home.js', 'tools/page.js': 'assets/page.js' });
  cfg.addWatchTarget('./tools/');
  cfg.addShortcode('inlineFile', (f) => readFileSync(f, 'utf8'));
  cfg.addFilter('json', (v) => JSON.stringify(v).replace(/</g, '\\u003c'));
  cfg.addFilter('byName', (a, k = 'name') => [...a].sort((x, y) => x[k].localeCompare(y[k], 'zh-Hans-CN-u-co-pinyin')));
  cfg.addFilter('toc', (html) => [...String(html).matchAll(/<h2 id="([^"]+)"[^>]*>(.*?)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2] })));
  cfg.addFilter('firstPlan', (b) => b.plans.filter((p) => !p.limited).sort((x, y) => x.prices.month - y.prices.month)[0]);
  cfg.addFilter('topPlan', (plans) => plans.reduce((a, p) => (p.gb > a.gb ? p : a)));
  cfg.addFilter('find', (a, k, v) => a.find((x) => x[k] === v));
  cfg.addFilter('where', (a, k, v) => a.filter((x) => x[k] === v));
  cfg.addFilter('byIds', (a, ids) => (ids || []).map((i) => { const s = a.find((x) => x.id === i); if (!s) throw new Error('来源不存在：' + i); return s; }));
  cfg.addFilter('kind', (a, v) => a.filter((x) => x.kind === v));
  cfg.addFilter('byUrls', (all, urls) => (urls || []).map((u) => { const p = all.find((x) => x.url === u); if (!p) throw new Error('相关链接不存在：' + u); return p; }));
  cfg.addFilter('uniq', (brands, key) => { const c = new Map(); brands.forEach((b) => b[key].list.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1))); return [...c].sort((x, y) => y[1] - x[1]).map((x) => x[0]); });
  cfg.addFilter('toolData', (brands) => ({
    brands: [...brands].sort((x, y) => x.name.localeCompare(y.name, 'zh-Hans-CN-u-co-pinyin')).map((b) => ({
      name: b.name, slug: b.slug, alias: [b.en?.v, b.alias?.v].filter(Boolean).join(' '), link: b.link, checked: b.checked.v, nodes: b.nodes.v, line: b.lineType.v, proto: b.protocol.v, sys: plat(b), sysRaw: b.systems.v, coupon: b.coupon?.code?.v ? [b.coupon.code.v, b.coupon.discount?.v, b.coupon.scope?.v].filter(Boolean).join('；') : undefined,
      small: [...b.yearly.map((p) => ({ n: p.name, gb: p.gb, t: p.traffic, p: p.price, k: 'yearly' })), ...b.packs.map((p) => ({ n: p.name, gb: p.gb, t: p.traffic, p: p.price, k: 'pack' }))],
      plans: b.plans.map((p) => ({ n: p.name, gb: p.gb, t: p.traffic, p: p.prices, limited: p.limited || undefined })),
      disc: Object.fromEntries(Object.entries(b.discounts).map(([k, d]) => [k, d.v])),
      pay: b.payments.direct, payContact: b.payments.contact, payRaw: b.payments.v, refundLevel: b.refund.level, refund: b.refund.v, trial: b.trial.v, dev: b.devices?.v,
      ai: b.ai.list, aiRaw: b.ai.v, st: b.streaming.list, stRaw: b.streaming.v, limits: b.notFit?.v, support: b.support?.v,
    })),
  }));
  // 闸门：全部通过且 released 为 true 才允许索引并进入 sitemap
  const site = JSON.parse(readFileSync('data/site.json', 'utf8')), gates = JSON.parse(readFileSync('data/gates.json', 'utf8'));
  // SIMULATE_RELEASE=1 只用于本地验证放行后的索引配置，不改变闸门
  const open = process.env.SIMULATE_RELEASE === '1' || (site.released && gates.every((g) => g.passed));
  cfg.addGlobalData('open', open);
  cfg.addFilter('indexable', (pages) => (open ? pages.filter((p) => p.data.title && !p.data.noindex && p.url) : []));
  cfg.addGlobalData('eleventyComputed', { canonical: (d) => site.url + d.page.url });
  cfg.addFilter('ld', (d) => {
    const abs = (u) => site.url + u, out = [];
    if (d.page.url === '/') out.push({ '@type': 'WebSite', name: site.name, url: abs('/'), inLanguage: site.lang });
    if (d.kind === 'article') out.push({ '@type': 'Article', headline: d.title, description: d.description, inLanguage: site.lang, mainEntityOfPage: abs(d.page.url), author: { '@type': 'Organization', name: site.author }, ...(site.publishedDate ? { datePublished: site.publishedDate } : { creativeWorkStatus: 'Draft' }), dateModified: d.updated || site.updated });
    // 问答结构化数据与页面正文用同一份 front matter 生成，C18 会逐条比对
    if (d.faq) out.push({ '@type': 'FAQPage', mainEntity: d.faq.map((x) => ({ '@type': 'Question', name: x.q, url: abs(d.page.url) + '#' + x.id, acceptedAnswer: { '@type': 'Answer', text: md.render(x.a).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim() } })) });
    if (d.page.url !== '/') out.push({ '@type': 'BreadcrumbList', itemListElement: [{ name: '首页', url: '/' }, ...(d.section ? [d.section] : []), { name: d.crumb || d.title, url: d.page.url }].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.url) })) });
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': out }).replace(/</g, '\\u003c');
  });
  return { dir: { input: 'content', includes: '../templates', data: '../data', output: 'dist' }, markdownTemplateEngine: false, htmlTemplateEngine: 'njk' };
}
