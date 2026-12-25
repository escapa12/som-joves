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
const loud = async (p) => { let m = 0; for (let k = 0; k < 20; k++) { m = Math.max(m, await rms(p)); await p.waitForTimeout(60); } return m; };
const state = (p) => p.evaluate(() => ({ ctx: window.__ac.map((c) => c.state), loops: window.__loops }));
async function swipe(p) {
  const box = await p.locator('canvas.tv-paper').boundingBox(), cdp = await p.context().newCDPSession(p);
  const x = box.x + box.width / 2, y0 = box.y + box.height * 0.85, y1 = box.y + box.height * 0.45;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * k) / 8 }] }); await p.waitForTimeout(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(3500);
}
async function login(b, today = false) { // the old games on a fixed ordinary day: on a real Superdiumenge the demo changes
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); await p.addInitScript(SHIM);
  if (!today) await p.addInitScript(() => { const off = new Date('2026-12-22T12:00:00Z').getTime() - Date.now(), D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off); } static now() { return D.now() + off; } }; });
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
  { // SuperNadal, start to finish: each game's own track must start from its button's tap
    const p = await login(b, true), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
    const track = () => p.evaluate(() => (window.__now ?? []).map((x) => Math.round(x)));
    await p.evaluate(() => { const st = AudioBufferSourceNode.prototype.start, sp = AudioBufferSourceNode.prototype.stop; window.__now = []; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) { this.__d = this.loopEnd - this.loopStart; window.__now.push(this.__d); } return st.apply(this, a); }; AudioBufferSourceNode.prototype.stop = function (...a) { if (this.loop) window.__now = window.__now.filter((x) => x !== this.__d); return sp.apply(this, a); }; });
    await p.evaluate(() => { location.hash = '#/formatgets'; }); await p.waitForTimeout(1000);
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Començar el SuperNadal')).click()); await p.waitForTimeout(1500);
    await shot('0'); await p.evaluate(() => { location.hash = '#/formatgets/jugar'; }); await p.waitForTimeout(1200); await shot('1');
    await p.getByText('Comença', { exact: true }).tap(); await p.waitForTimeout(2500); await shot('2');
    check((await track()).join() === '34' && (await loud(p)) > 0.005, 'Milionari: sona la sintonia');
    for (let k = 0; k < 15 && !(await p.getByText('Següent prova: La mida importa').count()); k++) {
      await p.locator('.mil-opts button:not([disabled])').first().tap(); await p.getByText('resposta definitiva').first().tap(); await p.waitForTimeout(2100);
      const go = p.locator('button', { hasText: `Pregunta ${k + 2}, per` }); if (await go.count()) { await go.tap(); await p.waitForTimeout(400); }
    }
    await p.waitForTimeout(900); await shot('3'); check((await track()).length === 0, 'Milionari: la música para en acabar');
    await p.getByText('Següent prova: La mida importa').tap(); await p.waitForTimeout(900); await shot('4');
    await p.getByText('Jugar la partida').tap(); await p.waitForTimeout(2500);
    check((await track()).join() === '32' && (await loud(p)) > 0.005, 'La mida importa: sona «Qui la té més gran?»');
    for (let k = 0; k < 12; k++) {
      await p.getByText('Bloquejar').tap(); await p.waitForTimeout(1300); await shot('m' + (k + 1));
      if (k === 6) check((await track()).join() === '32', 'La mida importa: la música no es talla entre comparacions');
      await p.locator('.tv-result button').tap(); await p.waitForTimeout(500);
    }
    await p.waitForTimeout(900); await shot('5'); check((await track()).length === 0 && !errs.length, 'SuperNadal: partida sencera sense errors ' + errs.join(' '));
    const btn = p.locator('button', { hasText: 'del milionari (no compta)' }), pts = () => p.evaluate(() => [...document.querySelectorAll('.tv-pts')].map((x) => x.textContent).join());
    if (await btn.count()) { // the questions left, from the results
      const t = await btn.textContent(), left = Number(t.match(/les (\d+)/)?.[1] ?? 1), before = await pts();
      await btn.tap(); await p.waitForTimeout(500);
      await p.locator('.mil-opts button').first().tap(); await p.waitForTimeout(500); await shot('6'); await p.getByText('Deixar-ho').tap(); await p.waitForTimeout(600);
      check((await btn.textContent()).includes(left === 2 ? 'la que et queda' : `les ${left - 1} que`), 'Resultats: en queda una menys');
      await btn.tap(); await p.waitForTimeout(500);
      for (let k = 1; k < left; k++) { await p.locator('.mil-opts button').first().tap(); await p.waitForTimeout(300); await p.locator('button.primary').tap(); await p.waitForTimeout(300); }
      await p.getByText('Tornar', { exact: true }).tap(); await p.waitForTimeout(600);
      check((await btn.count()) === 0 && (await pts()) === before && !errs.length, 'Resultats: sense preguntes pendents, sense botó i amb els mateixos punts ' + errs.join(' '));
    } else check(false, 'Resultats: falta el botó de les preguntes pendents');
    await p.context().close();
  }
} finally { await b.close(); }
console.log(bad ? `\n${bad} comprovacions fallades` : '\nTot bé');
process.exit(bad ? 1 : 0);
