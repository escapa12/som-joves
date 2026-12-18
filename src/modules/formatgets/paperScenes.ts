import { drawArtBackground } from './paperArt';
// Backgrounds for "La paperera": three cartoon scenes (bank office, rehearsal room, country road)
// drawn with plain canvas 2D paths, using the game's perspective camera so everything sits on the floor.
// Layout rule: the central lane (|x| < 1.3 m, z < 9 m) stays clear for the bin, the fan and the ball.

export type PaperScene = 'banc' | 'assaig' | 'bici';
export interface SceneFace { nickname: string; img: HTMLImageElement | null }

type Pt = { x: number; y: number; k: number };
type Proj = (x: number, y: number, z: number) => Pt;
type V3 = [number, number, number];
type G = CanvasRenderingContext2D;

/** Which scene each throw uses (i = 0-based throw index): throws 1–3 'banc', 4–6 'assaig', 7–10 'bici'. */
export const sceneForThrow = (i: number): PaperScene => (i < 3 ? 'banc' : i < 6 ? 'assaig' : 'bici');

/** Who appears in each scene (by nickname, as in the app). */
export const SCENE_PEOPLE: Record<PaperScene, string[]> = {
  banc: ['MonkiBusiness'],
  assaig: ['Fletxa Bava', 'Hanamichi', 'KarbonEnergy', 'Markina'],
  bici: ['Granate', 'Pere3', 'DjNovita', 'Aniol'],
};

// ───────────────────────── small helpers ─────────────────────────
const TAU = Math.PI * 2;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const AVATAR_COLS = ['#ff7a59', '#5bc0ff', '#7ed957', '#c58bff', '#ffd23f', '#ff5fa2', '#3dd6c4', '#ffa53d'];

