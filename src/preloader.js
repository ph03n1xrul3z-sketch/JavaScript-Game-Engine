;(() => {
  /**
   * Preloader
   * - Loads all assets from manifest.json (images, audio, fonts, data).
   * - Shows a styled progress UI (CRT + scanlines + top-down neon grid).
   * - Captures a one-time user gesture to unlock WebAudio (policy-compliant).
   * - Calls onReady() exactly once when assets are ready AND gesture happened.
   *
   * API:
   *   Preloader.init({ manifestUrl, onReady })
   *   Preloader.getProgress() -> { loaded, total, percent }
   *   Preloader.hasUserGesture() -> boolean
   */
  let cfg = null;
  let progress = { loaded: 0, total: 0, percent: 0 };
  let gesture = false;
  let assetsReady = false;
  let onReadyCalled = false;
  let node, barInner, statusLine, retryBtn, hintLine;

  const q = (sel) => document.querySelector(sel);

  function setProgress(loaded, total) {
    progress.loaded = loaded;
    progress.total = total;
    progress.percent = total ? Math.round((loaded / total) * 100) : 0;
    if (barInner) barInner.style.width = progress.percent + '%';
    if (statusLine) statusLine.textContent = `Loading assets… ${progress.loaded}/${progress.total} (${progress.percent}%)`;
    window.dispatchEvent(new CustomEvent('preloader:progress', { detail: { ...progress } }));
  }

  function showUI() {
    node = document.createElement('div');
    node.id = 'state-preloader';
    node.style.cssText = `
      position: absolute; inset: 0; display: grid; place-items: center;
      background: #0b0e14; color: #e8eef5;
      font: 14px/1.4 "Press Start 2P","ArcadeClassic","Pixel Emulator","VT323",ui-monospace,monospace;
      overflow: hidden;
    `;

    node.innerHTML = `
      <style>
        #state-preloader .wrap{position:relative; inset:0; width:100%; height:100%; display:grid; place-items:center}

        /* Top-down neon grid (animated) */
        #state-preloader .grid{
          position:absolute; inset:0; z-index:0; opacity:.42;
          background:
            linear-gradient(#00ffff22 1px, transparent 1px),
            linear-gradient(90deg, #00ffff22 1px, transparent 1px);
          background-size:44px 44px;
          filter: drop-shadow(0 0 6px #0ff);
          animation: pre-grid-move 3.2s linear infinite;
        }
        @keyframes pre-grid-move{ to{ background-position:44px 44px, 44px 44px } }

        /* CRT overlays */
        #state-preloader .overlay{position:absolute; inset:0; pointer-events:none; z-index:2}
        #state-preloader .vignette{
          background: radial-gradient(120% 80% at 50% 50%, #0000 0%, #0000 58%, rgba(0,0,0,.7) 100%);
        }
        #state-preloader .scanlines{
          background: linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px);
          background-size: 100% 3px; mix-blend-mode: overlay; opacity:.28;
          animation: pre-hum 6s linear infinite;
        }
        @keyframes pre-hum { 50%{ opacity:.34 } }

        /* Content */
        #state-preloader .content{position:relative; z-index:3; text-align:center; transform:translateY(-6vh)}
        #state-preloader .logo{
          width:min(320px,60vw); margin:0 0 16px;
          filter: drop-shadow(0 0 18px #00eaff);
          user-select:none; -webkit-user-drag:none;
        }

        /* Headings (same size for tagline + title) */
        #state-preloader .tagline,
        #state-preloader h1{
          margin:0 0 12px; font-size:26px; letter-spacing:6px; line-height:1.1;
          text-transform:uppercase;
          color:#86f6ff;
          text-shadow:0 0 6px #00eaff, 0 0 22px #00eaff;
        }

        /* Progress bar */
        #state-preloader .bar{
          width:min(540px,88vw); height:18px; margin:0 auto 10px; overflow:hidden;
          background:#0b1119; border-radius:12px;
          box-shadow: inset 0 0 0 2px #102332, 0 0 24px #00eaff65;
        }
        #state-preloader .fill{
          height:100%; width:0%;
          background: linear-gradient(90deg,#0ff 0%,#13a9ff 40%,#0ff 80%);
          background-size:160% 100%;
          animation: pre-scan 1.6s linear infinite;
        }
        @keyframes pre-scan{ to{ background-position:160% 0 } }

        #state-preloader .status{ color:#b9dbff; text-shadow:0 0 6px #00eaff; margin-top:2px }
        #state-preloader .hint{ color:#ffd7ff; margin-top:8px; animation: pre-blink 1.05s steps(1,end) infinite }
        @keyframes pre-blink { 50%{ opacity:.2 } }

        #state-preloader .btn{
          margin-top:14px; padding:8px 16px; cursor:pointer;
          border:2px solid #ffe36e; color:#ffe36e; background:transparent;
          border-radius:10px; box-shadow:0 0 10px #ffe36e80; font: inherit;
        }
        #state-preloader .btn:hover{ background:#141820; color:#fff }
      </style>

      <div class="wrap">
        <div class="grid"></div>

        <div class="content">
          <div class="tagline">SHALL WE PLAY A GAME?</div>
          <img class="logo" src="assets/graphics/tobytronic.png" alt="TOBYTRONIC" />
          <h1>LOADING</h1>

          <div class="bar"><div id="barInner" class="fill"></div></div>
          <div id="status" class="status">Initializing…</div>
          <div id="hint" class="hint">Click/Tap or press a key to enable audio.</div>
          <button id="retry" class="btn" style="display:none">Retry</button>
        </div>

        <div class="overlay scanlines"></div>
        <div class="overlay vignette"></div>
      </div>
    `;

    q('#app').appendChild(node);
    barInner   = node.querySelector('#barInner');
    statusLine = node.querySelector('#status');
    hintLine   = node.querySelector('#hint');
    retryBtn   = node.querySelector('#retry');
  }

  function removeUI() {
    if (node && node.parentNode) node.parentNode.removeChild(node);
    node = barInner = statusLine = retryBtn = hintLine = null;
  }

  function addGestureListeners(resolveOnce) {
    const optsActive = { passive: false, capture: true };
    const optsPassive = { passive: true, capture: true };

    window.addEventListener('keydown', resolveOnce, optsPassive);
    window.addEventListener('pointerdown', resolveOnce, optsActive);
    window.addEventListener('mousedown', resolveOnce, optsActive);
    window.addEventListener('touchstart', resolveOnce, optsActive);

    return () => {
      window.removeEventListener('keydown', resolveOnce, optsPassive);
      window.removeEventListener('pointerdown', resolveOnce, optsActive);
      window.removeEventListener('mousedown', resolveOnce, optsActive);
      window.removeEventListener('touchstart', resolveOnce, optsActive);
    };
  }

  function waitForGestureOnce() {
    if (gesture) return;
    let unsubscribe = null;
    let processing = false;

    const resolveOnce = (ev) => {
      if (gesture || processing) return;
      processing = true;

      try { ev?.preventDefault?.(); } catch {}
      try { ev?.stopPropagation?.(); } catch {}

      log.info('User gesture detected, initializing audio...');

      if (unsubscribe) { try { unsubscribe(); unsubscribe = null; } catch {} }

      try {
        if (window.__AUDIO_CTX__) {
          if (window.__AUDIO_CTX__.state === 'suspended') {
            window.__AUDIO_CTX__.resume().then(() => {
              log.info('Existing AudioContext resumed');
            }).catch(e => log.warn('AudioContext resume failed:', e));
          }
        } else {
          try {
            window.__AUDIO_CTX__ = new (window.AudioContext || window.webkitAudioContext)();
            log.info('New AudioContext created synchronously');
          } catch (e) {
            log.warn('Direct AudioContext creation failed:', e);
          }
        }

        if (window.Audio && typeof Audio.init === 'function') {
          Audio.init({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true })
            .then(() => log.info('Audio.init() completed successfully'))
            .catch(e => log.warn('Audio.init() failed:', e));
        }

        if (hintLine) hintLine.textContent = 'Audio enabled ✓';
      } catch (e) {
        log.warn('Audio initialization failed during gesture:', e);
        if (hintLine) hintLine.textContent = 'Audio initialization failed';
      }

      gesture = true;
      processing = false;

      window.dispatchEvent(new CustomEvent('preloader:gesture', { detail: { gesture: true } }));
      finishIfReady();
    };

    unsubscribe = addGestureListeners(resolveOnce);
  }

  async function loadManifest(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Manifest fetch failed: ${res.status}`);
    return await res.json();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(src);
      img.onerror = () => reject(new Error('image load failed: ' + src));
      img.src = src;
    });
  }

  // Warm up cache for audio (decoding/playback is handled in audio.js)
  async function cacheFetch(src) {
    const res = await fetch(src, { cache: 'force-cache' });
    if (!res.ok) throw new Error(`fetch failed: ${src}`);
    return src;
  }

  async function loadFont(fontSpec) {
    if (typeof fontSpec === 'string') {
      await document.fonts.load(`1rem "${fontSpec}"`);
      return fontSpec;
    } else if (fontSpec && fontSpec.family && fontSpec.url) {
      const ff = new FontFace(fontSpec.family, `url(${fontSpec.url})`);
      await ff.load();
      // @ts-ignore
      document.fonts.add(ff);
      return fontSpec.family;
    } else {
      throw new Error('invalid font spec: ' + JSON.stringify(fontSpec));
    }
  }

  async function loadData(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`data fetch failed: ${url}`);
    await res.text();
    return url;
  }

  async function loadAll(manifest) {
    const tasks = [];
    const inc = () => setProgress(progress.loaded + 1, progress.total);

    const images = manifest.images || [];
    const audio  = manifest.audio  || [];
    const fonts  = manifest.fonts  || [];
    const data   = manifest.data   || [];

    progress.total = images.length + audio.length + fonts.length + data.length;
    setProgress(0, progress.total);

    for (const src of images) tasks.push(loadImage(src).then(inc));
    for (const src of audio)  tasks.push(cacheFetch(src).then(inc));
    for (const f of fonts)    tasks.push(loadFont(f).then(inc));
    for (const d of data)     tasks.push(loadData(d).then(inc));

    await Promise.all(tasks);
    assetsReady = true;

    finishIfReady();
  }

  async function start() {
    showUI();
    waitForGestureOnce();

    try {
      if (statusLine) statusLine.textContent = 'Loading manifest…';
      const manifest = await loadManifest(cfg.manifestUrl);

      if (statusLine) statusLine.textContent = 'Loading assets…';
      await loadAll(manifest);

      if (statusLine) statusLine.textContent = 'Ready.';
    } catch (err) {
      log.error('Preloader error', err);
      if (statusLine) statusLine.textContent = 'Loading failed.';
      if (retryBtn) {
        retryBtn.style.display = 'inline-block';
        retryBtn.onclick = () => {
          retryBtn.style.display = 'none';
          setProgress(0, 0);
          assetsReady = false;
          gesture = false;
          onReadyCalled = false;
          start();
        };
      }
    }
  }

  function finishIfReady() {
    if (onReadyCalled) return;

    if (!assetsReady || !gesture) {
      if (!gesture && statusLine) statusLine.textContent = 'Waiting for audio gesture…';
      return;
    }

    onReadyCalled = true;

    log.info('Preloader finished - calling onReady');

    removeUI();
    window.dispatchEvent(new Event('preloader:ready'));
    if (typeof cfg.onReady === 'function') {
      cfg.onReady();
    }
  }

  const Preloader = {
    init(options) {
      cfg = { manifestUrl: 'assets/data/manifest.json', onReady: null, ...options };
      log.info('Preloader.init', cfg);
      start();
    },
    getProgress() { return { ...progress }; },
    hasUserGesture() { return !!gesture; }
  };

  window.Preloader = Preloader;
})();

