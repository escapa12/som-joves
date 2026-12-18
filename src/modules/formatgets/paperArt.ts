// Illustrated backgrounds for «La paperera» (images generated with Gemini, in public/art/). The image is scaled and
// cropped so that its vanishing point lands on the game camera's (centre, horizon), so the bin and the ball sit on its
// floor. Small animated details (clock hands, flickering light, texts the AI can't write, people) are drawn on top.
// If a scene has no image yet (or it hasn't loaded), drawArtBackground returns false and the vector scene is used.
import type { PaperScene, SceneFace } from './paperScenes';
import META from './art-meta.json';

type G = CanvasRenderingContext2D;
type Proj = (x: number, y: number, z: number) => { x: number; y: number; k: number };
/** Maps image fractions (0–1) to canvas px; s = image px → canvas px. */
interface Fit { x: (fx: number) => number; y: (fy: number) => number; s: number; W: number; H: number }

type Anim = 'bob' | 'sway' | 'bang' | 'drum' | 'ride' | 'type';
/** A character drawn on the background: x = centre, y = bottom (feet), h = height, all as fractions of the image. */
/** clipFace: side-view rider → big front-facing face over the helmet (caricature). */
interface Person { sprite: keyof typeof META; who: string; x: number; y: number; h: number; anim: Anim; phase?: number; clipFace?: boolean }
interface ArtDef {
  src: string;
  /** Vanishing point of the image, as fractions of its width/height. */
  vp: [number, number];
  /** Drawn back to front (sorted by y). */
  people?: Person[];
  /** Parts of the background redrawn on top of the people (things in front of them), as polygons in image fractions. */
  front?: [number, number][][];
  draw?: (g: G, f: Fit, faces: SceneFace[], t: number) => void;
  /** Drawn last, over the people and the `front` parts. */
  top?: (g: G, f: Fit) => void;
}

const img = new Map<string, HTMLImageElement>();
function load(src: string): HTMLImageElement | null {
  let i = img.get(src);
  if (!i) { i = new Image(); i.decoding = 'async'; i.src = `${import.meta.env.BASE_URL}art/${src}`; img.set(src, i); }
  return i.complete && i.naturalWidth > 0 ? i : null;
}