function poly(g: G, P: Proj, pts: V3[], fill?: string, stroke?: string, lw = 1) {
  g.beginPath();
  pts.forEach((p, i) => { const s = P(p[0], p[1], p[2]); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); });
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
/** Text drawn at any scale without tiny font sizes (works in screen or local-metre space). */
function txt(g: G, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = '800') {
  g.save(); g.translate(x, y); g.scale(size / 50, size / 50);
  g.font = `${weight} 50px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, 0, 0);
  g.restore();
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function circ(g: G, x: number, y: number, r: number, fill: string) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function ell(g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function line(g: G, pts: number[], color: string, lw: number, cap: CanvasLineCap = 'round') {
  g.strokeStyle = color; g.lineWidth = lw; g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}

/** Billboard standing on the floor at (x, z): draw in local metres, x right, y DOWN (use negative y for "up"). */
function bb(g: G, P: Proj, x: number, z: number, fn: (g: G) => void, y = 0) {
  const o = P(x, y, z); g.save(); g.translate(o.x, o.y); g.scale(o.k, o.k); fn(g); g.restore();
}
/** Draw on the back wall plane z (exact): fn gets a box of (x1-x0)×(y1-y0) metres, origin top-left, y down. */
function onWallZ(g: G, P: Proj, z: number, x0: number, y1: number, fn: (g: G) => void) {
  const o = P(x0, y1, z); g.save(); g.translate(o.x, o.y); g.scale(o.k, o.k); fn(g); g.restore();
}
/** Draw on a side wall plane x (affine approximation, fine for small items). Box: |z1-z0| × (y1-y0) metres. */
function onWallX(g: G, P: Proj, x: number, z0: number, z1: number, y0: number, y1: number, fn: (g: G, W: number, H: number) => void) {
  const W = Math.abs(z1 - z0), H = y1 - y0, A = P(x, y1, z0), B = P(x, y1, z1), C = P(x, y0, z0);
  g.save(); g.transform((B.x - A.x) / W, (B.y - A.y) / W, (C.x - A.x) / H, (C.y - A.y) / H, A.x, A.y); fn(g, W, H); g.restore();
}
/** Axis-aligned box seen from the camera (x≈0, y=1.5, z<0): draws the visible faces. */
function box(g: G, P: Proj, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, front: string, top: string, side: string) {
  if (x0 > 0) poly(g, P, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], side);
  if (x1 < 0) poly(g, P, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], side);
  if (y1 < 1.5) poly(g, P, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top);
  else poly(g, P, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], top);
  poly(g, P, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], front);
}
function shadow(g: G, P: Proj, x: number, z: number, rx: number, a = 0.22) {
  const s = P(x, 0, z); ell(g, s.x, s.y, rx * s.k, rx * s.k * 0.22, `rgba(0,0,0,${a})`);
}

// ───────────────────────── people ─────────────────────────
function findFace(faces: SceneFace[], name: string) { const n = name.toLowerCase(); return faces.find((f) => f.nickname && f.nickname.toLowerCase() === n); }
const appInitials = (n: string) => n.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';

/** Head at (cx, cy) radius r in the current (local) space: the face cutout at ~1.3× the circle, or an initials disc. */
function head(g: G, cx: number, cy: number, r: number, name: string, faces: SceneFace[]) {
  const f = findFace(faces, name), img = f?.img;
  if (img && img.complete && img.naturalWidth > 0) {
    const s = 2.6 * r, ar = img.naturalWidth / img.naturalHeight;
    const dw = ar >= 1 ? s : s * ar, dh = ar >= 1 ? s / ar : s;
    g.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    return;
  }
  const label = f ? appInitials(name) : (name.replace(/\s+/g, '').slice(0, 2).toUpperCase() || '?');
  circ(g, cx, cy, r * 1.08, '#ffffff');
  circ(g, cx, cy, r, AVATAR_COLS[hash(name) % AVATAR_COLS.length]);
  txt(g, label, cx, cy + r * 0.05, r * 0.9, '#15121f');
}
const SKIN = '#f2c29b';

/** Standing person (local metres, feet at origin). Returns shoulder/head anchors for instruments. */
function standingBody(g: G, o: { shirt: string; pants: string; shoes?: string; bob?: number }) {
  const b = o.bob || 0;
  // legs
  g.fillStyle = o.pants; rr(g, -0.2, -0.88, 0.17, 0.86, 0.05); g.fill(); rr(g, 0.03, -0.88, 0.17, 0.86, 0.05); g.fill();
  ell(g, -0.13, -0.03, 0.13, 0.055, o.shoes || '#1e1b24'); ell(g, 0.13, -0.03, 0.13, 0.055, o.shoes || '#1e1b24');
  // torso
  g.fillStyle = o.shirt; rr(g, -0.25, -1.5 + b, 0.5, 0.7 - b, 0.12); g.fill();
  // neck
  g.fillStyle = SKIN; g.fillRect(-0.06, -1.6 + b, 0.12, 0.14);
}

// ───────────────────────── scene: banc ─────────────────────────
const BANK = { x0: -4, x1: 4, H: 3.4, zB: 11 };
function bancStatic(g: G, P: Proj, w: number, h: number) {
  const { x0, x1, H, zB } = BANK;
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h);
  // ceiling + lights
  poly(g, P, [[x0, H, 0], [x1, H, 0], [x1, H, zB], [x0, H, zB]], '#f6f1e6');
  for (const z of [2.5, 5.5, 8.5]) for (const x of [-1.8, 1.8]) {
    poly(g, P, [[x - 0.5, H, z], [x + 0.5, H, z], [x + 0.5, H, z + 0.9], [x - 0.5, H, z + 0.9]], '#ffffff', '#d8d0bd', 1.5);
  }
  // floor: marble checker + red carpet
  for (let zi = 0; zi < zB; zi++) for (let xi = x0; xi < x1; xi++) {
    poly(g, P, [[xi, 0, zi], [xi + 1, 0, zi], [xi + 1, 0, zi + 1], [xi, 0, zi + 1]], (xi + zi) & 1 ? '#d9d2c3' : '#f3efe6');
  }
  poly(g, P, [[-0.9, 0, 0], [0.9, 0, 0], [0.9, 0, 9.4], [-0.9, 0, 9.4]], '#b8323a');
  poly(g, P, [[-0.9, 0, 0], [-0.8, 0, 0], [-0.8, 0, 9.4], [-0.9, 0, 9.4]], '#e0b84a');
  poly(g, P, [[0.8, 0, 0], [0.9, 0, 0], [0.9, 0, 9.4], [0.8, 0, 9.4]], '#e0b84a');
  // side walls (cream, wood wainscot)
  for (const x of [x0, x1]) {
    poly(g, P, [[x, 0, 0], [x, 0, zB], [x, H, zB], [x, H, 0]], '#e3d5b6');
    poly(g, P, [[x, 0, 0], [x, 0, zB], [x, 1, zB], [x, 1, 0]], '#8a5a3b');
    poly(g, P, [[x, 1, 0], [x, 1, zB], [x, 1.08, zB], [x, 1.08, 0]], '#6b4329');
  }
  // back wall
  poly(g, P, [[x0, 0, zB], [x1, 0, zB], [x1, H, zB], [x0, H, zB]], '#f0e4c8');
  poly(g, P, [[x0, 0, zB], [x1, 0, zB], [x1, 1, zB], [x0, 1, zB]], '#8a5a3b');
  // BANC sign
  onWallZ(g, P, zB, -1.6, 3.25, (g) => {
    g.fillStyle = '#1f5a46'; rr(g, 0, 0, 3.2, 0.78, 0.08); g.fill();
    g.strokeStyle = '#e8c35a'; g.lineWidth = 0.05; rr(g, 0.06, 0.06, 3.08, 0.66, 0.06); g.stroke();
    circ(g, 0.45, 0.39, 0.24, '#e8c35a'); txt(g, '€', 0.45, 0.4, 0.34, '#1f5a46');
    txt(g, 'BANC', 1.75, 0.41, 0.56, '#ffd23f', 'center', '900');
  });
  // left side wall: interest-rate poster; right side wall: vault door
  onWallX(g, P, x0, 7.6, 9.9, 1.5, 2.7, (g, W, H) => {
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f5a46'; g.fillRect(0, 0, W, 0.32);
    txt(g, 'INTERESSOS', W / 2, 0.17, 0.22, '#fff');
    txt(g, '0,01%', W / 2, 0.68, 0.5, '#b8323a', 'center', '900');
    txt(g, 'i gràcies', W / 2, 1.02, 0.18, '#555');
  });
  const vz = 8.6, vy = 1.35, vr = 0.85, ring: V3[] = [], inner: V3[] = [];
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; ring.push([x1, vy + Math.sin(a) * vr, vz + Math.cos(a) * vr]); inner.push([x1, vy + Math.sin(a) * vr * 0.78, vz + Math.cos(a) * vr * 0.78]); }
  poly(g, P, ring, '#7d8593', '#4c525d', 2); poly(g, P, inner, '#a9b1bd', '#5d6470', 1.5);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = P(x1, vy, vz), e = P(x1, vy + Math.sin(a) * vr * 0.42, vz + Math.cos(a) * vr * 0.42); line(g, [c.x, c.y, e.x, e.y], '#4c525d', Math.max(2, 0.06 * c.k)); }
  const hub = P(x1, vy, vz); ell(g, hub.x, hub.y, 0.09 * hub.k * 0.6, 0.09 * hub.k, '#4c525d');
  // counter with glass partition and windows
  box(g, P, -3, 3, 0, 1.1, 9.4, 10.1, '#7b4a2c', '#c99a6a', '#6a3f25');
  for (let x = -2.6; x < 2.7; x += 1.3) poly(g, P, [[x, 0.15, 9.4], [x + 1.0, 0.15, 9.4], [x + 1.0, 0.95, 9.4], [x, 0.95, 9.4]], undefined, '#5b3520', 1.5);
  poly(g, P, [[-3, 1.1, 9.9], [3, 1.1, 9.9], [3, 2.25, 9.9], [-3, 2.25, 9.9]], 'rgba(170,215,240,0.45)');
  for (const x of [-3, -1, 1, 3]) { const a = P(x, 1.1, 9.9), b = P(x, 2.25, 9.9); line(g, [a.x, a.y, b.x, b.y], '#c9a24a', Math.max(2, 0.07 * a.k), 'butt'); }
  { const a = P(-3, 2.25, 9.9), b = P(3, 2.25, 9.9); line(g, [a.x, a.y, b.x, b.y], '#c9a24a', Math.max(2, 0.07 * a.k), 'butt'); }
  // window signs
  onWallZ(g, P, 9.88, -2.6, 1.95, (g) => { g.fillStyle = '#b8323a'; rr(g, 0, 0, 1.2, 0.36, 0.05); g.fill(); txt(g, 'TANCAT', 0.6, 0.19, 0.26, '#fff'); });
  onWallZ(g, P, 9.88, -0.7, 1.95, (g) => { g.fillStyle = '#ffd23f'; rr(g, 0, 0, 1.4, 0.36, 0.05); g.fill(); txt(g, 'ESMORZANT', 0.7, 0.19, 0.22, '#3a2a10'); });
  onWallZ(g, P, 9.88, 1.4, 1.95, (g) => { g.fillStyle = '#b8323a'; rr(g, 0, 0, 1.2, 0.36, 0.05); g.fill(); txt(g, 'TANCAT', 0.6, 0.19, 0.26, '#fff'); });
  // plants beside the counter
  for (const [x, z] of [[-3.45, 9.6], [3.45, 9.6]] as const) plant(g, P, x, z, 1.0);
  // ATM on the right
  box(g, P, 2.75, 3.6, 0, 1.75, 6.4, 7.0, '#3a4a5c', '#55687e', '#2c3846');
  poly(g, P, [[2.9, 1.15, 6.39], [3.45, 1.15, 6.39], [3.45, 1.55, 6.39], [2.9, 1.55, 6.39]], '#7fe0ff');
  poly(g, P, [[2.9, 0.75, 6.39], [3.45, 0.75, 6.39], [3.45, 0.95, 6.39], [2.9, 0.95, 6.39]], '#1d242d');
  onWallZ(g, P, 6.38, 2.75, 1.75, (g) => { txt(g, 'CAIXER', 0.42, 0.1, 0.13, '#ffd23f'); });
  onWallZ(g, P, 6.38, 2.9, 1.5, (g) => { txt(g, 'SENSE', 0.27, 0.12, 0.09, '#15121f'); txt(g, 'BITLLETS', 0.27, 0.25, 0.08, '#15121f'); });
  // queue posts + rope
  const posts: [number, number][] = [[1.55, 4.6], [2.35, 4.6], [2.35, 5.8]];
  for (const [x, z] of posts) shadow(g, P, x, z, 0.14);
  for (let i = 0; i < posts.length - 1; i++) {
    const a = P(posts[i][0], 0.9, posts[i][1]), b = P(posts[i + 1][0], 0.9, posts[i + 1][1]), m = P((posts[i][0] + posts[i + 1][0]) / 2, 0.72, (posts[i][1] + posts[i + 1][1]) / 2);
    g.strokeStyle = '#b8323a'; g.lineWidth = Math.max(2, 0.05 * m.k); g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(m.x * 2 - (a.x + b.x) / 2, m.y * 2 - (a.y + b.y) / 2, b.x, b.y); g.stroke();
  }
  for (const [x, z] of posts) bb(g, P, x, z, (g) => { ell(g, 0, -0.02, 0.14, 0.04, '#c9a24a'); g.fillStyle = '#e0b84a'; g.fillRect(-0.03, -0.9, 0.06, 0.88); circ(g, 0, -0.92, 0.05, '#e0b84a'); });
  // big plant front-left corner
  plant(g, P, -3.3, 7.9, 1.3);
}
function plant(g: G, P: Proj, x: number, z: number, s: number) {
  shadow(g, P, x, z, 0.3 * s);
  bb(g, P, x, z, (g) => {
    g.fillStyle = '#c0643c'; g.beginPath(); g.moveTo(-0.22 * s, -0.45 * s); g.lineTo(0.22 * s, -0.45 * s); g.lineTo(0.16 * s, 0); g.lineTo(-0.16 * s, 0); g.closePath(); g.fill();
    const leaves = [[-0.35, -1.0, -0.5], [0.35, -1.05, 0.5], [-0.15, -1.25, -0.2], [0.15, -1.2, 0.25], [0, -1.35, 0], [-0.4, -0.75, -0.9], [0.42, -0.78, 0.9]];
    for (const [lx, ly, rot] of leaves) ell(g, lx * s, ly * s, 0.11 * s, 0.32 * s, '#3e9b57', rot);
    for (const [lx, ly, rot] of leaves.slice(0, 4)) ell(g, lx * s * 0.9, ly * s * 0.95, 0.05 * s, 0.22 * s, '#5cc277', rot);
  });
}
function bancDynamic(g: G, P: Proj, faces: SceneFace[], t: number) {
  // wall clock (back wall, left) — real-ish seconds hand
  onWallZ(g, P, BANK.zB, 2.65, 2.95, (g) => {
    circ(g, 0.45, 0.45, 0.47, '#4a2f1d'); circ(g, 0.45, 0.45, 0.4, '#fffdf6');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(g, [0.45 + Math.cos(a) * 0.32, 0.45 + Math.sin(a) * 0.32, 0.45 + Math.cos(a) * 0.37, 0.45 + Math.sin(a) * 0.37], '#333', 0.035); }
    const sec = (t % 60) / 60 * TAU - Math.PI / 2;
    line(g, [0.45, 0.45, 0.45 + Math.cos(-Math.PI / 2 + 0.2) * 0.2, 0.45 + Math.sin(-Math.PI / 2 + 0.2) * 0.2], '#222', 0.05);
    line(g, [0.45, 0.45, 0.45 + Math.cos(Math.PI * 0.1) * 0.3, 0.45 + Math.sin(Math.PI * 0.1) * 0.3], '#222', 0.035);
    line(g, [0.45, 0.45, 0.45 + Math.cos(sec) * 0.34, 0.45 + Math.sin(sec) * 0.34], '#b8323a', 0.018);
    circ(g, 0.45, 0.45, 0.04, '#222');
  });
  // MonkiBusiness at his desk (left)
  const dx0 = -2.85, dx1 = -1.45, dz0 = 5.0, dz1 = 5.7, dh = 0.78, mx = -2.15;
  shadow(g, P, mx, 6.0, 0.5, 0.15);
  // chair back
  bb(g, P, mx, 6.15, (g) => { g.fillStyle = '#2a2a33'; rr(g, -0.36, -1.75, 0.72, 1.1, 0.14); g.fill(); });
  const bob = Math.sin(t * 2.2) * 0.012, type = Math.sin(t * 14) > 0 ? 0.02 : 0;
  bb(g, P, mx, 5.9, (g) => {
    g.translate(0, -0.08);
    // torso: suit, shirt, tie
    g.fillStyle = '#25324d'; rr(g, -0.3, -1.42 + bob, 0.6, 0.8, 0.14); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-0.11, -1.42 + bob); g.lineTo(0.11, -1.42 + bob); g.lineTo(0, -1.12 + bob); g.closePath(); g.fill();
    g.fillStyle = '#d0263c'; g.beginPath(); g.moveTo(-0.035, -1.38 + bob); g.lineTo(0.035, -1.38 + bob); g.lineTo(0.06, -1.0 + bob); g.lineTo(0, -0.92 + bob); g.lineTo(-0.06, -1.0 + bob); g.closePath(); g.fill();
    g.fillStyle = '#1b2539'; g.beginPath(); g.moveTo(-0.11, -1.42 + bob); g.lineTo(-0.2, -1.42 + bob); g.lineTo(-0.02, -0.95 + bob); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0.11, -1.42 + bob); g.lineTo(0.2, -1.42 + bob); g.lineTo(0.02, -0.95 + bob); g.closePath(); g.fill();
    // arms to the keyboard: sleeves rolled up to the elbow, bare forearms; tattoos (palm trees + birds) on his right arm
    const yl = -0.86 - type, yr = -0.86 - (0.02 - type);
    line(g, [-0.26, -1.3 + bob, -0.31, -1.0], '#25324d', 0.14);
    line(g, [0.26, -1.3 + bob, 0.31, -1.0], '#25324d', 0.14);
    line(g, [-0.31, -1.0, -0.12, yl], SKIN, 0.12); line(g, [0.31, -1.0, 0.12, yr], SKIN, 0.12);
    line(g, [-0.335, -1.04, -0.285, -0.96], '#e8e8ee', 0.07, 'butt'); line(g, [0.335, -1.04, 0.285, -0.96], '#e8e8ee', 0.07, 'butt'); // rolled cuffs
    circ(g, -0.1, yl, 0.055, SKIN); circ(g, 0.1, yr, 0.055, SKIN);
    // tattoos on the left-hand forearm (his right): a palm tree and two birds
    { const ax = -0.31, ay = -1.0, bx = -0.12, by = yl, at = (u: number) => [ax + (bx - ax) * u, ay + (by - ay) * u];
      const [px, py] = at(0.4);
      line(g, [px, py + 0.05, px + 0.012, py - 0.03], '#7a4a22', 0.02);                                   // trunk
      for (const d of [-1, 1]) line(g, [px + 0.012, py - 0.03, px + 0.012 + d * 0.05, py - 0.008], '#1f8a4c', 0.017); // fronds
      line(g, [px + 0.012, py - 0.03, px + 0.03, py - 0.07], '#1f8a4c', 0.017);
      line(g, [px + 0.012, py - 0.03, px - 0.015, py - 0.068], '#1f8a4c', 0.017);
      const [qx, qy] = at(0.8);
      for (const [ox, oy] of [[-0.018, -0.014], [0.02, 0.008]]) line(g, [qx + ox - 0.018, qy + oy - 0.009, qx + ox, qy + oy, qx + ox + 0.018, qy + oy - 0.009], '#23305a', 0.011); // birds
    }
    g.fillStyle = SKIN; g.fillRect(-0.06, -1.52 + bob, 0.12, 0.13);
    head(g, 0, -1.76 + bob, 0.26, 'MonkiBusiness', faces);
  });
  // desk
  box(g, P, dx0, dx1, 0, dh, dz0, dz1, '#5b3a24', '#a8794e', '#4a2e1b');
  const kb = P(mx, dh, 5.45); ell(g, kb.x, kb.y, 0.26 * kb.k, 0.05 * kb.k, '#2b2b33');
  // monitor seen from the side at the desk's inner edge
  bb(g, P, -1.65, 5.35, (g) => { g.fillStyle = '#2b2b33'; g.fillRect(-0.03, -0.18, 0.06, 0.18); rr(g, -0.07, -0.62, 0.14, 0.46, 0.03); g.fill(); g.fillStyle = '#7fe0ff'; g.fillRect(-0.075, -0.6, 0.02, 0.42); }, dh);
  // money stack + mug
  bb(g, P, -2.6, 5.25, (g) => {
    for (let i = 0; i < 4; i++) { g.fillStyle = i & 1 ? '#5fae5a' : '#79c873'; g.fillRect(-0.14, -0.05 - i * 0.05, 0.28, 0.05); }
    g.fillStyle = '#e8c35a'; g.fillRect(-0.03, -0.22, 0.06, 0.2);
  }, dh);
  // name plate on the desk front
  onWallZ(g, P, dz0 - 0.01, -2.65, 0.66, (g) => {
    g.fillStyle = '#e8c35a'; rr(g, 0, 0, 1.0, 0.24, 0.03); g.fill();
    txt(g, 'SR. MONKI', 0.5, 0.125, 0.15, '#3a2a10');
  });
  onWallZ(g, P, dz0 - 0.01, -2.55, 0.34, (g) => { txt(g, 'Subdirector', 0.4, 0.06, 0.09, '#e9d4b0', 'center', '600'); });
}

// ───────────────────────── scene: assaig ─────────────────────────
const ROOM = { x0: -3.6, x1: 3.6, H: 3.0, zB: 10.6 };
function assaigStatic(g: G, P: Proj, w: number, h: number) {
  const { x0, x1, H, zB } = ROOM;
  g.fillStyle = '#17141c'; g.fillRect(0, 0, w, h);
  poly(g, P, [[x0, H, 0], [x1, H, 0], [x1, H, zB], [x0, H, zB]], '#1b1820');
  // ceiling pipes
  for (const x of [-2.2, 2.4]) { poly(g, P, [[x - 0.08, H - 0.05, 0], [x + 0.08, H - 0.05, 0], [x + 0.08, H - 0.05, zB], [x - 0.08, H - 0.05, zB]], '#3a3540'); }
  // floor: concrete + stains + rug
  poly(g, P, [[x0, 0, 0], [x1, 0, 0], [x1, 0, zB], [x0, 0, zB]], '#4d4846');
  for (let z = 1; z < zB; z += 2) poly(g, P, [[x0, 0, z], [x1, 0, z], [x1, 0, z + 0.03], [x0, 0, z + 0.03]], '#433e3c');
  const stains: [number, number, number][] = [[-2.6, 2.6, 0.5], [2.2, 3.4, 0.35], [-1.6, 7.5, 0.45], [2.8, 8.6, 0.6], [-3, 9.3, 0.4], [1.6, 1.6, 0.3]];
  for (const [x, z, r] of stains) { const s = P(x, 0, z); ell(g, s.x, s.y, r * s.k, r * s.k * 0.3, 'rgba(25,20,15,0.35)'); }
  poly(g, P, [[-1.5, 0, 1.2], [1.5, 0, 1.2], [1.5, 0, 8.2], [-1.5, 0, 8.2]], '#7a2f35');
  poly(g, P, [[-1.3, 0, 1.6], [1.3, 0, 1.6], [1.3, 0, 7.8], [-1.3, 0, 7.8]], undefined, '#c9a25a', 2);
  poly(g, P, [[-1.05, 0, 2.1], [1.05, 0, 2.1], [1.05, 0, 7.3], [-1.05, 0, 7.3]], undefined, '#a2484e', 1.5);
  { const s = P(0.6, 0, 6.2); ell(g, s.x, s.y, 0.5 * s.k, 0.12 * s.k, 'rgba(20,10,10,0.35)'); } // mystery stain
  // walls with egg-box foam
  const foamZ = (z: number) => {
    poly(g, P, [[x0, 0, z], [x1, 0, z], [x1, H, z], [x0, H, z]], '#2e2a35');
    for (let y = 0.15; y < H; y += 0.3) for (let x = x0 + 0.15; x < x1; x += 0.3) {
      const s = P(x, y, z), r = 0.1 * s.k;
      circ(g, s.x, s.y, r, ((x * 10 + y * 10) | 0) & 1 ? '#3b3644' : '#433d4d');
      circ(g, s.x - r * 0.3, s.y - r * 0.3, r * 0.4, '#4f4859');
    }
  };
  const foamX = (x: number) => {
    poly(g, P, [[x, 0, 0], [x, 0, zB], [x, H, zB], [x, H, 0]], '#2a2631');
    for (let y = 0.15; y < H; y += 0.3) for (let z = 0.15; z < zB; z += 0.3) {
      const s = P(x, y, z), r = 0.1 * s.k;
      if (s.x < -r || s.x > 2000) continue;
      ell(g, s.x, s.y, r * 0.55, r, ((z * 10 + y * 10) | 0) & 1 ? '#36313f' : '#3e3848');
    }
  };
  foamX(x0); foamX(x1); foamZ(zB);
  // posters
  onWallZ(g, P, zB - 0.01, -3.2, 2.7, (g) => {
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 1.3, 1.2);
    txt(g, 'ELS', 0.65, 0.16, 0.2, '#15121f', 'center', '900'); txt(g, 'SORDS', 0.65, 0.4, 0.34, '#15121f', 'center', '900');
    g.fillStyle = '#d0263c'; g.beginPath(); g.moveTo(0.75, 0.55); g.lineTo(0.45, 0.85); g.lineTo(0.66, 0.85); g.lineTo(0.52, 1.12); g.lineTo(0.88, 0.76); g.lineTo(0.66, 0.76); g.closePath(); g.fill();
  });
  onWallZ(g, P, zB - 0.01, 1.9, 2.75, (g) => {
    g.fillStyle = '#c58bff'; g.fillRect(0, 0, 1.35, 1.25);
    txt(g, 'GIRA', 0.675, 0.17, 0.22, '#15121f', 'center', '900'); txt(g, 'MUNDIAL', 0.675, 0.4, 0.22, '#15121f', 'center', '900');
    txt(g, 'Sabadell', 0.675, 0.68, 0.15, '#15121f', 'center', '700'); txt(g, 'Terrassa', 0.675, 0.86, 0.15, '#15121f', 'center', '700'); txt(g, 'i prou', 0.675, 1.04, 0.15, '#15121f', 'center', '700');
  });
  onWallX(g, P, x0 + 0.01, 3.2, 5.0, 1.3, 2.5, (g, W, H) => {
    g.fillStyle = '#5bc0ff'; g.fillRect(0, 0, W, H);
    txt(g, 'ROCK', W / 2, 0.35, 0.42, '#15121f', 'center', '900'); txt(g, '&', W / 2, 0.68, 0.3, '#15121f'); txt(g, 'ROLL', W / 2, 0.98, 0.42, '#15121f', 'center', '900');
  });
  onWallX(g, P, x1 - 0.01, 5.6, 3.6, 1.4, 2.5, (g, W, H) => {
    g.fillStyle = '#ff5fa2'; g.fillRect(0, 0, W, H);
    circ(g, W / 2, 0.45, 0.3, '#fff'); circ(g, W / 2 - 0.1, 0.4, 0.05, '#15121f'); circ(g, W / 2 + 0.1, 0.4, 0.05, '#15121f');
    txt(g, 'NO TOCAR', W / 2, 0.88, 0.2, '#15121f'); txt(g, 'LA BATERIA', W / 2, 1.0, 0.13, '#15121f');
  });
  // sofa (stained) against the left wall at the back
  sofa(g, P, -2.75, 9.4);
  // cans pyramid near the sofa + scattered cans
  const cans: [number, number, number][] = [[-1.9, 9.0, 0], [-1.75, 9.0, 0], [-1.6, 9.0, 0], [-1.82, 9.0, 1], [-1.67, 9.0, 1], [-1.75, 9.0, 2], [-1.25, 3.1, 0], [1.35, 3.6, 0], [1.6, 7.4, 0], [-1.15, 6.6, 0]];
  for (const [x, z, lvl] of cans) bb(g, P, x, z, (g) => {
    g.fillStyle = (x * 7 + z) % 2 > 1 ? '#d0263c' : '#2f8fdb'; g.fillRect(-0.04, -0.15 - lvl * 0.15, 0.08, 0.15); g.fillStyle = '#c9ccd4'; g.fillRect(-0.04, -0.16 - lvl * 0.15, 0.08, 0.02);
  });
  // lying can
  bb(g, P, 1.25, 2.5, (g) => { g.fillStyle = '#2f8fdb'; rr(g, -0.08, -0.08, 0.16, 0.08, 0.02); g.fill(); g.fillStyle = '#c9ccd4'; g.fillRect(0.07, -0.08, 0.02, 0.08); });
  // amps
  amp(g, P, -3.0, 6.6, 0.85, 0.95, 'AMP');
  amp(g, P, 2.75, 6.9, 0.9, 1.5, 'BAIX');
  // cables on the floor
  const cable = (pts: V3[], col: string) => { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => { const s = P(p[0], p[1], p[2]); if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); }); g.stroke(); };
  cable([[-2.9, 0, 6.5], [-2.5, 0, 6.0], [-2.7, 0, 5.4], [-2.2, 0, 5.3]], '#111');
  cable([[2.7, 0, 6.8], [2.2, 0, 6.3], [2.6, 0, 5.9], [2.1, 0, 5.7]], '#111');
  cable([[-2.9, 0, 6.6], [-2.2, 0, 7.8], [-1.0, 0, 8.6], [0, 0, 9.0]], '#222');
  // setlist taped to the floor
  { const a = P(-1.95, 0, 3.6); g.save(); g.translate(a.x, a.y); g.scale(1, 0.28); g.rotate(-0.25); g.fillStyle = '#f4f1ea'; g.fillRect(-0.22 * a.k, -0.3 * a.k, 0.44 * a.k, 0.6 * a.k); g.fillStyle = '#555'; for (let i = 0; i < 5; i++) g.fillRect(-0.16 * a.k, (-0.2 + i * 0.1) * a.k, (0.2 + (i % 3) * 0.05) * a.k, 0.03 * a.k); g.restore(); }
}
function note(g: G, x: number, y: number, r: number, dbl: boolean) {
  ell(g, x, y, r, r * 0.75, '#ffd23f', -0.4); g.fillStyle = '#ffd23f';
  g.fillRect(x + r * 0.75, y - r * 3, r * 0.28, r * 3);
  if (dbl) { ell(g, x + r * 2.4, y - r * 0.4, r, r * 0.75, '#ffd23f', -0.4); g.fillRect(x + r * 3.15, y - r * 3.4, r * 0.28, r * 3); g.fillRect(x + r * 0.75, y - r * 3.2, r * 2.68, r * 0.55); }
  else { g.beginPath(); g.moveTo(x + r * 1.03, y - r * 3); g.quadraticCurveTo(x + r * 2.2, y - r * 2.2, x + r * 1.6, y - r * 1.3); g.lineTo(x + r * 1.03, y - r * 2.3); g.fill(); }
}
function sofa(g: G, P: Proj, x: number, z: number) {
  shadow(g, P, x, z, 0.9, 0.3);
  bb(g, P, x, z, (g) => {
    g.fillStyle = '#8f7a2e'; rr(g, -0.85, -0.95, 1.7, 0.55, 0.12); g.fill();         // back
    g.fillStyle = '#a68e38'; rr(g, -0.85, -0.5, 1.7, 0.38, 0.08); g.fill();          // seat
    g.fillStyle = '#7d6a27'; rr(g, -0.95, -0.72, 0.22, 0.62, 0.08); g.fill(); rr(g, 0.73, -0.72, 0.22, 0.62, 0.08); g.fill();
    g.fillStyle = '#4a3e15'; g.fillRect(-0.8, -0.12, 0.08, 0.12); g.fillRect(0.72, -0.12, 0.08, 0.12);
    ell(g, -0.3, -0.35, 0.18, 0.07, 'rgba(70,45,10,0.6)'); ell(g, 0.35, -0.75, 0.12, 0.09, 'rgba(70,45,10,0.5)');
    // pizza box
    g.fillStyle = '#d8b884'; g.beginPath(); g.moveTo(0.05, -0.5); g.lineTo(0.6, -0.5); g.lineTo(0.55, -0.58); g.lineTo(0.1, -0.58); g.closePath(); g.fill();
    g.fillStyle = '#c49c62'; g.fillRect(0.05, -0.5, 0.55, 0.05);
  });
}
function amp(g: G, P: Proj, x: number, z: number, wd: number, ht: number, label: string) {
  box(g, P, x - wd / 2, x + wd / 2, 0, ht, z, z + 0.45, '#1e1c22', '#38343e', '#2a272f');
  onWallZ(g, P, z - 0.01, x - wd / 2 + 0.06, ht - 0.06, (g) => {
    const W = wd - 0.12, Hh = ht - 0.12;
    g.fillStyle = '#c9a25a'; g.fillRect(0, 0, W, 0.14); txt(g, label, W / 2, 0.075, 0.1, '#15121f');
    for (let i = 0; i < 4; i++) circ(g, 0.12 + i * 0.12, 0.07, 0.02, '#333');
    g.fillStyle = '#2c2a30'; g.fillRect(0, 0.2, W, Hh - 0.2);
    g.strokeStyle = '#3c3942'; g.lineWidth = 0.012; for (let yy = 0.24; yy < Hh; yy += 0.05) { g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
  });
}
function assaigDynamic(g: G, P: Proj, faces: SceneFace[], t: number) {
  // bare bulb at the back, swinging a little
  const sw = Math.sin(t * 1.3) * 0.12, top = P(0, ROOM.H, 9.6), bulb = P(sw, 2.35, 9.6);
  line(g, [top.x, top.y, bulb.x, bulb.y], '#111', 1.5);
  circ(g, bulb.x, bulb.y, 0.4 * bulb.k, 'rgba(255,220,120,0.12)');
  circ(g, bulb.x, bulb.y + 0.06 * bulb.k, 0.08 * bulb.k, '#ffe58a');
  // drum kit + KarbonEnergy (drums + mic)
  const hit = Math.sin(t * 9), hit2 = Math.sin(t * 9 + Math.PI);
  shadow(g, P, 0, 9.3, 1.1, 0.3);
  bb(g, P, 0, 9.55, (g) => {
    g.fillStyle = '#2b2a30'; g.fillRect(-0.05, -0.55, 0.1, 0.55); ell(g, 0, -0.58, 0.25, 0.06, '#2b2a30'); // stool
    g.fillStyle = '#20202a'; rr(g, -0.27, -1.3, 0.54, 0.7, 0.14); g.fill();                          // black tee
    circ(g, 0, -1.06, 0.08, '#e6e6e6'); g.fillStyle = '#e6e6e6'; g.fillRect(-0.05, -1.0, 0.1, 0.06); circ(g, -0.03, -1.07, 0.022, '#20202a'); circ(g, 0.03, -1.07, 0.022, '#20202a');
    // arms with sticks
    const arm = (sx: number, ex: number, ey: number) => { line(g, [sx, -1.2, ex, ey], '#20202a', 0.11); circ(g, ex, ey, 0.05, SKIN); };
    arm(-0.24, -0.42, -0.95 - hit * 0.12); arm(0.24, 0.42, -0.95 - hit2 * 0.12);
    line(g, [-0.42, -0.95 - hit * 0.12, -0.62, -1.15 - hit * 0.25], '#e3c48f', 0.035);
    line(g, [0.42, -0.95 - hit2 * 0.12, 0.62, -1.15 - hit2 * 0.25], '#e3c48f', 0.035);
    g.fillStyle = SKIN; g.fillRect(-0.06, -1.4, 0.12, 0.12);
    head(g, 0, -1.64 + Math.abs(hit) * 0.02, 0.26, 'KarbonEnergy', faces);
  });
  bb(g, P, 0, 9.05, (g) => {
    // mic boom from the side
    line(g, [0.75, 0, 0.75, -1.2, 0.2, -1.55], '#555', 0.03);
    ell(g, 0.17, -1.56, 0.05, 0.07, '#222', 0.6);
    // cymbals + stands
    line(g, [-0.8, 0, -0.8, -1.3], '#777', 0.025); ell(g, -0.8, -1.32, 0.32, 0.05, '#e0b84a', -0.15 + hit * 0.04);
    line(g, [0.55, 0, 0.55, -1.15], '#777', 0.025); ell(g, 0.55, -1.17, 0.26, 0.045, '#e0b84a', 0.12 + hit2 * 0.04);
    // toms + snare
    g.fillStyle = '#d0263c'; rr(g, -0.42, -0.98, 0.3, 0.22, 0.04); g.fill(); rr(g, 0.12, -0.98, 0.3, 0.22, 0.04); g.fill();
    ell(g, -0.27, -0.98, 0.15, 0.04, '#f0ede6'); ell(g, 0.27, -0.98, 0.15, 0.04, '#f0ede6');
    g.fillStyle = '#c9ccd4'; rr(g, -0.68, -0.72, 0.3, 0.16, 0.03); g.fill(); ell(g, -0.53, -0.72, 0.15, 0.035, '#f0ede6');
    line(g, [-0.53, -0.56, -0.53, 0], '#777', 0.02);
    // kick drum
    circ(g, 0, -0.45, 0.45, '#d0263c'); circ(g, 0, -0.45, 0.38, '#f4f1ea');
    txt(g, 'ELS', 0, -0.58, 0.14, '#15121f', 'center', '900'); txt(g, 'SORDS', 0, -0.42, 0.18, '#d0263c', 'center', '900');
    // floor tom
    g.fillStyle = '#d0263c'; g.fillRect(0.5, -0.62, 0.34, 0.5); ell(g, 0.67, -0.62, 0.17, 0.04, '#f0ede6');
  });
  // Fletxa Bava — guitar (left), Hanamichi — bass (right)
  const notes = (x: number, z: number, ph: number) => {
    for (let i = 0; i < 2; i++) {
      const u = ((t * 0.5 + ph + i * 0.5) % 1), s = P(x + Math.sin((u + i) * 6) * 0.15, 1.6 + u * 1.0, z), a = 1 - u;
      g.globalAlpha = a; note(g, s.x, s.y, 0.12 * s.k, !!i); g.globalAlpha = 1;
    }
  };
  notes(-3.0, 6.6, 0); notes(2.75, 6.9, 0.3);
  const player = (x: number, z: number, name: string, shirt: string, inst: string, neckLen: number, ph: number) => {
    shadow(g, P, x, z, 0.4);
    const bob = Math.abs(Math.sin(t * 4.5 + ph)) * 0.03, strum = Math.sin(t * 9 + ph) * 0.04;
    bb(g, P, x, z, (g) => {
      standingBody(g, { shirt, pants: '#2b3a55', shoes: '#f4f1ea', bob });
      line(g, [-0.22, -1.38 + bob, -0.3, -1.05, -0.05, -0.92 + strum], shirt, 0.12);  // strumming arm
      // instrument across the body (neck up to the right)
      g.save(); g.translate(-0.02, -0.92); g.rotate(-0.5);
      g.fillStyle = '#3b2a1c'; g.fillRect(0.1, -0.035, neckLen, 0.07);
      g.fillStyle = '#222'; g.fillRect(0.1 + neckLen, -0.06, 0.14, 0.12);
      g.fillStyle = inst; g.beginPath(); g.ellipse(-0.07, 0, 0.2, 0.17, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0.12, 0, 0.14, 0.12, 0, 0, TAU); g.fill();
      circ(g, 0.02, 0, 0.05, '#15121f'); g.fillStyle = '#e6e6e6'; g.fillRect(-0.16, -0.06, 0.03, 0.12);
      g.restore();
      const nx = -0.02 + Math.cos(-0.5) * (0.1 + neckLen * 0.7), ny = -0.92 + Math.sin(-0.5) * (0.1 + neckLen * 0.7);
      line(g, [0.22, -1.38 + bob, 0.3, -1.2, nx, ny], shirt, 0.12);             // fretting arm
      circ(g, nx, ny, 0.05, SKIN); circ(g, -0.05, -0.92 + strum, 0.05, SKIN);
      head(g, 0, -1.84 + bob, 0.27, name, faces);
    });
  };
  player(-2.05, 5.2, 'Fletxa Bava', '#d0263c', '#ffd23f', 0.55, 0);
  // mic stand for Fletxa Bava
  bb(g, P, -1.55, 4.9, (g) => { line(g, [0, 0, 0, -1.55, -0.2, -1.7], '#888', 0.025); ell(g, -0.21, -1.71, 0.04, 0.06, '#222', 0.6); ell(g, 0, -0.01, 0.15, 0.03, '#444'); });
  player(2.1, 5.6, 'Hanamichi', '#3dd6c4', '#5bc0ff', 0.78, 1.7);
}

// ───────────────────────── scene: bici ─────────────────────────
function hills(g: G, w: number, base: number, amp: number, col: string, f: number, ph: number) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, base + 4);
  for (let x = 0; x <= w; x += 6) { const u = x / w; g.lineTo(x, base - amp * (0.55 + 0.3 * Math.sin(u * f + ph) + 0.15 * Math.sin(u * f * 2.7 + ph * 1.9))); }
  g.lineTo(w, base + 4); g.closePath(); g.fill();
}
function biciStatic(g: G, P: Proj, w: number, h: number) {
  const hz = P(0, 0, 1e5).y; // horizon
  const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#47b5f0'); sky.addColorStop(1, '#c9ecff');
  g.fillStyle = sky; g.fillRect(0, 0, w, hz + 2);
  // sun
  const sx = w * 0.82, sy = hz * 0.28;
  circ(g, sx, sy, w * 0.11, 'rgba(255,230,120,0.35)'); circ(g, sx, sy, w * 0.075, '#ffd23f');
  // Montserrat-ish jagged mountain far away
  g.fillStyle = '#9fb6d6'; g.beginPath(); g.moveTo(w * 0.02, hz);
  const peaks = [0.06, 0.4, 0.09, 0.62, 0.12, 0.5, 0.15, 0.78, 0.18, 0.6, 0.21, 0.9, 0.24, 0.7, 0.27, 1.0, 0.3, 0.75, 0.33, 0.92, 0.36, 0.65, 0.39, 0.82, 0.42, 0.5, 0.47, 0.3];
  for (let i = 0; i < peaks.length; i += 2) { const px = w * peaks[i], py = hz - peaks[i + 1] * hz * 0.32; g.lineTo(px - w * 0.008, py + hz * 0.02); g.quadraticCurveTo(px, py - hz * 0.03, px + w * 0.008, py + hz * 0.02); }
  g.lineTo(w * 0.52, hz); g.closePath(); g.fill();
  hills(g, w, hz, hz * 0.16, '#86c27a', 7, 1.2);
  hills(g, w, hz + 1, hz * 0.09, '#6fb35f', 11, 4.0);
  // ground
  const gr = g.createLinearGradient(0, hz, 0, h); gr.addColorStop(0, '#7dbb5a'); gr.addColorStop(1, '#5ea343');
  g.fillStyle = gr; g.fillRect(0, hz, w, h - hz);
  // fields (wheat / green / ploughed) on both sides
  const fields: [number, number, number, number, string][] = [
    [-40, -4.5, 14, 40, '#e8c75a'], [4.5, 40, 16, 45, '#d9b24a'], [-40, -6, 45, 140, '#9ccf6a'], [6, 40, 45, 140, '#a77b52'],
    [-40, -12, 140, 600, '#b7d77a'], [12, 40, 140, 600, '#86bb5e'],
  ];
  for (const [xa, xb, za, zb, c] of fields) poly(g, P, [[xa, 0, za], [xb, 0, za], [xb, 0, zb], [xa, 0, zb]], c);
  for (let x = -38; x <= -6; x += 2) poly(g, P, [[x, 0, 14], [x + 0.25, 0, 14], [x + 0.25, 0, 40], [x, 0, 40]], 'rgba(150,110,30,0.25)');
  for (let x = 7; x <= 38; x += 2.5) poly(g, P, [[x, 0, 45], [x + 0.4, 0, 45], [x + 0.4, 0, 140], [x, 0, 140]], 'rgba(80,50,30,0.3)');
  // verges + road
  poly(g, P, [[-3.2, 0, 0.1], [3.2, 0, 0.1], [3.2, 0, 2000], [-3.2, 0, 2000]], '#a9c97a');
  poly(g, P, [[-2.3, 0, 0.1], [2.3, 0, 0.1], [2.3, 0, 2000], [-2.3, 0, 2000]], '#5d6470');
  for (const x of [-2.05, 1.93]) poly(g, P, [[x, 0, 0.1], [x + 0.12, 0, 0.1], [x + 0.12, 0, 2000], [x, 0, 2000]], '#f4f1ea');
  for (let z = 0.5; z < 200; z += 3.5) poly(g, P, [[-0.06, 0, z], [0.06, 0, z], [0.06, 0, z + 1.6], [-0.06, 0, z + 1.6]], '#f4f1ea');
  // asphalt cracks / patches (deterministic)
  for (const [x, z] of [[-1.4, 3.2], [1.1, 6.8], [-0.9, 10.5]] as const) { const s = P(x, 0, z); ell(g, s.x, s.y, 0.35 * s.k, 0.08 * s.k, '#535a65'); }
  // trees, cypresses, fence posts, far to near
  const trees: [number, number, number][] = [
    [-9, 60, 0], [8, 55, 1], [-6.5, 34, 1], [6, 30, 0], [-12, 28, 0], [-5, 20, 1], [5.2, 18, 1], [9, 22, 0], [-4.6, 13, 0], [4.8, 12.5, 1], [-8, 14, 0], [7.5, 10, 0],
  ];
  for (const [x, z, kind] of trees) {
    shadow(g, P, x, z, 0.8, 0.18);
    bb(g, P, x, z, (g) => {
      g.fillStyle = '#7a5232'; g.fillRect(-0.12, -1.0, 0.24, 1.0);
      if (kind) { ell(g, 0, -2.6, 0.45, 1.8, '#2f7a45'); ell(g, -0.12, -2.8, 0.18, 1.2, '#3e9757'); }
      else { circ(g, 0, -2.3, 1.2, '#3b8f4e'); circ(g, -0.5, -2.0, 0.8, '#47a05b'); circ(g, 0.45, -2.7, 0.7, '#55b068'); }
    });
  }
  for (let z = 3; z < 40; z += 2.5) for (const x of [-3.9, 3.9]) bb(g, P, x, z, (g) => { g.fillStyle = '#a07a52'; g.fillRect(-0.05, -0.85, 0.1, 0.85); });
  for (const x of [-3.9, 3.9]) for (const y of [0.45, 0.75]) { const a = P(x, y, 3), b = P(x, y, 40); line(g, [a.x, a.y, b.x, b.y], '#a07a52', 1.5, 'butt'); }
  // a cow (because why not)
  bb(g, P, -9.5, 24, (g) => {
    g.fillStyle = '#f4f1ea'; rr(g, -0.8, -1.3, 1.6, 0.7, 0.2); g.fill();
    ell(g, -0.3, -1.05, 0.25, 0.18, '#222'); ell(g, 0.35, -0.9, 0.18, 0.15, '#222');
    g.fillStyle = '#f4f1ea'; g.fillRect(-0.7, -0.7, 0.15, 0.7); g.fillRect(0.55, -0.7, 0.15, 0.7);
    rr(g, 0.75, -1.55, 0.45, 0.4, 0.12); g.fill(); ell(g, 1.05, -1.22, 0.18, 0.12, '#f0a0a8');
  });
  // finish arch far down the road
  for (const x of [-3, 3]) { const a = P(x, 0, 26), b = P(x, 4.4, 26); line(g, [a.x, a.y, b.x, b.y], '#d0263c', Math.max(2, 0.35 * a.k)); }
  onWallZ(g, P, 26, -3.2, 4.6, (g) => {
    g.fillStyle = '#d0263c'; rr(g, 0, 0, 6.4, 1.1, 0.4); g.fill();
    g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) g.fillRect(0.4 + i * 0.35, i & 1 ? 0.12 : 0.85, 0.35, 0.13);
    txt(g, 'META', 3.2, 0.56, 0.72, '#ffffff', 'center', '900');
  });
  for (let i = 0; i < 12; i++) poly(g, P, [[-2.3 + i * 0.383, 0, 26], [-2.3 + (i + 1) * 0.383, 0, 26], [-2.3 + (i + 1) * 0.383, 0, 26.6], [-2.3 + i * 0.383, 0, 26.6]], i & 1 ? '#15121f' : '#f4f1ea');
}
function cyclist(g: G, P: Proj, x: number, z: number, dir: 1 | -1, name: string, jersey: string, helmet: string, faces: SceneFace[], t: number, ph: number) {
  shadow(g, P, x, z, 0.75, 0.25);
  const bob = Math.sin(t * 6 + ph) * 0.012;
  bb(g, P, x, z, (g) => {
    g.scale(dir, 1);
    const R = 0.32, rh: [number, number] = [-0.52, -R], fh: [number, number] = [0.52, -R], bbk: [number, number] = [-0.02, -0.33];
    const seat: [number, number] = [-0.2, -0.9], htop: [number, number] = [0.38, -0.92];
    const wheel = (cx: number, cy: number) => {
      g.strokeStyle = '#1e1b24'; g.lineWidth = 0.06; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      g.strokeStyle = '#c9ccd4'; g.lineWidth = 0.012; g.beginPath();
      const a0 = t * 7 + ph; for (let i = 0; i < 6; i++) { const a = a0 + (i * Math.PI) / 3; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); } g.stroke();
      circ(g, cx, cy, 0.035, '#555');
    };
    wheel(rh[0], rh[1]); wheel(fh[0], fh[1]);
    // far leg (behind frame)
    const pa = t * 6 + ph, p1: [number, number] = [bbk[0] + Math.cos(pa) * 0.16, bbk[1] + Math.sin(pa) * 0.16], p2: [number, number] = [bbk[0] - Math.cos(pa) * 0.16, bbk[1] - Math.sin(pa) * 0.16];
    const hip: [number, number] = [-0.18, -0.98 + bob];
    const knee = (p: [number, number]) => [(hip[0] + p[0]) / 2 + 0.14, (hip[1] + p[1]) / 2 - 0.06];
    const k2 = knee(p2); line(g, [hip[0], hip[1], k2[0], k2[1], p2[0], p2[1]], '#15121f', 0.12);
    // frame
    line(g, [rh[0], rh[1], bbk[0], bbk[1], seat[0], seat[1] + 0.05, rh[0], rh[1]], jersey, 0.05);
    line(g, [bbk[0], bbk[1], htop[0], htop[1], seat[0] + 0.03, seat[1] + 0.08], jersey, 0.05);
    line(g, [htop[0], htop[1], fh[0], fh[1]], '#c9ccd4', 0.045);
    line(g, [htop[0], htop[1], htop[0] + 0.05, htop[1] - 0.1, htop[0] + 0.18, htop[1] - 0.08, htop[0] + 0.17, htop[1] + 0.02], '#1e1b24', 0.04);
    ell(g, seat[0], seat[1], 0.11, 0.035, '#1e1b24');
    circ(g, bbk[0], bbk[1], 0.06, '#888');
    // body
    const sh: [number, number] = [0.08, -1.45 + bob];
    line(g, [hip[0], hip[1], sh[0], sh[1]], jersey, 0.3);
    circ(g, hip[0], hip[1], 0.15, '#15121f');
    const k1 = knee(p1); line(g, [hip[0], hip[1], k1[0], k1[1], p1[0], p1[1]], '#15121f', 0.13);
    line(g, [k1[0], k1[1], p1[0], p1[1]], SKIN, 0.09);
    ell(g, p1[0] + 0.04, p1[1], 0.07, 0.035, '#f4f1ea');
    line(g, [sh[0], sh[1], htop[0] + 0.1, htop[1] - 0.2, htop[0] + 0.17, htop[1] - 0.08], jersey, 0.1);
    circ(g, htop[0] + 0.17, htop[1] - 0.08, 0.045, SKIN);
    g.fillStyle = '#fff'; g.save(); g.translate(-0.05, -1.22 + bob); g.rotate(-1.0); g.fillRect(-0.2, -0.02, 0.4, 0.05); g.restore(); // jersey stripe
    // head (unflipped so the face is not mirrored)
    g.scale(dir, 1);
    const hx = dir * 0.2, hy = -1.78 + bob, r = 0.26;
    head(g, hx, hy, r, name, faces);
    // helmet dome above the face
    g.fillStyle = helmet; g.beginPath(); g.ellipse(hx, hy - r * 0.55, r * 1.12, r * 0.62, 0, Math.PI, 0); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(hx + i * r * 0.42, hy - r * 0.85, r * 0.1, r * 0.22, 0, 0, TAU); g.fill(); }
  });
}
function biciDynamic(g: G, P: Proj, w: number, faces: SceneFace[], t: number) {
  const hz = P(0, 0, 1e5).y;
  // drifting clouds (deterministic)
  const clouds: [number, number, number, number][] = [[0.1, 0.18, 1, 4], [0.55, 0.1, 0.8, 6], [0.95, 0.32, 0.65, 5]];
  for (const [fx, fy, s, sp] of clouds) {
    const W = w * 1.4, x = ((fx * W + t * sp) % W) - w * 0.2, y = hz * fy, r = w * 0.045 * s;
    circ(g, x, y, r, '#ffffff'); circ(g, x + r * 1.1, y - r * 0.4, r * 1.25, '#ffffff'); circ(g, x + r * 2.3, y, r * 0.95, '#ffffff');
    g.fillStyle = '#ffffff'; g.fillRect(x, y, r * 2.3, r * 0.9);
  }
  // a bird
  { const bx = ((t * 18) % (w * 1.3)) - w * 0.15, by = hz * 0.45 + Math.sin(t * 0.8) * 6, f = Math.sin(t * 10) * 4;
    line(g, [bx - 7, by - f, bx, by, bx + 7, by - f], '#2a3140', 1.6); }
  // cyclists, far to near
  cyclist(g, P, 2.45, 11, -1, 'Aniol', '#2f8fdb', '#ffffff', faces, t, 2.1);
  cyclist(g, P, -2.5, 10.5, 1, 'Pere3', '#ffd23f', '#15121f', faces, t, 0.7);
  cyclist(g, P, 2.15, 5.4, -1, 'DjNovita', '#ff5fa2', '#c58bff', faces, t, 1.3);
  cyclist(g, P, -2.15, 5.0, 1, 'Granate', '#8c1d2e', '#f4f1ea', faces, t, 0);
}

// ───────────────────────── entry point ─────────────────────────
const cache = new Map<string, HTMLCanvasElement>();
function staticLayer(scene: PaperScene, w: number, h: number, dpr: number, P: Proj) {
  const p = P(1, 1, 3), key = `${scene}|${w}|${h}|${dpr}|${p.x.toFixed(2)}|${p.y.toFixed(2)}`;
  let c = cache.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (scene === 'banc') bancStatic(g, P, w, h);
  else if (scene === 'assaig') assaigStatic(g, P, w, h);
  else biciStatic(g, P, w, h);
  if (cache.size > 6) cache.clear();
  cache.set(key, c);
  return c;
}

/** Draws the whole background (wall/sky, floor/ground, decoration, people) for a scene. Called every frame BEFORE the bin, fan and ball. t = seconds. */
export function drawPaperBackground(g: CanvasRenderingContext2D, w: number, h: number, scene: PaperScene, P: (x: number, y: number, z: number) => { x: number; y: number; k: number }, faces: SceneFace[], t: number): void {
  if (drawArtBackground(g, w, h, scene, P, faces, t)) return; // illustrated version, when the image exists
  const m = g.getTransform(), dpr = Math.abs(m.a) || 1;
  g.save();
  g.drawImage(staticLayer(scene, w, h, dpr, P), 0, 0, w, h);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (scene === 'banc') bancDynamic(g, P, faces, t);
  else if (scene === 'assaig') assaigDynamic(g, P, faces, t);
  else biciDynamic(g, P, w, faces, t);
  g.restore();
}
