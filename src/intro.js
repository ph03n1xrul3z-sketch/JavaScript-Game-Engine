;(() => {
  // Intro-State: 1024x768 Titelbild (zentriert, fix), Musik, Bottom-Ticker IN-BILD (20px ab Unterkante), CRT + Fade-In
  let node, screenEl, tickerCanvas, ctx, rafId;
  let keyHandler, clickHandler, resizeHandler;
  let started = false, lastTs = 0;

  // Ticker/Text
  let offscreen = null;
  const _tickerState = { x:0, y:0, text:'', textWidth:0 };

  const INTRO_BG    = 'assets/graphics/intro.png';
  const INTRO_MUSIC = 'assets/audio/intro.mp3';

  // ---- CRT/Fade Styles (einmalig injizieren) ----
  let stylesInjected = false;
  function ensureCrtStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    const css = `
      :root{
        --fade-duration: 900ms;
        --scanline-opacity: .85;
        --scanline-density: 3px;
        --vignette-strength: .65;
      }
      @keyframes introFadeIn{
        from{ opacity:0; transform:scale(1.01); }
        to  { opacity:1; transform:scale(1.0); }
      }
      /* Vollbild-Bühne: dunkler Hintergrund, Center-Grid */
      #state-intro {
        position:absolute; inset:0; display:grid; place-items:center;
        background:#000;
      }
      /* Fixe 1024x768 "CRT-Screen"-Fläche */
      .intro-screen {
        position:relative;
        width:1024px; height:768px;
        background-image:url('${INTRO_BG}');
        background-repeat:no-repeat;
        background-position:center center;
        background-size:100% 100%; /* exakt 1024x768 */
        image-rendering:auto;
        filter:saturate(1.05) contrast(1.05) brightness(.98);
        opacity:0; animation:introFadeIn var(--fade-duration) ease both;
        box-shadow:0 10px 50px rgba(0,0,0,.6);
        overflow:hidden; /* Canvas sauber einklippen */
      }
      /* CRT Overlays über gesamtem Viewport */
      .scanlines{
        position:absolute; inset:0; pointer-events:none; z-index:10;
        background:linear-gradient(rgba(0,0,0,0) 96%, rgba(0,0,0,.27) 100%);
        background-size:100% var(--scanline-density);
        mix-blend-mode:multiply;
        opacity:0; transition:opacity .25s ease;
      }
      body.crt-on .scanlines{ opacity: var(--scanline-opacity); }
      .vignette{
        position:absolute; inset:0; pointer-events:none; z-index:11;
        background: radial-gradient(100% 70% at 50% 50%,
                    #0000 0%, #0000 60%, rgba(0,0,0,var(--vignette-strength)) 100%);
      }
      .phosphor-glow{
        position:absolute; inset:0; pointer-events:none; z-index:12;
        box-shadow: inset 0 0 120px rgba(255,255,255,.06),
                    inset 0 0 40px rgba(255,255,255,.05);
        mix-blend-mode: screen;
        opacity:.35;
      }
      /* Ticker IM BILD: absolute in der 1024x768-Fläche, 20px Abstand unten */
      .intro-ticker {
        position:absolute; left:0; right:0; bottom:20px;
        width:1024px; height:48px; display:block; pointer-events:none; z-index:20;
        margin:0 auto; /* sichert Zentrierung, falls Screen später skaliert würde */
      }
      @media (prefers-reduced-motion: reduce){
        .intro-screen{ animation:none; opacity:1; }
        .scanlines{ transition:none; }
      }
    `;
    const tag = document.createElement('style');
    tag.id = 'intro-crt-styles';
    tag.textContent = css;
    document.head.appendChild(tag);
    document.body.classList.add('crt-on');
  }

  // Ticker-Konfiguration
  const TICKER = {
    speed: 160,
    font: '18px "Press Start 2P", Roboto, system-ui, Arial, sans-serif',
    height: 48,
    paddingX: 16,
    shadow: true
  };

  const LINES = [
    'TOBYTRONIC presents',
    'R  E  B  O  U  N  D',
    'Universal Game Shell • Preloader • Audio • Router & States • Highscore • Storage • Input (KB/Pad/Touch)',
    'Press SPACE / ENTER or TAP to continue …'
  ];

  const dpr = () => Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  const buildText = () => LINES.join('   •   ');

  function initTickerLayout() {
    if (!ctx || !screenEl) return;

    const DPR = dpr();
    const screenRect = screenEl.getBoundingClientRect(); // 1024x768

    // Canvas exakt auf Screen-Breite
    tickerCanvas.width  = Math.floor(screenRect.width * DPR);  // ≈ 1024 * DPR
    tickerCanvas.height = Math.floor(TICKER.height * DPR);     // 48 * DPR
    tickerCanvas.style.width  = screenRect.width + 'px';
    tickerCanvas.style.height = TICKER.height + 'px';

    // Zeichnen in CSS-Pixeln
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = TICKER.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const text = buildText();
    const textWidth = Math.ceil(ctx.measureText(text).width);
    const y = Math.floor(TICKER.height / 2);

    // Offscreen neu bauen
    offscreen = document.createElement('canvas');
    offscreen.width  = Math.ceil(textWidth * DPR);
    offscreen.height = Math.ceil(TICKER.height * DPR);
    const offctx = offscreen.getContext('2d');
    offctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    offctx.clearRect(0, 0, textWidth, TICKER.height);
    offctx.font = TICKER.font;
    offctx.textAlign = 'left';
    offctx.textBaseline = 'middle';
    if (TICKER.shadow) {
      offctx.fillStyle = 'rgba(0,0,0,0.7)';
      offctx.fillText(text, TICKER.paddingX + 1, y + 1);
    }
    offctx.fillStyle = '#e6e6e6';
    offctx.fillText(text, TICKER.paddingX, y);

    // Startposition: rechts außerhalb des sichtbaren BILD-Bereichs (1024px)
    _tickerState.text = text;
    _tickerState.textWidth = textWidth;
    _tickerState.y = y;
    _tickerState.x = screenRect.width + TICKER.paddingX; // ≈ 1024 + padding
  }

  function drawTickerFrame(dt) {
    const s = _tickerState;
    s.x -= TICKER.speed * dt;

    // Wrap innerhalb der 1024px
    const canvasWidthCSS = tickerCanvas.width / dpr(); // entspricht screenEl.clientWidth
    if (s.x + s.textWidth <= 0) {
      s.x = canvasWidthCSS + TICKER.paddingX;
    }

    ctx.clearRect(0, 0, tickerCanvas.width, tickerCanvas.height);

    // dunkles Band (nur im Bild)
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, tickerCanvas.width, tickerCanvas.height);
    ctx.restore();

    // Bitmap draw (in CSS-Pixeln)
    const DPR = dpr();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, offscreen.width, offscreen.height, s.x, 0, s.textWidth, TICKER.height);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    try { Input?.tick?.(); } catch {}
    drawTickerFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  const Intro = {
    async show() {
      if (started) return;
      started = true;
      log.info('Intro.show (1024x768 + CRT + FadeIn + In-Screen-Ticker)');

      ensureCrtStyles();

      // Root
      node = document.createElement('div');
      node.id = 'state-intro';
      node.className = 'state';

      // Fixe 1024x768 "Screen"-Fläche, zentriert
      screenEl = document.createElement('div');
      screenEl.className = 'intro-screen';
      node.appendChild(screenEl);

      // Ticker (IM BILD, bottom:20px)
      tickerCanvas = document.createElement('canvas');
      tickerCanvas.className = 'intro-ticker';
      // sicherstellen, dass die Breite 1024px ist, selbst wenn CSS geerbt:
      tickerCanvas.style.width = '1024px';
      tickerCanvas.style.height = TICKER.height + 'px';
      screenEl.appendChild(tickerCanvas);

      document.getElementById('app').appendChild(node);
      ctx = tickerCanvas.getContext('2d');

      // CRT-Overlays auf dem Viewport (liegen über Screen & Ticker)
      const scan = document.createElement('div'); scan.className = 'scanlines';
      const vign = document.createElement('div'); vign.className = 'vignette';
      const glow = document.createElement('div'); glow.className = 'phosphor-glow';
      node.appendChild(scan);
      node.appendChild(vign);
      node.appendChild(glow);

      // Musik
      try {
        await Audio.init({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true });
        await Audio.playMusic(INTRO_MUSIC, { loop: true });
      } catch (e) {
        log.warn('Intro: Musikstart wartet ggf. auf Gesture.', e);
      }

      // Input → Menü
      keyHandler = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') Router.goto('menu');
      };
      clickHandler = () => Router.goto('menu');
      window.addEventListener('keydown', keyHandler);
      node.addEventListener('pointerdown', clickHandler);

      // Layout
      resizeHandler = () => initTickerLayout();
      window.addEventListener('resize', resizeHandler);
      initTickerLayout();

      // Loop
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    },

    async hide() {
      window.removeEventListener('keydown', keyHandler);
      if (node) node.removeEventListener('pointerdown', clickHandler);
      window.removeEventListener('resize', resizeHandler);
      keyHandler = clickHandler = resizeHandler = null;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;

      if (node && node.parentNode) node.parentNode.removeChild(node);
      node = screenEl = tickerCanvas = ctx = null;
      offscreen = null;

      started = false;
      log.info('Intro.hide');
    }
  };

  Router.register('intro', Intro);
})();

