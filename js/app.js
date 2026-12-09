/* S-Class MOAP screens: app logic. Vanilla JS, no build step.
   Query params: screen=main|passenger|rear_l|rear_r, cb=<LSL http-in URL>, k=<token>, name, theme, accent, lang, owner.
   Commands go one way to the car, two ways at once (the LSL relay dedups on i+s):
     1. GET <cb>?s=<seq>&i=<instance>&sc=<screen>&k=<token>&c=<cmd>&a=<arg>  (fetch no-cors, Image fallback)
     2. location.hash = '#s=<seq>&i=<instance>&c=<cmd>&a=<arg>&h=<last 3 commands>'  (same-document navigation:
        the viewer reports it to the region, the script reads it from PRIM_MEDIA_CURRENT_URL; audio keeps playing). */
(function () {
  'use strict';
  var D = window.SCLASS_DATA, L10N = window.SCLASS_I18N;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var enc = encodeURIComponent;
  var clamp = function (x, a, b) { return Math.max(a === undefined ? 0 : a, Math.min(b === undefined ? 1 : b, x)); };

  /* ------------------------------------------------------------ storage */
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem('sclass.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('sclass.' + k, JSON.stringify(v)); } catch (e) { /* storage off */ } },
    del: function (k) { try { localStorage.removeItem('sclass.' + k); } catch (e) { /* storage off */ } }
  };

  /* ------------------------------------------------------------ params + settings */
  var qs = new URLSearchParams(location.search);
  var SCREENS = ['main', 'passenger', 'rear_l', 'rear_r'];
  var SCREEN = SCREENS.indexOf((qs.get('screen') || '').toLowerCase()) >= 0 ? qs.get('screen').toLowerCase() : 'main';
  var CB = (qs.get('cb') || '').trim();
  var TOKEN = qs.get('k') || '';
  var OWNER = (qs.get('owner') || '').slice(0, 32);
  var IN_CAR = qs.has('screen') || !!CB;
  // An http:// callback cannot be reached from this https page (mixed content), so only the hash path is used then.
  var HTTP_OK = /^https:\/\//i.test(CB) || (!!CB && location.protocol === 'http:');
  var HEX = /^#[0-9a-f]{6}$/i;

  var S = {
    name: (qs.get('name') || '').trim() || LS.get('name', ''),
    theme: D.THEMES.indexOf(qs.get('theme')) >= 0 ? qs.get('theme') : LS.get('theme', 'dark'),
    accent: HEX.test(qs.get('accent') || '') ? qs.get('accent').toLowerCase() : LS.get('accent', '#2f6bff')
  };
  if (D.THEMES.indexOf(S.theme) < 0) S.theme = 'dark';
  if (!HEX.test(S.accent)) S.accent = '#2f6bff';
  // Values the car sent win, and become this viewer's local copy.
  if (qs.get('name')) LS.set('name', S.name);
  if (qs.get('theme')) LS.set('theme', S.theme);
  if (qs.get('accent')) LS.set('accent', S.accent);

  /* ------------------------------------------------------------ i18n */
  var LANG = 'en', LOCALE = 'en';
  function pickLang() {
    var want = (LS.get('lang', '') || qs.get('lang') || navigator.language || 'en').toLowerCase().slice(0, 2);
    LANG = L10N[want] ? want : 'en';
    var nav = navigator.language || 'en';
    LOCALE = nav.toLowerCase().indexOf(LANG) === 0 ? nav : LANG;
  }
  function t(k, vars) {
    var s = (L10N[LANG] && L10N[LANG][k]) || L10N.en[k] || k;
    if (vars) Object.keys(vars).forEach(function (v) { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  }
  function applyI18n() {
    $$('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
    document.documentElement.lang = LANG;
  }

  /* ------------------------------------------------------------ icons (inline SVG, 24x24) */
  var ICONS = {
    home: '<path d="M3.5 10.5 12 3.8l8.5 6.7V20a1 1 0 0 1-1 1h-4.8v-6.2H9.3V21H4.5a1 1 0 0 1-1-1z"/>',
    radio: '<rect x="3" y="8" width="18" height="12.5" rx="2.2"/><path d="M7 8 17 3.5"/><circle cx="15.5" cy="14.2" r="3"/><path d="M6.5 12.5h3.5M6.5 16h3.5"/>',
    yt: '<path d="M3.4 7.6c.3-1.6 1.5-2.6 3.1-2.8 1.8-.2 3.6-.3 5.5-.3s3.7.1 5.5.3c1.6.2 2.8 1.2 3.1 2.8.2 1.4.3 2.9.3 4.4s-.1 3-.3 4.4c-.3 1.6-1.5 2.6-3.1 2.8-1.8.2-3.6.3-5.5.3s-3.7-.1-5.5-.3c-1.6-.2-2.8-1.2-3.1-2.8-.2-1.4-.3-2.9-.3-4.4s.1-3 .3-4.4z"/><path class="f" d="m10 8.8 5.2 3.2-5.2 3.2z"/>',
    bulb: '<path d="M9.2 17.5h5.6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1 1.3 1 2.1v.1h5.2v-.1c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    car: '<path d="M5 17H3.5v-4.3L5.6 7.6A2 2 0 0 1 7.4 6.4h9.2a2 2 0 0 1 1.8 1.2l2.1 5.1V17H19"/><path d="M3.5 12.5h17"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M9.5 17h5"/>',
    sliders: '<path d="M4 6.5h9M18 6.5h2M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15.5" cy="6.5" r="2.2"/><circle cx="8.8" cy="12" r="2.2"/><circle cx="17" cy="17.5" r="2.2"/>',
    play: '<path class="f" d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z"/>',
    pause: '<rect class="f" x="6.5" y="5" width="4" height="14" rx="1"/><rect class="f" x="13.5" y="5" width="4" height="14" rx="1"/>',
    stop: '<rect class="f" x="6.5" y="6.5" width="11" height="11" rx="1.8"/>',
    heart: '<path d="M12 20.3S3.2 15 3.2 9.2A4.9 4.9 0 0 1 8 4.2c1.7 0 3.2.9 4 2.3.8-1.4 2.3-2.3 4-2.3a4.9 4.9 0 0 1 4.8 5c0 5.8-8.8 11.1-8.8 11.1z"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 5 5"/>',
    vol: '<path d="M4 9.5h3.4L12 5.3v13.4l-4.6-4.2H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.2 6.3a8.4 8.4 0 0 1 0 11.4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
    power: '<path d="M12 3.5v8M6.4 6.8a7.8 7.8 0 1 0 11.2 0"/>',
    amb: '<path d="M3 15.5c3-3.6 6-3.6 9 0s6 3.6 9 0"/><path d="M3 9.5c3-3.6 6-3.6 9 0s6 3.6 9 0" opacity=".55"/>',
    sunroof: '<rect x="4" y="3.5" width="16" height="17" rx="3"/><rect x="7" y="6.5" width="10" height="6.5" rx="1.2"/>',
    door: '<path d="M5 20.5V9.2L11 3.5h8v17z"/><path d="M5 11.5h14M15 14.5h2"/>',
    visor: '<path d="M3 5.5h18v5.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><path d="M7 9.5h5"/>',
    star: '<path d="m12 3.3 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.7l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
    trend: '<path d="m3.5 16.5 5.8-5.8 4 4 7.2-7.2"/><path d="M15 7.5h5.5V13"/>',
    bars: '<path d="M5 20V11M12 20V4.5M19 20v-6.5"/>',
    note: '<path d="M9 17.5V5.5l11-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    snow: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/><path d="m9.5 4 2.5 2 2.5-2M9.5 20l2.5-2 2.5 2"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    list: '<path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><circle class="f" cx="4.5" cy="6.5" r="1.2"/><circle class="f" cx="4.5" cy="12" r="1.2"/><circle class="f" cx="4.5" cy="17.5" r="1.2"/>',
    chev: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
    back: '<path d="M15 5.5 8.5 12l6.5 6.5"/>',
    fwd: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
    reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.2v4.5H15"/>',
    out: '<path d="M14 4.5h5.5V10M19.5 4.5 11 13"/><path d="M17 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1H10"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15.5H5.5A1.5 1.5 0 0 0 4 21zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v15.5h5.5A1.5 1.5 0 0 1 20 21z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle class="f" cx="12" cy="7.8" r="1"/>',
    tv: '<rect x="3" y="5.5" width="18" height="12.5" rx="2"/><path d="M8.5 21h7M9 2.5l3 3 3-3"/>',
    apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    upload: '<path d="M12 15.5V4M7 8.5 12 4l5 4.5"/><path d="M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5v-4M9.5 2.5h5M18.5 6.5 20 5"/>',
    wx: '<circle cx="9" cy="9" r="3.4"/><path d="M9 2.5v1.3M2.5 9h1.3M4.4 4.4l.9.9M13.6 4.4l-.9.9"/><path d="M8.5 19.5h9a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 8.6 13a3.3 3.3 0 0 0-.1 6.5z"/>',
    game: '<path d="M7.5 7h9a4.5 4.5 0 0 1 4.4 5.4l-.8 4a2.6 2.6 0 0 1-4.5 1.2L14 16h-4l-1.6 1.6a2.6 2.6 0 0 1-4.5-1.2l-.8-4A4.5 4.5 0 0 1 7.5 7z"/><path d="M8 10v3.5M6.25 11.75h3.5"/><circle class="f" cx="15.5" cy="10.8" r="1"/><circle class="f" cx="17.3" cy="12.8" r="1"/>',
    image: '<rect x="3" y="4.5" width="18" height="15" rx="2.2"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m3.5 17 5-5 4 4 2.5-2.5 5.5 5"/>'
  };
  function ico(n) { return '<svg viewBox="0 0 24 24" class="ico" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'; }
  function setIco(el, n) { if (el && el._ico !== n) { el.innerHTML = ico(n); el._ico = n; } }
  function fillIcons(root) { $$('[data-ico]', root).forEach(function (el) { setIco(el, el.getAttribute('data-ico')); }); }
  var CAT_ICON = { hiphop: 'mic', rnb: 'heart', news: 'globe', holiday: 'snow', classical: 'note', jazz: 'note', lofi: 'amb' };

  /* ------------------------------------------------------------ colour helpers */
  function hexRgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function rgbHex(r, g, b) { return '#' + [r, g, b].map(function (x) { return ('0' + Math.round(clamp(x, 0, 255)).toString(16)).slice(-2); }).join(''); }
  function hsvHex(h, s, v) {
    var f = function (n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return rgbHex(f(5) * 255, f(3) * 255, f(1) * 255);
  }
  function hexHsv(hex) {
    var c = hexRgb(hex).map(function (x) { return x / 255; }), r = c[0], g = c[1], b = c[2];
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return [h, mx ? d / mx : 0, mx];
  }
  function lum(hex) { var c = hexRgb(hex).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function palName(hex) { for (var i = 0; i < D.AMBIENT.length; i++) if (D.AMBIENT[i][1] === hex) return D.AMBIENT[i][0]; return t('set.custom'); }

  /* ------------------------------------------------------------ toast */
  var toastTimer = 0;
  function toast(msg) {
    var el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }
  function feedback(msg) { toast(IN_CAR ? msg : msg + ' · ' + t('pill.preview')); }
  function pulse(el) { if (!el) return; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

  /* ------------------------------------------------------------ command transport */
  var INST = Math.random().toString(36).slice(2, 6);
  var seq = 0, recent = [], httpChain = Promise.resolve();
  var sentLog = window.__sclassSent = [];
  function ping(u) {
    // Sequential so the car sees commands in order; each one waits for the previous reply (max 1.5 s).
    httpChain = httpChain.then(function () {
      return new Promise(function (done) {
        var finished = false, fin = function () { if (!finished) { finished = true; done(); } };
        setTimeout(fin, 1500);
        var img = function () { var i = new Image(); i.onload = i.onerror = fin; i.src = u; };
        try { fetch(u, { mode: 'no-cors', cache: 'no-store', keepalive: true }).then(fin, img); } catch (e) { img(); }
      });
    });
  }
  function send(c, a) {
    seq += 1; a = String(a);
    if (HTTP_OK) {
      ping(CB + (CB.indexOf('?') < 0 ? '?' : '&') + 's=' + seq + '&i=' + INST + '&sc=' + SCREEN +
        (TOKEN ? '&k=' + enc(TOKEN) : '') + '&c=' + enc(c) + '&a=' + enc(a));
    }
    // Hash path. History of the last 3 commands rides along in case the viewer coalesced a navigation.
    var base = location.href.split('#')[0];
    var hist = recent.slice(), h;
    for (;;) {
      h = 's=' + seq + '&i=' + INST + '&c=' + enc(c) + '&a=' + enc(a);
      if (hist.length) h += '&h=' + enc(hist.map(function (r) { return r.s + ',' + enc(r.c) + ',' + enc(r.a); }).join(';'));
      if (base.length + 1 + h.length <= 1000 || !hist.length) break;   // SL media URLs max out at 1024 chars
      hist.shift();
    }
    recent.push({ s: seq, c: c, a: a }); while (recent.length > 3) recent.shift();
    try { location.hash = h; } catch (e) { /* ignore */ }
    sentLog.push({ s: seq, c: c, a: a, t: Date.now() }); if (sentLog.length > 50) sentLog.shift();
  }

  /* ------------------------------------------------------------ navigation */
  var page = 'home';
  var MODS = {};                                              // apps in their own files (js/weather.js, clock.js, games.js, wallpaper.js)
  var SUBAPP = { weather: 1, clock: 1, games: 1, wallpaper: 1 };   // opened from the Apps page
  function go(p) {
    if (p === 'wallpaper' && SCREEN !== 'main') p = 'apps';   // only the driver's screen picks the passenger wallpaper
    if (page !== p && MODS[page] && MODS[page].hide) MODS[page].hide();
    if (p !== 'tv') document.body.classList.remove('tv-full');
    page = p;
    $$('.page').forEach(function (el) { el.classList.toggle('on', el.id === 'page-' + p); });
    $$('#rail button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-go') === (SUBAPP[p] ? 'apps' : p)); });
    if (p === 'tv') renderTV();
    if (p === 'apps') renderApps();
    if (MODS[p] && MODS[p].show) MODS[p].show();
    if (p === 'radio' && !rView) showRadio('featured');
    if (p === 'youtube') renderYTList();
    if (p === 'browser' && !web.url) renderWebStart();
    if (p === 'settings') renderSettings();
    LS.set('page.' + SCREEN, { p: p, ts: Date.now() });
  }
  document.addEventListener('click', function (e) { var g = e.target.closest('[data-go]'); if (g) go(g.getAttribute('data-go')); });

  /* ------------------------------------------------------------ clock + greeting */
  function greetKey(h) { return h >= 5 && h < 12 ? 'greet.morning' : h >= 12 && h < 17 ? 'greet.afternoon' : h >= 17 && h < 22 ? 'greet.evening' : 'greet.night'; }
  function renderGreeting() {
    var g = $('#hGreet'); g.textContent = t(greetKey(new Date().getHours())) + (S.name ? ', ' : '');
    if (S.name) { var b = document.createElement('b'); b.textContent = S.name; g.appendChild(b); }
  }
  var lastMin = -1;
  function tick() {
    var d = new Date();
    if (d.getMinutes() === lastMin) return;
    lastMin = d.getMinutes();
    var opts = { hour: 'numeric', minute: '2-digit' };
    $('#stClock').textContent = d.toLocaleTimeString(LOCALE, opts);
    var big = $('#hClock'); big.textContent = '';
    try {
      var parts = new Intl.DateTimeFormat(LOCALE, opts).formatToParts(d), main = '', per = '';
      parts.forEach(function (p) { if (p.type === 'dayPeriod') per = p.value; else main += p.value; });
      big.appendChild(document.createTextNode(main.trim()));
      if (per) { var s = document.createElement('small'); s.textContent = per; big.appendChild(s); }
    } catch (e) { big.textContent = d.toLocaleTimeString(LOCALE, opts); }
    $('#hDate').textContent = d.toLocaleDateString(LOCALE, { weekday: 'long', month: 'long', day: 'numeric' });
    renderGreeting();
    if (page === 'apps') renderApps();
  }

  /* ------------------------------------------------------------ logos */
  function hashHue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function genLogo(w, st) {
    var name = (st && st.name) || '';
    var ini = name.split(/\s+/).map(function (x) { return x.replace(/[^A-Za-z0-9]/g, ''); }).filter(Boolean).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase();
    var hue = hashHue(name);
    w.innerHTML = ''; w.classList.add('gen');
    w.style.background = 'linear-gradient(135deg, hsl(' + hue + ',68%,46%), hsl(' + ((hue + 40) % 360) + ',70%,28%))';
    if (ini) w.textContent = ini; else w.innerHTML = ico('note');
  }
  function paintLogo(w, st, fallbackIcon) {
    var key = st ? st.id + '|' + (st.logo || '') : 'icon:' + (fallbackIcon || 'note');
    if (w._logoKey === key) return;
    w._logoKey = key;
    w.classList.remove('gen'); w.style.background = ''; w.innerHTML = '';
    if (!st) { w.innerHTML = ico(fallbackIcon || 'note'); return; }
    if (st.logo) {
      var img = new Image(); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
      img.onerror = function () { genLogo(w, st); };
      img.src = st.logo; w.appendChild(img);
    } else genLogo(w, st);
  }
  function logoEl(st) { var w = document.createElement('div'); w.className = 'logo'; paintLogo(w, st); return w; }

  /* ------------------------------------------------------------ favourites */
  function favs() { return LS.get('favs', []); }
  function isFav(st) { return favs().some(function (f) { return f.id === st.id; }); }
  function slim(st) { return { id: st.id, name: st.name, url: st.url, logo: st.logo || '', meta: st.meta || '', uuid: st.uuid || '' }; }
  function toggleFav(st) {
    var f = favs(), i = -1;
    f.forEach(function (x, n) { if (x.id === st.id) i = n; });
    if (i >= 0) f.splice(i, 1); else f.unshift(slim(st));
    LS.set('favs', f.slice(0, 60));
    refreshFavMarks();
    if (rView === 'favs') showRadio('favs');
    renderHomeStations();
  }
  function refreshFavMarks() {
    var ids = {}; favs().forEach(function (f) { ids[f.id] = 1; });
    $$('[data-sid]').forEach(function (el) { var b = el.querySelector('.fav'); if (b) b.classList.toggle('on', !!ids[el.getAttribute('data-sid')]); });
    $('#pFav').classList.toggle('on', !!(NP.st && ids[NP.st.id]));
  }

  /* ------------------------------------------------------------ Radio Browser */
  var rbIx = 0, rCache = {};
  function fetchT(url, ms) {
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ac) ac.abort(); }, ms);
    return fetch(url, ac ? { signal: ac.signal } : {}).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
  function rb(path) {
    var hosts = D.RB_HOSTS, n = 0;
    function attempt() {
      if (n >= hosts.length) return Promise.reject(new Error('directory offline'));
      var ix = (rbIx + n) % hosts.length; n += 1;
      return fetchT(hosts[ix] + path, 9000).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        rbIx = ix; return r.json();
      }).catch(attempt);
    }
    return attempt();
  }
  function rbClick(uuid) { fetchT(D.RB_HOSTS[rbIx] + '/json/url/' + uuid, 6000).catch(function () {}); }   // counts the play, as the directory asks
  function cap(s) { return s.replace(/\b\w/g, function (m) { return m.toUpperCase(); }); }
  function fromRB(s, name, tags) {
    var meta = [s.countrycode, tags.slice(0, 2).map(cap).join(', '), s.bitrate ? s.bitrate + ' kbps' : ''].filter(Boolean).join(' · ');
    return { id: 'rb:' + s.stationuuid, uuid: s.stationuuid, name: name.slice(0, 70), url: s.url_resolved || s.url, logo: /^https:\/\//i.test(s.favicon || '') ? s.favicon : '', meta: meta };
  }
  function rank(raw, view) {
    var seen = {}, seenN = {}, out = [];
    raw.forEach(function (s) {
      if (!s || !s.stationuuid || seen[s.stationuuid]) return; seen[s.stationuuid] = 1;
      var url = s.url_resolved || s.url || '';
      if (!/^https:\/\//i.test(url) || /\.(m3u8|m3u|pls|asx|xspf)(\?|$)/i.test(url)) return;
      var codec = (s.codec || '').toLowerCase();
      if (codec && codec !== 'unknown' && !/mp3|aac|ogg|opus|mpeg/.test(codec)) return;
      if (s.lastcheckok === 0) return;
      var nm = (s.name || '').replace(/\s+/g, ' ').trim(); if (!nm) return;
      var key = nm.toLowerCase(); if (seenN[key]) return; seenN[key] = 1;
      var tags = (s.tags || '').toLowerCase().split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      var score = Math.log10((s.clickcount || 0) + 1) * 2 + Math.log10((s.votes || 0) + 1);
      if (view === 'trending') score = (s.clicktrend || 0) + Math.log10((s.clickcount || 0) + 1);
      if (s._tag) { var i = tags.indexOf(s._tag); score *= (i >= 0 && i < 3) ? 1.3 : 0.8; }
      if (tags.length > 25) score *= 0.2; else if (tags.length > 14) score *= 0.5;   // tag-stuffed listings
      if (/^[^a-z0-9]*[#\-_|>]/i.test(nm) || /-{2,}>|\|\|/.test(nm)) score *= 0.4;    // "# TOP 100 --> ..." style names
      out.push({ st: fromRB(s, nm, tags), score: score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 60).map(function (x) { return x.st; });
  }
  function rbList(view, q) {
    var key = view + '|' + (q || ''), c = rCache[key];
    if (c && Date.now() - c.ts < 600000) return Promise.resolve(c.list);
    var p;
    if (view === 'top') p = rb('/json/stations/topclick/200?hidebroken=true');
    else if (view === 'trending') p = rb('/json/stations/search?order=clicktrend&reverse=true&hidebroken=true&is_https=true&limit=150');
    else if (view === 'search') {
      p = Promise.all([
        rb('/json/stations/search?name=' + enc(q) + '&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=80'),
        rb('/json/stations/search?tag=' + enc(q.toLowerCase()) + '&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=40').catch(function () { return []; }),
        rb('/json/stations/search?country=' + enc(q) + '&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=30').catch(function () { return []; })
      ]).then(function (r) { return r[0].concat(r[1], r[2]); });
    } else {
      var cat = catById(view);
      p = Promise.all(cat.tags.map(function (tg) {
        return rb('/json/stations/search?tag=' + enc(tg) + '&tagExact=true&hidebroken=true&is_https=true&order=clickcount&reverse=true&limit=80')
          .then(function (l) { l.forEach(function (s) { s._tag = tg; }); return l; }, function () { return null; });
      })).then(function (parts) {
        if (parts.every(function (x) { return x === null; })) throw new Error('directory offline');
        return [].concat.apply([], parts.filter(Boolean));
      });
    }
    return p.then(function (raw) { var list = rank(raw, view); rCache[key] = { ts: Date.now(), list: list }; return list; });
  }
  function catById(id) { for (var i = 0; i < D.CATEGORIES.length; i++) if (D.CATEGORIES[i].id === id) return D.CATEGORIES[i]; return null; }
  function normUrl(u) { return (u || '').replace(/^https?:\/\//i, '').replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase(); }

  /* ------------------------------------------------------------ radio UI */
  var rView = '', rToken = 0;
  function buildCats() {
    var box = $('#rCats'); box.innerHTML = '';
    var add = function (id, label, icon) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'cat-btn'; b.setAttribute('data-view', id);
      b.innerHTML = ico(icon); var s = document.createElement('span'); s.textContent = label; b.appendChild(s);
      b.addEventListener('click', function () { $('#rQ').value = ''; showRadio(id); });
      box.appendChild(b);
    };
    add('featured', t('radio.featured'), 'star'); add('favs', t('radio.favs'), 'heart');
    add('top', t('radio.top'), 'bars'); add('trending', t('radio.trending'), 'trend');
    var sep = document.createElement('div'); sep.className = 'cat-sep'; box.appendChild(sep);
    D.CATEGORIES.forEach(function (c) { add(c.id, t('cat.' + c.id), CAT_ICON[c.id] || 'note'); });
  }
  function stationCard(st) {
    var b = document.createElement('div'); b.className = 'st-card'; b.setAttribute('role', 'button'); b.setAttribute('data-sid', st.id);
    if (NP.st && NP.st.id === st.id && NP.kind === 'radio') b.classList.add('playing');
    b.appendChild(logoEl(st));
    var tx = document.createElement('div'); tx.className = 'st-txt';
    var n = document.createElement('b'); n.textContent = st.name;
    var m = document.createElement('small'); m.textContent = st.meta || '';
    tx.appendChild(n); tx.appendChild(m); b.appendChild(tx);
    var f = document.createElement('button'); f.type = 'button'; f.className = 'fav' + (isFav(st) ? ' on' : ''); f.innerHTML = ico('heart');
    f.addEventListener('click', function (e) { e.stopPropagation(); toggleFav(st); });
    b.appendChild(f);
    b.addEventListener('click', function () { playStation(st); });
    return b;
  }
  function section(box, title, list) {
    if (!list || !list.length) return;
    var h = document.createElement('div'); h.className = 'sec-h'; h.textContent = title; box.appendChild(h);
    var g = document.createElement('div'); g.className = 'st-grid';
    list.forEach(function (st) { g.appendChild(stationCard(st)); });
    box.appendChild(g);
  }
  function hint(box, txt) { var d = document.createElement('div'); d.className = 'hint rhint'; d.textContent = txt; box.appendChild(d); return d; }
  function showRadio(view, q) {
    rView = view;
    var token = ++rToken;
    $$('#rCats .cat-btn').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === view); });
    var box = $('#rList'); box.innerHTML = ''; box.scrollTop = 0;
    if (view === 'featured') {
      section(box, t('radio.featured'), D.CURATED.featured);
      D.CATEGORIES.forEach(function (c) { section(box, t('cat.' + c.id), D.CURATED[c.id]); });
      return;
    }
    if (view === 'favs') { var f = favs(); if (f.length) section(box, t('radio.favs'), f); else hint(box, t('radio.nofavs')); return; }
    var cat = catById(view);
    if (cat) section(box, t('radio.recommended'), D.CURATED[cat.id]);
    var loading = hint(box, t('radio.loading'));
    rbList(view, q).then(function (list) {
      if (token !== rToken) return;
      loading.remove();
      var skip = {}; (cat ? D.CURATED[cat.id] : []).forEach(function (s) { skip[normUrl(s.url)] = 1; });
      var items = list.filter(function (s) { return !skip[normUrl(s.url)]; });
      if (items.length) section(box, view === 'search' ? t('radio.results') : cat ? t('radio.directory') : view === 'top' ? t('radio.top') : t('radio.trending'), items);
      else if (!cat) hint(box, t('radio.none'));
    }, function () {
      if (token !== rToken) return;
      loading.textContent = t('radio.offline');
      if (!cat) {
        var ql = (q || '').toLowerCase(), all = [];
        Object.keys(D.CURATED).forEach(function (k) { all = all.concat(D.CURATED[k]); });
        var found = ql ? all.filter(function (s) { return (s.name + ' ' + s.meta).toLowerCase().indexOf(ql) >= 0; }) : D.CURATED.featured;
        section(box, view === 'search' ? t('radio.results') : t('radio.featured'), dedupe(found));
      }
    });
  }
  function dedupe(list) { var seen = {}; return list.filter(function (s) { if (seen[s.id]) return false; seen[s.id] = 1; return true; }); }
  $('#rForm').addEventListener('submit', function (e) {
    e.preventDefault(); var q = $('#rQ').value.trim(); if (!q) return; $('#rQ').blur(); showRadio('search', q);
  });

  /* ------------------------------------------------------------ playback state */
  var audio = $('#audio');
  var vol = clamp(+LS.get('vol', 70), 0, 100);
  var NP = { kind: null, st: null, yt: null, tv: null, playing: false, buffering: false, title: '', sub: '', art: '' };

  // SomaFM (and some other hosts) answer 403 when a Referer is sent; YouTube needs one (error 153 otherwise).
  function refPolicy(p) { var m = document.querySelector('meta[name=referrer]'); if (m) m.content = p; }

  function playStation(st, opts) {
    opts = opts || {};
    stopYT(); stopTV();
    NP.kind = 'radio'; NP.st = st; NP.yt = null; NP.title = st.name; NP.sub = st.meta || ''; NP.buffering = true; NP.playing = false;
    refPolicy('no-referrer'); audio.src = st.url; audio.volume = vol / 100;
    var p = audio.play();
    if (p && p.catch) p.catch(function (err) {
      NP.buffering = false;
      if (err && err.name === 'NotAllowedError') { NP.playing = false; renderNow(); if (!opts.silent) toast(t('radio.tap')); }
      else if (err && err.name !== 'AbortError') { renderNow(); toast(t('radio.error')); }
    });
    renderNow(); savePlay();
    if (st.uuid) rbClick(st.uuid);
  }
  audio.addEventListener('playing', function () { if (NP.kind !== 'radio') return; NP.playing = true; NP.buffering = false; renderNow(); savePlay(); });
  audio.addEventListener('waiting', function () { if (NP.kind === 'radio' && !audio.paused) { NP.buffering = true; renderNow(); } });
  audio.addEventListener('pause', function () { if (NP.kind !== 'radio') return; NP.playing = false; NP.buffering = false; renderNow(); savePlay(); });
  audio.addEventListener('error', function () {
    if (NP.kind !== 'radio' || !audio.getAttribute('src')) return;
    NP.playing = false; NP.buffering = false; renderNow(); toast(t('radio.error'));
  });
  function stopRadio() { audio.pause(); audio.removeAttribute('src'); try { audio.load(); } catch (e) { /* ignore */ } }

  function togglePlay() {
    if (NP.kind === 'radio' && NP.st) {
      if (NP.playing || NP.buffering) { audio.pause(); NP.buffering = false; renderNow(); }
      else playStation(NP.st);   // reconnect: a paused live stream is stale
    } else if (NP.kind === 'yt' && NP.yt) {
      if (ytPlayer && ytPlayer.getPlayerState) {
        var s = ytPlayer.getPlayerState();
        if (s === 1 || s === 3) ytPlayer.pauseVideo(); else ytPlayer.playVideo();
      } else playYT(NP.yt);
    } else if (NP.kind === 'tv' && NP.tv) tvToggle();
    else go('radio');
  }
  function stopAll() {
    if (NP.kind === 'radio') { stopRadio(); NP.playing = false; NP.buffering = false; }
    else if (NP.kind === 'yt' && ytPlayer && ytPlayer.stopVideo) { ytPlayer.stopVideo(); NP.playing = false; }
    else if (NP.kind === 'tv') { stopTVMedia(); NP.playing = false; NP.buffering = false; $('#tvEmpty').hidden = false; }
    renderNow(); savePlay();
  }
  function setVol(v) {
    vol = clamp(Math.round(v), 0, 100); LS.set('vol', vol);
    audio.volume = vol / 100; $('#tvVideo').volume = vol / 100;
    if (ytPlayer && ytPlayer.setVolume) { try { ytPlayer.setVolume(vol); } catch (e) { /* not ready */ } }
    $$('.volr').forEach(function (r) { if (+r.value !== vol) r.value = vol; r.style.setProperty('--p', vol + '%'); });
  }
  $$('.volr').forEach(function (r) { r.addEventListener('input', function () { setVol(+r.value); }); });

  function renderNow() {
    var playing = NP.playing || NP.buffering;
    document.body.classList.toggle('is-playing', !!NP.playing);
    var has = !!NP.kind && !!(NP.st || NP.yt || NP.tv);
    var live = NP.buffering ? t('radio.buffering') : t('radio.live');
    var kind = NP.kind === 'radio' ? t('nav.radio') + ' · ' + live : NP.kind === 'yt' ? 'YouTube' : NP.kind === 'tv' ? t('nav.tv') + ' · ' + live : '';
    $('#nowKind').textContent = has ? kind : '';
    $('#nowTitle').textContent = has ? NP.title || '…' : t('home.nothing');
    $('#nowSub').textContent = has ? NP.sub : t('home.pick');
    var art = $('#nowArt');
    if (NP.kind === 'radio') paintLogo(art, NP.st);
    else if (NP.kind === 'yt' && NP.yt && NP.yt.id) {
      if (art._logoKey !== 'yt:' + NP.yt.id) {
        art._logoKey = 'yt:' + NP.yt.id; art.classList.remove('gen'); art.style.background = '';
        art.innerHTML = '<img alt="" src="https://i.ytimg.com/vi/' + NP.yt.id + '/hqdefault.jpg">';
      }
    }
    else if (NP.kind === 'tv' && NP.tv) paintLogo(art, tvSt(NP.tv));
    else paintLogo(art, null, NP.kind === 'yt' ? 'yt' : 'note');
    art.classList.toggle('tvl', NP.kind === 'tv');
    ['#nowPlay', '#pPlay', '#ytPlay', '#tvPlay', '#stNowIco'].forEach(function (s) { setIco($(s), playing ? 'pause' : 'play'); });
    var st = $('#stNow'); st.classList.toggle('idle', !has);
    $('#stNowT').textContent = has ? NP.title : '';
    // radio player bar
    var radioOn = NP.kind === 'radio' && NP.st;
    paintLogo($('#pLogo'), radioOn ? NP.st : null, 'radio');
    $('#pName').textContent = radioOn ? NP.st.name : t('home.nothing');
    var pm = $('#pMeta'); pm.innerHTML = '';
    if (radioOn) {
      var lv = document.createElement('span'); lv.className = 'live'; lv.textContent = NP.buffering ? '…' : t('radio.live').toUpperCase(); pm.appendChild(lv);
      pm.appendChild(document.createTextNode(NP.st.meta || ''));
    } else pm.textContent = t('home.pick');
    $('#pFav').style.visibility = radioOn ? '' : 'hidden';
    $('#ytTitle').textContent = NP.kind === 'yt' ? NP.title : '';
    $$('.st-card, .row-item[data-sid]').forEach(function (el) { el.classList.toggle('playing', !!(radioOn && el.getAttribute('data-sid') === NP.st.id)); });
    refreshFavMarks();
    renderTVNow();
  }
  $('#nowPlay').addEventListener('click', togglePlay);
  $('#pPlay').addEventListener('click', function () { if (NP.kind === 'radio') togglePlay(); else if (!NP.kind) showRadio('featured'); });
  $('#stNow').addEventListener('click', togglePlay);
  $('#nowStop').addEventListener('click', stopAll);
  $('#pStop').addEventListener('click', function () { if (NP.kind === 'radio') stopAll(); });
  $('#pFav').addEventListener('click', function () { if (NP.st) toggleFav(NP.st); });

  function savePlay() {
    var o = { kind: NP.kind, playing: !!(NP.playing || NP.buffering), ts: Date.now() };
    if (NP.kind === 'radio' && NP.st) o.st = slim(NP.st);
    else if (NP.kind === 'yt' && NP.yt) {
      o.yt = { id: NP.yt.id, list: NP.yt.list, title: NP.title, start: 0 };
      try { o.yt.start = Math.floor(ytPlayer.getCurrentTime() || 0); if (NP.yt.list) o.yt.index = ytPlayer.getPlaylistIndex(); } catch (e) { /* not ready */ }
    } else if (NP.kind === 'tv' && NP.tv) o.tv = { name: NP.tv.name };
    LS.set('play.' + SCREEN, o);
  }
  setInterval(function () { if (NP.playing) savePlay(); }, 8000);
  window.addEventListener('pagehide', savePlay);

  /* ------------------------------------------------------------ YouTube (IFrame API on youtube-nocookie.com) */
  var ytApi = null, ytPlayer = null, ytTab = 'recent';
  function loadYTApi() {
    if (ytApi) return ytApi;
    ytApi = new Promise(function (resolve, reject) {
      if (window.YT && window.YT.Player) { resolve(window.YT); return; }
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); resolve(window.YT); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = function () { ytApi = null; reject(new Error('api')); };
      document.head.appendChild(s);
      setTimeout(function () { if (!(window.YT && window.YT.Player)) { ytApi = null; reject(new Error('timeout')); } }, 15000);
    });
    return ytApi;
  }
  function parseT(v) {
    if (!v) return 0; if (/^\d+$/.test(v)) return +v;
    var m = v.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  function parseYT(s) {
    s = (s || '').trim(); if (!s) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { id: s };
    if (/^(PL|UU|LL|FL|RD|OL|UL)[A-Za-z0-9_-]{10,}$/.test(s)) return { list: s };
    var u; try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
    var host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ''), id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1, 12);
    else if (/^youtube(-nocookie)?\.com$/.test(host)) {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else { var m = u.pathname.match(/^\/(embed|shorts|live|v|e)\/([A-Za-z0-9_-]{11})/); if (m) id = m[2]; }
    } else return null;
    if (id && !/^[A-Za-z0-9_-]{11}$/.test(id)) id = null;
    var list = u.searchParams.get('list');
    if (list && !/^[A-Za-z0-9_-]{10,}$/.test(list)) list = null;
    if (!id && !list) return null;
    return { id: id, list: list, start: parseT(u.searchParams.get('t') || u.searchParams.get('start')) };
  }
  function stopYT() {
    if (ytPlayer) { try { ytPlayer.destroy(); } catch (e) { /* gone */ } ytPlayer = null; }
    $('#ytFrame').querySelectorAll('iframe').forEach(function (f) { f.remove(); });
    if (!$('#ytHost')) { var h = document.createElement('div'); h.id = 'ytHost'; $('#ytFrame').appendChild(h); }
    $('#ytEmpty').hidden = false;
    if (NP.kind === 'yt') { NP.kind = null; NP.yt = null; NP.playing = false; renderNow(); }
  }
  function playYT(item, opts) {
    opts = opts || {};
    stopRadio(); stopTV();
    if (NP.kind === 'radio') { NP.playing = false; NP.buffering = false; }
    stopYT();
    NP.kind = 'yt'; NP.st = null; NP.yt = { id: item.id || null, list: item.list || null }; NP.title = item.title || t('yt.loading'); NP.sub = 'YouTube'; NP.playing = false; NP.buffering = true;
    renderNow();
    $('#ytEmpty').hidden = true;
    loadYTApi().then(function (YT) {
      if (NP.kind !== 'yt' || NP.yt.id !== (item.id || null) || NP.yt.list !== (item.list || null)) return;
      var pv = { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, origin: location.origin, enablejsapi: 1 };
      if (item.start) pv.start = item.start;
      if (item.list) { pv.list = item.list; pv.listType = 'playlist'; if (item.index) pv.index = item.index; }
      refPolicy('strict-origin-when-cross-origin'); ytPlayer = new YT.Player('ytHost', {
        host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%', videoId: item.id || undefined, playerVars: pv,
        events: {
          onReady: function (e) { try { e.target.setVolume(vol); e.target.playVideo(); } catch (x) { /* ignore */ } },
          onStateChange: function (e) {
            var s = e.data;
            NP.playing = s === 1; NP.buffering = s === 3;
            if (s === 1) {
              var d = {}; try { d = ytPlayer.getVideoData() || {}; } catch (x) { /* ignore */ }
              if (d.video_id) NP.yt.id = d.video_id;
              NP.title = d.title || NP.title; NP.sub = 'YouTube' + (d.author ? ' · ' + d.author : '');
              addYTHistory({ id: NP.yt.id, list: NP.yt.list, title: NP.title, ch: d.author || '' });
            }
            renderNow(); savePlay();
          },
          onError: function (e) {
            var c = e.data; NP.playing = false; NP.buffering = false; renderNow();
            toast(c === 101 || c === 150 || c === 153 ? t('yt.blocked') : c === 100 || c === 2 ? t('yt.notfound') : t('yt.failed'));
          }
        }
      });
      try { $('#ytFrame iframe').setAttribute('referrerpolicy', 'strict-origin-when-cross-origin'); } catch (x) { /* ignore */ }
    }, function () {
      NP.buffering = false; renderNow(); $('#ytEmpty').hidden = false;
      if (!opts.silent) toast(t('yt.failed'));
    });
  }
  function addYTHistory(it) {
    var h = LS.get('ythist', []).filter(function (x) { return !(x.id === it.id && x.list === it.list); });
    h.unshift({ id: it.id, list: it.list || null, title: it.title || '', ch: it.ch || '', ts: Date.now() });
    LS.set('ythist', h.slice(0, 30));
    if (page === 'youtube' && ytTab === 'recent') renderYTList();
  }
  function renderYTList() {
    $$('#ytTabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === ytTab); });
    var box = $('#ytList'); box.innerHTML = '';
    var items = ytTab === 'recent' ? LS.get('ythist', []) : D.YT_PICKS;
    if (!items.length) { hint(box, t('yt.norecent')); return; }
    items.forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'row-item';
      if (it.id) { var im = document.createElement('img'); im.className = 'thumb'; im.alt = ''; im.src = 'https://i.ytimg.com/vi/' + it.id + '/mqdefault.jpg'; b.appendChild(im); }
      else { var lg = document.createElement('div'); lg.className = 'logo'; lg.innerHTML = ico('list'); b.appendChild(lg); }
      var tx = document.createElement('div'); tx.className = 't';
      var n = document.createElement('b'); n.textContent = it.title || (it.list ? t('yt.playlist') : it.id);
      var m = document.createElement('small'); m.textContent = it.ch || (it.list ? t('yt.playlist') : 'YouTube');
      tx.appendChild(n); tx.appendChild(m); b.appendChild(tx);
      var g = document.createElement('span'); g.className = 'go'; g.innerHTML = ico('play'); b.appendChild(g);
      b.addEventListener('click', function () { playYT({ id: it.id, list: it.list, title: it.title }); });
      box.appendChild(b);
    });
  }
  $('#ytTabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { ytTab = b.getAttribute('data-tab'); renderYTList(); } });
  $('#ytForm').addEventListener('submit', function (e) {
    e.preventDefault(); var it = parseYT($('#ytQ').value);
    if (!it) { toast(t('yt.bad')); return; }
    $('#ytQ').value = ''; $('#ytQ').blur(); playYT(it);
  });
  $('#ytPlay').addEventListener('click', function () { if (NP.kind === 'yt') togglePlay(); else { var h = LS.get('ythist', [])[0] || D.YT_PICKS[0]; playYT(h); } });
  $('#ytStop').addEventListener('click', function () { if (NP.kind === 'yt') stopAll(); });

  /* ------------------------------------------------------------ browser (sites shown in a sandboxed frame)
     Only the page's own top-level URL may change, so other sites open in an iframe. Many big sites refuse to be framed;
     for those the link can be posted to the riders' chat (command web, open:<url>, handled by the screen script). */
  var web = { stack: [], pos: -1, inner: 0, url: '' }, webHintTimer = 0;
  var WEB_ENG = LS.get('webeng', 'web');
  function langUrl(u) { return u.replace(/\{lang\}/g, LANG); }
  function webHost(u) { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } }
  function webBlocked(host) { return D.WEB_BLOCKED.some(function (d) { return host === d || host.slice(-(d.length + 1)) === '.' + d; }); }
  function webResolve(q) {
    q = (q || '').trim();
    if (!q) return '';
    if (/^https?:\/\//i.test(q)) return q;
    if (!/\s/.test(q) && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(q)) return 'https://' + q;
    return langUrl(D.WEB_SEARCH[WEB_ENG] || D.WEB_SEARCH.web) + enc(q);
  }
  function webName(u) {
    for (var i = 0; i < D.WEB_TILES.length; i++) if (langUrl(D.WEB_TILES[i][1]) === u) return D.WEB_TILES[i][0];
    try { var p = new URL(u).searchParams, q = p.get('q') || p.get('search'); if (q) return '“' + q + '”'; } catch (e) { /* not a URL */ }
    return webHost(u);
  }
  function webLogo(u, name) {
    var w = document.createElement('div'); w.className = 'logo web-logo';
    var img = new Image(); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.onerror = function () { genLogo(w, { name: name || webHost(u) }); };
    img.src = 'https://www.google.com/s2/favicons?sz=64&domain=' + enc(webHost(u));
    w.appendChild(img);
    return w;
  }
  function webShow(which) {
    $('#wStart').hidden = which !== 'start';
    $('#wFrame').hidden = which !== 'frame';
    $('#wBlocked').hidden = which !== 'blocked';
    if (which !== 'frame') $('#wHint').classList.remove('show');
  }
  function webButtons() {
    $('#wBack').disabled = !web.url;
    $('#wFwd').disabled = web.pos >= web.stack.length - 1;
    $('#wReload').disabled = !web.url;
    $('#wOut').disabled = !web.url;
    $('#wStar').disabled = !web.url;
    $('#wStar').classList.toggle('on', !!web.url && LS.get('webmarks', []).some(function (m) { return m.u === web.url; }));
  }
  function webLoad(u, push) {
    u = String(u || '').trim().replace(/^http:\/\//i, 'https://');   // http frames are blocked on an https page
    var host = webHost(u);
    if (!host) { toast(t('web.nolink')); return; }
    var yt = /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host) ? parseYT(u) : null;
    if (yt) { toast(t('web.toyt')); go('youtube'); playYT(yt); return; }
    if (push) { web.stack = web.stack.slice(0, web.pos + 1); web.stack.push(u); web.pos = web.stack.length - 1; }
    web.url = u; web.inner = 0;
    $('#wQ').value = u;
    if (webBlocked(host)) {
      $('#wBlockedHost').textContent = t('web.blockedP', { host: host });
      $('#wFrame').src = 'about:blank';
      webShow('blocked');
    } else {
      webShow('frame');
      $('#wFrame').src = u;
    }
    var r = LS.get('webrecent', []).filter(function (x) { return x.u !== u; });
    r.unshift({ u: u, n: webName(u), ts: Date.now() });
    LS.set('webrecent', r.slice(0, 20));
    LS.set('web.' + SCREEN, { u: u, ts: Date.now() });
    webButtons();
  }
  function webStart(keepStack) {
    if (!keepStack) web.pos = -1;
    web.url = ''; web.inner = 0;
    $('#wQ').value = '';
    $('#wFrame').src = 'about:blank';
    webShow('start'); renderWebStart(); webButtons();
    LS.del('web.' + SCREEN);
  }
  function webBack() {
    if (web.inner > 1) { webLoad(web.stack[web.pos], false); return; }   // links followed inside the frame: back to the page opened here
    if (web.pos > 0) { web.pos -= 1; webLoad(web.stack[web.pos], false); return; }
    web.pos = -1; webStart(true);
  }
  function webFwd() { if (web.pos < web.stack.length - 1) { web.pos += 1; webLoad(web.stack[web.pos], false); } }
  function webOut() {
    if (!web.url) { toast(t('web.nolink')); return; }
    var u = web.url;
    if (enc(u).length > 600) { try { var x = new URL(u); u = x.origin + x.pathname; } catch (e) { /* keep */ } }
    send('web', 'open:' + enc(u));
    feedback(t('web.sent'));
  }
  function webList(box, items, empty) {
    box.innerHTML = '';
    if (!items.length) { hint(box, empty); return; }
    items.slice(0, 8).forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'row-item';
      b.appendChild(webLogo(it.u, it.n));
      var tx = document.createElement('div'); tx.className = 't';
      var n = document.createElement('b'); n.textContent = it.n || webHost(it.u);
      var m = document.createElement('small'); m.textContent = webHost(it.u);
      tx.appendChild(n); tx.appendChild(m); b.appendChild(tx);
      var g = document.createElement('span'); g.className = 'go'; g.innerHTML = ico('chev'); b.appendChild(g);
      b.addEventListener('click', function () { webLoad(it.u, true); });
      box.appendChild(b);
    });
  }
  function renderWebStart() {
    $$('#wEng button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-eng') === WEB_ENG); });
    var tiles = $('#wTiles'); tiles.innerHTML = '';
    D.WEB_TILES.forEach(function (x) {
      var u = langUrl(x[1]);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'web-tile';
      b.appendChild(webLogo(u, x[0]));
      var n = document.createElement('b'); n.textContent = x[0]; b.appendChild(n);
      var s = document.createElement('small'); s.textContent = webHost(u); b.appendChild(s);
      b.addEventListener('click', function () { webLoad(u, true); });
      tiles.appendChild(b);
    });
    webList($('#wMarks'), LS.get('webmarks', []), t('web.nomarks'));
    webList($('#wRecent'), LS.get('webrecent', []), t('web.norecent'));
  }
  $('#wFrame').addEventListener('load', function () {
    if (!web.url || $('#wFrame').hidden) return;
    try { if ($('#wFrame').contentWindow.location.href === 'about:blank') return; } catch (e) { /* cross-origin: a real page */ }
    web.inner += 1;
    // A refused frame still fires load, so remind the rider what a blank page means (not for the checked start-page sites).
    // Search results lead off to other sites, so after a click there the hint is shown too.
    var host = webHost(web.url), search = /(^|[.])(google[.]com|bing[.]com)$/.test(host);
    var known = D.WEB_TILES.some(function (x) { return webHost(langUrl(x[1])) === host; }) && !(search && web.inner > 1);
    var h = $('#wHint');
    if (!known) { h.classList.add('show'); clearTimeout(webHintTimer); webHintTimer = setTimeout(function () { h.classList.remove('show'); }, 9000); }
  });
  $('#wForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var u = webResolve($('#wQ').value);
    if (!u) return;
    $('#wQ').blur(); webLoad(u, true);
  });
  $('#wQ').addEventListener('focus', function () { var q = this; setTimeout(function () { q.select(); }, 0); });
  $('#wEng').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    WEB_ENG = b.getAttribute('data-eng'); LS.set('webeng', WEB_ENG); renderWebStart(); $('#wQ').focus();
  });
  // Sites lay out for a desktop window; zoom them up so text stays readable on a screen in the car.
  var WEB_ZOOMS = [1, 1.25, 1.5], webZoom = LS.get('webzoom', 1.25);
  function applyWebZoom() {
    if (WEB_ZOOMS.indexOf(webZoom) < 0) webZoom = 1.25;
    $('#wFrame').style.setProperty('--wz', webZoom);
    $('#wZoomV').textContent = Math.round(webZoom * 100) + '%';
  }
  $('#wZoom').addEventListener('click', function () {
    webZoom = WEB_ZOOMS[(WEB_ZOOMS.indexOf(webZoom) + 1) % WEB_ZOOMS.length];
    LS.set('webzoom', webZoom); applyWebZoom();
  });
  applyWebZoom();
  $('#wBack').addEventListener('click', webBack);
  $('#wFwd').addEventListener('click', webFwd);
  $('#wReload').addEventListener('click', function () { if (web.url) webLoad(web.stack[web.pos] || web.url, false); });
  $('#wHome').addEventListener('click', function () { webStart(false); });
  $('#wOut').addEventListener('click', webOut);
  $('#wHintOut').addEventListener('click', webOut);
  $('#wBlockedOut').addEventListener('click', webOut);
  $('#wStar').addEventListener('click', function () {
    if (!web.url) return;
    var m = LS.get('webmarks', []), had = m.some(function (x) { return x.u === web.url; });
    m = m.filter(function (x) { return x.u !== web.url; });
    if (!had) m.unshift({ u: web.url, n: webName(web.url) });
    LS.set('webmarks', m.slice(0, 40));
    webButtons(); toast(t(had ? 'web.removed' : 'web.added'));
  });

  /* ------------------------------------------------------------ Live TV
     Free ad-supported channels (FAST) streamed as HLS. Chrome-based viewers play HLS through hls.js (loaded on first use,
     pinned version + integrity hash); browsers with built-in HLS (Safari) play it directly. Every stream in js/tv-data.js
     was checked to answer cross-origin requests from this site. */
  var TV = window.SCLASS_TV || { CATS: [], CHANNELS: [] };
  var tvVideo = $('#tvVideo'), tvHls = null, tvTry = 0, tvTimer = 0, tvQ = '';
  var tvCat = LS.get('tvcat', 'all');
  if (tvCat !== 'all' && tvCat !== 'favs' && TV.CATS.indexOf(tvCat) < 0) tvCat = 'all';
  var HLS_SRC = 'https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js';
  var HLS_SRI = 'sha384-OYXwUsBNRex9vwWB4Qxhv5BJQXmysScivKT6Q/AC3xiCOcczxtUcVMrTZ4DbM7M2';
  var hlsLib = null;
  function tvCh(i) { var c = TV.CHANNELS[i]; return c ? { i: i, name: c[0], cat: c[1], url: c[2], logo: c[3] } : null; }
  function tvIndex(name) { for (var i = 0; i < TV.CHANNELS.length; i++) if (TV.CHANNELS[i][0] === name) return i; return -1; }
  function tvSt(ch) { return { id: 'tv:' + ch.name, name: ch.name, logo: /^https:\/\//i.test(ch.logo || '') ? ch.logo : '' }; }
  function tvFavs() { return LS.get('tvfavs', []); }
  function tvFiltered() {
    var q = tvQ.toLowerCase(), f = tvFavs(), out = [];
    TV.CHANNELS.forEach(function (c, i) {
      if (tvCat === 'favs' ? f.indexOf(c[0]) < 0 : (tvCat !== 'all' && c[1] !== tvCat)) return;
      if (q && (c[0] + ' ' + t('tvc.' + c[1])).toLowerCase().indexOf(q) < 0) return;
      out.push(i);
    });
    return out;
  }
  function loadHls() {
    if (hlsLib) return hlsLib;
    hlsLib = new Promise(function (resolve, reject) {
      if (window.Hls) { resolve(window.Hls); return; }
      var sc = document.createElement('script');
      sc.src = HLS_SRC; sc.async = true; sc.crossOrigin = 'anonymous'; sc.integrity = HLS_SRI;
      sc.onload = function () { if (window.Hls) resolve(window.Hls); else { hlsLib = null; reject(new Error('hls')); } };
      sc.onerror = function () { hlsLib = null; reject(new Error('hls')); };
      document.head.appendChild(sc);
    });
    return hlsLib;
  }
  function stopTVMedia() {
    clearTimeout(tvTimer); tvTry += 1;
    if (tvHls) { try { tvHls.destroy(); } catch (e) { /* gone */ } tvHls = null; }
    try { tvVideo.pause(); } catch (e) { /* ignore */ }
    tvVideo.removeAttribute('src'); try { tvVideo.load(); } catch (e) { /* ignore */ }
    $('#tvLoad').hidden = true;
  }
  function stopTV() {   // radio or YouTube is taking over
    if (NP.kind !== 'tv') { if (tvHls || tvVideo.getAttribute('src')) stopTVMedia(); return; }
    stopTVMedia(); NP.kind = null; NP.tv = null; NP.playing = false; NP.buffering = false;
    $('#tvEmpty').hidden = false; document.body.classList.remove('tv-full');
  }
  function playTV(i, opts) {
    opts = opts || {};
    var ch = tvCh(i); if (!ch) return;
    stopRadio(); stopYT(); stopTVMedia();
    var token = tvTry;
    NP.kind = 'tv'; NP.st = null; NP.yt = null; NP.tv = ch; NP.title = ch.name; NP.sub = t('nav.tv') + ' · ' + t('tvc.' + ch.cat);
    NP.playing = false; NP.buffering = true;
    $('#tvEmpty').hidden = true; $('#tvLoad').hidden = false;
    tvVideo.volume = vol / 100;
    renderNow(); savePlay();
    tvTimer = setTimeout(function () { if (token === tvTry && !NP.playing && NP.buffering) tvFail(token, opts); }, 20000);
    loadHls().then(function (Hls) {
      if (token !== tvTry) return;
      if (!Hls.isSupported()) throw new Error('no MSE');
      // Captions off: many FAST feeds carry two caption tracks at once, which would show every line twice.
      var h = tvHls = new Hls({ backBufferLength: 30, maxBufferLength: 30, manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 3, fragLoadingMaxRetry: 4,
        enableCEA708Captions: false, enableWebVTT: false, enableIMSC1: false });
      h.subtitleDisplay = false;
      var retries = 0;
      h.on(Hls.Events.ERROR, function (ev, d) {
        if (!d || !d.fatal || token !== tvTry) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && retries++ < 2) { h.recoverMediaError(); return; }
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR && NP.playing && retries++ < 2) { h.startLoad(); return; }
        tvFail(token, opts);
      });
      h.on(Hls.Events.MANIFEST_PARSED, function () { if (token === tvTry) tvStart(token, opts); });
      h.loadSource(ch.url); h.attachMedia(tvVideo);
    }).catch(function () {
      if (token !== tvTry) return;
      if (tvVideo.canPlayType('application/vnd.apple.mpegurl')) { tvVideo.src = ch.url; tvStart(token, opts); }
      else tvFail(token, opts);
    });
  }
  function tvStart(token, opts) {
    var p = tvVideo.play();
    if (p && p.catch) p.catch(function (err) {
      if (token !== tvTry || !err || err.name !== 'NotAllowedError') return;
      NP.playing = false; NP.buffering = false; $('#tvLoad').hidden = true; renderNow();
      if (!opts.silent) toast(t('radio.tap'));
    });
  }
  function tvFail(token, opts) {
    if (token !== tvTry) return;
    var name = NP.tv ? NP.tv.name : '';
    stopTVMedia(); NP.playing = false; NP.buffering = false; $('#tvEmpty').hidden = false;
    renderNow(); savePlay();
    if (!opts.silent) toast(t('tv.offline', { x: name }));
  }
  function tvToggle() {
    if (NP.kind !== 'tv' || !NP.tv) {
      var last = tvIndex(LS.get('tvlast', '')), l = tvFiltered();
      playTV(last >= 0 ? last : l.length ? l[0] : 0); return;
    }
    if (NP.playing || NP.buffering) { tvVideo.pause(); NP.playing = false; NP.buffering = false; $('#tvLoad').hidden = true; renderNow(); return; }
    if (tvHls) {   // a paused live stream jumps back to live
      try { if (tvHls.liveSyncPosition) tvVideo.currentTime = tvHls.liveSyncPosition; } catch (e) { /* ignore */ }
      NP.buffering = true; renderNow(); tvStart(tvTry, {});
    } else playTV(NP.tv.i);
  }
  function tvStep(d) {
    var l = tvFiltered();
    if (!l.length) l = TV.CHANNELS.map(function (x, i) { return i; });
    var at = NP.kind === 'tv' && NP.tv ? l.indexOf(NP.tv.i) : -1;
    playTV(l[at < 0 ? (d > 0 ? 0 : l.length - 1) : (at + d + l.length) % l.length]);
  }
  tvVideo.addEventListener('playing', function () {
    if (NP.kind !== 'tv') return;
    clearTimeout(tvTimer); NP.playing = true; NP.buffering = false; $('#tvLoad').hidden = true;
    LS.set('tvlast', NP.tv.name); renderNow(); savePlay();
  });
  tvVideo.addEventListener('waiting', function () { if (NP.kind === 'tv' && NP.playing) { NP.buffering = true; $('#tvLoad').hidden = false; renderNow(); } });
  tvVideo.addEventListener('error', function () { if (NP.kind === 'tv' && !tvHls && tvVideo.getAttribute('src')) tvFail(tvTry, {}); });
  $('#tvLogo').classList.add('tvl');
  function tvFull(on) { document.body.classList.toggle('tv-full', on); }
  $('#tvPlay').addEventListener('click', tvToggle);
  $('#tvStop').addEventListener('click', function () { if (NP.kind === 'tv') stopAll(); tvFull(false); });
  $('#tvPrev').addEventListener('click', function () { tvStep(-1); });
  $('#tvNext').addEventListener('click', function () { tvStep(1); });
  $('#tvFull').addEventListener('click', function () { tvFull(!document.body.classList.contains('tv-full')); });
  $('#tvExit').addEventListener('click', function () { tvFull(false); });
  $('#tvFrame').addEventListener('dblclick', function () { tvFull(!document.body.classList.contains('tv-full')); });
  $('#tvQ').addEventListener('input', function () { tvQ = this.value.trim(); renderTVList(); });
  $('#tvForm').addEventListener('submit', function (e) { e.preventDefault(); $('#tvQ').blur(); });
  function renderTVCats() {
    var box = $('#tvCats'); box.innerHTML = '';
    ['all', 'favs'].concat(TV.CATS).forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (c === tvCat ? ' on' : '');
      if (c === 'favs') b.innerHTML = ico('heart');
      var sp = document.createElement('span'); sp.textContent = c === 'all' ? t('tv.all') : c === 'favs' ? t('radio.favs') : t('tvc.' + c); b.appendChild(sp);
      b.addEventListener('click', function () { tvCat = c; LS.set('tvcat', c); renderTV(); $('#tvList').scrollTop = 0; });
      box.appendChild(b);
    });
  }
  function renderTVList() {
    var box = $('#tvList'); box.innerHTML = '';
    var l = tvFiltered(), f = tvFavs();
    if (!l.length) { hint(box, tvCat === 'favs' && !tvQ ? t('tv.nofavs') : t('tv.none')); return; }
    l.forEach(function (i) {
      var ch = tvCh(i);
      var b = document.createElement('div'); b.className = 'row-item tv-row'; b.setAttribute('role', 'button'); b.setAttribute('data-tv', i);
      var lg = logoEl(tvSt(ch)); lg.classList.add('tvl'); b.appendChild(lg);
      var tx = document.createElement('div'); tx.className = 't';
      var n = document.createElement('b'); n.textContent = ch.name;
      var m = document.createElement('small'); m.textContent = t('tvc.' + ch.cat);
      tx.appendChild(n); tx.appendChild(m); b.appendChild(tx);
      var fv = document.createElement('button'); fv.type = 'button'; fv.className = 'fav' + (f.indexOf(ch.name) >= 0 ? ' on' : ''); fv.innerHTML = ico('heart');
      fv.setAttribute('aria-label', 'Favourite');
      fv.addEventListener('click', function (e) {
        e.stopPropagation();
        var cur = tvFavs(), at = cur.indexOf(ch.name);
        if (at >= 0) cur.splice(at, 1); else cur.unshift(ch.name);
        LS.set('tvfavs', cur.slice(0, 60));
        if (tvCat === 'favs') renderTVList(); else fv.classList.toggle('on', at < 0);
      });
      b.appendChild(fv);
      b.addEventListener('click', function () { playTV(i); });
      box.appendChild(b);
    });
    markTV();
  }
  function renderTV() { renderTVCats(); renderTVList(); renderTVNow(); }
  function markTV() {
    var on = NP.kind === 'tv' && NP.tv ? NP.tv.i : -1;
    $$('#tvList [data-tv]').forEach(function (el) { el.classList.toggle('playing', +el.getAttribute('data-tv') === on); });
  }
  function renderTVNow() {
    var on = NP.kind === 'tv' && NP.tv;
    paintLogo($('#tvLogo'), on ? tvSt(NP.tv) : null, 'tv');
    $('#tvName').textContent = on ? NP.tv.name : t('tv.pick');
    $('#tvCat').textContent = on ? t('tvc.' + NP.tv.cat) + ' · ' + (NP.buffering ? t('radio.buffering') : NP.playing ? t('radio.live') : t('tv.paused'))
      : t('tv.count', { n: TV.CHANNELS.length });
    markTV();
  }

  /* ------------------------------------------------------------ apps launcher + weather on Home */
  var hwText = '';
  function heroWeather(html, place) {
    var el = $('#hWx');
    if (!html) { el.hidden = true; hwText = ''; return; }
    el.innerHTML = html;
    var sp = el.querySelector('span'); if (sp) sp.textContent = place || '';
    var b = el.querySelector('b');
    hwText = (b ? b.textContent : '') + (place ? ' · ' + place : '');
    el.hidden = false;
    if (page === 'apps') renderApps();
  }
  var APPS = [
    ['weather', 'wx', '#38b6ff', '#1b5fd6'], ['clock', 'clock', '#4b5262', '#1c1f26'], ['games', 'game', '#a66bff', '#5a2bd6'],
    ['tv', 'tv', '#ff5a7e', '#b0225a'], ['youtube', 'yt', '#ff4646', '#b31217'], ['radio', 'radio', '#ffa040', '#d35400'],
    ['browser', 'globe', '#2ee0cf', '#0d7f9a'], ['wallpaper', 'image', '#ffcf5a', '#d98300']
  ];
  function appSub(id) {
    var d = new Date();
    if (id === 'weather') return hwText || t('apps.weather');
    if (id === 'clock') return d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }) + ' · SLT ' + d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
    if (id === 'games') return t('apps.games', { n: 7 });
    if (id === 'tv') return NP.kind === 'tv' && NP.tv ? NP.tv.name : t('tv.count', { n: TV.CHANNELS.length });
    if (id === 'youtube') return NP.kind === 'yt' ? NP.title : t('apps.youtube');
    if (id === 'radio') return NP.kind === 'radio' && NP.st ? NP.st.name : t('apps.radio');
    if (id === 'browser') return t('apps.browser');
    if (id === 'wallpaper') return t('apps.wallpaper');
    return '';
  }
  function appName(id) { return SUBAPP[id] ? t('app.' + id) : t('nav.' + id); }
  function renderApps() {
    var box = $('#appsGrid');
    var list = APPS.filter(function (a) { return a[0] !== 'wallpaper' || SCREEN === 'main'; });
    if (box.children.length !== list.length || box._lang !== LANG) {
      box.innerHTML = ''; box._lang = LANG;
      list.forEach(function (a) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'app-tile'; b.setAttribute('data-go', a[0]);
        b.innerHTML = '<span class="app-ico" style="background:linear-gradient(145deg,' + a[2] + ',' + a[3] + ')">' + ico(a[1]) + '</span><b></b><small></small>';
        b.querySelector('b').textContent = appName(a[0]);
        box.appendChild(b);
      });
    }
    $$('.app-tile', box).forEach(function (b) { b.querySelector('small').textContent = appSub(b.getAttribute('data-go')); });
  }

  /* ------------------------------------------------------------ home stations */
  function renderHomeStations() {
    var f = favs(), list = f.length ? f.slice(0, 6) : D.CURATED.featured;
    $('#hFavH').textContent = f.length ? t('home.stations') : t('home.featured');
    var box = $('#hFavs'); box.innerHTML = '';
    list.forEach(function (st) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'row-item'; b.setAttribute('data-sid', st.id);
      b.appendChild(logoEl(st));
      var tx = document.createElement('div'); tx.className = 't';
      var n = document.createElement('b'); n.textContent = st.name; var m = document.createElement('small'); m.textContent = st.meta || '';
      tx.appendChild(n); tx.appendChild(m); b.appendChild(tx);
      var g = document.createElement('span'); g.className = 'go'; g.innerHTML = ico('play'); b.appendChild(g);
      b.addEventListener('click', function () { playStation(st); });
      box.appendChild(b);
    });
    renderNow();
  }

  /* ------------------------------------------------------------ car top view (front at the top) */
  function carSVG(mode) {
    return '<svg class="car-svg" viewBox="0 0 160 340" aria-hidden="true">' +
      '<rect class="wheel" x="1" y="50" width="11" height="46" rx="4"/><rect class="wheel" x="148" y="50" width="11" height="46" rx="4"/>' +
      '<rect class="wheel" x="1" y="242" width="11" height="46" rx="4"/><rect class="wheel" x="148" y="242" width="11" height="46" rx="4"/>' +
      '<path class="body" d="M80 5C118 5 143 14 148 44L152 116V294C152 320 128 335 80 335S8 320 8 294V116L12 44C17 14 42 5 80 5Z"/>' +
      '<path class="lamp" d="M20 26Q30 14 50 11L46 19Q30 22 22 31Z"/><path class="lamp" d="M140 26Q130 14 110 11L114 19Q130 22 138 31Z"/>' +
      '<path class="tail" d="M14 312Q24 326 48 330L46 323Q26 320 18 309Z"/><path class="tail" d="M146 312Q136 326 112 330L114 323Q134 320 142 309Z"/>' +
      '<path class="seam" d="M40 40Q80 32 120 40M30 60Q80 52 130 60"/>' +
      '<path class="glass" d="M28 98Q80 82 132 98L124 124Q80 114 36 124Z"/>' +
      '<path class="glass" d="M36 268Q80 276 124 268L130 290Q80 302 30 290Z"/>' +
      '<rect class="cabin" x="20" y="122" width="120" height="148" rx="16"/>' +
      '<path class="amb" d="M30 132Q80 124 130 132"/><path class="amb" d="M23 140V258"/><path class="amb" d="M137 140V258"/>' +
      '<rect class="console" x="73" y="136" width="14" height="74" rx="6"/>' +
      '<g class="seat"><rect x="31" y="140" width="38" height="46" rx="11"/><rect x="35" y="189" width="30" height="9" rx="4"/></g>' +
      '<g class="seat"><rect x="91" y="140" width="38" height="46" rx="11"/><rect x="95" y="189" width="30" height="9" rx="4"/></g>' +
      '<g class="seat"><rect x="29" y="214" width="42" height="44" rx="11"/><rect x="34" y="260" width="32" height="7" rx="3.5"/></g>' +
      '<g class="seat"><rect x="89" y="214" width="42" height="44" rx="11"/><rect x="94" y="260" width="32" height="7" rx="3.5"/></g>' +
      '<path class="seam" d="M8 126H18M142 126H152M8 202H18M142 202H152M8 272H18M142 272H152"/>' +
      '<path class="body" d="M6 104 0 100V112L8 114ZM154 104 160 100V112L152 114Z"/>' +
      (mode === 'veh' ? '<rect class="roof" x="44" y="132" width="72" height="66" rx="10"/>' : '') +
      '</svg>';
  }
  var SEATS = { front_left: [50, 163], front_right: [110, 163], rear_left: [50, 236], rear_right: [110, 236] };
  function pct(x, y) { return 'left:' + (x / 160 * 100).toFixed(2) + '%;top:' + (y / 340 * 100).toFixed(2) + '%'; }
  function buildMaps() {
    var lm = $('#lMap'); lm.innerHTML = '<div class="carbox">' + carSVG('lights') + '</div>';
    var lb = lm.firstChild;
    Object.keys(SEATS).forEach(function (k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'seat-btn' + (k === MY_LIGHT ? ' mine' : ''); b.setAttribute('data-light', k);
      b.setAttribute('style', pct(SEATS[k][0], SEATS[k][1])); b.innerHTML = ico('bulb'); b.setAttribute('aria-label', t(LIGHT_LABEL[k]));
      b.addEventListener('click', function () { setLight(k, LT[k] ? 0 : 1); });
      lb.appendChild(b);
      var l = document.createElement('div'); l.className = 'map-lbl'; l.setAttribute('style', pct(SEATS[k][0], SEATS[k][1] + 31)); l.textContent = t(LIGHT_LABEL[k]);
      lb.appendChild(l);
    });
    var vm = $('#vMap'); vm.innerHTML = '<div class="carbox">' + carSVG('veh') + '</div>';
    var vb = vm.firstChild;
    [['fl', 'l', 163], ['rl', 'l', 236], ['fr', 'r', 163], ['rr', 'r', 236]].forEach(function (d) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'door-btn ' + d[1]; b.setAttribute('data-door', d[0]);
      b.setAttribute('style', 'top:' + (d[2] / 340 * 100).toFixed(2) + '%');
      b.innerHTML = ico('door') + '<span>' + d[0].toUpperCase() + '</span>';
      vb.appendChild(b);
    });
    var r = document.createElement('button'); r.type = 'button'; r.className = 'roof-btn'; r.setAttribute('data-roof', 'toggle'); r.setAttribute('style', pct(80, 165));
    r.innerHTML = ico('sunroof'); var rs = document.createElement('span'); rs.textContent = t('veh.sunroof'); r.appendChild(rs); vb.appendChild(r);
    [['left', 50], ['right', 110]].forEach(function (v) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'visor-btn'; b.setAttribute('data-visor', v[0]); b.setAttribute('style', pct(v[1], 116));
      b.innerHTML = ico('visor'); b.setAttribute('aria-label', t('veh.' + v[0])); vb.appendChild(b);
    });
  }

  /* ------------------------------------------------------------ lights (local copy of what we sent; the car can't report back) */
  var MY_LIGHT = { main: 'front_left', passenger: 'front_right', rear_l: 'rear_left', rear_r: 'rear_right' }[SCREEN];
  var LIGHT_LABEL = { front_left: 'lights.fl', front_right: 'lights.fr', rear_left: 'lights.rl', rear_right: 'lights.rr' };
  var LT = Object.assign({ front_left: 0, front_right: 0, rear_left: 0, rear_right: 0, amb: 1, color: '#2f6bff', level: 0.8 }, LS.get('lights', {}));
  if (!HEX.test(LT.color)) LT.color = '#2f6bff';
  function saveLT() { LS.set('lights', LT); }
  function setLight(k, v) { LT[k] = v; saveLT(); renderLights(); send('light', k + ':' + v); feedback(t(v ? 'tap.on' : 'tap.off', { x: t(LIGHT_LABEL[k]) })); }
  function setAll(v) {
    Object.keys(LIGHT_LABEL).forEach(function (k) { LT[k] = v; }); saveLT(); renderLights();
    send('light', 'all:' + v); feedback(t(v ? 'tap.on' : 'tap.off', { x: t('lights.reading') }));
  }
  function setAmbOn(v) { LT.amb = v; saveLT(); renderLights(); send('ambient', 'on:' + v); feedback(t(v ? 'tap.on' : 'tap.off', { x: t('lights.ambient') })); }
  function setAmbColor(hex, commit) {
    LT.color = hex; applyAmb();
    if (!commit) return;
    saveLT();
    if (!LT.amb) { LT.amb = 1; send('ambient', 'on:1'); }
    send('ambient', 'color:' + hex); renderLights(); feedback(t('act.colour'));
  }
  function setAmbLevel(l, commit) {
    LT.level = Math.round(clamp(l, 0.05, 1) * 100) / 100; applyAmb(); $('#aLvlV').textContent = Math.round(LT.level * 100) + '%';
    if (!commit) return;
    saveLT(); send('ambient', 'level:' + LT.level.toFixed(2)); feedback(t('act.level', { x: Math.round(LT.level * 100) }));
  }
  function applyAmb() {
    var b = document.body.style;
    b.setProperty('--amb', LT.color);
    b.setProperty('--amb-o', LT.amb ? (0.25 + 0.75 * LT.level).toFixed(2) : '0');
    $('#aHex').textContent = LT.color; $('#aName').textContent = palName(LT.color);
    $$('#aSw .sw').forEach(function (s) { s.classList.toggle('on', s.getAttribute('data-hex') === LT.color); });
  }
  function renderLights() {
    $$('.seat-btn').forEach(function (b) { b.classList.toggle('on', !!LT[b.getAttribute('data-light')]); });
    $('#aOn').classList.toggle('on', !!LT.amb); $('#ambCard').classList.toggle('off', !LT.amb);
    var lv = $('#aLvl'); lv.value = Math.round(LT.level * 100); lv.style.setProperty('--p', ((LT.level * 100 - 5) / 95 * 100) + '%');
    $('#aLvlV').textContent = Math.round(LT.level * 100) + '%';
    $('#qMy').classList.toggle('on', !!LT[MY_LIGHT]); $('#qMyS').textContent = t(LIGHT_LABEL[MY_LIGHT]) + ' · ' + t(LT[MY_LIGHT] ? 'on' : 'off');
    $('#qAmb').classList.toggle('on', !!LT.amb); $('#qAmbS').textContent = LT.amb ? palName(LT.color) + ' · ' + Math.round(LT.level * 100) + '%' : t('off');
    if (ambPicker) ambPicker.set(LT.color);
    applyAmb();
  }
  function swatches(box, current, onPick, customPicker) {
    box.innerHTML = '';
    D.AMBIENT.forEach(function (p) {
      var s = document.createElement('button'); s.type = 'button'; s.className = 'sw' + (p[1] === current ? ' on' : ''); s.setAttribute('data-hex', p[1]);
      s.style.background = p[1]; s.style.setProperty('--glow', p[1]); s.title = p[0]; s.setAttribute('aria-label', p[0]);
      s.addEventListener('click', function () { onPick(p[1]); });
      box.appendChild(s);
    });
  }

  /* ------------------------------------------------------------ colour picker (custom: native pickers don't open on a prim) */
  function Picker(el, onInput, onCommit) {
    el.innerHTML = '<div class="sv"><i class="dot"></i></div><div class="hue"><i class="dot"></i></div>';
    var sv = el.querySelector('.sv'), hue = el.querySelector('.hue'), svDot = sv.querySelector('.dot'), hueDot = hue.querySelector('.dot');
    var h = 220, s = 0.8, v = 1;
    function paint() {
      sv.style.background = 'hsl(' + h + ',100%,50%)';
      svDot.style.left = (s * 100) + '%'; svDot.style.top = ((1 - v) * 100) + '%'; svDot.style.background = hsvHex(h, s, v);
      hueDot.style.left = (h / 360 * 100) + '%'; hueDot.style.background = 'hsl(' + h + ',100%,50%)';
    }
    function drag(target, fn) {
      target.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { target.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        fn(e);
        var mv = function (ev) { fn(ev); };
        var up = function (ev) {
          fn(ev);
          target.removeEventListener('pointermove', mv); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up);
          onCommit(hsvHex(h, s, v));
        };
        target.addEventListener('pointermove', mv); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
      });
    }
    drag(sv, function (e) { var r = sv.getBoundingClientRect(); s = clamp((e.clientX - r.left) / r.width); v = 1 - clamp((e.clientY - r.top) / r.height); paint(); onInput(hsvHex(h, s, v)); });
    drag(hue, function (e) { var r = hue.getBoundingClientRect(); h = clamp((e.clientX - r.left) / r.width) * 359.9; paint(); onInput(hsvHex(h, s, v)); });
    paint();
    return { set: function (hex) { if (hex === hsvHex(h, s, v)) return; var x = hexHsv(hex); if (x[1] > 0.02) h = x[0]; s = x[1]; v = x[2]; paint(); } };
  }
  var ambPicker = null, accPicker = null;

  /* ------------------------------------------------------------ vehicle */
  document.addEventListener('click', function (e) {
    var d = e.target.closest('[data-door]'), r = e.target.closest('[data-roof]'), v = e.target.closest('[data-visor]');
    if (d) { var k = d.getAttribute('data-door'); send('door', k + ':toggle'); pulse(d); feedback(t('act.door', { x: k === 'all' ? t('veh.all') : t('veh.' + k) })); }
    else if (r) { var a = r.getAttribute('data-roof'); send('sunroof', a); pulse(r); feedback(t('act.sunroof', { x: a === 'toggle' ? t('veh.toggle') : t('veh.' + a) })); }
    else if (v) { var s = v.getAttribute('data-visor'); send('visor', s + ':toggle'); pulse(v); feedback(t('act.visor', { x: t('veh.' + s) })); }
  });

  /* ------------------------------------------------------------ settings */
  function applyTheme() {
    var body = document.body;
    body.className = body.className.replace(/\btheme-\w+/g, '').trim() + ' theme-' + S.theme;
    body.style.setProperty('--acc', S.accent);
    body.style.setProperty('--acc-rgb', hexRgb(S.accent).join(','));
    body.style.setProperty('--on-acc', lum(S.accent) > 0.55 ? '#111318' : '#ffffff');
  }
  function setName(n) {
    n = (n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 32);
    S.name = n; LS.set('name', n); renderGreeting();
    send('set', 'name:' + enc(n));
  }
  function setTheme(th, quiet) { S.theme = th; LS.set('theme', th); applyTheme(); renderSettings(); if (!quiet) send('set', 'theme:' + th); }
  function setAccent(hex, commit, quiet) {
    S.accent = hex; applyTheme();
    if (!commit) return;
    LS.set('accent', hex); renderSettings(); if (!quiet) { send('set', 'accent:' + hex); feedback(t('toast.saved')); }
  }
  function themeTiles(box, onPick) {
    box.innerHTML = '';
    D.THEMES.forEach(function (th) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'theme-tile' + (th === S.theme ? ' on' : ''); b.setAttribute('data-theme', th);
      b.innerHTML = '<div class="tp tp-' + th + '"><i></i><i></i><i></i></div>';
      var s = document.createElement('span'); s.textContent = t('theme.' + th); b.appendChild(s);
      b.addEventListener('click', function () { onPick(th); });
      box.appendChild(b);
    });
  }
  function renderSettings() {
    if (document.activeElement !== $('#sName')) $('#sName').value = S.name;
    themeTiles($('#sThemes'), function (th) { setTheme(th); feedback(t('toast.saved')); });
    swatches($('#sAcc'), S.accent, function (hex) { setAccent(hex, true); });
    if (accPicker) accPicker.set(S.accent);
    var lb = $('#sLang'); lb.innerHTML = '';
    [['', t('set.auto')], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch']].forEach(function (l) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = l[1];
      b.classList.toggle('on', LS.get('lang', '') === l[0]);
      b.addEventListener('click', function () { LS.set('lang', l[0]); pickLang(); relabel(); });
      lb.appendChild(b);
    });
    $('#aScreen').textContent = t('screen.' + SCREEN) + ' (' + SCREEN + ')';
    $('#aLink').textContent = CB && HTTP_OK ? t('set.linked') : IN_CAR ? t('set.media') : t('set.notlinked');
    $('#aVer').textContent = D.VERSION;
  }
  $('#sNameF').addEventListener('submit', function (e) { e.preventDefault(); $('#sName').blur(); setName($('#sName').value); feedback(t('toast.saved')); });
  $('#sWelcome').addEventListener('click', function () { showOnboard(); });
  $('#sClear').addEventListener('click', function () { LS.del('favs'); LS.del('ythist'); LS.del('webrecent'); LS.del('webmarks'); LS.del('tvfavs'); if (!web.url) renderWebStart(); renderTV(); renderHomeStations(); refreshFavMarks(); toast(t('set.cleared')); });
  $('#aOn').addEventListener('click', function () { setAmbOn(LT.amb ? 0 : 1); });
  $('#aLvl').addEventListener('input', function (e) { setAmbLevel(+e.target.value / 100, false); e.target.style.setProperty('--p', ((+e.target.value - 5) / 95 * 100) + '%'); });
  $('#aLvl').addEventListener('change', function (e) { setAmbLevel(+e.target.value / 100, true); });
  $('#lAllOn').addEventListener('click', function () { setAll(1); });
  $('#lAllOff').addEventListener('click', function () { setAll(0); });
  $('#qMy').addEventListener('click', function () { setLight(MY_LIGHT, LT[MY_LIGHT] ? 0 : 1); });
  $('#qAmb').addEventListener('click', function () { setAmbOn(LT.amb ? 0 : 1); });
  $('#qOff').addEventListener('click', function () { setAll(0); });
  $('#qRoof').addEventListener('click', function (e) { send('sunroof', 'toggle'); pulse(e.currentTarget); feedback(t('act.sunroof', { x: t('veh.toggle') })); });

  /* ------------------------------------------------------------ onboarding */
  var obPrev = null;
  function obStep(n) {
    $$('#onboard [data-step]').forEach(function (s) { s.hidden = +s.getAttribute('data-step') !== n; });
    $$('#onboard .ob-dots i').forEach(function (d, i) { d.classList.toggle('on', i === n - 1); });
    if (n === 1) setTimeout(function () { try { $('#obName').focus(); } catch (e) { /* ignore */ } }, 250);
    if (n === 2) {
      themeTiles($('#obThemes'), function (th) { setTheme(th, true); obStep(2); });
      swatches($('#obAcc'), S.accent, function (hex) { setAccent(hex, true, true); obStep(2); });
    }
  }
  function showOnboard() {
    obPrev = { theme: S.theme, accent: S.accent, name: S.name };
    $('#obName').value = S.name || OWNER || '';
    $('#onboard').hidden = false; obStep(1);
  }
  function closeOnboard() { $('#onboard').hidden = true; LS.set('onboarded', true); }
  $('#obNext').addEventListener('click', function () { obStep(2); });
  $('#obName').addEventListener('keydown', function (e) { if (e.key === 'Enter') obStep(2); });
  $('#obBack').addEventListener('click', function () { obStep(1); });
  $('#obSkip').addEventListener('click', closeOnboard);
  $('#obDone').addEventListener('click', function () {
    var n = $('#obName').value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 32);
    closeOnboard();
    if (n !== obPrev.name) setName(n);
    if (S.theme !== obPrev.theme) send('set', 'theme:' + S.theme);
    if (S.accent !== obPrev.accent) send('set', 'accent:' + S.accent);
    renderSettings(); renderGreeting();
    toast(n ? t('ob.welcome', { name: n }) : t('toast.saved'));
  });

  /* ------------------------------------------------------------ boot */
  function relabel() {
    applyI18n(); buildCats(); buildMaps(); lastMin = -1; tick();
    $('#stScreen').textContent = t('screen.' + SCREEN);
    var pill = $('#stPill'); pill.textContent = IN_CAR ? t('pill.linked') : t('pill.preview'); pill.classList.toggle('ok', IN_CAR);
    $('#hScreen').textContent = t('screen.' + SCREEN);
    if (rView) showRadio(rView, rView === 'search' ? $('#rQ').value.trim() : undefined);
    renderHomeStations(); renderLights(); renderNow(); renderYTList();
    if (!web.url) renderWebStart();
    if (page === 'settings') renderSettings();
    renderTV(); renderApps();
    Object.keys(MODS).forEach(function (k) { if (MODS[k].relabel) MODS[k].relabel(); });
  }
  pickLang();
  document.body.setAttribute('data-screen', SCREEN);
  applyTheme();
  fillIcons(document);

  // Start the apps that live in their own files. They get a small core API, not the whole of this file.
  var core = {
    $: $, $$: $$, t: t, LS: LS, D: D, qs: qs, SCREEN: SCREEN, TOKEN: TOKEN, IN_CAR: IN_CAR,
    send: send, toast: toast, feedback: feedback, ico: ico, heroWeather: heroWeather,
    locale: function () { return LOCALE; }, lang: function () { return LANG; }
  };
  (window.SClassApps || []).forEach(function (make) {
    try { var m = make(core); if (m && m.id) MODS[m.id] = m; } catch (e) { if (window.console) console.error('app failed to start', e); }
  });

  // The passenger screen is a picture frame: it only shows the wallpaper the driver picks on the main screen.
  if (SCREEN === 'passenger') {
    document.body.classList.add('mode-wall');
    $('#app').hidden = true; $('#wall').hidden = false;
    if (MODS.wallpaper) MODS.wallpaper.passenger(); else $('#wall').style.background = '#06070a';
    window.SClass = { send: send, state: function () { return { screen: SCREEN, wp: qs.get('wp'), wpt: qs.get('wpt') }; } };
    return;
  }

  ambPicker = Picker($('#aPick'), function (hex) { setAmbColor(hex, false); }, function (hex) { setAmbColor(hex, true); });
  accPicker = Picker($('#sPick'), function (hex) { setAccent(hex, false); }, function (hex) { setAccent(hex, true); });
  swatches($('#aSw'), LT.color, function (hex) { setAmbColor(hex, true); });
  setVol(vol);
  relabel();
  setInterval(tick, 1000);

  var lastPage = LS.get('page.' + SCREEN, null);
  go(lastPage && Date.now() - lastPage.ts < 120000 ? lastPage.p : 'home');

  // Resume what this screen was playing if the page was just reloaded (e.g. the car pushed new settings).
  var P = LS.get('play.' + SCREEN, null);
  if (P && P.kind === 'radio' && P.st) {
    NP.kind = 'radio'; NP.st = P.st; NP.title = P.st.name; NP.sub = P.st.meta || '';
    if (P.playing && Date.now() - P.ts < 90000) playStation(P.st, { silent: true }); else renderNow();
  } else if (P && P.kind === 'yt' && P.yt && P.playing && Date.now() - P.ts < 90000) {
    playYT(P.yt, { silent: true });
  } else if (P && P.kind === 'tv' && P.tv) {
    var ti = tvIndex(P.tv.name);
    if (ti >= 0 && P.playing && Date.now() - P.ts < 90000) playTV(ti, { silent: true });
    else if (ti >= 0) { NP.kind = 'tv'; NP.tv = tvCh(ti); NP.title = NP.tv.name; NP.sub = t('nav.tv') + ' · ' + t('tvc.' + NP.tv.cat); renderNow(); }
  }
  if (MODS.weather && MODS.weather.boot) MODS.weather.boot();

  // Reopen the browser page this screen had open if the page was just reloaded.
  var W = LS.get('web.' + SCREEN, null);
  if (W && W.u && Date.now() - W.ts < 120000) webLoad(W.u, true); else webShow('start');
  webButtons();

  if (!S.name && !LS.get('onboarded', false)) showOnboard();

  // Small hook for testing from the console.
  window.SClass = { send: send, parseYT: parseYT, mods: MODS, tv: function () { return { hls: !!tvHls, video: tvVideo }; }, state: function () { return { screen: SCREEN, cb: CB, inst: INST, seq: seq, S: S, LT: LT, NP: NP }; } };
})();
