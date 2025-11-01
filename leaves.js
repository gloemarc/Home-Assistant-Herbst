// /local/leaves_hd.js – Fallendes Laub (hochdetailliert, ohne Akkumulation) + Live-Switch
(() => {
  // === Konfiguration =========================================================
  const ENTITY_ID = 'input_boolean.laubfall'; // ggf. anpassen (z.B. input_boolean.laubfall)
  const DENSITY   = 1.0;     // 0.6 = wenig, 1.0 = normal, 1.5 = viele Blätter
  const QUALITY   = 'auto';  // 'auto' | 'high' | 'low'  (bei 'auto' entscheidet Gerät/Leistung)
  const SHADOWS   = true;    // weiche, sehr dezente Schlagschatten (ins Sprite eingebrannt)
  const SPECKLES  = true;    // feine Sprenkel für organischen Look

  // Herbstpalette
  const PALETTE = [
    '#B91C1C', // Rot
    '#C2410C', // Rost-Orange
    '#D97706', // Amber
    '#F59E0B', // Hell-A
    '#8B5E34', // Braun
    '#6B705C', // Olivgrau
    '#A3A635'  // Olivgrün
  ];

  // === Laufvariablen =========================================================
  let running = false, raf = 0, c, ctx, w = 0, h = 0, DPR = 1, SPR = 1, resizeFn;
  let leaves = [];
  let wind = 0, windTarget = 0, windT = 0;

  // === Canvas Setup ==========================================================
  function setupCanvas() {
    if (!c) {
      c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999';
      document.documentElement.appendChild(c);
      ctx = c.getContext('2d', { alpha: true });
    }
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    SPR = DPR; // Sprite-Render in Geräteauflösung für knackige Details
    w = innerWidth; h = innerHeight;
    c.width = Math.round(w * DPR);
    c.height = Math.round(h * DPR);
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  // === Utils =================================================================
  const rand = (a, b) => a + Math.random() * (b - a);
  const choice = arr => arr[(Math.random() * arr.length) | 0];

  function hexToHsl(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) return { h:0,s:0,l:0 };
    const r = parseInt(m[1], 16)/255, g = parseInt(m[2], 16)/255, b = parseInt(m[3], 16)/255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b);
    let h, s, l = (max+min)/2;
    if (max === min) { h = s = 0; }
    else {
      const d = max - min;
      s = l > 0.5 ? d/(2 - max - min) : d/(max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return { h, s, l };
  }
  function hslToCss(h,s,l){ return `hsl(${(h*360)|0} ${(s*100).toFixed(1)}% ${(l*100).toFixed(1)}%)`; }
  function adjustLightness(hex, delta){
    const {h,s,l} = hexToHsl(hex);
    const nl = Math.max(0, Math.min(1, l + delta));
    return hslToCss(h,s,nl);
  }

  // === Blattformen (Pfad auf (0,0), Normgröße ~ 12–14 px) ===================
  function pathBirch(ctx){ // leicht gezähnt, spitz-oval
    ctx.beginPath();
    ctx.moveTo(0, -12);
    for (let i=0;i<6;i++){
      const t = i/6;
      const x1 = 10*Math.pow(Math.sin(t*Math.PI), 0.9);
      const y1 = -12 + 22*t;
      const x2 = 10*Math.pow(Math.sin((t+1/6)*Math.PI), 0.9);
      const y2 = -12 + 22*(t+1/6);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
    }
    for (let i=0;i<6;i++){
      const t = 1 - i/6;
      const x1 = -10*Math.pow(Math.sin(t*Math.PI), 0.9);
      const y1 = -12 + 22*t;
      const x2 = -10*Math.pow(Math.sin((t-1/6)*Math.PI), 0.9);
      const y2 = -12 + 22*(t-1/6);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
    }
    ctx.closePath();
    // Stiel
    ctx.moveTo(0, 10.5); ctx.lineTo(0, 14.5);
  }
  function pathOak(ctx){ // weich gelappt
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(4,-10,7,-7);
    ctx.quadraticCurveTo(11,-4,9,-1);
    ctx.quadraticCurveTo(11,2,8,5);
    ctx.quadraticCurveTo(6,8,2,9);
    ctx.quadraticCurveTo(0,11,-2,9);
    ctx.quadraticCurveTo(-6,8,-8,5);
    ctx.quadraticCurveTo(-11,2,-9,-1);
    ctx.quadraticCurveTo(-11,-4,-7,-7);
    ctx.quadraticCurveTo(-4,-10,0,-11);
    ctx.closePath();
    ctx.moveTo(0, 8.5); ctx.lineTo(0, 14);
  }
  function pathMaple(ctx){ // fünf Loben, sternförmig
    ctx.beginPath();
    ctx.moveTo(0,-12);
    ctx.lineTo(3,-7);
    ctx.quadraticCurveTo(8,-8,9,-3);
    ctx.lineTo(5,-2);
    ctx.quadraticCurveTo(11,1,8,6);
    ctx.lineTo(3,5);
    ctx.quadraticCurveTo(5,10,0,11);
    ctx.quadraticCurveTo(-5,10,-3,5);
    ctx.lineTo(-8,6);
    ctx.quadraticCurveTo(-11,1,-5,-2);
    ctx.lineTo(-9,-3);
    ctx.quadraticCurveTo(-8,-8,-3,-7);
    ctx.closePath();
    ctx.moveTo(0, 9); ctx.lineTo(0, 14.5);
  }

  // Veinen (Mittelrippe + Seitenadern)
  function drawVeins(sctx, type, stroke, alpha=0.22){
    sctx.save();
    sctx.globalAlpha = alpha;
    sctx.strokeStyle = stroke;
    sctx.lineWidth = 0.9;
    // Mittelrippe
    sctx.beginPath(); sctx.moveTo(0,-9); sctx.lineTo(0,9); sctx.stroke();

    // Seitenadern
    sctx.lineWidth = 0.6;
    for (let i= -7; i<=7; i+=2){
      const y = i;
      const dir = i<0 ? -1 : 1;
      sctx.beginPath();
      sctx.moveTo(0, y);
      const len = type===2 ? 7 : type===1 ? 8 : 6; // Maple > Oak > Birch
      sctx.quadraticCurveTo(dir*len*0.6, y-1.2, dir*len, y+0.6);
      sctx.stroke();
    }
    sctx.restore();
  }

  // Sprite-Erzeugung (hohe Details einmalig, später nur drawImage)
  function createLeafSprite({type, baseColor, variant, hiDetail}) {
    const baseSize = 64;           // Sprite-Auflösung (CSS-Pixel)
    const cw = baseSize * SPR;
    const ch = baseSize * SPR;
    const s = document.createElement('canvas');
    s.width = cw; s.height = ch;
    const g = s.getContext('2d');
    g.save();
    g.translate(cw/2, ch/2);
    g.scale(SPR, SPR); // ab hier in CSS-Pixeln konstruieren

    // Formpfad
    const pathFn = type===0 ? pathBirch : type===1 ? pathOak : pathMaple;
    pathFn(g);

    // Farben & Gradient
    const tipLight = adjustLightness(baseColor, 0.08);
    const baseDark = adjustLightness(baseColor, -0.08);
    const grad = g.createLinearGradient(0,-12, 0,12);
    grad.addColorStop(0, tipLight);
    grad.addColorStop(0.5, baseColor);
    grad.addColorStop(1, baseDark);

    // Füllung
    g.fillStyle = grad;
    g.globalAlpha = 0.96;
    g.fill();

    // leichte Kante
    g.globalAlpha = 0.75;
    g.lineWidth = 0.9;
    g.strokeStyle = adjustLightness(baseColor, -0.18);
    pathFn(g);
    g.stroke();

    // dezente Glanzkante (Screen/Lighter)
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.08;
    const gloss = g.createLinearGradient(-10,-12, 12,0);
    gloss.addColorStop(0, 'rgba(255,255,255,0.0)');
    gloss.addColorStop(1, 'rgba(255,255,255,1.0)');
    g.fillStyle = gloss; pathFn(g); g.fill();
    g.restore();

    // Adern
    drawVeins(g, type, adjustLightness(baseColor, -0.35), hiDetail ? 0.26 : 0.20);

    // Sprenkel (nur High/Auto-High)
    if (SPECKLES && hiDetail) {
      g.save();
      g.globalAlpha = 0.08;
      g.fillStyle = adjustLightness(baseColor, -0.45);
      for (let i=0;i<18;i++){
        const x = rand(-9,9), y = rand(-9,9), r = rand(0.3,0.8);
        g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
      }
      g.restore();
    }

    // Soft Shadow (eingebacken)
    if (SHADOWS) {
      g.save();
      g.globalAlpha = 0.12;
      const rg = g.createRadialGradient(0,3,2, 0,3,14);
      rg.addColorStop(0, 'rgba(0,0,0,0.2)');
      rg.addColorStop(1, 'rgba(0,0,0,0.0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0,3,14,0,Math.PI*2); g.fill();
      g.restore();
    }

    g.restore();
    return s;
  }

  function wantsHighDetail() {
    if (QUALITY === 'high') return true;
    if (QUALITY === 'low') return false;
    const lowPower = matchMedia('(prefers-reduced-motion: reduce)').matches ||
                     (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
    return !lowPower;
  }

  // === Blätter initialisieren ===============================================
  function initLeaves() {
    const hiDetail = wantsHighDetail();
    const lowMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const base = lowMotion ? 50 : 90; // Grunddichte
    const areaScale = Math.min((w * h) / (1920 * 1080), 2);
    const N = Math.max(28, Math.round(base * areaScale * DENSITY));

    leaves = Array.from({ length: N }, () => {
      const scale = rand(0.9, 1.9);
      const type = (Math.random() * 3) | 0; // 0=Birke,1=Eiche,2=Ahorn
      const color = choice(PALETTE);
      const vy = rand(0.24, 0.85) * (0.75 + scale * 0.28);
      const rot = rand(0, Math.PI * 2);

      // Sprite einmalig erzeugen
      const img = createLeafSprite({
        type,
        baseColor: color,
        variant: (Math.random()*1000)|0,
        hiDetail
      });

      return {
        x: Math.random() * w,
        y: Math.random() * h,
        vx: rand(-0.22, 0.22),
        vy,
        rot,
        rotSpeed: rand(-0.022, 0.022),
        wobble: rand(0, Math.PI * 2),
        wobbleSpeed: rand(0.002, 0.009),
        wobbleAmp: rand(0.6, 1.5),
        scale,
        type,
        alpha: rand(0.78, 0.96),
        img
      };
    });

    // Wind Start
    wind = rand(-0.25, 0.25);
    windTarget = wind;
    windT = Math.random() * 1000;
  }

  // === Zeichnen ==============================================================
  function drawLeaf(ctx, f) {
    const iw = f.img.width / SPR;
    const ih = f.img.height / SPR;
    ctx.save();
    ctx.translate(f.x, f.y);
    // „Flattern“: leichtes Zusammenstauchen/Dehnen
    const flapX = 1 + 0.06 * Math.sin(f.wobble * 2.1);
    const flapY = 0.86 + 0.22 * Math.cos(f.wobble * 1.3 + 0.7);
    ctx.rotate(f.rot);
    ctx.scale(f.scale * flapX, f.scale * flapY);
    ctx.globalAlpha = f.alpha;
    ctx.drawImage(f.img, -iw/2, -ih/2, iw, ih);
    ctx.restore();
  }

  // === Animationsschleife ====================================================
  function loop() {
    if (!running) return;
    ctx.clearRect(0, 0, w, h);

    // Wind: sanftes Rauschen + gelegentliche Böen
    windT += 0.003;
    if (Math.random() < 0.004) windTarget = rand(-1.3, 1.3);
    wind += (windTarget - wind) * 0.004;
    const breeze = Math.sin(windT) * 0.25;
    const windNow = wind * 0.75 + breeze * 0.25;

    for (const f of leaves) {
      f.wobble += f.wobbleSpeed;
      const sway = Math.sin(f.wobble) * f.wobbleAmp;

      f.y += f.vy;
      f.x += f.vx + windNow * (0.9 + f.scale * 0.15) + sway * 0.45;
      f.rot += f.rotSpeed + windNow * 0.003;

      // Wrap
      if (f.y > h + 24) { f.y = -24; f.x = Math.random() * w; }
      if (f.x > w + 24) f.x = -24;
      else if (f.x < -24) f.x = w + 24;

      drawLeaf(ctx, f);
    }

    raf = requestAnimationFrame(loop);
  }

  // === Start/Stop ============================================================
  function start() {
    if (running) return;
    running = true;
    setupCanvas();
    initLeaves();
    resizeFn = () => { setupCanvas(); initLeaves(); };
    addEventListener('resize', resizeFn, { passive: true });
    loop();
  }
  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resizeFn);
    c?.remove(); c = null; ctx = null;
    leaves = [];
  }

  // Optional für Konsole
  window.__startLeavesHD = start;
  window.__stopLeavesHD  = stop;

  function apply(on) { if (on && !running) start(); if (!on && running) stop(); }

  // === Home Assistant Switch überwachen =====================================
  const getHass = () => document.querySelector('home-assistant')?.hass;
  async function waitForHass(maxMs = 10000) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const h = getHass();
      if (h && h.states) return h;
      await new Promise(r => setTimeout(r, 100));
    }
    return null;
  }

  (async () => {
    const hass = await waitForHass();
    let last = hass?.states?.[ENTITY_ID]?.state === 'on';
    apply(last); // initial
    setInterval(() => {
      const h = getHass();
      const now = h?.states?.[ENTITY_ID]?.state === 'on';
      if (now !== last) { last = now; apply(now); }
    }, 300);
  })();
})();
