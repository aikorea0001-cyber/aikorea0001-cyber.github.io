/* 메인 첫 슬라이드 배경 영상 (2026-12-29)
   넓은 화면에서만 영상을 불러오고, 휴대폰·데이터 절약·동작 줄이기 설정에서는 기존 사진을 그대로 쓴다. */
(function () {
  var src = document.currentScript.src.replace(/hero-video\.js.*$/, 'img/main/hero_bg.mp4?v=20261229e');
  var net = navigator.connection || {};
  if (!window.matchMedia('(min-width: 1024px)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches || net.saveData) return;
  function start() {
    var img = document.querySelector('.mv_wrap img.mv_img[src$="mv04_bg.jpg"]');
    if (!img) return;
    var li = img.parentNode, v = document.createElement('video'), css = document.createElement('style');
    css.textContent =
      '.hero_bgv,.hero_bgv_dim{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;transition:opacity .8s;pointer-events:none}' +
      '.hero_bgv{object-fit:cover;object-position:center 78%}' +
      '.hero_bgv_dim{background:linear-gradient(90deg,rgba(6,18,48,.78),rgba(6,18,48,.55) 60%,rgba(6,18,48,.45))}' +
      '.hero_on .hero_bgv,.hero_on .hero_bgv_dim{opacity:1}';
    document.head.appendChild(css);
    v.className = 'hero_bgv'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.src = src;
    var dim = document.createElement('div'); dim.className = 'hero_bgv_dim';
    img.insertAdjacentElement('afterend', v); v.insertAdjacentElement('afterend', dim);
    v.addEventListener('playing', function () { li.classList.add('hero_on'); });
    v.addEventListener('error', function () { li.classList.remove('hero_on'); });
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    /* 다른 슬라이드로 넘어가거나 화면 밖이면 멈추고, 돌아오면 처음부터 재생 */
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) {
      if (e[e.length - 1].isIntersecting) { v.currentTime = 0; play(); } else v.pause();
    }).observe(li);
    else play();
  }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
