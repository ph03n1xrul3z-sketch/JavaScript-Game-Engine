;(() => {
  // Intro-State: Vollbild-BG + horizontaler Bottom-Ticker (R→L, Single-Draw) + Musik
  let node, tickerCanvas, ctx, rafId;
  let keyHandler, clickHandler, resizeHandler;
  let started = false, lastTs = 0;

  // Ticker/Text
  let text = '', textWidth = 0, x = 0, y = 0;
  let offscreen = null, offctx = null; // vorgerenderter Text als Bitmap

  const INTRO_BG    = 'assets/graphics/intro.png';
  const INTRO_MUSIC = 'assets/audio/intro.mp3';

  // Ticker-Konfiguration
  const TICKER = {
    speed: 160,                          // px/s nach links (CSS-Pixel)
    font: '18px "Segoe UI", Roboto, system-ui, Arial, sans-serif',
    lineHeight: 26,                      // CSS-Pixel
    height: 48,                          // Canvas-Höhe in CSS-Pixeln
    paddingX: 16,                        // seitlicher Innenabstand
    bottomOffset: 20,                    // Abstand vom unteren Rand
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
    if (!ctx) return;

    const DPR = dpr();
    const appRect = document.getElementById('app').getBoundingClientRect();

    // Größe des sichtbaren Ticker-Canvas
    tickerCanvas.width  = Math.floor(appRect.width * DPR);
    tickerCanvas.height = Math.floor(TICKER.height * DPR);
    tickerCanvas.style.width  = appRect.width + 'px';
    tickerCanvas.style.height = TICKER.height + 'px';

    // Zeichnen in CSS-Pixeln
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.font = TICKER.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    text = buildText();
    textWidth = Math.ceil(ctx.measureText(text).width); // CSS-Pixel
    y = Math.floor(TICKER.height / 2);

    // Offscreen-Canvas vorbereiten (in Gerätepixeln), Text EINMALIG rendern
    offscreen = document.createElement('canvas');
    offscreen.width  = Math.ceil(textWidth * DPR);
    offscreen.height = Math.ceil(TICKER.height * DPR);
    offctx = offscreen.getContext('2d');

    offctx.setTransform(DPR, 0, 0, DPR, 0, 0); // wieder in CSS-Pixeln denken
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

    // Startposition: rechts außerhalb des sichtbaren Bereichs
    x = appRect.width + TICKER.paddingX;
  }

  function drawTickerFrame(dt) {
    // Bewegung (rechts -> links)
    x -= TICKER.speed * dt;

    // Wrap erst, wenn das letzte Zeichen komplett aus dem Bild ist
    const canvasWidthCSS = tickerCanvas.width / dpr();
    if (x + textWidth <= 0) {
      x = canvasWidthCSS + TICKER.paddingX;
    }

    // Clear + dunkles Band (für Lesbarkeit)
    ctx.clearRect(0, 0, tickerCanvas.width, tickerCanvas.height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // Band in Gerätepixeln zeichnen
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, tickerCanvas.width, tickerCanvas.height);
    ctx.restore();

    // Auf CSS-Pixel zurück
    const DPR = dpr();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;

    // EINZEITIGE Kopie (Single-Draw) des Offscreen-Bitmaps
    ctx.drawImage(
      offscreen,
      0, 0, offscreen.width, offscreen.height, // Quelle (Gerätepixel)
      x, 0, textWidth, TICKER.height           // Ziel (CSS-Pixel)
    );
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    drawTickerFrame(dt);
    rafId = requestAnimationFrame(loop);
  }

  const Intro = {
    async show() {
      if (started) return;
      started = true;
      log.info('Intro.show (Bottom-Ticker Single-Draw)');

      // Container mit BG
      node = document.createElement('div');
      node.id = 'state-intro';
      node.className = 'state';
      node.style.cssText = `
        position:absolute; inset:0;
        background-image: url('${INTRO_BG}');
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
      `;

      // Ticker-Canvas unten mit Offset andocken
      tickerCanvas = document.createElement('canvas');
      tickerCanvas.style.cssText = `
        position:absolute; left:0; right:0; bottom:${TICKER.bottomOffset}px;
        width:100%; height:${TICKER.height}px; display:block;
        pointer-events:none;
      `;
      node.appendChild(tickerCanvas);
      document.getElementById('app').appendChild(node);

      ctx = tickerCanvas.getContext('2d');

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

      // Resize/DPR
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
      node = tickerCanvas = ctx = null;
      offscreen = offctx = null;

      started = false;
      log.info('Intro.hide');
    }
  };

  Router.register('intro', Intro);
})();