/** Text that fits a box (w × h px): the largest size up to maxPx that fits. Serif or sans. */
function fit(g: G, text: string, x: number, y: number, w: number, h: number, color: string, weight = '800', serif = false, stroke?: string) {
  const fam = serif ? 'Georgia, "Times New Roman", serif' : 'system-ui, -apple-system, "Segoe UI", sans-serif';
  let size = h;
  g.font = `${weight} ${size}px ${fam}`;
  const tw = g.measureText(text).width;
  if (tw > w) size = (size * w) / tw;
  if (size < 2.5) return;
  g.font = `${weight} ${size}px ${fam}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke) { g.lineWidth = Math.max(1, size * 0.12); g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(text, x, y); }
  g.fillStyle = color; g.fillText(text, x, y);
}
function label(g: G, text: string, x: number, y: number, size: number, color: string, weight = '800') {
  if (size < 4) return;
  g.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y);
}

const ART: Partial<Record<PaperScene, ArtDef>> = {
  banc: {
    src: 'banc-fons.webp',
    vp: [0.507, 0.445],
    // behind the counter, at the first window (his own desk on the left is cropped on phones)
    people: [{ sprite: 'banc-monki', who: 'MonkiBusiness', x: 0.335, y: 0.515, h: 0.13, anim: 'type' }],
    front: [[[0.245, 0.462], [0.632, 0.462], [0.632, 0.535], [0.245, 0.535]]], // the counter hides his legs

    draw(g, f, _faces, t) {
      // one fluorescent tube flickers now and then
      const fl = (t % 9) < 0.5 && Math.sin(t * 60) > 0;
      if (fl) { g.fillStyle = '#00000059'; g.fillRect(f.x(0.472), f.y(0.03), f.x(0.53) - f.x(0.472), f.y(0.146) - f.y(0.03)); }
      // big sign above the counter
      // big sign above the counter (sign box ≈ x 0.37–0.605, y 0.3–0.326)
      fit(g, 'ARQUIA BANC', f.x(0.488), f.y(0.3258), (f.x(0.6) - f.x(0.375)) * 0.88, (f.y(0.345) - f.y(0.306)) * 0.72, '#1f3b5c', '800', true);
      // wall clock: real time
      const cx = f.x(0.717), cy = f.y(0.322), r = 0.029 * f.W * f.s, d = new Date();
      const hand = (a: number, len: number, lw: number, col: string) => {
        g.strokeStyle = col; g.lineWidth = Math.max(1, lw); g.lineCap = 'round';
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke();
      };
      const sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
      hand((hr / 12) * Math.PI * 2, r * 0.5, r * 0.12, '#2b2118');
      hand((min / 60) * Math.PI * 2, r * 0.78, r * 0.08, '#2b2118');
      hand((sec / 60) * Math.PI * 2, r * 0.85, r * 0.04, '#b8323a');
      g.fillStyle = '#2b2118'; g.beginPath(); g.arc(cx, cy, Math.max(1, r * 0.08), 0, Math.PI * 2); g.fill();
      // name plate on the desk
      // name plate on the desk (≈ x 0.145–0.247, y 0.617–0.633): name and, below, the job
      const pw2 = (f.x(0.243) - f.x(0.149)), ph = f.y(0.633) - f.y(0.617);
      fit(g, 'SR. MONKI', f.x(0.196), f.y(0.6215), pw2 * 0.9, ph * 0.46, '#3a2a10', '800');
      fit(g, 'Subdirector', f.x(0.196), f.y(0.6295), pw2 * 0.8, ph * 0.34, '#3a2a10', '600');
      // the poster on the left wall
      const pw = f.x(0.115) - f.x(0.035);
      label(g, '0,01%', f.x(0.074), f.y(0.35), pw * 0.32, '#b8323a', '900');
      label(g, "D'INTERÈS", f.x(0.074), f.y(0.385), pw * 0.17, '#3a2a10', '800');
      label(g, '(no et queixis)', f.x(0.074), f.y(0.41), pw * 0.12, '#3a2a10', '600');
    },
  },
  assaig: {
    src: 'assaig-fons.webp',
    vp: [0.512, 0.44],
    people: [
      { sprite: 'assaig-markina', who: 'Markina', x: 0.82, y: 0.585, h: 0.24, anim: 'bob', phase: 0.2 },
      { sprite: 'assaig-karbon', who: 'KarbonEnergy', x: 0.505, y: 0.515, h: 0.17, anim: 'drum' },
      { sprite: 'assaig-fletxa', who: 'Fletxa Bava', x: 0.33, y: 0.545, h: 0.21, anim: 'sway' },
      { sprite: 'assaig-hanamichi', who: 'Hanamichi', x: 0.69, y: 0.545, h: 0.21, anim: 'bang', phase: 0.4 },
    ],
    front: [[[0.435, 0.44], [0.6, 0.44], [0.6, 0.53], [0.435, 0.53]], [[0.734, 0.47], [0.898, 0.47], [0.898, 0.66], [0.734, 0.66]]], // the drums hide the drummer's legs; the amp stack, the keyboardist's
    top(g, f) { // band name on the bass drum
      const dw = f.x(0.545) - f.x(0.47);
      label(g, 'ELS', f.x(0.507), f.y(0.487), dw * 0.16, '#b8323a', '900'); label(g, 'SORDS', f.x(0.507), f.y(0.5), dw * 0.22, '#1d1a26', '900');
    },
    draw(g, f, _faces, t) {
      // the light bulb hanging from the ceiling cable, swinging
      const ax = f.x(0.5), ay = f.y(0.165), a = Math.sin(t * 1.6) * 0.18, L = (f.y(0.215) - f.y(0.165));
      const bx = ax + Math.sin(a) * L, by = ay + Math.cos(a) * L, r = L * 0.28;
      const glow = g.createRadialGradient(bx, by, 0, bx, by, r * 9); glow.addColorStop(0, '#ffe9a066'); glow.addColorStop(1, '#ffe9a000');
      g.fillStyle = glow; g.beginPath(); g.arc(bx, by, r * 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2b2118'; g.lineWidth = Math.max(1, r * 0.25); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(bx, by + r * 0.6, r, 0, Math.PI * 2); g.fill(); g.stroke();
      // music notes floating up from the stage
      for (let i = 0; i < 4; i++) {
        const u = ((t * 0.35 + i * 0.25) % 1), nx = f.x(0.4 + i * 0.07 + Math.sin(t + i) * 0.01), ny = f.y(0.45 - u * 0.2), sz = (f.y(0.03) - f.y(0)) * (1 - u * 0.4);
        g.globalAlpha = Math.sin(u * Math.PI) * 0.9; label(g, i % 2 ? '♪' : '♫', nx, ny, sz, i % 2 ? '#ffd23f' : '#c58bff', '700'); g.globalAlpha = 1;
      }
    },
  },
  bici: {
    src: 'bici-fons.webp',
    vp: [0.502, 0.479],
    people: [
      { sprite: 'bici-2', who: 'Pere3', x: 0.3, y: 0.61, h: 0.085, anim: 'ride', phase: 0.3, clipFace: true },
      { sprite: 'bici-4', who: 'Aniol', x: 0.7, y: 0.61, h: 0.085, anim: 'ride', phase: 0.7, clipFace: true },
      { sprite: 'bici-1', who: 'Granate', x: 0.235, y: 0.77, h: 0.15, anim: 'ride', clipFace: true },
      { sprite: 'bici-3', who: 'DjNovita', x: 0.765, y: 0.765, h: 0.148, anim: 'ride', phase: 0.5, clipFace: true },
    ],
    draw(g, f, _faces, t) {
      // clouds drifting and a bird
      for (let i = 0; i < 3; i++) {
        const u = ((t * 0.012 + i * 0.37) % 1.3) - 0.15, cx = f.x(u), cy = f.y(0.12 + i * 0.07), r = (f.y(0.035) - f.y(0));
        g.fillStyle = '#ffffffd9';
        for (const [dx, dy, k] of [[0, 0, 1], [r * 1.1, r * 0.2, 0.8], [-r * 1.1, r * 0.25, 0.75], [r * 0.4, -r * 0.45, 0.8]]) { g.beginPath(); g.arc(cx + dx, cy + dy, r * k, 0, Math.PI * 2); g.fill(); }
      }
      const bx = f.x(((t * 0.05) % 1.2) - 0.1), by = f.y(0.22 + Math.sin(t * 0.7) * 0.01), w = (f.x(0.02) - f.x(0)), fl = Math.sin(t * 9) * w * 0.5;
      g.strokeStyle = '#2b2118'; g.lineWidth = Math.max(1, w * 0.18); g.beginPath(); g.moveTo(bx - w, by - fl); g.quadraticCurveTo(bx - w * 0.4, by - w * 0.3, bx, by); g.quadraticCurveTo(bx + w * 0.4, by - w * 0.3, bx + w, by - fl); g.stroke();
      // banner of the finish arch
      // banner on the gantry (white box ≈ x 0.43–0.572, y 0.406–0.429) and the label on the inflatable arch
      fit(g, 'SÓC EXDROGADICTE', f.x(0.501), f.y(0.4175), (f.x(0.568) - f.x(0.434)) * 0.94, (f.y(0.428) - f.y(0.407)) * 0.75, '#c8212b', '900');
      fit(g, 'META', f.x(0.494), f.y(0.4645), (f.x(0.525) - f.x(0.463)) * 0.85, (f.y(0.469) - f.y(0.46)) * 0.85, '#c8212b', '900');
    },
  },
};

// ───── people ─────
const loadSprite = (name: string) => load(name + '.webp');
const initials = (s: string) => s.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || s.slice(0, 2).toUpperCase();
function drawPerson(g: G, f: Fit, p: Person, faces: SceneFace[], t: number) {
  const im = loadSprite(p.sprite);
  if (!im) return;
  const m = META[p.sprite] as { aspect: number; head: { cx: number; cy: number; rx: number; ry: number }; wheels?: { cx: number; cy: number; r: number }[] };
  const H = (f.y(p.y) - f.y(p.y - p.h)), W = H * m.aspect, x0 = f.x(p.x) - W / 2, y0 = f.y(p.y) - H, ph = (p.phase ?? 0) * Math.PI * 2;
  g.save();
  // animation: transform around the feet
  const fx = f.x(p.x), fy = f.y(p.y);
  if (p.anim === 'sway') { g.translate(fx, fy); g.rotate(Math.sin(t * 3.2 + ph) * 0.05); g.translate(-fx, -fy); }
  if (p.anim === 'bang') { g.translate(0, Math.abs(Math.sin(t * 4 + ph)) * H * -0.02); }
  if (p.anim === 'bob' || p.anim === 'type') { g.translate(0, Math.sin(t * 2.2 + ph) * H * 0.006); }
  if (p.anim === 'drum') { g.translate(0, Math.abs(Math.sin(t * 6 + ph)) * H * -0.015); }
  if (p.anim === 'ride') { g.translate(Math.sin(t * 0.8 + ph) * W * 0.04, Math.abs(Math.sin(t * 7 + ph)) * H * -0.012); }
  // shadow
  g.fillStyle = '#0000003a'; g.beginPath(); g.ellipse(fx, fy - H * 0.01, W * 0.42, H * 0.035, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(im, x0, y0, W, H);
  // spinning spokes on the solid wheels
  for (const w of m.wheels ?? []) {
    const cx = x0 + w.cx * W, cy = y0 + w.cy * H, r = w.r * W * 0.92, a0 = t * 9 * (m.head.cx > 0.5 ? 1 : -1);
    g.strokeStyle = '#2f2f36aa'; g.lineWidth = Math.max(0.6, r * 0.035);
    for (let k = 0; k < 8; k++) { const a = a0 + (k * Math.PI) / 8; g.beginPath(); g.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); }
  }
  // drumsticks in the raised fists
  if (p.anim === 'drum') {
    for (const [sx, dir] of [[0.08, -1], [0.92, 1]] as const) {
      const hx = x0 + sx * W, hy = y0 + 0.07 * H, a = -Math.PI / 2 + dir * (0.5 + Math.sin(t * 12 + (dir > 0 ? 1.5 : 0)) * 0.45), L = H * 0.22;
      g.strokeStyle = '#e9c98f'; g.lineWidth = Math.max(1.2, H * 0.014); g.lineCap = 'round';
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * L, hy + Math.sin(a) * L); g.stroke();
    }
  }
  // face
  const hx = x0 + m.head.cx * W, hy = y0 + m.head.cy * H, rx = m.head.rx * W, ry = m.head.ry * H, r = Math.max(rx, ry);
  const face = faces.find((x) => x.nickname.toLowerCase() === p.who.toLowerCase())?.img;
  // side-view riders (bigHead): a big front-facing face over the helmet, caricature style, so it reads at small sizes
  const big = !!p.clipFace, fr = big ? ry * 1.75 : r;
  if (face && face.complete && face.naturalWidth > 0) {
    const fh = big ? ry * 3.6 : ry * 2.5, fw = fh * (face.naturalWidth / face.naturalHeight);
    g.drawImage(face, hx - fw / 2, hy - fh * (big ? 0.6 : 0.52), fw, fh);
  } else {
    g.fillStyle = '#c58bff'; g.beginPath(); g.ellipse(hx, hy - (big ? ry * 0.3 : 0), big ? fr : rx * 1.02, big ? fr : ry * 1.02, 0, 0, Math.PI * 2); g.fill();
    label(g, initials(p.who), hx, hy - (big ? ry * 0.3 : 0) + ry * 0.05, fr * 0.85, '#1d1a26', '800');
  }
  g.restore();
}

/** Draws the illustrated background of a scene; false if it has none (yet). hy = canvas y of the horizon. */
export function drawArtBackground(g: G, w: number, h: number, scene: PaperScene, P: Proj, faces: SceneFace[], t: number): boolean {
  const def = ART[scene];
  if (!def) return false;
  const im = load(def.src);
  if (!im) return false;
  const W = im.naturalWidth, H = im.naturalHeight, [vx, vy] = def.vp, hy = P(0, 1.5, 5).y, cx = w / 2;
  // smallest scale that puts the vanishing point at (cx, hy) and still covers the whole canvas
  const s = Math.max(cx / (vx * W), cx / ((1 - vx) * W), hy / (vy * H), (h - hy) / ((1 - vy) * H));
  const ox = cx - vx * W * s, oy = hy - vy * H * s;
  g.drawImage(im, ox, oy, W * s, H * s);
  const f: Fit = { x: (fx) => ox + fx * W * s, y: (fy) => oy + fy * H * s, s, W, H };
  g.save(); def.draw?.(g, f, faces, t); g.restore();
  for (const p of [...(def.people ?? [])].sort((a, b) => a.y - b.y)) drawPerson(g, f, p, faces, t);
  for (const poly of def.front ?? []) { // background parts that stand in front of the people
    g.save(); g.beginPath(); poly.forEach(([px, py], i) => (i ? g.lineTo(f.x(px), f.y(py)) : g.moveTo(f.x(px), f.y(py)))); g.closePath(); g.clip();
    g.drawImage(im, ox, oy, W * s, H * s); g.restore();
  }
  if (def.top) { g.save(); def.top(g, f); g.restore(); }
  return true;
}

/** Preload the illustrated backgrounds (call when the game opens). */
export function preloadArt() {
  for (const d of Object.values(ART)) if (d) { load(d.src); for (const p of d.people ?? []) loadSprite(p.sprite); }
  for (const sc of ['banc', 'assaig', 'bici']) load(`bola-${sc}.webp`);
  load('ventilador-aspes.webp'); load('ventilador-cos.webp');
}

/** The thrown ball of a scene (illustrated), or null while it loads. */
export const ballImage = (scene: PaperScene) => load(`bola-${scene}.webp`);
/** Illustrated fan blades (rotated by the game), or null while loading. */
export const fanBlades = () => load('ventilador-aspes.webp');
export const fanBody = () => load('ventilador-cos.webp');
