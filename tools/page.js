/* 卡片与问答的小交互：复制优惠码、勾选对比、按锚点展开问题。不请求网络，不保存任何内容；没有脚本时正文与链接照常可用。 */
(function () {
  'use strict';
  var all = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var MAX = 4, chosen = [], bar;

  function tell(btn, text) {
    var old = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', old); btn.textContent = text;
    clearTimeout(btn._t); btn._t = setTimeout(function () { btn.textContent = old; }, 2400);
  }
  /* 旧浏览器或没有剪贴板权限时的写法 */
  function oldCopy(text) {
    var t = document.createElement('textarea'), done = false; t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:-999px';
    document.body.appendChild(t); t.select(); try { done = document.execCommand('copy'); } catch (e) { done = false; } t.remove(); return done;
  }
  all('[data-copy]').forEach(function (btn) {
    btn.setAttribute('aria-live', 'polite');
    btn.addEventListener('click', function () {
      var code = btn.getAttribute('data-copy'), ok = function () { tell(btn, '已复制 ' + code); }, fail = function () { if (oldCopy(code)) ok(); else tell(btn, '请手动复制：' + code); btn.focus(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, fail); else fail();
    });
  });

  function draw() {
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'cmp-bar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '品牌对比');
      bar.innerHTML = '<p role="status"></p><a class="btn dark"></a><button type="button" class="btn line">清空</button>';
      bar.querySelector('button').addEventListener('click', function () { chosen = []; draw(); });
      document.body.appendChild(bar);
    }
    bar.hidden = !chosen.length; document.body.classList.toggle('has-bar', !!chosen.length);
    bar.querySelector('p').textContent = '已选 ' + chosen.map(function (x) { return x.name; }).join('、') + (chosen.length < 2 ? '，再选一家就能对比' : chosen.length === MAX ? '，最多四家' : '');
    var go = bar.querySelector('a'); go.textContent = '去对比'; go.hidden = chosen.length < 2; go.href = '/tools/#compare=' + chosen.map(function (x) { return x.slug; }).join(',');
    all('[data-compare]').forEach(function (a) { var on = chosen.some(function (x) { return x.slug === a.getAttribute('data-compare'); }); a.setAttribute('aria-pressed', on); a.textContent = on ? '已加入，点按移除' : '加入品牌对比'; });
  }
  all('[data-compare]').forEach(function (a) {
    a.setAttribute('role', 'button'); a.setAttribute('aria-pressed', 'false');
    var toggle = function (e) {
      e.preventDefault(); var slug = a.getAttribute('data-compare'), i = chosen.map(function (x) { return x.slug; }).indexOf(slug);
      if (i > -1) chosen.splice(i, 1); else if (chosen.length < MAX) chosen.push({ slug: slug, name: a.getAttribute('data-name') }); else { tell(a, '最多四家'); return; }
      draw();
    };
    a.addEventListener('click', toggle);
    a.addEventListener('keydown', function (e) { if (e.key === ' ') toggle(e); });
  });

  /* 问答：链接带 #q- 时展开对应问题；可一次展开或收起全部 */
  function openHash() { var id = decodeURIComponent(location.hash.slice(1)), t = id && document.getElementById(id); if (t && t.tagName === 'DETAILS') { t.open = true; t.scrollIntoView(); } }
  window.addEventListener('hashchange', openHash); openHash();
  var qa = all('details.qa'), sw = document.getElementById('qa-all');
  if (sw && qa.length) {
    sw.hidden = false;
    sw.addEventListener('click', function () { var open = qa.some(function (d) { return !d.open; }); qa.forEach(function (d) { d.open = open; }); sw.textContent = open ? '全部收起' : '全部展开'; });
  }
})();
