// Illustrated backgrounds for «La paperera» (images generated with Gemini, in public/art/). The image is scaled and
// cropped so that its vanishing point lands on the game camera's (centre, horizon), so the bin and the ball sit on its
// floor. Small animated details (clock hands, flickering light, texts the AI can't write, people) are drawn on top.
// If a scene has no image yet (or it hasn't loaded), drawArtBackground returns false and the vector scene is used.
import type { PaperScene, SceneFace } from './paperScenes';

type G = CanvasRenderingContext2D;
type Proj = (x: number, y: number, z: number) => { x: number; y: number; k: number };
/** Maps image fractions (0–1) to canvas px; s = image px → canvas px. */
interface Fit { x: (fx: number) => number; y: (fy: number) => number; s: number; W: number; H: number }

interface ArtDef {
  src: string;
  /** Vanishing point of the image, as fractions of its width/height. */
  vp: [number, number];
  draw?: (g: G, f: Fit, faces: SceneFace[], t: number) => void;
}

const img = new Map<string, HTMLImageElement>();
function load(src: string): HTMLImageElement | null {
  let i = img.get(src);
  if (!i) { i = new Image(); i.decoding = 'async'; i.src = `${import.meta.env.BASE_URL}art/${src}`; img.set(src, i); }
  return i.complete && i.naturalWidth > 0 ? i : null;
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
    draw(g, f, _faces, t) {
      // one fluorescent tube flickers now and then
      const fl = (t % 9) < 0.5 && Math.sin(t * 60) > 0;
      if (fl) { g.fillStyle = '#00000059'; g.fillRect(f.x(0.472), f.y(0.03), f.x(0.53) - f.x(0.472), f.y(0.146) - f.y(0.03)); }
      // big sign above the counter
      label(g, 'BANC', f.x(0.487), f.y(0.313), (f.y(0.326) - f.y(0.3)) * 1.25, '#2a5a3a', '900');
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
      const ph = f.y(0.633) - f.y(0.617);
      label(g, 'SR. MONKI', f.x(0.196), f.y(0.621), ph * 0.55, '#3a2a10');
      label(g, 'Subdirector', f.x(0.196), f.y(0.631), ph * 0.32, '#3a2a10', '600');
      // the poster on the left wall
      const pw = f.x(0.115) - f.x(0.035);
      label(g, '0,01%', f.x(0.074), f.y(0.35), pw * 0.32, '#b8323a', '900');
      label(g, "D'INTERÈS", f.x(0.074), f.y(0.385), pw * 0.17, '#3a2a10', '800');
      label(g, '(no et queixis)', f.x(0.074), f.y(0.41), pw * 0.12, '#3a2a10', '600');
    },
  },
};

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
  return true;
}

/** Preload the illustrated backgrounds (call when the game opens). */
export function preloadArt() { for (const d of Object.values(ART)) if (d) load(d.src); }
