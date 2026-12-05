// Gauntlet harness for games/pinball.html. Load in the page: await import('/tools/gauntlet.js?'+Date.now())
// Drives the game's own update()/draw() at 60 fps with seeded randomness and checks invariants every physics step.
/* global SIM_SPEED, update, draw, step, start, launch, state, ball, FL, BUMP, TG, SLINGS, walls, DZ, ARC, H, BR, HZ, T, inPlay, score, parts, floats, mult, ballNo, PL, capT, rng */
export function run({ seeds = 4, minutes = 5, mode = 'player', drawEvery = 20 } = {}) {
  const origRandom = Math.random, bestKey = 'pb-best', origBest = localStorage.getItem(bestKey); // bots must not touch the player's best
  const report = { issues: {}, games: [], callouts: 0, maxParts: 0, maxFloats: 0, simMin: 0 };
  const issue = (k, d) => { const a = report.issues[k] || (report.issues[k] = { n: 0, ex: [] }); a.n++; if (a.ex.length < 4) a.ex.push(d); };
  const pop = document.getElementById('pop'); const obs = new MutationObserver(() => report.callouts++); obs.observe(pop, { attributes: true });
  muted = true; // eslint-disable-line no-undef -- page-global let
  const insideTri = ([a, b, c]) => { const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]); const q = [ball.x, ball.y]; const d1 = s(q, a, b), d2 = s(q, b, c), d3 = s(q, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  const segDist = (w) => { const abx = w.bx - w.ax, aby = w.by - w.ay, l2 = abx * abx + aby * aby; let t = l2 ? ((ball.x - w.ax) * abx + (ball.y - w.ay) * aby) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(ball.x - w.ax - abx * t, ball.y - w.ay - aby * t); };
  let stillT = 0, noFlipT = 0, capStart = -1, drainStart = -1, lastScore = 0, gameStart = 0, playT = 0;
  const pos = () => ({ x: +ball.x.toFixed(1), y: +ball.y.toFixed(1), vx: ball.vx | 0, vy: ball.vy | 0, st: state, T: +T.toFixed(2) });
  const checkStep = () => {
    if (state !== 'play') return;
    const x = ball.x, y = ball.y;
    if (!isFinite(x + y + ball.vx + ball.vy)) issue('NaN', pos());
    if (x < 14 || x > 386) issue('escape-side', pos());
    else if (y < ARC.cy && Math.hypot(x - ARC.cx, y - ARC.cy) > ARC.r) issue('escape-arch', pos());
    if (inPlay && x > 357 && y > 335 && y < H) issue('in-shooter-after-play', pos());
    if (SLINGS.some((s) => insideTri(s.p))) issue('inside-sling', pos());
    if (BUMP.some((m) => Math.hypot(x - m.x, y - m.y) < m.R)) issue('inside-bumper', pos());
    for (const t of TG) if (!t.down && Math.abs(x - t.x) < t.hw && Math.abs(y - t.y) < 4) issue('inside-target', pos());
    for (const w of walls) if (!w.oneway && segDist(w) < w.r + BR - 3) { issue('deep-wall-penetration', { ...pos(), wall: [w.ax | 0, w.ay | 0, w.bx | 0, w.by | 0] }); break; }
    for (const f of FL) { const c = Math.cos(f.a), s = Math.sin(f.a); const t = Math.max(0, Math.min(1, ((x - f.x) * c + (y - f.y) * s) / f.len)); if (Math.hypot(x - f.x - c * f.len * t, y - f.y - s * f.len * t) < f.rb + (f.rt - f.rb) * t) issue('inside-flipper', pos()); }
  };
  const bot = () => {
    if (state === 'plunge' && Math.random() < .02) launch(.5 + Math.random() * .5);
    for (const f of FL) {
      if (mode === 'mash') { if (Math.random() < .01) f.on = !f.on; continue; }
      const c = Math.cos(f.rest), s = Math.sin(f.rest), t = ((ball.x - f.x) * c + (ball.y - f.y) * s) / f.len, d = Math.abs(-(ball.x - f.x) * s + (ball.y - f.y) * c);
      if (!f.on && T > (f.cd || 0) && t > .3 + Math.random() * .4 && t < 1.05 && d < 28 && ball.vy > -30) { f.on = true; f.off = T + .18; f.cd = T + .45; }
      if (f.on && T > f.off) f.on = false;
    }
  };
  const origStep = window.step; window.step = () => { origStep(); checkStep(); }; // per-physics-step checks
  try {
    for (let sd = 1; sd <= seeds; sd++) {
      Math.random = rng(1000 + sd);
      start(); gameStart = T; lastScore = 0;
      const frames = minutes * 60 * 60;
      for (let fr = 0; fr < frames; fr++) {
        bot();
        const st0 = state;
        try { update(1 / 60); } catch (e) { issue('update-throw', String(e.stack || e).slice(0, 300)); }
        if (fr % drawEvery === 0) { try { draw(); } catch (e) { issue('draw-throw', String(e.stack || e).slice(0, 300)); } }
        // stuck / loops
        const sp = Math.hypot(ball.vx, ball.vy);
        const cradled = FL.some((f) => f.on && Math.hypot(ball.x - f.x, ball.y - f.y) < f.len + 15);
        if (state === 'play' && sp < 8 && !cradled) { stillT += 1 / 60; if (stillT > 2) { issue('stuck>2s', pos()); stillT = -999; } } else if (sp >= 8) stillT = 0;
        if (state === 'play' && ball.y < 600) { noFlipT += 1 / 60; if (noFlipT > 45) { issue('no-flipper-45s', pos()); noFlipT = -999; } } else noFlipT = 0;
        if (state === 'play') playT += 1 / 60;
        if (state === 'capture') { if (capStart < 0) capStart = fr; if (fr - capStart > 90 / SIM_SPEED) issue('capture>1.5s', pos()); } else capStart = -1;
        if (state === 'drain') { if (drainStart < 0) drainStart = fr; if (fr - drainStart > 170) issue('drain>2.8s', pos()); } else drainStart = -1; // 170 frames: a new best holds the drain 2.6 s for the fireworks finale
        if (state === 'plunge' && (Math.abs(ball.x - 371) > .1 || ball.y < 690)) issue('plunge-ball-misplaced', pos());
        if (score < lastScore || score !== Math.round(score)) issue('score-bad', { score, lastScore }); lastScore = score;
        if (ballNo > 4) issue('ballNo>4', { ballNo });
        report.maxParts = Math.max(report.maxParts, parts.length); report.maxFloats = Math.max(report.maxFloats, floats.length);
        if (state === 'over') { report.games.push({ score, secs: +(T - gameStart).toFixed(0), playSecs: +playT.toFixed(0) }); playT = 0; start(); gameStart = T; lastScore = 0; }
        if (st0 !== state && state === 'play') stillT = 0;
      }
      report.simMin += minutes;
    }
  } finally {
    Math.random = origRandom; window.step = origStep;
    if (origBest === null) localStorage.removeItem(bestKey); else localStorage.setItem(bestKey, origBest); report.callouts += obs.takeRecords().length; obs.disconnect(); }
  report.callsPerMin = +(report.callouts / report.simMin).toFixed(1);
  return report;
}
