/* 방문·읽기 기록 (Google Analytics 4 + Microsoft Clarity)
   아래 두 ID를 채우면 켜지고, 비어 있으면 아무 일도 하지 않는다.
   주소 끝에 ?andebug 를 붙이면 보내는 기록을 콘솔에 보여준다. */
(function () {
  var GA_ID = 'G-PDWW8HP976';     // 예: 'G-XXXXXXXXXX'
  var CLARITY_ID = 'zqg1zy9yz1';  // 예: 'abcd1234ef'

  var qs = new URLSearchParams(location.search);
  var DEBUG = qs.has('andebug');
  var log = window.__anLog = [];
  /* 실제 사이트에서만 보낸다 (로컬 확인 기록이 섞이지 않게) */
  if (location.hostname !== 'yoojinlee-uxui.github.io') { GA_ID = ''; CLARITY_ID = ''; }

  /* 내 기기 제외: ?notrack=1 로 한 번 열면 이 브라우저 방문은 기록하지 않는다 (?notrack=0 으로 해제) */
  var OPT = 'an_optout', optedOut = false;
  try {
    var nt = qs.get('notrack');
    if (nt === '1') { localStorage.setItem(OPT, '1'); alert('이 기기(브라우저)의 방문은 이제 기록되지 않아요.'); }
    if (nt === '0') { localStorage.removeItem(OPT); alert('이 기기(브라우저)의 방문을 다시 기록해요.'); }
    optedOut = localStorage.getItem(OPT) === '1';
  } catch (e) {}
  window.__anOptOut = optedOut;
  if (optedOut) { GA_ID = ''; CLARITY_ID = ''; }

  if (!GA_ID && !CLARITY_ID && !DEBUG) return;

  /* 도구 불러오기 */
  if (GA_ID) {
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', GA_ID);
  }
  if (CLARITY_ID) {
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', CLARITY_ID);
  }

  var page = location.pathname.replace(/\/$/, '').split('/').pop() || 'home';

  function send(name, params) {
    params = params || {};
    params.page = page;
    log.push([name, params]);
    if (DEBUG) console.log('[analytics]', name, params);
    if (GA_ID && window.gtag) gtag('event', name, params);
    if (CLARITY_ID && window.clarity) {
      clarity('event', name);
      if (params.section) clarity('set', 'last_section', params.section);
    }
  }

  /* 어느 회사 링크로 들어왔는지: ?ref=toss (첫 방문 값을 기억) */
  var ref = qs.get('ref');
  try {
    if (ref) localStorage.setItem('an_ref', ref);
    ref = ref || localStorage.getItem('an_ref');
  } catch (e) {}
  if (ref) {
    if (GA_ID) gtag('set', 'user_properties', { ref: ref });
    if (CLARITY_ID) clarity('set', 'ref', ref);
    send('ref_visit', { ref: ref });
  }

  function ready(fn) { document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn(); }

  ready(function () {
    /* 섹션별로 실제로 읽었는지: 화면에 2초 이상 머문 섹션 */
    var seen = {};
    var timers = new Map();
    var targets = document.querySelectorAll('main header, main section');
    function label(el) {
      var c = el.querySelector('.caption');
      var h = el.querySelector('h1, h2, h3') || el.querySelector('img[alt]');
      var t = (c ? c.textContent.trim() : '') + (h ? ' | ' + (h.alt || h.textContent).trim().slice(0, 40) : '');
      return t || el.tagName.toLowerCase();
    }
    if ('IntersectionObserver' in window && targets.length) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var el = en.target, name = label(el);
          if (seen[name]) return;
          if (en.isIntersecting) {
            timers.set(el, setTimeout(function () {
              seen[name] = 1;
              send('section_read', { section: name });
            }, 2000));
          } else if (timers.has(el)) {
            clearTimeout(timers.get(el)); timers.delete(el);
          }
        });
      }, { threshold: 0.35 });
      targets.forEach(function (el) { io.observe(el); });
    }

    /* 얼마나 내려 봤는지: 25 / 50 / 75 / 100% */
    var marks = [25, 50, 75, 100], hit = {};
    function onScroll() {
      var d = document.documentElement;
      var pct = (window.scrollY + window.innerHeight) / d.scrollHeight * 100;
      marks.forEach(function (m) {
        if (!hit[m] && pct >= m - 1) { hit[m] = 1; send('scroll_depth', { percent: m }); }
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* 클릭: 이력서 PDF, 프로젝트 이동, 외부 링크 */
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/\.pdf(\?|$)/i.test(href)) send('resume_download', { file: href.split('/').pop() });
      else if (/\/projects\//.test(href)) send('project_click', { to: href.replace(/\/$/, '').split('/').pop() });
      else if (/^mailto:/.test(href)) send('email_click', {});
      else if (/^https?:/.test(href) && a.host !== location.host) send('outbound_click', { to: a.host });
    });

    /* 실제로 화면을 보고 있던 시간(초) */
    var active = 0, last = Date.now(), visible = !document.hidden, sentTime = false;
    document.addEventListener('visibilitychange', function () {
      if (visible) active += Date.now() - last;
      visible = !document.hidden; last = Date.now();
      if (document.hidden) flush();
    });
    function flush() {
      if (sentTime) return;
      if (visible) { active += Date.now() - last; last = Date.now(); }
      var sec = Math.round(active / 1000);
      if (sec < 3) return;
      sentTime = true;
      send('read_time', { seconds: sec });
    }
    window.addEventListener('pagehide', flush);
  });
})();
