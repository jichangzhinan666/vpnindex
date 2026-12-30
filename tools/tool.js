/* 工具逻辑：全部在本页计算，不请求网络。只有付款前检查的勾选状态写入 localStorage，可以清空。 */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('tool-data').textContent);
  var $ = function (id) { return document.getElementById(id); };
  var NA = '资料未公布';
  var CYCLES = [['month', '月付', 1], ['quarter', '季付', 3], ['half', '半年付', 6], ['year', '年付', 12], ['y2', '两年付', 24], ['y3', '三年付', 36]];
  var SAMPLE = { quarter: 0.95, half: 0.9, year: 0.85, y2: 0.8, y3: 0.75 };

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function trim(v, d) { return String(+(Math.round((v + 1e-9) * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d)); }
  function yuan(v) { return '¥' + trim(v, 2); }
  function unit(price, gb) { return '约 ¥' + (Math.round((price / gb + 1e-9) * 1000) / 1000).toFixed(3) + '/GB'; }
  function checked(name) { return Array.prototype.slice.call(document.querySelectorAll('input[name="' + name + '"]:checked')).map(function (i) { return i.value; }); }
  function all(want, have) { return want.every(function (w) { return have.indexOf(w) > -1; }); }
  function dl(pairs) {
    return el('dl', { class: 'facts' }, pairs.map(function (p) { return el('div', {}, [el('dt', { text: p[0] }), el('dd', { text: p[1] || NA })]); }));
  }
  function promo(b) {
    return el('p', { class: 'promo' }, [
      el('a', { class: 'btn', href: b.link, rel: 'sponsored nofollow noopener', target: '_blank', text: '前往' + b.name.replace(/^([\x21-\x7e])/, ' $1').replace(/([\x21-\x7e])$/, '$1 ') + '结算页' }),
      el('span', { class: 'tag', text: '推广链接' })
    ]);
  }
  function fill(box, nodes) { box.textContent = ''; nodes.forEach(function (n) { box.appendChild(n); }); }
  function per(c) { return CYCLES.filter(function (x) { return x[0] === c; })[0]; }
  function note(b) { return el('p', { class: 'fine', text: '资料核对日期 ' + b.checked + '；以结算页为准。' }); }

  /* 1 按用量筛选 */
  function pick(b, need, cycle) {
    return b.plans.filter(function (p) { return p.gb >= need && p.p[cycle] != null; }).sort(function (x, y) { return x.p[cycle] - y.p[cycle] || y.gb - x.gb; })[0];
  }
  // 返回 null 表示资料写明不符合；doubts 不为空表示资料没有写明，需要先问
  function judge(b, q) {
    var c = q.cycle, p = pick(b, q.need, c), doubts = [], why = [];
    if (!p) { c = 'month'; p = pick(b, q.need, c); if (!p) return null; doubts.push('资料没有写' + per(q.cycle)[1] + '价格，下面显示月付价'); }
    var pay = p.p[c], months = per(c)[2];
    if (q.budget != null && pay > q.budget) return null;
    why.push('每月 ' + p.t + '，不少于需要的 ' + q.need + ' GB');
    if (q.budget != null) why.push('一次付 ' + yuan(pay) + '，不超过 ' + yuan(q.budget));
    var i, w;
    for (i = 0; i < q.pay.length; i++) { w = q.pay[i]; if (b.pay.indexOf(w) > -1) why.push('可直接用' + w); else if (b.payContact.indexOf(w) > -1) doubts.push(w + '要先联系客服'); else return null; }
    q.sys.forEach(function (x) { if (b.sys.indexOf(x) > -1) why.push('写明支持 ' + x); else doubts.push('资料没有写支持 ' + x); });
    q.ai.forEach(function (x) { if (b.ai.indexOf(x) > -1) why.push('品牌列出 ' + x); else doubts.push('资料没有列出 ' + x); });
    if (q.refund) { if (b.refundLevel === 'yes') why.push('写明可退款，有条件'); else if (b.refundLevel === 'ask') doubts.push('退款要问客服'); else return null; }
    return { b: b, p: p, c: c, pay: pay, u: pay / months / p.gb, why: why, doubts: doubts };
  }
  function filterBrands(q) {
    return D.brands.map(function (b) { return judge(b, q); }).filter(function (r) { return r && (q.unknown || !r.doubts.length); })
      .sort(function (x, y) { return (x.doubts.length ? 1 : 0) - (y.doubts.length ? 1 : 0) || (q.sort === 'unit' ? x.u - y.u : x.pay - y.pay) || x.pay - y.pay || x.b.name.localeCompare(y.b.name, 'zh-Hans-CN'); });
  }
  function runFilter() {
    var needRaw = $('f-need').value.trim(), budRaw = $('f-budget').value.trim(), err = $('f-error');
    var need = Number(needRaw), bud = budRaw === '' ? null : Number(budRaw);
    if (needRaw === '' || !(need > 0)) { err.textContent = '请填写大于 0 的流量（GB）。'; $('f-need').setAttribute('aria-invalid', 'true'); $('f-count').textContent = '等待有效的流量数值。'; fill($('f-out'), []); return; }
    if (bud !== null && !(bud >= 0)) { err.textContent = '预算请填数字，或留空。'; $('f-count').textContent = '等待有效的预算数值。'; fill($('f-out'), []); return; }
    err.textContent = ''; $('f-need').removeAttribute('aria-invalid');
    var q = { need: need, budget: bud, cycle: $('f-cycle').value, pay: checked('f-pay'), sys: checked('f-sys'), ai: checked('f-ai'), refund: $('f-refund').checked, unknown: $('f-unknown').checked, sort: $('f-sort').value };
    var rows = filterBrands(q), hidden = q.unknown ? 0 : filterBrands(Object.assign({}, q, { unknown: true })).length - rows.length, sure = rows.filter(function (r) { return !r.doubts.length; }).length;
    $('f-count').textContent = '符合条件 ' + sure + ' 家（共 ' + D.brands.length + ' 家）' + (rows.length > sure ? '，另有 ' + (rows.length - sure) + ' 家资料没有写明，排在后面' : '') + '。顺序只按价格，不是排名。' + (hidden ? '还有 ' + hidden + ' 家因为资料没有写明而未显示。' : '');
    fill($('f-out'), rows.length ? rows.map(function (r) {
      var b = r.b, p = r.p, m = per(r.c);
      return el('article', { class: 'result', 'data-brand': b.name }, [
        el('div', { class: 'result-top' }, [
          el('div', {}, [el('h3', {}, [el('a', { href: '/brands/' + b.slug + '/', text: b.name })]), el('p', { class: 'plan', text: p.n + '：' + p.t + '/月' + (p.limited ? '（资料写明限时开放）' : '') })]),
          el('div', { class: 'price' }, [el('strong', { text: yuan(r.pay) }), el('span', { text: r.c === 'month' ? '月付价' : m[1] + '，一次付清' }), r.c === 'month' ? null : el('span', { text: '折合约 ' + yuan(r.pay / m[2]) + '/月' }), el('span', { text: unit(r.pay / m[2], p.gb) })])
        ]),
        el('p', { class: 'why', text: '符合：' + r.why.join('；') + '。' }),
        r.doubts.length ? el('p', { class: 'why doubt', text: '待确认：' + r.doubts.join('；') + '。' }) : null,
        el('p', { class: 'why', text: '限制：' + (b.limits || NA) }),
        el('details', {}, [el('summary', { text: '查看' + b.name + '的资料字段' }), dl([
          ['节点数（资料）', b.nodes], ['付款方式', b.payRaw], ['退款（资料写法）', b.refund], ['试用（资料写法）', b.trial],
          ['支持系统', b.sysRaw], ['协议', b.proto], ['AI 工具（品牌声明）', b.aiRaw], ['流媒体（品牌声明）', b.stRaw]
        ])]),
        promo(b), note(b)
      ]);
    }) : [el('p', { class: 'empty', text: '没有符合全部条件的机场。可以放宽预算、换一个周期、减少付款与客户端条件，或勾选“包括资料没有写明的”。' })]);
  }

  /* 2 单价与周期计算 */
  function cycles(price, gb, listed, disc) {
    return CYCLES.map(function (c) {
      var k = c[0], months = c[2], total = null, how = '';
      if (listed && listed[k] != null) { total = listed[k]; how = '资料标价'; }
      else if (disc && disc[k] != null && k !== 'month') { total = price * months * disc[k]; how = listed ? '约，按资料折扣计算' : '约，按示例折扣计算'; }
      else if (k === 'month') { total = price; how = '输入值'; }
      return { k: k, label: c[1], months: months, total: total, how: how, per: total == null ? null : total / months, unit: total == null ? null : total / months / gb };
    });
  }
  function brandOf(name) { return D.brands.filter(function (b) { return b.name === name; })[0]; }
  function chosen(b) { var v = $('c-plan').value; return v.charAt(0) === 's' ? { small: b.small[+v.slice(1)] } : { plan: b.plans[+v || 0] }; }
  function syncPlans() {
    var b = brandOf($('c-brand').value), s = $('c-plan');
    s.textContent = ''; $('c-plan-wrap').hidden = !b; $('c-price').readOnly = $('c-gb').readOnly = !!b;
    if (!b) return;
    b.plans.forEach(function (p, i) { s.appendChild(el('option', { value: i, text: p.n + '（' + p.t + '/月）' })); });
    b.small.forEach(function (p, i) { s.appendChild(el('option', { value: 's' + i, text: (p.k === 'pack' ? '流量包 ' : '年付小包 ') + p.n + '（' + p.t + (p.k === 'pack' ? '，一次性）' : '/月）') })); });
    syncPlan();
  }
  function syncPlan() { var b = brandOf($('c-brand').value); if (!b) return; var c = chosen(b); $('c-price').value = c.small ? c.small.p : c.plan.p.month; $('c-gb').value = (c.small || c.plan).gb; }
  function runCalc() {
    var b = brandOf($('c-brand').value), price = Number($('c-price').value), gb = Number($('c-gb').value), body = $('c-out');
    if (!(price > 0) || !(gb > 0)) { $('c-error').textContent = '价格与流量都要填大于 0 的数字。'; $('c-mode').textContent = '等待有效输入。'; fill(body, []); return; }
    $('c-error').textContent = '';
    var c = b ? chosen(b) : null, tail = b ? '资料核对日期 ' + b.checked + '；以结算页为准。' : '', rows;
    if (c && c.small && c.small.k === 'pack') {
      $('c-mode').textContent = b.name + ' ' + c.small.n + '：一次性流量，用完为止，没有月价，不能和按月重置的套餐直接比单价。' + tail;
      rows = [{ k: 'pack', label: '一次性', total: price, how: '资料标价', all: gb, unit: price / gb, noMonth: true }];
    } else if (c && c.small) {
      $('c-mode').textContent = b.name + ' ' + c.small.n + '：只能一次付清一年，不能按月付。' + tail;
      rows = [{ k: 'year', label: '年付', months: 12, total: price, how: '资料标价', per: price / 12, all: gb * 12, unit: price / 12 / gb }];
    } else {
      $('c-mode').textContent = b ? b.name + ' ' + c.plan.n + '：优先显示资料标价；资料没有写明的周期显示“资料未公布”。' + tail
        : '示例，非资料规则：季付 95 折、半年付 9 折、年付 85 折、两年付 8 折、三年付 75 折。';
      rows = cycles(price, gb, c ? c.plan.p : null, b ? b.disc : SAMPLE).map(function (r) { r.all = gb * r.months; return r; });
    }
    fill(body, rows.map(function (r) {
      var no = r.total == null;
      return el('tr', { 'data-cycle': r.k }, [
        el('th', { scope: 'row', text: r.label }),
        el('td', { 'data-label': '一次付款', text: no ? NA : yuan(r.total) }),
        el('td', { 'data-label': '折合月价', text: r.noMonth ? '不适用' : no ? NA : (r.k === 'month' ? yuan(r.per) : '折合约 ' + yuan(r.per)) }),
        el('td', { 'data-label': '周期内总流量', text: no ? NA : trim(r.all, 1) + ' GB' }),
        el('td', { 'data-label': '每 GB 单价', text: no ? NA : (r.noMonth ? unit(r.total, gb) : unit(r.per, gb)) }),
        el('td', { 'data-label': '口径', text: no ? NA : r.how })
      ]);
    }));
  }

  /* 3 付款与 AI 速查 */
  function runLookup() {
    var q = $('l-q').value.trim().toLowerCase(), pay = checked('l-pay'), ai = checked('l-ai'), st = checked('l-st');
    var rows = D.brands.filter(function (b) {
      return (!q || (b.name + ' ' + b.alias).toLowerCase().indexOf(q) > -1) && all(pay, b.pay) && all(ai, b.ai) && all(st, b.st);
    });
    $('l-count').textContent = '符合条件 ' + rows.length + ' 家（共 ' + D.brands.length + ' 家），按名称排列。';
    fill($('l-out'), rows.length ? rows.map(function (b) {
      return el('article', { class: 'result', 'data-brand': b.name }, [el('h3', { text: b.name }), dl([
        ['付款方式与备注', b.payRaw + (b.payContact.length ? '（' + b.payContact.join('、') + '不计入筛选）' : '')], ['AI 工具（品牌声明）', b.aiRaw], ['流媒体（品牌声明）', b.stRaw], ['客服渠道', b.support]
      ]), note(b)]);
    }) : [el('p', { class: 'empty', text: '没有符合全部条件的机场。' })]);
  }

  /* 4 付款前检查：勾选状态只存在本机 */
  var KEY = 'vpnindex-check';
  function boxes() { return Array.prototype.slice.call(document.querySelectorAll('input[name="k"]')); }
  function loadCheck() { try { var v = JSON.parse(localStorage.getItem(KEY) || '[]'); boxes().forEach(function (b, i) { b.checked = v.indexOf(i) > -1; }); } catch (e) { /* 浏览器禁止存储时，只在当前页面有效 */ } }
  function runCheck() {
    var a = boxes(), on = []; a.forEach(function (b, i) { if (b.checked) on.push(i); });
    $('k-count').textContent = on.length === a.length ? '全部 ' + a.length + ' 项都已勾选。付款前请再看一眼结算页金额。' : '已勾选 ' + on.length + ' 项，还有 ' + (a.length - on.length) + ' 项。';
    try { if (on.length) localStorage.setItem(KEY, JSON.stringify(on)); else localStorage.removeItem(KEY); } catch (e) { /* 同上 */ }
  }

  /* 5 品牌对比 */
  var SLOTS = ['m-1', 'm-2', 'm-3', 'm-4'];
  function first(b) { return b.plans.filter(function (p) { return !p.limited; }).sort(function (x, y) { return x.p.month - y.p.month; })[0]; }
  function sizes(list) { return list.length ? list.map(function (p) { return p.n + '：' + p.t + '，' + yuan(p.p); }).join('；') : ''; }
  var FIELDS = [
    ['起步档，付一个月', function (b) { var p = first(b); return yuan(p.p.month) + '，每月 ' + p.t; }],
    ['起步档每 GB', function (b) { var p = first(b); return unit(p.p.month, p.gb); }],
    ['起步档年付，一次付清', function (b) { var y = first(b).p.year; return y == null ? '' : yuan(y) + '，折合约 ' + yuan(y / 12) + '/月'; }],
    ['全部周期套餐（月付）', function (b) { return b.plans.map(function (p) { return p.t + ' ' + yuan(p.p.month) + (p.limited ? '（限时）' : ''); }).join('；'); }],
    ['年付小包', function (b) { return sizes(b.small.filter(function (p) { return p.k === 'yearly'; })); }],
    ['一次性流量包', function (b) { return sizes(b.small.filter(function (p) { return p.k === 'pack'; })); }],
    ['节点（资料）', function (b) { return b.nodes; }], ['线路（资料写法）', function (b) { return b.line; }], ['协议', function (b) { return b.proto; }],
    ['支持系统', function (b) { return b.sysRaw; }], ['设备数', function (b) { return b.dev; }], ['付款方式', function (b) { return b.payRaw; }],
    ['退款（资料写法）', function (b) { return b.refund; }], ['试用', function (b) { return b.trial; }], ['客服', function (b) { return b.support; }], ['优惠码', function (b) { return b.coupon; }],
    ['AI 工具（品牌声明）', function (b) { return b.aiRaw; }], ['不太适合（资料写法）', function (b) { return b.limits; }], ['资料核对日期', function (b) { return b.checked; }]
  ];
  function picked() { return SLOTS.map(function (id) { return $(id).value; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).map(function (v) { return D.brands.filter(function (b) { return b.slug === v; })[0]; }).filter(Boolean); }
  function runCompare() {
    var list = picked(), out = $('m-out'), ok = list.length > 1;
    $('m-copy').disabled = $('m-link').disabled = !ok; $('m-done').textContent = '';
    if (!ok) { $('m-count').textContent = '请选两到四家不同的品牌。'; fill(out, []); return; }
    var gbs = list.map(function (b) { return first(b).gb; }), same = gbs.every(function (g) { return g === gbs[0]; });
    $('m-count').textContent = '正在对比 ' + list.map(function (b) { return b.name; }).join('、') + '。' + (same ? '' : '起步档的流量不同，月付价不能直接比，请看每 GB 单价。');
    fill(out, [el('table', { class: 'versus' }, [
      el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', text: '字段' })].concat(list.map(function (b) { return el('th', { scope: 'col' }, [el('a', { href: '/brands/' + b.slug + '/', text: b.name })]); })))]),
      el('tbody', {}, FIELDS.map(function (f) { return el('tr', {}, [el('th', { scope: 'row', text: f[0] })].concat(list.map(function (b) { var v = f[1](b); return el('td', { text: v || NA, class: v ? null : 'na' }); }))); }))
    ])]);
  }
  function plain() {
    var list = picked();
    return [['字段'].concat(list.map(function (b) { return b.name; })).join('\t')].concat(FIELDS.map(function (f) { return [f[0]].concat(list.map(function (b) { return f[1](b) || NA; })).join('\t'); })).join('\n') + '\n价格以结算页为准。来源：' + link();
  }
  function link() { return location.origin + location.pathname + '#compare=' + picked().map(function (b) { return b.slug; }).join(','); }
  function copy(text, what) {
    var say = function (t) { $('m-done').textContent = t; }, fail = function () { say('浏览器不允许自动复制，请手动选取。'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { say('已复制' + what + '。'); }, fail); else fail();
  }
  function fromHash() {
    var m = /^#compare=([\w,-]+)$/.exec(location.hash); if (!m) return;
    m[1].split(',').slice(0, 4).forEach(function (v, i) { $(SLOTS[i]).value = v; });
    runCompare(); if ($('compare-tool').scrollIntoView) $('compare-tool').scrollIntoView();
  }

  function bind(form, fn) { form.addEventListener('input', fn); form.addEventListener('change', fn); form.addEventListener('submit', function (e) { e.preventDefault(); fn(); }); form.addEventListener('reset', function () { setTimeout(function () { if (form.id === 'calc') syncPlans(); fn(); }, 0); }); }
  $('c-brand').addEventListener('change', syncPlans);
  $('c-plan').addEventListener('change', syncPlan);
  $('m-copy').addEventListener('click', function () { copy(plain(), '对比结果'); });
  $('m-link').addEventListener('click', function () { copy(link(), '链接'); });
  window.addEventListener('hashchange', fromHash);
  bind($('filter'), runFilter); bind($('calc'), runCalc); bind($('lookup'), runLookup); bind($('check'), runCheck); bind($('compare'), runCompare);
  loadCheck(); syncPlans(); runFilter(); runCalc(); runLookup(); runCheck(); runCompare(); fromHash();
})();
