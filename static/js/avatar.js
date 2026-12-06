/* Avatars - 2D cartoon characters in the style of the reference sheet.
   Natural proportions, dark-brown outlines, flat cel shading (no gradients, no 3D), jackets, wide trousers with
   cuffs, sneakers, hands with fingers. Each animal is drawn from three real 2D angles - front, back and side
   (side is mirrored for left) - with its own walk cycle per angle. Everything is drawn in code, so tops, bottoms,
   colours, hats, glasses and accessories are customizable. */
(function (global) {
  'use strict';
  const INK = '#4a2d22', TAU = Math.PI * 2, LW = 2.3, HS = 1.28;   // HS: head scale (big, friendly heads)

  const ANIMALS = ['dog', 'cat', 'giraffe', 'koala', 'elephant', 'bunny', 'panda', 'tiger', 'lion', 'monkey'];
  const LABELS = { dog: 'Dog', cat: 'Cat', giraffe: 'Giraffe', koala: 'Koala', elephant: 'Elephant', bunny: 'Bunny', panda: 'Panda', tiger: 'Tiger', lion: 'Lion', monkey: 'Monkey' };
  const OPTIONS = {
    top: [['hoodie', '🧥', 'Hoodie'], ['jacket', '🧥', 'Jacket'], ['tee', '👕', 'T-shirt'], ['none', '🚫', 'Bare']],
    bottom: [['pants', '👖', 'Pants'], ['shorts', '🩳', 'Shorts'], ['skirt', '👗', 'Skirt'], ['overalls', '🧑‍🌾', 'Overalls']],
    hat: [['none', '🚫', 'None'], ['cap', '🧢', 'Cap'], ['beanie', '🧶', 'Beanie'], ['crown', '👑', 'Crown'], ['party', '🎉', 'Party'], ['cowboy', '🤠', 'Cowboy'], ['wizard', '🧙', 'Wizard'], ['tophat', '🎩', 'Top hat']],
    glasses: [['none', '🚫', 'None'], ['round', '👓', 'Round'], ['sunglasses', '😎', 'Shades'], ['heart', '😍', 'Hearts']],
    acc: [['none', '🚫', 'None'], ['bowtie', '🎀', 'Bow tie'], ['scarf', '🧣', 'Scarf'], ['headphones', '🎧', 'Headphones'], ['bandana', '🏴', 'Bandana'], ['necklace', '📿', 'Beads']],
    topColor: ['#c0392b', '#f0a6b8', '#f4c430', '#4f8f5a', '#3f6bd0', '#8e5bb5', '#e8833a', '#efd9b0', '#f5f5f5', '#2b2b2b', '#25407a', '#d9b57a'],
    bottomColor: ['#2b3547', '#2b2b2f', '#c9b58a', '#6b4a2b', '#9db9d6', '#4a4a52', '#3a4252', '#7a3b36', '#5a6b3a', '#e8e0d0'],
  };
  const SIGNATURE = {
    dog:      { top: 'hoodie', topColor: '#c0392b', bottom: 'pants', bottomColor: '#2b3547', hat: 'none', glasses: 'none', acc: 'none' },
    cat:      { top: 'jacket', topColor: '#efd9b0', bottom: 'skirt', bottomColor: '#4a4a52', hat: 'none', glasses: 'none', acc: 'bowtie' },
    giraffe:  { top: 'jacket', topColor: '#d9b57a', bottom: 'pants', bottomColor: '#6b4a2b', hat: 'none', glasses: 'none', acc: 'none' },
    koala:    { top: 'hoodie', topColor: '#8e5bb5', bottom: 'pants', bottomColor: '#2b2b2f', hat: 'none', glasses: 'none', acc: 'headphones' },
    elephant: { top: 'jacket', topColor: '#25407a', bottom: 'pants', bottomColor: '#c9b58a', hat: 'none', glasses: 'none', acc: 'none' },
    bunny:    { top: 'jacket', topColor: '#f0a6b8', bottom: 'pants', bottomColor: '#9db9d6', hat: 'none', glasses: 'none', acc: 'none' },
    panda:    { top: 'jacket', topColor: '#4f8f5a', bottom: 'pants', bottomColor: '#2b2b2f', hat: 'none', glasses: 'none', acc: 'none' },
    tiger:    { top: 'jacket', topColor: '#2b2b2b', bottom: 'pants', bottomColor: '#2b2b2f', hat: 'none', glasses: 'none', acc: 'none' },
    lion:     { top: 'jacket', topColor: '#7a5230', bottom: 'pants', bottomColor: '#c9b58a', hat: 'none', glasses: 'none', acc: 'none' },
    monkey:   { top: 'tee', topColor: '#efd9b0', bottom: 'overalls', bottomColor: '#3a4252', hat: 'cap', glasses: 'none', acc: 'none' },
  };

  /* ------------------------------------------------------------ toolkit */
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = amt < 0 ? 0 : 255, p = Math.abs(amt);
    r = Math.round((f - r) * p + r); g = Math.round((f - g) * p + g); b = Math.round((f - b) * p + b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  const SP = (pts, tn) => (c) => {                                  // closed smooth spline
    const n = pts.length, k = (tn || 1) / 6; c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
    }
    c.closePath();
  };
  const EL = (x, y, rx, ry, rot) => (c) => { c.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0)); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); };
  function limb(pts, ws) {                                          // organic limb through points with widths
    const n = pts.length, L = [], R = [];
    const tg = (i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    for (let i = 0; i < n; i++) { const t = tg(i), nx = -t[1], ny = t[0], w = ws[i] / 2; L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]); R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]); }
    const te = tg(n - 1), ts = tg(0), we = ws[n - 1] * 0.55, w0 = ws[0] * 0.5;
    return SP([...L, [pts[n - 1][0] + te[0] * we, pts[n - 1][1] + te[1] * we], ...R.reverse(), [pts[0][0] - ts[0] * w0, pts[0][1] - ts[1] * w0]]);
  }
  /* flat colour + one soft cel shadow (flat, no gradient) + dark outline */
  function cel(c, fn, col, o) {
    o = o || {}; const d = o.d == null ? 2.6 : o.d;
    c.beginPath(); fn(c); c.fillStyle = shade(col, -0.2); c.fill();
    c.save(); c.beginPath(); fn(c); c.clip(); c.translate(-d * 0.7, -d); c.beginPath(); fn(c); c.fillStyle = col; c.fill(); c.restore();
    if (!o.noLine) { c.beginPath(); fn(c); c.lineWidth = o.lw || LW; c.strokeStyle = o.line || INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  }
  const flat = (c, fn, col) => { c.beginPath(); fn(c); c.fillStyle = col; c.fill(); };
  const pen = (c, fn, w, col) => { c.beginPath(); fn(c); c.strokeStyle = col || INK; c.lineWidth = w || 1.8; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); };
  const clipTo = (c, fn, body) => { c.save(); c.beginPath(); fn(c); c.clip(); body(); c.restore(); };
  const dot = (c, x, y, r, col) => flat(c, EL(x, y, r, r), col);
  const seg = (x1, y1, x2, y2) => (k) => { k.moveTo(x1, y1); k.lineTo(x2, y2); };
  const arcF = (x, y, r, a0, a1) => (k) => k.arc(x, y, r, a0 * Math.PI, a1 * Math.PI);
  const crv = (x1, y1, cx, cy, x2, y2) => (k) => { k.moveTo(x1, y1); k.quadraticCurveTo(cx, cy, x2, y2); };

  /* ------------------------------------------------------------ species */
  const SPEC = {
    dog:      { fur: '#c47a3a', skin: '#fbefd9', dark: '#a8612a', rx: 20, ry: 18, eye: 'dot', mouth: 'open', ear: 'floppy', earCol: '#b06a2e', mz: { x: 14, y: 5, rx: 10, ry: 7.5, col: '#fbefd9' }, nose: { t: 'oval', col: '#2c2123', s: 4.4 }, personality: 'happy' },
    cat:      { fur: '#9a9ca6', skin: '#ffffff', dark: '#6f717c', rx: 21, ry: 17, eye: 'happy', mouth: 'cat', ear: 'pointy', earCol: '#9a9ca6', inner: '#f6b0c0', mz: { x: 12, y: 5, rx: 7.5, ry: 5.5, col: '#ffffff' }, nose: { t: 'tri', col: '#f08aa0', s: 3 }, personality: 'smug' },
    giraffe:  { fur: '#f2b13a', skin: '#ffe8b0', dark: '#b9651d', rx: 16, ry: 18, neck: 10, eye: 'dot', lash: true, mouth: 'smile', ear: 'leaf', earCol: '#f2b13a', inner: '#f5b0b8', mz: { x: 15, y: 7, rx: 11, ry: 7.4, col: '#ffe8b0' }, nose: { t: 'dots', col: '#a8641f', s: 2 }, personality: 'shy' },
    koala:    { fur: '#9b98a5', skin: '#e2dfe8', dark: '#6e6a78', rx: 22, ry: 18, eye: 'dot', mouth: 'smile', ear: 'fluffy', earCol: '#9b98a5', inner: '#f3b5c2', mz: { x: 12, y: 5, rx: 8.5, ry: 7, col: '#e2dfe8' }, nose: { t: 'big', col: '#26232b', s: 5.4 }, personality: 'sleepy' },
    elephant: { fur: '#8da6cf', skin: '#a8bde0', dark: '#6a85b5', rx: 20, ry: 18, eye: 'dot', mouth: 'none', ear: 'big', earCol: '#8da6cf', inner: '#f6b3c0', mz: { x: 12, y: 4, rx: 7, ry: 6, col: '#8da6cf' }, nose: { t: 'trunk', col: '#8da6cf', s: 1 }, personality: 'sweet' },
    bunny:    { fur: '#fff7f7', skin: '#ffffff', dark: '#dcb7c0', rx: 19, ry: 17, eye: 'happy', mouth: 'open', ear: 'long', earCol: '#fff7f7', inner: '#f8b4c4', mz: { x: 11, y: 5, rx: 7, ry: 5.5, col: '#ffffff' }, nose: { t: 'tri', col: '#f08aa0', s: 2.6 }, personality: 'bubbly' },
    panda:    { fur: '#ffffff', skin: '#ffffff', dark: '#38353d', limb: '#38353d', rx: 21, ry: 17, eye: 'dot', mouth: 'open', ear: 'round', earCol: '#38353d', mz: { x: 12, y: 6, rx: 8, ry: 6, col: '#ffffff' }, nose: { t: 'oval', col: '#26242a', s: 3.8 }, personality: 'cheeky' },
    tiger:    { fur: '#f08a24', skin: '#fff0d8', dark: '#2a1b18', rx: 20, ry: 17, eye: 'happy', mouth: 'open', ear: 'round', earCol: '#f08a24', inner: '#fff0d8', mz: { x: 12, y: 5, rx: 8.5, ry: 6.4, col: '#fff0d8' }, nose: { t: 'tri', col: '#d9707e', s: 3.2 }, personality: 'bold' },
    lion:     { fur: '#f2b04a', skin: '#ffe6b0', dark: '#a85a22', rx: 17, ry: 16, eye: 'dot', mouth: 'open', ear: 'round', earCol: '#f2b04a', inner: '#f7b0a0', mz: { x: 12, y: 5, rx: 8.5, ry: 6.4, col: '#ffe6b0' }, nose: { t: 'tri', col: '#7a342e', s: 3.2 }, mane: '#a85a22', personality: 'proud' },
    monkey:   { fur: '#9a5a35', skin: '#f6c9a0', dark: '#6b4128', rx: 19, ry: 16.5, eye: 'happy', mouth: 'open', ear: 'round', earCol: '#9a5a35', inner: '#f6c9a0', mz: { x: 12, y: 5, rx: 8.5, ry: 6.8, col: '#f6c9a0' }, nose: { t: 'dots', col: '#5a3a22', s: 1.4 }, personality: 'cheeky' },
  };
  const HAT_H = { none: 0, cap: 8, crown: 12, party: 30, cowboy: 9, beanie: 14, wizard: 36, tophat: 24 };
  const EXTRA_TOP = { bunny: 34, cat: 10, giraffe: 12, koala: 5, elephant: 6, lion: 10 };

  /* ------------------------------------------------------------ small parts */
  function hand(c, x, y, ang, sc, col) {
    c.save(); c.translate(x, y); c.rotate(ang); c.scale(sc, sc);
    cel(c, EL(0, 2.5, 4.8, 5.8), col, { d: 1.6, lw: 2 });
    cel(c, EL(4.6, 0.5, 2.1, 3.4, 0.4), col, { d: 1, lw: 1.7 });                       // thumb
    pen(c, seg(-1.3, 5.5, -1.3, 8), 1.2, 'rgba(74,45,34,.7)'); pen(c, seg(1.3, 5.5, 1.5, 8), 1.2, 'rgba(74,45,34,.7)');
    c.restore();
  }
  function sneaker(c, x, y, fw, lift) {          // y = ankle; fw = how far the toe points (side view)
    if (fw) {
      flat(c, EL(x + 3, y + 6.4, 12, 2.4), '#cfd4dc');
      cel(c, SP([[x - 7, y + 1], [x - 4, y - 3], [x + 4, y - 2], [x + 11, y + 3], [x + 14, y + 6], [x + 10, y + 7.5], [x - 6, y + 7.5]], 1), '#fbfbfd', { d: 1.8, lw: 2.1 });
      pen(c, seg(x + 2, y - 1.5, x + 8, y + 2), 1.3, '#b8bfcc'); pen(c, seg(x + 5, y - 2, x + 10, y + 1), 1.3, '#b8bfcc');
      pen(c, crv(x + 8, y + 7, x + 12, y + 6, x + 14, y + 6), 1.2, '#b8bfcc');
    } else {
      flat(c, EL(x, y + 6.6, 10, 2.4), '#cfd4dc');
      cel(c, SP([[x - 9, y + 6], [x - 8, y - 1], [x - 2, y - 4], [x + 5, y - 3], [x + 10, y + 2], [x + 9.5, y + 6.5], [x - 8, y + 7]], 1), '#fbfbfd', { d: 1.8, lw: 2.1 });
      pen(c, arcF(x + 2, y + 6, 8, 1.1, 1.85), 1.3, '#b8bfcc'); dot(c, x - 1, y - 0.5, 0.9, '#b8bfcc'); dot(c, x + 3, y - 0.8, 0.9, '#b8bfcc');
    }
  }

  /* ------------------------------------------------------------ heads: origin = head centre */
  function earShape(c, P, sx, phase) {          // phase: 'behind' (front/back/far ear) or 'front' (near ear in side view)
    const S = P.S, rx = S.rx, ry = S.ry, back = P.view === 'back', side = P.view === 'side';
    const ic = (col) => (back ? S.earCol : col);
    const fl = P.an.flop, tw = P.twitch;
    if (side) {
      if (phase === 'behind' && S.ear !== 'floppy' && S.ear !== 'big') { c.save(); c.translate(-rx * 0.25, 0); c.scale(0.85, 0.9); }
      else if (phase === 'behind') { c.save(); c.translate(-2, 0); }
      else c.save();
    } else c.save();
    const px = side ? -rx * 0.5 : sx * (rx - 5);
    if (S.ear === 'floppy') { c.translate(side ? -rx * 0.35 : sx * (rx - 2), -ry * 0.55); c.rotate((side ? 0.1 : sx * 0.12) + fl * 0.7); cel(c, SP([[0, -3], [sx * 7, 1], [sx * 11, 14], [sx * 8, 30], [sx * 1, 32], [-sx * 3, 14]], 1), S.earCol, { d: 2.4 }); }
    else if (S.ear === 'pointy') { c.translate(px, -ry * 0.62); c.rotate((side ? 0.1 : sx * 0.12) + tw * sx * 0.2); cel(c, SP([[-sx * 7, 7], [sx * 10, 3], [sx * 10, -17], [sx * 1, -22]], 1.15), S.earCol, { d: 2.2 }); flat(c, SP([[-sx * 3, 3], [sx * 6, 1], [sx * 6, -10], [sx * 2, -13]], 1.15), ic(S.inner)); }
    else if (S.ear === 'round') { c.translate(px, -ry * 0.75); const r = rx > 19 ? 8.5 : 7.5; cel(c, EL(0, 0, r, r), S.earCol, { d: 2 }); if (S.inner) flat(c, EL(0, 0, r * 0.55, r * 0.55), ic(S.inner)); }
    else if (S.ear === 'long') { c.translate(side ? -rx * 0.3 : sx * 9, -ry * 0.7); c.rotate((side ? -0.35 : sx * 0.14) + fl * 0.5 * (side ? -1 : sx)); cel(c, EL(0, -17, 6.8, 20), S.earCol, { d: 2.2 }); flat(c, EL(0, -17, 3.6, 14.4), ic(S.inner)); }
    else if (S.ear === 'big') { c.translate(side ? -rx * 0.3 : sx * (rx + 3), side ? 0 : -2); c.rotate((side ? 0.1 : sx * (0.08 + Math.sin(P.t * 2.4) * 0.05)) + fl * 0.5 * (side ? 1 : sx)); cel(c, SP([[0, -13], [sx * 15, -16], [sx * 22, 0], [sx * 15, 18], [sx * 4, 21], [-sx * 3, 6]], 1), S.earCol, { d: 2.6 }); flat(c, SP([[sx * 3, -8], [sx * 12, -11], [sx * 17, 0], [sx * 12, 12], [sx * 5, 14], [sx * 1, 4]], 1), ic(S.inner)); }
    else if (S.ear === 'fluffy') { c.translate(side ? -rx * 0.4 : sx * (rx - 2), -ry * 0.7); c.rotate(fl * 0.4 * (side ? 1 : sx)); for (let i = 0; i < 8; i++) { const an2 = i / 8 * TAU; flat(c, EL(Math.cos(an2) * 12.5, Math.sin(an2) * 12.5, 4.8, 4.8), '#bdbac7'); } cel(c, EL(0, 0, 13.4, 13.4), S.earCol, { d: 2.2 }); flat(c, EL(0, 1, 8, 8), ic(S.inner)); }
    else if (S.ear === 'leaf') { c.translate(side ? -rx * 0.3 : sx * (rx - 1), -ry * 0.45); c.rotate((side ? 0.3 : sx * 0.3) + fl * 0.5); cel(c, EL(sx * 7, 0, 8.4, 4.4), S.earCol, { d: 1.6 }); flat(c, EL(sx * 7, 0, 4.6, 2.2), ic(S.inner)); }
    c.restore();
  }
  function eyeDraw(c, P, x, y, r, side) {
    const S = P.S;
    if (P.expr === 'stun') { c.save(); c.translate(x, y); c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 30; i++) { const a = i * 0.5 + P.t * 9 * side, rr = 0.6 + i * 0.16; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.stroke(); c.restore(); return; }
    if (S.eye === 'happy') { pen(c, (k) => k.arc(x, y + r * 0.5, r * 1.05, 1.1 * Math.PI, 1.9 * Math.PI), 2.6); return; }
    if (P.blink) { pen(c, crv(x - r, y, x, y + r * 0.8, x + r, y), 2.3); return; }
    const lx = x + P.look.x * 1.1, ly = y + P.look.y * 0.8;
    flat(c, EL(lx, ly, r * 0.9, r * 1.12), '#241a1c');
    flat(c, EL(lx - r * 0.28, ly - r * 0.4, r * 0.34, r * 0.34), '#fff'); flat(c, EL(lx + r * 0.3, ly + r * 0.4, r * 0.16, r * 0.16), 'rgba(255,255,255,.9)');
    if (S.lash) pen(c, seg(x + side * r * 0.9, y - r * 0.5, x + side * (r + 3), y - r * 1.1), 1.6);
  }
  const blush = (c, x, y, r) => flat(c, EL(x, y, r, r * 0.6), 'rgba(255,120,150,.4)');
  function mouthDraw(c, P, x, y, w, side) {
    const m = P.S.mouth;
    if (m === 'none') return;
    if (m === 'cat') { pen(c, (k) => { k.moveTo(x - w * 1.7, y - 1); k.quadraticCurveTo(x - w * 0.85, y + w * 1.2, x, y); k.quadraticCurveTo(x + w * 0.85, y + w * 1.2, x + w * 1.7, y - 1); }, 1.9); return; }
    if (m === 'smile') { pen(c, crv(x - w, y, x, y + w * 0.9, x + w, y), 2); return; }
    const h = w * 0.95;
    const fn = (k) => { k.moveTo(x - w, y); k.quadraticCurveTo(x, y - 1.5, x + w, y); k.bezierCurveTo(x + w * 0.9, y + h * 1.4, x - w * 0.9, y + h * 1.4, x - w, y); k.closePath(); };
    flat(c, fn, '#8e3344'); clipTo(c, fn, () => flat(c, EL(x, y + h * 1.05, w * 0.6, h * 0.55), '#ff9db0')); pen(c, fn, 1.8);
  }
  function noseDraw(c, P, x, y, sc) {
    const n = P.S.nose, s = n.s * (sc || 1);
    if (n.t === 'oval') { cel(c, EL(x, y, s * 1.2, s * 0.9), n.col, { d: 1.2, lw: 1.8 }); flat(c, EL(x - s * 0.35, y - s * 0.3, s * 0.35, s * 0.22), 'rgba(255,255,255,.7)'); }
    else if (n.t === 'big') { cel(c, EL(x, y + 1, s * 1.1, s * 1.5), n.col, { d: 1.4, lw: 1.8 }); flat(c, EL(x - s * 0.35, y - s * 0.4, s * 0.3, s * 0.55, 0.3), 'rgba(255,255,255,.65)'); }
    else if (n.t === 'tri') cel(c, SP([[x - s, y - s * 0.55], [x + s, y - s * 0.55], [x, y + s * 0.7]], 1.3), n.col, { d: 1, lw: 1.6 });
    else if (n.t === 'dots') { dot(c, x - 3.2, y, s, n.col); dot(c, x + 3.2, y, s, n.col); }
  }
  function whiskers(c, x, y, side, len) { for (const dy of [-3, 3]) pen(c, crv(x, y + dy * 0.3, x + side * len * 0.5, y + dy - 1, x + side * len, y + dy * 1.6), 1.2, 'rgba(74,45,34,.55)'); }

  /* species decoration inside the head (front view): clipped to the head */
  function marksFront(c, P, name) {
    const S = P.S;
    if (name === 'dog') { flat(c, EL(0, -ry(S) * 0.85, S.rx * 1.2, S.ry * 0.7), '#c47a3a'); flat(c, EL(0, -4, 3.6, 13), '#fbefd9'); flat(c, EL(-9, -1, 5.6, 6, 0.3), '#a8612a'); }
    if (name === 'cat') { for (const x of [-5, 0, 5]) pen(c, crv(x, -ry(S) + 1, x * 0.8, -ry(S) + 5, x * 0.6, -ry(S) + 9), 2.4, '#6f717c'); for (const sx of [-1, 1]) for (const y of [-2, 3]) pen(c, crv(sx * S.rx, y, sx * (S.rx - 4), y + 1, sx * (S.rx - 8), y + 1), 2, '#6f717c'); flat(c, EL(0, 8, 13, 9), '#ffffff'); }
    if (name === 'giraffe') for (const [x, y, r] of [[-8, -9, 3.6], [8, -11, 3.2], [11, -1, 2.6], [-12, 3, 2.4]]) flat(c, EL(x, y, r, r * 0.85, 0.3), '#b9651d');
    if (name === 'panda') for (const sx of [-1, 1]) flat(c, EL(sx * 8.4, 0.5, 5.6, 7, sx * -0.5), '#38353d');
    if (name === 'tiger') { for (const x of [-6, 0, 6]) pen(c, crv(x, -ry(S) + 1, x * 0.8, -ry(S) + 5, x * 0.6, -ry(S) + 10), 3, '#2a1b18'); for (const sx of [-1, 1]) { flat(c, EL(sx * 16, 5, 6, 5, sx * 0.4), '#fff0d8'); for (const y of [-2, 3]) pen(c, crv(sx * (S.rx + 1), y, sx * (S.rx - 4), y + 1, sx * (S.rx - 9), y + 2), 2.4, '#2a1b18'); } }
    if (name === 'monkey') flat(c, SP([[-14, -3], [-8, -8], [0, -4], [8, -8], [14, -3], [14, 7], [8, 14], [0, 16], [-8, 14], [-14, 7]], 1), '#f6c9a0');
    if (name === 'lion') { }
  }
  const ry = (S) => S.ry;
  function headFront(c, P, name) {
    const S = P.S, rx = S.rx, ryy = S.ry, back = P.view === 'back';
    if (name === 'lion') {
      for (let i = 0; i < 14; i++) { const an2 = i / 14 * TAU; cel(c, EL(Math.cos(an2) * rx * 1.12, Math.sin(an2) * ryy * 1.1 + 1, 9.5, 9.5), S.mane, { d: 1.6, lw: 2 }); }
      cel(c, EL(0, 1, rx * 1.18, ryy * 1.14), S.mane, { noLine: true, d: 2 });
    }
    earShape(c, P, -1, 'behind'); earShape(c, P, 1, 'behind');
    if (S.neck) cel(c, EL(0, ryy + 4, 8, 9), S.fur, { d: 2 });
    const hp = []; for (let i = 0; i < 16; i++) { const an2 = i / 16 * TAU - Math.PI / 2, ck = 1 + 0.06 * (Math.exp(-Math.pow((an2 - 0.3 * Math.PI) / 0.4, 2)) + Math.exp(-Math.pow((an2 - 0.7 * Math.PI) / 0.4, 2))); hp.push([Math.cos(an2) * rx * ck, Math.sin(an2) * ryy * ck]); }
    const headFn = SP(hp, 1);
    if (!(back && name === 'lion')) cel(c, headFn, S.fur, { d: 3 });
    if (name === 'giraffe') for (const sx of [-1, 1]) { pen(c, seg(sx * 5, -ryy + 2, sx * 6, -ryy - 10), 5.6); pen(c, seg(sx * 5, -ryy + 2, sx * 6, -ryy - 10), 3, S.fur); cel(c, EL(sx * 6.2, -ryy - 12, 3.2, 3.2), '#b9651d', { d: 1, lw: 1.8 }); }
    if (back) { if (name === 'tiger' || name === 'cat') for (const x of [-6, 0, 6]) pen(c, crv(x, -ryy + 1, x * 0.8, -ryy + 5, x * 0.6, -ryy + 10), 2.6, name === 'tiger' ? '#2a1b18' : '#6f717c'); if (name === 'dog') flat(c, EL(0, -5, rx * 0.95, ryy * 0.75), '#b06a2e'); return headFn; }
    clipTo(c, headFn, () => marksFront(c, P, name));
    const mz = S.mz;
    if (name !== 'monkey') cel(c, EL(0, mz.y + 1, mz.rx + 3, mz.ry + 2.4), mz.col, { d: 1.6, lw: 0, noLine: true });
    const ex = name === 'koala' ? 12 : name === 'giraffe' ? 7.5 : name === 'lion' ? 7 : name === 'monkey' ? 6.8 : 8.4;
    const ey = name === 'elephant' ? -4 : name === 'giraffe' ? -2 : name === 'koala' ? -2 : -1;
    blush(c, -ex - 5, ey + 7.5, 4.6); blush(c, ex + 5, ey + 7.5, 4.6);
    noseDraw(c, P, 0, mz.y - 2 + (name === 'koala' ? -1 : 0));
    if (name !== 'elephant') { pen(c, seg(0, mz.y + 1, 0, mz.y + 4), 1.5); mouthDraw(c, P, 0, mz.y + 4.4, mz.rx * 0.55 + 1.5); }
    if (name === 'elephant') {
      const sw = Math.sin(P.t * 1.8) * 1.6 + P.an.walk * Math.sin(P.an.phase) * 2;
      for (const sx of [-1, 1]) cel(c, SP([[sx * 5, 9], [sx * 9, 10], [sx * 8, 17]], 0.6), '#fffbe9', { d: 1, lw: 1.7 });
      cel(c, limb([[0, 3], [sw * 0.3, 11], [sw * 0.8, 19], [sw + 3, 25]], [11, 10, 9, 7.6]), S.fur, { d: 2 });
      for (const [yy, w] of [[10, 4], [16, 4]]) pen(c, crv(-w + sw * yy / 25, yy, sw * yy / 25, yy + 1.6, w + sw * yy / 25, yy), 1.2, S.dark);
    }
    if (name === 'cat' || name === 'bunny' || name === 'tiger') for (const sx of [-1, 1]) whiskers(c, sx * 13, mz.y + 2, sx, name === 'bunny' ? 9 : 11);
    eyeDraw(c, P, -ex, ey, 3.7, -1); eyeDraw(c, P, ex, ey, 3.7, 1);
    if (name === 'bunny') { cel(c, EL(0, mz.y + 9, 2.8, 3.6), '#fff', { d: 0.8, lw: 1.6 }); pen(c, seg(0, mz.y + 6, 0, mz.y + 12), 1); }
    if (P.punch || P.thr) for (const sx of [-1, 1]) pen(c, seg(sx * ex + sx * 4.5, ey - 9, sx * ex - sx * 4.5, ey - 5.5), 2.2);
    return headFn;
  }
  function headSide(c, P, name) {
    const S = P.S, rx = S.rx, ryy = S.ry, mz = S.mz;
    if (name === 'lion') { for (let i = 0; i < 12; i++) { const an2 = i / 12 * TAU; cel(c, EL(-5 + Math.cos(an2) * rx * 1.1, 2 + Math.sin(an2) * ryy * 1.1, 8.6, 8.6), S.mane, { d: 1.4, lw: 2 }); } cel(c, EL(-5, 2, rx * 1.15, ryy * 1.1), S.mane, { noLine: true, d: 2 }); }
    earShape(c, P, 1, 'behind');
    if (S.neck) cel(c, EL(-2, ryy + 4, 7.4, 9), S.fur, { d: 2 });
    const headFn = EL(0, 0, rx * 0.95, ryy);
    cel(c, headFn, S.fur, { d: 3 });
    const longSnout = name === 'giraffe' ? 1.25 : name === 'dog' ? 1.1 : 1;
    // muzzle sticking out in front
    if (name === 'elephant') {
      const sw = Math.sin(P.t * 1.8) * 1.4 + P.an.walk * Math.sin(P.an.phase) * 2;
      cel(c, limb([[rx * 0.7, 2], [rx * 0.95 + 4, 9 + sw * 0.2], [rx * 0.95 + 7 + sw * 0.4, 19], [rx * 0.95 + 4 + sw * 0.6, 27]], [11, 10, 9, 7.6]), S.fur, { d: 2 });
      cel(c, SP([[rx * 0.7, 10], [rx * 0.7 + 7, 12], [rx * 0.7 + 5, 17]], 0.6), '#fffbe9', { d: 1, lw: 1.6 });
    } else {
      cel(c, EL(rx * 0.62 + mz.rx * 0.45, mz.y, (mz.rx + 3) * longSnout, mz.ry + 1.6), mz.col, { d: 1.6, lw: 2 });
      const nx = rx * 0.62 + mz.rx * 0.45 + (mz.rx + 3) * longSnout - 2.5;
      if (name === 'koala') noseDraw(c, P, nx, mz.y - 3, 1); else if (S.nose.t === 'dots') dot(c, nx, mz.y - 1, S.nose.s, S.nose.col); else noseDraw(c, P, nx, mz.y - 2.4, 0.9);
      if (S.mouth !== 'none') pen(c, crv(nx - 8, mz.y + mz.ry - 1, nx - 3, mz.y + mz.ry + 2, nx, mz.y + mz.ry - 0.5), 1.8);
      if (S.mouth === 'open' && !P.blink) { flat(c, SP([[nx - 7, mz.y + mz.ry - 1], [nx - 1, mz.y + mz.ry - 0.5], [nx - 3, mz.y + mz.ry + 5]], 1), '#8e3344'); }
    }
    clipTo(c, headFn, () => {
      if (name === 'dog') { flat(c, EL(-4, -ryy * 0.75, rx * 1.1, ryy * 0.7), '#c47a3c'); flat(c, EL(4, -4, 4, 11, 0.3), '#fbefd9'); }
      if (name === 'tiger') for (const x of [-9, -3, 3]) pen(c, crv(x, -ryy, x - 1, -ryy + 4, x - 2, -ryy + 9), 2.6, '#2a1b18');
      if (name === 'cat') for (const x of [-9, -4, 1]) pen(c, crv(x, -ryy, x - 1, -ryy + 4, x - 2, -ryy + 8), 2.2, '#6f717c');
      if (name === 'giraffe') for (const [x, y, r] of [[-6, -8, 3.2], [3, -11, 2.8], [-10, 1, 2.4]]) flat(c, EL(x, y, r, r * 0.85, 0.3), '#b9651d');
      if (name === 'panda') flat(c, EL(rx * 0.42, 0.5, 5.4, 7, -0.4), '#38353d');
      if (name === 'monkey') flat(c, EL(rx * 0.55, 3, 11, 12), '#f6c9a0');
    });
    if (name === 'giraffe') { pen(c, seg(1, -ryy + 2, 2, -ryy - 10), 5.6); pen(c, seg(1, -ryy + 2, 2, -ryy - 10), 3, S.fur); cel(c, EL(2.2, -ryy - 12, 3.2, 3.2), '#b9651d', { d: 1, lw: 1.8 }); }
    const ex = rx * 0.5, ey = name === 'elephant' ? -4 : name === 'giraffe' ? -3 : -2;
    blush(c, ex - 4, ey + 8, 4.4);
    eyeDraw(c, P, ex, ey, 3.7, 1);
    if (name === 'cat' || name === 'tiger' || name === 'bunny') whiskers(c, rx * 0.62 + mz.rx * 0.5, mz.y + 3, 1, 10);
    earShape(c, P, 1, 'front');
    return headFn;
  }

  /* tails */
  function tailDraw(c, P, view, S) {
    const q = P.an.tail * 6, name = P.name, side = view === 'side';
    const base = side ? [-8, -58] : [view === 'back' ? 0 : 8, -54];
    const sgn = side ? -1 : 1;
    const cols = { dog: S.fur, cat: S.fur, giraffe: S.fur, elephant: S.fur, tiger: S.fur, lion: S.fur, monkey: S.fur };
    if (name === 'bunny' || name === 'panda') { cel(c, EL(base[0] + sgn * 4, base[1] + 2, 6.6, 6.6), '#ffffff', { d: 1.6 }); return; }
    if (name === 'koala') return;
    let pts, ws;
    if (name === 'dog') { const w = Math.sin(P.t * 9) * 5 * (0.4 + P.an.walk); pts = [[base[0], base[1]], [base[0] + sgn * 10 + w, base[1] - 4], [base[0] + sgn * 14 + w, base[1] - 16], [base[0] + sgn * 8 + w, base[1] - 24]]; ws = [7, 7, 6.4, 6]; }
    else if (name === 'cat' || name === 'tiger') { pts = [[base[0], base[1]], [base[0] + sgn * 12 + q, base[1] + 2], [base[0] + sgn * 22 + q, base[1] - 12], [base[0] + sgn * 18 + q * 1.4, base[1] - 28]]; ws = [6.6, 6.2, 5.8, 5.4]; }
    else if (name === 'lion') { pts = [[base[0], base[1]], [base[0] + sgn * 12 + q, base[1] + 4], [base[0] + sgn * 20 + q, base[1] - 4], [base[0] + sgn * 20 + q, base[1] - 14]]; ws = [4.4, 4.2, 4, 3.8]; }
    else if (name === 'monkey') { pts = [[base[0], base[1]], [base[0] + sgn * 14 + q, base[1] + 6], [base[0] + sgn * 24 + q, base[1] - 8], [base[0] + sgn * 16 + q, base[1] - 20], [base[0] + sgn * 11 + q, base[1] - 14]]; ws = [5.4, 5.2, 4.8, 4.6, 4.2]; }
    else { pts = [[base[0], base[1]], [base[0] + sgn * 8 + q * 0.5, base[1] + 6], [base[0] + sgn * 10 + q, base[1] + 18]]; ws = [3.6, 3.4, 3]; }
    cel(c, limb(pts, ws), cols[name], { d: 1.8 });
    const e = pts[pts.length - 1];
    if (name === 'dog') cel(c, EL(e[0], e[1] - 2, 4, 5), '#fbefd9', { d: 1.2, lw: 1.8 });
    if (name === 'lion') cel(c, EL(e[0], e[1] - 3, 4.6, 6.4), S.mane, { d: 1.2, lw: 1.8 });
    if (name === 'giraffe' || name === 'elephant') cel(c, EL(e[0], e[1] + 1, 3.2, 4.4), name === 'giraffe' ? '#7a4a1a' : S.dark, { d: 1, lw: 1.6 });
    if (name === 'tiger') for (const f of [0.35, 0.65]) { const i = Math.floor(f * 3), p = pts[i]; pen(c, seg(p[0] - 4, p[1], p[0] + 4, p[1] - 1), 2.4, '#2a1b18'); }
    if (name === 'cat') for (const f of [1, 2]) { const p = pts[f]; pen(c, seg(p[0] - 3.4, p[1], p[0] + 3.4, p[1] - 1), 2, '#6f717c'); }
  }

  /* hats and glasses (positions are for the front; the side view just shifts/squeezes them) */
  function hatDraw(c, P, a) {
    const k = a.hat; if (k === 'none') return;
    const S = P.S, g = S.rx / 20, side = P.view === 'side';
    c.save(); c.translate(side ? 2 : 0, -S.ry + 3); c.scale(g * (side ? 0.88 : 1), g); c.rotate(P.hatTilt);
    const fwd = side ? 1 : 0;
    if (k === 'cap') { cel(c, SP([[-17, 3], [-15, -8], [0, -14], [15, -8], [17, 3], [0, 6]], 1), '#f4c430', { d: 2 }); cel(c, side ? EL(14, 4, 11, 3) : EL(-2, 4, 18, 3.6), '#d9a21a', { d: 1.4, lw: 1.9 }); dot(c, 0, -14, 1.8, '#d9a21a'); }
    else if (k === 'beanie') { cel(c, SP([[-17, 4], [-16, -7], [0, -15], [16, -7], [17, 4], [0, 7]], 1), '#5276e0', { d: 2 }); cel(c, EL(0, 2.6, 18.6, 5), '#3f5cc4', { d: 1.4, lw: 1.9 }); cel(c, EL(0, -18, 5, 5), '#ffffff', { d: 1.2, lw: 1.9 }); }
    else if (k === 'crown') { cel(c, SP([[-13, 4], [-14, -8], [-7, -3], [0, -12], [7, -3], [14, -8], [13, 4], [0, 6]], 1.1), '#ffd23f', { d: 1.8 }); for (const [x, col] of [[-6, '#4cc0e8'], [0, '#e8505e'], [6, '#4cc0e8']]) dot(c, x, 0, 1.8, col); }
    else if (k === 'party') { cel(c, SP([[-11, 5], [11, 5], [2, -28]], 1), '#ff6bd6', { d: 2 }); for (const [x, y] of [[-3, -2], [3, -9], [0, -17]]) dot(c, x, y, 1.6, '#ffd23f'); cel(c, EL(2, -29, 3.6, 3.6), '#ffd23f', { d: 1, lw: 1.7 }); }
    else if (k === 'cowboy') { cel(c, EL(0, 3, 27, 5), '#8b5a2b', { d: 1.6, lw: 2 }); cel(c, SP([[-12, 2], [-13, -8], [-5, -14], [0, -9], [5, -14], [13, -8], [12, 2], [0, 5]], 1), '#a0693a', { d: 2 }); flat(c, EL(0, 0, 12.4, 2.4), '#3b2412'); }
    else if (k === 'wizard') { cel(c, EL(0, 3.4, 24, 4.4), '#5a189a', { d: 1.6, lw: 2 }); cel(c, SP([[-13, 3], [13, 3], [6, -15], [3, -30], [-5, -22]], 1), '#7b2cbf', { d: 2 }); for (const [x, y] of [[-3, -2], [4, -9], [0, -17]]) dot(c, x, y, 1.6, '#ffd23f'); }
    else if (k === 'tophat') { cel(c, EL(0, 3, 21, 4.4), '#2b2b2b', { d: 1.4, lw: 2 }); cel(c, SP([[-11.5, 2], [-12, -16], [0, -19], [12, -16], [11.5, 2], [0, 5]], 0.8), '#2b2b2b', { d: 2 }); flat(c, EL(0, -2, 11.8, 2.6), '#e8505e'); }
    c.restore();
  }
  function glassesDraw(c, P, a, ex, ey, side) {
    if (a.glasses === 'none') return;
    const k = a.glasses, r = 6.4;
    const lens = (x) => {
      if (k === 'round') { flat(c, EL(x, ey, r, r), 'rgba(255,255,255,.3)'); pen(c, EL(x, ey, r, r), 2.2); }
      else if (k === 'sunglasses') cel(c, SP([[x - r * 1.1, ey - r * 0.7], [x, ey - r * 0.9], [x + r * 1.1, ey - r * 0.7], [x + r * 0.9, ey + r * 0.7], [x, ey + r * 0.95], [x - r * 0.9, ey + r * 0.7]], 1.1), '#2b2b36', { d: 1.2, lw: 1.9 });
      else cel(c, SP([[x, ey + r * 0.9], [x - r * 1.2, ey - r * 0.1], [x - r * 0.65, ey - r], [x, ey - r * 0.4], [x + r * 0.65, ey - r], [x + r * 1.2, ey - r * 0.1]], 1), '#ff6f9c', { d: 1.2, lw: 1.9 });
    };
    if (side) { lens(ex); pen(c, seg(ex - r, ey - 1, ex - r - 10, ey - 2), 2); } else { lens(-ex); lens(ex); pen(c, crv(-ex + r * 0.9, ey - 1, 0, ey - r * 0.4, ex - r * 0.9, ey - 1), 2); }
  }

  /* ------------------------------------------------------------ animation state (driven by the game loop) */
  const DEF_ANIM = { walk: 0, phase: 0, yaw: 0, flop: 0, tail: 0, tgtYaw: 0, lx: 0, ly: 0, view: 'front', flip: 1 };
  function makeAnim() { return { walk: 0, phase: Math.random() * TAU, yaw: 0, tgtYaw: 0, flop: 0, flopV: 0, tail: 0, lx: 0, ly: 0, view: 'front', flip: 1 }; }
  function pickView(an, yaw) {                       // which of the three drawn angles to use (with hysteresis)
    const sn = Math.sin(yaw), cs = Math.cos(yaw); let v = an.view || 'front';
    if (v === 'side') { if (Math.abs(sn) < 0.42) v = cs >= 0 ? 'front' : 'back'; }
    else if (Math.abs(sn) > 0.74) v = 'side';
    else if (v === 'front' && cs < -0.3) v = 'back'; else if (v === 'back' && cs > 0.3) v = 'front';
    an.view = v; if (v === 'side') an.flip = sn < 0 ? -1 : 1;
    return v;
  }
  function stepAnim(an, dt, vx, vy, moving) {
    dt = Math.min(dt, 0.05);
    const sp = Math.hypot(vx, vy), want = moving && sp > 18 ? 1 : 0;
    an.walk += (want - an.walk) * Math.min(1, dt * 9);
    if (sp > 18) an.tgtYaw = Math.atan2(vx, vy);
    let d = an.tgtYaw - an.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); an.yaw += d * Math.min(1, dt * 14);
    an.phase += dt * 10 * (0.12 + 0.88 * an.walk);
    const target = (0.5 * Math.sin(an.phase * 2 - 0.6) + 0.15) * an.walk;
    an.flopV += (target - an.flop) * dt * 120 - an.flopV * dt * 8; an.flop += an.flopV * dt;
    an.tail = Math.sin(an.phase * 0.55 + an.flop) * (0.35 + 0.65 * an.walk);
    an.lx += ((sp > 18 ? vx / sp : 0) - an.lx) * Math.min(1, dt * 8); an.ly += ((sp > 18 ? vy / sp : 0) - an.ly) * Math.min(1, dt * 8);
  }

  /* ------------------------------------------------------------ the character */
  function drawAvatar(c, av, x, y, s, o) {
    o = o || {}; s = s || 1;
    const an = o.anim || Object.assign({}, DEF_ANIM), t = o.t || 0, yaw = o.yaw != null ? o.yaw : an.yaw;
    const view = pickView(an, yaw), side = view === 'side', back = view === 'back', flip = side ? an.flip : 1;
    const a = Object.assign({ top: 'tee', topColor: '#f5f5f5', bottom: 'pants', bottomColor: '#2b3547', hat: 'none', glasses: 'none', acc: 'none' }, av);
    const name = SPEC[a.animal] ? a.animal : 'dog', S = SPEC[name];
    const w = an.walk, ph = an.phase, stun = !!o.stun, punch = o.punch != null && o.punch >= 0, thr = o.throwP != null && o.throwP >= 0;
    const limbC = S.limb || S.fur, N = S.neck || 0;
    const bob = Math.abs(Math.sin(ph)) * 3 * w, idle = Math.sin(t * 2.2) * 0.6 * (1 - w);
    const sway = (side ? 0.03 : 0.06) * Math.sin(ph) * w + (stun ? -0.2 : 0) + 0.012 * Math.sin(t * 1.3) * (1 - w);
    const P = { S, an, t, name, view, back, blink: (t % 3.7) < 0.14, look: { x: (side ? an.lx * flip : an.lx) + 0.5 * Math.sin(t * 0.8) * (1 - w), y: an.ly * 0.5 }, expr: stun ? 'stun' : 'idle', twitch: (t % 5.3) < 0.3 ? Math.sin(((t % 5.3) / 0.3) * Math.PI * 4) : 0, hatTilt: 0.04 * Math.sin(ph) * w, punch, thr };
    const top = a.top, tc = a.topColor, bottom = a.bottom, bc = a.bottomColor, tee = '#f6efe0';
    const TW = top === 'hoodie' ? 18 : top === 'jacket' ? 17 : top === 'tee' ? 14.5 : 13.5;
    const info = { feet: [x, y] };
    const toScreen = (px, py) => [x + s * flip * px, y + s * (py - bob + idle)];
    // which arm is nearest/pointing the way we are facing
    const kp = side ? 1 : 1;

    c.save();
    if (o.alpha != null) c.globalAlpha = o.alpha;
    c.save(); c.fillStyle = 'rgba(40,30,30,.15)'; c.beginPath(); c.ellipse(x, y + 1, (side ? 24 : 21) * s * (1 - 0.05 * bob / 3), 5.8 * s, 0, 0, TAU); c.fill(); c.restore();
    c.translate(x, y); c.scale(s * flip, s); c.translate(0, -bob + idle);

    /* ===================== poses ===================== */
    const armAng = (k) => {                                  // swing angle for arm k (-1 near/left, +1 far/right)
      const phi = ph + (k > 0 ? Math.PI : 0), amp = side ? 0.62 * w : 0.1 * w;
      let ang = side ? Math.sin(phi) * (k > 0 ? 1 : -1) * amp * -1 : k * 0.1 + 0.05 * Math.sin(t * 1.6 + k) * (1 - w);
      let fore = ang + (side ? 0.25 + 0.25 * Math.max(0, Math.sin(phi)) * w : 0);
      return [ang, fore];
    };

    /* ===================== SIDE VIEW ===================== */
    if (side) {
      const L1 = 28, L2 = 28, legs = [];
      for (const k of [-1, 1]) {
        const phi = ph + (k > 0 ? Math.PI : 0), th = 0.55 * w * Math.sin(phi), fl = 0.8 * w * Math.max(0, Math.cos(phi));
        legs.push({ k, th, ths: th - fl, ay: -60 + L1 * Math.cos(th) + L2 * Math.cos(th - fl) });
      }
      const drop = Math.max(0, -4 - Math.max(legs[0].ay, legs[1].ay)) * -1; // keep the planted foot on the ground
      const hipY = -60 + (-4 - Math.max(legs[0].ay, legs[1].ay) > 0 ? 0 : 0) + Math.max(0, (-4 - Math.max(legs[0].ay, legs[1].ay)));
      const HY = -60 + Math.max(0, -4 - Math.max(legs[0].ay, legs[1].ay));
      if (!back && TAILS_SIDE_FIRST) tailDraw(c, P, 'side', S);
      // far leg first, near leg last
      [legs[1], legs[0]].forEach((l) => {
        const hip = [l.k * 0.8 - 1, HY], knee = [hip[0] + Math.sin(l.th) * L1, hip[1] + Math.cos(l.th) * L1], ank = [knee[0] + Math.sin(l.ths) * L2, knee[1] + Math.cos(l.ths) * L2];
        const far = l.k > 0, bcc = far ? shade(bc, -0.12) : bc;
        if (bottom === 'pants' || bottom === 'overalls') { cel(c, limb([hip, knee, [ank[0], ank[1] - 1]], [17, 15.4, 14.4]), bcc, { d: 2.4 }); cel(c, EL(ank[0] + 0.5, ank[1] - 3, 7.4, 3.4, Math.PI / 2 + l.ths * 0.4), shade(bcc, 0.12), { d: 1, lw: 1.8 }); if (!far && bottom === 'pants') { pen(c, (k) => { k.moveTo(knee[0] - 1, knee[1] - 12); k.lineTo(knee[0] + 5, knee[1] - 12); k.lineTo(knee[0] + 5, knee[1] - 3); }, 1.2, shade(bcc, -0.5)); } }
        else if (bottom === 'shorts') { cel(c, limb([hip, knee, [ank[0], ank[1] - 1]], [9.4, 8.6, 8]), far ? shade(limbC, -0.1) : limbC, { d: 2 }); cel(c, limb([hip, [hip[0] + (knee[0] - hip[0]) * 0.75, hip[1] + (knee[1] - hip[1]) * 0.75]], [17, 15.6]), bcc, { d: 2.2 }); }
        else { cel(c, limb([hip, knee, [ank[0], ank[1] - 1]], [9, 8.4, 7.6]), far ? shade(limbC, -0.1) : limbC, { d: 2 }); cel(c, limb([[knee[0] + (ank[0] - knee[0]) * 0.1, knee[1] + 4], [ank[0], ank[1] - 1]], [9.6, 8.6]), '#e4e6ee', { d: 1.4, lw: 1.8 }); }
        sneaker(c, ank[0], ank[1] - 2, 1, 0);
      });
      // upper body
      c.save(); c.translate(0, HY + 60); c.translate(0, 0); c.rotate(sway * 0.5); const U = 0;
      const arms = [-1, 1].map((k) => ({ k, ...(() => { const [an1, an2] = armAng(k); return { an1, an2 }; })() }));
      const farArm = arms.find((d) => d.k > 0), nearArm = arms.find((d) => d.k < 0);
      const sh = [-1.5, -83];
      const drawArmSide = (d, isNear) => {
        let a1 = d.an1, a2 = d.an2, grow = 1;
        if (stun) { a1 = 2.4; a2 = 2.4; } else if (isNear && thr) { const e = 1 - Math.pow(1 - o.throwP, 2); a1 = lerp(2.9, 0.95, e); a2 = a1 + 0.5 * (1 - e); }
        else if (isNear && punch) { const e = Math.pow(Math.sin(Math.PI * o.punch), 0.7); a1 = lerp(0.1, 1.3, e); a2 = a1; grow = 1 + 0.15 * e; }
        else if (isNear && o.hold) { a1 = 0.8; a2 = 2.0; }
        const el = [sh[0] + Math.sin(a1) * 17, sh[1] + Math.cos(a1) * 17], wr = [el[0] + Math.sin(a2) * 17, el[1] + Math.cos(a2) * 17];
        const full = top === 'hoodie' || top === 'jacket', col = isNear ? tc : shade(tc, -0.1);
        cel(c, limb([sh, el, wr], full ? [11, 10, 9.4] : [8.6, 8, 7.4]), full ? col : (isNear ? limbC : shade(limbC, -0.1)), { d: 2 });
        if (top === 'tee') cel(c, limb([sh, [sh[0] + (el[0] - sh[0]) * 0.7, sh[1] + (el[1] - sh[1]) * 0.7]], [11.6, 10.6]), isNear ? tc : shade(tc, -0.1), { d: 2 });
        if (full) cel(c, EL(wr[0], wr[1] - 1, 5.6, 3, Math.atan2(wr[1] - el[1], wr[0] - el[0]) + Math.PI / 2), shade(tc, -0.22), { d: 1, lw: 1.8 });
        const hd = [wr[0] + (wr[0] - el[0]) * 0.22, wr[1] + (wr[1] - el[1]) * 0.22];
        hand(c, hd[0], hd[1], Math.atan2(wr[0] - el[0], -(wr[1] - el[1])) * 0 + (a2) * -1 + Math.PI, 0.98 * grow, S.hand || limbC);
        if (isNear) info.handR = toScreen(hd[0], hd[1] - (o.hold ? 3 : 0));
      };
      drawArmSide(farArm, false);
      // torso
      const dep = top === 'hoodie' ? 14.5 : top === 'jacket' ? 14 : 12;
      if (top === 'hoodie') cel(c, EL(-dep * 0.55, -86, 9, 6.4), shade(tc, -0.08), { d: 1.6, lw: 2 });
      const torso = SP([[dep * 0.45, -88], [dep, -80], [dep * 0.98, -68], [dep * 0.85, -58], [0, -55], [-dep * 0.85, -58], [-dep, -68], [-dep, -80], [-dep * 0.5, -88]]);
      cel(c, torso, top === 'none' ? limbC : (top === 'tee' ? tc : tc), { d: 2.8 });
      clipTo(c, torso, () => {
        if (top === 'none') flat(c, EL(dep * 0.4, -70, 7, 11), S.skin);
        if (top === 'jacket' || top === 'hoodie') { flat(c, SP([[dep * 0.5, -90], [dep + 3, -80], [dep + 4, -56], [dep * 0.6, -56]], 0.5), tee); pen(c, crv(dep * 0.5, -90, dep * 0.75, -70, dep * 0.6, -56), 1.6); }
        if (bottom === 'pants' || bottom === 'overalls' || bottom === 'shorts') { c.beginPath(); c.moveTo(-30, -62); c.quadraticCurveTo(0, -58, 30, -62); c.lineTo(30, -40); c.lineTo(-30, -40); c.closePath(); c.fillStyle = bc; c.fill(); }
        if (top === 'jacket' || top === 'hoodie') { flat(c, (k) => k.rect(-20, -62, 40, 6), shade(tc, -0.2)); pen(c, seg(-dep + 3, -66, dep - 5, -64), 1.2, 'rgba(74,45,34,.5)'); }
      });
      if (top === 'jacket') cel(c, EL(1, -88, 7, 3), shade(tc, -0.22), { d: 1, lw: 1.8 });
      if (top === 'tee') { pen(c, arcF(dep * 0.2, -88, 5.4, 0.05, 0.9), 1.5); }
      if (bottom === 'overalls') { cel(c, SP([[dep * 0.6, -77], [dep * 0.6, -58], [-dep * 0.3, -58], [-dep * 0.3, -77]], 0.4), bc, { d: 1.6, lw: 1.9 }); pen(c, crv(0, -87, -2, -82, -dep * 0.2, -77), 5, INK); pen(c, crv(0, -87, -2, -82, -dep * 0.2, -77), 3, bc); dot(c, dep * 0.3, -77, 1.6, '#f1d27a'); }
      if (bottom === 'skirt') { const sk = Math.sin(ph) * 3 * w; cel(c, SP([[-9, -62], [9, -62], [17 + sk, -46], [9, -40], [-9, -40], [-17 + sk, -46]], 1), bc, { d: 2.2 }); for (const xx of [-8, 0, 8]) pen(c, seg(xx * 0.7, -61, xx * 1.5 + sk * 0.5, -42), 1.1, shade(bc, -0.5)); }
      drawArmSide(nearArm, true);
      c.restore();
      // neck accessories + head
      c.save(); c.translate(0, 0);
      c.save(); c.rotate(sway); drawAccessoriesSide(c, P, a, tc, ph, w);
      const hx = 2, hy = -104 - N * 1.1 + 0.02 * Math.sin(2 * ph) * w * 30;
      c.translate(0, -86); c.rotate(0.03 * Math.sin(t * 1.1) + (stun ? -0.25 : 0)); c.translate(hx, hy + 86); c.scale(HS, HS);
      const hf = headSide(c, P, name);
      const ex = S.rx * 0.5, ey = name === 'elephant' ? -4 : name === 'giraffe' ? -3 : -2;
      glassesDraw(c, P, a, ex, ey, true);
      hatDraw(c, P, a);
      info.head = toScreen(hx, hy); info.top = toScreen(hx, hy - (S.ry + 4 + (HAT_H[a.hat] || 0) * (S.rx / 20) + (EXTRA_TOP[name] || 0) * 0.5) * HS);
      c.restore(); c.restore();
      c.restore();
      if (!info.handR) info.handR = [x, y - 50 * s];
      info.handL = info.handR; return info;
    }

    /* ===================== FRONT / BACK VIEW ===================== */
    if (back && TAILS_BACK_FIRST) { /* tail drawn after the body in back view */ }
    else if (!back) tailDraw(c, P, 'front', S);
    const legSpread = 7.4, lifts = [];
    for (const k of [-1, 1]) {
      const phi = ph + (k > 0 ? Math.PI : 0), lift = Math.max(0, Math.cos(phi)) * 9 * w, sw = Math.sin(phi) * 2.6 * w;
      const ax = k * 8.6 + sw, ay = -9 - lift, hip = [k * legSpread, -58], mid = [(hip[0] + ax) / 2 + k * 1.3, (-58 + ay) / 2];
      if (bottom === 'pants' || bottom === 'overalls') {
        cel(c, limb([hip, mid, [ax, ay]], [17.6, 17.2, 17.6]), bc, { d: 3 });
        cel(c, EL(ax, ay - 1, 9.6, 4, 0), shade(bc, 0.12), { d: 1, lw: 1.8 });
        if (bottom === 'pants' && !back) { cel(c, SP([[k * 14.4 - 4.6, -40], [k * 14.4 + 4.6, -40], [k * 14.4 + 4.6, -31], [k * 14.4 - 4.6, -31]], 0.35), shade(bc, -0.06), { d: 1, lw: 1.6 }); pen(c, seg(k * 14.4 - 4.6, -37, k * 14.4 + 4.6, -37), 1, shade(bc, -0.5)); }
        if (bottom === 'pants' && back) { pen(c, (kk) => { kk.moveTo(k * 7 - 4, -50); kk.lineTo(k * 7 - 4, -42); kk.lineTo(k * 7 + 4, -42); kk.lineTo(k * 7 + 4, -50); }, 1.2, shade(bc, -0.5)); }
      } else if (bottom === 'shorts') {
        cel(c, limb([hip, mid, [ax, ay]], [10, 9.4, 9]), limbC, { d: 2 });
        cel(c, limb([hip, [hip[0] + (ax - hip[0]) * 0.45, -38]], [18.4, 18]), bc, { d: 2.6 });
      } else {
        cel(c, limb([hip, mid, [ax, ay]], [9.8, 9.2, 8.8]), limbC, { d: 2 });
        cel(c, limb([[mid[0] + (ax - mid[0]) * 0.1, mid[1] + 3], [ax, ay]], [10.4, 9.8]), '#e4e6ee', { d: 1.4, lw: 1.8 });
      }
      sneaker(c, ax, ay - 2, 0, lift);
    }
    if (bottom !== 'shorts') cel(c, EL(0, -53, 15.4, 8), (bottom === 'pants' || bottom === 'overalls') ? bc : limbC, { d: 2, noLine: true });

    const armDefs = [-1, 1].map((k) => ({ k }));
    // torso
    const sw2 = sway; c.save(); c.translate(0, -58); c.rotate(sw2); c.translate(0, 58);
    if (top === 'hoodie' && !back) cel(c, EL(0, -88, 15, 5.6), shade(tc, -0.1), { d: 1.4, lw: 2 });
    cel(c, EL(0, -87, 7, 5), limbC, { d: 1.4 });                                                // neck
    const bodyPts = top === 'none' ? [[0, -88], [10, -86], [13, -74], [12, -62], [8, -56], [0, -55], [-8, -56], [-12, -62], [-13, -74], [-10, -86]]
      : [[0, -89], [TW * 0.62, -87], [TW, -80], [TW + 0.8, -68], [TW + 1.4, -58], [TW * 0.6, -55], [0, -54], [-TW * 0.6, -55], [-TW - 1.4, -58], [-TW - 0.8, -68], [-TW, -80], [-TW * 0.62, -87]];
    const body = SP(bodyPts);
    cel(c, body, top === 'none' ? limbC : tc, { d: 3 });
    clipTo(c, body, () => {
      if (top === 'none' && !back) flat(c, EL(0, -72, 8, 13), S.skin);
      if ((top === 'jacket' || top === 'hoodie') && !back) flat(c, SP([[-5, -92], [5, -92], [7.6, -52], [-7.6, -52]], 0.5), tee);
      if (bottom === 'pants' || bottom === 'overalls' || bottom === 'shorts') { c.beginPath(); c.moveTo(-30, -62); c.quadraticCurveTo(0, -58, 30, -62); c.lineTo(30, -40); c.lineTo(-30, -40); c.closePath(); c.fillStyle = bc; c.fill(); }
      if (top === 'jacket' || top === 'hoodie') { flat(c, (k) => k.rect(-30, -62, 60, 8), shade(tc, -0.2)); if (top === 'jacket') pen(c, seg(-30, -60.4, 30, -60.4), 1.4, 'rgba(255,255,255,.55)'); }
      if (!back && (top === 'jacket' || top === 'hoodie')) { pen(c, seg(-5, -92, -7.4, -54), 1.6); pen(c, seg(5, -92, 7.4, -54), 1.6); for (const sx of [-1, 1]) pen(c, crv(sx * 12.4, -70, sx * 11.6, -66, sx * 10.2, -60), 1.4, 'rgba(74,45,34,.6)'); }
      if (back && (top === 'jacket' || top === 'hoodie')) { pen(c, seg(0, -88, 0, -56), 1.4, 'rgba(74,45,34,.5)'); pen(c, crv(-TW, -80, 0, -76, TW, -80), 1.2, 'rgba(74,45,34,.4)'); }
      if (top === 'tee' || top === 'none') { /* nothing more */ }
    });
    if (top === 'jacket') { cel(c, SP([[-9, -90], [9, -90], [8, -85], [0, -83], [-8, -85]], 1), shade(tc, -0.22), { d: 1, lw: 1.9 }); if (!back) for (const yy of [-74, -66]) dot(c, 3, yy, 1, 'rgba(74,45,34,.6)'); }
    if (top === 'hoodie' && !back) for (const sx of [-1, 1]) { pen(c, crv(sx * 4, -86, sx * 5.4, -80, sx * 5, -74), 1.7, '#fffaf0'); pen(c, crv(sx * 4, -86, sx * 5.4, -80, sx * 5, -74), 0.8, 'rgba(74,45,34,.6)'); dot(c, sx * 5, -73, 1.2, '#fffaf0'); }
    if (top === 'hoodie' && back) cel(c, SP([[-12, -88], [12, -88], [14, -72], [8, -64], [-8, -64], [-14, -72]], 1), shade(tc, -0.08), { d: 1.8, lw: 2 });
    if (top === 'tee' && !back) { flat(c, EL(0, -88, 6, 2.8), limbC); pen(c, arcF(0, -88, 6, 0.05, 0.95), 1.5); }
    if (bottom === 'overalls') {
      if (!back) { cel(c, SP([[-8, -78], [8, -78], [9.4, -58], [-9.4, -58]], 0.5), bc, { d: 1.6, lw: 1.9 }); cel(c, SP([[-4.6, -72], [4.6, -72], [4.6, -66], [-4.6, -66]], 0.3), shade(bc, -0.08), { d: 0.8, lw: 1.4 }); }
      for (const sx of [-1, 1]) { const p0 = back ? [sx * 8, -62] : [sx * 6, -76], p1 = [sx * (back ? 2 : 9), back ? -86 : -88]; pen(c, crv(p0[0], p0[1], (p0[0] + p1[0]) / 2 + sx * 1, (p0[1] + p1[1]) / 2, p1[0], p1[1]), 5.2, INK); pen(c, crv(p0[0], p0[1], (p0[0] + p1[0]) / 2 + sx * 1, (p0[1] + p1[1]) / 2, p1[0], p1[1]), 3, bc); if (!back) dot(c, sx * 6.6, -76, 1.5, '#f1d27a'); }
    }
    if (bottom === 'skirt') {
      const sk = Math.sin(ph) * 2 * w;
      cel(c, SP([[-13, -62], [13, -62], [20 + sk, -48], [24 + sk, -39], [13, -37], [0, -39], [-13, -37], [-24 + sk, -39], [-20 + sk, -48]], 1), bc, { d: 2.4 });
      for (const xx of [-14, -7, 0, 7, 14]) pen(c, crv(xx * 0.55, -60, xx * 0.95, -49, xx * 1.3 + sk * 0.4, -39), 1.1, shade(bc, -0.5));
      cel(c, SP([[-13.4, -64], [13.4, -64], [13.4, -59.6], [-13.4, -59.6]], 0.4), shade(bc, -0.1), { d: 0.8, lw: 1.6 });
    }
    // arms
    for (const d of armDefs) {
      const k = d.k, [a0, a1] = armAng(k), sh = [k * (TW - 1.2), -84];
      let ang = a0, bend = a1 * 0 + 0.0, grow = 1, handY = 0;
      const lift = Math.abs(Math.sin(ph + (k > 0 ? Math.PI : 0))) * 3 * w;
      const swg = Math.sin(ph + (k > 0 ? Math.PI : 0)) * w;
      let el = [sh[0] + k * (3.4 + swg * 1.2), sh[1] + 17 - swg * 2.2], wr = [sh[0] + k * (4.8 + swg * 3), el[1] + 16 - swg * 6.5];
      void lift; 
      if (stun) { el = [sh[0] + k * 14, sh[1] - 6]; wr = [sh[0] + k * 19, sh[1] - 22 + Math.sin(t * 12 + k) * 2]; }
      else if (k > 0 && thr) { const e = 1 - Math.pow(1 - o.throwP, 2); const aa = lerp(2.9, 0.6, e); el = [sh[0] + Math.sin(aa) * 17, sh[1] + Math.cos(aa) * 17]; wr = [el[0] + Math.sin(aa) * 16, el[1] + Math.cos(aa) * 16]; }
      else if (k > 0 && punch) { const e = Math.pow(Math.sin(Math.PI * o.punch), 0.7); el = [sh[0] + k * 12 * e + k * 3, sh[1] + 12 - 6 * e]; wr = [sh[0] + k * 14 * e + k * 5, sh[1] + 22 - 18 * e]; grow = 1 + 0.35 * e; }
      else if (k > 0 && o.hold) { el = [sh[0] + k * 7, sh[1] + 13]; wr = [sh[0] + k * 6, sh[1] + 1]; }
      const full = top === 'hoodie' || top === 'jacket';
      cel(c, limb([sh, el, wr], full ? [12.6, 11.6, 10.8] : [9.6, 9, 8.4]), full ? tc : limbC, { d: 2 });
      if (top === 'tee') cel(c, limb([sh, [sh[0] + (el[0] - sh[0]) * 0.7, sh[1] + (el[1] - sh[1]) * 0.7]], [12.6, 11.6]), tc, { d: 2 });
      if (full) cel(c, EL(wr[0], wr[1] - 1.4, 5.8, 3, Math.atan2(wr[1] - el[1], wr[0] - el[0]) + Math.PI / 2), shade(tc, -0.22), { d: 1, lw: 1.8 });
      const hd = [wr[0] + (wr[0] - el[0]) * 0.28, wr[1] + (wr[1] - el[1]) * 0.28];
      hand(c, hd[0], hd[1], Math.atan2(wr[0] - el[0], -(wr[1] - el[1])) * -1 + Math.PI, 1.08 * grow, S.hand || limbC);
      if (k > 0) info.handR = toScreen(hd[0], hd[1] - (o.hold ? 3 : 0)); else info.handL = toScreen(hd[0], hd[1]);
    }
    drawAccessoriesFront(c, P, a, tc, ph, w, back);
    // head
    c.save(); c.translate(0, -86); c.rotate(-sway * 1.2 + 0.03 * Math.sin(t * 1.1) + (stun ? -0.25 : 0) + (S.personality === 'shy' ? 0.06 : 0)); c.translate(0, 86);
    const hy = -103 - N * 1.1 + 0.02 * Math.sin(2 * ph) * w * 30 + (stun ? 2 : 0);
    c.translate(0, hy); c.scale(HS, HS);
    headFront(c, P, name);
    if (!back) { const ex = name === 'koala' ? 12 : name === 'giraffe' ? 7.5 : name === 'lion' ? 7 : name === 'monkey' ? 6.8 : 8.4, ey = name === 'elephant' ? -4 : name === 'giraffe' ? -2 : name === 'koala' ? -2 : -1; glassesDraw(c, P, a, ex, ey, false); }
    hatDraw(c, P, a);
    info.head = toScreen(0, hy); info.top = toScreen(0, hy - (S.ry + 4 + (HAT_H[a.hat] || 0) * (S.rx / 20) + (EXTRA_TOP[name] || 0) * 0.5) * HS);
    c.restore();
    c.restore();                                   // torso sway
    if (back) tailDraw(c, P, 'back', S);
    c.restore();
    if (!info.handR) info.handR = [x, y - 50 * s];
    if (!info.handL) info.handL = info.handR;
    return info;
  }
  const TAILS_SIDE_FIRST = true, TAILS_BACK_FIRST = false;

  function drawAccessoriesFront(c, P, a, tc, ph, w, back) {
    const acc = a.acc, y0 = -88;
    if (acc === 'headphones') {
      pen(c, crv(-14, -90, 0, -78, 14, -90), 5, INK); pen(c, crv(-14, -90, 0, -78, 14, -90), 2.4, '#6a6a76');
      if (!back) for (const sx of [-1, 1]) { cel(c, EL(sx * 15.4, -82, 5, 7), '#34343c', { d: 1.4, lw: 1.9 }); flat(c, EL(sx * 16, -82, 2.4, 4), '#6f6f7a'); }
      else for (const sx of [-1, 1]) cel(c, EL(sx * 15.4, -82, 5, 7), '#34343c', { d: 1.4, lw: 1.9 });
    } else if (acc === 'scarf') {
      cel(c, SP([[-14, y0 - 1], [0, y0 + 2], [14, y0 - 1], [16, y0 + 5], [0, y0 + 9], [-16, y0 + 5]], 1), '#4cc0e8', { d: 1.8 });
      if (!back) { for (const xx of [-8, -2, 4, 10]) pen(c, seg(xx, y0 + 1, xx, y0 + 6), 1.8, 'rgba(255,255,255,.8)'); cel(c, limb([[7, y0 + 6], [9 + Math.sin(ph) * 1.6 * w, y0 + 18], [8, y0 + 28]], [7.6, 7.2, 6.4]), '#4cc0e8', { d: 1.6, lw: 2 }); }
    } else if (acc === 'bandana' && !back) {
      cel(c, SP([[-12, y0 - 1], [12, y0 - 1], [10, y0 + 5], [0, y0 + 14], [-10, y0 + 5]], 1.1), '#e5444f', { d: 1.8 });
      for (const [dx, dy] of [[-5, y0 + 3], [5, y0 + 3], [0, y0 + 8]]) dot(c, dx, dy, 1.3, '#fff');
    } else if (acc === 'bandana') cel(c, EL(0, y0 + 2, 12, 4), '#e5444f', { d: 1.4, lw: 1.9 });
    else if (acc === 'bowtie' && !back) { cel(c, SP([[0, y0 + 3], [-9, y0 - 2], [-8.4, y0 + 8]], 1.1), '#d9363e', { d: 1.4, lw: 1.9 }); cel(c, SP([[0, y0 + 3], [9, y0 - 2], [8.4, y0 + 8]], 1.1), '#d9363e', { d: 1.4, lw: 1.9 }); cel(c, EL(0, y0 + 3, 2.8, 3.2), '#b3202e', { d: 1, lw: 1.7 }); }
    else if (acc === 'necklace' && !back) { for (let i = 0; i <= 8; i++) { const q = i / 8; cel(c, EL(-10 + q * 20, y0 + 1 + Math.sin(q * Math.PI) * 6, 2.3, 2.3), i % 2 ? '#f4c430' : '#ff86a4', { d: 0.8, lw: 1.4 }); } cel(c, EL(0, y0 + 10, 3.2, 3.6), '#4cc0e8', { d: 1, lw: 1.7 }); }
  }
  function drawAccessoriesSide(c, P, a, tc, ph, w) {
    const acc = a.acc, y0 = -88;
    if (acc === 'headphones') { cel(c, EL(0, -82, 5.6, 7.4), '#34343c', { d: 1.4, lw: 1.9 }); pen(c, crv(-6, -88, 0, -92, 4, -90), 2.2, '#6a6a76'); }
    else if (acc === 'scarf') { cel(c, EL(0, y0 + 2, 10, 5.4), '#4cc0e8', { d: 1.6 }); cel(c, limb([[-4, y0 + 5], [-7 - Math.sin(ph) * 2 * w, y0 + 16], [-6, y0 + 26]], [7, 6.6, 6]), '#4cc0e8', { d: 1.6, lw: 2 }); }
    else if (acc === 'bandana') cel(c, EL(0, y0 + 3, 10, 5), '#e5444f', { d: 1.4, lw: 1.9 });
    else if (acc === 'bowtie') cel(c, EL(5, y0 + 3, 5, 5), '#d9363e', { d: 1.2, lw: 1.8 });
    else if (acc === 'necklace') { for (let i = 0; i <= 6; i++) { const q = i / 6; cel(c, EL(8 - q * 8, y0 + 3 + Math.sin(q * Math.PI) * 5, 2.2, 2.2), i % 2 ? '#f4c430' : '#ff86a4', { d: 0.8, lw: 1.4 }); } }
  }

  function avatarTop(av) {
    const S = SPEC[av.animal] || SPEC.dog, base = 103 + (S.neck || 0) * 1.1 + (S.ry + 4) * HS;
    return Math.max(base + (EXTRA_TOP[av.animal] || 0) * HS, base + (HAT_H[av.hat] || 0) * (S.rx / 20) * HS) + 6;
  }
  const headY = (av) => avatarTop(av) * 0.82;

  function thumb(av, w, h, o) {
    w = w || 72; h = h || 88;
    const cv = document.createElement('canvas'), d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * d; cv.height = h * d; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const c = cv.getContext('2d'); c.scale(d, d);
    drawAvatar(c, av, w / 2, h - 6, Math.min(0.95, (h - 8) / avatarTop(av)), Object.assign({ yaw: 0, t: 1.3 }, o || {}));
    return cv;
  }

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const withSignature = (animal) => Object.assign({ animal }, SIGNATURE[animal]);
  const defaultAvatar = () => withSignature('dog');
  const randomAvatar = () => ({
    animal: pick(ANIMALS), top: pick(OPTIONS.top.map((o) => o[0])), topColor: pick(OPTIONS.topColor),
    bottom: pick(OPTIONS.bottom.map((o) => o[0])), bottomColor: pick(OPTIONS.bottomColor),
    hat: Math.random() < 0.5 ? 'none' : pick(OPTIONS.hat.map((o) => o[0])),
    glasses: Math.random() < 0.6 ? 'none' : pick(OPTIONS.glasses.map((o) => o[0])),
    acc: Math.random() < 0.5 ? 'none' : pick(OPTIONS.acc.map((o) => o[0])),
  });

  global.HNS = { drawAvatar, avatarTop, headY, thumb, defaultAvatar, randomAvatar, withSignature, makeAnim, stepAnim, SIGNATURE, ANIMALS, LABELS, OPTIONS, OUT: INK };
})(window);
