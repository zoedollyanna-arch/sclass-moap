/* Passenger wallpaper. The passenger screen shows nothing but this wallpaper; the driver picks it on the main screen.
   Values: p:<picsum id> (gallery photo), g:<id> (gradient), u:<https image url>, local (uploaded, this viewer only).
   A pick goes to the car (set wallpaper:<value>), which reloads the passenger screen with ?wp=<value>&wpt=<unix time>
   for everyone. Uploads are cropped to 1920x720 in the page; with the car's optional imgbb key they are hosted and
   shared like a link, otherwise they only show on the uploader's own viewer (both screens share its storage). */
'use strict';
(window.SClassApps = window.SClassApps || []).push(function (core) {
  var $ = core.$, t = core.t, LS = core.LS;
  var W = 1920, H = 720;
  var SCOPE = core.TOKEN || 'preview';           // the car's token: keeps one car's local pick out of another's
  var KEY_PICK = 'wall.' + SCOPE, KEY_IMG = 'wallimg.' + SCOPE;
  var IMGBB = (core.qs.get('ik') || '').trim();
  var DEFAULT = 'g:ambient';

  function grad(id) { var g = core.D.GRADIENTS.filter(function (x) { return x[0] === id; })[0]; return g ? g[2] : core.D.GRADIENTS[0][2]; }
  function photo(id, w, h) { return 'https://picsum.photos/id/' + encodeURIComponent(id) + '/' + w + '/' + h; }
  // CSS background for a value at a size
  function bg(v, w, h) {
    v = v || DEFAULT;
    if (v === 'local') { var d = LS.get(KEY_IMG, ''); return d ? 'center / cover no-repeat url("' + d + '")' : grad('ambient'); }
    if (v.indexOf('p:') === 0) return 'center / cover no-repeat url("' + photo(v.slice(2), w, h) + '"), #0b0d12';
    if (v.indexOf('g:') === 0) return grad(v.slice(2));
    if (v.indexOf('u:https://') === 0) return 'center / cover no-repeat url("' + v.slice(2).replace(/["\\]/g, '') + '"), #0b0d12';
    return grad('ambient');
  }
  function imgUrl(v) {
    if (v.indexOf('p:') === 0) return photo(v.slice(2), W, H);
    if (v.indexOf('u:') === 0) return v.slice(2);
    if (v === 'local') return LS.get(KEY_IMG, '');
    return '';
  }
  function mine() { var p = LS.get(KEY_PICK, null); return p && p.v ? p.v : null; }

  /* ---------- passenger screen */
  function showWall(v) {
    var wall = $('#wall'), u = imgUrl(v);
    var swap = function () {
      var layer = document.createElement('div'); layer.className = 'wall-layer';
      layer.style.background = bg(v, W, H); wall.appendChild(layer);
      void layer.offsetWidth; layer.classList.add('in');   // start the fade without waiting for a frame (hidden faces get none)
      setTimeout(function () { while (wall.children.length > 1) wall.removeChild(wall.firstChild); }, 1200);
    };
    if (!u) { swap(); return; }
    var im = new Image(); im.onload = swap; im.onerror = function () { if (v !== DEFAULT) showWall(DEFAULT); }; im.referrerPolicy = 'no-referrer'; im.src = u;
  }
  function passengerPick() {
    var urlV = core.qs.get('wp') || DEFAULT, urlT = +core.qs.get('wpt') || 0, p = LS.get(KEY_PICK, null);
    // This viewer's own newer pick (or its upload) wins; otherwise the car's.
    return p && p.v && p.ts / 1000 > urlT ? p.v : urlV;
  }
  function passenger() {
    var shownV = null;
    var refresh = function () { var v = passengerPick(); if (v !== shownV) { shownV = v; showWall(v); } };
    refresh();
    window.addEventListener('storage', function (e) { if (e.key === 'sclass.' + KEY_PICK || e.key === 'sclass.' + KEY_IMG) { shownV = null; refresh(); } });
  }

  /* ---------- main screen picker */
  function choose(v, quiet) {
    LS.set(KEY_PICK, { v: v, ts: Date.now() });
    if (v !== 'local') core.send('set', 'wallpaper:' + encodeURIComponent(v));
    render();
    if (!quiet) core.feedback(t(v === 'local' ? 'wp.localset' : 'wp.set'));
  }
  function render() {
    var cur = mine() || DEFAULT;
    $('#wpPreview').style.background = bg(cur, 960, 360);
    $('#wpUpLabel').textContent = t('wp.upload') + ' (' + t('wp.size') + ')';
    var box = $('#wpGrid');
    if (!box.children.length) {
      core.D.GRADIENTS.forEach(function (g) { box.appendChild(tile('g:' + g[0], g[1])); });
      core.D.WALLPAPERS.forEach(function (p) { box.appendChild(tile('p:' + p[0], p[1])); });
    }
    core.$$('#wpGrid .wp-tile').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === cur); });
    var note = $('#wpNote');
    note.textContent = cur === 'local' ? t('wp.local') : cur.indexOf('u:') === 0 ? t('wp.linked') : '';
  }
  function tile(v, name) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'wp-tile'; b.setAttribute('data-v', v);
    var th = document.createElement('span'); th.className = 'wp-th';
    th.style.background = v.indexOf('p:') === 0 ? 'center / cover no-repeat url("' + photo(v.slice(2), 480, 180) + '"), #15171c' : grad(v.slice(2));
    var n = document.createElement('small'); n.textContent = name;
    b.appendChild(th); b.appendChild(n);
    b.addEventListener('click', function () { choose(v); });
    return b;
  }

  // Upload: crop to 1920x720 (cover), JPEG; host it if the car has an imgbb key, else keep it in this viewer.
  $('#wpUpload').addEventListener('click', function () { $('#wpFile').value = ''; $('#wpFile').click(); });
  $('#wpFile').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { core.toast(t('wp.bad')); return; }
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var s = Math.max(W / im.naturalWidth, H / im.naturalHeight), dw = im.naturalWidth * s, dh = im.naturalHeight * s;
      var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
      URL.revokeObjectURL(url);
      var data = c.toDataURL('image/jpeg', 0.86);
      if (IMGBB) upload(data); else { LS.set(KEY_IMG, data); choose('local'); }
    };
    im.onerror = function () { URL.revokeObjectURL(url); core.toast(t('wp.bad')); };
    im.src = url;
  });
  function upload(data) {
    core.toast(t('wp.uploading'));
    var fd = new FormData(); fd.append('image', data.split(',')[1]); fd.append('name', 'sclass-wallpaper');
    fetch('https://api.imgbb.com/1/upload?key=' + encodeURIComponent(IMGBB), { method: 'POST', body: fd })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var u = j && j.data && (j.data.url || j.data.display_url);
        if (!u || u.indexOf('https://') !== 0) throw new Error('no url');
        choose('u:' + u, true); core.feedback(t('wp.uploaded'));
      })
      .catch(function () { LS.set(KEY_IMG, data); choose('local', true); core.toast(t('wp.upfail')); });
  }
  $('#wpLinkForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var u = $('#wpLink').value.trim();
    if (!/^https:\/\/\S+$/i.test(u) || u.length > 280) { core.toast(t('wp.bad')); return; }
    var im = new Image(); im.referrerPolicy = 'no-referrer';
    im.onload = function () { $('#wpLink').value = ''; $('#wpLink').blur(); choose('u:' + u); };
    im.onerror = function () { core.toast(t('wp.bad')); };
    im.src = u;
  });

  return {
    id: 'wallpaper',
    passenger: passenger,
    show: render,
    relabel: function () { if ($('#wpGrid').children.length) render(); }
  };
});
