/* 文章阅读进度条 */
(function () {
  var bar = document.getElementById('progress'), body = document.querySelector('.story-body .prose'), queued = false;
  if (!bar || !body) return;
  function draw() {
    queued = false;
    var r = body.getBoundingClientRect(), span = r.height - innerHeight * 0.6;
    bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, (innerHeight * 0.4 - r.top) / Math.max(1, span))) + ')';
  }
  function ask() { if (!queued) { queued = true; requestAnimationFrame(draw); } }
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); draw();
})();
