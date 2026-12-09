/* Clock app: analog + digital local time with Second Life Time (Pacific), world clock, stopwatch and timer.
   The timer keeps running when the rider leaves the page and chimes (Web Audio) wherever they are. */
'use strict';
(window.SClassApps = window.SClassApps || []).push(function (core) {
  var $ = core.$, $$ = core.$$, t = core.t, LS = core.LS;
  var SLT = 'America/Los_Angeles';
  var tab = LS.get('clk.tab', 'world');
  var cities = LS.get('clk.cities', ['SLT', 'New York', 'London', 'Tokyo']);
  var visible = false, raf = 0, faceTimer = 0;

  /* ---------- analog face */
  function buildFace() {
    var s = '<circle cx="100" cy="100" r="96" class="cf-rim"/>';
    for (var i = 0; i < 60; i++) {
      var a = i * Math.PI / 30, big = i % 5 === 0, r1 = big ? 80 : 86, r2 = 90;
      s += '<line class="' + (big ? 'cf-h' : 'cf-m') + '" x1="' + (100 + Math.sin(a) * r1).toFixed(2) + '" y1="' + (100 - Math.cos(a) * r1).toFixed(2) +
        '" x2="' + (100 + Math.sin(a) * r2).toFixed(2) + '" y2="' + (100 - Math.cos(a) * r2).toFixed(2) + '"/>';
    }
    s += '<line id="cfHour" class="cf-hand-h" x1="100" y1="100" x2="100" y2="52"/>' +
      '<line id="cfMin" class="cf-hand-m" x1="100" y1="100" x2="100" y2="30"/>' +
      '<line id="cfSec" class="cf-hand-s" x1="100" y1="114" x2="100" y2="24"/>' +
      '<circle cx="100" cy="100" r="4.5" class="cf-pin"/>';
    $('#clkFace').innerHTML = s;
  }
  function fmt(d, tz, opts) { var o = Object.assign({}, opts); if (tz) o.timeZone = tz; return d.toLocaleTimeString(core.locale(), o); }
  function zoneParts(d, tz) {
    // y/m/d/h/m in a time zone, for day and offset comparisons
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' })
      .formatToParts(d).forEach(function (x) { p[x.type] = +x.value; });
    return p;
  }
  function tickFace() {
    var d = new Date(), h = d.getHours() % 12, m = d.getMinutes(), s = d.getSeconds();
    var rot = function (id, deg) { var e = document.getElementById(id); if (e) e.setAttribute('transform', 'rotate(' + deg.toFixed(2) + ' 100 100)'); };
    rot('cfHour', (h + m / 60) * 30); rot('cfMin', (m + s / 60) * 6); rot('cfSec', s * 6);
    $('#clkTime').textContent = fmt(d, null, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    $('#clkDate').textContent = d.toLocaleDateString(core.locale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    $('#clkSlt').textContent = fmt(d, SLT, { hour: 'numeric', minute: '2-digit' });
    if (tab === 'world') renderCities(true);
  }

  /* ---------- world clock */
  function zoneOf(label) { var z = core.D.ZONES.filter(function (x) { return x[0] === label; })[0]; return z ? z[1] : null; }
  function renderCities(timesOnly) {
    var box = $('#clkCities'), d = new Date(), here = zoneParts(d, Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (!timesOnly) box.innerHTML = '';
    cities.forEach(function (label, i) {
      var tz = zoneOf(label); if (!tz) return;
      var p = zoneParts(d, tz);
      var dayDiff = Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(here.year, here.month - 1, here.day)) / 864e5);
      var offMin = (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Date.UTC(here.year, here.month - 1, here.day, here.hour, here.minute)) / 60000;
      var offH = Math.round(offMin / 30) / 2;
      var sub = (dayDiff === 0 ? t('clk.today') : dayDiff > 0 ? t('clk.tomorrow') : t('clk.yesterday')) +
        (offH ? ', ' + (offH > 0 ? '+' : '') + t('clk.hrs', { n: offH }) : '');
      var time = fmt(d, tz, { hour: 'numeric', minute: '2-digit' });
      if (timesOnly) {
        var row = box.children[i]; if (!row) return;
        row.querySelector('.ct').textContent = time; row.querySelector('small').textContent = sub; return;
      }
      var r = document.createElement('div'); r.className = 'row-item clk-city';
      r.innerHTML = '<div class="t"><b></b><small></small></div><span class="ct"></span>' + (cities.length > 1 ? '<button type="button" class="x" aria-label="Remove">×</button>' : '');
      r.querySelector('b').textContent = label === 'SLT' ? 'Second Life (SLT)' : label;
      r.querySelector('small').textContent = sub;
      r.querySelector('.ct').textContent = time;
      var x = r.querySelector('.x');
      if (x) x.addEventListener('click', function () { cities.splice(i, 1); LS.set('clk.cities', cities); renderCities(); renderZones(); });
      box.appendChild(r);
    });
  }
  function renderZones() {
    var box = $('#clkZones'); box.innerHTML = '';
    core.D.ZONES.forEach(function (z) {
      if (cities.indexOf(z[0]) >= 0) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip';
      b.textContent = z[0] === 'SLT' ? 'Second Life (SLT)' : z[0];
      b.addEventListener('click', function () { cities.push(z[0]); LS.set('clk.cities', cities.slice(0, 12)); renderCities(); renderZones(); });
      box.appendChild(b);
    });
  }
  $('#clkAdd').addEventListener('click', function () {
    var box = $('#clkAddBox'), open = box.hidden;
    box.hidden = !open; $('#clkCities').hidden = open;
    $('#clkAdd').textContent = t(open ? 'clk.done' : 'clk.add');
    if (open) renderZones(); else renderCities();
  });

  /* ---------- stopwatch */
  var sw = LS.get('clk.sw', { run: false, start: 0, acc: 0, laps: [] });
  function swMs() { return sw.acc + (sw.run ? Date.now() - sw.start : 0); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function swFmt(ms) {
    var cs = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000) % 60, h = Math.floor(ms / 3600000);
    return (h ? h + ':' + two(m) : two(m)) + ':' + two(s) + '.' + two(cs);
  }
  function swRender() {
    $('#swTime').textContent = swFmt(swMs());
    $('#swStart').textContent = t(sw.run ? 'clk.stop' : (sw.acc ? 'clk.resume' : 'clk.start'));
    $('#swStart').classList.toggle('danger', sw.run);
    $('#swLap').textContent = t(sw.run || !sw.acc ? 'clk.lap' : 'clk.reset');
    $('#swLap').disabled = !sw.run && !sw.acc;
  }
  function swLaps() {
    var box = $('#swLaps'); box.innerHTML = '';
    sw.laps.slice().reverse().forEach(function (ms, k) {
      var n = sw.laps.length - k, prev = n > 1 ? sw.laps[n - 2] : 0;
      var r = document.createElement('div'); r.className = 'row-item';
      r.innerHTML = '<div class="t"><b></b></div><small class="lap-d"></small><span class="ct"></span>';
      r.querySelector('b').textContent = t('clk.lapn', { n: n });
      r.querySelector('.lap-d').textContent = '+' + swFmt(ms - prev);
      r.querySelector('.ct').textContent = swFmt(ms);
      box.appendChild(r);
    });
  }
  function swSave() { LS.set('clk.sw', sw); }
  $('#swStart').addEventListener('click', function () {
    if (sw.run) { sw.acc = swMs(); sw.run = false; } else { sw.start = Date.now(); sw.run = true; }
    swSave(); swRender(); loop();
  });
  $('#swLap').addEventListener('click', function () {
    if (sw.run) { sw.laps.push(swMs()); if (sw.laps.length > 99) sw.laps.shift(); }
    else { sw = { run: false, start: 0, acc: 0, laps: [] }; }
    swSave(); swRender(); swLaps();
  });

  /* ---------- timer */
  var tm = LS.get('clk.tm', { set: 300000, left: 300000, run: false, end: 0 });
  var PRESETS = [1, 3, 5, 10, 15, 30, 60];
  function tmLeft() { return tm.run ? Math.max(0, tm.end - Date.now()) : tm.left; }
  function tmFmt(ms) {
    var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : two(Math.floor(s / 60))) + ':' + two(s % 60);
  }
  function tmRender() {
    $('#tmTime').textContent = tmFmt(tmLeft());
    $('#tmStart').textContent = t(tm.run ? 'clk.pause' : (tm.left < tm.set ? 'clk.resume' : 'clk.start'));
    $('#tmStart').classList.toggle('danger', tm.run);
    $('#tmMinus').disabled = tm.run; $('#tmPlus').disabled = tm.run;
    $$('#tmPresets .chip').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-m') * 60000 === tm.set); });
  }
  function tmSave() { LS.set('clk.tm', tm); }
  function tmSet(ms) { tm.set = Math.max(60000, Math.min(24 * 3600000, ms)); tm.left = tm.set; tm.run = false; tmSave(); tmRender(); }
  PRESETS.forEach(function (m) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.setAttribute('data-m', m);
    b.textContent = m + ' min'; b.addEventListener('click', function () { tmSet(m * 60000); });
    $('#tmPresets').appendChild(b);
  });
  $('#tmMinus').addEventListener('click', function () { tmSet(tm.set - 60000); });
  $('#tmPlus').addEventListener('click', function () { tmSet(tm.set + 60000); });
  $('#tmReset').addEventListener('click', function () { tm.run = false; tm.left = tm.set; tmSave(); tmRender(); });
  $('#tmStart').addEventListener('click', function () {
    if (tm.run) { tm.left = tmLeft(); tm.run = false; }
    else { if (tm.left <= 0) tm.left = tm.set; tm.end = Date.now() + tm.left; tm.run = true; unlockAudio(); }
    tmSave(); tmRender(); loop();
  });
  var actx = null;
  function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
  function chime() {
    unlockAudio(); if (!actx) return;
    var now = actx.currentTime;
    [0, 0.45, 0.9, 1.8, 2.25, 2.7].forEach(function (off, i) {
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = i % 3 === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, now + off); g.gain.exponentialRampToValueAtTime(0.35, now + off + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.38);
      o.connect(g); g.connect(actx.destination); o.start(now + off); o.stop(now + off + 0.4);
    });
  }
  // The timer is checked every second wherever the rider is.
  setInterval(function () {
    if (tm.run && Date.now() >= tm.end) {
      tm.run = false; tm.left = tm.set; tmSave(); chime(); core.toast(t('clk.timeup'));
      var e = $('#tmTime'); e.classList.add('flash'); setTimeout(function () { e.classList.remove('flash'); }, 3200);
    }
    if (visible && tab === 'timer') tmRender();
  }, 1000);

  /* ---------- page */
  function setTab(x) {
    tab = x; LS.set('clk.tab', tab);
    $$('#clkTabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    $('#clkWorld').hidden = tab !== 'world'; $('#clkSw').hidden = tab !== 'sw'; $('#clkTimer').hidden = tab !== 'timer';
    if (tab === 'world') renderCities(); else if (tab === 'sw') { swRender(); swLaps(); } else tmRender();
    loop();
  }
  $('#clkTabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setTab(b.getAttribute('data-tab')); });
  function loop() {
    cancelAnimationFrame(raf);
    if (!visible || tab !== 'sw' || !sw.run) return;
    var step = function () { $('#swTime').textContent = swFmt(swMs()); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  }
  buildFace();
  return {
    id: 'clock',
    show: function () {
      visible = true; tickFace(); setTab(tab);
      clearInterval(faceTimer); faceTimer = setInterval(tickFace, 1000);
    },
    hide: function () { visible = false; clearInterval(faceTimer); cancelAnimationFrame(raf); },
    relabel: function () { if (visible) { tickFace(); setTab(tab); } }
  };
});
