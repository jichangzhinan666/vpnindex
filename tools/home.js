/* 首页小工具：按流量、预算和周期列出可满足的套餐。只在本页计算，不请求网络，不保存。 */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('home-data').textContent);
  var $ = function (id) { return document.getElementById(id); };
  var MONTHS = { month: 1, quarter: 3, half: 6, year: 12 }, NAMES = { month: '月付', quarter: '季付', half: '半年付', year: '年付' };
  function money(v) { return '¥' + +(Math.round((v + 1e-9) * 100) / 100).toFixed(2); }
  function run() {
    var need = Number($('h-need').value), raw = $('h-budget').value.trim(), budget = raw === '' ? null : Number(raw), cycle = $('h-cycle').value, out = $('h-out');
    out.textContent = '';
    if (!(need > 0)) { $('h-count').textContent = '请填写大于 0 的流量。'; return; }
    if (budget !== null && !(budget >= 0)) { $('h-count').textContent = '预算请填数字，或留空。'; return; }
    var unknown = 0;
    var rows = D.map(function (b) {
      var fit = b.plans.filter(function (p) { return p.gb >= need; }), priced = fit.filter(function (p) { return p.p[cycle] != null; });
      if (fit.length && !priced.length) unknown++;
      var p = priced.sort(function (x, y) { return x.p[cycle] - y.p[cycle] || y.gb - x.gb; })[0];
      return p && { b: b, p: p, pay: p.p[cycle] };
    }).filter(function (r) { return r && (budget === null || r.pay <= budget); })
      .sort(function (x, y) { return x.pay - y.pay || y.p.gb - x.p.gb || x.b.name.localeCompare(y.b.name, 'zh-Hans-CN'); });
    $('h-count').textContent = '符合条件 ' + rows.length + ' 家' + (rows.length > 5 ? '，下面是付款最少的 5 家' : '') + '。只按价格排列，不是推荐。' + (unknown ? '另有 ' + unknown + ' 家流量够用，但资料没有写' + NAMES[cycle] + '价格。' : '');
    if (!rows.length) { var e = document.createElement('li'); e.textContent = '没有符合条件的套餐。可以提高预算、减少流量，或换一个周期。'; out.appendChild(e); return; }
    rows.slice(0, 5).forEach(function (r) {
      var li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('span'), m = MONTHS[cycle];
      a.href = '/brands/' + r.b.slug + '/'; a.textContent = r.b.name + ' ' + r.p.n;
      s.textContent = '一次付 ' + money(r.pay) + (m > 1 ? '（折合约 ' + money(r.pay / m) + ' 每月）' : '') + '，每月 ' + r.p.gb + ' GB';
      li.appendChild(a); li.appendChild(s); out.appendChild(li);
    });
  }
  $('home-tool').addEventListener('input', run);
  $('home-tool').addEventListener('submit', function (e) { e.preventDefault(); run(); });
  run();
})();
