// Checks the game's audio under the iPhone rules, in Chrome: sound may only be unlocked synchronously inside a TAP
// (click, or touchend with no finger movement); pointerdown, touchstart and the end of a swipe don't count.
// It can't test the silent switch or real iOS bugs — only that every sound has a tap that unlocks it.
//   npm i --no-save playwright-core && npx vite build && npx vite preview --port 4173 &   (demo build: no VITE_ vars)
//   node scripts/ios-audio-check.mjs [http://localhost:4173]
import { chromium } from 'playwright-core';

const URL0 = process.argv[2] || 'http://localhost:4173';
const SHIM = () => {
  let inTap = false, moved = false, sx = 0, sy = 0;
  addEventListener('touchstart', (e) => { moved = false; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, true);
  addEventListener('touchmove', (e) => { if (Math.hypot(e.touches[0].clientX - sx, e.touches[0].clientY - sy) > 8) moved = true; }, true);
  for (const ev of ['touchend', 'click']) {
    addEventListener(ev, () => { if (ev === 'click' || !moved) { inTap = true; setTimeout(() => { inTap = false; }, 0); } }, true);
    addEventListener(ev, () => { inTap = false; }, false);
  }
  const Real = window.AudioContext, realResume = Real.prototype.resume, unlocked = new WeakSet();
  window.__ac = []; window.__loops = 0;
  class AC extends Real { constructor(...a) { super(...a); window.__ac.push(this); this.__an = this.createAnalyser(); if (!inTap) Real.prototype.suspend.call(this); } }
  AC.prototype.resume = function () { if (inTap || unlocked.has(this)) { unlocked.add(this); return realResume.call(this); } return new Promise(() => {}); };
  window.__relock = (c) => { unlocked.delete(c); return Real.prototype.suspend.call(c); }; // like coming back from another app
  window.AudioContext = AC; window.webkitAudioContext = AC;
  const conn = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dst, ...r) { if (dst === this.context.destination && this.context.__an) conn.call(this, this.context.__an); return conn.call(this, dst, ...r); };
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) window.__loops++; return st.apply(this, a); };
};
const rms = (p) => p.evaluate(() => { const c = window.__ac[window.__ac.length - 1]; if (!c || c.state !== 'running') return 0; const f = new Float32Array(c.__an.fftSize); c.__an.getFloatTimeDomainData(f); return Math.sqrt(f.reduce((s, v) => s + v * v, 0) / f.length); });
const state = (p) => p.evaluate(() => ({ ctx: window.__ac.map((c) => c.state), loops: window.__loops }));
async function swipe(p) {
  const box = await p.locator('canvas.tv-paper').boundingBox(), cdp = await p.context().newCDPSession(p);
  const x = box.x + box.width / 2, y0 = box.y + box.height * 0.85, y1 = box.y + box.height * 0.45;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * k) / 8 }] }); await p.waitForTimeout(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(3500);
}
async function login(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); await p.addInitScript(SHIM);
  await p.goto(URL0 + '/#/formatgets'); await p.waitForTimeout(1000);
  await p.getByText('Escarpa', { exact: true }).tap(); await p.waitForTimeout(500);
  const ins = p.locator('input'); for (let k = 0; k < await ins.count(); k++) await ins.nth(k).fill('1234');
  await p.getByText('Som-hi', { exact: true }).tap(); await p.waitForTimeout(1200);
  return p;
}
let bad = 0;
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) bad++; };

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  for (const btn of ['Jugar la partida', 'Entrenar']) { // La paperera: music must start from the intro button's tap
    const p = await login(b);
    await p.evaluate(() => { location.hash = '#/formatgets'; }); await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Directe a La paperera')).click()); await p.waitForTimeout(1500);
    await p.getByText(btn).tap(); await p.waitForTimeout(3000);
    let s = await state(p);
    check(s.ctx[0] === 'running' && s.loops === 1 && (await rms(p)) > 0.005, `Paperera · «${btn}»: la música sona sense cap més toc`);
    check((await p.locator('.tv-paper-sound').count()) === 0, `Paperera · «${btn}»: no surt el botó d'activar la música`);
    await p.evaluate(() => window.__relock(window.__ac[0])); await p.waitForTimeout(900);
    await swipe(p);
    s = await state(p);
    check(s.ctx[0] === 'suspended' && (await p.locator('.tv-paper-sound').count()) === 1, `Paperera · «${btn}»: amb el so bloquejat, un swipe no el desbloqueja i surt el botó`);
    await p.locator('.tv-paper-sound').tap(); await p.waitForTimeout(1500);
    check((await state(p)).ctx[0] === 'running' && (await rms(p)) > 0.005 && (await p.locator('.tv-paper-sound').count()) === 0, `Paperera · «${btn}»: el toc al botó torna la música`);
    await p.context().close();
  }
  { // Ritme: the 4 reference clicks must sound from the «Escolta el ritme» tap
    const p = await login(b);
    await p.evaluate(() => { location.hash = '#/formatgets/entrena/tempo'; }); await p.waitForTimeout(1200);
    await p.getByText('Escolta el ritme').tap();
    let max = 0; for (let k = 0; k < 130; k++) { await p.waitForTimeout(30); max = Math.max(max, await rms(p)); }
    check(max > 0.02 && (await p.locator('.tv-lost').count()) === 0, 'Ritme: sonen els clics de referència');
    await p.context().close();
  }
} finally { await b.close(); }
console.log(bad ? `\n${bad} comprovacions fallades` : '\nTot bé');
process.exit(bad ? 1 : 0);
