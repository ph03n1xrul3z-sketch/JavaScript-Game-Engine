;(() => {
  /**
   * Preloader
   * - Lädt alle in manifest.json referenzierten Assets vor (Images, Audio, Fonts, Data).
   * - Zeigt einen simplen Fortschrittsbalken.
   * - Holt eine einmalige User-Geste (keydown / pointerdown / mousedown / touchstart),
   *   um den AudioContext **sofort** via Audio.init() zu initialisieren (Policy-konform).
   * - Ruft onReady() GENAU EINMAL auf, wenn alles fertig + Gesture vorhanden.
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
    if (statusLine) statusLine.textContent = `Lade Assets… ${progress.loaded}/${progress.total} (${progress.percent}%)`;
    window.dispatchEvent(new CustomEvent('preloader:progress', { detail: { ...progress } }));
  }

  function showUI() {
    node = document.createElement('div');
    node.id = 'state-preloader';
    node.style.cssText = `
      position: absolute; inset: 0; display: grid; place-items: center;
      background: #070b16; color: #e6e6e6; font: 14px/1.4 system-ui,Segoe UI,Roboto,Arial;
    `;
    node.innerHTML = `
      <div style="width: min(520px, 86vw); text-align:center;">
        <h1 style="margin:0 0 8px; letter-spacing:.5px;">Ladevorgang</h1>
        <div style="height:10px; background:#222; border-radius:8px; overflow:hidden; box-shadow:inset 0 0 0 1px #111;">
          <div id="barInner" style="height:100%; width:0%; background:#35c2ff;"></div>
        </div>
        <div id="status" style="margin:8px 0 6px; color:#9aa0a6;">Initialisiere…</div>
        <div id="hint" style="margin:4px 0 10px; color:#cfcfcf;">
          Klicke/Tippe oder drücke eine Taste, um Audio zu aktivieren.
        </div>
        <button id="retry" style="display:none; padding:6px 10px; border-radius:8px; background:#2a2a2a; color:#e6e6e6; border:1px solid #3a3a3a;">
          Erneut versuchen
        </button>
      </div>
    `;
    q('#app').appendChild(node);
    barInner = node.querySelector('#barInner');
    statusLine = node.querySelector('#status');
    hintLine = node.querySelector('#hint');
    retryBtn = node.querySelector('#retry');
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
      // Prevent multiple simultaneous executions
      if (gesture || processing) return;
      processing = true;
      
      try { 
        ev?.preventDefault?.(); 
      } catch {}
      try { 
        ev?.stopPropagation?.(); 
      } catch {}

      log.info('User gesture detected, initializing audio...');

      // Remove listeners immediately to prevent duplicate calls
      if (unsubscribe) { 
        try { 
          unsubscribe(); 
          unsubscribe = null;
        } catch {} 
      }

      // Create AudioContext SYNCHRONOUSLY within the user gesture
      let audioInitialized = false;
      try {
        // First, try to create/resume AudioContext directly
        if (window.__AUDIO_CTX__) {
          // If context already exists, resume it
          if (window.__AUDIO_CTX__.state === 'suspended') {
            window.__AUDIO_CTX__.resume().then(() => {
              log.info('Existing AudioContext resumed');
            }).catch(e => {
              log.warn('AudioContext resume failed:', e);
            });
          }
        } else {
          // Create new AudioContext synchronously
          try {
            window.__AUDIO_CTX__ = new (window.AudioContext || window.webkitAudioContext)();
            log.info('New AudioContext created synchronously');
          } catch (e) {
            log.warn('Direct AudioContext creation failed:', e);
          }
        }

        // Now call Audio.init() asynchronously, but the context is already created
        if (window.Audio && typeof Audio.init === 'function') {
          Audio.init({ musicVolume: 0.8, sfxVolume: 1, pauseOnHidden: true })
            .then(() => {
              log.info('Audio.init() completed successfully');
              audioInitialized = true;
            })
            .catch(e => {
              log.warn('Audio.init() failed:', e);
            });
        }
        
        if (hintLine) hintLine.textContent = 'Audio aktiviert ✓';
      } catch (e) {
        log.warn('Audio initialization failed during gesture:', e);
        if (hintLine) hintLine.textContent = 'Audio-Initialisierung fehlgeschlagen';
      }

      // Set gesture flag immediately after synchronous audio setup
      gesture = true;
      processing = false;

      window.dispatchEvent(new CustomEvent('preloader:gesture', { detail: { gesture: true } }));
      
      // Falls Assets bereits fertig: Abschluss versuchen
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

  // Audio-Vorladen: nur Cache anwärmen – Abspielen/Decoding macht audio.js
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
    
    // Check if we can finish now
    finishIfReady();
  }

  async function start() {
    showUI();
    waitForGestureOnce();

    try {
      if (statusLine) statusLine.textContent = 'Manifest laden…';
      const manifest = await loadManifest(cfg.manifestUrl);

      if (statusLine) statusLine.textContent = 'Assets laden…';
      await loadAll(manifest);

      if (statusLine) statusLine.textContent = 'Bereit.';
    } catch (err) {
      log.error('Preloader error', err);
      if (statusLine) statusLine.textContent = 'Fehler beim Laden.';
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
    // Prevent multiple calls to onReady
    if (onReadyCalled) return;
    
    // Warte bis sowohl Assets fertig UND Geste erfolgt ist
    if (!assetsReady || !gesture) {
      if (!gesture && statusLine) {
        statusLine.textContent = 'Warte auf Audio-Geste…';
      }
      return;
    }
    
    // Mark as called to prevent duplicates
    onReadyCalled = true;
    
    log.info('Preloader finished - calling onReady');
    
    // Cleanup & Übergabe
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
