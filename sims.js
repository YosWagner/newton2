/* ===========================================================
   סימולציות – החוק השני של ניוטון
   כל סימולציה: Sims.open(type, preset, hostElement)
   =========================================================== */
const Sims = (() => {
  const G = 10;
  const C = { F: '#d62828', f: '#f77f00', mg: '#6a4c93', N: '#2a9d8f', T: '#8d6e63', v: '#1d4ed8', a: '#0f766e', res: '#9d4edd', grid: '#e5e7eb', axis: '#374151' };
  const fmt = (x, d = 2) => (Math.abs(x) < 1e-9 ? 0 : x).toFixed(d).replace(/\.?0+$/, '') || '0';
  const sgn = x => (x > 0 ? 1 : x < 0 ? -1 : 0);

  /* ---------- עזרי ציור ---------- */
  function setupCanvas(cv, W, H) {
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px';
    cv.style.aspectRatio = `${W} / ${H}`;
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.direction = 'ltr'; ctx.W = W; ctx.H = H; return ctx;
  }
  function arrow(ctx, x1, y1, x2, y2, color, label, w = 3, dash = false) {
    const len = Math.hypot(x2 - x1, y2 - y1); if (len < 2) return;
    const a = Math.atan2(y2 - y1, x2 - x1), h = Math.min(11, len * 0.5);
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = w;
    if (dash) ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - h * 0.7 * Math.cos(a), y2 - h * 0.7 * Math.sin(a)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - h * Math.cos(a - 0.42), y2 - h * Math.sin(a - 0.42));
    ctx.lineTo(x2 - h * Math.cos(a + 0.42), y2 - h * Math.sin(a + 0.42)); ctx.closePath(); ctx.fill();
    if (label) { ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x2 + 14 * Math.cos(a), y2 + 14 * Math.sin(a) + 4); }
    ctx.restore();
  }
  function rbox(ctx, x, y, w, h, fill, label, stroke = '#7a4b00') {
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, 6) : ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    if (label) { ctx.fillStyle = '#222'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h / 2 + 5); }
    ctx.restore();
  }
  function niceStep(range, n = 6) {
    const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / p;
    return (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * p;
  }
  /* גרף מתעדכן: panels = [{key,label,unit,color}] , data = [{t,...}] */
  function plotPanels(ctx, panels, data, tNow, fixed = {}) {
    const W = ctx.W, H = ctx.H, n = panels.length, pw = W / n;
    ctx.clearRect(0, 0, W, H);
    panels.forEach((p, i) => {
      const x0 = i * pw + 42, x1 = (i + 1) * pw - 10, y0 = H - 26, y1 = 18;
      const tMax = fixed.tMax || Math.max(1, ...data.map(d => d.t));
      let ys = data.map(d => d[p.key]);
      let lo = fixed[p.key] ? fixed[p.key][0] : Math.min(0, ...ys), hi = fixed[p.key] ? fixed[p.key][1] : Math.max(0, ...ys);
      if (hi - lo < 0.05) { const c = (hi + lo) / 2; hi = c + 1; lo = c - 1; }
      const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      const X = t => x0 + (t / tMax) * (x1 - x0), Y = y => y0 - ((y - lo) / (hi - lo)) * (y0 - y1);
      // grid
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.font = '10px system-ui'; ctx.fillStyle = '#6b7280'; ctx.textAlign = 'right';
      const ys_ = niceStep(hi - lo, 4);
      for (let v = Math.ceil(lo / ys_) * ys_; v <= hi; v += ys_) { ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x1, Y(v)); ctx.stroke(); ctx.fillText(fmt(v, 2), x0 - 4, Y(v) + 3); }
      ctx.textAlign = 'center';
      const ts = niceStep(tMax, 5);
      for (let t = 0; t <= tMax + 1e-9; t += ts) { ctx.beginPath(); ctx.moveTo(X(t), y0); ctx.lineTo(X(t), y1); ctx.stroke(); ctx.fillText(fmt(t, 2), X(t), y0 + 12); }
      // axes
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      if (lo < 0 && hi > 0) { ctx.beginPath(); ctx.moveTo(x0, Y(0)); ctx.lineTo(x1, Y(0)); ctx.stroke(); }
      ctx.fillStyle = '#111'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'left';
      ctx.fillText(`${p.label} (${p.unit})`, x0 + 4, y1 - 4);
      ctx.textAlign = 'right'; ctx.font = '10px system-ui'; ctx.fillText('t (s)', x1, y0 + 22);
      // curve
      ctx.strokeStyle = p.color; ctx.lineWidth = 2.2; ctx.beginPath();
      let started = false;
      for (const d of data) { if (d.t > tNow + 1e-9) break; const px = X(d.t), py = Y(d[p.key]); started ? ctx.lineTo(px, py) : ctx.moveTo(px, py); started = true; }
      ctx.stroke();
      const cur = data.filter(d => d.t <= tNow + 1e-9).pop();
      if (cur) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(X(cur.t), Y(cur[p.key]), 4, 0, 7); ctx.fill(); }
    });
  }

  /* ---------- בניית ממשק משותף ---------- */
  function shell(host, title, controlsSpec, opts = {}) {
    host.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'sim';
    wrap.innerHTML = `
      <div class="sim-stage"><canvas class="sim-main"></canvas></div>
      <div class="sim-readout"></div>
      <div class="sim-controls"></div>
      ${opts.noPlay ? '' : `<div class="sim-buttons">
        <button class="btn sim-play">▶ הפעלה</button>
        <button class="btn ghost sim-reset">↺ איפוס</button>
        <label class="sim-slow"><input type="checkbox"> הילוך איטי</label>
        ${opts.extraButtons || ''}
      </div>`}
      ${opts.noGraph ? '' : '<div class="sim-graph"><canvas class="sim-plot"></canvas></div>'}
      ${opts.note ? `<div class="sim-note">${opts.note}</div>` : ''}`;
    host.appendChild(wrap);
    const ctrl = wrap.querySelector('.sim-controls'), vals = {};
    controlsSpec.forEach(c => {
      if (c.type === 'spacer') { ctrl.appendChild(document.createElement('div')); return; }
      const id = 'c' + Math.random().toString(36).slice(2, 8);
      const row = document.createElement('div'); row.className = 'sim-ctrl';
      if (c.type === 'select') {
        row.innerHTML = `<label for="${id}">${c.label}</label><select id="${id}">${c.options.map(o => `<option value="${o[0]}" ${o[0] == c.value ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`;
      } else {
        row.innerHTML = `<label for="${id}">${c.label}</label>
           <input type="range" dir="ltr" id="${id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.value}">
          <input type="number" class="num" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.value}" dir="ltr"><span class="unit" dir="ltr">${c.unit || ''}</span>`;
      }
      ctrl.appendChild(row);
      vals[c.key] = Number(c.value);
      const inputs = row.querySelectorAll('input,select');
      inputs.forEach(inp => inp.addEventListener('input', () => {
        const v = c.type === 'select' ? inp.value : Number(inp.value);
        inputs.forEach(o => { if (o !== inp) o.value = v; });
        vals[c.key] = c.type === 'select' ? v : v; opts.onChange && opts.onChange(c.key);
      }));
      if (c.type === 'select') vals[c.key] = c.value;
    });
    return {
      wrap, vals,
      main: wrap.querySelector('.sim-main'), plot: wrap.querySelector('.sim-plot'),
      readout: wrap.querySelector('.sim-readout'),
      play: wrap.querySelector('.sim-play'), reset: wrap.querySelector('.sim-reset'),
      slow: wrap.querySelector('.sim-slow input')
    };
  }

  /* מנוע הרצה כללי לסימולציות עם מסלול מחושב מראש */
  function runner(ui, { compute, drawScene, panels, fixedFn, readout }) {
    let traj = [], t = 0, running = false, raf = null, last = 0;
    const mctx = setupCanvas(ui.main, 640, 230);
    const pctx = ui.plot ? setupCanvas(ui.plot, 640, 170) : null;
    function rebuild() { traj = compute(ui.vals); t = 0; stop(); render(); }
    function stateAt(time) {
      let i = Math.min(traj.length - 1, Math.max(0, Math.round(time / (traj[1] ? traj[1].t - traj[0].t : 1))));
      return traj[i];
    }
    function render() {
      const s = stateAt(t); drawScene(mctx, s, traj, ui.vals);
      if (pctx) plotPanels(pctx, panels, traj, t, fixedFn ? fixedFn(traj) : { tMax: traj[traj.length - 1].t });
      ui.readout.innerHTML = readout(s, ui.vals);
    }
    function frame(ts) {
      const dt = Math.min(0.05, (ts - last) / 1000) * (ui.slow && ui.slow.checked ? 0.25 : 1); last = ts;
      t += dt; const tEnd = traj[traj.length - 1].t;
      if (t >= tEnd) { t = tEnd; render(); stop(); return; }
      render(); raf = requestAnimationFrame(frame);
    }
    function start() { if (t >= traj[traj.length - 1].t) t = 0; running = true; ui.play.textContent = '⏸ עצירה'; last = performance.now(); raf = requestAnimationFrame(frame); }
    function stop() { running = false; cancelAnimationFrame(raf); if (ui.play) ui.play.textContent = '▶ הפעלה'; }
    ui.play && ui.play.addEventListener('click', () => running ? stop() : start());
    ui.reset && ui.reset.addEventListener('click', () => { stop(); t = 0; render(); });
    return { rebuild, render, destroy: stop };
  }

  /* ===================== 1. גוף על משטח אופקי ===================== */
  function block(host, p) {
    const spec = [
      { key: 'm', label: 'מסה', min: 0.1, max: 10, step: 0.1, value: p.m ?? 2, unit: 'kg' },
      { key: 'F', label: 'כוח מופעל F', min: -100, max: 100, step: 0.5, value: p.F ?? 6, unit: 'N' },
      { key: 'tOff', label: 'F מפסיק ברגע', min: 0, max: 30, step: 0.5, value: p.tOff ?? 30, unit: 's' },
      { key: 'F2', label: 'כוח שני F₂', min: -100, max: 100, step: 0.5, value: p.F2 ?? 0, unit: 'N' },
      { key: 't2On', label: 'F₂ מתחיל ברגע', min: 0, max: 30, step: 0.5, value: p.t2On ?? 30, unit: 's' },
      { key: 'v0', label: 'מהירות התחלתית', min: -10, max: 10, step: 0.01, value: p.v0 ?? 0, unit: 'm/s' },
      { key: 'mu', label: 'מקדם חיכוך μ', min: 0, max: 1, step: 0.01, value: p.mu ?? 0, unit: '' },
      { key: 'tMax', label: 'משך הסימולציה', min: 1, max: 60, step: 1, value: p.tMax ?? 10, unit: 's' }
    ];
    if (p.segs) spec.splice(1, 4);           // פרופיל כוח קבוע מראש – בלי פקדי F
    if (p.Fc) spec.splice(1, 0, { key: 'Fc', label: 'כוח קבוע f', min: -50, max: 50, step: 1, value: p.Fc, unit: 'N' });
    let R;
    const segTxt = p.segs ? '<br>פרופיל הכוח F: ' + p.segs.map((sg, i) => `<span class="m" dir="ltr">${sg[0]}–${i < p.segs.length - 1 ? p.segs[i + 1][0] : '…'} s: ${sg[1]} N</span>`).join(' ') + (p.Fc ? ' , ובנוסף כוח קבוע f כל הזמן.' : '') : '';
    const ui = shell(host, 'block', spec, { onChange: () => R.rebuild(), note: 'כיוון חיובי – ימינה. ערך שלילי של כוח = כוח שמאלה. החיכוך מחושב עם μ אחד (סטטי = קינטי).' + segTxt });
    const segF = t => { let f = 0; for (const sg of p.segs) if (t >= sg[0] - 1e-9) f = sg[1]; return f; };
    const Fapp = (t, v) => p.segs ? segF(t) + (v.Fc || 0) : (t < v.tOff ? v.F : 0) + (t >= v.t2On ? v.F2 : 0);
    function compute(v) {
      const dt = 0.002, out = []; let x = 0, vel = v.v0, i = 0;
      for (let t = 0; t <= v.tMax + 1e-9; t += dt, i++) {
        const Fa = Fapp(t, v), fmax = v.mu * v.m * G;
        let a, fr = 0;
        if (Math.abs(vel) < 1e-9) { if (Math.abs(Fa) <= fmax) { a = 0; fr = -Fa; } else { fr = -sgn(Fa) * fmax; a = (Fa + fr) / v.m; } }
        else { fr = -sgn(vel) * fmax; a = (Fa + fr) / v.m; }
        if (i % 10 === 0) out.push({ t: +t.toFixed(4), x, v: vel, a, Fa: Fa - (p.segs ? (v.Fc || 0) : 0), Fc: p.segs ? (v.Fc || 0) : 0, fr });
        let nv = vel + a * dt;
        if (vel !== 0 && sgn(nv) !== sgn(vel) && v.mu > 0 && Math.abs(Fa) <= fmax) nv = 0;
        x += (vel + nv) / 2 * dt; vel = nv;
      }
      return out;
    }
    function drawScene(ctx, s, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      let lo = Math.min(...traj.map(d => d.x)), hi = Math.max(...traj.map(d => d.x));
      if (hi - lo < 4) { const c = (hi + lo) / 2; lo = c - 2; hi = c + 2; }
      const pad = (hi - lo) * 0.08, X = x => 50 + (x - lo + pad) / (hi - lo + 2 * pad) * (W - 100);
      const gy = 160;
      ctx.fillStyle = v.mu > 0 ? '#d6ccc2' : '#cfe8ff'; ctx.fillRect(0, gy, W, 14);
      ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      const st = niceStep(hi - lo, 8); ctx.fillStyle = '#374151'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
      for (let xx = Math.ceil((lo - pad) / st) * st; xx <= hi + pad; xx += st) { ctx.beginPath(); ctx.moveTo(X(xx), gy + 14); ctx.lineTo(X(xx), gy + 22); ctx.stroke(); ctx.fillText(fmt(xx, 1) + ' m', X(xx), gy + 36); }
      const bx = X(s.x), bw = 56, bh = 44;
      rbox(ctx, bx - bw / 2, gy - bh, bw, bh, '#ffd166', fmt(v.m, 2) + 'kg');
      const k = Math.min(4.5, 120 / Math.max(1, ...traj.map(d => Math.abs(d.Fa)), ...traj.map(d => Math.abs(d.Fc || 0)))); // px per N
      if (Math.abs(s.Fa) > 1e-9) arrow(ctx, bx + sgn(s.Fa) * bw / 2, gy - bh / 2, bx + sgn(s.Fa) * (bw / 2 + Math.min(150, 10 + Math.abs(s.Fa) * k)), gy - bh / 2, C.F, 'F');
      if (s.Fc) arrow(ctx, bx + sgn(s.Fc) * bw / 2, gy - bh + 8, bx + sgn(s.Fc) * (bw / 2 + Math.min(150, 10 + Math.abs(s.Fc) * k)), gy - bh + 8, C.f, 'f');
      if (Math.abs(s.fr) > 1e-9) arrow(ctx, bx + sgn(s.fr) * bw / 2, gy - 6, bx + sgn(s.fr) * (bw / 2 + Math.min(150, 10 + Math.abs(s.fr) * k)), gy - 6, C.f, 'f');
      if (Math.abs(s.v) > 1e-3) arrow(ctx, bx, gy - bh - 18, bx + sgn(s.v) * Math.min(160, 12 + Math.abs(s.v) * 3), gy - bh - 18, C.v, 'v', 2.5);
      ctx.fillStyle = '#111'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText('t = ' + fmt(s.t, 2) + ' s', 10, 22);
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 'x', label: 'x', unit: 'm', color: '#334155' }, { key: 'v', label: 'v', unit: 'm/s', color: C.v }, { key: 'a', label: 'a', unit: 'm/s²', color: C.a }],
      readout: (s, v) => `<span>t = <b dir="ltr">${fmt(s.t, 2)} s</b></span><span>x = <b dir="ltr">${fmt(s.x, 2)} m</b></span><span>v = <b dir="ltr">${fmt(s.v, 2)} m/s</b></span><span>a = <b dir="ltr">${fmt(s.a, 2)} m/s²</b></span><span>ΣF = <b dir="ltr">${fmt(s.Fa + (s.Fc || 0) + s.fr, 2)} N</b></span>`
    });
    R.rebuild(); return R;
  }

  /* ===================== 2. מעלית / חוט אנכי ===================== */
  function elevator(host, p) {
    const rope = p.mode === 'rope';
    const spec = [
      { key: 'm', label: 'מסה', min: 0.5, max: 120, step: 0.5, value: p.m ?? 75, unit: 'kg' },
      { key: 'a', label: 'תאוצה (+ למעלה)', min: -10, max: 8, step: 0.1, value: p.a ?? 0, unit: 'm/s²' },
      { key: 'v0', label: 'מהירות התחלתית (+ למעלה)', min: -10, max: 10, step: 0.5, value: p.v0 ?? 0, unit: 'm/s' }
    ];
    const presets = rope ? '' : `<span class="sim-presets">
      <button class="chip" data-a="2" data-v="0">עולה ומאיצה</button><button class="chip" data-a="-2" data-v="8">עולה ומאטה</button>
      <button class="chip" data-a="-2" data-v="0">יורדת ומאיצה</button><button class="chip" data-a="2" data-v="-8">יורדת ומאטה</button>
      <button class="chip" data-a="0" data-v="3">מהירות קבועה</button><button class="chip" data-a="-10" data-v="0">נפילה חופשית</button></span>`;
    let R;
    const ui = shell(host, 'elevator', spec, { onChange: () => R.rebuild(), extraButtons: presets, note: rope ? 'הכוח בחוט: T − mg = ma ⇐ T = m(g + a)' : 'המאזניים מודדים את הכוח הנורמלי N שהם מפעילים על האדם: N − mg = ma.' });
    ui.wrap.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
      const set = (key, val) => { ui.vals[key] = val; ui.wrap.querySelectorAll('.sim-ctrl').forEach(r => { if (r.querySelector('label').textContent.startsWith(key === 'a' ? 'תאוצה' : 'מהירות')) r.querySelectorAll('input').forEach(i => i.value = val); }); };
      set('a', +b.dataset.a); set('v0', +b.dataset.v); R.rebuild();
    }));
    function compute(v) {
      const out = []; let y = 0, vel = v.v0;
      for (let t = 0; t <= 4 + 1e-9; t += 0.01) { out.push({ t: +t.toFixed(3), y, v: vel, a: v.a, N: Math.max(0, v.m * (G + v.a)) }); vel += v.a * 0.01; y += vel * 0.01; }
      return out;
    }
    function drawScene(ctx, s, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const sx = 200, cabTop = 30, cabH = 170;
      // קומות זזות (מצלמה צמודה לתא)
      const pxPerM = 12, off = (s.y * pxPerM) % 60;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(sx - 90, 0, 180, H);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
      for (let yy = -60; yy < H + 60; yy += 60) { const py = yy + off; ctx.beginPath(); ctx.moveTo(sx - 90, py); ctx.lineTo(sx - 70, py); ctx.moveTo(sx + 70, py); ctx.lineTo(sx + 90, py); ctx.stroke(); }
      if (rope) {
        ctx.strokeStyle = C.T; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, 90); ctx.stroke();
        ctx.fillStyle = '#f4a261'; ctx.beginPath(); ctx.arc(sx, 14, 12, 0, 7); ctx.fill();
        rbox(ctx, sx - 32, 90, 64, 56, '#8fd694', fmt(v.m, 1) + 'kg', '#2d6a4f');
        const k = Math.min(1.8, 110 / Math.max(1, v.m * G));
        arrow(ctx, sx + 50, 118, sx + 50, 118 - s.N * k, C.T, 'T'); arrow(ctx, sx + 50, 118, sx + 50, 118 + v.m * G * k, C.mg, 'mg');
      } else {
        ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 4; ctx.strokeRect(sx - 70, cabTop, 140, cabH);
        ctx.strokeStyle = '#444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, cabTop); ctx.stroke();
        ctx.fillStyle = '#adb5bd'; ctx.fillRect(sx - 30, cabTop + cabH - 14, 60, 12);
        ctx.fillStyle = '#111'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText(Math.round(s.N) + ' N', sx, cabTop + cabH - 4);
        // אדם
        const by = cabTop + cabH - 14;
        ctx.fillStyle = '#f4a261'; ctx.beginPath(); ctx.arc(sx, by - 92, 11, 0, 7); ctx.fill();
        ctx.fillStyle = '#457b9d'; ctx.fillRect(sx - 12, by - 80, 24, 44); ctx.fillStyle = '#264653'; ctx.fillRect(sx - 10, by - 36, 8, 36); ctx.fillRect(sx + 2, by - 36, 8, 36);
      }
      // תרשים כוחות
      const fx = 470, fy = 125, k2 = Math.min(1.6, 70 / Math.max(1, v.m * G, s.N));
      ctx.fillStyle = '#111'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText('תרשים כוחות', fx, 18);
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(fx, fy, 9, 0, 7); ctx.fill();
      arrow(ctx, fx, fy, fx, fy + v.m * G * k2, C.mg, 'mg');
      if (s.N > 0.01) arrow(ctx, fx, fy, fx, fy - s.N * k2, rope ? C.T : C.N, rope ? 'T' : 'N');
      if (Math.abs(v.a) > 0.01) arrow(ctx, fx + 70, fy, fx + 70, fy - sgn(v.a) * Math.min(80, 10 + Math.abs(v.a) * 7), C.a, 'a', 2.5);
      if (Math.abs(s.v) > 0.05) arrow(ctx, fx - 70, fy, fx - 70, fy - sgn(s.v) * Math.min(80, 10 + Math.abs(s.v) * 6), C.v, 'v', 2.5);
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 'v', label: 'v', unit: 'm/s', color: C.v }, { key: 'N', label: rope ? 'T' : 'N', unit: 'N', color: rope ? C.T : C.N }],
      readout: (s, v) => {
        const w = v.m * G, ratio = s.N / w;
        const feel = rope ? '' : `<span class="feel">${s.N < 0.5 ? 'חוסר משקל!' : ratio > 1.01 ? 'מרגישים "כבדים" יותר' : ratio < 0.99 ? 'מרגישים "קלים" יותר' : 'כמו על הקרקע'}</span>`;
        return `<span>mg = <b dir="ltr">${fmt(w, 1)} N</b></span><span>${rope ? 'מתיחות T' : 'הוריית המאזניים N'} = <b dir="ltr">${fmt(s.N, 1)} N</b></span><span>v = <b dir="ltr">${fmt(s.v, 2)} m/s</b></span><span>a = <b dir="ltr">${fmt(v.a, 2)} m/s²</b></span>${feel}`;
      }
    });
    R.rebuild(); return R;
  }

  /* ===================== 3. מישור משופע ===================== */
  function incline(host, p) {
    const spec = [
      { key: 'angle', label: 'זווית', min: 0, max: 60, step: 1, value: p.angle ?? 30, unit: '°' },
      { key: 'm', label: 'מסה', min: 0.5, max: 150, step: 0.5, value: p.m ?? 1, unit: 'kg' },
      { key: 'mu', label: 'מקדם חיכוך μ', min: 0, max: 1, step: 0.01, value: p.mu ?? 0, unit: '' },
      { key: 'F', label: 'כוח במעלה המישור', min: 0, max: 1500, step: 1, value: p.F ?? 0, unit: 'N' },
      { key: 'v0', label: 'מהירות התחלתית (+ במעלה)', min: -10, max: 15, step: 0.1, value: p.v0 ?? 0, unit: 'm/s' }
    ];
    let R;
    const ui = shell(host, 'incline', spec, { onChange: () => R.rebuild(), note: 'הכיוון החיובי – במעלה המישור. רכיבי הכובד: mg·sinθ לאורך המישור, mg·cosθ בניצב. הסימולציה רצה 4 שניות.' });
    function forces(v, vel) {
      const th = v.angle * Math.PI / 180, Fg = -v.m * G * Math.sin(th), N = v.m * G * Math.cos(th), fmax = v.mu * N;
      let fr, a;
      if (Math.abs(vel) < 1e-9) { const F0 = v.F + Fg; if (Math.abs(F0) <= fmax) { fr = -F0; a = 0; } else { fr = -sgn(F0) * fmax; a = (F0 + fr) / v.m; } }
      else { fr = -sgn(vel) * fmax; a = (v.F + Fg + fr) / v.m; }
      return { Fg, N, fr, a, fmax };
    }
    function compute(v) {
      const out = [], dt = 0.002; let s = 0, vel = v.v0;
      for (let t = 0; t <= 4 + 1e-9; t += dt) {
        const f = forces(v, vel);
        if (out.length === 0 || t - out[out.length - 1].t >= 0.0199) out.push({ t: +t.toFixed(3), s, v: vel, ...f });
        let nv = vel + f.a * dt;
        if (vel !== 0 && sgn(nv) !== sgn(vel) && v.mu > 0) { const f0 = v.F + f.Fg; if (Math.abs(f0) <= f.fmax) nv = 0; }
        s += (vel + nv) / 2 * dt; vel = nv;
      }
      return out;
    }
    function drawScene(ctx, st, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const th = v.angle * Math.PI / 180;
      let lo = Math.min(0, ...traj.map(d => d.s)), hi = Math.max(0, ...traj.map(d => d.s)); if (hi - lo < 3) hi = lo + 3;
      const pad = 0.15 * (hi - lo), Lm = hi - lo + 2 * pad;
      const Lpx = Math.min(520 / Math.max(0.3, Math.cos(th)), 190 / Math.max(0.05, Math.sin(th)), 560);
      const ox = 40, oy = H - 20;           // בסיס המדרון
      const P = s => { const d = (s - lo + pad) / Lm * Lpx; return [ox + d * Math.cos(th), oy - d * Math.sin(th)]; };
      const [tx, ty] = P(hi + pad);
      ctx.fillStyle = '#e9ecef'; ctx.strokeStyle = '#555'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, oy); ctx.lineTo(tx, ty); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = '12px system-ui'; ctx.textAlign = 'left'; ctx.fillText(v.angle + '°', ox + 40, oy - 6);
      const [bx, by] = P(st.s);
      ctx.save(); ctx.translate(bx, by); ctx.rotate(-th); rbox(ctx, -24, -32, 48, 32, '#ffd166', fmt(v.m, 1) + 'kg'); ctx.restore();
      const cx = bx - 16 * Math.sin(th), cy = by - 16 * Math.cos(th);
      const k = 70 / Math.max(1, v.m * G), ux = Math.cos(th), uy = -Math.sin(th), nx = -Math.sin(th), ny = -Math.cos(th);
      arrow(ctx, cx, cy, cx, cy + v.m * G * k, C.mg, 'mg');
      arrow(ctx, cx, cy, cx + st.Fg * k * ux, cy + st.Fg * k * uy, C.mg, '', 2, true);
      arrow(ctx, cx, cy, cx - st.N * k * nx, cy - st.N * k * ny, C.mg, '', 2, true);
      arrow(ctx, cx, cy, cx + st.N * k * nx, cy + st.N * k * ny, C.N, 'N');
      if (Math.abs(st.fr) > 1e-6) arrow(ctx, cx, cy, cx + st.fr * k * ux, cy + st.fr * k * uy, C.f, 'f');
      if (v.F > 0) arrow(ctx, cx, cy, cx + v.F * k * ux, cy + v.F * k * uy, C.F, 'F');
      if (Math.abs(st.v) > 1e-3) arrow(ctx, bx + 30 * nx, by + 30 * ny, bx + 30 * nx + sgn(st.v) * Math.min(90, 12 + Math.abs(st.v) * 5) * ux, by + 30 * ny + sgn(st.v) * Math.min(90, 12 + Math.abs(st.v) * 5) * uy, C.v, 'v', 2.5);
      ctx.fillStyle = '#111'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText('t = ' + fmt(st.t, 2) + ' s', 10, 22);
      ctx.font = '11px system-ui'; ctx.fillStyle = '#555'; ctx.fillText('קווים מקווקווים: רכיבי mg', 10, 40);
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 's', label: 's', unit: 'm', color: '#334155' }, { key: 'v', label: 'v', unit: 'm/s', color: C.v }, { key: 'a', label: 'a', unit: 'm/s²', color: C.a }],
      readout: (s, v) => `<span>mg·sinθ = <b dir="ltr">${fmt(-s.Fg, 1)} N</b></span><span>N = <b dir="ltr">${fmt(s.N, 1)} N</b></span><span>f = <b dir="ltr">${fmt(s.fr, 1)} N</b></span><span>a = <b dir="ltr">${fmt(s.a, 2)} m/s²</b></span><span>v = <b dir="ltr">${fmt(s.v, 2)} m/s</b></span><span>s = <b dir="ltr">${fmt(s.s, 2)} m</b></span>`
    });
    R.rebuild(); return R;
  }

  /* ===================== 4. מערכות גופים (גלגלת, רכבת, דחיפה) ===================== */
  function pulley(host, p) {
    const mode = p.mode || 'table';
    const spec = [
      { key: 'mode', label: 'מערכת', type: 'select', value: mode, options: [['table', 'גוף על שולחן + משקולת'], ['atwood', 'מכונת אטווד'], ['incline', 'מדרון + משקולת'], ['train', 'שני גופים בחוט, כוח F'], ['push', 'גוף דוחף גוף']] },
      { key: 'M', label: 'M', min: 0.1, max: 30, step: 0.05, value: p.M ?? 1, unit: 'kg' },
      { key: 'm', label: 'm', min: 0.1, max: 30, step: 0.05, value: p.m ?? 0.5, unit: 'kg' },
      { key: 'mu', label: 'μ (שולחן/מדרון)', min: 0, max: 1, step: 0.01, value: p.mu ?? 0, unit: '' },
      { key: 'angle', label: 'זווית מדרון', min: 0, max: 60, step: 1, value: p.angle ?? 30, unit: '°' },
      { key: 'F', label: 'כוח F', min: 0, max: 150, step: 0.5, value: p.F ?? 20, unit: 'N' },
      { key: 'cutAt', label: 'החוט נקרע ברגע', min: 0, max: 6, step: 0.5, value: p.cutAt ?? 6, unit: 's' }
    ];
    let R;
    const ui = shell(host, 'pulley', spec, { onChange: () => R.rebuild(), note: 'M ו־m מסומנים בציור. "החוט נקרע ברגע" = 6 פירושו שהחוט לא נקרע.' });
    function accel(v, vel, cut) {
      const th = v.angle * Math.PI / 180;
      switch (v.mode) {
        case 'table': {
          if (cut) { const fr = Math.abs(vel) > 1e-9 ? -sgn(vel) * v.mu * G : 0; return { a: fr, a2: G, T: 0 }; }
          const drive = v.m * G, fmax = v.mu * v.M * G;
          if (Math.abs(vel) < 1e-9 && drive <= fmax) return { a: 0, T: v.m * G };
          const a = (drive - fmax) / (v.M + v.m); return { a, T: v.m * (G - a) };
        }
        case 'atwood': {
          if (cut) return { a: G, T: 0 };
          const a = (v.M - v.m) * G / (v.M + v.m); return { a, T: v.m * (G + a) }; // a חיובי = M יורד
        }
        case 'incline': {
          const sin = Math.sin(th), cos = Math.cos(th), fmax = v.mu * v.M * G * cos;
          if (cut) { let a = -G * sin; if (Math.abs(vel) > 1e-9) a -= sgn(vel) * v.mu * G * cos; else if (G * sin <= v.mu * G * cos) a = 0; return { a, a2: G, T: 0 }; }
          const drive = v.m * G - v.M * G * sin;
          let a;
          if (Math.abs(vel) < 1e-9) { if (Math.abs(drive) <= fmax) a = 0; else a = (drive - sgn(drive) * fmax) / (v.M + v.m); }
          else a = (drive - sgn(vel) * fmax) / (v.M + v.m);
          return { a, T: v.m * (G - a) };
        }
        case 'train': { const a = v.F / (v.M + v.m); return { a, T: v.M * a }; }
        case 'push': { const a = v.F / (v.M + v.m); return { a, T: v.m * a }; }
      }
    }
    const LIMIT = { table: 2.2, atwood: 1.0, incline: 30, train: 50, push: 50 };
    function compute(v) {
      const out = [], dt = 0.002; let s = 0, vel = 0, s2 = 0, v2 = 0, cut = false;
      for (let t = 0; t <= 6 + 1e-9; t += dt) {
        if (!cut && t >= v.cutAt - 1e-9 && v.cutAt < 6) { cut = true; v2 = vel; s2 = s; }
        const r = accel(v, vel, cut);
        if (out.length === 0 || t - out[out.length - 1].t >= 0.0199) out.push({ t: +t.toFixed(3), s, v: vel, a: r.a, T: r.T, cut, s2: cut ? s2 : s });
        let nv = vel + r.a * dt;
        if (v.mode === 'table' && cut && sgn(nv) !== sgn(vel)) nv = 0;
        s += (vel + nv) / 2 * dt; vel = nv;
        if (cut) { v2 += (v.mode === 'atwood' ? -G : G) * dt; s2 += v2 * dt; }
        if (Math.abs(s) > LIMIT[v.mode] && v.mode !== 'incline') break;
      }
      return out;
    }
    function drawScene(ctx, st, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#111'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText('t = ' + fmt(st.t, 2) + ' s', 10, 22);
      const ropeC = '#8d6e63';
      const line = (x1, y1, x2, y2) => { ctx.strokeStyle = ropeC; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
      const wheel = (x, y, r) => { ctx.fillStyle = '#ddd'; ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#555'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); };
      const Tk = 60 / Math.max(1, (v.M + v.m) * G);
      if (v.mode === 'table') {
        const px = 470, ty = 100, k = 160 / LIMIT.table;
        ctx.fillStyle = '#c9ada7'; ctx.fillRect(20, ty, px - 20, 14);
        const bx = 90 + st.s * k;
        rbox(ctx, bx, ty - 46, 60, 46, '#ffd166', 'M');
        if (!st.cut) { line(bx + 60, ty - 23, px, ty - 23); line(px + 14, ty - 10, px + 14, 140 + st.s * k * 0.5); }
        wheel(px, ty - 10, 14);
        const my = 140 + st.s2 * k * 0.5;
        rbox(ctx, px - 8, Math.min(H - 42, my), 44, 40, '#8ecae6', 'm', '#1d3557');
        if (!st.cut) { arrow(ctx, bx + 60, ty - 30, bx + 60 + st.T * Tk * 1.6, ty - 30, C.T, 'T'); }
      } else if (v.mode === 'atwood') {
        const cx = 320, cy = 50, r = 34, k = 75;
        ctx.fillStyle = '#1d3557'; ctx.fillRect(cx - 80, 4, 160, 10); line(cx, 14, cx, cy);
        wheel(cx, cy, r);
        const yM = 85 + st.s * k, ym = 150 - st.s2 * k;
        if (!st.cut) { line(cx - r, cy, cx - r, yM); line(cx + r, cy, cx + r, ym); }
        rbox(ctx, cx - r - 28, Math.min(H - 52, yM), 56, 50, '#ffd166', 'M');
        rbox(ctx, cx + r - 22, Math.min(H - 46, ym), 44, 44, '#8fd694', 'm', '#2d6a4f');
        if (!st.cut) { arrow(ctx, cx - r - 50, 140, cx - r - 50, 140 - st.T * Tk * 2, C.T, 'T'); arrow(ctx, cx - r - 50, 140, cx - r - 50, 140 + v.M * G * Tk * 2, C.mg, 'Mg'); }
      } else if (v.mode === 'incline') {
        const th = v.angle * Math.PI / 180, ox = 30, oy = H - 15, L = Math.min(420 / Math.cos(th), 180 / Math.max(0.1, Math.sin(th)));
        const tx = ox + L * Math.cos(th), ty = oy - L * Math.sin(th);
        ctx.fillStyle = '#e9ecef'; ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tx, oy); ctx.lineTo(tx, ty); ctx.closePath(); ctx.fill(); ctx.stroke();
        let lo = Math.min(0, ...traj.map(d => d.s)), hi = Math.max(0, ...traj.map(d => d.s)); if (hi - lo < 2) hi = lo + 2;
        const d0 = 0.08 * L, span = 0.78 * L, D = s => d0 + (s - lo) / (hi - lo) * span;
        const d = D(st.s), bx = ox + d * Math.cos(th), by = oy - d * Math.sin(th);
        ctx.save(); ctx.translate(bx, by); ctx.rotate(-th); rbox(ctx, -24, -30, 48, 30, '#8fd694', 'M', '#2d6a4f'); ctx.restore();
        wheel(tx + 8, ty - 8, 11);
        if (!st.cut) { line(bx + 24 * Math.cos(th) - 15 * Math.sin(th), by - 24 * Math.sin(th) - 15 * Math.cos(th), tx + 8 - 11 * Math.sin(th), ty - 8 - 11 * Math.cos(th)); line(tx + 19, ty - 8, tx + 19, Math.min(H - 32, ty + 40 + st.s2 * span / (hi - lo))); }
        const hang = Math.min(H - 32, ty + 40 + st.s2 * span / (hi - lo));
        rbox(ctx, tx + 2, hang, 34, 30, '#e76f51', 'm', '#9d0208');
        ctx.fillStyle = '#111'; ctx.font = '12px system-ui'; ctx.fillText(v.angle + '°', ox + 40, oy - 6);
        ctx.fillStyle = st.cut ? '#b91c1c' : '#555'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'left'; ctx.fillText(st.cut ? 'החוט נקרע!' : '', 10, 42);
      } else {
        const gy = 160;
        ctx.fillStyle = '#cfe8ff'; ctx.fillRect(0, gy, W, 12);
        const x = 30 + Math.min(1, st.s / LIMIT[v.mode]) * 300;
        if (v.mode === 'train') {
          rbox(ctx, x, gy - 50, 60, 50, '#ffd166', 'M'); line(x + 60, gy - 25, x + 140, gy - 25); rbox(ctx, x + 140, gy - 50, 60, 50, '#8fd694', 'm', '#2d6a4f');
          arrow(ctx, x + 200, gy - 25, x + 200 + v.F * 3, gy - 25, C.F, 'F'); arrow(ctx, x + 70, gy - 34, x + 70 + st.T * 3, gy - 34, C.T, 'T');
        } else {
          arrow(ctx, x - 70, gy - 35, x, gy - 35, C.F, 'F'); rbox(ctx, x, gy - 70, 70, 70, '#ffd166', 'M' + (v.mode === 'push' ? ' ' + fmt(v.M, 1) + 'kg' : '')); rbox(ctx, x + 70, gy - 52, 56, 52, '#8fd694', fmt(v.m, 1) + 'kg', '#2d6a4f');
          arrow(ctx, x + 70, gy - 64, x + 70 + 12 + st.T * 4, gy - 64, C.N, 'N₁→₂');
        }
      }
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 'v', label: 'v (M)', unit: 'm/s', color: C.v }, { key: 'a', label: 'a (M)', unit: 'm/s²', color: C.a }],
      readout: (s, v) => {
        const tl = v.mode === 'push' ? 'כוח מגע N' : 'מתיחות T';
        return `<span>a = <b dir="ltr">${fmt(s.a, 3)} m/s²</b></span><span>${tl} = <b dir="ltr">${fmt(s.T, 3)} N</b></span><span>v = <b dir="ltr">${fmt(s.v, 2)} m/s</b></span><span>העתק M = <b dir="ltr">${fmt(s.s, 2)} m</b></span>`;
      }
    });
    R.rebuild(); return R;
  }

  /* ===================== 4ב. שרשרת גופים / רכבת ===================== */
  function chain(host, p) {
    const spec = [
      { key: 'n', label: 'מספר קרונות', min: 1, max: 8, step: 1, value: p.n ?? 4, unit: '' },
      { key: 'M', label: 'מסת הגוף המושך (קטר)', min: 0.5, max: 5000, step: 0.5, value: p.M ?? 5, unit: 'kg' },
      { key: 'm', label: 'מסת כל קרון', min: 0.5, max: 5000, step: 0.5, value: p.m ?? 5, unit: 'kg' },
      { key: 'F', label: 'כוח F', min: 0, max: 30000, step: 1, value: p.F ?? 100, unit: 'N' }
    ];
    let R;
    const ui = shell(host, 'chain', spec, { onChange: () => R.rebuild(), note: 'הכוח F מושך את הגוף הקדמי (הימני). החוט k מושך את כל הקרונות שמאחוריו: T = (מספר הקרונות מאחור)·m·a. אין חיכוך.' });
    const acc = v => v.F / (v.M + v.n * v.m);
    function compute(v) { const a = acc(v), out = []; for (let t = 0; t <= 4 + 1e-9; t += 0.02) out.push({ t: +t.toFixed(3), s: 0.5 * a * t * t, v: a * t, a }); return out; }
    function drawScene(ctx, st, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const n = Math.round(v.n), a = acc(v), gy = 170;
      ctx.fillStyle = '#cfe8ff'; ctx.fillRect(0, gy, W, 12);
      const off = (st.s * 20) % 40; ctx.fillStyle = '#93c5fd'; for (let x = -off; x < W; x += 40) ctx.fillRect(x, gy + 4, 20, 3);
      const bw = Math.min(62, (W - 120) / (n + 1) - 22), gap = 22, total = (n + 1) * bw + n * gap, x0 = (W - total) / 2 - 30;
      ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
      for (let i = 0; i <= n; i++) {
        const x = x0 + i * (bw + gap), front = i === n;
        const same = v.M === v.m; rbox(ctx, x, gy - (front && !same ? 56 : 44), bw, front && !same ? 56 : 44, front ? '#ffd166' : '#8fd694', same ? 'm' : front ? 'M' : String(n - i), front ? '#7a4b00' : '#2d6a4f');
        if (i < n) {
          ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + bw, gy - 22); ctx.lineTo(x + bw + gap, gy - 22); ctx.stroke();
          const T = (i + 1) * v.m * a; ctx.fillStyle = '#5d4037'; ctx.fillText(fmt(T, 1) + ' N', x + bw + gap / 2, gy - 70 - (i % 2) * 16);
        }
      }
      const fx = x0 + total; arrow(ctx, fx, gy - 28, fx + 60, gy - 28, C.F, 'F');
      ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.font = 'bold 13px system-ui'; ctx.fillText('מתיחות בכל חוט (מעל החוט):', 10, 22);
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 'v', label: 'v', unit: 'm/s', color: C.v }],
      readout: (s, v) => { const a = acc(v); return `<span>a = <b dir="ltr">${fmt(a, 3)} m/s²</b></span><span>מסה כוללת = <b dir="ltr">${fmt(v.M + v.n * v.m, 1)} kg</b></span><span>החוט הקדמי T = <b dir="ltr">${fmt(v.n * v.m * a, 1)} N</b></span><span>החוט האחורי T = <b dir="ltr">${fmt(v.m * a, 1)} N</b></span>`; }
    });
    R.rebuild(); return R;
  }

  /* ===================== 4ג. מסה וקפיץ בקרונית ===================== */
  function springcart(host, p) {
    const spec = [
      { key: 'm', label: 'מסה', min: 0.5, max: 10, step: 0.5, value: p.m ?? 2, unit: 'kg' },
      { key: 'k', label: 'קבוע הקפיץ k', min: 5, max: 200, step: 1, value: p.k ?? 20, unit: 'N/m' }
    ];
    const segs = p.segs || [[0, 2], [4, 0], [12, -8 / 3], [21, 0]], tMax = p.tMax ?? 24, v0 = p.v0 ?? 8;
    let R;
    const ui = shell(host, 'springcart', spec, { onChange: () => R.rebuild(), note: 'תנועת הקרונית קבועה מראש (לפי גרף המהירות בשאלה). המסה נעה יחד עם הקרונית, ולכן הקפיץ חייב לספק לה את הכוח: k·Δx = m·a. אין חיכוך עם הרצפה.' });
    const aAt = t => { let a = 0; for (const sg of segs) if (t >= sg[0] - 1e-9) a = sg[1]; return a; };
    function compute(v) {
      const out = []; let x = 0, vel = v0;
      for (let t = 0; t <= tMax + 1e-9; t += 0.02) { const a = aAt(t); out.push({ t: +t.toFixed(3), x, v: vel, a, dx: v.m * a / v.k }); vel += a * 0.02; x += vel * 0.02; }
      return out;
    }
    function drawScene(ctx, st, traj, v) {
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const gy = 190, off = ((st.x * 6) % 50 + 50) % 50;
      ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, gy, W, 40); ctx.fillStyle = '#9ca3af'; for (let x = -off; x < W + 50; x += 50) ctx.fillRect(x, gy + 8, 25, 4);
      const cx = 170, cw = 300, ch = 110, top = gy - ch - 22;
      ctx.strokeStyle = '#7f5539'; ctx.lineWidth = 5; ctx.strokeRect(cx, top, cw, ch);
      [cx + 50, cx + cw - 50].forEach(wx => { ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(wx, gy - 10, 12, 0, 7); ctx.fill(); });
      const L0 = 150, ppm = 300, dxpx = Math.max(-100, Math.min(100, st.dx * ppm)), L = L0 - dxpx;  // dx>0 = כיווץ
      const sx = cx + 4, sy = top + ch - 26, coils = 12;
      ctx.strokeStyle = st.dx > 1e-6 ? '#dc2626' : st.dx < -1e-6 ? '#2563eb' : '#374151'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy);
      for (let i = 0; i <= coils * 2; i++) ctx.lineTo(sx + (L * i) / (coils * 2), sy + (i % 2 ? -12 : 12) * (i === 0 || i === coils * 2 ? 0 : 1));
      ctx.stroke();
      rbox(ctx, sx + L, top + ch - 52, 52, 48, '#c9ada7', fmt(v.m, 1) + 'kg', '#5d4037');
      ctx.strokeStyle = '#aaa'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx + L0, top + 6); ctx.lineTo(sx + L0, top + ch - 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#6b7280'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('אורך רפוי', sx + L0, top + 18);
      const Fs = v.m * st.a; if (Math.abs(Fs) > 1e-6) arrow(ctx, sx + L + 26, top + ch - 64, sx + L + 26 + sgn(Fs) * Math.min(90, 14 + Math.abs(Fs) * 8), top + ch - 64, C.F, 'F_k');
      arrow(ctx, 40, 40, 40 + sgn(st.v) * Math.min(80, 8 + Math.abs(st.v) * 4), 40, C.v, 'v', 2.5);
      if (Math.abs(st.a) > 1e-6) arrow(ctx, 40, 70, 40 + sgn(st.a) * Math.min(80, 8 + Math.abs(st.a) * 15), 70, C.a, 'a', 2.5);
      ctx.fillStyle = '#111'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText('t = ' + fmt(st.t, 2) + ' s', W - 110, 22);
      ctx.fillText(st.dx > 1e-6 ? 'הקפיץ מכווץ' : st.dx < -1e-6 ? 'הקפיץ מתוח' : 'הקפיץ רפוי', W - 130, 44);
    }
    R = runner(ui, {
      compute, drawScene,
      panels: [{ key: 'v', label: 'v', unit: 'm/s', color: C.v }, { key: 'a', label: 'a', unit: 'm/s²', color: C.a }, { key: 'dx', label: 'כיווץ (+)', unit: 'm', color: '#dc2626' }],
      readout: (s, v) => `<span>a = <b dir="ltr">${fmt(s.a, 3)} m/s²</b></span><span>כוח הקפיץ על המסה = <b dir="ltr">${fmt(v.m * s.a, 3)} N</b></span><span>${s.dx >= 0 ? 'כיווץ' : 'התארכות'} = <b dir="ltr">${fmt(Math.abs(s.dx), 3)} m</b></span><span>v = <b dir="ltr">${fmt(s.v, 2)} m/s</b></span>`
    });
    R.rebuild(); return R;
  }

  /* ===================== 5. חיבור וקטורי כוחות ===================== */
  function vectors(host, p) {
    const fs = (p.forces || [[5, 0], [5, 90]]).concat([[0, 0], [0, 0], [0, 0], [0, 0]]).slice(0, 4);
    const spec = [{ key: 'm', label: 'מסה', min: 0.1, max: 10, step: 0.1, value: p.m ?? 2, unit: 'kg' }];
    spec.push({ type: 'spacer' });
    fs.forEach((f, i) => { spec.push({ key: 'F' + i, label: `גודל F${i + 1}`, min: 0, max: 20, step: 0.5, value: f[0], unit: 'N' }); spec.push({ key: 'A' + i, label: `זווית F${i + 1}`, min: -180, max: 180, step: 5, value: f[1], unit: '°' }); });
    let draw;
    const ui = shell(host, 'vectors', spec, { noPlay: true, noGraph: true, onChange: () => draw(), note: 'הזווית נמדדת מהכיוון החיובי של ציר x נגד כיוון השעון. סמנו "רכיבים" כדי לראות פירוק לרכיבים.' });
    const opt = document.createElement('div'); opt.className = 'sim-buttons';
    opt.innerHTML = '<label><input type="checkbox" class="v-comp"> רכיבים</label> <label><input type="checkbox" class="v-chain"> חיבור "ראש לזנב"</label>';
    ui.wrap.insertBefore(opt, ui.readout);
    opt.querySelectorAll('input').forEach(i => i.addEventListener('change', () => draw()));
    const ctx = setupCanvas(ui.main, 640, 300);
    const cols = ['#d62828', '#f77f00', '#1d4ed8', '#2a9d8f'];
    draw = () => {
      const v = ui.vals, W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      const F = [0, 1, 2, 3].map(i => ({ m: v['F' + i], a: v['A' + i] * Math.PI / 180 })).filter(f => f.m > 0);
      const Sx = F.reduce((s, f) => s + f.m * Math.cos(f.a), 0), Sy = F.reduce((s, f) => s + f.m * Math.sin(f.a), 0);
      const maxM = Math.max(1, ...F.map(f => f.m), Math.hypot(Sx, Sy));
      const k = 120 / maxM, ox = 320, oy = 160;
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      const gs = niceStep(maxM, 4) * k;
      for (let x = ox % gs; x < W; x += gs) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = oy % gs; y < H; y += gs) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(W, oy); ctx.moveTo(ox, 0); ctx.lineTo(ox, H); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.font = '12px system-ui'; ctx.fillText('x', W - 14, oy - 6); ctx.fillText('y', ox + 6, 14);
      ctx.fillStyle = '#6b7280'; ctx.fillText('משבצת = ' + fmt(niceStep(maxM, 4), 2) + ' N', 10, H - 10);
      const chain = opt.querySelector('.v-chain').checked, comp = opt.querySelector('.v-comp').checked;
      let cx = ox, cy = oy;
      F.forEach((f, i) => {
        const dx = f.m * Math.cos(f.a) * k, dy = -f.m * Math.sin(f.a) * k;
        const sx = chain ? cx : ox, sy = chain ? cy : oy;
        if (comp) { arrow(ctx, sx, sy, sx + dx, sy, cols[i], '', 1.5, true); arrow(ctx, sx + dx, sy, sx + dx, sy + dy, cols[i], '', 1.5, true); }
        arrow(ctx, sx, sy, sx + dx, sy + dy, cols[i], 'F' + (i + 1));
        cx += dx; cy += dy;
      });
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(ox, oy, 6, 0, 7); ctx.fill();
      if (Math.hypot(Sx, Sy) > 1e-6) arrow(ctx, ox, oy, ox + Sx * k, oy - Sy * k, C.res, 'ΣF', 4);
      const mag = Math.hypot(Sx, Sy), ang = Math.atan2(Sy, Sx) * 180 / Math.PI;
      ui.readout.innerHTML = `<span>ΣFx = <b dir="ltr">${fmt(Sx, 2)} N</b></span><span>ΣFy = <b dir="ltr">${fmt(Sy, 2)} N</b></span><span>|ΣF| = <b dir="ltr">${fmt(mag, 2)} N</b></span><span>זווית = <b dir="ltr">${fmt(ang, 1)}°</b></span><span>a = ΣF/m = <b dir="ltr">${fmt(mag / v.m, 2)} m/s²</b></span>`;
    };
    draw(); return { destroy() { } };
  }

  /* ===================== 6. מד־תאוצה (מטוטלת במכונית) ===================== */
  function accel(host, p) {
    const spec = [{ key: 'a', label: 'תאוצת המכונית (+ ימינה)', min: -10, max: 10, step: 0.01, value: p.a ?? 3, unit: 'm/s²' }];
    let ang = 0, angV = 0, raf, x = 0, vel = 5, last = performance.now();
    const ui = shell(host, 'accel', spec, { noPlay: true, noGraph: true, note: 'במצב שיווי משקל יחסית למכונית: T·cosθ = mg , T·sinθ = ma ⇐ tanθ = a/g. נסו למצוא את התאוצה שבה החוט נוטה ב־30°.' });
    const ctx = setupCanvas(ui.main, 640, 260);
    function frame(ts) {
      const dt = Math.min(0.04, (ts - last) / 1000); last = ts;
      const a = ui.vals.a, target = Math.atan2(a, G);
      angV += (-(ang - target) * 30 - angV * 6) * dt; ang += angV * dt;
      vel += a * dt; if (Math.abs(vel) > 25) vel = sgn(vel) * 25; x += vel * dt;
      const W = ctx.W, H = ctx.H; ctx.clearRect(0, 0, W, H);
      // קרקע זזה
      ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, H - 30, W, 30);
      ctx.fillStyle = '#9ca3af'; for (let i = -1; i < 14; i++) { const px = ((i * 60 - x * 20) % 780 + 780) % 780 - 60; ctx.fillRect(px, H - 18, 30, 4); }
      // מכונית
      const cx = 320, top = 30, w = 300, h = 160;
      ctx.strokeStyle = '#8a6d00'; ctx.lineWidth = 7; ctx.fillStyle = '#fdf6e3'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, top, w, h, 14) : ctx.rect(cx - w / 2, top, w, h); ctx.fill(); ctx.stroke();
      [cx - 100, cx + 100].forEach(wx => { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(wx, top + h + 12, 16, 0, 7); ctx.fill(); });
      const px = cx, py = top + 6, L = 100, bx = px - L * Math.sin(ang), by = py + L * Math.cos(ang);
      ctx.strokeStyle = '#aaa'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + L + 10); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#2a9d8f'; ctx.beginPath(); ctx.arc(bx, by, 11, 0, 7); ctx.fill();
      const k = 4;
      arrow(ctx, bx, by, bx, by + G * k, C.mg, 'mg', 2.5);
      const T = Math.hypot(a, G);
      arrow(ctx, bx, by, bx + T * k * Math.sin(ang), by - T * k * Math.cos(ang), C.T, 'T', 2.5);
      if (Math.abs(a) > 0.05) arrow(ctx, bx, by + 30, bx + a * k, by + 30, C.a, 'ma', 2, true);
      arrow(ctx, 60, 40, 60 + sgn(vel) * Math.min(70, 8 + Math.abs(vel) * 3), 40, C.v, 'v', 2.5);
      if (Math.abs(a) > 0.05) arrow(ctx, 60, 70, 60 + sgn(a) * Math.min(70, 8 + Math.abs(a) * 5), 70, C.a, 'a', 2.5);
      ui.readout.innerHTML = `<span>זווית החוט = <b dir="ltr">${fmt(Math.abs(Math.atan2(a, G) * 180 / Math.PI), 1)}°</b></span><span>tanθ = a/g = <b dir="ltr">${fmt(Math.abs(a) / G, 3)}</b></span><span>מהירות המכונית = <b dir="ltr">${fmt(vel, 1)} m/s</b></span>`;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy() { cancelAnimationFrame(raf); } };
  }

  const TYPES = { block, elevator, incline, pulley, chain, springcart, vectors, accel };
  const NAMES = { block: 'גוף על משטח אופקי', elevator: 'כוחות אנכיים / מעלית', incline: 'מישור משופע', pulley: 'מערכות גופים וגלגלות', chain: 'שרשרת גופים / רכבת', springcart: 'מסה וקפיץ בקרונית', vectors: 'חיבור וקטורי כוחות', accel: 'מד־תאוצה במכונית' };
  let current = null;
  function open(type, preset, host) {
    if (current && current.destroy) current.destroy();
    current = TYPES[type](host, preset || {});
    return current;
  }
  function close() { if (current && current.destroy) current.destroy(); current = null; }
  return { open, close, NAMES, TYPES: Object.keys(TYPES) };
})();
