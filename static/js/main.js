/* Hide & Seek Safari - client */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OUT = HNS.OUT;
  const socket = io();

  const me = { id: null, name: '' };
  let room = null;           // latest public room info
  let game = null;           // current round
  let lob = null;            // the lobby room scene
  let mode = 'none';         // which scene is on screen: 'lobby' | 'game' | 'none'
  const cur = () => (mode === 'lobby' ? lob : game);
  let lastResult = null;
  let avatar = loadAvatar();

  /* ============================================================ helpers */
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function toast(msg, kind) {
    const t = el('div', 'toast' + (kind ? ' ' + kind : '')); t.textContent = msg; $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  function showScreen(name) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    mode = name === 'game' || name === 'lobby' ? name : 'none';
    canvas.classList.toggle('on', mode !== 'none');
    document.body.classList.toggle('scene-on', mode !== 'none');
    document.body.classList.toggle('in-lobby', mode === 'lobby');
    if (mode !== 'none') resize();
  }
  const currentScreen = () => { const s = $('.screen.active'); return s ? s.id.replace('screen-', '') : ''; };
  function loadAvatar() {
    try { const a = JSON.parse(localStorage.getItem('hns_avatar')); if (a && a.animal && a.top) return Object.assign(HNS.defaultAvatar(), a); } catch (e) { /* ignore */ }
    return HNS.defaultAvatar();
  }
  function saveProfile(name) {
    try { localStorage.setItem('hns_avatar', JSON.stringify(avatar)); localStorage.setItem('hns_name', name); } catch (e) { /* ignore */ }
  }
  function loadName() { try { return localStorage.getItem('hns_name') || ''; } catch (e) { return ''; } }
  const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ============================================================ 1. designer */
  function buildDesigner() {
    const animals = $('#opt-animals'); animals.innerHTML = '';
    HNS.ANIMALS.forEach((a) => {
      const b = el('button', 'animal'); b.type = 'button'; b.dataset.v = a;
      b.appendChild(el('span', '', HNS.LABELS[a]));
      b.onclick = () => { avatar = Object.assign({}, HNS.SIGNATURE[a], { animal: a }); refreshDesigner(); };
      animals.appendChild(b);
    });
    chips('#opt-top', HNS.OPTIONS.top, 'top');
    swatches('#opt-topcolor', HNS.OPTIONS.topColor, 'topColor');
    chips('#opt-bottom', HNS.OPTIONS.bottom, 'bottom');
    swatches('#opt-bottomcolor', HNS.OPTIONS.bottomColor, 'bottomColor');
    chips('#opt-hat', HNS.OPTIONS.hat, 'hat');
    chips('#opt-glasses', HNS.OPTIONS.glasses, 'glasses');
    chips('#opt-acc', HNS.OPTIONS.acc, 'acc');
    refreshDesigner();
  }
  function chips(sel, list, key) {
    const box = $(sel); box.innerHTML = '';
    list.forEach(([v, emoji, label]) => {
      const b = el('button', 'chip', emoji + ' ' + label); b.type = 'button'; b.dataset.v = v;
      b.onclick = () => { avatar[key] = v; refreshDesigner(); };
      box.appendChild(b);
    });
  }
  function swatches(sel, list, key) {
    const box = $(sel); box.innerHTML = '';
    list.forEach((v) => {
      const b = el('button', 'sw' + (v === 'default' ? ' auto' : '')); b.type = 'button'; b.dataset.v = v;
      b.title = v === 'default' ? 'Natural colour' : v;
      if (v !== 'default') b.style.background = v;
      b.onclick = () => { avatar[key] = v; refreshDesigner(); };
      box.appendChild(b);
    });
  }
  function refreshDesigner() {
    $$('#opt-animals .animal').forEach((b) => {
      const a = b.dataset.v; b.classList.toggle('sel', a === avatar.animal);
      const cv = HNS.thumb(Object.assign({}, avatar, { animal: a }), 64, 104);
      const old = $('canvas', b); if (old) old.replaceWith(cv); else b.prepend(cv);
    });
    const map = { '#opt-top': 'top', '#opt-topcolor': 'topColor', '#opt-bottom': 'bottom', '#opt-bottomcolor': 'bottomColor', '#opt-hat': 'hat', '#opt-glasses': 'glasses', '#opt-acc': 'acc' };
    Object.entries(map).forEach(([sel, key]) => $$(sel + ' > *').forEach((b) => b.classList.toggle('sel', b.dataset.v === avatar[key])));
  }

  $('#btn-random').onclick = () => { avatar = HNS.randomAvatar(); refreshDesigner(); };
  $('#name-input').value = loadName();
  $('#name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  $('#btn-login').onclick = doLogin;
  function doLogin() {
    const inp = $('#name-input'), name = inp.value.trim();
    if (!name) { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); inp.focus(); toast('Give your animal a name first!', 'err'); return; }
    saveProfile(name);
    socket.emit('login', { name, avatar });
  }

  /* animated previews (login + menu) */
  let lookYaw = 0, previewYaw = 0, previewHover = false, lastPreviewT = performance.now();
  const previewAnim = HNS.makeAnim();
  window.addEventListener('mousemove', (e) => { lookYaw = Math.max(-1.1, Math.min(1.1, (e.clientX / innerWidth - 0.5) * 2.4)); });
  ['preview', 'menu-preview'].forEach((id) => { const e = $('#' + id); e.addEventListener('pointerenter', () => { previewHover = true; }); e.addEventListener('pointerleave', () => { previewHover = false; }); });
  function drawPreview(cv, scaleMul) {
    const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    const s = Math.min(2.6, (cv.height - 30) / HNS.avatarTop(avatar)) * (scaleMul || 1);
    const now = performance.now(), dt = Math.min(0.05, (now - lastPreviewT) / 1000);
    previewYaw += (lookYaw - previewYaw) * Math.min(1, dt * 6);
    if (cv.id === 'preview' || !drawPreview.stepped) { drawPreview.stepped = true; HNS.stepAnim(previewAnim, dt, previewHover ? Math.sin(previewYaw) * 100 : 0, previewHover ? Math.cos(previewYaw) * 100 : 0, previewHover); }
    HNS.drawAvatar(c, avatar, cv.width / 2, cv.height - 22, s, { anim: previewAnim, yaw: previewYaw, t: now / 1000 });
  }
  function previewLoop() {
    requestAnimationFrame(previewLoop); drawPreview.stepped = false;
    const s = currentScreen();
    if (s === 'login') drawPreview($('#preview'));
    else if (s === 'menu') drawPreview($('#menu-preview'));
    lastPreviewT = performance.now();
  }

  /* ============================================================ 2. menu */
  $('#btn-create').onclick = () => socket.emit('create_room');
  $('#btn-join').onclick = joinByCode;
  $('#code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinByCode(); });
  $('#code-input').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  function joinByCode() {
    const code = $('#code-input').value.trim().toUpperCase();
    if (code.length < 5) { toast('Room codes have 5 characters.', 'err'); return; }
    socket.emit('join_room_code', { code });
  }
  $('#btn-logout').onclick = () => { if (room) socket.emit('leave_room'); room = null; showScreen('login'); };

  /* ============================================================ 3. lobby */
  function renderLobby() {
    if (!room) return;
    $('#room-code').textContent = room.code;
    $('#lobby-count').textContent = room.players.length + (room.players.length === 1 ? ' player' : ' players') + ' in the room';
    renderMapPicker();
    const info = MAP_INFO.find((m) => m[0] === room.map) || MAP_INFO[1];
    $('#btn-maps').textContent = 'Map: ' + info[1];
    const isHost = room.host === me.id, enough = room.players.length >= 2;
    const start = $('#btn-start');
    start.classList.toggle('hidden', !isHost);
    start.disabled = !enough;
    start.textContent = room.round > 0 ? 'Start next round' : 'Start game';
    $('#lobby-note').textContent = isHost
      ? (enough ? 'Everyone ready? Press start!' : 'Share the code above. You need at least 2 players.')
      : 'Waiting for the host to start the game…';
  }
  function renderMapPicker() {
    const box = $('#map-picker'), isHost = room.host === me.id; box.innerHTML = '';
    MAP_INFO.forEach(([id, name, desc, bg]) => {
      const b = el('button', 'map-card' + (room.map === id ? ' sel' : '')); b.type = 'button'; b.disabled = !isHost;
      const sw = el('div', 'sw-row'); sw.style.background = bg; b.appendChild(sw);
      b.appendChild(el('b', '', name)); b.appendChild(el('span', '', desc));
      b.onclick = () => socket.emit('set_map', { map: id });
      box.appendChild(b);
    });
    $('#map-note').textContent = isHost ? '(you choose)' : '(host chooses)';
  }
  $('#btn-start').onclick = () => socket.emit('start_game');
  $('#btn-leave-lobby').onclick = leaveRoom;
  $('#btn-maps').onclick = () => $('#map-panel').classList.remove('hidden');
  $('#btn-maps-close').onclick = () => $('#map-panel').classList.add('hidden');
  $('#btn-help').onclick = () => $('#help-panel').classList.remove('hidden');
  $('#btn-help-close').onclick = () => $('#help-panel').classList.add('hidden');
  /* Copy to clipboard. navigator.clipboard only exists on HTTPS/localhost, so on a LAN address
     (http://192.168...) we fall back to a hidden textarea + execCommand, and only report success if it worked. */
  function legacyCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      const ok = !!document.execCommand && document.execCommand('copy');
      ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true, () => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }
  function selectCode() {
    try { const r = document.createRange(); r.selectNodeContents($('#room-code')); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) { /* ignore */ }
  }
  $('#room-code').addEventListener('click', selectCode);
  $('#btn-copy').onclick = () => {
    const code = room ? room.code : ''; if (!code) return;
    copyText(code).then((ok) => {
      if (ok) toast('Code ' + code + ' copied!', 'good');
      else { selectCode(); toast('Could not copy automatically. The code ' + code + ' is selected, press Ctrl+C.', 'err'); }
    });
  };
  function leaveRoom() { socket.emit('leave_room'); room = null; game = null; lob = null; hideResults(); $('#map-panel').classList.add('hidden'); showScreen('menu'); }
  $('#btn-leave-game').onclick = leaveRoom;

  /* ============================================================ sockets */
  socket.on('logged_in', (d) => { me.id = d.id; me.name = d.name; $('#menu-name').textContent = d.name; showScreen('menu'); });
  socket.on('error_msg', (d) => toast(d.msg, 'err'));
  socket.on('toast', (d) => toast(d.msg));
  socket.on('joined_room', () => { initLobby(); showScreen('lobby'); });
  socket.on('room_update', (d) => {
    room = d; renderLobby(); syncLobbyPlayers();
    if (lastResult && !$('#results').classList.contains('hidden')) showResults(lastResult, true);
  });
  socket.on('to_lobby', () => {
    hideResults(); game = null;
    if (room) { if (!lob) initLobby(); lob.ready = false; lob.shots = []; Object.values(lob.players).forEach((p) => { p.seeded = false; p.hold = null; p.snowUntil = 0; p.bonkUntil = 0; }); showScreen('lobby'); }
  });
  socket.on('disconnect', () => {
    toast('Connection lost. Log in again to keep playing.', 'err');
    me.id = null; room = null; game = null; lob = null; hideResults(); showScreen('login');
  });

  socket.on('round_start', (d) => {
    hideResults(); lastResult = null; $('#map-panel').classList.add('hidden'); $('#help-panel').classList.add('hidden'); initGame(d); showScreen('game');
  });
  socket.on('state', onState);
  socket.on('lobby_state', (d) => {
    if (!lob) return;
    d.p.forEach((e) => {
      const p = lob.players[e.id]; if (!p) return;
      p.visible = true; p.stunned = e.s; p.hold = e.h;
      if (e.id === me.id) {
        if (!lob.ready) { lob.me.x = e.x; lob.me.y = e.y; lob.me.vx = lob.me.vy = 0; p.rx = p.tx = e.x; p.ry = p.ty = e.y; lob.ready = true; }
      } else {
        if (!p.seeded) { p.rx = e.x; p.ry = e.y; p.seeded = true; }
        p.tx = e.x; p.ty = e.y; p.dir = e.d; p.moving = e.m;
      }
    });
  });
  socket.on('lobby_hold', (d) => { const p = lob && lob.players[d.id]; if (p) p.hold = d.kind; });
  socket.on('lobby_throw', (d) => {
    if (!lob) return;
    const by = lob.players[d.by], sx = by ? by.rx : d.x, sy = by ? by.ry : d.y;
    const tp = d.target && lob.players[d.target], dx = tp ? tp.rx : d.tx, dy = tp ? tp.ry : d.ty;
    if (by) by.throwAt = lob.clock;
    lob.shots.push({ kind: d.kind, x: sx, y: sy, tx: d.tx, ty: d.ty, target: d.target, t: 0, d0: Math.max(60, Math.hypot(dx - sx, dy - sy)), ang: Math.atan2(dy - sy, dx - sx), z0: 66 * lob.avs, by: d.by });
  });
  socket.on('attack_anim', (d) => { const g = cur(); if (g && g.players[d.id]) g.players[d.id].swingAt = g.clock; });
  socket.on('knockback', (d) => {
    const g = cur(); if (!g) return; const m = g.me;
    m.vx = d.vx; m.vy = d.vy; m.stunUntil = g.clock + d.stun; g.shake = 12;
  });
  socket.on('pushed', (d) => {
    if (!cur()) return;
    burst(d.x, d.y - 30, 12, ['#fff', '#ffcf33', '#ff5d73'], 260, 0.55, 5);
    floatText(d.x, d.y - 90, 'POW!', '#ffcf33', 30);
  });
  socket.on('fight', (d) => {
    const g = cur(); if (!g) return; const until = g.clock + d.t;
    [d.a, d.b].forEach((id) => { const p = g.players[id]; if (p) p.fightUntil = until; });
    if (d.a === me.id || d.b === me.id) g.me.fightUntil = until;
    g.fx.push({ x: d.x, y: d.y, start: g.clock, until });
    g.shake = 8;
    floatText(d.x, d.y - 100, 'FIGHT!', '#ff5d73', 32);
  });
  socket.on('found', (d) => {
    if (!game) return; const p = game.players[d.id];
    if (p) { p.found = true; toast((d.id === me.id ? 'You were' : p.name + ' was') + ' found!', d.id === me.id ? 'err' : ''); }
    burst(d.x, d.y - 40, 26, ['#ffcf33', '#ff5d73', '#3ec5f0', '#7bd957', '#b085f5'], 320, 0.9, 6);
    floatText(d.x, d.y - 100, 'FOUND!', '#fff', 30);
    if (d.id === me.id) banner('You were found!', 'You are a ghost now. Roam around and watch.');
  });
  socket.on('round_end', (d) => {
    if (!game) return; game.over = true; lastResult = d;
    const seekerWon = d.winner === 'seeker';
    if (!d.abort) banner(seekerWon ? 'Everyone found!' : "Time's up!", seekerWon ? 'The seeker wins' : 'The hiders win');
    setTimeout(() => { if (game && game.over) showResults(d); }, 1600);
  });

  /* ============================================================ results overlay */
  function hideResults() { $('#results').classList.add('hidden'); $('#results').innerHTML = ''; }
  function showResults(d, quiet) {
    const box = $('#results'); box.innerHTML = '';
    const card = el('div', 'card result-card');
    let title;
    if (d.abort) title = '<h2>Round cancelled</h2>';
    else if (d.winner === 'seeker') title = '<h2 class="win-seeker">Seeker wins!</h2>';
    else title = '<h2 class="win-hiders">Hiders win!</h2>';
    card.innerHTML = title;
    if (d.note) card.appendChild(el('div', 'muted', d.note));
    const sl = el('div', 'seeker-line'); sl.appendChild(HNS.thumb(d.seeker.avatar, 56, 80));
    const sn = el('span'); sn.textContent = d.seeker.name + ' was the seeker'; sl.appendChild(sn); card.appendChild(sl);
    const info = el('div', 'muted');
    info.textContent = 'Found: ' + (d.found.length ? d.found.join(', ') : 'nobody') + '  |  Escaped: ' + (d.survivors.length ? d.survivors.join(', ') : 'nobody');
    card.appendChild(info);
    const board = el('div', 'board');
    d.scoreboard.forEach((r, i) => {
      const row = el('div', 'board-row' + (r.id === me.id ? ' me' : ''));
      row.appendChild(HNS.thumb(r.avatar, 46, 66));
      const nm = el('span', 'nm'); nm.textContent = (i + 1) + '. ' + r.name; row.appendChild(nm);
      row.appendChild(el('b', '', r.score + ' pts')); board.appendChild(row);
    });
    card.appendChild(board);
    const isHost = room && room.host === me.id, row = el('div', 'row');
    if (isHost) {
      const again = el('button', 'btn coral', 'Play again (new seeker)'); again.onclick = () => socket.emit('play_again');
      const back = el('button', 'btn ghost', 'Back to lobby'); back.onclick = () => socket.emit('back_to_lobby');
      row.append(again, back);
    } else {
      row.appendChild(el('div', 'muted', 'Waiting for the host to start the next round…'));
      const lv = el('button', 'btn ghost small', 'Leave room'); lv.onclick = leaveRoom; row.appendChild(lv);
    }
    card.appendChild(row); box.appendChild(card); box.classList.remove('hidden');
  }

  /* ============================================================ game setup */
  const canvas = $('#game'), ctx = canvas.getContext('2d');
  let VW = 0, VH = 0, DPR = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); VW = innerWidth; VH = innerHeight;
    canvas.width = VW * DPR; canvas.height = VH * DPR; canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
  }
  window.addEventListener('resize', resize);

  const TREE_PAL = [['#256f3f', '#2f9e57', '#4bbd6e'], ['#2b7a4a', '#37ad62', '#63cf80'], ['#1f6a4e', '#2a9a6c', '#52c795']];
  const THEMES = {
    meadow: { ground: '#79cc68', blobs: ['rgba(255,255,255,.07)', 'rgba(30,110,50,.09)'], tufts: ['#5fb653', '#8ee27f'], dots: ['#fff', '#ffe36e', '#ffb3c7', '#c9a6ff'], dotCenter: '#ffcf33', bush: ['#2f9e57', '#4bbd6e', '#7bd957'], tree: TREE_PAL, rock: '#9aa3ad', edge: '#1f6b3a', dash: '#4bbd6e', bg: '#1d5a47', mini: '#79cc68' },
    forest: { ground: '#4a9453', blobs: ['rgba(0,40,20,.14)', 'rgba(140,220,120,.08)'], tufts: ['#3a7d43', '#6bbf6f'], dots: ['#e8c9a0', '#ff8a8a', '#d9b8ff', '#fff3b0'], dotCenter: null, bush: ['#1f6f3d', '#2f8f4e', '#58b068'], tree: [['#14502e', '#1f7340', '#34964f'], ['#18603a', '#238a4c', '#3fa863'], ['#0f4a3a', '#1a7458', '#2f9877']], rock: '#7e8a8f', edge: '#0f3f24', dash: '#2f8f4e', bg: '#0f3a26', mini: '#4a9453' },
    desert: { ground: '#e8c88a', blobs: ['rgba(255,240,200,.35)', 'rgba(170,110,40,.12)'], tufts: ['#c99b55', '#f3dba6'], dots: ['#b98c58', '#d9a870', '#f6e6bd', '#a07040'], dotCenter: null, bush: ['#7f9548', '#a2b95c', '#c9dc84'], tree: TREE_PAL, rock: '#c2a27a', edge: '#a8793a', dash: '#f3dba6', bg: '#7a5528', mini: '#e8c88a' },
    snow: { ground: '#e6f2fb', blobs: ['rgba(255,255,255,.7)', 'rgba(150,190,225,.18)'], tufts: ['#b9d3e6', '#ffffff'], dots: ['#ffffff', '#cfe8ff', '#b3d4f5', '#ffffff'], dotCenter: null, bush: ['#4f8d7a', '#7ab9a2', '#e9f7ff'], tree: TREE_PAL, rock: '#a9bccb', edge: '#8aa9c2', dash: '#ffffff', bg: '#5b7a96', mini: '#e6f2fb' },
    maze: { ground: '#9bd078', blobs: ['rgba(255,255,255,.06)', 'rgba(30,110,50,.07)'], tufts: ['#74b95c', '#b4e690'], dots: ['#fff', '#ffe36e'], dotCenter: '#ffcf33', checker: 'rgba(255,255,255,.1)', bush: ['#2f9e57', '#4bbd6e', '#7bd957'], tree: TREE_PAL, rock: '#9aa3ad', edge: '#14502e', dash: '#2f9150', bg: '#0f3a26', mini: '#9bd078' },
  };
  const MAP_INFO = [
    ['random', 'Random', 'A different map every round', 'linear-gradient(90deg,#79cc68,#e8c88a,#e6f2fb,#2f9150)'],
    ['meadow', 'Meadow', 'Open fields, trees and bushes', '#79cc68'],
    ['forest', 'Deep Forest', 'Packed with trees. Hard to see far.', '#4a9453'],
    ['desert', 'Desert', 'Cacti, big rocks and sage shrubs', '#e8c88a'],
    ['snow', 'Snowfield', 'Snowy pines and frosty bushes', '#e6f2fb'],
    ['maze', 'Hedge Maze', 'Narrow corridors and sneaky corners', '#2f9150'],
  ];
  const patterns = {};
  function patternFor(id) {
    if (patterns[id]) return patterns[id];
    const T = THEMES[id] || THEMES.meadow;
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
    c.fillStyle = T.ground; c.fillRect(0, 0, 256, 256);
    if (T.checker) { c.fillStyle = T.checker; c.fillRect(0, 0, 128, 128); c.fillRect(128, 128, 128, 128); }
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 26; i++) { c.fillStyle = r() < 0.5 ? T.blobs[0] : T.blobs[1]; c.beginPath(); c.ellipse(r() * 256, r() * 256, 20 + r() * 34, 12 + r() * 20, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 90; i++) { const x = r() * 256, y = r() * 256; c.strokeStyle = T.tufts[r() < 0.5 ? 0 : 1]; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y - 6); c.moveTo(x, y); c.lineTo(x + 2, y - 7); c.stroke(); }
    for (let i = 0; i < 14; i++) { const x = r() * 256, y = r() * 256; c.fillStyle = T.dots[i % T.dots.length]; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); if (T.dotCenter) { c.fillStyle = T.dotCenter; c.beginPath(); c.arc(x, y, 1, 0, 7); c.fill(); } }
    return (patterns[id] = ctx.createPattern(cv, 'repeat'));
  }
  const VISION = 210;   // seeker's circle of light, in world pixels (server sends players within 230)

  function initGame(d) {
    const players = {};
    d.players.forEach((p) => {
      players[p.id] = { id: p.id, name: p.name, avatar: p.avatar, role: p.role, x: p.x, y: p.y, rx: p.x, ry: p.y, tx: p.x, ty: p.y, dir: 1,
        found: false, hidden: false, stunned: false, moving: false, visible: true, swingAt: -9, fightUntil: 0, seed: Math.random() * 10, anim: HNS.makeAnim(), vx: 0, vy: 0, throwAt: -9 };
    });
    const mp = players[me.id];
    game = {
      world: d.world, theme: d.theme || 'meadow', avs: 0.95, solids: d.objects.filter((o) => o.k !== 'bush'), bushes: d.objects.filter((o) => o.k === 'bush'),
      players, seeker: d.seeker, round: d.round, phase: 'hide', left: d.hide, rustles: [], parts: [], fx: [],
      shake: 0, over: false, clock: 0, foundCount: 0, total: d.players.length - 1,
      me: { x: mp.x, y: mp.y, vx: 0, vy: 0, stunUntil: 0, fightUntil: 0, readyAt: 0, dir: 1, sentAt: 0, sx: -1, sy: -1 },
    };
    const iAmSeeker = d.seeker === me.id;
    banner('Round ' + d.round, iAmSeeker ? 'You are the SEEKER! Eyes closed while everyone hides.' : 'Hide! Stand in the middle of a bush.');
    updateHud();
  }

  function banner(text, sub) {
    const b = $('#banner'); b.innerHTML = ''; b.appendChild(document.createTextNode(text));
    if (sub) b.appendChild(el('small', '', sub));
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }

  function onState(s) {
    if (!game) return;
    const prev = game.phase; game.phase = s.t; game.left = s.left; game.rustles = s.rustles || [];
    game.foundCount = s.found; game.total = s.total;
    const seen = new Set();
    s.p.forEach((e) => {
      const p = game.players[e.id]; if (!p) return; seen.add(e.id);
      p.visible = true; p.found = e.f; p.hidden = e.h; p.stunned = e.s;
      if (e.id !== me.id) { p.tx = e.x; p.ty = e.y; p.dir = e.d; p.moving = e.m; }
    });
    Object.keys(game.players).forEach((id) => { if (!seen.has(id)) game.players[id].visible = false; });
    if (prev === 'hide' && s.t === 'seek') {
      banner(game.seeker === me.id ? 'Ready or not, here I come!' : 'The seeker is coming!', game.seeker === me.id ? 'Touch hiders to catch them' : 'Stay hidden or push the seeker away');
    }
    updateHud();
  }

  function updateHud() {
    const g = game; if (!g) return;
    const mp = g.players[me.id], isSeeker = g.seeker === me.id;
    const role = $('#hud-role');
    role.className = 'pill' + (isSeeker ? ' seeker' : mp.found ? ' ghost' : '');
    role.textContent = isSeeker ? 'Seeker' : mp.found ? 'Ghost' : 'Hider';
    $('#hud-phase').textContent = g.phase === 'hide' ? 'Hiding' : 'Seeking';
    $('#hud-timer').textContent = fmt(g.left);
    $('#hud-found').textContent = g.foundCount + '/' + g.total + ' found';
    $('#hidden-chip').classList.toggle('hidden', !(mp.hidden && !mp.found && !g.over));
    const blind = isSeeker && g.phase === 'hide' && !g.over;
    $('#blind').classList.toggle('hidden', !blind);
    if (blind) $('#blind-count').textContent = Math.ceil(g.left);
    let hint;
    if (mp.found) hint = 'You are a ghost. Roam around and watch the rest of the round.';
    else if (isSeeker) hint = 'You only see a small circle of light. A glowing leaf at its edge means a bush is rustling in that direction. Touch hiders to catch them.';
    else hint = 'Move: WASD / arrows. Space: push. Stand in the middle of a bush to disappear. Other hiders can still see your name, so keep moving!';
    $('#hint').textContent = hint;
    const list = $('#hud-players'); list.innerHTML = '';
    Object.values(g.players).forEach((p) => {
      const d = el('div', 'pill' + (p.id === g.seeker ? ' sk' : '') + (p.found ? ' out' : ''));
      d.textContent = (p.id === g.seeker ? '👀 ' : p.found ? '👻 ' : '') + p.name; list.appendChild(d);
    });
  }

  /* ============================================================ input */
  const keys = {}, touchVec = { x: 0, y: 0 };
  window.addEventListener('keydown', (e) => {
    if (mode === 'none' || !cur()) return;
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === ' ') { if (!e.repeat) tryAttack(); return; }
    if (mode === 'lobby' && (k === 'e' || k === 'f' || k === 'enter')) { if (!e.repeat) lobbyUse(); return; }
    keys[k] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => (keys[k] = false)); });
  $('#atk').onclick = tryAttack;

  const isTouch = window.matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');
  (function joystick() {
    const joy = $('#joy'), knob = $('#joy-knob'); let id = null, cx = 0, cy = 0;
    const move = (e) => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const max = 46, d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; touchVec.x = dx / max; touchVec.y = dy / max;
    };
    joy.addEventListener('pointerdown', (e) => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    ['pointerup', 'pointercancel'].forEach((ev) => joy.addEventListener(ev, (e) => { if (e.pointerId === id) { id = null; touchVec.x = touchVec.y = 0; knob.style.transform = ''; } }));
    $('#touch-atk').addEventListener('pointerdown', (e) => { e.preventDefault(); tryAttack(); });
    $('#touch-use').addEventListener('pointerdown', (e) => { e.preventDefault(); lobbyUse(); });
  })();

  function tryAttack() {
    const g = cur(); if (!g || g.over || g.ready === false) return;
    const m = g.me, mp = g.players[me.id], isSeeker = g.seeker === me.id;
    if (!mp || mp.found || (isSeeker && g.phase === 'hide')) return;
    if (g.clock < m.readyAt || g.clock < m.stunUntil || g.clock < m.fightUntil) return;
    m.readyAt = g.clock + 0.7; socket.emit('attack');
  }

  /* ============================================================ simulation */
  const SPEED = 235, PR = 15;
  function updateLocal(dt) {
    const g = cur(), m = g.me, mp = g.players[me.id];
    if (g.ready === false || !mp) return;
    let ix = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0) + touchVec.x;
    let iy = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0) + touchVec.y;
    const len = Math.hypot(ix, iy); if (len > 1) { ix /= len; iy /= len; }
    const locked = g.over || (g.seeker === me.id && g.phase === 'hide') || g.clock < m.fightUntil || g.clock < m.stunUntil;
    const moving = !locked && len > 0.08;
    if (moving) { const sp = mp.found ? SPEED * 1.15 : SPEED; m.x += ix * sp * dt; m.y += iy * sp * dt; if (Math.abs(ix) > 0.1) m.dir = ix > 0 ? 1 : -1; }
    m.x += m.vx * dt; m.y += m.vy * dt;
    const decay = Math.exp(-5 * dt); m.vx *= decay; m.vy *= decay; if (Math.abs(m.vx) < 4) m.vx = 0; if (Math.abs(m.vy) < 4) m.vy = 0;
    for (const o of g.solids) {
      const dx = m.x - o.x, dy = m.y - o.y, d = Math.hypot(dx, dy), min = o.r + PR;
      if (d < min) { const k = d || 1; m.x = o.x + dx / k * min; m.y = o.y + dy / k * min; if (d === 0) m.x += min; }
    }
    const bd = g.bounds || { minX: 30, maxX: g.world.w - 30, minY: 30, maxY: g.world.h - 30 };
    m.x = clamp(m.x, bd.minX, bd.maxX); m.y = clamp(m.y, bd.minY, bd.maxY);
    mp.rx = m.x; mp.ry = m.y; mp.dir = m.dir; mp.moving = moving;
    // network: 20 Hz while moving, heartbeat otherwise
    if (!g.over && (g.clock - m.sentAt > 0.05) && ((Math.abs(m.x - m.sx) + Math.abs(m.y - m.sy) > 0.3) || g.clock - m.sentAt > 0.4)) {
      socket.emit('move', { x: m.x, y: m.y, d: m.dir }); m.sentAt = g.clock; m.sx = m.x; m.sy = m.y;
    }
  }

  /* smooth walking animation state for every visible player, driven by how far they actually moved */
  function animPlayers(g, dt) {
    Object.values(g.players).forEach((p) => {
      if (p._px == null) { p._px = p.rx; p._py = p.ry; }
      const vx = (p.rx - p._px) / Math.max(dt, 0.001), vy = (p.ry - p._py) / Math.max(dt, 0.001);
      p._px = p.rx; p._py = p.ry;
      p.vx += (vx - p.vx) * Math.min(1, dt * 12); p.vy += (vy - p.vy) * Math.min(1, dt * 12);
      const sp = Math.hypot(p.vx, p.vy);
      HNS.stepAnim(p.anim, dt, p.vx, p.vy, sp > 28);
    });
  }
  function updateRemote(dt) {
    const g = cur(), k = Math.min(1, dt * 14);
    Object.values(g.players).forEach((p) => {
      if (p.id === me.id) return;
      p.rx += (p.tx - p.rx) * k; p.ry += (p.ty - p.ry) * k;
    });
    // bush wobble + leaf puffs
    g.bushes.forEach((b) => {
      g.rustles.forEach((r) => { if (Math.abs(r[0] - b.x) < 3 && Math.abs(r[1] - b.y) < 3) b.wob = g.clock + 0.25; });
    });
    Object.values(g.players).forEach((p) => {
      if (p.hidden && p.moving && p.visible) { const b = nearestBush(p); if (b) b.wob = g.clock + 0.25; }
    });
    g.bushes.forEach((b) => { if (b.wob > g.clock && Math.random() < dt * 6) leaf(b.x + (Math.random() - 0.5) * b.r, b.y - b.r * 0.7); });
    g.parts = g.parts.filter((p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; return p.life > 0; });
    g.fx = g.fx.filter((f) => f.until > g.clock);
    g.shake = Math.max(0, g.shake - dt * 30);
  }
  function nearestBush(p) {
    let best = null, bd = 1e9;
    cur().bushes.forEach((b) => { const d = Math.hypot(b.x - p.rx, b.y - p.ry); if (d < bd && d < b.r) { bd = d; best = b; } });
    return best;
  }

  /* particles */
  function burst(x, y, n, cols, sp, life, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = sp * (0.35 + Math.random() * 0.65);
      cur().parts.push({ type: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, grav: 420, life: life, max: life, color: cols[i % cols.length], size: size * (0.6 + Math.random()) });
    }
  }
  function floatText(x, y, text, color, size) { cur().parts.push({ type: 'text', x, y, vx: 0, vy: -70, grav: 0, life: 0.95, max: 0.95, text, color, size }); }
  function leaf(x, y) { cur().parts.push({ type: 'leaf', x, y, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 40, grav: 120, life: 0.8, max: 0.8, color: Math.random() < 0.5 ? '#3bb36a' : '#7bd957', size: 6 }); }

  /* ============================================================ rendering */
  const hash = (o, k) => { const s = Math.sin(o.x * 12.9898 + o.y * 78.233 + k * 37.7) * 43758.5453; return s - Math.floor(s); };

  function drawBush(o, alpha) {
    const g = cur(), pal = THEMES[g.theme].bush, wob = o.wob > g.clock ? Math.sin(g.clock * 40 + o.x) * 2.6 : 0;
    ctx.save(); ctx.translate(o.x + wob, o.y); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, o.r * 0.55, o.r * 1.05, o.r * 0.3, 0, 0, 7); ctx.fill();
    const n = 9, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.283; pts.push([Math.cos(a) * o.r * 0.62, Math.sin(a) * o.r * 0.45 - o.r * 0.3, o.r * 0.45]); }
    pts.push([0, -o.r * 0.35, o.r * 0.55]);
    ctx.fillStyle = OUT; pts.forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], p[2] + 3, 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[0]; pts.forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[1]; pts.forEach((p) => { ctx.beginPath(); ctx.arc(p[0] - p[2] * 0.2, p[1] - p[2] * 0.25, p[2] * 0.62, 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[2]; pts.forEach((p, i) => { if (i % 2 === 0) { ctx.beginPath(); ctx.arc(p[0] - p[2] * 0.3, p[1] - p[2] * 0.4, p[2] * 0.25, 0, 7); ctx.fill(); } });
    if (o.v === 1) { ctx.fillStyle = '#e63946'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc((hash(o, i) - 0.5) * o.r * 1.4, -o.r * 0.1 - hash(o, i + 9) * o.r * 0.8, 3.4, 0, 7); ctx.fill(); } }
    if (o.v === 2) { for (let i = 0; i < 6; i++) { const x = (hash(o, i) - 0.5) * o.r * 1.4, y = -o.r * 0.1 - hash(o, i + 9) * o.r * 0.8; ctx.fillStyle = '#ffb3c7'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#ffcf33'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); } }
    ctx.restore();
  }
  function drawRoundTree(o) {
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 4, o.r * 2.4, o.r * 0.8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a5a33'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(-9, -74, 18, 78); ctx.fill(); ctx.stroke();
    const pal = THEMES[cur().theme].tree[o.v % 3];
    const blobs = [[0, -118, 56], [-40, -90, 42], [40, -90, 42], [0, -80, 44]];
    ctx.fillStyle = OUT; blobs.forEach((b) => { ctx.beginPath(); ctx.arc(b[0], b[1], b[2] + 3, 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[0]; blobs.forEach((b) => { ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[1]; blobs.forEach((b) => { ctx.beginPath(); ctx.arc(b[0] - 4, b[1] - 6, b[2] * 0.82, 0, 7); ctx.fill(); });
    ctx.fillStyle = pal[2]; blobs.forEach((b) => { ctx.beginPath(); ctx.arc(b[0] - 12, b[1] - 16, b[2] * 0.4, 0, 7); ctx.fill(); });
    if (o.v === 1) { ctx.fillStyle = '#e63946'; [[-20, -100], [24, -118], [6, -84], [-36, -80], [38, -92]].forEach((p) => { ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fill(); }); }
    ctx.restore();
  }
  function drawRock(o) {
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 6, o.r * 1.2, o.r * 0.45, 0, 0, 7); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, rr = o.r * (0.85 + hash(o, i) * 0.3); const x = Math.cos(a) * rr * 1.1, y = Math.sin(a) * rr * 0.8 - o.r * 0.35; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fillStyle = THEMES[cur().theme].rock; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-o.r * 0.3, -o.r * 0.7, o.r * 0.4, o.r * 0.2, -0.4, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawPine(o) {
    const snowy = cur().theme === 'snow';
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, 4, o.r * 2.2, o.r * 0.75, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a4f2c'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(-8, -34, 16, 38); ctx.fill(); ctx.stroke();
    const cols = ['#1f6a4e', '#2a8660', '#35a275'];
    [[-26, 64, 52], [-62, 54, 48], [-96, 42, 44]].forEach((t, i) => {
      const y = t[0], w = t[1], h = t[2];
      ctx.beginPath(); ctx.moveTo(-w, y + 12); ctx.lineTo(0, y - h); ctx.lineTo(w, y + 12); ctx.closePath();
      ctx.fillStyle = cols[i]; ctx.fill(); ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.stroke();
      if (snowy) {
        ctx.beginPath(); ctx.moveTo(-w * 0.62, y - h * 0.38); ctx.lineTo(0, y - h); ctx.lineTo(w * 0.62, y - h * 0.38);
        ctx.quadraticCurveTo(w * 0.3, y - h * 0.15, 0, y - h * 0.34); ctx.quadraticCurveTo(-w * 0.3, y - h * 0.15, -w * 0.62, y - h * 0.38);
        ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
      }
    });
    ctx.restore();
  }
  function drawCactus(o) {
    const k = o.r / 16;
    ctx.save(); ctx.translate(o.x, o.y); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, 4, 26, 8, 0, 0, 7); ctx.fill();
    const path = () => { ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -84); ctx.moveTo(0, -38); ctx.lineTo(-22, -38); ctx.lineTo(-22, -62); ctx.moveTo(0, -52); ctx.lineTo(21, -52); ctx.lineTo(21, -72); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    path(); ctx.strokeStyle = OUT; ctx.lineWidth = 24; ctx.stroke();
    path(); ctx.strokeStyle = '#3fa65a'; ctx.lineWidth = 17; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -6); ctx.lineTo(-3, -80); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(20,70,35,.5)'; ctx.lineWidth = 1.5;
    for (let y = -14; y > -80; y -= 12) { ctx.beginPath(); ctx.moveTo(5, y); ctx.lineTo(5, y - 5); ctx.stroke(); }
    if (o.v === 1) { ctx.fillStyle = '#ff6bb0'; ctx.beginPath(); ctx.arc(0, -90, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#ffcf33'; ctx.beginPath(); ctx.arc(0, -90, 2.4, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function drawHedge(o) {
    ctx.save(); ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, 8, o.r + 4, o.r * 0.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(0, -4, o.r + 3, 0, 7); ctx.arc(0, -28, o.r + 3, 0, 7); ctx.fill(); ctx.fillRect(-o.r - 3, -28, 2 * o.r + 6, 24);
    ctx.fillStyle = '#216b3d'; ctx.beginPath(); ctx.arc(0, -4, o.r, 0, 7); ctx.fill(); ctx.fillRect(-o.r, -28, 2 * o.r, 24);
    ctx.fillStyle = '#2f9150'; ctx.beginPath(); ctx.arc(0, -28, o.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#4bbd6e'; ctx.beginPath(); ctx.arc(-5, -33, o.r * 0.5, 0, 7); ctx.fill();
    if (o.v === 2) { ctx.fillStyle = '#ffb3c7'; ctx.beginPath(); ctx.arc(7, -26, 3, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function drawTree(o) {
    if (o.k === 'cactus') drawCactus(o);
    else if (o.k === 'hedge') drawHedge(o);
    else if (cur().theme === 'snow') drawPine(o);
    else drawRoundTree(o);
  }

  function drawPlayer(p) {
    const g = cur(), isMe = p.id === me.id, hid = p.hidden && !p.found;
    const sc = (hid ? 0.55 : 1) * g.avs;
    let alpha = 1; if (p.found) alpha = 0.42; else if (hid) alpha = isMe ? 0.7 : 0.6;
    let ox = 0, oy = 0; if (g.clock < p.fightUntil) { ox = (Math.random() - 0.5) * 6; oy = (Math.random() - 0.5) * 3; }
    const since = g.clock - p.swingAt, ts = g.clock - p.throwAt;
    if (since >= 0 && since < 0.32) {
      const k = since / 0.32; ctx.save(); ctx.globalAlpha = (1 - k) * 0.85; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath(); ctx.ellipse(p.rx, p.ry - 6, 20 + 58 * k, (20 + 58 * k) * 0.55, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    const stunned = p.stunned || (isMe && g.clock < g.me.stunUntil);
    const info = HNS.drawAvatar(ctx, p.avatar, p.rx + ox, p.ry + oy, sc, {
      anim: p.anim, t: g.clock + p.seed, alpha, hold: !!p.hold, stun: stunned || g.clock < p.fightUntil,
      punch: since >= 0 && since < 0.3 ? since / 0.3 : -1, throwP: ts >= 0 && ts < 0.32 ? ts / 0.32 : -1, crouch: hid ? 1 : 0,
    });
    p._info = info;
    drawExtras(p, sc, g, info);
    if (stunned) {
      ctx.save(); ctx.font = '18px serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffcf33';
      for (let i = 0; i < 3; i++) { const a = g.clock * 6 + i * 2.1; ctx.fillText('★', info.top[0] + Math.cos(a) * 22, info.top[1] + 6 + Math.sin(a) * 6); }
      ctx.restore();
    }
  }
  function drawTag(p) {
    const g = cur(), isMe = p.id === me.id;     // hidden players keep their name tag so friends can find them
    const sc = (p.hidden ? 0.55 : 1) * g.avs, top = p._info ? (p.ry - p._info.top[1]) + 12 : HNS.avatarTop(p.avatar) * sc + 8;
    const crown = mode === 'lobby' && room && room.host === p.id ? '👑 ' : '';
    const label = crown + (p.id === g.seeker ? '👀 ' : p.found ? '👻 ' : '') + p.name + (isMe ? ' (you)' : '');
    ctx.save(); ctx.font = '600 14px Fredoka, "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 16, x = p.rx, y = p.ry - top;
    ctx.globalAlpha = p.found ? 0.6 : 1;
    ctx.fillStyle = p.id === g.seeker ? '#ff5d73' : isMe ? '#ffcf33' : '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 11, w, 22, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = p.id === g.seeker ? '#fff' : OUT; ctx.fillText(label, x, y + 1); ctx.restore();
  }
  function drawFight(f) {
    const g = cur(), t = g.clock - f.start; ctx.save(); ctx.translate(f.x, f.y - 22);
    for (let i = 0; i < 9; i++) {
      const a = t * 7 + i * 0.7, r = 26 + Math.sin(t * 9 + i) * 8;
      ctx.fillStyle = i % 2 ? '#f4f4f4' : '#d4d8de'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.65, 13 + (i % 3) * 3, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.font = '26px serif'; ctx.textAlign = 'center';
    ctx.fillText('💥', Math.cos(t * 10) * 14, -8); ctx.fillText('⭐', Math.sin(t * 8) * 30, -30); ctx.fillText('💢', 22, 10);
    ctx.restore();
  }
  function drawParticles() {
    cur().parts.forEach((p) => {
      const a = clamp(p.life / p.max, 0, 1); ctx.save(); ctx.globalAlpha = a;
      if (p.type === 'dot') { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill(); }
      else if (p.type === 'leaf') { ctx.fillStyle = p.color; ctx.translate(p.x, p.y); ctx.rotate(p.life * 6); ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.5, 0, 0, 7); ctx.fill(); }
      else { ctx.font = '700 ' + p.size + 'px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); }
      ctx.restore();
    });
  }

  function drawMinimap() {
    const g = cur(), w = Math.min(170, VW * 0.3), h = w * g.world.h / g.world.w, x = 12, y = VH - h - 12 - (isTouch ? 0 : 0);
    if (isTouch || g.seeker === me.id) return;     // the seeker has no map
    ctx.save(); ctx.globalAlpha = 0.92; ctx.fillStyle = THEMES[g.theme].mini; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke(); ctx.clip();
    const k = w / g.world.w;
    ctx.fillStyle = '#2f9e57'; g.bushes.forEach((b) => { ctx.beginPath(); ctx.arc(x + b.x * k, y + b.y * k, Math.max(2, b.r * k * 0.8), 0, 7); ctx.fill(); });
    ctx.fillStyle = '#8a5a33'; g.solids.forEach((b) => { ctx.fillRect(x + b.x * k - 1, y + b.y * k - 1, 2.5, 2.5); });
    Object.values(g.players).forEach((p) => {
      if (!p.visible || (p.hidden && p.id !== me.id)) return;
      ctx.fillStyle = p.id === g.seeker ? '#ff5d73' : p.found ? '#9aa' : '#fff';
      ctx.strokeStyle = OUT; ctx.lineWidth = p.id === me.id ? 2.5 : 1.2;
      ctx.beginPath(); ctx.arc(x + p.rx * k, y + p.ry * k, p.id === me.id ? 4.5 : 3.4, 0, 7); ctx.fill(); ctx.stroke();
    });
    ctx.restore();
  }

  /* The seeker sees only a soft circle of light; everything else is pitch black.
     Bushes that rustle outside the circle show as drifting leaves at its edge. */
  function drawSeekerDarkness(g, m, camX, camY, z) {
    const px = (m.x - camX) * z, py = (m.y - 34 - camY) * z, R = VISION * z * (1 + Math.sin(g.clock * 2.2) * 0.012);
    const gr = ctx.createRadialGradient(px, py, R * 0.42, px, py, R);
    gr.addColorStop(0, 'rgba(4,7,11,0)'); gr.addColorStop(0.6, 'rgba(4,7,11,.55)'); gr.addColorStop(1, 'rgba(4,7,11,1)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
    g.rustles.forEach((r) => {
      const dx = r[0] - m.x, dy = r[1] - m.y, d = Math.hypot(dx, dy);
      if (d < VISION * 0.92) return;
      const a = Math.atan2(dy, dx), pulse = 0.55 + 0.45 * Math.sin(g.clock * 8), rr = R * 0.8;
      const x = px + Math.cos(a) * rr, y = py + Math.sin(a) * rr;
      ctx.save(); ctx.globalAlpha = pulse; ctx.font = '26px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🍃', x, y); ctx.strokeStyle = '#7bd957'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 18 + pulse * 6, 0, 7); ctx.stroke(); ctx.restore();
    });
  }

  function render() {
    const g = cur(), m = g.me, z = clamp(Math.min(VW / 900, VH / 560), 0.6, 1.25);
    const vw = VW / z, vh = VH / z;
    let cx = m.x - vw / 2, cy = m.y - vh / 2 - 20;
    cx = g.world.w <= vw ? (g.world.w - vw) / 2 : clamp(cx, 0, g.world.w - vw);
    cy = g.world.h <= vh ? (g.world.h - vh) / 2 : clamp(cy, 0, g.world.h - vh);
    const sx = (Math.random() - 0.5) * g.shake, sy = (Math.random() - 0.5) * g.shake;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = THEMES[g.theme].bg; ctx.fillRect(0, 0, VW, VH);
    ctx.setTransform(DPR * z, 0, 0, DPR * z, -(cx + sx) * DPR * z, -(cy + sy) * DPR * z);
    ctx.fillStyle = OUT; ctx.fillRect(-14, -14, g.world.w + 28, g.world.h + 28);
    ctx.fillStyle = patternFor(g.theme); ctx.fillRect(0, 0, g.world.w, g.world.h);
    ctx.strokeStyle = THEMES[g.theme].edge; ctx.lineWidth = 16; ctx.strokeRect(-2, -2, g.world.w + 4, g.world.h + 4);
    ctx.strokeStyle = THEMES[g.theme].dash; ctx.setLineDash([18, 14]); ctx.lineWidth = 4; ctx.strokeRect(10, 10, g.world.w - 20, g.world.h - 20); ctx.setLineDash([]);

    const mp = g.players[me.id], inView = (x, y, pad) => x > cx - pad && x < cx + vw + pad && y > cy - pad && y < cy + vh + pad;
    const items = [];
    g.solids.forEach((o) => { if (inView(o.x, o.y, 160)) items.push({ y: o.y, o, t: o.k }); });
    g.bushes.forEach((o) => { if (inView(o.x, o.y, 140)) items.push({ y: o.y + o.r * 0.55, o, t: 'bush' }); });
    Object.values(g.players).forEach((p) => { if (p.visible && inView(p.rx, p.ry, 120)) items.push({ y: p.ry, o: p, t: 'player' }); });
    items.sort((a, b) => a.y - b.y);
    items.forEach((it) => {
      if (it.t === 'tree' || it.t === 'cactus' || it.t === 'hedge') drawTree(it.o);
      else if (it.t === 'rock') drawRock(it.o);
      else if (it.t === 'bush') {
        const own = mp.hidden && Math.hypot(it.o.x - mp.rx, it.o.y - mp.ry) < it.o.r * 0.6;
        drawBush(it.o, own ? 0.55 : 1);
      } else drawPlayer(it.o);
    });
    g.fx.forEach(drawFight);
    Object.values(g.players).forEach((p) => { if (p.visible && inView(p.rx, p.ry, 120)) drawTag(p); });
    drawParticles();

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (g.seeker === me.id && g.phase === 'seek' && !g.over) drawSeekerDarkness(g, m, cx + sx, cy + sy, z);
    drawMinimap();
    const cd = clamp((m.readyAt - g.clock) / 0.7, 0, 1);
    $('#atk').style.setProperty('--cd', cd.toFixed(2));
  }


  /* ============================================================ lobby room */
  const LOBBY = { w: 1200, h: 760, minY: 230 };
  const GRAB_RANGE = 190;
  const STATIONS = {
    plane: { x: 170, y: 360, label: 'Paper planes', emoji: '✈️', rect: [52, 280, 240, 130] },
    snow: { x: 1030, y: 370, label: 'Snowballs', emoji: '❄️', rect: [950, 225, 160, 190] },
  };

  function initLobby() {
    lob = {
      world: { w: LOBBY.w, h: LOBBY.h }, bounds: { minX: 40, maxX: LOBBY.w - 40, minY: LOBBY.minY, maxY: LOBBY.h - 40 },
      theme: 'lobby', avs: 1.2, ready: false, over: false, seeker: null, phase: 'seek', clock: 0, shake: 0,
      solids: [{ x: 105, y: 360, r: 40 }, { x: 170, y: 360, r: 40 }, { x: 235, y: 360, r: 40 }, { x: 1000, y: 372, r: 42 }, { x: 1062, y: 372, r: 42 }, { x: 70, y: 655, r: 24 }, { x: 1130, y: 655, r: 24 }],
      bushes: [], rustles: [], players: {}, parts: [], fx: [], shots: [], decals: [], hintText: '', cam: { z: 1, ox: 0, oy: 0 },
      me: { x: 600, y: 540, vx: 0, vy: 0, stunUntil: 0, fightUntil: 0, readyAt: 0, dir: 1, sentAt: 0, sx: -1, sy: -1 },
    };
    syncLobbyPlayers();
  }
  function syncLobbyPlayers() {
    if (!lob || !room) return;
    const ids = new Set(room.players.map((p) => p.id));
    room.players.forEach((rp) => {
      let p = lob.players[rp.id];
      if (!p) p = lob.players[rp.id] = { id: rp.id, rx: 600, ry: 540, tx: 600, ty: 540, dir: 1, found: false, hidden: false, stunned: false, moving: false, visible: false, swingAt: -9, fightUntil: 0, seed: Math.random() * 10, hold: null, snowUntil: 0, bonkUntil: 0, seeded: false, anim: HNS.makeAnim(), vx: 0, vy: 0, throwAt: -9 };
      p.name = rp.name; p.avatar = rp.avatar;
    });
    Object.keys(lob.players).forEach((id) => { if (!ids.has(id)) delete lob.players[id]; });
  }

  const dist2 = (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2);
  function nearestStation() {
    const m = lob.me; let best = null, bd = GRAB_RANGE;
    Object.entries(STATIONS).forEach(([k, st]) => { const d = dist2(m.x, m.y, st.x, st.y); if (d < bd) { bd = d; best = k; } });
    return best;
  }
  function tryGrab(kind) {
    const st = STATIONS[kind], m = lob.me;
    if (dist2(m.x, m.y, st.x, st.y) > GRAB_RANGE) { toast('Walk closer to the ' + (kind === 'snow' ? 'snowball maker' : 'desk') + ' first.'); return; }
    socket.emit('lobby_grab', { kind });
  }
  function nearestOther(maxD) {
    const m = lob.me; let best = null, bd = maxD;
    Object.values(lob.players).forEach((p) => { if (p.id === me.id || !p.visible) return; const d = dist2(m.x, m.y, p.rx, p.ry); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  function throwAt(t, wx, wy) { socket.emit('lobby_throw', { tx: t ? t.rx : wx, ty: t ? t.ry : wy, target: t ? t.id : null }); }
  function lobbyUse() {                         // E / F / Enter / touch "Use"
    const g = lob; if (!g || !g.ready) return; const mp = g.players[me.id]; if (!mp) return;
    if (mp.hold) { const t = nearestOther(700); throwAt(t, t ? t.rx : g.me.x + g.me.dir * 420, t ? t.ry : g.me.y); return; }
    const k = nearestStation();
    if (k) tryGrab(k); else toast('Walk up to the desk or the snowball maker first.');
  }
  function lobbyClick(wx, wy) {
    const g = lob, mp = g.players[me.id]; if (!mp) return;
    for (const [k, st] of Object.entries(STATIONS)) {
      const r = st.rect;
      if (wx >= r[0] && wx <= r[0] + r[2] && wy >= r[1] && wy <= r[1] + r[3]) { if (mp.hold) toast('Your hands are full. Throw it first!'); else tryGrab(k); return; }
    }
    if (!mp.hold) return;
    let t = null, bd = 60;
    Object.values(g.players).forEach((p) => {
      if (p.id === me.id || !p.visible) return;
      const top = HNS.avatarTop(p.avatar) * g.avs, d = Math.abs(wx - p.rx);
      if (d < 40 && wy > p.ry - top && wy < p.ry + 16 && d < bd) { bd = d; t = p; }
    });
    throwAt(t, wx, wy);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'lobby' || !lob || !lob.ready) return;
    const r = canvas.getBoundingClientRect(), c = lob.cam;
    lobbyClick((e.clientX - r.left) / c.z - c.ox, (e.clientY - r.top) / c.z - c.oy);
  });

  /* thrown things */
  function updateLobbyShots(dt) {
    const g = lob;
    g.shots = g.shots.filter((s) => {
      const tp = s.target && g.players[s.target], dx = (tp ? tp.rx : s.tx) - s.x, dy = (tp ? tp.ry : s.ty) - s.y, d = Math.hypot(dx, dy);
      s.t += dt;
      if (d < 24 || s.t > 2.4) { impactShot(s, tp); return false; }
      const st = Math.min(d, (s.kind === 'snow' ? 640 : 380) * dt); s.x += dx / d * st; s.y += dy / d * st; s.ang = Math.atan2(dy, dx); s.prog = clamp(1 - d / s.d0, 0, 1);
      return true;
    });
    g.decals = g.decals.filter((d) => g.clock - d.t < 9);
  }
  function impactShot(s, tp) {
    const g = lob, z = 62 * g.avs;
    if (tp) {
      if (s.kind === 'snow') { tp.snowUntil = g.clock + 6; burst(s.x, s.y - z, 18, ['#ffffff', '#dff3ff', '#bfe6ff'], 250, 0.7, 5); floatText(s.x, s.y - z - 50, 'SPLAT!', '#bfe6ff', 28); }
      else { tp.bonkUntil = g.clock + 1.1; burst(s.x, s.y - z, 12, ['#ffffff', '#f1f1f1', '#dcdcdc'], 210, 0.6, 4); floatText(s.x, s.y - z - 50, 'BONK!', '#ffffff', 26); }
      if (tp.id === me.id) { g.shake = s.kind === 'snow' ? 8 : 4; g.me.vx += Math.cos(s.ang) * (s.kind === 'snow' ? 170 : 90); g.me.vy += Math.sin(s.ang) * (s.kind === 'snow' ? 170 : 90); }
    } else {
      g.decals.push({ kind: s.kind, x: s.x, y: s.y, t: g.clock, ang: s.ang });
      if (s.kind === 'snow') burst(s.x, s.y - 6, 10, ['#ffffff', '#dff3ff'], 150, 0.5, 4);
    }
  }
  function planePath(sz) { ctx.beginPath(); ctx.moveTo(14 * sz, 0); ctx.lineTo(-10 * sz, -9 * sz); ctx.lineTo(-5 * sz, 0); ctx.lineTo(-10 * sz, 9 * sz); ctx.closePath(); }
  function drawPlane(sz) {
    planePath(sz); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 * sz, 0); ctx.lineTo(-5 * sz, 0); ctx.moveTo(-5 * sz, 0); ctx.lineTo(-10 * sz, -9 * sz); ctx.strokeStyle = '#a9b4c2'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 * sz, 0); ctx.lineTo(-5 * sz, 0); ctx.lineTo(-10 * sz, 9 * sz); ctx.closePath(); ctx.fillStyle = '#e2e8f0'; ctx.fill();
  }
  function drawSnowball(r) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = '#cfe6f7'; ctx.fill();
    ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.2, r * 0.82, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#6f93b3'; ctx.stroke();
  }
  function drawItem(kind, x, y, sc, t) {
    ctx.save(); ctx.translate(x, y + Math.sin(t * 4) * 1.2);
    if (kind === 'snow') drawSnowball(8.5 * sc * 1.45); else { ctx.rotate(-0.5); drawPlane(1.15 * sc * 1.5); }
    ctx.restore();
  }
  function drawShot(s) {
    const g = lob, prog = s.prog || 0, snow = s.kind === 'snow';
    const z = s.z0 + (55 * g.avs - s.z0) * prog + Math.sin(prog * Math.PI) * (snow ? 46 : 14) + (snow ? 0 : Math.sin(s.t * 16) * 3);
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 9, 4, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(s.x, s.y - z);
    if (snow) drawSnowball(8); else { ctx.rotate(s.ang + Math.sin(s.t * 14) * 0.18); drawPlane(1.3); }
    ctx.restore();
  }
  function drawExtras(p, sc, g, info) {
    if (p.hold && info.handR) drawItem(p.hold, info.handR[0], info.handR[1] - 7 * sc, sc, g.clock);
    const cx = info.head[0], cy = info.head[1];
    if (p.snowUntil > g.clock) {
      const k = Math.min(1, p.snowUntil - g.clock), S = sc * 1.4;
      ctx.save(); ctx.globalAlpha = k;
      [[-17, -20, 10], [4, -27, 9], [19, -13, 8], [-7, -8, 7], [-27, 10, 6], [25, 12, 6], [-4, 34, 7], [16, 40, 5]].forEach(([dx, dy, r]) => {
        ctx.beginPath(); ctx.arc(cx + dx * S, cy + dy * S, r * S, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.8; ctx.strokeStyle = '#9fcdee'; ctx.stroke();
      });
      ctx.restore();
    }
    if (p.bonkUntil > g.clock) {
      ctx.save(); ctx.font = '20px serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffcf33';
      for (let i = 0; i < 3; i++) { const a = g.clock * 7 + i * 2.1; ctx.fillText('★', info.top[0] + Math.cos(a) * 24, info.top[1] + 4 + Math.sin(a) * 7); }
      ctx.restore();
    }
  }

  /* room art */
  function rrPath(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function box(x, y, w, h, r, fill, lw) { rrPath(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = lw || 3; ctx.strokeStyle = OUT; ctx.stroke(); }
  function blob(x, y, rx, ry, fill, lw) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fillStyle = fill; ctx.fill(); if (lw !== 0) { ctx.lineWidth = lw || 3; ctx.strokeStyle = OUT; ctx.stroke(); } }
  let floorPat = null;
  function floorPattern() {
    if (floorPat) return floorPat;
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 120; const c = cv.getContext('2d');
    const cols = ['#d0a26a', '#c99a62', '#d6a971', '#c4935a'];
    for (let row = 0; row < 3; row++) for (let i = -1; i < 3; i++) {
      const x = i * 120 + (row % 2) * 60, y = row * 40;
      c.fillStyle = cols[(row * 3 + i + 5) % 4]; c.fillRect(x, y, 120, 40);
      c.strokeStyle = 'rgba(90,55,25,.55)'; c.lineWidth = 2; c.strokeRect(x, y, 120, 40);
      c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 8, y + 12); c.lineTo(x + 70, y + 12); c.moveTo(x + 30, y + 27); c.lineTo(x + 100, y + 27); c.stroke();
    }
    return (floorPat = ctx.createPattern(cv, 'repeat'));
  }
  function drawRoom() {
    const W = LOBBY.w, H = LOBBY.h;
    ctx.fillStyle = '#2b2a33'; ctx.fillRect(-80, -80, W + 160, H + 160);
    ctx.fillStyle = '#f3e6c9'; ctx.fillRect(0, 0, W, 252);
    ctx.fillStyle = 'rgba(190,150,100,.12)'; for (let x = 0; x < W; x += 60) ctx.fillRect(x, 0, 30, 172);
    ctx.fillStyle = '#d8b684'; ctx.fillRect(0, 172, W, 80);
    ctx.strokeStyle = '#b8935f'; ctx.lineWidth = 3; for (let x = 0; x < W; x += 120) ctx.strokeRect(x + 14, 186, 92, 54);
    ctx.fillStyle = '#a9743f'; ctx.fillRect(0, 166, W, 9); ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, 244, W, 10);
    ctx.fillStyle = floorPattern(); ctx.fillRect(0, 254, W, H - 254);
    const sh = ctx.createLinearGradient(0, 254, 0, 330); sh.addColorStop(0, 'rgba(0,0,0,.28)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sh; ctx.fillRect(0, 254, W, 76);
    ctx.lineWidth = 8; ctx.strokeStyle = OUT; ctx.strokeRect(-4, -4, W + 8, H + 8);
    // windows
    for (const x of [340, 780]) {
      box(x, 46, 110, 112, 8, '#8a5a2b', 4); rrPath(x + 9, 55, 92, 94, 4); ctx.fillStyle = '#bfe6ff'; ctx.fill();
      blob(x + 36, 86, 20, 9, '#fff', 0); blob(x + 62, 80, 24, 11, '#fff', 0); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 55, 55); ctx.lineTo(x + 55, 149); ctx.moveTo(x + 9, 102); ctx.lineTo(x + 101, 102); ctx.stroke();
    }
    // bookshelf over the desk
    box(48, 40, 246, 124, 6, '#9b6a38', 4); ctx.fillStyle = '#7b4f26'; ctx.fillRect(56, 98, 230, 8); ctx.fillRect(56, 150, 230, 8);
    const bc = ['#d9534f', '#3ec5f0', '#f4c430', '#58b368', '#8e5bb5', '#f08a3c', '#e8718d'];
    for (let i = 0; i < 14; i++) { const h = 30 + (i * 7) % 16; box(62 + i * 16, 98 - h, 13, h, 2, bc[i % 7], 2); }
    for (let i = 0; i < 12; i++) { const h = 28 + (i * 5) % 18; box(64 + i * 17 + (i > 6 ? 18 : 0), 150 - h, 14, h, 2, bc[(i + 3) % 7], 2); }
    blob(250, 138, 14, 12, '#58b368'); box(240, 142, 20, 14, 3, '#d9534f', 2);
    // sign with the room code
    box(470, 34, 260, 92, 12, '#b8834a', 5); ctx.fillStyle = '#8a5a2b'; ctx.fillRect(500, 20, 6, 16); ctx.fillRect(694, 20, 6, 16);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff4d6'; ctx.font = '600 17px Fredoka, "Trebuchet MS", sans-serif'; ctx.fillText('JOIN WITH CODE', 600, 62);
    ctx.font = '700 40px Fredoka, "Trebuchet MS", sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = OUT; const code = room ? room.code : '-----';
    for (let i = 0; i < code.length; i++) { const x = 600 + (i - (code.length - 1) / 2) * 34; ctx.strokeText(code[i], x, 106); ctx.fillStyle = '#ffcf33'; ctx.fillText(code[i], x, 106); }
    // snowy painting over the machine
    box(940, 44, 190, 112, 6, '#7a4a22', 4); rrPath(950, 54, 170, 92, 3); ctx.fillStyle = '#cfe9ff'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(950, 146); ctx.lineTo(1000, 82); ctx.lineTo(1040, 120); ctx.lineTo(1075, 76); ctx.lineTo(1120, 146); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.strokeStyle = '#8fb3d1'; ctx.lineWidth = 3; ctx.stroke();
    blob(980, 76, 10, 10, '#ffe07a', 0);
    // rug
    blob(600, 548, 350, 140, '#b8433f'); blob(600, 548, 308, 114, '#e8715a', 0);
    ctx.setLineDash([14, 12]); ctx.strokeStyle = '#f6d28b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(600, 548, 280, 98, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    blob(600, 548, 200, 66, '#f3b95f', 0);
    ctx.textAlign = 'left';
  }
  function drawDesk() {
    blob(170, 408, 140, 22, 'rgba(0,0,0,.22)', 0);
    box(66, 336, 208, 70, 6, '#8a5a2b'); box(80, 346, 86, 50, 4, '#9b6a38', 2); box(174, 346, 86, 50, 4, '#9b6a38', 2);
    blob(123, 371, 8, 3, '#e8c88a', 2); blob(217, 371, 8, 3, '#e8c88a', 2);
    box(52, 286, 236, 56, 10, '#b8834a');
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(66, 296); ctx.lineTo(270, 296); ctx.stroke();
    for (let i = 0; i < 6; i++) { ctx.save(); ctx.translate(112 + i * 1.5, 316 - i * 2.2); ctx.rotate(-0.12 + i * 0.05); box(-30, -12, 60, 24, 2, '#ffffff', 2); ctx.strokeStyle = '#b8c2cf'; ctx.lineWidth = 1.4; for (let l = -6; l <= 6; l += 6) { ctx.beginPath(); ctx.moveTo(-22, l); ctx.lineTo(20, l); ctx.stroke(); } ctx.restore(); }
    ctx.save(); ctx.translate(210, 312); ctx.rotate(0.2); drawPlane(1.7); ctx.restore();
    ctx.save(); ctx.translate(176, 296); ctx.rotate(-0.4); drawPlane(1.3); ctx.restore();
    box(246, 288, 22, 26, 4, '#3ec5f0', 2.5); ctx.strokeStyle = OUT; ctx.lineWidth = 3; for (const [a, b, c2] of [[252, 270, '#f4c430'], [258, 266, '#e63946'], [264, 272, '#58b368']]) { ctx.beginPath(); ctx.moveTo(a, 290); ctx.lineTo(b, 268); ctx.strokeStyle = c2; ctx.stroke(); }
  }
  function drawMachine() {
    blob(1030, 424, 100, 20, 'rgba(0,0,0,.22)', 0);
    box(966, 258, 128, 150, 16, '#6ab7e6'); box(984, 300, 92, 62, 8, '#d9f1ff', 2.5);
    ctx.font = '40px serif'; ctx.textAlign = 'center'; ctx.fillText('❄️', 1030, 345); ctx.textAlign = 'left';
    ctx.beginPath(); ctx.moveTo(948, 232); ctx.lineTo(1112, 232); ctx.lineTo(1082, 264); ctx.lineTo(978, 264); ctx.closePath(); ctx.fillStyle = '#e8f6ff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
    blob(1030, 230, 70, 18, '#ffffff'); blob(1004, 222, 22, 11, '#f4fbff', 2); blob(1056, 224, 24, 12, '#f4fbff', 2);
    box(986, 370, 88, 28, 6, '#bfd3e0'); for (const x of [1008, 1030, 1052]) { ctx.save(); ctx.translate(x, 366 + (x === 1030 ? -4 : 0)); drawSnowball(11); ctx.restore(); }
    blob(1078, 284, 7, 7, '#e63946', 2.5); blob(1078, 312, 7, 7, '#f4c430', 2.5);
  }
  function drawPlant(x, y) {
    blob(x, y + 4, 34, 10, 'rgba(0,0,0,.2)', 0);
    for (const [dx, dy, r] of [[-14, -58, 16], [14, -56, 16], [0, -76, 18], [-4, -48, 15]]) blob(x + dx, y + dy, r, r * 1.2, '#58b368', 3);
    ctx.beginPath(); ctx.moveTo(x - 24, y - 34); ctx.lineTo(x + 24, y - 34); ctx.lineTo(x + 18, y + 4); ctx.lineTo(x - 18, y + 4); ctx.closePath(); ctx.fillStyle = '#d9684f'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.stroke();
  }
  function drawDecals(g) {
    g.decals.forEach((d) => {
      const a = clamp(1 - (g.clock - d.t) / 9, 0, 1); ctx.save(); ctx.globalAlpha = a; ctx.translate(d.x, d.y);
      if (d.kind === 'snow') { blob(0, 0, 18, 8, '#ffffff', 0); blob(-12, 3, 8, 4, '#ffffff', 0); blob(12, -2, 7, 3, '#dff3ff', 0); }
      else { ctx.rotate(d.ang); ctx.scale(1, 0.55); drawPlane(1.2); }
      ctx.restore();
    });
  }
  function stationLabel(key, g) {
    const st = STATIONS[key], mp = g.players[me.id], near = nearestStation() === key && mp && !mp.hold;
    const text = near ? 'E or click' : st.label, y = (key === 'plane' ? 262 : 198) + Math.sin(g.clock * 3) * 3;
    ctx.save(); ctx.globalAlpha = near ? 1 : 0.8; ctx.font = '600 15px Fredoka, "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = st.emoji + ' ' + text, w = ctx.measureText(label).width + 18;
    box(st.x - w / 2, y - 13, w, 26, 13, near ? '#ffcf33' : '#ffffff', 2.5); ctx.fillStyle = OUT; ctx.fillText(label, st.x, y + 1); ctx.restore();
  }
  function renderLobbyScene() {
    const g = lob, z = clamp(Math.min(VW / 1240, (VH - 30) / 800), 0.4, 1.7);
    const ox = (VW / z - LOBBY.w) / 2, oy = (VH / z - LOBBY.h) / 2 - 8;
    g.cam.z = z; g.cam.ox = ox; g.cam.oy = oy;
    const sx = (Math.random() - 0.5) * g.shake, sy = (Math.random() - 0.5) * g.shake;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = '#2b2a33'; ctx.fillRect(0, 0, VW, VH);
    ctx.setTransform(DPR * z, 0, 0, DPR * z, (ox + sx) * DPR * z, (oy + sy) * DPR * z);
    drawRoom(); drawDecals(g);
    const items = [{ y: 410, f: drawDesk }, { y: 426, f: drawMachine }, { y: 662, f: () => drawPlant(70, 662) }, { y: 662, f: () => drawPlant(1130, 662) }];
    Object.values(g.players).forEach((p) => { if (p.visible) items.push({ y: p.ry, p }); });
    items.sort((a, b) => a.y - b.y);
    items.forEach((it) => { if (it.p) drawPlayer(it.p); else it.f(); });
    Object.keys(STATIONS).forEach((k) => stationLabel(k, g));
    g.fx.forEach(drawFight);
    Object.values(g.players).forEach((p) => { if (p.visible) drawTag(p); });
    g.shots.forEach(drawShot);
    drawParticles();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function updateLobbyHint() {
    const g = lob, mp = g.players[me.id]; let t;
    if (!g.ready || !mp) t = 'Joining the room…';
    else if (mp.hold) t = (mp.hold === 'snow' ? '❄️ Snowball ready! ' : '✈️ Paper plane ready! ') + 'Click a player or press F to throw it.';
    else { const k = nearestStation(); t = k ? 'Press E or click to make a ' + (k === 'snow' ? 'snowball ❄️' : 'paper plane ✈️') : 'WASD to move · Space to push · Visit the desk (left) and the snowball maker (right)'; }
    if (t !== g.hintText) { g.hintText = t; $('#lobby-hint').textContent = t; }
  }

  /* ============================================================ main loop */
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const g = mode === 'lobby' ? lob : mode === 'game' ? game : null;
    if (!g) return;
    g.clock += dt;
    updateLocal(dt); updateRemote(dt); animPlayers(g, dt);
    if (mode === 'lobby') { updateLobbyShots(dt); renderLobbyScene(); updateLobbyHint(); } else render();
  }

  buildDesigner();
  requestAnimationFrame(previewLoop);
  requestAnimationFrame(frame);
})();
