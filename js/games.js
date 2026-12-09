/* Games app: seven touch-friendly games written for these screens (no downloads, no ads).
   Snake, Mines, Sudoku, Memory, Four in a Row and Tic-Tac-Toe (both against the car), Brick Breaker. */
'use strict';
(window.SClassApps = window.SClassApps || []).push(function (core) {
  var $ = core.$, t = core.t, LS = core.LS;
  var stage = $('#gmStage'), active = null, current = null;
  var rnd = function (n) { return Math.floor(Math.random() * n); };
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function acc() { return getComputedStyle(document.body).getPropertyValue('--acc').trim() || '#2f6bff'; }
  function css(v) { return getComputedStyle(document.body).getPropertyValue(v).trim(); }
  function fmtTime(s) { s = Math.floor(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  /* ---------- shared bits */
  var api = {
    score: function (txt) { $('#gmScore').textContent = txt || ''; },
    best: function (id, value, lowerWins, show) {
      var k = 'gm.best.' + id, b = LS.get(k, null);
      if (value != null && (b == null || (lowerWins ? value < b : value > b))) { b = value; LS.set(k, b); }
      $('#gmBest').textContent = b == null ? '' : t('gm.best', { n: show ? show(b) : b });
      return b;
    },
    over: function (msg, sub) {
      var o = el('div', 'gm-over'); o.appendChild(el('b', '', '')).textContent = msg;
      if (sub) o.appendChild(el('small', '', '')).textContent = sub;
      var btn = el('button', 'btn primary big'); btn.type = 'button'; btn.textContent = t('gm.new');
      btn.addEventListener('click', function () { start(current); }); o.appendChild(btn);
      stage.appendChild(o);
    },
    tapToStart: function (onGo) {
      var o = el('div', 'gm-over soft'); o.appendChild(el('b', '', '')).textContent = t('gm.tap');
      o.addEventListener('pointerdown', function (e) { e.preventDefault(); o.remove(); onGo(); });
      stage.appendChild(o); return o;
    },
    size: function () { var r = stage.getBoundingClientRect(); return { w: Math.floor(r.width), h: Math.floor(r.height) }; },
    keys: function (fn) { // arrow keys / WASD while this game is open (ignored when typing in a field)
      var h = function (e) {
        if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
        var k = { ArrowUp: 'u', ArrowDown: 'd', ArrowLeft: 'l', ArrowRight: 'r', w: 'u', s: 'd', a: 'l', d: 'r', W: 'u', S: 'd', A: 'l', D: 'r', ' ': 'x', Enter: 'x' }[e.key];
        if (k) { e.preventDefault(); fn(k); }
      };
      document.addEventListener('keydown', h); return function () { document.removeEventListener('keydown', h); };
    },
    clock: function () { // a pausable game timer in seconds
      var acc0 = 0, since = 0;
      return {
        start: function () { if (!since) since = Date.now(); },
        pause: function () { if (since) { acc0 += Date.now() - since; since = 0; } },
        secs: function () { return (acc0 + (since ? Date.now() - since : 0)) / 1000; },
        running: function () { return !!since; }
      };
    }
  };

  /* ================================================================ SNAKE */
  function Snake() {
    var W, H, cols, rows, cell, cv, cx, snake, dir, next, food, timer = 0, alive = false, score = 0, paused = false, unkey, started = false;
    var wrap = el('div', 'gm-row');
    cv = el('canvas', 'gm-canvas'); wrap.appendChild(cv);
    var pad = el('div', 'gm-pad');
    [['u', 'up'], ['l', 'left'], ['r', 'right'], ['d', 'down']].forEach(function (p) {
      var b = el('button', 'gm-key k-' + p[0], '<svg viewBox="0 0 24 24" class="ico"><path d="' + { u: 'M5 15l7-7 7 7', d: 'M5 9l7 7 7-7', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7' }[p[0]] + '"/></svg>');
      b.type = 'button'; b.setAttribute('aria-label', p[1]);
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); turn(p[0]); });
      pad.appendChild(b);
    });
    wrap.appendChild(pad); stage.appendChild(wrap);
    var sz = api.size();
    rows = 18; cell = Math.floor(Math.min((sz.h - 8) / rows, 60)); cols = Math.floor((sz.w - pad.getBoundingClientRect().width - 60) / cell);
    W = cols * cell; H = rows * cell; cv.width = W; cv.height = H;
    cx = cv.getContext('2d');
    function reset() {
      var y = Math.floor(rows / 2); snake = [[5, y], [4, y], [3, y]]; dir = 'r'; next = 'r'; score = 0; alive = true; placeFood();
      api.score(t('gm.score', { n: 0 })); api.best('snake'); draw();
    }
    function placeFood() {
      do { food = [rnd(cols), rnd(rows)]; } while (snake.some(function (s) { return s[0] === food[0] && s[1] === food[1]; }));
    }
    function turn(d) {
      if (!started) { started = true; if (tapO) tapO.remove(); run(); }
      var opp = { u: 'd', d: 'u', l: 'r', r: 'l' };
      if (d === 'x') { togglePause(); return; }
      if (d !== opp[dir]) next = d;
    }
    function speed() { return Math.max(65, 135 - score * 2.5); }
    function run() { clearTimeout(timer); if (!alive || paused) return; timer = setTimeout(function () { step(); run(); }, speed()); }
    function step() {
      dir = next;
      var h = snake[0], n = [h[0] + (dir === 'r') - (dir === 'l'), h[1] + (dir === 'd') - (dir === 'u')];
      if (n[0] < 0 || n[1] < 0 || n[0] >= cols || n[1] >= rows || snake.some(function (s, i) { return i < snake.length - 1 && s[0] === n[0] && s[1] === n[1]; })) {
        alive = false; draw(); var b = api.best('snake', score); api.over(t('gm.lose'), t('gm.score', { n: score }) + (score && score >= b ? ' · ' + t('gm.record') : '')); return;
      }
      snake.unshift(n);
      if (n[0] === food[0] && n[1] === food[1]) { score++; api.score(t('gm.score', { n: score })); placeFood(); } else snake.pop();
      draw();
    }
    function draw() {
      cx.fillStyle = 'rgba(255,255,255,.03)'; cx.clearRect(0, 0, W, H); cx.fillRect(0, 0, W, H);
      cx.fillStyle = 'rgba(255,255,255,.035)';
      for (var x = 0; x < cols; x++) for (var y = 0; y < rows; y++) if ((x + y) % 2) cx.fillRect(x * cell, y * cell, cell, cell);
      var c = acc();
      cx.shadowColor = '#ff4f7b'; cx.shadowBlur = cell * 0.6; cx.fillStyle = '#ff4f7b';
      cx.beginPath(); cx.arc(food[0] * cell + cell / 2, food[1] * cell + cell / 2, cell * 0.34, 0, Math.PI * 2); cx.fill();
      cx.shadowBlur = 0;
      snake.forEach(function (s, i) {
        cx.globalAlpha = Math.max(0.45, 1 - i / (snake.length + 6));
        cx.fillStyle = i ? c : '#fff';
        var p = cell * 0.08; roundRect(cx, s[0] * cell + p, s[1] * cell + p, cell - 2 * p, cell - 2 * p, cell * 0.28); cx.fill();
      });
      cx.globalAlpha = 1;
    }
    function togglePause() { if (!alive) return; paused = !paused; if (!paused) run(); }
    // swipe on the board
    var sx = 0, sy = 0;
    cv.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; if (!started) turn(dir); });
    cv.addEventListener('pointerup', function (e) {
      var dx = e.clientX - sx, dy = e.clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'd' : 'u'));
    });
    unkey = api.keys(turn);
    reset();
    var tapO = api.tapToStart(function () { started = true; run(); });
    return {
      pause: function () { if (alive && !paused) { paused = true; clearTimeout(timer); } },
      resume: function () { if (alive && paused && started) { paused = false; run(); } },
      destroy: function () { clearTimeout(timer); unkey(); }
    };
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  /* ================================================================ MINES */
  function Mines() {
    var C = 18, R = 9, M = 25, cells, first = true, done = false, flagMode = false, left, clock = api.clock(), tick = 0;
    var wrap = el('div', 'gm-row');
    var grid = el('div', 'mn-grid'); wrap.appendChild(grid);
    var side = el('div', 'gm-side');
    var mode = el('div', 'seg'); mode.innerHTML = '<button type="button" data-m="dig" class="on"></button><button type="button" data-m="flag"></button>';
    mode.children[0].textContent = t('gm.dig'); mode.children[1].textContent = '🚩 ' + t('gm.flag');
    mode.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; flagMode = b.getAttribute('data-m') === 'flag'; mode.children[0].classList.toggle('on', !flagMode); mode.children[1].classList.toggle('on', flagMode); });
    side.appendChild(mode);
    var info = el('div', 'gm-info'); side.appendChild(info);
    side.appendChild(el('small', 'gm-tip', '')).textContent = t('gm.minestip');
    wrap.appendChild(side); stage.appendChild(wrap);
    var sz = api.size(), cs = Math.floor(Math.min((sz.h - 6) / R, (sz.w - side.getBoundingClientRect().width - 60) / C));
    grid.style.gridTemplateColumns = 'repeat(' + C + ', ' + cs + 'px)'; grid.style.fontSize = (cs * 0.5) + 'px';
    cells = [];
    for (var i = 0; i < C * R; i++) {
      var b = el('button', 'mn-c'); b.type = 'button'; b.style.width = b.style.height = cs + 'px';
      (function (k) {
        var timerLP = 0, long = false;
        b.addEventListener('pointerdown', function () { long = false; timerLP = setTimeout(function () { long = true; flag(k); }, 450); });
        b.addEventListener('pointerup', function () { clearTimeout(timerLP); if (!long) (flagMode ? flag : dig)(k); });
        b.addEventListener('pointerleave', function () { clearTimeout(timerLP); });
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      })(i);
      grid.appendChild(b); cells.push({ b: b, mine: false, n: 0, open: false, flag: false });
    }
    function nb(k) { var x = k % C, y = Math.floor(k / C), out = []; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; var nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < C && ny < R) out.push(ny * C + nx); } return out; }
    function lay(safe) {
      var ban = nb(safe).concat(safe), pool = [];
      for (var k = 0; k < C * R; k++) if (ban.indexOf(k) < 0) pool.push(k);
      shuffle(pool).slice(0, M).forEach(function (k) { cells[k].mine = true; });
      cells.forEach(function (c, k) { c.n = nb(k).filter(function (j) { return cells[j].mine; }).length; });
      left = C * R - M;
    }
    function dig(k) {
      var c = cells[k]; if (done || c.open || c.flag) return;
      if (first) { first = false; lay(k); clock.start(); tick = setInterval(upd, 500); }
      if (c.mine) { lose(k); return; }
      var stack = [k];
      while (stack.length) {
        var j = stack.pop(), d = cells[j]; if (d.open || d.flag) continue;
        d.open = true; left--; d.b.classList.add('open'); if (d.n) { d.b.textContent = d.n; d.b.classList.add('n' + d.n); }
        else nb(j).forEach(function (q) { if (!cells[q].open) stack.push(q); });
      }
      if (left === 0) win(); upd();
    }
    function flag(k) {
      var c = cells[k]; if (done || c.open || first) return;
      c.flag = !c.flag; c.b.classList.toggle('flag', c.flag); c.b.textContent = c.flag ? '🚩' : ''; upd();
    }
    function lose(k) {
      done = true; clock.pause(); clearInterval(tick);
      cells.forEach(function (c, j) { if (c.mine) { c.b.classList.add('mine'); c.b.textContent = '✹'; } else if (c.flag) c.b.classList.add('wrong'); });
      cells[k].b.classList.add('boom'); upd(); setTimeout(function () { api.over(t('gm.lose')); }, 600);
    }
    function win() {
      done = true; clock.pause(); clearInterval(tick);
      var s = Math.round(clock.secs()); api.best('mines', s, true, fmtTime);
      api.over(t('gm.win'), t('gm.time', { n: fmtTime(s) }));
    }
    function upd() {
      var f = cells.filter(function (c) { return c.flag; }).length;
      info.innerHTML = '<div><small></small><b></b></div><div><small></small><b></b></div>';
      info.children[0].firstChild.textContent = t('gm.minesleft'); info.children[0].lastChild.textContent = M - f;
      info.children[1].firstChild.textContent = t('gm.timer'); info.children[1].lastChild.textContent = fmtTime(clock.secs());
      api.score(t('gm.mines', { n: M }));
    }
    upd(); api.best('mines', null, true, fmtTime);
    return { pause: function () { clock.pause(); }, resume: function () { if (!first && !done) clock.start(); }, destroy: function () { clearInterval(tick); } };
  }

  /* ================================================================ SUDOKU */
  function Sudoku() {
    var level = LS.get('gm.sudoku.level', 'easy'), HOLES = { easy: 38, medium: 47, hard: 54 };
    var sol, puz, cur, sel = -1, mistakes = 0, done = false, clock = api.clock(), tick = 0;
    function okAt(g, i, v) {
      var r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3;
      for (var k = 0; k < 9; k++) { if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false; }
      for (var y = 0; y < 3; y++) for (var x = 0; x < 3; x++) if (g[(br + y) * 9 + bc + x] === v) return false;
      return true;
    }
    function fill(g) {
      var i = g.indexOf(0); if (i < 0) return true;
      var vs = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (var k = 0; k < 9; k++) { if (okAt(g, i, vs[k])) { g[i] = vs[k]; if (fill(g)) return true; g[i] = 0; } }
      return false;
    }
    function count(g, limit) { // number of solutions, stopping at limit
      var i = g.indexOf(0); if (i < 0) return 1;
      var n = 0;
      for (var v = 1; v <= 9 && n < limit; v++) if (okAt(g, i, v)) { g[i] = v; n += count(g, limit - n); g[i] = 0; }
      return n;
    }
    function make() {
      sol = new Array(81).fill(0); fill(sol);
      puz = sol.slice(); var holes = 0, order = shuffle(Array.from({ length: 81 }, function (_, i) { return i; }));
      for (var k = 0; k < order.length && holes < HOLES[level]; k++) {
        var i = order[k], keep = puz[i]; puz[i] = 0;
        if (count(puz.slice(), 2) !== 1) puz[i] = keep; else holes++;
      }
      cur = puz.slice();
    }
    var wrap = el('div', 'gm-row');
    var board = el('div', 'sd-board'); wrap.appendChild(board);
    var side = el('div', 'gm-side');
    var lv = el('div', 'seg'); ['easy', 'medium', 'hard'].forEach(function (l) { var b = el('button', l === level ? 'on' : ''); b.type = 'button'; b.textContent = t('gm.' + l); b.addEventListener('click', function () { LS.set('gm.sudoku.level', l); start(current); }); lv.appendChild(b); });
    side.appendChild(lv);
    var pad = el('div', 'sd-pad');
    for (var n = 1; n <= 9; n++) (function (v) { var b = el('button', 'btn big'); b.type = 'button'; b.textContent = v; b.addEventListener('click', function () { put(v); }); pad.appendChild(b); })(n);
    var er = el('button', 'btn big sd-erase'); er.type = 'button'; er.textContent = t('gm.erase'); er.addEventListener('click', function () { put(0); }); pad.appendChild(er);
    side.appendChild(pad);
    var info = el('div', 'gm-info'); side.appendChild(info);
    wrap.appendChild(side); stage.appendChild(wrap);
    var sz = api.size(), cs = Math.floor((sz.h - 10) / 9);
    board.style.gridTemplateColumns = 'repeat(9, ' + cs + 'px)'; board.style.fontSize = (cs * 0.52) + 'px';
    var cellsEl = [];
    make();
    for (var i = 0; i < 81; i++) (function (k) {
      var b = el('button', 'sd-c'); b.type = 'button'; b.style.width = b.style.height = cs + 'px';
      var r = Math.floor(k / 9), c = k % 9;
      if (c % 3 === 2 && c < 8) b.classList.add('br'); if (r % 3 === 2 && r < 8) b.classList.add('bb');
      b.addEventListener('click', function () { sel = k; paint(); });
      board.appendChild(b); cellsEl.push(b);
    })(i);
    function put(v) {
      if (done || sel < 0 || puz[sel]) return;
      clock.start(); if (!tick) tick = setInterval(upd, 1000);
      cur[sel] = v;
      if (v && v !== sol[sel]) { mistakes++; cellsEl[sel].classList.add('shake'); setTimeout(function (e) { e.classList.remove('shake'); }, 400, cellsEl[sel]); }
      paint(); upd();
      if (cur.every(function (x, i) { return x === sol[i]; })) {
        done = true; clock.pause(); clearInterval(tick);
        var s = Math.round(clock.secs()); api.best('sudoku.' + level, s, true, fmtTime);
        setTimeout(function () { api.over(t('gm.win'), t('gm.time', { n: fmtTime(s) })); }, 300);
      }
    }
    function paint() {
      var sv = sel >= 0 ? cur[sel] : 0, sr = Math.floor(sel / 9), sc = sel % 9;
      cellsEl.forEach(function (b, i) {
        var r = Math.floor(i / 9), c = i % 9, v = cur[i];
        b.textContent = v || '';
        b.classList.toggle('given', !!puz[i]);
        b.classList.toggle('bad', !!v && !puz[i] && v !== sol[i]);
        b.classList.toggle('sel', i === sel);
        b.classList.toggle('peer', sel >= 0 && i !== sel && (r === sr || c === sc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(sc / 3))));
        b.classList.toggle('same', !!sv && v === sv && i !== sel);
      });
    }
    function upd() {
      info.innerHTML = '<div><small></small><b></b></div><div><small></small><b></b></div>';
      info.children[0].firstChild.textContent = t('gm.timer'); info.children[0].lastChild.textContent = fmtTime(clock.secs());
      info.children[1].firstChild.textContent = t('gm.mistakes'); info.children[1].lastChild.textContent = mistakes;
      api.score(t('gm.' + level));
    }
    var unkey = api.keys(function (k) {
      if (sel < 0) sel = 0;
      var r = Math.floor(sel / 9), c = sel % 9;
      if (k === 'u') r = (r + 8) % 9; if (k === 'd') r = (r + 1) % 9; if (k === 'l') c = (c + 8) % 9; if (k === 'r') c = (c + 1) % 9;
      sel = r * 9 + c; paint();
    });
    var digit = function (e) { if (/^[1-9]$/.test(e.key)) put(+e.key); else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0); };
    document.addEventListener('keydown', digit);
    paint(); upd(); api.best('sudoku.' + level, null, true, fmtTime);
    return {
      pause: function () { clock.pause(); }, resume: function () { if (tick && !done) clock.start(); },
      destroy: function () { clearInterval(tick); unkey(); document.removeEventListener('keydown', digit); }
    };
  }

  /* ================================================================ MEMORY */
  var MEM_ICONS = [
    ['#ff4f7b', '<path d="M12 20.3S3.2 15 3.2 9.2A4.9 4.9 0 0 1 8 4.2c1.7 0 3.2.9 4 2.3.8-1.4 2.3-2.3 4-2.3a4.9 4.9 0 0 1 4.8 5c0 5.8-8.8 11.1-8.8 11.1z"/>'],
    ['#ffc247', '<path d="m12 3.3 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.7l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>'],
    ['#2fa8ff', '<path d="M5 17H3.5v-4.3L5.6 7.6A2 2 0 0 1 7.4 6.4h9.2a2 2 0 0 1 1.8 1.2l2.1 5.1V17H19"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>'],
    ['#20d47c', '<path d="M9 17.5V5.5l11-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>'],
    ['#9a52ff', '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'],
    ['#ff9024', '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>'],
    ['#7cc8ff', '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8"/>'],
    ['#18d6c8', '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5z"/>'],
    ['#ff2fd2', '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'],
    ['#a8e63a', '<path d="M12 21c-5-2.5-8-6.5-8-11a8 8 0 0 1 16 0c0 4.5-3 8.5-8 11zM12 21V9"/>'],
    ['#ffd9aa', '<path d="M9.2 17.5h5.6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.5 1 1.3 1 2.1v.1h5.2v-.1c0-.8.3-1.6 1-2.1A6 6 0 0 0 12 3z"/>'],
    ['#ff5a26', '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>']
  ];
  function Memory() {
    var pairs = 12, cards = [], open = [], moves = 0, found = 0, lock = false, clock = api.clock(), tick = 0;
    var deck = shuffle(MEM_ICONS.slice(0, pairs).concat(MEM_ICONS.slice(0, pairs)).map(function (x, i) { return { k: MEM_ICONS.indexOf(x), x: x }; }));
    var grid = el('div', 'mm-grid'); stage.appendChild(grid);
    var sz = api.size(), cw = Math.floor(Math.min((sz.w - 7 * 14) / 8, ((sz.h - 2 * 14) / 3) * 0.78)), ch = Math.floor(cw / 0.78);
    grid.style.gridTemplateColumns = 'repeat(8, ' + cw + 'px)'; grid.style.gridAutoRows = ch + 'px';
    deck.forEach(function (d) {
      var b = el('button', 'mm-card', '<span class="mm-back"></span><span class="mm-face"><svg viewBox="0 0 24 24" class="ico" style="color:' + d.x[0] + '">' + d.x[1] + '</svg></span>');
      b.type = 'button'; b.addEventListener('click', function () { flip(d, b); }); grid.appendChild(b); cards.push(b);
    });
    function flip(d, b) {
      if (lock || b.classList.contains('up')) return;
      clock.start(); if (!tick) tick = setInterval(upd, 1000);
      b.classList.add('up'); open.push([d, b]);
      if (open.length < 2) return;
      moves++; upd(); lock = true;
      var a = open[0], c = open[1]; open = [];
      if (a[0].k === c[0].k) {
        a[1].classList.add('done'); c[1].classList.add('done'); lock = false; found++;
        if (found === pairs) { clock.pause(); clearInterval(tick); api.best('memory', moves, true); setTimeout(function () { api.over(t('gm.win'), t('gm.moves', { n: moves }) + ' · ' + fmtTime(clock.secs())); }, 500); }
      } else setTimeout(function () { a[1].classList.remove('up'); c[1].classList.remove('up'); lock = false; }, 850);
    }
    function upd() { api.score(t('gm.moves', { n: moves }) + ' · ' + fmtTime(clock.secs())); }
    upd(); api.best('memory', null, true);
    return { pause: function () { clock.pause(); }, resume: function () { if (tick && found < pairs) clock.start(); }, destroy: function () { clearInterval(tick); } };
  }

  /* ================================================================ FOUR IN A ROW (against the car) */
  function Four() {
    var C = 7, R = 6, b, turn, over = false, level = LS.get('gm.four.level', 'medium'), DEPTH = { easy: 2, medium: 4, hard: 6 };
    var tally = LS.get('gm.four.tally', { w: 0, l: 0, d: 0 });
    var wrap = el('div', 'gm-row');
    var board = el('div', 'fr-board'); wrap.appendChild(board);
    var side = el('div', 'gm-side');
    var lv = el('div', 'seg'); ['easy', 'medium', 'hard'].forEach(function (l) { var x = el('button', l === level ? 'on' : ''); x.type = 'button'; x.textContent = t('gm.' + l); x.addEventListener('click', function () { LS.set('gm.four.level', l); start(current); }); lv.appendChild(x); });
    side.appendChild(lv);
    var status = el('div', 'gm-status'); side.appendChild(status);
    var info = el('div', 'gm-info'); side.appendChild(info);
    wrap.appendChild(side); stage.appendChild(wrap);
    var sz = api.size(), cs = Math.floor(Math.min((sz.h - 30) / R, (sz.w - side.getBoundingClientRect().width - 60) / C));
    board.style.gridTemplateColumns = 'repeat(' + C + ', ' + cs + 'px)'; board.style.gridAutoRows = cs + 'px';
    var holes = [];
    for (var i = 0; i < C * R; i++) { var h = el('div', 'fr-h'); (function (c) { h.addEventListener('click', function () { play(c); }); })(i % C); board.appendChild(h); holes.push(h); }
    b = new Array(C * R).fill(0); turn = LS.get('gm.four.first', 1) === 1 ? 1 : 2; LS.set('gm.four.first', turn === 1 ? 2 : 1);
    function drop(g, c, p) { for (var r = R - 1; r >= 0; r--) if (!g[r * C + c]) { g[r * C + c] = p; return r * C + c; } return -1; }
    function lines(g, p) {
      var out = [];
      var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
      for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) dirs.forEach(function (d) {
        var cells = []; for (var k = 0; k < 4; k++) { var rr = r + d[1] * k, cc = c + d[0] * k; if (rr < 0 || rr >= R || cc >= C) return; cells.push(rr * C + cc); }
        if (cells.every(function (q) { return g[q] === p; })) out.push(cells);
      });
      return out;
    }
    function scoreWin(w, me) {
      var m = 0, o = 0, e = 0; w.forEach(function (v) { if (v === me) m++; else if (v === 0) e++; else o++; });
      if (m === 4) return 1000; if (m === 3 && e === 1) return 6; if (m === 2 && e === 2) return 2; if (o === 3 && e === 1) return -5; return 0;
    }
    function evalBoard(g, me) {
      var s = 0;
      for (var r = 0; r < R; r++) s += (g[r * C + 3] === me ? 3 : 0);
      var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
      for (var r2 = 0; r2 < R; r2++) for (var c = 0; c < C; c++) dirs.forEach(function (d) {
        var w = []; for (var k = 0; k < 4; k++) { var rr = r2 + d[1] * k, cc = c + d[0] * k; if (rr < 0 || rr >= R || cc >= C) return; w.push(g[rr * C + cc]); }
        s += scoreWin(w, me);
      });
      return s;
    }
    var ORDER = [3, 2, 4, 1, 5, 0, 6];
    function minimax(g, depth, a, bt, maxing) {
      if (lines(g, 2).length) return 100000 + depth;
      if (lines(g, 1).length) return -100000 - depth;
      if (depth === 0 || g.indexOf(0) < 0) return evalBoard(g, 2);
      var best = maxing ? -Infinity : Infinity;
      for (var i = 0; i < 7; i++) {
        var c = ORDER[i], q = drop(g, c, maxing ? 2 : 1); if (q < 0) continue;
        var v = minimax(g, depth - 1, a, bt, !maxing); g[q] = 0;
        if (maxing) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); bt = Math.min(bt, v); }
        if (a >= bt) break;
      }
      return best;
    }
    function cpu() {
      var bestC = 3, bestV = -Infinity;
      ORDER.forEach(function (c) {
        var q = drop(b, c, 2); if (q < 0) return;
        var v = minimax(b, DEPTH[level] - 1, -Infinity, Infinity, false) + (level === 'easy' ? Math.random() * 40 : 0); b[q] = 0;
        if (v > bestV) { bestV = v; bestC = c; }
      });
      return bestC;
    }
    function play(c) { if (over || turn !== 1) return; if (move(c, 1)) { turn = 2; paint(); setTimeout(cpuMove, 350); } }
    function cpuMove() { if (over) return; move(cpu(), 2); turn = 1; paint(); }
    function move(c, p) {
      var q = drop(b, c, p); if (q < 0) return false;
      holes[q].classList.add('p' + p, 'drop'); holes[q].style.setProperty('--fall', (Math.floor(q / C) + 1));
      var w = lines(b, p);
      if (w.length) { over = true; w.forEach(function (l) { l.forEach(function (k) { holes[k].classList.add('win'); }); }); end(p === 1 ? 'w' : 'l'); }
      else if (b.indexOf(0) < 0) { over = true; end('d'); }
      return true;
    }
    function end(r) {
      tally[r]++; LS.set('gm.four.tally', tally); paint();
      setTimeout(function () { api.over(t(r === 'w' ? 'gm.win' : r === 'l' ? 'gm.carwins' : 'gm.draw')); }, 900);
    }
    function paint() {
      status.textContent = over ? '' : turn === 1 ? t('gm.yourturn') : t('gm.cputurn');
      info.innerHTML = '<div><small></small><b></b></div><div><small></small><b></b></div><div><small></small><b></b></div>';
      [['gm.you', tally.w], ['gm.car', tally.l], ['gm.draws', tally.d]].forEach(function (x, i) { info.children[i].firstChild.textContent = t(x[0]); info.children[i].lastChild.textContent = x[1]; });
      api.score(t('gm.' + level)); $('#gmBest').textContent = '';
    }
    paint();
    if (turn === 2) setTimeout(cpuMove, 500);
    return { destroy: function () { over = true; } };
  }

  /* ================================================================ BRICK BREAKER */
  function Bricks() {
    var cv = el('canvas', 'gm-canvas full'); stage.appendChild(cv);
    var sz = api.size(), W = cv.width = sz.w, H = cv.height = sz.h, cx = cv.getContext('2d');
    var cols = 12, rows, bricks, bw, bh = Math.round(H * 0.045), top = Math.round(H * 0.1), gap = 6;
    var pw = Math.round(W * 0.12), ph = Math.round(H * 0.025), px = W / 2, py = H - ph * 3;
    var ball, speed, lives, score, level, raf = 0, last = 0, stuck = true, paused = false, alive = true, keyDir = 0, unkey;
    var COLORS = ['#ff4f7b', '#ff9024', '#ffc247', '#20d47c', '#2fa8ff', '#9a52ff', '#ff2fd2'];
    function setup(lv) {
      level = lv; rows = Math.min(4 + lv, 8); bw = (W - gap * (cols + 1)) / cols; bricks = [];
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) bricks.push({ x: gap + c * (bw + gap), y: top + r * (bh + gap), hp: r < lv - 1 ? 2 : 1, col: COLORS[r % COLORS.length] });
      speed = H * (0.62 + lv * 0.07); resetBall();
    }
    function resetBall() { stuck = true; ball = { x: px, y: py - 12, r: Math.max(7, H * 0.014), vx: 0, vy: 0 }; }
    function launch() { if (!stuck) return; stuck = false; var a = -Math.PI / 2 + (Math.random() - 0.5) * 0.8; ball.vx = Math.cos(a) * speed; ball.vy = Math.sin(a) * speed; }
    function hud() { api.score(t('gm.score', { n: score }) + ' · ' + t('gm.level', { n: level }) + ' · ' + t('gm.lives', { n: lives })); }
    function step(dt) {
      if (keyDir) px = Math.max(pw / 2, Math.min(W - pw / 2, px + keyDir * W * 0.9 * dt));
      if (stuck) { ball.x = px; ball.y = py - ball.r - 1; return; }
      ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
      if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
      if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
      if (ball.vy > 0 && ball.y + ball.r >= py && ball.y < py + ph && ball.x > px - pw / 2 - ball.r && ball.x < px + pw / 2 + ball.r) {
        var hit = (ball.x - px) / (pw / 2), a = -Math.PI / 2 + hit * 1.05, sp = Math.hypot(ball.vx, ball.vy);
        ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp; ball.y = py - ball.r;
      }
      if (ball.y > H + ball.r * 2) {
        lives--; hud();
        if (lives <= 0) { alive = false; api.best('bricks', score); api.over(t('gm.lose'), t('gm.score', { n: score })); return; }
        resetBall();
      }
      for (var i = 0; i < bricks.length; i++) {
        var k = bricks[i]; if (k.hp <= 0) continue;
        if (ball.x + ball.r > k.x && ball.x - ball.r < k.x + bw && ball.y + ball.r > k.y && ball.y - ball.r < k.y + bh) {
          var ox = Math.min(ball.x + ball.r - k.x, k.x + bw - (ball.x - ball.r)), oy = Math.min(ball.y + ball.r - k.y, k.y + bh - (ball.y - ball.r));
          if (ox < oy) ball.vx = -ball.vx; else ball.vy = -ball.vy;
          k.hp--; score += 10; hud();
          if (bricks.every(function (q) { return q.hp <= 0; })) { setup(level + 1); hud(); }
          break;
        }
      }
    }
    function draw() {
      cx.clearRect(0, 0, W, H);
      bricks.forEach(function (k) {
        if (k.hp <= 0) return; cx.fillStyle = k.col; cx.globalAlpha = k.hp > 1 ? 1 : 0.85;
        roundRect(cx, k.x, k.y, bw, bh, bh * 0.3); cx.fill();
        if (k.hp > 1) { cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 2; cx.stroke(); }
      });
      cx.globalAlpha = 1; cx.fillStyle = acc(); cx.shadowColor = acc(); cx.shadowBlur = 18;
      roundRect(cx, px - pw / 2, py, pw, ph, ph / 2); cx.fill();
      cx.fillStyle = '#fff'; cx.shadowColor = '#fff'; cx.shadowBlur = 14;
      cx.beginPath(); cx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
    }
    function frame(ts) {
      if (!alive) return;
      var dt = Math.min(0.033, (ts - (last || ts)) / 1000); last = ts;
      if (!paused) { var n = 3; for (var i = 0; i < n; i++) step(dt / n); }
      draw(); raf = requestAnimationFrame(frame);
    }
    function aim(e) { var r = cv.getBoundingClientRect(); px = Math.max(pw / 2, Math.min(W - pw / 2, (e.clientX - r.left) * (W / r.width))); }
    cv.addEventListener('pointermove', aim);
    cv.addEventListener('pointerdown', function (e) { aim(e); launch(); });
    unkey = api.keys(function (k) { if (k === 'x' || k === 'u') launch(); });
    var kd = function (e) { if (e.key === 'ArrowLeft' || e.key === 'a') keyDir = -1; if (e.key === 'ArrowRight' || e.key === 'd') keyDir = 1; };
    var ku = function (e) { if ((e.key === 'ArrowLeft' || e.key === 'a') && keyDir < 0) keyDir = 0; if ((e.key === 'ArrowRight' || e.key === 'd') && keyDir > 0) keyDir = 0; };
    document.addEventListener('keydown', kd); document.addEventListener('keyup', ku);
    lives = 3; score = 0; setup(1); hud(); api.best('bricks');
    raf = requestAnimationFrame(frame);
    return {
      pause: function () { paused = true; }, resume: function () { paused = false; last = 0; },
      destroy: function () { alive = false; cancelAnimationFrame(raf); unkey(); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); }
    };
  }

  /* ================================================================ TIC-TAC-TOE (against the car) */
  function TTT() {
    var b = new Array(9).fill(0), over = false, level = LS.get('gm.ttt.level', 'hard'), tally = LS.get('gm.ttt.tally', { w: 0, l: 0, d: 0 });
    var LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    var wrap = el('div', 'gm-row');
    var grid = el('div', 'tt-grid'); wrap.appendChild(grid);
    var side = el('div', 'gm-side');
    var lv = el('div', 'seg'); ['easy', 'hard'].forEach(function (l) { var x = el('button', l === level ? 'on' : ''); x.type = 'button'; x.textContent = t('gm.' + l); x.addEventListener('click', function () { LS.set('gm.ttt.level', l); start(current); }); lv.appendChild(x); });
    side.appendChild(lv);
    var status = el('div', 'gm-status'); side.appendChild(status);
    var info = el('div', 'gm-info'); side.appendChild(info);
    wrap.appendChild(side); stage.appendChild(wrap);
    var sz = api.size(), cs = Math.floor((sz.h - 30) / 3);
    grid.style.gridTemplateColumns = 'repeat(3, ' + cs + 'px)'; grid.style.gridAutoRows = cs + 'px';
    var cells = [];
    for (var i = 0; i < 9; i++) (function (k) { var c = el('button', 'tt-c'); c.type = 'button'; c.addEventListener('click', function () { play(k); }); grid.appendChild(c); cells.push(c); })(i);
    function winner(g) { for (var i = 0; i < 8; i++) { var l = LINES[i]; if (g[l[0]] && g[l[0]] === g[l[1]] && g[l[1]] === g[l[2]]) return { p: g[l[0]], l: l }; } return null; }
    function mm(g, p) {
      var w = winner(g); if (w) return w.p === 2 ? 10 : -10; if (g.indexOf(0) < 0) return 0;
      var best = p === 2 ? -99 : 99;
      for (var i = 0; i < 9; i++) if (!g[i]) { g[i] = p; var v = mm(g, 3 - p); g[i] = 0; best = p === 2 ? Math.max(best, v) : Math.min(best, v); }
      return best;
    }
    function cpu() {
      var free = []; b.forEach(function (v, i) { if (!v) free.push(i); });
      if (level === 'easy' && Math.random() < 0.5) return free[rnd(free.length)];
      var bestI = free[0], bestV = -99;
      shuffle(free).forEach(function (i) { b[i] = 2; var v = mm(b, 1); b[i] = 0; if (v > bestV) { bestV = v; bestI = i; } });
      return bestI;
    }
    var mark = function (p) { return p === 1 ? '<svg viewBox="0 0 24 24" class="ico tt-x"><path d="M6 6l12 12M18 6 6 18"/></svg>' : '<svg viewBox="0 0 24 24" class="ico tt-o"><circle cx="12" cy="12" r="7"/></svg>'; };
    function set(k, p) { b[k] = p; cells[k].innerHTML = mark(p); cells[k].classList.add('on'); }
    function check() {
      var w = winner(b);
      if (w) { over = true; w.l.forEach(function (k) { cells[k].classList.add('win'); }); end(w.p === 1 ? 'w' : 'l'); return true; }
      if (b.indexOf(0) < 0) { over = true; end('d'); return true; }
      return false;
    }
    function play(k) { if (over || b[k]) return; set(k, 1); if (check()) return; status.textContent = t('gm.cputurn'); setTimeout(function () { set(cpu(), 2); if (!check()) paint(); }, 380); }
    function end(r) { tally[r]++; LS.set('gm.ttt.tally', tally); paint(); setTimeout(function () { api.over(t(r === 'w' ? 'gm.win' : r === 'l' ? 'gm.carwins' : 'gm.draw')); }, 800); }
    function paint() {
      status.textContent = over ? '' : t('gm.yourturn');
      info.innerHTML = '<div><small></small><b></b></div><div><small></small><b></b></div><div><small></small><b></b></div>';
      [['gm.you', tally.w], ['gm.car', tally.l], ['gm.draws', tally.d]].forEach(function (x, i) { info.children[i].firstChild.textContent = t(x[0]); info.children[i].lastChild.textContent = x[1]; });
      api.score(t('gm.' + level)); $('#gmBest').textContent = '';
    }
    var carFirst = LS.get('gm.ttt.first', 1) === 2; LS.set('gm.ttt.first', carFirst ? 1 : 2);
    paint();
    if (carFirst) setTimeout(function () { set(level === 'hard' ? 4 : rnd(9), 2); paint(); }, 400);
    return { destroy: function () { over = true; } };
  }

  /* ================================================================ list + page */
  var GAMES = [
    { id: 'snake', make: Snake, c: '#20d47c,#0a7d55', ico: '<path d="M4 17c0-3 2-4 4-4h6a3 3 0 0 0 0-6H9"/><circle class="f" cx="8" cy="7" r="1.6"/><path d="M4 17h3"/>' },
    { id: 'mines', make: Mines, c: '#ff5a26,#b3261e', ico: '<circle cx="12" cy="13" r="6"/><path d="M12 3.5V7M18.7 6.3l-2.2 2.2M5.3 6.3l2.2 2.2M3.5 13H6M18 13h2.5"/><circle class="f" cx="10" cy="11" r="1.4"/>' },
    { id: 'sudoku', make: Sudoku, c: '#2f6bff,#1b3ea8', ico: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>' },
    { id: 'memory', make: Memory, c: '#9a52ff,#5a2bd6', ico: '<rect x="3" y="5" width="8" height="12" rx="1.6"/><rect x="13" y="7" width="8" height="12" rx="1.6"/><path d="M17 11.5v4M15 13.5h4"/>' },
    { id: 'four', make: Four, c: '#ffc247,#d98300', ico: '<rect x="3" y="4" width="18" height="16" rx="2.2"/><circle cx="8" cy="9" r="1.8"/><circle cx="12" cy="9" r="1.8"/><circle class="f" cx="8" cy="15" r="1.8"/><circle class="f" cx="12" cy="15" r="1.8"/><circle class="f" cx="16" cy="15" r="1.8"/>' },
    { id: 'bricks', make: Bricks, c: '#ff4f7b,#b0225a', ico: '<rect x="3" y="4" width="5" height="3" rx=".8"/><rect x="9.5" y="4" width="5" height="3" rx=".8"/><rect x="16" y="4" width="5" height="3" rx=".8"/><rect x="6" y="8.5" width="5" height="3" rx=".8"/><rect x="13" y="8.5" width="5" height="3" rx=".8"/><circle class="f" cx="12" cy="15.5" r="1.4"/><path d="M8 19.5h8"/>' },
    { id: 'ttt', make: TTT, c: '#18d6c8,#0d7f9a', ico: '<path d="M9 3.5v17M15 3.5v17M3.5 9h17M3.5 15h17"/>' }
  ];
  function renderHome() {
    var box = $('#gmHome'); box.innerHTML = '';
    var grid = el('div', 'gm-grid'); box.appendChild(grid);
    GAMES.forEach(function (g) {
      var b = el('button', 'gm-card'); b.type = 'button';
      var c = g.c.split(',');
      b.innerHTML = '<span class="gm-ico" style="background:linear-gradient(135deg,' + c[0] + ',' + c[1] + ')"><svg viewBox="0 0 24 24" class="ico">' + g.ico + '</svg></span><b></b><small></small>';
      b.querySelector('b').textContent = t('g.' + g.id); b.querySelector('small').textContent = t('gd.' + g.id);
      b.addEventListener('click', function () { start(g); });
      grid.appendChild(b);
    });
  }
  function stop() { if (active) { try { active.destroy(); } catch (e) { /* ignore */ } active = null; } stage.innerHTML = ''; }
  function start(g) {
    stop(); current = g;
    $('#gmHome').hidden = true; $('#gmPlay').hidden = false;
    $('#gmTitle').textContent = t('g.' + g.id); api.score(''); $('#gmBest').textContent = '';
    requestAnimationFrame(function () { if (current === g) active = g.make(); });
    LS.set('gm.last', g.id);
  }
  function home() { stop(); current = null; $('#gmPlay').hidden = true; $('#gmHome').hidden = false; renderHome(); }
  $('#gmBack').addEventListener('click', home);
  $('#gmNew').addEventListener('click', function () { if (current) start(current); });
  renderHome();
  return {
    id: 'games',
    show: function () { if (active && active.resume) active.resume(); },
    hide: function () { if (active && active.pause) active.pause(); },
    relabel: function () { if (!current) renderHome(); else $('#gmTitle').textContent = t('g.' + current.id); }
  };
});
