/* Weather app: Open-Meteo forecast and geocoding (free, no key). The first place comes from an approximate
   IP lookup (get.geojs.io); riders can search for and save other cities. Also feeds the weather chip on Home. */
'use strict';
(window.SClassApps = window.SClassApps || []).push(function (core) {
  var $ = core.$, t = core.t, LS = core.LS, enc = encodeURIComponent;
  var FORECAST = 'https://api.open-meteo.com/v1/forecast';
  var GEO = 'https://geocoding-api.open-meteo.com/v1/search';
  var IPGEO = 'https://get.geojs.io/v1/ip/geo.json';

  // WMO weather code -> condition key
  function cond(code) {
    if (code === 0) return 'clear';
    if (code === 1) return 'mostly';
    if (code === 2) return 'partly';
    if (code === 3) return 'cloudy';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 51 && code <= 55) return 'drizzle';
    if (code === 56 || code === 57 || code === 66 || code === 67) return 'freezing';
    if (code >= 61 && code <= 65) return 'rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 80 && code <= 82) return 'showers';
    if (code >= 95) return 'storm';
    return 'cloudy';
  }
  var CLOUD = '<path fill="#dfe6f0" d="M19 47h28a10 10 0 0 0 .8-20A14 14 0 0 0 21 24.5 11.2 11.2 0 0 0 19 47z"/>';
  var CLOUD_DARK = '<path fill="#9aa6b8" d="M19 45h28a10 10 0 0 0 .8-20A14 14 0 0 0 21 22.5 11.2 11.2 0 0 0 19 45z"/>';
  function sun(cx, cy, r) {
    var rays = '';
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, x1 = cx + Math.cos(a) * (r + 4), y1 = cy + Math.sin(a) * (r + 4), x2 = cx + Math.cos(a) * (r + 9), y2 = cy + Math.sin(a) * (r + 9);
      rays += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
    }
    return '<g stroke="#ffc247" stroke-width="3.2" stroke-linecap="round">' + rays + '</g><circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#ffc247"/>';
  }
  function moon(cx, cy, r) {
    return '<path fill="#cfd8ff" d="M' + (cx + r * 0.35) + ' ' + (cy - r) + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + (cy + r * 0.35) + 'A' + (r * 0.8) + ' ' + (r * 0.8) + ' 0 0 1 ' + (cx + r * 0.35) + ' ' + (cy - r) + 'z"/>';
  }
  function drops(color, kind) {
    var s = '';
    [22, 32, 42].forEach(function (x, i) {
      if (kind === 'snow') s += '<circle cx="' + x + '" cy="' + (54 + (i % 2) * 4) + '" r="2.6" fill="#fff"/>';
      else s += '<line x1="' + x + '" y1="' + (51 + (i % 2) * 2) + '" x2="' + (x - 3) + '" y2="' + (59 + (i % 2) * 2) + '" stroke="' + color + '" stroke-width="3" stroke-linecap="round"/>';
    });
    return s;
  }
  function icon(code, day) {
    var c = cond(code), b = '';
    if (c === 'clear') b = day ? sun(32, 32, 12) : moon(30, 32, 14);
    else if (c === 'mostly' || c === 'partly') b = (day ? sun(23, 23, 9) : moon(22, 22, 10)) + (c === 'partly' ? CLOUD : '<g transform="translate(8 8) scale(.8)">' + CLOUD + '</g>');
    else if (c === 'cloudy') b = '<g transform="translate(-6 -8) scale(.85)">' + CLOUD_DARK + '</g>' + CLOUD;
    else if (c === 'fog') b = CLOUD + '<g stroke="#b9c3d1" stroke-width="3" stroke-linecap="round"><line x1="14" y1="53" x2="50" y2="53"/><line x1="18" y1="59" x2="46" y2="59"/></g>';
    else if (c === 'drizzle') b = CLOUD + drops('#7cc8ff');
    else if (c === 'rain' || c === 'showers') b = (c === 'showers' && day ? sun(22, 20, 8) : '') + CLOUD + drops('#2fa8ff');
    else if (c === 'freezing') b = CLOUD + drops('#bfe6ff');
    else if (c === 'snow') b = CLOUD + drops('', 'snow');
    else if (c === 'storm') b = CLOUD_DARK.replace('#9aa6b8', '#7d889b') + '<path fill="#ffc247" d="M33 44h-7l5-10h7l-4 7h6L30 60z"/>';
    return '<svg viewBox="0 0 64 64" class="wxi" aria-hidden="true">' + b + '</svg>';
  }

  var places = LS.get('wx.places', []);
  var cur = LS.get('wx.cur', 0);
  var units = LS.get('wx.units', /^en-US|^en-LR|^my/i.test(navigator.language || '') ? 'f' : 'c');
  var data = null, fetchedAt = 0, loading = null, shown = false;

  function place() { return places[cur] || places[0] || null; }
  function placeName(p) { return p ? p.name : ''; }
  function fetchJson(u, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 10000);
    return fetch(u, ctl ? { signal: ctl.signal } : {}).then(function (r) { clearTimeout(tm); if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function locate() {
    // Approximate place from the viewer's own connection; New York if that fails.
    return fetchJson(IPGEO, 6000).then(function (j) {
      var lat = parseFloat(j.latitude), lon = parseFloat(j.longitude);
      if (!isFinite(lat) || !isFinite(lon)) throw new Error('no fix');
      return { name: j.city || j.region || j.country || t('wx.here'), sub: [j.region, j.country].filter(Boolean).join(', '), lat: lat, lon: lon, here: true };
    }).catch(function () { return { name: 'New York', sub: 'New York, United States', lat: 40.7143, lon: -74.006, here: true }; });
  }
  function ensurePlace() {
    if (place()) return Promise.resolve(place());
    return locate().then(function (p) { places = [p]; cur = 0; LS.set('wx.places', places); LS.set('wx.cur', 0); return p; });
  }
  function load(force) {
    if (loading) return loading;
    if (!force && data && Date.now() - fetchedAt < 10 * 60000 && data._u === units && data._k === key()) { render(); return Promise.resolve(data); }
    loading = ensurePlace().then(function (p) {
      var u = FORECAST + '?latitude=' + p.lat + '&longitude=' + p.lon +
        '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
        '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,uv_index_max' +
        '&timezone=auto&forecast_days=7' + (units === 'f' ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '');
      return fetchJson(u, 12000);
    }).then(function (j) {
      data = j; data._u = units; data._k = key(); fetchedAt = Date.now(); loading = null;
      LS.set('wx.cache', { k: key(), u: units, ts: fetchedAt, d: j });
      render(); return j;
    }, function (e) { loading = null; if (shown) core.toast(t('wx.error')); render(); throw e; });
    return loading;
  }
  function key() { var p = place(); return p ? p.lat.toFixed(2) + ',' + p.lon.toFixed(2) : ''; }

  // Times in the forecast are local to the place; show them as such.
  function hm(iso) {
    var d = new Date(iso + (iso.length <= 16 ? ':00' : ''));
    return d.toLocaleTimeString(core.locale(), { hour: 'numeric', minute: '2-digit' });
  }
  function hourOnly(iso) { return new Date(iso + ':00').toLocaleTimeString(core.locale(), { hour: 'numeric' }); }
  function dayName(iso, i) {
    if (i === 0) return t('wx.today');
    return new Date(iso + 'T12:00:00').toLocaleDateString(core.locale(), { weekday: 'short' });
  }
  function deg(v) { return Math.round(v) + '°'; }

  function render() {
    renderPlaces();
    $$('#wxUnits button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-u') === units); });
    var p = place();
    $('#wxCity').textContent = placeName(p) || '…';
    if (!data || data._k !== key()) {
      $('#wxCond').textContent = loading ? t('wx.loading') : '';
      core.heroWeather('');
      return;
    }
    var c = data.current, d = data.daily, h = data.hourly;
    $('#wxUpd').textContent = t('wx.updated', { time: new Date(fetchedAt).toLocaleTimeString(core.locale(), { hour: 'numeric', minute: '2-digit' }) });
    $('#wxIcon').innerHTML = icon(c.weather_code, c.is_day);
    $('#wxTemp').textContent = deg(c.temperature_2m);
    $('#wxCond').textContent = t('wxc.' + cond(c.weather_code));
    $('#wxHiLo').textContent = t('wx.hi') + ' ' + deg(d.temperature_2m_max[0]) + '  ·  ' + t('wx.lo') + ' ' + deg(d.temperature_2m_min[0]);
    var wu = units === 'f' ? ' mph' : ' km/h';
    var stats = [
      ['wx.feels', deg(c.apparent_temperature)], ['wx.humidity', c.relative_humidity_2m + '%'],
      ['wx.wind', Math.round(c.wind_speed_10m) + wu], ['wx.rain', (d.precipitation_probability_max[0] || 0) + '%'],
      ['wx.sunrise', hm(d.sunrise[0])], ['wx.sunset', hm(d.sunset[0])]
    ];
    var st = $('#wxStats'); st.innerHTML = '';
    stats.forEach(function (s) { var e = document.createElement('div'); e.innerHTML = '<small></small><b></b>'; e.firstChild.textContent = t(s[0]); e.lastChild.textContent = s[1]; st.appendChild(e); });
    // next 24 hours from the current hour at the place
    var nowIso = c.time.slice(0, 13), i0 = Math.max(0, h.time.findIndex(function (x) { return x.slice(0, 13) === nowIso; }));
    var hr = $('#wxHourly'); hr.innerHTML = '';
    for (var i = i0; i < Math.min(h.time.length, i0 + 24); i += 2) {
      var e = document.createElement('div'); e.className = 'wx-h';
      e.innerHTML = '<small></small>' + icon(h.weather_code[i], h.is_day[i]) + '<b></b><i></i>';
      e.firstChild.textContent = i === i0 ? t('wx.now') : hourOnly(h.time[i]);
      e.querySelector('b').textContent = deg(h.temperature_2m[i]);
      e.querySelector('i').textContent = (h.precipitation_probability[i] || 0) >= 20 ? h.precipitation_probability[i] + '%' : '';
      hr.appendChild(e);
    }
    // 7 days, with a bar showing each day's range against the week's
    var lo = Math.min.apply(null, d.temperature_2m_min), hi = Math.max.apply(null, d.temperature_2m_max), span = Math.max(1, hi - lo);
    var dl = $('#wxDaily'); dl.innerHTML = '';
    d.time.forEach(function (day, k) {
      var r = document.createElement('div'); r.className = 'wx-d';
      r.innerHTML = '<b class="dn"></b>' + icon(d.weather_code[k], 1) + '<i class="pp"></i><span class="lo"></span><span class="bar"><span></span></span><span class="hi"></span>';
      r.querySelector('.dn').textContent = dayName(day, k);
      r.querySelector('.pp').textContent = (d.precipitation_probability_max[k] || 0) >= 20 ? d.precipitation_probability_max[k] + '%' : '';
      r.querySelector('.lo').textContent = deg(d.temperature_2m_min[k]);
      r.querySelector('.hi').textContent = deg(d.temperature_2m_max[k]);
      var fill = r.querySelector('.bar span');
      fill.style.left = ((d.temperature_2m_min[k] - lo) / span * 100) + '%';
      fill.style.right = ((hi - d.temperature_2m_max[k]) / span * 100) + '%';
      dl.appendChild(r);
    });
    core.heroWeather(icon(c.weather_code, c.is_day) + '<b>' + deg(c.temperature_2m) + '</b><span></span>', placeName(p));
  }
  function $$(s) { return core.$$(s); }

  function renderPlaces() {
    var box = $('#wxPlaces'); box.innerHTML = '';
    places.forEach(function (p, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === cur ? ' on' : '');
      b.innerHTML = (p.here ? core.ico('pin') : '') + '<span></span>' + (places.length > 1 && !p.here ? '<i class="x">×</i>' : '');
      b.querySelector('span').textContent = p.name;
      b.addEventListener('click', function (e) {
        if (e.target.classList.contains('x')) { places.splice(i, 1); if (cur >= places.length || cur === i) cur = 0; else if (cur > i) cur--; save(); load(true); return; }
        cur = i; save(); load();
      });
      box.appendChild(b);
    });
    if (!places.some(function (p) { return p.here; })) {
      var h = document.createElement('button'); h.type = 'button'; h.className = 'chip';
      h.innerHTML = core.ico('pin') + '<span></span>'; h.querySelector('span').textContent = t('wx.here');
      h.addEventListener('click', function () { locate().then(function (p) { places.unshift(p); cur = 0; save(); load(true); }); });
      box.appendChild(h);
    }
  }
  function save() { LS.set('wx.places', places.slice(0, 8)); LS.set('wx.cur', cur); }

  $('#wxForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('#wxQ').value.trim(); if (!q) return;
    var box = $('#wxResults'); box.hidden = false; box.innerHTML = '<div class="hint">' + t('wx.loading') + '</div>';
    fetchJson(GEO + '?name=' + enc(q) + '&count=6&language=' + core.lang() + '&format=json').then(function (j) {
      box.innerHTML = '';
      var res = j.results || [];
      if (!res.length) { box.innerHTML = '<div class="hint">' + t('wx.none') + '</div>'; return; }
      res.forEach(function (r) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'row-item';
        b.innerHTML = '<div class="t"><b></b><small></small></div>';
        b.querySelector('b').textContent = r.name;
        b.querySelector('small').textContent = [r.admin1, r.country].filter(Boolean).join(', ');
        b.addEventListener('click', function () {
          var p = { name: r.name, sub: [r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude };
          var at = places.findIndex(function (x) { return Math.abs(x.lat - p.lat) < 0.01 && Math.abs(x.lon - p.lon) < 0.01; });
          if (at < 0) { places.push(p); at = places.length - 1; if (places.length > 8) { places.splice(places[0].here ? 1 : 0, 1); at = places.length - 1; } }
          cur = at; save(); box.hidden = true; $('#wxQ').value = ''; $('#wxQ').blur(); load(true);
        });
        box.appendChild(b);
      });
    }, function () { box.innerHTML = '<div class="hint">' + t('wx.error') + '</div>'; });
  });
  $('#wxUnits').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    units = b.getAttribute('data-u'); LS.set('wx.units', units); load(true);
  });

  // Start from the last forecast so Home and the app have something to show at once.
  var cached = LS.get('wx.cache', null);
  if (cached && cached.d && cached.k === key() && cached.u === units && Date.now() - cached.ts < 3 * 3600000) { data = cached.d; data._u = units; data._k = cached.k; fetchedAt = cached.ts; }

  return {
    id: 'weather',
    boot: function () { render(); load(); setInterval(function () { load(); }, 15 * 60000); },
    show: function () { shown = true; $('#wxResults').hidden = true; load(); render(); },
    hide: function () { shown = false; },
    relabel: function () { render(); },
    icon: icon
  };
});
